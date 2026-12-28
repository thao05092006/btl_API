'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {DatabaseSync} = require('node:sqlite');
const {randomBytes,createHash,scrypt,timingSafeEqual} = require('node:crypto');
const derive = require('node:util').promisify(scrypt);
require('./js/data.js');
const seed = global.HotelSeed;
const {run,permissions} = require('./js/api.js');
const hash = token => createHash('sha256').update(token).digest('hex');
const key = (password,salt) => derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});
const pages = {'buong-phong.html':'housekeeping','index.html':null,'dat-phong.html':'booking','bao-cao.html':'reports',
  'lich-phong.html':'calendar','luu-tru.html':'stay','thanh-toan.html':'billing'};
const assets = new Set(['buong-phong.js','styles.css','auth.js','api.js','dashboard.js','app.js',
  'dat-phong.js','bao-cao.js','lich-phong.js','luu-tru.js','thanh-toan.js']);
const minute = 60000;
const validName = name => typeof name==='string' && /^[a-zA-Z0-9_.@-]{1,80}$/.test(name);

function openHotel(file,origin,now=Date.now) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS accounts(name TEXT PRIMARY KEY, salt TEXT, digest BLOB, role TEXT, guest TEXT);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, name TEXT REFERENCES accounts(name) ON DELETE CASCADE,
      expires INTEGER, idle INTEGER);
    CREATE TABLE IF NOT EXISTS hotel(id INTEGER PRIMARY KEY, revision INTEGER, payload TEXT);`);
  db.prepare('INSERT OR IGNORE INTO hotel VALUES(1,0,?)').run(JSON.stringify(seed.db));
  const state = ()=>db.prepare('SELECT revision,payload FROM hotel WHERE id=1').get();
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
  }
  const {record,...maintenance} = require('./recovery.cjs')(db,seed,state,transaction,now);
  async function account(name,role,password,guest=null) {
    if (!validName(name) || !Object.hasOwn(permissions,role) || typeof password!=='string' ||
        password.length<12 || password.length>256 || (role==='Khách'
          ? !JSON.parse(state().payload).guests.some(g=>g.id===guest) : guest!==null))
      throw Error('Kiểm tra tên, vai trò, mã khách và HOTEL_PASSWORD (12–256 ký tự).');
    const salt = randomBytes(16).toString('hex');
    const digest = await key(password,salt);
    transaction(()=>{
      db.prepare('DELETE FROM sessions WHERE name=?').run(name);
      db.prepare('INSERT OR REPLACE INTO accounts VALUES(?,?,?,?,?)').run(name,salt,digest,role,guest);
    });
  }
  function revoke(name) {
    if (!validName(name)) throw Error('Tên tài khoản không hợp lệ.');
    // ON DELETE CASCADE revokes every device without touching guest records.
    if (!db.prepare('DELETE FROM accounts WHERE name=?').run(name).changes)
      throw Error('Không tìm thấy tài khoản.');
  }
  const failures = new Map();
  const secure = origin.startsWith('https:');
  const cookie = secure ? '__Host-an_nhien' : 'an_nhien';
  const flags = '; Path=/; HttpOnly; SameSite=Strict'+(secure?'; Secure':'');
  const server = http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"frame-ancestors 'none'; base-uri 'none'; form-action 'self'; script-src 'self'; object-src 'none'");
    function send(status,data=null,code,message) {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({status,data,error:code?{code,message}:null}));
    }
    const denied = ()=>send(403,null,'FORBIDDEN','Không có quyền truy cập.');
    const invalid = ()=>send(400,null,'INVALID_INPUT','Yêu cầu không hợp lệ.');
    const redirect = url=>res.writeHead(303,{Location:url}).end();
    try {
      const route = req.url.split('?')[0].slice(1) || 'index.html';
      const name = route.replace(/^js\/(?=[\w-]+\.js$)|^css\/(?=styles\.css$)|^html\/(?=[\w-]+\.html$)/, '');
      const read = req.method==='GET';
      const token = req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(cookie+'='))?.slice(cookie.length+1)||'';
      const sid = hash(token);
      const current = ()=>db.prepare(`SELECT a.name,a.role,a.guest,s.expires FROM sessions s JOIN accounts a ON a.name=s.name
        WHERE s.id=? AND s.expires>? AND s.idle>?`).get(sid,now(),now());
      if (read && (assets.has(name)||Object.hasOwn(pages,name)||name==='login')) {
        const html = !assets.has(name);
        const user = html && current();
        if (name==='login' && user) return redirect('/');
        if (html && name!=='login') {
          if (!user) return redirect('/login');
          if (name==='index.html' && user.role==='Buồng phòng') return redirect('/buong-phong.html');
          const rights=permissions[user.role];
          if (pages[name] && !rights.includes(pages[name]) &&
              !(name==='buong-phong.html' && rights.includes('manageHousekeeping'))) return redirect('/');
        }
        let source = fs.readFileSync(path.join(__dirname,html?'html':name.endsWith('.css')?'css':'js',name==='login'?'login.html':name),'utf8');
        if (html) source = source.replace('src="../js/data.js"','src="/auth.js"');
        res.setHeader('Content-Type',(html?'text/html':name.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8');
        return res.end(source);
      }
      if (!name.startsWith('api/')) return send(404,null,'NOT_FOUND','Không tìm thấy.');
      const action = name.slice(4);
      if (req.method!==(['snapshot','session','live'].includes(action)?'GET':'POST'))
        return send(405,null,'METHOD','Sai phương thức.');
      let body = {};
      if (!read) {
        if (req.headers.origin!==origin || req.headers['content-type']?.split(';')[0]!=='application/json') return denied();
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          if ((size+=chunk.length)>65536) return send(413,null,'SIZE','Yêu cầu quá lớn.');
          chunks.push(chunk);
        }
        try { body=JSON.parse(Buffer.concat(chunks)); } catch { return invalid(); }
        if (!body || typeof body!=='object' || Array.isArray(body)) return invalid();
      }
      if (action==='login') {
        const {username,password} = body;
        if (!validName(username)||typeof password!=='string'||password.length>256) return invalid();
        for (const [id,slot] of failures) if (slot.until<=now()) failures.delete(id);
        const ip = req.socket.remoteAddress;
        for (const [id,max] of [['ip:'+ip,40],['user:'+username,6]]) {
          const slot = failures.get(id)||{count:0,until:now()+5*minute};
          failures.set(id,slot);
          if (++slot.count>max) return send(429,null,'RATE_LIMIT','Thử lại sau 5 phút.');
        }
        const row = db.prepare('SELECT * FROM accounts WHERE name=?').get(username);
        const digest = await key(password,row?.salt||'00000000000000000000000000000000');
        if (!row || !timingSafeEqual(digest,row.digest))
          return send(401,null,'LOGIN_FAILED','Sai tài khoản hoặc mật khẩu.');
        failures.delete('user:'+username);
        const slot = failures.get('ip:'+ip);
        if (slot) slot.count = Math.max(0,slot.count-1);
        const raw = randomBytes(32).toString('hex');
        db.prepare('DELETE FROM sessions WHERE id=? OR idle<=? OR expires<=?').run(sid,now(),now());
        const saved = db.prepare('INSERT INTO sessions SELECT ?,name,?,? FROM accounts WHERE name=? AND salt=?')
          .run(hash(raw),now()+480*minute,now()+30*minute,username,row.salt);
        if (!saved.changes) return denied();
        res.setHeader('Set-Cookie',cookie+'='+raw+flags+'; Max-Age=28800');
        return send(200,{username,role:row.role});
      }
      if (action==='logout') {
        db.prepare('DELETE FROM sessions WHERE id=?').run(sid);
        res.setHeader('Set-Cookie',cookie+'='+flags+'; Max-Age=0');
        return send(200,{loggedOut:true});
      }
      const user = current();
      if (!user) return send(401,null,'UNAUTHENTICATED','Vui lòng đăng nhập lại.');
      if (action!=='live') {
        db.prepare('UPDATE sessions SET idle=? WHERE id=?').run(now()+30*minute,sid);
        res.setHeader('X-Session-Remaining',String(Math.min(30*minute,user.expires-now())));
      }
      if (action==='session') return send(200,{username:user.name,role:user.role,expires:user.expires});
      function execute() {
        const before = state();
        const instant = now();
        res.setHeader('X-Next-Minute',String(minute-instant%minute));
        const local = new Date(instant+7*3600000).toISOString();
        return run(seed,{
          now:local.slice(0,16)+':00+07:00',
          workers:permissions[user.role].includes('manageHousekeeping')
            ? db.prepare('SELECT name FROM accounts WHERE role=? ORDER BY name').all('Buồng phòng').map(x=>x.name) : [],
          username:user.name,role:user.role,guestId:user.guest,revision:before.revision,db:JSON.parse(before.payload),
          commit(next,revision,previous) {
            if (!current()) throw Error('SESSION_EXPIRED');
            const saved = db.prepare('UPDATE hotel SET revision=?,payload=? WHERE id=1 AND revision=?')
              .run(revision,JSON.stringify(next),before.revision);
            if (!saved.changes) throw Error('STALE_REVISION');
            record(user,action,revision,previous,next,{
              request_id:typeof body.request_id==='string' ? body.request_id : undefined
            });
          }
        },action==='live'?'snapshot':action,body);
      }
      const result = read || action==='guestAvailability' ? execute() : transaction(execute);
      send(result.status,result.data,result.error?.code,result.error?.message);
    } catch(e) {
      if (e.message==='SESSION_EXPIRED') return send(401,null,'UNAUTHENTICATED','Vui lòng đăng nhập lại.');
      if (e.message==='STALE_REVISION') return send(409,null,'STALE_REVISION','Tải lại dữ liệu trước khi thao tác.');
      if (e.errcode===5 || e.errcode===6) return send(503,null,'DB_BUSY','Dữ liệu đang được cập nhật. Vui lòng thử lại.');
      send(500,null,'SERVER_ERROR','Không thể xử lý yêu cầu.');
    }
  });
  return {server,account,revoke,...maintenance,close:()=>db.close()};
}
module.exports = openHotel;
if (require.main===module) {
  const dir = process.env.HOTEL_DATA_DIR || path.join(__dirname,'.private');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const port = Number(process.env.PORT||3000);
  const origin = process.env.HOTEL_ORIGIN||'http://127.0.0.1:'+port;
  if (new URL(origin).origin!==origin || !/^https:\/\//.test(origin) && origin!=='http://127.0.0.1:'+port)
    throw Error('HOTEL_ORIGIN phải là origin HTTPS hoặc địa chỉ loopback mặc định.');
  const hotel = openHotel(path.join(dir,'hotel.sqlite'),origin);
  const [command,name,role,guest] = process.argv.slice(2);
  if (command==='account') hotel.account(name,role,process.env.HOTEL_PASSWORD,guest)
    .then(()=>console.log('Đã lưu tài khoản và thu hồi các phiên cũ.'))
    .catch(e=>{console.error(e.message);process.exitCode=1;}).finally(hotel.close);
  else if (command==='revoke') {
    try {
      hotel.revoke(name);
      console.log('Đã thu hồi tài khoản và toàn bộ phiên đăng nhập.');
    } catch(e) { console.error(e.message); process.exitCode=1; }
    finally { hotel.close(); }
  }
  else if (['backup','restore','audit'].includes(command)) {
    try {
      if (command==='audit') console.log(JSON.stringify(hotel.audit(),null,2));
      else if (command==='backup') console.log(hotel.backup(name));
      else if (role==='--confirm') console.log(hotel.restore(name,path.join(dir,'before-'+randomBytes(10).toString('hex')+'.json')));
      else throw Error('Cần xác nhận bằng --confirm để phục hồi.');
    } catch(e) { console.error(e.message); process.exitCode=1; }
    finally { hotel.close(); }
  }
  else if (!command) hotel.server.listen(port,'127.0.0.1',()=>console.log(origin));
  else throw Error('Lệnh không hợp lệ.');
}
