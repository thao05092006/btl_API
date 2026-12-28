'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const openHotel=require('../server.cjs');

test('Mất phản hồi, mở lại SQLite, thu đồng thời và phục hồi không nhân đôi phòng hoặc tiền',async t=>{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'hotel-stability-'));
  const file=name=>path.join(dir,name);
  const origin='https://hotel.test';
  const password=require('node:crypto').randomBytes(24).toString('hex');
  const sessions={};
  let hotel,url;
  async function start(){
    hotel=openHotel(file('hotel.sqlite'),origin,()=>Date.parse('2026-12-28T10:00:00+07:00'));
    await new Promise(resolve=>hotel.server.listen(0,'127.0.0.1',resolve));
    url='http://127.0.0.1:'+hotel.server.address().port+'/api/';
  }
  async function stop(){
    if(!hotel) return;
    await new Promise(resolve=>hotel.server.close(resolve));
    hotel.close();
    hotel=null;
  }
  t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true});});
  async function send(user,action='snapshot',body,status=200){
    const res=await fetch(url+action,{
      headers:{origin,cookie:sessions[user]||'','content-type':'application/json'},
      method:body?'POST':'GET',body:JSON.stringify(body)
    });
    const result=await res.json();
    assert.equal(res.status,result.status);
    if(status!==null) assert.equal(res.status,status,user+' '+action+' '+JSON.stringify(result.error));
    if(res.status!==200) assert.equal(result.data,null);
    if(action==='login') sessions[user]=res.headers.get('set-cookie').split(';')[0];
    return result;
  }
  const login=username=>send(username,'login',{username,password});
  const snapshot=async()=> (await send('books')).data;
  await start();
  for(const [name,role] of Object.entries({guest:'Khách',desk:'Lễ tân',books:'Kế toán'})){
    await hotel.account(name,role,password,name==='guest'?'G1':undefined);
    await login(name);
  }
  // Drop the socket at response time, after the transaction has committed.
  async function loseReply(user,action,body){
    let status;
    hotel.server.prependOnceListener('request',(req,res)=>{
      res.end=()=>{status=res.statusCode;res.destroy();};
    });
    await assert.rejects(send(user,action,body),{name:'TypeError'});
    assert.equal(status,200);
  }
  const draft={revision:0,request_id:'room-1',arrival:'2026-12-29',departure:'2026-12-30',guest_count:1,room_id:'R12'};
  await loseReply('guest','reserveRoom',draft);
  const booked=await snapshot();
  const matches=s=>s.reservations.filter(r=>r.room_id==='R12');
  assert.equal(matches(booked).length,1);
  const id=matches(booked)[0].id;
  const folios=s=>s.folios.filter(f=>f.reservation_id===id);
  const folio_id=folios(booked)[0].id;
  const deposit={revision:1,request_id:'deposit-1',folio_id,amount:200000,method:'TRANSFER'};
  await loseReply('desk','pay',deposit);
  await stop();
  await assert.rejects(send('desk','pay',deposit),{name:'TypeError'});
  await start();
  const paid=await snapshot();
  assert.equal(paid.revision,2);
  assert.deepEqual([folios(paid)[0].paid_amount,folios(paid)[0].balance],[200000,650000]);
  assert.equal((await send('desk','pay',deposit,409)).error.code,'STALE_REVISION');
  await send('books','pay',{...deposit,revision:2},409);
  await send('guest','reserveRoom',{...draft,revision:2},409);
  assert.deepEqual(await snapshot(),paid);
  hotel.backup(file('deposit.json'));

  const charges=['desk','books'].map(user=>({...deposit,revision:2,amount:650000,request_id:'settle-'+user}));
  const results=await Promise.all(charges.map((body,i)=>send(i?'books':'desk','pay',body,null)));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const loser=results.findIndex(r=>r.status===409);
  assert.equal(results[loser].error.code,'STALE_REVISION');
  await send(loser?'books':'desk','pay',{...charges[loser],revision:3},409);
  const settled=await snapshot();
  assert.equal(settled.revision,3);
  assert.deepEqual(hotel.audit().map(e=>e.action),['reserveRoom','pay','pay']);
  hotel.restore(file('deposit.json'),file('safety.json'));
  await send('books','snapshot',undefined,401);
  await login('books');
  assert.deepEqual(await snapshot(),{...paid,revision:4});
  await send('books','pay',{...deposit,revision:4},409);
  hotel.restore(file('safety.json'),file('before-recovery.json'));
  await send('books','snapshot',undefined,401);
  await login('books');
  await login('guest');
  await send('books','pay',{...deposit,revision:5},409);
  await send('guest','reserveRoom',{...draft,revision:5},409);
  const restored=await snapshot();
  assert.deepEqual(restored,{...settled,revision:5});
  assert.equal(matches(restored).length,1);
  assert.equal(folios(restored).length,1);
  assert.deepEqual(restored.payments.filter(p=>p.folio_id===folio_id).map(p=>p.amount),[200000,650000]);
  for(const state of [restored,(await send('guest')).data]){
    const f=folios(state)[0];
    assert.deepEqual([f.total,f.paid_amount,f.balance],[850000,850000,0]);
  }
  assert.deepEqual(hotel.audit().map(e=>e.action),['reserveRoom','pay','pay','restore','restore']);
});
