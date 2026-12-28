'use strict';
const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
const openHotel = require('../server.cjs');
const password = require('node:crypto').randomBytes(24).toString('hex');
const start = Date.parse('2026-12-26T12:30:00+07:00');
let time = start, base;
const origin = 'https://hotel.test';
const hotel = openHotel(':memory:',origin,()=>time);
const cookies = {};
async function request(action,cookie='',body,expected=200,from=origin) {
  const response = await fetch(base+'/api/'+action,{
    method:body===undefined?'GET':'POST',headers:{cookie,origin:from,'content-type':'application/json'},
    body:JSON.stringify(body)
  });
  const result = await response.json();
  assert.equal(response.status,expected,action+' '+JSON.stringify(result.error));
  assert.equal(result.status,expected);
  if (expected!==200) assert.equal(result.data,null);
  return {data:result.data,cookie:response.headers.get('set-cookie')};
}
async function login(username,old='') {
  const {cookie} = await request('login',old,{username,password,role:'Admin',guest_id:'G9'});
  assert.match(cookie,/HttpOnly; SameSite=Strict; Secure/);
  return cookie.split(';')[0];
}
before(async()=>{
  await new Promise(resolve=>hotel.server.listen(0,'127.0.0.1',resolve));
  base = 'http://127.0.0.1:'+hotel.server.address().port;
  for (const [name,role,guest] of [['admin','Admin'],['desk','Lễ tân'],['books','Kế toán'],['a','Khách','G1'],['b','Khách','G3']]) {
    await hotel.account(name,role,password,guest);
    cookies[name] = await login(name);
  }
});
after(()=>{hotel.server.close();hotel.close();});
test('Chặn truy cập ẩn danh, mật khẩu sai và POST khác origin',async()=>{
  await request('snapshot','',undefined,401);
  await request('pay','',{},401);
  await request('login','',{username:'admin',password:'wrong'},401);
  await request('logout',cookies.admin,{},403,'https://another.test');
  await request('session',cookies.admin);
  await assert.rejects(hotel.account('bad','Khách',password,'G99999'));
});
test('Chỉ phục vụ trang được cấp quyền, không công khai dữ liệu và mã máy chủ',async()=>{
  for (const name of ['data.js','server.cjs','.private/hotel.sqlite','API.md'])
    assert.equal((await fetch(base+'/'+name)).status,404);
  assert.equal((await fetch(base+'/')).url,base+'/login');
  assert.equal((await fetch(base+'/bao-cao.html',{headers:{cookie:cookies.a}})).url,base+'/');
  for (const name of ['index','dat-phong','luu-tru','lich-phong','bao-cao','thanh-toan']) {
    const html = await (await fetch(base+'/'+name+'.html',{headers:{cookie:cookies.admin}})).text();
    assert.match(html,/src="\/auth.js"/);
    assert.doesNotMatch(html,/src="[^"]*data\.js"/);
  }
});
test('Chặn mọi API nhân viên cho khách và cấm lệnh mô phỏng kể cả Admin',async()=>{
  for (const action of ['create','update','delete','createBooking','updateBooking','cancelBooking','pay',
    'issueInvoice','reconcile','clean','checkin','checkout','time','extend','addService','transfer'])
    await request(action,cookies.a,{role:'Admin',id:'B4'},403);
  for (const action of ['role','reset','recoverSession','unknown','constructor','__proto__'])
    await request(action,cookies.admin,{revision:0},403);
  await request('create',cookies.desk,{},403);
  await request('reconcile',cookies.desk,{},403);
  await request('checkin',cookies.books,{},403);
  await request('reserveRoom',cookies.admin,{},403);
});
test('Hai tài khoản khách chỉ thấy hồ sơ, folio, thanh toán và hóa đơn của mình',async()=>{
  for (const [name,id] of [['a','G1'],['b','G3']]) {
    const {data:d} = await request('snapshot?guest_id=G9',cookies[name]);
    assert.deepEqual(d.guests.map(g=>g.id),[id]);
    assert.ok(d.reservations.length && d.reservations.every(r=>r.guest_id===id && !('history' in r) && !('note' in r)));
    assert.ok(d.folios.every(f=>d.reservations.some(r=>r.id===f.reservation_id)));
    assert.ok([...d.payments,...d.invoices].every(p=>d.folios.some(f=>f.id===p.folio_id)));
    assert.equal(d.role,'Khách');
  }
});
test('Đặt phòng gắn mã khách từ phiên, dùng chung revision với nhân viên',async()=>{
  const query={revision:0,arrival:'2026-12-29',departure:'2026-12-30',guest_count:1};
  const rooms = (await request('guestAvailability',cookies.a,query)).data;
  const body={...query,room_id:rooms[0].id,request_id:'guest-test'};
  await request('reserveRoom',cookies.a,{...body,guest_id:'G3'},422);
  const mine = (await request('reserveRoom',cookies.a,body)).data;
  const booking = mine.reservations.at(-1);
  assert.equal(booking.guest_id,'G1');
  const staff = (await request('snapshot',cookies.desk)).data;
  assert.equal(staff.revision,1);
  assert.equal(staff.reservations.at(-1).id,booking.id);
  assert.ok(!(await request('snapshot',cookies.b)).data.reservations.some(r=>r.id===booking.id));
  await request('cancelBooking',cookies.desk,{revision:0,id:booking.id},409);
  await request('cancelBooking',cookies.desk,{revision:1,id:booking.id});
});
test('HTML trước khi tải API không chứa tên hoặc mã hồ sơ khách',async()=>{
  const html = await (await fetch(base+'/',{headers:{cookie:cookies.a}})).text();
  assert.match(html,/id="staff-view" hidden/);
  const staff = (await request('snapshot',cookies.admin)).data;
  for (const guest of staff.guests) assert.ok(!html.includes(guest.name));
  assert.doesNotMatch(html,/\b(?:LT|DP)-\d+/);
});
test('Năm vai trò: kiểm tra quyền từng API trước revision và nội dung lệnh',async t=>{
  await hotel.account('worker','Buồng phòng',password);
  t.after(()=>hotel.revoke('worker'));
  const sessions={...cookies,worker:await login('worker')};
  const initial=(await request('snapshot',cookies.admin)).data;
  const rights = {
    'create update delete':['admin'],
    'createBooking updateBooking cancelBooking noShowBooking clean checkin checkout extend transfer time addService':['admin','desk'],
    'manageRoom processService':['admin','desk'],
    roomWork:['worker'],
    'issueInvoice reconcile refund':['admin','books'],
    'pay openShift closeShift':['admin','desk','books'],
    'guestAvailability reserveRoom requestService':['a'],
    'role reset recoverSession':[]
  };
  for (const [commands,allowed] of Object.entries(rights)) {
    for (const action of commands.split(' ')) {
      for (const name of ['admin','desk','books','a','worker']) {
        await request(action,sessions[name],{revision:-1,role:'Admin'},allowed.includes(name)?409:403);
      }
    }
  }
  assert.deepEqual((await request('snapshot',cookies.admin)).data,initial);
});
test('Thu hồi tài khoản trên hai thiết bị, giữ nguyên hồ sơ lưu trú',async()=>{
  await hotel.account('temporary','Khách',password,'G1');
  const first = await login('temporary'), second = await login('temporary');
  await request('session',first);
  hotel.revoke('temporary');
  await request('session',first,undefined,401);
  await request('snapshot',second,undefined,401);
  await request('login','',{username:'temporary',password},401);
  assert.equal((await request('snapshot',cookies.a)).data.guests[0].id,'G1');
});
test('Đăng nhập đổi phiên, đăng xuất thu hồi cookie cũ',async()=>{
  const next = await login('desk',cookies.desk);
  assert.notEqual(next,cookies.desk);
  await request('session',cookies.desk,undefined,401);
  await request('logout',next,{});
  await request('snapshot',next,undefined,401);
});
test('Đổi tài khoản thu hồi phiên, giới hạn thử sai',async()=>{
  await hotel.account('books','Kế toán',password+'x');
  await request('snapshot',cookies.books,undefined,401);
  for(let i=0;i<7;i++) await request('login','',{username:'books',password:'wrong'},i===6?429:401);
});
test('Hết hạn sau 30 phút không hoạt động và tối đa 8 giờ',async()=>{
  for(let i=1;i<=16;i++) {
    time+=29*60000;
    await request('session',cookies.admin);
  }
  await request('snapshot',cookies.a,undefined,401);
  time+=16*60000;
  await request('session',cookies.admin,undefined,401);
});

