'use strict';
const fs = require('node:fs');
const {createHash,randomUUID} = require('node:crypto');
const {decodeSession} = require('./js/api.js');
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const operator = () => ({name:require('node:os').userInfo().username,role:'CLI'});

function changes(seed,before,after) {
  const result = [];
  for (const table of new Set([...Object.keys(seed.db),'shifts'])) {
    const index = (rows=[])=>new Map(rows.map(row=>[row.id,row]));
    const a = index(before[table]), b = index(after[table]);
    for (const id of new Set([...a.keys(),...b.keys()])) {
      const old = a.get(id), next = b.get(id);
      const fields = {};
      for (const key of Object.keys({...old,...next})) {
        const from = old?.[key] ?? null, to = next?.[key] ?? null;
        if (JSON.stringify(from)===JSON.stringify(to)) continue;
        fields[key] = table==='guests' || key==='note' ? {changed:true} : {from,to};
      }
      if (Object.keys(fields).length) result.push({table,id,op:!old?'insert':!next?'delete':'update',fields});
    }
  }
  return result;
}

module.exports = function recovery(db,seed,state,transaction,now) {
  db.exec('CREATE TABLE IF NOT EXISTS audit_log(revision INTEGER PRIMARY KEY, event TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO audit_log VALUES(?,?)');
  const audit = ()=>db.prepare('SELECT event FROM audit_log ORDER BY revision').all().map(r=>JSON.parse(r.event));
  function record(user,action,revision,before,after,details) {
    const event = {id:randomUUID(),revision,at:new Date(now()).toISOString(),actor:user.name,
      role:user.role,action,...details,changes:changes(seed,before,after)};
    insert.run(revision,JSON.stringify(event));
  }
  function validate(data) {
    if (data?.format!=='an-nhien-v1' || !decodeSession(JSON.stringify({
      db:data.db,revision:data.revision,role:'Admin'
    }),seed) || !Array.isArray(data.events) || !data.events.every((e,i)=>
      e?.id && e.actor && e.action && Array.isArray(e.changes) && Number.isSafeInteger(e.revision) &&
      e.revision>(data.events[i-1]?.revision ?? 0) && e.revision<=data.revision))
      throw Error('Bản sao lưu không hợp lệ.');
  }
  function save(file) {
    const {revision,payload} = state();
    const data = {format:'an-nhien-v1',created:new Date(now()).toISOString(),by:operator().name,
      revision,db:JSON.parse(payload),events:audit()};
    validate(data);
    const sha256 = digest(data);
    const raw = JSON.stringify({sha256,data});
    fs.writeFileSync(file,raw,{flag:'wx',mode:0o600,flush:true});
    if (fs.readFileSync(file,'utf8')!==raw) throw Error('Không xác minh được bản sao lưu.');
    return {file,revision,sha256};
  }
  function restore(file,safetyFile) {
    const {data,sha256} = JSON.parse(fs.readFileSync(file,'utf8'));
    if (digest(data)!==sha256) throw Error('Sai checksum.');
    validate(data);
    return transaction(()=>{
      const current = state(), events = audit();
      const fresh = !events.length && !current.revision && !db.prepare('SELECT 1 FROM accounts LIMIT 1').get();
      if (!fresh && (data.revision>current.revision || data.events.length>events.length ||
          data.events.some((e,i)=>digest(e)!==digest(events[i]))))
        throw Error('Lịch sử khác nhánh. Hãy phục hồi vào thư mục dữ liệu mới.');
      const safety = save(safetyFile);
      if (fresh) for (const e of data.events) insert.run(e.revision,JSON.stringify(e));
      const revision = Math.max(current.revision,data.revision)+1;
      db.prepare('UPDATE hotel SET payload=?,revision=? WHERE id=1').run(JSON.stringify(data.db),revision);
      db.exec('DELETE FROM sessions');
      record(operator(),'restore',revision,JSON.parse(current.payload),data.db,
        {sourceRevision:data.revision,sha256,previousRevision:current.revision});
      return {revision,safety};
    });
  }
  return {record,audit,backup:file=>transaction(()=>save(file)),restore};
};
