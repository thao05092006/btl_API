'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const openHotel=require('../server.cjs');

test('E2E HTTP/SQLite: đặt và cọc đến trả phòng, dọn cả hai phòng và đối chiếu báo cáo',async t=>{
  const origin='https://hotel.test';
  let now=Date.parse('2026-12-28T10:00:00+07:00');
  const hotel=openHotel(':memory:',origin,()=>now);
  await new Promise(resolve=>hotel.server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{
    await new Promise(resolve=>hotel.server.close(resolve));
    hotel.close();
  });
  const url='http://127.0.0.1:'+hotel.server.address().port+'/api/';
  const password=require('node:crypto').randomBytes(24).toString('hex');
  const sessions={};
  async function send(user,action='snapshot',body){
    const response=await fetch(url+action,{
      headers:{origin,cookie:sessions[user]||'','content-type':'application/json'},
      method:body?'POST':'GET',body:JSON.stringify(body)
    });
    const result=await response.json();
    assert.equal(response.status,200,user+' '+action+' '+JSON.stringify(result.error));
    if(action==='login') sessions[user]=response.headers.get('set-cookie').split(';')[0];
    return result.data;
  }
  const login=user=>send(user,'login',{username:user,password});
  for(const [user,role] of Object.entries({guest:'Khách',desk:'Lễ tân',books:'Kế toán',worker:'Buồng phòng'})){
    await hotel.account(user,role,password,user==='guest'?'G1':undefined);
    await login(user);
  }
  let state=await send('desk');
  async function write(user,action,values){
    const revision=state.revision;
    const key=action==='issueInvoice'?{}:{request_id:'journey-'+revision};
    state=await send(user,action,{revision,...key,...values});
    assert.equal(state.revision,revision+1,action);
  }
  await write('guest','reserveRoom',{arrival:'2026-12-29',departure:'2026-12-30',guest_count:1,room_id:'R12'});
  const {id}=state.reservations.find(r=>r.room_id==='R12');
  const booking=d=>d.reservations.find(r=>r.id===id);
  const folio=d=>d.folios.find(f=>f.reservation_id===id);
  const room=rid=>state.rooms.find(r=>r.id===rid);
  const folio_id=folio(state).id;
  assert.equal(booking(state).status,'CONFIRMED');
  await write('desk','pay',{folio_id,amount:200000,method:'TRANSFER'});
  assert.equal(state.payments.at(-1).kind,'DEPOSIT');
  assert.equal(folio(state).balance,650000);

  now=Date.parse('2026-12-29T14:00:00+07:00');
  await login('desk');
  await login('guest');
  await write('desk','checkin',{id});
  assert.equal(booking(state).status,'CHECKED_IN');
  await write('guest','requestService',{id,service_id:'S4',quantity:2});
  const service_request_id=folio(state).service_requests[0].id;
  for(const op of ['accept','complete']) await write('desk','processService',{id,service_request_id,op});
  assert.equal(folio(state).balance,750000);
  await write('desk','transfer',{id,room_id:'R8',apply_rate:true,expected_delta:250000});
  assert.equal(booking(state).room_id,'R8');
  assert.equal(room('R12').housekeeping,'DIRTY');
  assert.equal(folio(state).balance,1000000);

  now=Date.parse('2026-12-30T12:05:00+07:00');
  for(const user of Object.keys(sessions)) await login(user);
  await write('desk','extend',{id,fee:150000,note:'Gia hạn hai giờ',expected_delta:150000});
  assert.equal(booking(state).end_at,'2026-12-30T14:00:00+07:00');
  assert.equal(folio(state).balance,1150000);
  await write('books','pay',{folio_id,amount:1150000,method:'CARD'});
  await write('desk','checkout',{id,note:'Đã thanh toán'});
  assert.equal(booking(state).status,'CHECKED_OUT');
  await write('books','issueInvoice',{folio_id});
  const invoice=state.invoices.find(i=>i.folio_id===folio_id);
  assert.deepEqual([invoice.status,invoice.total,invoice.balance],['ISSUED',1350000,0]);
  for(const rid of ['R12','R8']){
    assert.equal(room(rid).housekeeping,'DIRTY');
    await write('desk','manageRoom',{id:rid,op:'assign',assignee:'worker'});
    for(const [op,status] of [['start','CLEANING'],['finish','INSPECTION']]){
      await write('worker','roomWork',{id:rid,op});
      assert.equal(room(rid).housekeeping,status);
    }
    await write('desk','manageRoom',{id:rid,op:'approve'});
    assert.equal(room(rid).housekeeping,'CLEAN');
  }
  const guest=folio(await send('guest'));
  assert.deepEqual([guest.total,guest.paid_amount,guest.balance],[1350000,1350000,0]);
  const books=await send('books');
  const f=folio(books);
  assert.deepEqual([f.room_amount,f.service_amount,f.late_fee,f.balance],[1100000,100000,150000,0]);
  const report=HotelAPI.report(books,{from:'2026-12-28',to:'2026-12-30'}).data;
  assert.deepEqual(report.days.map(d=>[d.revenue,d.received,d.debt,d.provisional]),
    [[0,200000,0,0],[1350000,0,0,0],[0,1150000,0,0]]);
  assert.deepEqual(report.days[1].folios,[folio_id]);
  assert.equal(report.totals.received,1350000);
});