test('Hai lễ tân trên hai kết nối SQLite chỉ tạo một đặt phòng, khách và folio',async t=>{
  const fs = require('node:fs');
  const path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hotel-race-'));
  const file = path.join(dir,'hotel.sqlite');
  const servers = [];
  t.after(async()=>{
    for (const h of servers) {
      await new Promise(resolve=>h.server.close(resolve));
      h.close();
    }
    fs.rmSync(dir,{recursive:true,force:true});
  });
  async function desk(name) {
    const h = openHotel(file,origin,()=>start);
    servers.push(h);
    await h.account(name,'Lễ tân',password);
    await new Promise(resolve=>h.server.listen(0,'127.0.0.1',resolve));
    const url = 'http://127.0.0.1:'+h.server.address().port+'/api/';
    const headers = {origin,'content-type':'application/json'};
    const send = (action,body)=>fetch(url+action,{headers,method:body?'POST':'GET',body:JSON.stringify(body)});
    const login = await send('login',{username:name,password});
    headers.cookie = login.headers.get('set-cookie').split(';')[0];
    await login.json();
    return async(action='snapshot',body)=>{
      const response = await send(action,body);
      const result = await response.json();
      assert.equal(response.status,result.status);
      return result;
    };
  }
  const desks = await Promise.all([desk('desk1'),desk('desk2')]);
  const initial = (await desks[0]()).data;
  assert.deepEqual((await desks[1]()).data,initial);
  const drafts = desks.map((_,i)=>({revision:initial.revision,room_id:'R12',guest_name:'Khách '+i,
    guest_count:2,unit:'NIGHT',start_at:'2026-12-26T14:00:00+07:00',end_at:'2026-12-27T12:00:00+07:00',
    request_id:'race-'+i}));
  const results = await Promise.all(desks.map((call,i)=>call('createBooking',drafts[i])));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const lost = results.findIndex(r=>r.status===409);
  assert.equal(results[lost].error.code,'STALE_REVISION');
  assert.equal(results[lost].data,null);
  const retry = desks[lost];
  const saved = (await retry()).data;
  assert.equal(saved.revision,initial.revision+1);
  for (const key of ['guests','reservations','folios']) assert.equal(saved[key].length,initial[key].length+1);
  assert.equal(saved.guests.at(-1).name,drafts[1-lost].guest_name);
  assert.equal(saved.folios.at(-1).reservation_id,saved.reservations.at(-1).id);
  const draft = {...drafts[lost],revision:saved.revision};
  const overlap = await retry('createBooking',draft);
  assert.equal(overlap.status,409);
  assert.equal(overlap.error.code,'CONFLICT');
  assert.match(overlap.error.message,/trùng lịch/);
  assert.deepEqual((await desks[1-lost]()).data,saved);
  const next = {...draft,start_at:draft.end_at,end_at:'2026-12-28T12:00:00+07:00'};
  const db = new (require('node:sqlite').DatabaseSync)(file);
  try {
    db.exec("CREATE TRIGGER reject_write AFTER UPDATE ON hotel BEGIN SELECT RAISE(ABORT,'test'); END");
    assert.equal((await retry('createBooking',next)).status,500);
    assert.deepEqual((await desks[1-lost]()).data,saved);
    db.exec('DROP TRIGGER reject_write');
  } finally { db.close(); }
  const adjacent = await retry('createBooking',next);
  assert.equal(adjacent.status,200);
  assert.equal(adjacent.data.revision,saved.revision+1);
});

test('Sao lưu và phục hồi tiền, nhật ký, phiên và dữ liệu trên máy mới',async t=>{
  const fs = require('node:fs'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hotel-recovery-'));
  const file = name=>path.join(dir,name);
  const h = openHotel(file('hotel.sqlite'),origin,()=>time);
  const db = new (require('node:sqlite').DatabaseSync)(file('hotel.sqlite'));
  t.after(async()=>{
    await new Promise(resolve=>h.server.close(resolve));
    db.close(); h.close();
    fs.rmSync(dir,{recursive:true,force:true});
  });
  await h.account('cashier','Kế toán',password);
  await new Promise(resolve=>h.server.listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:'+h.server.address().port+'/api/';
  const headers = {origin,'content-type':'application/json'};
  async function call(action,body,status=200) {
    const res = await fetch(url+action,{headers,method:body?'POST':'GET',body:JSON.stringify(body)});
    const result = await res.json();
    assert.equal(res.status,status,JSON.stringify(result.error));
    if (action==='login') headers.cookie = res.headers.get('set-cookie').split(';')[0];
    return result.data;
  }
  const signin = ()=>call('login',{username:'cashier',password});
  await signin();
  const pay = revision=>({revision,folio_id:'F4',amount:50000,method:'CASH',request_id:'receipt-'+revision});
  const initial = await call('snapshot');
  db.exec("CREATE TRIGGER reject_log BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT,'test'); END");
  await call('pay',pay(0),500);
  assert.deepEqual(await call('snapshot'),initial);
  db.exec('DROP TRIGGER reject_log');
  const paid = await call('pay',pay(0));
  await call('pay',pay(0),409);
  assert.equal(h.audit().length,1);
  const [event] = h.audit();
  assert.equal(event.actor,'cashier');
  assert.equal(event.role,'Kế toán');
  assert.equal(event.at,new Date(time).toISOString());
  assert.equal(event.action,'pay');
  assert.ok(event.changes.every(c=>['payments','folios'].includes(c.table)));
  assert.equal(event.changes.find(c=>c.table==='payments').fields.amount.to,50000);
  const backup = file('copy.json');
  h.backup(backup);
  assert.throws(()=>h.backup(backup),/EEXIST/);
  const raw = fs.readFileSync(backup,'utf8');
  assert.ok(!raw.includes(password) && !raw.includes(headers.cookie.split('=')[1]));
  const latest = await call('pay',pay(1));
  const bad = JSON.parse(raw);
  bad.data.db.payments.at(-1).amount++;
  fs.writeFileSync(file('bad.json'),JSON.stringify(bad));
  assert.throws(()=>h.restore(file('bad.json'),file('unused')),/checksum/);
  assert.deepEqual(await call('snapshot'),latest);
  const restored = h.restore(backup,file('safety.json'));
  assert.equal(restored.revision,3);
  await call('snapshot',undefined,401);
  await signin();
  assert.deepEqual(await call('snapshot'),{...paid,revision:3});
  assert.deepEqual(h.audit().map(e=>e.action),['pay','pay','restore']);
  assert.equal(h.audit().at(-1).changes.find(c=>c.table==='payments').op,'delete');
  await call('pay',{...pay(0),revision:3},409);
  const fresh = openHotel(file('new.sqlite'),origin);
  try {
    fresh.restore(backup,file('empty.json'));
    assert.deepEqual(fresh.audit()[0],event);
    fresh.backup(file('verify.json'));
    assert.deepEqual(JSON.parse(fs.readFileSync(file('verify.json'))).data.db,JSON.parse(raw).data.db);
  } finally { fresh.close(); }
  h.restore(file('safety.json'),file('second.json'));
  await signin();
  assert.deepEqual(await call('snapshot'),{...latest,revision:4});
});

test('Đúng hạn, quá giờ và demo dùng hai đồng hồ độc lập',async()=>{
  require('../js/dashboard.js');
  time = Date.parse('2026-12-26T05:00:59Z');
  const cookie = await login('admin');
  const read = async()=> (await request('live',cookie)).data;
  const before = await read();
  const room = data=>dashboardState(data).stays.find(s=>s.id==='LT-104');
  assert.equal(room(before).status,'departing');
  time+=1000;
  const after = await read();
  assert.equal(after.now,'2026-12-26T12:01:00+07:00');
  assert.equal(room(after).overdueMinutes,1);
  assert.equal(room(after).status,'overdue');
  assert.equal(after.revision,before.revision);
  const sections = HotelAPI.schedule(after,{status:'overdue'}).data.sections;
  assert.equal(sections[0].rooms[0].primary.overdueMinutes,1);
  assert.equal((await hotelApi()).data.now,'2026-12-26T12:30:00+07:00');
});
test('Qua giao thừa UTC+7 đổi ngày, biểu đồ, báo cáo và giờ thu tiền',async()=>{
  time = Date.parse('2026-12-31T16:59:59Z');
  const cookie = await login('admin');
  const before = (await request('snapshot',cookie)).data;
  assert.equal(before.hotel.snapshotDate,'31/12/2026');
  time+=1000;
  const next = (await request('live',cookie)).data;
  assert.equal(next.hotel.snapshotLabel,'00:00 ngày 01/01/2027');
  assert.equal(next.hotel.snapshotWeekday,'Thứ Sáu');
  assert.equal(next.occupancy30Days.at(-2).date,'31/12');
  assert.equal(next.occupancy30Days.at(-1).date,'01/01');
  assert.equal(next.occupancy30Days.length,30);
  assert.equal(next.occupancy30Days.at(-2).occupied,9);
  assert.equal(HotelAPI.report(next).data.to,'2027-01-01');
  assert.equal(next.revision,before.revision);
  const payment = {revision:next.revision,folio_id:'F4',amount:1000,method:'CASH',request_id:'clock-receipt'};
  await request('pay',cookie,{...payment,now:before.now},422);
  const paid = (await request('pay',cookie,payment)).data;
  assert.equal(paid.payments.at(-1).paid_at,next.now);
  assert.equal(HotelAPI.report(paid).data.days.at(-1).received,1000);
});
test('Đọc nền không gia hạn phiên và vẫn giới hạn dữ liệu khách',async()=>{
  await request('live','',undefined,401);
  const cookie = await login('a');
  time+=29*60000;
  const view = (await request('live',cookie)).data;
  assert.deepEqual(view.guests.map(g=>g.id),['G1']);
  assert.deepEqual(view.occupancy30Days,[]);
  time+=60000;
  await request('live',cookie,undefined,401);
});

test('Trang tự đồng bộ theo phút, giữ drawer đang nhập và cập nhật khi quay lại',async()=>{
  const events = {};
  let scheduled, delay, dialog = false, reads = 0;
  const window = {addEventListener(){}};
  const document = {
    getElementById:()=>null, createElement:()=>({setAttribute(){}}),
    querySelector:s=>s==='dialog[open]'?dialog:{after(){}},
    addEventListener:(name,fn)=>events[name]=fn
  };
  let data = {role:'Admin',revision:1,now:'23:59'};
  const fetch = async url=>{
    assert.equal(url,'/api/live');
    reads++;
    return {ok:true,headers:{get:()=>3000},json:async()=>({data:{...data,now:'00:00'}})};
  };
  require('node:vm').runInNewContext(require('node:fs').readFileSync('js/auth.js','utf8'),{
    document,window,fetch,AbortSignal,clearTimeout(){scheduled=null;},
    setTimeout(fn,ms){scheduled=fn;delay=ms;}
  });
  window.watchHotelTime(()=>data,next=>data=next);
  dialog=true;
  await scheduled();
  assert.equal(reads,0);
  dialog=false;
  events.close();
  await scheduled();
  assert.equal(data.now,'00:00');
  assert.equal(delay,3100);
  document.hidden=true;
  events.visibilitychange();
  assert.equal(scheduled,null);
  document.hidden=false;
  events.visibilitychange();
  assert.equal(delay,0);
  await scheduled();
  assert.equal(reads,2);
});

test('SQLite dùng giờ máy chủ khi báo vắng và chặn nhận phòng trên phiên cũ',async()=>{
  time=Date.parse('2026-12-26T14:59:59+07:00');
  const desk=await login('desk'), admin=await login('admin');
  const before=(await request('snapshot',desk)).data;
  const body={id:'DP-103',revision:before.revision,reason:'Không liên lạc được',request_id:'noshow-sqlite'};
  await request('noShowBooking',desk,body,409);
  time+=1000;
  const after=(await request('noShowBooking',desk,body)).data;
  assert.equal(after.revision,before.revision+1);
  await request('checkin',admin,{id:body.id,revision:before.revision},409);
  const saved=(await request('snapshot',admin)).data;
  assert.equal(saved.reservations.find(r=>r.id===body.id).status,'NO_SHOW');
  assert.deepEqual(saved.payments,before.payments);
});

test('SQLite chỉ cho kế toán và Admin duyệt hoàn, chặn ghi trùng và ẩn thông tin nội bộ',async()=>{
  await hotel.account('refunds','Kế toán',password);
  const books=await login('refunds'), admin=await login('admin'), guest=await login('b'), desk=await login('desk');
  const {revision}=(await request('snapshot',books)).data;
  const body={revision,folio_id:'F3',payment_id:'P3',amount:10000,reason:'Hoàn sau đối soát',request_id:'sql-refund'};
  for(const cookie of [guest,desk]) await request('refund',cookie,body,403);
  await request('refund',books,{...body,request_id:undefined},422);
  const result=(await request('refund',books,body)).data;
  assert.equal(result.payments.at(-1).approved_by,'refunds');
  await request('refund',admin,body,409);
  await request('refund',admin,{...body,revision:result.revision},409);
  const view=(await request('snapshot',guest)).data;
  const p=view.payments.at(-1);
  assert.equal(p.original_payment_id,'P3');
  for(const key of ['reason','approved_by','request_id']) assert.ok(!(key in p));
  assert.equal(view.folios.find(f=>f.id==='F3').balance,-840000);
  require('../js/dashboard.js');
  const closed=dashboardState(view).closedBookings.find(b=>b.id==='DP-103');
  assert.equal(closed.refunded,10000);
  assert.equal(closed.refundDue,840000);
});

test('SQLite ca chung qua nửa đêm, chặn đóng theo số cũ và ghi nhật ký bàn giao',async()=>{
  time=Date.parse('2026-12-28T23:59:00+07:00');
  const desk=await login('desk'), admin=await login('admin'), guest=await login('b');
  const {revision}=(await request('snapshot',desk)).data;
  const open={revision,opening_cash:20000,request_id:'sql-open'};
  await request('openShift',guest,open,403);
  const s=(await request('openShift',desk,open)).data.shifts.at(-1);
  assert.equal(s.opened_by,'desk');
  await request('openShift',admin,open,409);
  time+=120000;
  const paid=(await request('refund',admin,{revision:revision+1,folio_id:'F3',payment_id:'P3',
    amount:1000,reason:'Hoàn cọc',refund_method:'CASH',request_id:'sql-ca-refund'})).data;
  const close={revision:revision+1,shift_id:s.id,actual:{CASH:19000,CARD:0,TRANSFER:0},
    handover_to:'Mai',note:'Đã kiểm quỹ',request_id:'sql-close'};
  await request('closeShift',guest,close,403);
  await request('closeShift',desk,close,409);
  const end=(await request('closeShift',admin,{...close,revision:paid.revision})).data.shifts.at(-1);
  assert.equal(end.closed_by,'admin');
  assert.equal(end.difference.CASH,0);
  assert.notEqual(s.opened_at.slice(0,10),end.closed_at.slice(0,10));
  assert.equal(hotel.audit().at(-1).changes.find(c=>c.table==='shifts').fields.status.to,'CLOSED');
  const view=(await request('snapshot',guest)).data;
  assert.ok(!view.shifts && !view.payments.at(-1).shift_id);
});

test('Phục hồi SQLite giữ số đối soát, người bàn giao và giao dịch theo ca',()=>{
  const fs=require('node:fs'), path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hotel-shifts-'));
  const file=name=>path.join(dir,name);
  const copy=openHotel(':memory:',origin,()=>time);
  try {
    hotel.backup(file('source.json'));
    copy.restore(file('source.json'),file('safety.json'));
    copy.backup(file('copy.json'));
    const read=name=>JSON.parse(fs.readFileSync(file(name),'utf8')).data.db;
    const original=read('source.json'), restored=read('copy.json');
    assert.deepEqual(restored.shifts,original.shifts);
    assert.deepEqual(restored.payments,original.payments);
    const last=restored.shifts.at(-1);
    assert.equal(last.handover_to,'Mai');
    assert.equal(last.expected.CASH,19000);
    assert.equal(restored.payments.at(-1).shift_id,last.id);
  } finally {
    copy.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('SQLite giới hạn việc theo tài khoản, thu hồi quyền khi giao lại và ghi nhật ký',async()=>{
  for(const name of ['hk1','hk2']) await hotel.account(name,'Buồng phòng',password);
  const one=await login('hk1'),two=await login('hk2'),desk=await login('desk');
  const view=async cookie=>(await request('snapshot',cookie)).data;
  const page=await fetch(base+'/luu-tru.html',{headers:{cookie:one}});
  assert.equal(page.url,base+'/buong-phong.html');
  assert.match(await page.text(),/src="\/auth.js"/);
  for (const action of ['manageRoom','role','checkin','pay','clean','createBooking','update','openShift'])
    await request(action,one,{},403);
  const d=await view(desk);
  assert.deepEqual(d.workers,['hk1','hk2']);
  const id=d.rooms.find(r=>r.housekeeping==='CLEAN' && !d.reservations.some(x=>x.room_id===r.id && x.status==='CHECKED_IN')).id;
  const assign={id,op:'assign',revision:d.revision,assignee:'desk'};
  await request('manageRoom',desk,assign,422);
  const first=(await request('manageRoom',desk,{...assign,assignee:'hk1'})).data;
  const startWork={id,revision:first.revision,op:'start',assignee:'hk1'};
  await request('roomWork',two,startWork,403);
  assert.deepEqual((await view(two)).rooms,[]);
  assert.deepEqual(Object.keys(await view(one)).sort(),['now','permissions','revision','role','rooms']);
  const started=(await request('roomWork',one,startWork)).data;
  assert.equal(started.rooms[0].housekeeping,'CLEANING');
  await request('manageRoom',desk,{...assign,assignee:'hk2',revision:started.revision});
  await request('roomWork',one,{id,revision:started.revision,op:'finish'},409);
  const next=await view(two);
  await request('roomWork',one,{id,revision:next.revision,op:'finish'},403);
  assert.equal(next.rooms[0].housekeeping,'DIRTY');
  assert.equal(hotel.audit().at(-1).changes[0].fields.assignee.to,'hk2');
});
test('SQLite cô lập yêu cầu theo khách, hai nhân viên cùng hoàn tất chỉ ghi một dòng phí',async()=>{
  await hotel.account('service-books','Kế toán',password);
  const [a,b,desk,admin,books]=await Promise.all(['a','b','desk','admin','service-books'].map(n=>login(n)));
  const view=async cookie=>(await request('snapshot',cookie)).data;
  const before=await view(a);
  const body={id:'B1',service_id:'S4',quantity:2,revision:before.revision,request_id:'sql-service'};
  await request('requestService',b,body,403);
  const pending=(await request('requestService',a,body)).data;
  const folio=d=>d.folios.find(f=>f.reservation_id==='B1');
  const service_request_id=folio(pending).service_requests[0].id;
  assert.ok(!(await view(b)).folios.some(f=>f.service_requests?.length));
  const accept={id:'B1',service_request_id,op:'accept',request_id:'sql-accept',revision:pending.revision};
  for (const cookie of [a,books]) await request('processService',cookie,accept,403);
  const accepted=(await request('processService',desk,accept)).data;
  assert.equal(folio(await view(a)).service_requests[0].status,'ACCEPTED');
  const responses=await Promise.all([desk,admin].map((cookie,i)=>fetch(base+'/api/processService',{
    method:'POST',headers:{cookie,origin,'content-type':'application/json'},
    body:JSON.stringify({...accept,op:'complete',revision:accepted.revision,request_id:'sql-complete-'+i})
  })));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const f=folio(await view(a));
  assert.equal(f.items.filter(i=>i.service_request_id===service_request_id).length,1);
  assert.equal(f.balance,folio(before).balance+100000);
  assert.equal(f.service_requests[0].closed_by,undefined);
});
