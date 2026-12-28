const assert = require('node:assert/strict');
const test = require('node:test');
require('../js/data.js');
const seed = global.HotelSeed;
require('../js/api.js');
require('../js/dashboard.js');
function session(storage, fixture=seed) {
  const api = HotelAPI.create(HotelAPI.mock(fixture,storage));
  return async (action='snapshot',params={},status=200) => {
    const {data:{revision}} = await api();
    const res = await api(action,{revision,...params});
    assert.equal(res.status,status,JSON.stringify(res.error));
    assert.equal(Boolean(res.error),status!==200);
    return res.data;
  };
}
test('9 thực thể, khóa ngoại và Dashboard',async()=>{
  const data = await session()();
  assert.equal(Object.keys(seed.db).length,9);
  for (const rows of Object.values(seed.db)) assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  for (const row of [...data.payments,...data.invoices]) assert(data.folios.some(f=>f.id===row.folio_id));
  const state = dashboardState(data);
  assert.equal(state.rooms.length,12);
  assert.equal(state.stays.length,9);
  assert.equal(state.arrivals.length,2);
  assert.equal(state.stays.filter(s=>s.status==='overdue').length,1);
  assert.equal(state.stays.filter(s=>s.status==='departing').length,2);
  data.rooms.length=0;
  assert.equal((await hotelApi()).data.rooms.length,12);
});
test('Trả phòng giữ nguyên giao dịch, loại phòng bẩn khỏi cổng khách',async()=>{
  const call=session(), before=await call();
  const out=await call('checkout',{id:'B4',note:'',fee:150000});
  assert.deepEqual(out.payments,before.payments);
  assert.equal(out.folios.find(f=>f.id==='F4').balance,150000);
  assert.equal(out.rooms[3].housekeeping,'DIRTY');
  assert.equal(dashboardState(out).rooms[3].status,'available');
  await call('checkout',{id:'B4',note:''},409);
  const guest=await call('role',{role:'Khách'});
  assert.deepEqual(guest.rooms.map(r=>r.number),['103','304']);
  assert.equal(guest.guests.length,1);
  assert.equal(guest.reservations.length,1);
  assert.equal(guest.folios.length,1);
  assert.equal(guest.payments.length,1);
  assert.equal(guest.invoices.length,0);
  assert.doesNotMatch(JSON.stringify(guest),/Nguyễn Minh An|DP-204/);
  await call('clean',{id:'R4'},403);
  await call('reset',{},403);
  await call('role',{role:'Lễ tân'});
  assert.equal((await call('clean',{id:'R4'})).rooms[3].housekeeping,'CLEAN');
});
test('Nhận phòng liên kết booking, lưu phiên và chống gửi trùng',async()=>{
  const storage={getItem(){return this.value},setItem(k,v){this.value=v}};
  const call=session(storage);
  await call('role',{role:'Lễ tân'});
  await call('time',{id:'DP-103',time:'25:30'},422);
  await call('time',{id:'DP-103',time:'16:30'});
  const result=await call('checkin',{id:'DP-103'});
  const room=dashboardState(result).rooms[2];
  assert.equal(room.status,'occupied');
  assert.equal(room.bookingId,undefined);
  assert.equal(dashboardState(await session(storage)()).stays.find(s=>s.id===room.stayId).reservationId,'DP-103');
  await call('checkin',{id:'DP-103'},409);
  await call('checkin',{id:'DP-204',revision:0},409);
  await call('reconcile',{id:'DP-103'},403);
  await call('role',{role:'Admin'});
  assert.equal(dashboardState(await call('reset')).stays.length,9);
});
test('Từ chối phòng chưa dọn hoặc đang có khách',async()=>{
  const fixture=structuredClone(seed);
  fixture.db.rooms[2].housekeeping='DIRTY';
  await session(null,fixture)('checkin',{id:'DP-103'},409);
  fixture.db.rooms[2].housekeeping='CLEAN';
  fixture.db.reservations[0].room_id='R3';
  await session(null,fixture)('checkin',{id:'DP-103'},409);
});
test('Kế toán chỉ đối chiếu, kiểm tra mã lỗi và gia hạn',async()=>{
  const call=session();
  await call('role',{role:'__proto__'},422);
  await call('checkout',{id:'invalid'},404);
  await call('extend',{id:'B4',fee:-1,note:''},422);
  assert.equal(dashboardState(await call('extend',{id:'B4',note:''})).rooms[3].status,'departing');
  await call('role',{role:'Kế toán'});
  for(const action of ['checkin','checkout','extend','time','clean','reset']) await call(action,{},403);
  assert.equal((await call('reconcile',{id:'B4'})).folios[3].reconciled,true);
});
test('Ba phòng quá giờ, cập nhật từng hồ sơ sau trả phòng và gia hạn',async()=>{
  const fixture=structuredClone(seed);
  fixture.meta.now='2026-12-26T14:17:00+07:00';
  const call=session(null,fixture);
  const alerts=data=>dashboardState(data).stays.filter(s=>s.status==='overdue')
    .map(s=>[s.id,s.overdueMinutes,s.statusLabel]);
  assert.deepEqual(alerts(await call()),[
    ['LT-104',137,'Quá 137 phút'],['LT-202',77,'Quá 77 phút'],['LT-301',17,'Quá 17 phút']
  ]);
  assert.deepEqual(alerts(await call('checkout',{id:'B4',note:''})),[
    ['LT-202',77,'Quá 77 phút'],['LT-301',17,'Quá 17 phút']
  ]);
  assert.deepEqual(alerts(await call('extend',{id:'B6',note:''})),[['LT-301',17,'Quá 17 phút']]);
  assert.deepEqual(alerts(await call('checkout',{id:'B9',note:''})),[]);
});
test('Đúng hạn, trễ dưới một phút và quá giờ qua đêm',async()=>{
  const data=await session()();
  const stayAt=now=>dashboardState({...data,now}).stays.find(s=>s.id==='LT-104');
  assert.equal(stayAt('2026-12-26T12:00:00+07:00').status,'departing');
  assert.equal(stayAt('2026-12-26T12:00:59+07:00').statusLabel,'Quá dưới 1 phút');
  assert.equal(stayAt('2026-12-27T00:05:00+07:00').overdueMinutes,725);
});
test('HTTP dùng cùng hợp đồng, xử lý lỗi mạng',async()=>{
  const send=async(url,opts)=>{
    assert.equal(url,'/hotel/checkin');
    assert.equal(opts.method,'POST');
    return new Response(JSON.stringify({error:{code:'CONFLICT',message:'Trùng'}}),{status:409});
  };
  assert.equal((await HotelAPI.create(HotelAPI.http('/hotel',send))('checkin',{})).error.code,'CONFLICT');
  assert.equal((await HotelAPI.create(async()=>{throw Error()})()).status,503);
});

test('CRUD loại phòng và phòng, giữ lịch sử công suất và lưu phiên',async()=>{
  const storage={getItem(){return this.value},setItem(k,v){this.value=v}};
  const call=session(storage);
  const type=(await call('create',{entity:'room_types',values:{name:' Studio ',capacity:2}})).room_types.at(-1);
  assert.equal(type.name,'Studio');
  const edited=await call('update',{entity:'room_types',id:type.id,values:{capacity:3}});
  assert.equal(edited.room_types.at(-1).capacity,3);
  const values={number:'4a',floor:4,room_type_id:type.id};
  const data=await call('create',{entity:'rooms',values});
  const room=dashboardState(data).rooms.at(-1);
  assert.equal(room.number,'4A');
  assert.equal(room.rate,null);
  assert.equal(data.hotel.totalRooms,13);
  assert.equal(data.occupancy30Days.at(-1).pct,69.2);
  assert.equal(data.occupancy30Days.at(-2).totalRooms,12);
  await call('delete',{entity:'room_types',id:type.id},409);
  await call('create',{entity:'rooms',values:{...values,number:' 4A '}},409);
  await call('update',{entity:'rooms',id:room.id,values:{housekeeping:'DIRTY',number:'401'}});
  assert.equal((await session(storage)()).rooms.at(-1).number,'401');
  assert.equal((await call('delete',{entity:'rooms',id:room.id})).hotel.totalRooms,12);
  assert.equal((await call('delete',{entity:'room_types',id:type.id})).room_types.length,4);
});
test('Giá mùa ưu tiên cả hai ngày biên, chặn trùng và khôi phục giá chuẩn',async()=>{
  const call=session(), entity='rates';
  for (const unit of ['HOUR','NIGHT','DAY']) {
    const values={room_type_id:'T1',unit,season:'Lễ',amount:999000,valid_from:'2026-12-25',valid_to:'2026-12-27'};
    const price=(data,date)=>HotelAPI.rateFor(data.rates,'T1',unit,date).amount;
    const before=await call();
    const data=await call('create',{entity,values});
    const id=data.rates.at(-1).id;
    assert.equal(price(data,values.valid_from),999000);
    assert.equal(price(data,values.valid_to),999000);
    assert.equal(price(data,'2026-12-28'),price(before,'2026-12-28'));
    await call('create',{entity,values:{...values,season:'Khác',valid_from:values.valid_to}},409);
    await call('create',{entity,values:{...values,season:''}},409);
    const changed=await call('update',{entity,id,values:{amount:123000}});
    assert.equal(price(changed,values.valid_to),123000);
    if(unit==='NIGHT') assert.equal(dashboardState(changed).rooms[0].rate,123000);
    assert.deepEqual((await call('delete',{entity,id})).rates,before.rates);
  }
});
test('Đổi giá không hồi tố tiền khách đã đặt, kể cả sau reset',async()=>{
  const call=session();
  const before=await call('reset');
  const data=await call('update',{entity:'rates',id:'N1',values:{amount:900000}});
  const state=dashboardState(data);
  assert.equal(state.rooms[0].rate,900000);
  assert.equal(state.arrivals[0].roomRate,850000);
  assert.equal(state.arrivals[0].roomAmount,1700000);
  assert.deepEqual(data.folios,before.folios);
  assert.deepEqual(data.payments,before.payments);
});
test('Bảo vệ liên kết, sức chứa và phiên bản, lỗi không ghi dữ liệu',async()=>{
  const call=session(), before=await call();
  for(const [entity,id] of [['rooms','R1'],['rates','N1'],['room_types','T1']])
    await call('delete',{entity,id},409);
  await call('update',{entity:'rooms',id:'R3',values:{room_type_id:'T4'}},409);
  await call('update',{entity:'room_types',id:'T1',values:{capacity:1}},409);
  await call('update',{entity:'rooms',id:'R12',values:{floor:4},revision:99},409);
  await call('delete',{entity:'rooms',id:'missing'},404);
  await call('create',{entity:'room_types',values:{name:'tiêu chuẩn đôi',capacity:2}},409);
  for(const values of [{valid_from:'2026-02-29'},{amount:-1},{amount:1.5},{valid_to:'2025-12-01'},
    {unit:'WEEK'},{room_type_id:'missing'},{id:'N2'}])
    await call('update',{entity:'rates',id:'N1',values},422);
  assert.deepEqual(await call(),before);
});
test('Chỉ Admin được ghi danh mục',async()=>{
  const call=session();
  for(const role of ['Khách','Kế toán','Lễ tân']){
    await call('role',{role});
    for(const action of ['create','update','delete']) await call(action,{entity:'rooms',id:'R12'},403);
  }
});
test('Nâng cấp phiên GĐ1 giữ trạng thái và không tạo lại giá đã xóa',async()=>{
  const db=structuredClone(seed.db);
  db.rates=db.rates.filter(r=>r.unit==='NIGHT' && !r.season);
  db.room_types.forEach(t=>delete t.capacity);
  db.rooms.at(-1).housekeeping='DIRTY';
  const storage={value:JSON.stringify({db,role:'Admin',revision:8}),
    getItem(){return this.value},setItem(k,v){this.value=v}};
  const call=session(storage);
  const migrated=await call();
  assert.equal(migrated.revision,8);
  assert.equal(migrated.rooms.at(-1).housekeeping,'DIRTY');
  assert.equal(migrated.rates.length,16);
  await call('delete',{entity:'rates',id:'H1'});
  assert.equal((await session(storage)()).rates.length,15);
});

test('Lịch theo tầng, trạng thái và giá chốt đồng bộ Dashboard',async()=>{
  const call=session(), data=await call();
  const rooms=filters=>HotelAPI.schedule(data,filters).data.sections.flatMap(s=>s.rooms);
  assert.deepEqual(HotelAPI.schedule(data).data.floors,[1,2,3]);
  assert.equal(rooms({status:'occupied'}).length,dashboardState(data).stays.length);
  assert.deepEqual(rooms({status:'reserved'}).map(r=>r.number),['103','204']);
  assert.deepEqual(rooms({status:'available'}).map(r=>r.number),['304']);
  assert.equal(rooms({floor:'1',status:'overdue'})[0].primary.overdueMinutes,30);
  assert.equal(rooms({floor:'2',status:'overdue'}).length,0);
  assert.equal(HotelAPI.schedule(data,{date:'2026-02-29'}).status,422);
  assert.equal(HotelAPI.schedule(data,{status:'unknown'}).status,422);
  data.rates.find(r=>r.id==='N1').amount=1;
  assert.equal(rooms()[0].primary.amount,850000);
  assert.equal(rooms()[0].rate,1);
  assert.equal(HotelAPI.schedule(await call('role',{role:'Khách'})).status,403);
});

test('Lịch theo giờ VN loại booking hủy, giữ đủ lượt nối tiếp và loại mốc trả 00h',async()=>{
  const data=await session()();
  const r=data.reservations.find(x=>x.id==='DP-103');
  const room=date=>HotelAPI.schedule(data,{date}).data.sections[0].rooms[2];
  assert.equal(room('2026-12-25').state,'available');
  assert.equal(room('2026-12-27').state,'reserved');
  r.end_at='2026-12-28T00:00:00+07:00';
  assert.equal(room('2026-12-28').state,'available');
  data.reservations.unshift({...r,id:'NEXT',start_at:'2026-12-27T18:00:00+07:00'},
    {...r,id:'X',status:'CANCELLED'});
  r.end_at='2026-12-27T18:00:00+07:00';
  assert.deepEqual(room('2026-12-27').entries.map(e=>e.id),['DP-103','NEXT']);
  data.rooms[2].housekeeping='DIRTY';
  assert.equal(room('2026-12-26').state,'reserved');
  assert.equal(HotelAPI.schedule(data,{status:'dirty'}).data.sections[0].rooms[0].number,'103');
  assert.equal(room('2026-12-27').dirty,false);
  r.start_at='2026-12-27T14:00:00+07:00';
  assert.equal(dashboardState(data).rooms[2].bookingId,undefined);
  assert.equal(room('2026-12-26').state,'dirty');
});

test('Lịch cập nhật nhận, gia hạn, trả, dọn và lịch sử thực tế',async()=>{
  const call=session();
  const firstFloor=data=>HotelAPI.schedule(data).data.sections[0].rooms;
  const checked=await call('checkin',{id:'DP-103'});
  assert.equal(firstFloor(checked)[2].state,'occupied');
  assert.equal(firstFloor(checked)[2].primary.from,checked.now);
  const extended=await call('extend',{id:'B4',note:''});
  assert.equal(firstFloor(extended)[3].state,'occupied');
  const out=await call('checkout',{id:'B4',note:''});
  assert.equal(firstFloor(out)[3].state,'dirty');
  assert.equal(firstFloor(out)[3].entries[0].until,out.now);
  assert.equal(HotelAPI.schedule(out,{date:'2026-12-25'}).data.sections[0].rooms[3].state,'occupied');
  assert.equal(firstFloor(await call('clean',{id:'R4'}))[3].state,'available');
});

const at = (day,time) => '2026-12-'+day+'T'+time+':00+07:00';
const booking = {room_id:'R12',guest_id:'G1',guest_count:2,unit:'NIGHT',
  start_at:at(26,'14:00'),end_at:at(27,'12:00')};

const dates = {arrival:'2026-12-26',departure:'2026-12-27',guest_count:2};
test('Khách thấy đủ phòng theo ngày nhận và sức chứa, kể cả phòng ngoài snapshot',async()=>{
  const call=session();
  const before=await call('role',{role:'Khách'});
  for (const [day, expected, group] of [[26,1,0],[27,11,4],[28,12,4]]) {
    const stay={arrival:'2026-12-'+day,departure:'2026-12-'+(day+1)};
    const rooms=await call('guestAvailability',{...stay,guest_count:1});
    assert.equal(new Set(rooms.map(r=>r.id)).size,expected);
    assert.equal(rooms.some(r=>r.number==='103'),day===28);
    assert.equal((await call('guestAvailability',{...stay,guest_count:3})).length,group);
  }
  assert.deepEqual(await call(),before);
});
test('Chọn Suite thứ hai, đổi số đêm và chốt đúng tiền phòng trên folio',async()=>{
  const call=session();
  await call('role',{role:'Khách'});
  const stay={arrival:'2026-12-28',departure:'2026-12-29',guest_count:4};
  const suites=await call('guestAvailability',stay);
  assert.deepEqual(suites.map(r=>[r.number,r.type,r.total]),
    [['301','Suite Vườn',1800000],['302','Suite Vườn',1800000]]);
  const room_id=suites[1].id;
  const longer={...stay,departure:'2026-12-30'};
  const picked=(await call('guestAvailability',longer)).find(r=>r.id===room_id);
  assert.equal(picked.total,3600000);
  const data=await call('reserveRoom',{...longer,room_id});
  const order=data.reservations.at(-1);
  assert.equal(order.room_id,room_id);
  assert.equal(order.guest_count,4);
  assert.equal(order.booked_amount,1800000);
  const folio=data.folios.find(f=>f.reservation_id===order.id);
  assert.equal(folio.room_amount,picked.total);
  assert.equal(folio.balance,picked.total);
  assert.deepEqual((await call('guestAvailability',stay)).map(r=>r.number),['301']);
});
test('Hết phòng phù hợp, đổi ngày giữ số khách và số đêm, từ chối phòng cũ',async()=>{
  const call=session();
  const before=await call('role',{role:'Khách'});
  const full={...dates,departure:'2026-12-28',guest_count:3};
  assert.deepEqual(await call('guestAvailability',full),[]);
  const next={...full,arrival:'2026-12-27',departure:'2026-12-29'};
  const choices=await call('guestAvailability',next);
  assert.equal(choices.length,4);
  const family=choices.find(r=>r.number==='203');
  assert.equal(family.total,2900000);
  await call('reserveRoom',{...full,room_id:family.id},409);
  assert.deepEqual(await call(),before);
  const booked=await call('reserveRoom',{...next,room_id:family.id});
  assert.equal(booked.folios.at(-1).balance,family.total);
});
test('Nhãn mùa và tổng tiền theo cùng bảng giá hiện hành tại ngày nhận',async()=>{
  const call=session(), entity='rates';
  const values={room_type_id:'T1',unit:'NIGHT',season:'Lễ',amount:999000,
    valid_from:'2026-12-28',valid_to:'2026-12-28'};
  const data=await call('create',{entity,values});
  const id=data.rates.at(-1).id;
  const room=data.rooms.find(r=>r.room_type_id==='T1');
  async function search(arrival) {
    const rooms=await call('guestAvailability',{arrival,departure:'2026-12-30',guest_count:1});
    return rooms.find(r=>r.id===room.id);
  }
  await call('role',{role:'Khách'});
  const first=await search(values.valid_from);
  assert.equal(first.season,'Lễ');
  assert.equal(first.total,1998000);
  await call('role',{role:'Admin'});
  await call('update',{entity,id,values:{season:'Lễ hội',amount:800000}});
  await call('role',{role:'Khách'});
  const updated=await search(values.valid_from);
  assert.equal(updated.season,'Lễ hội');
  assert.equal(updated.total,1600000);
  assert.equal((await search('2026-12-29')).season,'');
});
test('Khách tìm phòng, chốt giá và tạo folio đúng chủ, lễ tân nhận đơn',async()=>{
  const call=session();
  const before=await call('role',{role:'Khách'});
  const options=await call('guestAvailability',dates);
  assert.deepEqual(options.map(x=>x.number),['304']);
  assert.equal((await call()).revision,before.revision);
  const params={...dates,room_id:options[0].id};
  const data=await call('reserveRoom',params);
  const r=data.reservations.at(-1);
  assert.equal(r.guest_id,before.guests[0].id);
  assert.equal(r.start_at,booking.start_at);
  assert.equal(r.end_at,booking.end_at);
  assert.equal(data.folios.find(f=>f.reservation_id===r.id).balance,options[0].total);
  assert.equal(dashboardState(data).arrivals.length,2);
  assert.doesNotMatch(JSON.stringify(data),/DP-204|Nguyễn Minh An/);
  await call('reserveRoom',params,409);
  assert.deepEqual(await call('guestAvailability',dates),[]);
  const staff=await call('role',{role:'Lễ tân'});
  assert.equal(dashboardState(staff).arrivals.find(a=>a.id===r.id).guest,before.guests[0].name);
});

test('Khách không được giả chủ đơn, sửa giá, vượt sức chứa hoặc đặt trùng khách khác',async()=>{
  const call=session(), params={...dates,room_id:'R12'};
  await call('guestAvailability',dates,403);
  await call('reserveRoom',params,403);
  const before=await call('role',{role:'Khách'});
  for(const bad of [{guest_id:'G1'},{booked_amount:1},{unit:'DAY'},{guest_count:0},
    {arrival:dates.departure},{departure:'2026-02-30'}])
    await call('reserveRoom',{...params,...bad},422);
  for(const bad of [{guest_count:3},{room_id:'R8'},{room_id:'R4'},{arrival:'2026-12-25'}])
    await call('reserveRoom',{...params,...bad},409);
  assert.deepEqual(await call(),before);
});

test('Khách chưa có đơn vẫn đặt được ngày sau, kiểm tra cả lịch ẩn',async()=>{
  const call=session();
  await call('cancelBooking',{id:'DP-103'});
  const future={arrival:'2026-12-29',departure:'2026-12-31',guest_count:1};
  await call('createBooking',{...booking,start_at:at(30,'14:00'),end_at:at(31,'12:00')});
  assert.equal(dashboardState(await call('role',{role:'Khách'})).arrivals.length,0);
  const options=await call('guestAvailability',future);
  assert(!options.some(o=>o.id==='R12'));
  await call('reserveRoom',{...future,room_id:'R12'},409);
  const data=await call('reserveRoom',{...future,room_id:options[0].id});
  assert.equal(dashboardState(data).arrivals[0].durationLabel,'2 đêm');
});

test('Tạo khách và folio, sửa ngày, lưu phiên và đồng bộ hai màn hình',async()=>{
  const store={getItem(){return this.v},setItem(k,v){this.v=v}};
  const call=session(store);
  const {guest_id,...params}=booking;
  const data=await call('createBooking',{...params,guest_name:' Lê   Mai ',phone:'0901234567'});
  const r=data.reservations.at(-1);
  assert.equal(data.guests.at(-1).name,'Lê Mai');
  assert.equal(r.guest_id,data.guests.at(-1).id);
  assert.equal(data.folios.at(-1).reservation_id,r.id);
  assert.equal(data.folios.at(-1).balance,850000);
  assert.equal(dashboardState(data).arrivals.length,3);
  assert.equal(HotelAPI.schedule(data).data.sections.at(-1).rooms.at(-1).primary.id,r.id);
  await call('updateBooking',{id:r.id,start_at:at(28,'14:00'),end_at:at(30,'12:00')});
  const saved=await session(store)();
  assert.equal(dashboardState(saved).arrivals.length,2);
  assert.equal(saved.folios.at(-1).room_amount,1700000);
  assert.equal(HotelAPI.schedule(saved).data.sections.at(-1).rooms.at(-1).state,'available');
});

test('Chặn giao nhau ở cả hai biên, chứa nhau, nhận sớm và đổi giờ từ Dashboard',async()=>{
  const call=session();
  const id=(await call('createBooking',booking)).reservations.at(-1).id;
  for (const [start_at,end_at] of [[at(26,'13:00'),at(26,'14:01')],[at(27,'11:59'),at(28,'12:00')],
    [at(26,'13:00'),at(28,'12:00')],[at(26,'15:00'),at(26,'16:00')],[booking.start_at,booking.end_at]])
    await call('createBooking',{...booking,start_at,end_at},409);
  await call('createBooking',{...booking,start_at:at(26,'13:00'),end_at:booking.start_at,unit:'HOUR'});
  await call('createBooking',{...booking,start_at:booking.end_at,end_at:at(28,'12:00')});
  await call('time',{id,time:'13:59'},409);
  await call('checkin',{id},409);
  await call('updateBooking',{id,end_at:at(27,'12:01')},409);
  await call('updateBooking',{id,room_id:'R3'},409);
  assert.equal((await call()).revision,3);
});

test('Hủy giải phóng lịch, giữ tiền cọc và khóa hồ sơ đã hủy',async()=>{
  const call=session(), before=await call(), id='DP-103';
  await call('updateBooking',{id,guest_id:'G1'},409);
  const data=await call('cancelBooking',{id});
  assert.deepEqual(data.payments,before.payments);
  const f=data.folios.find(x=>x.reservation_id===id);
  assert.equal(f.balance,-f.paid_amount);
  assert.equal(dashboardState(data).arrivals.length,1);
  assert.equal(HotelAPI.schedule(data).data.sections[0].rooms[2].state,'available');
  for (const action of ['cancelBooking','updateBooking','checkin']) await call(action,{id},409);
  await call('createBooking',{...booking,room_id:'R3'});
});

test('Kiểm tra quyền, revision, hồ sơ đang ở và đã trả',async()=>{
  const call=session();
  for (const role of ['Khách','Kế toán']) {
    const data=await call('role',{role});
    assert.equal(HotelAPI.bookingQuote(data,booking).status,403);
    for (const action of ['createBooking','updateBooking','cancelBooking']) await call(action,booking,403);
  }
  await call('role',{role:'Lễ tân'});
  await call('createBooking',{...booking,revision:0},409);
  const id=(await call('createBooking',booking)).reservations.at(-1).id;
  for (const action of ['checkin','checkout']) {
    await call(action,{id,note:''});
    await call('cancelBooking',{id},409);
    await call('updateBooking',{id,note:'x'},409);
  }
});

test('Kiểm tra sức chứa, thời gian, khách, giá và tính nguyên tử',async()=>{
  const call=session(), before=await call();
  for (const bad of [{guest_count:3},{guest_count:0},{guest_count:1.5},{guest_id:'?'},{room_id:'?'},
    {start_at:at(26,'12:29')},{start_at:booking.end_at},{start_at:'2026-02-30T13:00:00+07:00'},
    {unit:'?'},{booked_amount:1},{status:'CHECKED_IN'},{guest_name:'A'},
    {start_at:'2027-02-01T14:00:00+07:00',end_at:'2027-02-02T12:00:00+07:00'}])
    await call('createBooking',{...booking,...bad},422);
  await call('createBooking',{...booking,room_id:'R10'},409);
  assert.deepEqual(await call(),before);
});

test('Giữ giá khi sửa ghi chú, báo giá lại khi đổi đơn vị và chặn gia hạn trùng',async()=>{
  const call=session();
  const id=(await call('createBooking',booking)).reservations.at(-1).id;
  await call('update',{entity:'rates',id:'N1',values:{amount:999000}});
  const data=await call('updateBooking',{id,note:'Gối mềm'});
  assert.equal(data.reservations.at(-1).booked_amount,850000);
  const params={...booking,id,unit:'HOUR',end_at:at(26,'15:01')};
  const quote=HotelAPI.bookingQuote(data,params).data;
  assert.equal(quote.quantity,2);
  const updated=await call('updateBooking',params);
  assert.equal(updated.folios.at(-1).room_amount,quote.room_amount);
  assert.equal(dashboardState(updated).arrivals.find(x=>x.id===id).durationLabel,'2 giờ');
  await call('createBooking',{...booking,room_id:'R4',start_at:at(26,'13:00')});
  await call('extend',{id:'B4',note:''},409);
});

test('Chuyển phòng giữ giá, cọc, dịch vụ, lịch cũ và mã lưu trú qua tải lại',async()=>{
  const storage={getItem(){return this.value},setItem(k,v){this.value=v}};
  const call=session(storage);
  const before=await call('role',{role:'Lễ tân'});
  assert.deepEqual(HotelAPI.transferRooms(before,'B1').map(x=>x.id),['R12']);
  await call('addService',{id:'B1',service_id:'S1',quantity:2,request_id:'order1'});
  await call('transfer',{id:'B1',room_id:'R12'});
  const data=await session(storage)();
  const scheduleRoom=(date,id)=>HotelAPI.schedule(data,{date}).data.sections.flatMap(x=>x.rooms).find(x=>x.id===id);
  assert.equal(scheduleRoom('2026-12-25','R1').primary.id,'B1');
  assert.equal(scheduleRoom('2026-12-25','R12').state,'available');
  assert.equal(scheduleRoom('2026-12-26','R1').state,'dirty');
  assert.equal(scheduleRoom('2026-12-26','R12').primary.from,data.now);
  assert.equal(scheduleRoom('2026-12-27','R12').primary.id,'B1');
  assert.equal(dashboardState(data).rooms[11].stayId,'LT-101');
  assert.equal(data.folios[0].balance,1740000);
  assert.deepEqual(data.payments,before.payments);
  assert.equal(data.reservations[0].booked_amount,850000);
  assert.deepEqual(data.reservations[0].history.map(e=>e.action),['checkin','addService','transfer']);
  await call('clean',{id:'R1'});
  await call('delete',{entity:'rooms',id:'R1'},403);
  await call('role',{role:'Admin'});
  await call('delete',{entity:'rooms',id:'R1'},409);
});

test('Từ chối chuyển trùng lịch, bẩn, đã ở, quá hạn và vượt sức chứa một cách nguyên tử',async()=>{
  const fixture=structuredClone(seed);
  fixture.db.reservations.find(r=>r.id==='B7').guest_count=3;
  const call=session(null,fixture), before=await call();
  for(const room_id of ['R1','R2','R3','R8','missing']) await call('transfer',{id:'B1',room_id},409);
  for(const id of ['B4','B7','DP-103']) await call('transfer',{id,room_id:'R12'},409);
  assert.deepEqual(await call(),before);
  await call('update',{entity:'rooms',id:'R12',values:{housekeeping:'DIRTY'}});
  await call('transfer',{id:'B1',room_id:'R12'},409);
  await call('update',{entity:'rooms',id:'R3',values:{housekeeping:'DIRTY'}});
  await call('checkin',{id:'DP-103'},409);
  await call('clean',{id:'R3'});
  await call('checkin',{id:'DP-103',room_id:'R1'},409);
});

test('Minibar lấy giá danh mục, chặn gửi lại, miễn phí muộn vẫn giữ công nợ',async()=>{
  const call=session(), before=await call();
  const order={id:'B4',service_id:'S1',quantity:3,unit_price:1,request_id:'dv-01'};
  for(const quantity of [0,-1,0.5,'2',Number.MAX_SAFE_INTEGER]) await call('addService',{...order,quantity},422);
  for(const service_id of ['S2','missing']) await call('addService',{...order,service_id},422);
  await call('addService',{...order,request_id:''},422);
  await call('addService',{...order,id:'DP-103'},409);
  assert.deepEqual(await call(),before);
  const posted=await call('addService',order);
  assert.equal(posted.folios[3].items[0].unit_price,20000);
  assert.equal(posted.folios[3].balance,210000);
  await call('addService',order,409);
  await call('addService',{...order,revision:0},409);
  assert.deepEqual(await call(),posted);
  const extended=await call('extend',{id:'B4',note:'',fee:0});
  assert.equal(dashboardState(extended).stays.find(s=>s.id==='LT-104').balance,60000);
  const out=await call('checkout',{id:'B4',note:'',fee:0});
  assert.equal(out.folios[3].balance,60000);
  assert.deepEqual(out.payments,before.payments);
  await call('addService',{...order,request_id:'new'},409);
});

test('Dịch vụ cập nhật hóa đơn nháp, khóa hóa đơn phát hành và phân quyền',async()=>{
  const call=session(), order={id:'B6',service_id:'S4',quantity:2,request_id:'dv-6'};
  await call('reconcile',{id:'B6'});
  const result=await call('addService',order);
  assert.equal(result.invoices[0].total,1200000);
  assert.equal(result.folios[5].reconciled,false);
  assert.equal(result.folios[5].balance,100000);
  for(const role of ['Kế toán','Khách']){
    const data=await call('role',{role});
    assert.deepEqual(HotelAPI.transferRooms(data,'B6'),[]);
    await call('transfer',{id:'B6',room_id:'R12'},403);
    await call('addService',order,403);
  }
  const fixture=structuredClone(seed);
  fixture.db.invoices[0].status='ISSUED';
  await session(null,fixture)('addService',order,409);
});

test('Nhận phòng có cọc, chuyển khác loại, trả và dọn phòng không mất giao dịch',async()=>{
  const call=session(), before=await call();
  await call('checkin',{id:'DP-204'});
  const moved=await call('transfer',{id:'DP-204',room_id:'R12'});
  assert.equal(moved.reservations[7].booked_amount,1100000);
  assert.equal(moved.folios[7].balance,550000);
  await call('checkout',{id:'DP-204',note:''});
  const out=await call('clean',{id:'R12'});
  assert.deepEqual(out.payments,before.payments);
  assert.equal(out.rooms[7].housekeeping,'DIRTY');
  assert.equal(out.rooms[11].housekeeping,'CLEAN');
  assert.deepEqual(out.reservations[7].history.map(e=>e.action),['checkin','transfer','checkout']);
});

test('Nâng cấp phiên GĐ2 giữ giao dịch, phí cũ và bổ sung danh mục',async()=>{
  const db=structuredClone(seed.db);
  db.services=db.services.filter(x=>['S1','S2'].includes(x.id));
  const storage = testStorage();
  storage.setItem(sessionKey,JSON.stringify({db,revision:43,role:'Lễ tân'}));
  const call=session(storage);
  const data=await call('addService',{id:'B4',request_id:'legacy',service_id:'S3',quantity:1});
  assert.equal(data.revision,44);
  assert.equal(data.folios[3].balance,180000);
  assert.equal(data.folios[3].late_fee,150000);
  assert.deepEqual(data.payments,db.payments);
  assert.deepEqual(await session(storage)(),data);
});

test('Gia hạn phòng theo giờ dùng đơn giá chốt và giữ tiền minibar',async()=>{
  const call=session();
  const created=await call('createBooking',{room_id:'R12',guest_name:'Mai',unit:'HOUR',
    start_at:'2026-12-26T12:30:00+07:00',end_at:'2026-12-26T14:30:00+07:00'});
  const id=created.reservations.at(-1).id;
  await call('checkin',{id});
  await call('addService',{id,request_id:'hour',service_id:'S1',quantity:1});
  const data=await call('extend',{id,note:''});
  assert.equal(data.folios.at(-1).balance,4*170000+20000);
});

const receipt = {folio_id:'F4',amount:50000,method:'CASH',request_id:'thu-1'};
const sessionKey = 'an_nhien_hotel_v2';
function testStorage() {
  const map = new Map();
  return {getItem:key=>map.get(key) ?? null,setItem:(key,value)=>map.set(key,value)};
}
const storedApi = storage=>HotelAPI.create(HotelAPI.mock(seed,storage));
for (const [action,params] of [
  ['createBooking',booking],['reserveRoom',{...dates,room_id:'R12'}],
  ['checkin',{id:'DP-103'}],['checkout',{id:'B4',note:''}],['pay',receipt]
]) test(action+' chỉ ghi một lần khi gửi đồng thời và phát lại sau tải trang',async()=>{
  const store=testStorage(), api=storedApi(store);
  const revision=action==='reserveRoom'? (await api('role',{revision:0,role:'Khách'})).data.revision : 0;
  const body={...params,revision,request_id:'repeat-1'};
  const [first,...others]=await Promise.all(Array.from({length:5},()=>api(action,body)));
  assert.equal(first.status,200,JSON.stringify(first.error));
  assert.equal(first.data.revision,revision+1);
  assert.ok(others.every(r=>r.error?.code==='IN_PROGRESS'));
  assert.ok(!Object.hasOwn(first.data,'requestIds'));
  const reload=storedApi(store);
  const replay={...body,revision:first.data.revision};
  if (action==='checkin') replay.id='DP-204';
  if (action==='checkout') replay.id='B9';
  if (action==='createBooking') Object.assign(replay,{start_at:at(29,'14:00'),end_at:at(30,'12:00')});
  if (action==='reserveRoom') Object.assign(replay,{arrival:'2026-12-29',departure:'2026-12-30'});
  assert.equal((await reload(action,replay)).status,409);
  assert.deepEqual((await reload()).data,first.data);
});
test('Mất phản hồi HTTP giữ mã khi thử lại và không chặn đọc',async()=>{
  const sent=[];
  const api=HotelAPI.create(HotelAPI.http('/hotel',async(url,opts)=>{
    if (opts.body) {
      sent.push(JSON.parse(opts.body));
      if (sent.length===1) throw Error('offline');
    }
    return Response.json({data:{revision:1}});
  }));
  const first=api('checkin',{id:'DP-103',revision:0});
  assert.equal((await api()).status,200);
  assert.equal((await first).status,503);
  assert.equal((await api('checkin',{revision:0,id:'DP-103'})).status,200);
  await api('checkin',{revision:1,id:'DP-204'});
  assert.ok(sent[0].request_id);
  assert.equal(sent[0].request_id,sent[1].request_id);
  assert.notEqual(sent[1].request_id,sent[2].request_id);
});
test('Ghi thất bại không tiêu thụ mã đặt phòng',async()=>{
  const store=testStorage(), write=store.setItem, api=storedApi(store);
  const body={...booking,revision:0,request_id:'retry-1'};
  store.setItem=()=>{throw Error('full')};
  assert.equal((await api('createBooking',body)).status,503);
  store.setItem=write;
  assert.equal((await api('createBooking',body)).status,200);
  assert.equal((await storedApi(store)()).data.revision,1);
});
test('Khóa nút gửi và mở lại sau lỗi, chỉ chuyển một yêu cầu',async t=>{
  const original=global.hotelApi;
  t.after(()=>{global.hotelApi=original});
  const button={disabled:false}, attrs=new Map();
  const scope={getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),
    removeAttribute:k=>attrs.delete(k),querySelectorAll:()=>[button]};
  let finish, count=0;
  global.hotelApi=()=>new Promise(resolve=>{count++;finish=resolve});
  const first=HotelAPI.submit(scope,'pay',receipt);
  assert.ok(button.disabled && scope.inert);
  assert.equal((await HotelAPI.submit(scope,'pay',receipt)).error.code,'IN_PROGRESS');
  assert.equal(count,1);
  finish({status:503});
  await first;
  assert.ok(!button.disabled && !scope.inert && !attrs.size);
});
test('Hết dung lượng không ghi tiền, đổi vai trò hoặc reset, thử lại chỉ thu một lần',async()=>{
  const store = testStorage(), api = storedApi(store);
  const before = (await api('checkout',{revision:0,id:'B4',note:''})).data;
  const write = store.setItem;
  store.setItem = ()=>{throw Object.assign(new Error(),{name:'QuotaExceededError'})};
  for (const [action,params] of [['pay',receipt],['role',{role:'Khách'}],['reset',{}]]) {
    const res = await api(action,{revision:1,...params});
    assert.equal(res.error.code,'STORAGE_FULL');
    assert.equal(res.data,null);
    assert.deepEqual((await api()).data,before);
    assert.deepEqual((await storedApi(store)()).data,before);
  }
  store.setItem = write;
  assert.equal((await api('pay',{revision:1,...receipt})).data.revision,2);
  assert.equal((await storedApi(store)()).data.payments.filter(p=>p.request_id===receipt.request_id).length,1);
});
test('Không đọc được phiên hoặc ghi bị bỏ qua thì không báo thành công',async()=>{
  const api = storedApi({getItem(){throw new Error()}});
  assert.equal((await api()).error.code,'STORAGE_UNAVAILABLE');
  const silent = storedApi({getItem:()=>null,setItem(){}});
  for (let i=0;i<2;i++) assert.equal((await silent('pay',{revision:0,...receipt})).error.code,'STORAGE_UNVERIFIED');
});
test('Phiên hỏng không tự ghi đè, phục hồi từ bản sao giữ tiền và revision',async()=>{
  const store = testStorage();
  const paid = (await storedApi(store)('pay',{revision:0,...receipt})).data;
  const damaged = JSON.parse(store.getItem(sessionKey));
  damaged.db.payments.at(-1).amount = '50000';
  for (const raw of ['{','null',JSON.stringify(damaged),'']) {
    store.setItem(sessionKey,raw);
    const api = storedApi(store);
    assert.equal((await api()).error.backupRevision,1);
    assert.equal((await api('reset',{revision:0})).error.code,'STORAGE_CORRUPT');
    assert.equal(store.getItem(sessionKey),raw);
    assert.equal((await api('recoverSession')).status,200);
    assert.deepEqual((await storedApi(store)()).data,paid);
  }
});
test('Không có bản sao chỉ dùng mẫu sau lệnh phục hồi, không ghi đè phiên vừa đổi',async()=>{
  const store = testStorage();
  store.setItem(sessionKey,'bad');
  const api = storedApi(store);
  assert.equal((await api()).error.backupRevision,null);
  store.setItem(sessionKey,'changed');
  assert.equal((await api('recoverSession')).status,409);
  assert.equal((await storedApi(store)('recoverSession')).status,200);
  assert.equal((await storedApi(store)()).data.revision,0);
});
test('Lỗi bản sao cảnh báo riêng khi giao dịch chính đã lưu',async()=>{
  const store = testStorage(), write = store.setItem;
  store.setItem = (key,value)=>{if(key!==sessionKey) throw new Error(); write(key,value)};
  const res = await storedApi(store)('pay',{revision:0,...receipt});
  assert.match(res.warning,/dự phòng/);
  assert.deepEqual((await storedApi(store)()).data,res.data);
});
function browserSession() {
  const bars = new Map();
  const context = {HotelSeed:seed,document:{
    body:{prepend:el=>bars.set(el.id,el)},getElementById:id=>bars.get(id),
    createElement:()=>({style:{},setAttribute(){},buttons:[],append(btn){this.buttons.push(btn)},remove(){bars.delete(this.id)}})
  }};
  return {context,bars,start:()=>require('node:vm').runInNewContext(require('node:fs').readFileSync('js/api.js','utf8'),context)};
}
test('Trình duyệt chặn sessionStorage hiển thị cảnh báo và chặn ghi RAM',async()=>{
  const {context,bars,start} = browserSession();
  Object.defineProperty(context,'sessionStorage',{get(){throw new Error('blocked')}});
  start();
  assert.equal((await context.hotelApi('pay',{revision:0,...receipt})).error.code,'STORAGE_UNAVAILABLE');
  assert.match(bars.get('storage-alert').textContent,/bộ nhớ phiên/);
});
test('Nút phục hồi chỉ thay phiên lỗi và tải lại sau xác nhận',async()=>{
  const {context,bars,start} = browserSession();
  const store = context.sessionStorage = testStorage();
  const paid = (await storedApi(store)('pay',{revision:0,...receipt})).data;
  store.setItem(sessionKey,'broken');
  let reloads = 0;
  context.location = {reload:()=>reloads++};
  context.confirm = ()=>false;
  start();
  await context.hotelApi();
  const button = bars.get('storage-alert').buttons.at(-1);
  assert.match(button.textContent,/dự phòng số 1/);
  await button.onclick();
  assert.equal(store.getItem(sessionKey),'broken');
  assert.equal(reloads,0);
  context.confirm = ()=>true;
  await button.onclick();
  assert.equal(reloads,1);
  assert.deepEqual((await storedApi(store)()).data,paid);
});
test('Khách và kế toán khớp khi đã trả đủ tiền phòng nhưng còn nợ dịch vụ',async()=>{
  const call=session();
  await call('checkin',{id:'DP-103'});
  await call('addService',{id:'DP-103',service_id:'S3',quantity:2,request_id:'guest-drinks'});
  await call('pay',{...receipt,folio_id:'F3',amount:850000});
  const accounting=await call('role',{role:'Kế toán'});
  const folio=accounting.folios.find(f=>f.id==='F3');
  const guest=dashboardState(await call('role',{role:'Khách'})).arrivals.find(b=>b.id==='DP-103');
  assert.equal(guest.total,folio.total);
  assert.equal(guest.paidAmount,folio.paid_amount);
  assert.equal(guest.balance,folio.balance);
  assert.equal(guest.paidAmount,guest.roomAmount);
  assert.equal(guest.balance,60000);
});
// Chạy nguyên controller với snapshot thật, chỉ mô phỏng DOM và môi trường trình duyệt.
async function financialView(data,id) {
  const fs=require('node:fs');
  class Element {
    querySelectorAll(){return []}
    children=[]; dataset={}; style={}; listeners={};
    classList={add(){},remove(){},toggle(){},contains(){return false}};
    appendChild(node){this.children.push(node);return node}
    append(...nodes){this.children.push(...nodes)}
    replaceChildren(...nodes){this.children=nodes}
    get lastChild(){return this.children.at(-1)}
    setAttribute(key,value){this[key]=value}
    removeAttribute(key){delete this[key]}
    addEventListener(type,fn){this.listeners[type]=fn}
    focus(){}
    showModal(){this.open=true}
  }
  const html=fs.readFileSync('html/index.html','utf8');
  const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  const $=id=>elements.get(id);
  const create=()=>new Element();
  const document={getElementById:$,createElement:create,createElementNS:create,createDocumentFragment:create,
    querySelectorAll:()=>[],querySelector:create,addEventListener(){},body:create()};
  const location={search:id?'?id='+id:'',hash:''};
  const window={location,dashboardState,sessionStorage:testStorage(),addEventListener(){},matchMedia:create,
    HotelAPI:{...HotelAPI,submit:async(_,action)=>{
      assert.equal(action,'snapshot');
      return {data};
    }}};
  await require('node:vm').runInNewContext(fs.readFileSync('js/app.js','utf8'),{window,document,location,URLSearchParams,HotelAPI});
  if(!id) return {$};
  assert.equal($('record-dialog').open,true,id);
  const body=$('dialog-body');
  const invoice=body.children.find(el=>el.className==='invoice-box');
  const rows=()=>Object.fromEntries(invoice.children.map(row=>row.children.map(cell=>cell.textContent)));
  return {$,body,rows};
}

async function checkGuestBill(data,paid,total,label,amount) {
  const { $,rows }=await financialView(data,'DP-103');
  assert.equal($('guest-deposit-value').textContent,paid==='0 đ'?total+' (đã gồm VAT)':paid+' / '+total);
  assert.match($('guest-balance-note').textContent,label);
  assert.equal($('guest-balance-amount').textContent,amount==='0 đ'?'0 đ còn lại':amount);
  const bill=rows();
  assert.equal(bill['Tổng tiền lưu trú'],total);
  assert.equal(bill['Đã thanh toán'],'−'+paid);
  assert.equal(bill['Còn phải thu'],amount);
}

test('Cổng khách và Drawer chưa thu tiền khi cọc thất bại',async()=>{
  const fixture=structuredClone(seed);
  fixture.db.payments.find(p=>p.id==='P3').status='FAILED';
  const guest=await session(null,fixture)('role',{role:'Khách'});
  await checkGuestBill(guest,'0 đ','1.700.000 đ',/^Chưa thanh toán/,'1.700.000 đ');
});

test('Cọc và thanh toán một phần chỉ trừ một lần sau nhận phòng, thêm dịch vụ và tải lại',async()=>{
  const store=testStorage(), call=session(store);
  const deposit=await call('pay',{...receipt,folio_id:'F3',amount:100000});
  assert.equal(deposit.payments.at(-1).kind,'DEPOSIT');
  await call('checkin',{id:'DP-103'});
  await call('addService',{id:'DP-103',service_id:'S1',quantity:2,request_id:'water'});
  await call('addService',{id:'DP-103',service_id:'S3',quantity:1,request_id:'drink'});
  await call('pay',{...receipt,folio_id:'F3',amount:500000,request_id:'partial'});
  const guest=await session(store)('role',{role:'Khách'});
  const [f]=guest.folios;
  assert.deepEqual([f.service_amount,f.late_fee,f.paid_amount,f.balance],[70000,0,1450000,320000]);
  await checkGuestBill(guest,'1.450.000 đ','1.770.000 đ',/^Đã thanh toán 1\.450\.000 đ/,'320.000 đ');
});

test('Cổng khách và Drawer hết nợ sau khi thu đủ dịch vụ và tiền phòng',async()=>{
  const call=session();
  await call('checkin',{id:'DP-103'});
  await call('addService',{id:'DP-103',service_id:'S3',quantity:2,request_id:'drinks'});
  await call('pay',{...receipt,folio_id:'F3',amount:910000});
  await call('checkout',{id:'DP-103',note:'',fee:0});
  await checkGuestBill(await call('role',{role:'Khách'}),'1.760.000 đ','1.760.000 đ',/^Đã thanh toán đủ$/,'0 đ');
});

test('Drawer phòng 104 đổi phụ thu nhiều lần vẫn giữ dịch vụ và khoản thu một phần',async()=>{
  const call=session();
  await call('addService',{id:'B4',service_id:'S1',quantity:3,request_id:'water'});
  const data=await call('pay',{...receipt,amount:30000});
  const {body,rows}=await financialView(data,'LT-104');
  function findFee(el){
    if(el.id==='stay-fee-select') return el;
    for(const child of el.children){
      const match=findFee(child);
      if(match) return match;
    }
  }
  const select=findFee(body);
  assert.equal(select.value,'150000');
  for(const value of ['0','150000','0']){
    select.value=value;
    select.listeners.change();
    const bill=rows();
    assert.equal(bill['Dịch vụ & phụ thu'],value==='0'?'60.000 đ':'210.000 đ');
    assert.equal(bill['Còn phải thu'],value==='0'?'30.000 đ':'180.000 đ');
  }
});

for(const fee of [0,150000]) test('Trả phòng 104 giữ dịch vụ và khoản đã thu khi phụ thu là '+fee,async()=>{
  const fixture=structuredClone(seed),store=testStorage();
  fixture.meta.guestId=fixture.db.reservations.find(r=>r.id==='B4').guest_id;
  const call=session(store,fixture);
  await call('addService',{id:'B4',service_id:'S1',quantity:3,request_id:'minibar'});
  const before=await call('pay',{...receipt,amount:90000});
  await call('checkout',{id:'B4',note:'',fee});
  const reload=session(store,fixture), after=await reload();
  assert.deepEqual(after.payments,before.payments);
  const f=after.folios.find(f=>f.id==='F4');
  assert.deepEqual([f.service_amount,f.late_fee,f.total,f.paid_amount,f.balance],
    [60000,fee,2260000+fee,2290000,fee-30000]);
  const guest=await reload('role',{role:'Khách'});
  const {$}=await financialView(guest);
  assert.equal($('guest-balance-amount').textContent,fee?'120.000 đ':'30.000 đ');
  assert.match($('guest-balance-note').textContent,fee?/Còn thanh toán/:/^Thu dư$/);
});

test('Qua nửa đêm làm tròn giờ, tính đêm theo lịch và tách VAT cấu hình',async()=>{
  for(const [unit,quantity,price,vat] of [['HOUR',3,170000,8],['NIGHT',1,850000,0]]) {
    const fixture=structuredClone(seed);
    fixture.meta.hotel.vat_percent=vat;
    const call=session(null,fixture);
    const data=await call('createBooking',{...booking,unit,start_at:at(26,'23:15'),end_at:at(27,'01:16')});
    const f=data.folios.at(-1);
    assert.equal(f.quantity,quantity);
    assert.equal(f.total,quantity*price);
    assert.equal(f.vat_amount,Math.round(f.total*vat/(100+vat)));
    assert.equal(f.total,f.subtotal+f.vat_amount);
  }
});
test('Thu nhiều lần, loại giao dịch lỗi và chờ, hủy dấu đối soát khi số dư đổi',async()=>{
  const fixture=structuredClone(seed);
  for(const status of ['FAILED','PENDING']) fixture.db.payments.push({id:status,folio_id:'F4',status,amount:100000});
  const call=session(null,fixture);
  const first=await call('pay',receipt);
  assert.equal(first.folios[3].paid_amount,2250000);
  assert.equal(first.folios[3].balance,100000);
  const checked=await call('reconcile',{id:'B4'});
  assert.equal(checked.folios[3].reconciled_balance,100000);
  const last=await call('pay',{...receipt,request_id:'thu-2',method:'TRANSFER',amount:100000});
  assert.equal(last.folios[3].reconciled,false);
  assert.equal(last.folios[3].balance,0);
  assert.equal(dashboardState(last).stays.find(x=>x.id==='LT-104').balance,0);
  await call('pay',{...receipt,request_id:'thu-3'},409);
});
test('Chặn gửi lại, sai revision, giả trạng thái, vượt dư và tiền không nguyên',async()=>{
  const call=session();
  const before=await call('pay',receipt);
  await call('pay',receipt,409);
  await call('pay',{...receipt,folio_id:'F1'},409);
  await call('pay',{...receipt,revision:0,request_id:'new'},409);
  await call('pay',{...receipt,amount:100001,request_id:'new'},409);
  for(const patch of [{amount:0},{amount:-1},{amount:1.5},{amount:'1'},{status:'SUCCEEDED'},{method:'OTHER'},{request_id:''}])
    await call('pay',{...receipt,...patch},422);
  assert.deepEqual(await call(),before);
});
test('Ghi tiền cọc và giữ phần thu dư khi hủy, không cho thu thêm',async()=>{
  const call=session();
  const data=await call('pay',{...receipt,folio_id:'F3'});
  assert.equal(data.payments.at(-1).kind,'DEPOSIT');
  const cancelled=await call('cancelBooking',{id:'DP-103'});
  assert.equal(cancelled.folios[2].balance,-900000);
  assert.equal(cancelled.folios[2].vat_amount,0);
  await call('pay',{...receipt,folio_id:'F3',request_id:'new'},409);
  await call('issueInvoice',{folio_id:'F3'},409);
});
test('Khóa hóa đơn sau trả phòng, bảo toàn khi thu nợ, đổi cấu hình và tải lại',async()=>{
  let saved;
  const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value;}};
  const call=session(storage);
  await call('issueInvoice',{folio_id:'F4'},409);
  await call('addService',{id:'B4',service_id:'S1',quantity:2,request_id:'mini'});
  await call('checkout',{id:'B4',note:''});
  const invoice=(await call('issueInvoice',{folio_id:'F4'})).invoices.at(-1);
  assert.equal(invoice.total,2390000);
  assert.equal(invoice.balance,190000);
  assert.equal(invoice.vat_amount,217273);
  assert.equal(invoice.items.length,1);
  await call('issueInvoice',{folio_id:'F4'},409);
  const paid=await call('pay',{...receipt,amount:190000});
  assert.equal(paid.folios[3].balance,0);
  paid.invoices.at(-1).items.length=0;
  const fixture=structuredClone(seed);
  fixture.meta.hotel.vat_percent=8;
  const reload=session(storage,fixture);
  const data=await reload();
  assert.deepEqual(data.invoices.at(-1),invoice);
  assert.equal(data.folios[3].vat_percent,10);
  await reload('pay',receipt,409);
});
test('Lễ tân thu tiền, kế toán phát hành từ bản nháp, khách không được ghi hoặc xem chéo',async()=>{
  const call=session();
  await call('role',{role:'Lễ tân'});
  await call('pay',receipt);
  await call('checkout',{id:'B6',note:''});
  await call('issueInvoice',{folio_id:'F6'},403);
  await call('role',{role:'Kế toán'});
  const result=await call('issueInvoice',{folio_id:'F6'});
  assert.equal(result.invoices.length,1);
  assert.equal(result.invoices[0].id,'I6');
  assert.equal(result.invoices[0].status,'ISSUED');
  const guest=await call('role',{role:'Khách'});
  assert.equal(guest.invoices.length,0);
  assert(!guest.payments.some(p=>p.folio_id==='F4'));
  await call('pay',{...receipt,folio_id:'F3'},403);
  await call('issueInvoice',{folio_id:'F3'},403);
});

test('Báo cáo đối chiếu folio, tách cọc và không nhân doanh thu theo số đêm',async()=>{
  const data=await session()();
  const {days,totals}=HotelAPI.report(data).data;
  assert.equal(days.length,7);
  assert.equal(new Set(days.flatMap(d=>d.folios)).size,9);
  assert.equal(days.flatMap(d=>d.folios).length,9);
  const stays=data.folios.filter(f=>data.reservations.some(r=>r.id===f.reservation_id && r.checked_in_at));
  assert.equal(totals.revenue,stays.reduce((s,f)=>s+f.total,0));
  assert.equal(totals.debt,stays.reduce((s,f)=>s+Math.max(0,f.balance),0));
  assert.equal(totals.received,6700000);
  assert.equal(totals.pct,71.4);
  assert.equal(days.at(-1).pct,75);
  assert.equal(days.at(-1).received,0);
});
test('Báo cáo phân quyền, khoảng ngày đóng và kiểm tra ngày thật',async()=>{
  const call=session();
  for(const role of ['Khách','Lễ tân']) assert.equal(HotelAPI.report(await call('role',{role})).status,403);
  const data=await call('role',{role:'Kế toán'});
  for(const range of [{from:'2026-11-31'},{from:'2026-11-26'},{to:'2026-12-27'},{from:'2026-12-26',to:'2026-12-25'}])
    assert.equal(HotelAPI.report(data,range).status,422);
  assert.equal(HotelAPI.report(data,{from:'2026-11-27'}).data.days.length,30);
});
test('Đặt → cọc → nhận → minibar → trả → thu → xuất hóa đơn → báo cáo',async()=>{
  const call=session();
  const today=data=>HotelAPI.report(data,{from:'2026-12-26'}).data.totals;
  const created=await call('createBooking',booking);
  const id=created.reservations.at(-1).id, folio_id=created.folios.at(-1).id;
  const payment={...receipt,folio_id};
  const deposit=today(await call('pay',payment));
  assert.equal(deposit.received,50000);
  assert.equal(deposit.revenue,0);
  assert.equal(today(await call('checkin',{id})).occupied,10);
  const service=await call('addService',{id,request_id:'mini',service_id:'S1',quantity:2});
  const amount=service.folios.at(-1).total;
  assert.equal(today(service).provisional,amount);
  const out=today(await call('checkout',{id,note:''}));
  assert.equal(out.debt,amount-50000);
  assert.equal(out.provisional,0);
  assert.equal(out.occupied,9);
  await call('pay',payment,409);
  await call('pay',{...payment,amount:out.debt,request_id:'settle'});
  const final=today(await call('issueInvoice',{folio_id}));
  assert.equal(final.revenue,amount);
  assert.equal(final.received,amount);
  assert.equal(final.debt,0);
});
test('Thanh toán UTC+7, bỏ giao dịch lỗi, giữ cọc hủy và không bù trừ dư',async()=>{
  const fixture=structuredClone(seed);
  fixture.db.payments.push({...fixture.db.payments[0],id:'UTC',paid_at:'2026-12-25T17:00:00Z',amount:1},
    {...fixture.db.payments[0],id:'FAIL',paid_at:seed.meta.now,status:'FAILED'});
  const call=session(null,fixture);
  const before=HotelAPI.report(await call()).data;
  const after=HotelAPI.report(await call('cancelBooking',{id:'DP-103'})).data;
  assert.equal(after.days.at(-1).received,1);
  assert.deepEqual(after.totals,before.totals);
});
test('Công suất theo tổng phòng từng ngày, không lấy trung bình phần trăm',async()=>{
  const data=await session()();
  Object.assign(data.occupancy30Days.at(-2),{totalRooms:18,occupied:6});
  const {totals}=HotelAPI.report(data,{from:'2026-12-25'}).data;
  assert.equal(totals.pct,50);
});
test('Sáu trang liên kết đúng tài nguyên, báo cáo và bộ chuyển vai trò duy nhất',()=>{
  const fs=require('node:fs');
  for(const name of ['index','lich-phong','dat-phong','luu-tru','thanh-toan','bao-cao']){
    const html=fs.readFileSync('html/'+name+'.html','utf8');
    assert.match(html,/href="bao-cao.html"/);
    assert.equal((html.match(/data-role-btn=/g)||[]).length,4);
    for(const [,file] of html.matchAll(/(?:href|src)="([\w.\/-]+\.(?:html|js|css))/g)) assert(fs.existsSync(require("node:path").resolve("html",file)),file);
    if(name!=='index') assert.match(html,/href="index.html#phong-gia"/);
  }
});

test('Trang báo cáo mở theo URL, lọc lại, tra folio và xóa dữ liệu khi đổi quyền',async()=>{
  const fs=require('node:fs'), vm=require('node:vm');
  class Element {
    children=[]; style={}; dataset={};
    classList={add(){},remove(){},toggle(){}};
    append(node){this.children.push(node)}
    replaceChildren(){this.children=[]}
    get childElementCount(){return this.children.length}
    setAttribute(key,value){this[key]=value}
    showModal(){this.open=true}
    close(){this.open=false}
  }
  const html=fs.readFileSync('html/bao-cao.html','utf8');
  const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  const $=id=>elements.get(id);
  const role=new Element();
  role.dataset.roleBtn='Lễ tân';
  const document={getElementById:$,createElement:()=>new Element(),addEventListener(){},
    querySelectorAll:s=>s==='[data-role-btn]'?[role]:[]};
  const location={search:'?from=2026-12-24&to=2026-12-24'};
  const history={replaceState:(_,__,url)=>location.search=url};
  const hotelApi=HotelAPI.create(HotelAPI.mock(seed));
  await vm.runInNewContext(fs.readFileSync('js/bao-cao.js','utf8'),{
    document,window:{addEventListener(){}},location,history,HotelAPI,hotelApi,URLSearchParams,
    setTimeout(){},clearTimeout(){}
  });
  assert.equal($('days').childElementCount,1);
  $('days').children[0].onclick();
  assert.equal($('record-dialog').open,true);
  assert.match($('dialog-body').children[0].href,/^thanh-toan\.html\?folio=F/);
  $('close').onclick();
  $('month').onclick();
  assert.equal($('days').childElementCount,30);
  $('from').value='2026-12-26';
  $('to').value='2026-12-24';
  $('range').onsubmit({preventDefault(){}});
  assert.equal($('error').hidden,false);
  assert.equal($('days').childElementCount,0);
  $('clear').onclick();
  assert.equal($('days').childElementCount,7);
  await role.onclick();
  assert.equal($('desk').hidden,true);
  assert.equal($('days').childElementCount,0);
  assert.equal($('metrics').childElementCount,0);
  role.dataset.roleBtn='Kế toán';
  await role.onclick();
  assert.equal($('days').childElementCount,7);
});

test('HTTP 409 chỉ hỏi tải lại khi revision cũ, không tự gửi lại lệnh',async()=>{
  let code='STALE_REVISION', accept=false, prompts=0, reloads=0, posts=0;
  const context={
    HOTEL_API_URL:'/api',
    fetch:async(url,options)=>{
      assert.equal(options.method,'POST');
      posts++;
      return new Response(JSON.stringify({error:{code,message:'Kiểm tra lịch'}}),{status:409});
    },
    confirm(message){
      assert.match(message,/chưa lưu/);
      prompts++;
      return accept;
    },
    location:{reload(){reloads++;}}
  };
  require('node:vm').runInNewContext(require('node:fs').readFileSync('js/api.js','utf8'),context);
  const send=()=>context.hotelApi('createBooking',{revision:1});
  assert.equal((await send()).error.code,code);
  assert.equal(reloads,0);
  accept=true;
  await send();
  assert.equal(reloads,1);
  code='CONFLICT';
  assert.equal((await send()).error.code,code);
  assert.deepEqual([posts,prompts,reloads],[3,2,1]);
});

test('Không đến chỉ sau hạn, bảo toàn cọc, lưu lịch sử và giải phóng đúng lịch',async()=>{
  const id='DP-103', store=testStorage(), fixture=structuredClone(seed);
  fixture.meta.now='2026-12-26T15:00:00+07:00';
  fixture.meta.guestId='G3';
  const call=session(store,fixture), before=await call();
  const body={id,reason:' Đã liên hệ khách ',request_id:'absent-1'};
  await call('noShowBooking',{...body,reason:'  '},422);
  await call('noShowBooking',{...body,fee:50000},422);
  const result=await call('noShowBooking',body);
  assert.equal(result.revision,before.revision+1);
  assert.deepEqual(result.rooms,before.rooms);
  assert.deepEqual(result.payments,before.payments);
  const saved=await session(store,fixture)();
  const r=saved.reservations.find(x=>x.id===id);
  assert.equal(r.status,'NO_SHOW');
  assert.equal(r.history.at(-1).reason,'Đã liên hệ khách');
  assert.equal(r.no_show_at,fixture.meta.now);
  const f=saved.folios.find(x=>x.reservation_id===id);
  assert.ok(f.paid_amount>0);
  assert.equal(r.history.at(-1).refund_due,f.paid_amount);
  assert.equal(f.balance,-f.paid_amount);
  assert.equal(f.vat_amount,0);
  assert.equal(HotelAPI.schedule(saved).data.sections[0].rooms[2].state,'available');
  assert.ok(!dashboardState(saved).arrivals.some(x=>x.id===id));
  for(const action of ['noShowBooking','cancelBooking','checkin','updateBooking']) await call(action,{id,reason:'Lặp'},409);
  await call('pay',{folio_id:f.id,amount:1,method:'CASH',request_id:'after-close'},409);
  const guest=await call('role',{role:'Khách'});
  assert.equal(dashboardState(guest).closedBookings.find(x=>x.id===id).refundDue,f.paid_amount);
  assert.ok(!JSON.stringify(guest).includes('Đã liên hệ khách'));
});
test('Không tự đóng, không cho báo vắng sớm hoặc thay đổi phòng đã nhận',async()=>{
  const call=session(), before=await call();
  await call('noShowBooking',{id:'DP-103',reason:'Chưa đến'},409);
  await call('noShowBooking',{id:'B4',reason:'Đang ở'},409);
  assert.deepEqual(await call(),before);
  const r={start_at:before.now,end_at:'2026-12-26T13:00:00+07:00'};
  assert.equal(HotelAPI.closurePolicy(r,r.end_at).deadline,r.end_at);
  const result=await call('cancelBooking',{id:'DP-103',reason:'Khách đổi lịch'});
  assert.equal(result.reservations.find(r=>r.id==='DP-103').history.at(-1).policy,'FREE_CANCEL');
});
test('Hủy muộn miễn phí, không chi hoàn tự động và không nhận lại cùng mã lệnh',async()=>{
  const fixture=structuredClone(seed);
  fixture.meta.now='2026-12-26T14:10:00+07:00';
  const call=session(null,fixture), before=await call();
  const body={id:'DP-103',reason:'Khách báo hủy',request_id:'late-cancel-1'};
  const result=await call('cancelBooking',body);
  const entry=result.reservations.find(r=>r.id===body.id).history.at(-1);
  assert.equal(entry.policy,'LATE_CANCEL');
  assert.equal(entry.fee,0);
  assert.deepEqual(result.payments,before.payments);
  await call('cancelBooking',{...body,id:'DP-204'},409);
});

const refundBody={folio_id:'F3',payment_id:'P3',amount:200000,reason:' Trả cọc ',request_id:'refund-a'};
test('Hoàn từng phần đến hết cọc, giữ phiếu gốc và tính thực thu đúng ngày hoàn',async()=>{
  const storage=testStorage(), call=session(storage);
  const before=await call('cancelBooking',{id:'DP-103',reason:'Đổi lịch'});
  const partial=await call('refund',refundBody);
  const folio=d=>d.folios.find(f=>f.id==='F3');
  assert.equal(folio(partial).balance,-650000);
  assert.equal(partial.payments.at(-1).reason,'Trả cọc');
  assert.deepEqual(partial.payments.slice(0,-1),before.payments);
  await call('refund',refundBody,409);
  await call('refund',{...refundBody,request_id:'refund-b',amount:650001},409);
  await call('refund',{...refundBody,request_id:'refund-b',amount:650000});
  const saved=await session(storage)();
  assert.equal(folio(saved).paid_amount,0);
  assert.equal(folio(saved).balance,0);
  assert.equal(HotelAPI.report(saved).data.days.at(-1).received,-850000);
  assert.equal(HotelAPI.report(saved).data.totals.received,HotelAPI.report(before).data.totals.received-850000);
  await call('refund',{...refundBody,amount:1,request_id:'refund-c'},409);
});
test('Chặn sai phiếu, sai số tiền, thiếu lý do, giả người duyệt và hoàn ngược phiếu hoàn',async()=>{
  const call=session(), before=await call();
  for(const patch of [{amount:0},{amount:-1},{amount:1.5},{reason:' '},{reason:'x'.repeat(301)},{approved_by:'admin'},{request_id:''}])
    await call('refund',{...refundBody,...patch},422);
  await call('refund',{...refundBody,payment_id:'P4'},404);
  assert.deepEqual(await call(),before);
  const done=await call('refund',refundBody);
  await call('refund',{...refundBody,payment_id:done.payments.at(-1).id,request_id:'reverse'},409);
  assert.deepEqual(await call(),done);
});
test('Hoàn tiền phòng sau phát hành giữ hóa đơn, mở lại đối soát và tăng nợ',async()=>{
  const call=session();
  await call('checkout',{id:'B4',note:'',fee:150000});
  await call('issueInvoice',{folio_id:'F4'});
  const before=await call('reconcile',{id:'B4'});
  const done=await call('refund',{...refundBody,folio_id:'F4',payment_id:'P4',amount:2200000});
  const f=done.folios.find(x=>x.id==='F4');
  assert.equal(f.reconciled,false);
  assert.equal(f.balance,f.total);
  assert.deepEqual(done.invoices,before.invoices);
});

test('Ca quầy tách đầu ca, thu, hoàn và số thực đếm theo từng phương thức',async()=>{
  const storage=testStorage(), call=session(storage);
  const opened=await call('openShift',{opening_cash:200000});
  const shift_id=opened.shifts[0].id;
  const paid=await call('pay',receipt);
  const payment_id=paid.payments.at(-1).id;
  for (const method of ['TRANSFER','CARD'])
    await call('pay',{...receipt,method,request_id:method,amount:10000});
  const refund={folio_id:'F4',payment_id,amount:15000,reason:'Hoàn một phần'};
  await call('refund',{...refund,refund_method:'TRANSFER'},422);
  const net=await call('refund',refund);
  assert.deepEqual(net.shifts[0].expected,{CASH:235000,TRANSFER:10000,CARD:10000});
  assert.equal(net.payments.filter(p=>p.shift_id===shift_id).length,4);
  const close={shift_id,actual:{CASH:234000,TRANSFER:11000,CARD:10000},handover_to:'Lan',note:'Thiếu tiền mặt'};
  const closed=await call('closeShift',close);
  assert.deepEqual(closed.shifts[0].difference,{CASH:-1000,TRANSFER:1000,CARD:0});
  assert.deepEqual((await session(storage)()).shifts,closed.shifts);
  await call('pay',{...receipt,request_id:'after'},409);
  await call('refund',refund,409);
  await call('openShift',{opening_cash:0});
  const next=await call('refund',refund);
  assert.deepEqual(next.shifts[0],closed.shifts[0]);
  assert.deepEqual(next.shifts[1].expected,{CASH:-15000,TRANSFER:0,CARD:0});
  const saved=JSON.parse(storage.getItem(sessionKey));
  saved.db.shifts[0].actual.CASH++;
  assert.equal(require('../js/api.js').decodeSession(JSON.stringify(saved),seed),null);
});

test('Từ chối ca trùng, dữ liệu sai, ghi đè số sổ và lặp mã yêu cầu',async()=>{
  const call=session();
  for(const opening_cash of [-1,0.5,'1',Number.MAX_SAFE_INTEGER+1]) await call('openShift',{opening_cash},422);
  const body={opening_cash:0,request_id:'open-1'};
  const s=(await call('openShift',body)).shifts[0];
  await call('openShift',{opening_cash:10},409);
  const close={shift_id:s.id,actual:{CASH:0,CARD:0,TRANSFER:0},handover_to:'Lan',note:'Đủ quỹ',request_id:'close-1'};
  for(const patch of [{note:' '},{handover_to:''},{actual:{CASH:0}},{actual:{...close.actual,CASH:-1}},{expected:{}}])
    await call('closeShift',{...close,...patch},422);
  await call('closeShift',close);
  await call('openShift',body,409);
  await call('openShift',{opening_cash:1});
  await call('closeShift',close,409);
  await call('closeShift',{...close,request_id:'wrong-shift'},409);
  assert.equal((await call()).shifts.at(-1).status,'OPEN');
});

test('Hoàn phiếu cũ thiếu phương thức phải xác định kênh khi đối soát ca',async()=>{
  const call=session();
  await call('openShift',{opening_cash:0});
  const body={folio_id:'F3',payment_id:'P3',amount:5000,reason:'Hoàn cọc'};
  await call('refund',body,422);
  const d=await call('refund',{...body,refund_method:'TRANSFER'});
  assert.equal(d.shifts[0].expected.TRANSFER,-5000);
  const guest=await call('role',{role:'Khách'});
  assert.ok(!('shifts' in guest) && guest.payments.every(p=>!('shift_id' in p)));
  await call('openShift',{opening_cash:0},403);
});

test('Không phục hồi giao dịch sai thời điểm hoặc ca mở có dữ liệu bàn giao giả',async()=>{
  const storage=testStorage(), call=session(storage);
  await call('openShift',{opening_cash:0});
  await call('pay',receipt);
  const saved=JSON.parse(storage.getItem(sessionKey));
  const decode=()=>require('../js/api.js').decodeSession(JSON.stringify(saved),seed);
  assert.ok(decode());
  const p=saved.db.payments.at(-1), stamp=p.paid_at;
  p.paid_at='2020-01-01T00:00:00+07:00';
  assert.equal(decode(),null);
  p.paid_at=stamp;
  saved.db.shifts[0].handover_to='Mai';
  assert.equal(decode(),null);
});

test('Giao dọn, kiểm tra lại và chỉ nhận khách sau khi duyệt sạch',async()=>{
  const call=session(), id='R3';
  const manage=(op,status=200)=>call('manageRoom',{id,op,assignee:'buong01'},status);
  const work=(op,status=200)=>call('roomWork',{id,op},status);
  const role=role=>call('role',{role});
  await manage('assign');
  for (const state of ['DIRTY','CLEANING','INSPECTION']) {
    const view=await call();
    assert.equal(view.rooms[2].housekeeping,state);
    assert.equal(dashboardState(view).arrivals.find(r=>r.id==='DP-103').readyForCheckin,false);
    await call('checkin',{id:'DP-103'},409);
    await call('clean',{id},409);
    await call('update',{entity:'rooms',id,values:{housekeeping:'CLEAN'}},409);
    const worker=await role('Buồng phòng');
    assert.deepEqual(worker.rooms.map(r=>r.id),[id]);
    assert.ok(!worker.guests && !worker.payments && !worker.reservations);
    await manage('approve',403);
    await work('approve',409);
    if(state==='DIRTY') await work('finish',409);
    if(state!=='INSPECTION') await work(state==='DIRTY'?'start':'finish');
    await role('Admin');
  }
  await manage('redo');
  await role('Buồng phòng');
  await work('start');
  await work('finish');
  await role('Lễ tân');
  const clean=await manage('approve');
  assert.equal(clean.rooms[2].housekeeping,'CLEAN');
  assert.equal(clean.rooms[2].assignee,undefined);
  await call('checkin',{id:'DP-103'});
  await manage('assign',409);
  await manage('maintenance',409);
});

test('Bảo trì chặn đặt mới, đổi và nhận phòng, kết thúc phải dọn',async()=>{
  const call=session(),id='R3';
  await call('manageRoom',{id,op:'assign',assignee:'buong01'});
  await call('role',{role:'Buồng phòng'});
  assert.equal((await call('roomWork',{id,op:'maintenance'})).rooms.length,0);
  const d=await call('role',{role:'Admin'});
  assert.equal(d.rooms[2].housekeeping,'MAINTENANCE');
  assert.equal(HotelAPI.bookingQuote(d,{room_id:id}).status,409);
  assert.ok(!HotelAPI.transferRooms(d,'B4').some(r=>r.id===id));
  await call('checkin',{id:'DP-103'},409);
  await call('clean',{id},409);
  assert.equal((await call('manageRoom',{id,op:'repairDone'})).rooms[2].housekeeping,'DIRTY');
  await call('checkin',{id:'DP-103'},409);
});

test('Giữ việc đang dọn khi tải lại và ẩn người nhận việc với khách',async()=>{
  const storage={getItem(){return this.value},setItem(k,v){this.value=v}};
  const call=session(storage);
  await call('manageRoom',{id:'R3',op:'assign',assignee:'buong01'});
  await call('role',{role:'Buồng phòng'});
  await call('roomWork',{id:'R3',op:'start'});
  const reload=session(storage);
  assert.equal((await reload()).rooms[0].housekeeping,'CLEANING');
  const guest=await reload('role',{role:'Khách'});
  assert.ok(!JSON.stringify(guest).includes('buong01'));
  await reload('manageRoom',{id:'R3',op:'approve'},403);
});

test('DOM Buồng phòng từ giao việc đến duyệt sạch, đổi vai trò demo',async()=>{
  class Node {
    children=[];
    append(...nodes){this.children.push(...nodes)}
    replaceChildren(){this.children=[]}
    setAttribute(){}
    add(option){this.value??=option.value}
  }
  const elements={};
  const document={getElementById:id=>elements[id]??=new Node(),createElement:()=>new Node()};
  const api=HotelAPI.create(HotelAPI.mock(seed,null));
  require('node:vm').runInNewContext(require('node:fs').readFileSync('js/buong-phong.js','utf8'),{
    document,HotelAPI,hotelApi:api,window:{},confirm:()=>true,Option:class {constructor(name,value){this.value=value}}
  });
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  await tick();
  async function click(label) {
    const btn=elements.rooms.children[0].children[1].children.find(el=>el.textContent===label);
    assert.ok(btn,label);
    btn.onclick();
    await tick();
  }
  await click('Giao dọn');
  await elements.demo.onclick();
  assert.equal(elements.rooms.children.length,1);
  assert.equal(elements.home.hidden,true);
  const id=(await api()).data.rooms[0].id;
  await click('Bắt đầu dọn');
  await click('Gửi kiểm tra');
  assert.equal(elements.rooms.children[0].children[1].children.length,0);
  await elements.demo.onclick();
  await click('Xác nhận sạch');
  assert.equal((await api()).data.rooms.find(r=>r.id===id).housekeeping,'CLEAN');
});

test('Báo giá đổi phòng giữ mặc định, chỉ đổi giá đêm còn lại và lưu hóa đơn',async()=>{
  const fixture=structuredClone(seed), storage=testStorage();
  fixture.db.rooms.at(-1).room_type_id='T4';
  const call=session(storage,fixture);
  await call('addService',{id:'B1',service_id:'S1',quantity:1,request_id:'water-move'});
  const d=await call(), body={id:'B1',room_id:'R12'};
  const keep=HotelAPI.stayQuote(d,'transfer',body).data;
  assert.equal(keep.rate_delta,250000);
  assert.equal(keep.delta,0);
  body.apply_rate=true;
  const q=HotelAPI.stayQuote(d,'transfer',body).data;
  assert.equal(q.remaining,1);
  assert.equal(q.delta,250000);
  assert.equal(q.total,1970000);
  await call('transfer',{...body,expected_delta:0},409);
  assert.deepEqual(await call(),d);
  await call('transfer',{...body,expected_delta:q.delta,request_id:'move-one'});
  const reload=session(storage,fixture), moved=await reload();
  assert.equal(moved.folios[0].balance,q.balance);
  assert.equal(moved.reservations[0].history.at(-1).delta,q.delta);
  assert.deepEqual(moved.payments,d.payments);
  await reload('checkout',{id:'B1',note:''});
  const issued=await reload('issueInvoice',{folio_id:'F1'});
  const inv=issued.invoices.find(i=>i.folio_id==='F1');
  assert.deepEqual(inv.room_lines,[{quantity:1,unit_price:850000},{quantity:1,unit_price:1100000}]);
  assert.equal(inv.total,q.total);
});

test('Đổi hai lần không tính lại đêm cũ, giảm giá trả về đúng công nợ',async()=>{
  const fixture=structuredClone(seed);
  fixture.db.rooms.at(-1).room_type_id='T4';
  const call=session(null,fixture);
  await call('transfer',{id:'B1',room_id:'R12',apply_rate:true});
  const d=await call('clean',{id:'R1'});
  const body={id:'B1',room_id:'R1',apply_rate:true};
  const q=HotelAPI.stayQuote(d,'transfer',body).data;
  assert.equal(q.delta,-250000);
  const back=await call('transfer',body);
  assert.equal(back.folios[0].total,1700000);
  assert.equal(back.reservations[0].history.filter(x=>x.action==='transfer').length,2);
});

test('Gia hạn theo giờ xem trước đúng phí, chặn gửi lặp và cho phép sát lịch sau',async()=>{
  const call=session();
  const booking=await call('createBooking',{room_id:'R12',guest_name:'Mai',unit:'HOUR',
    start_at:'2026-12-26T12:30:00+07:00',end_at:'2026-12-26T14:30:00+07:00'});
  const id=booking.reservations.at(-1).id;
  await call('checkin',{id});
  const d=await call('createBooking',{room_id:'R12',guest_name:'Nam',unit:'HOUR',
    start_at:'2026-12-26T16:30:00+07:00',end_at:'2026-12-26T19:00:00+07:00'});
  const body={id,note:'',request_id:'extend-once'};
  const q=HotelAPI.stayQuote(d,'extend',body).data;
  assert.equal(q.delta,340000);
  const after=await call('extend',{...body,expected_delta:q.delta});
  assert.equal(after.folios.find(x=>x.reservation_id===id).balance,q.balance);
  await call('extend',body,409);
  assert.equal(HotelAPI.stayQuote(after,'extend',body).status,409);
  await call('extend',{id,note:''},409);
  assert.deepEqual(await call(),after);
});

test('Gia hạn quá giờ tính cả miễn phụ thu và chặn vượt 20 giờ theo phút',async()=>{
  const call=session(),d=await call();
  const body={id:'B4',note:'',fee:0};
  const q=HotelAPI.stayQuote(d,'extend',body).data;
  assert.equal(q.delta,-150000);
  const after=await call('extend',body);
  assert.equal(after.folios[3].balance,q.balance);
  assert.equal(after.reservations[3].history.at(-1).old_fee,150000);
  d.reservations[3].end_at='2026-12-26T18:01:00+07:00';
  assert.equal(HotelAPI.stayQuote(d,'extend',{id:'B4'}).status,422);
});

test('Drawer xem trước gia hạn theo giờ rồi quay lại trả phòng không làm đổi folio',async()=>{
  const call=session();
  const booking=await call('createBooking',{room_id:'R12',guest_name:'Mai',unit:'HOUR',
    start_at:'2026-12-26T12:30:00+07:00',end_at:'2026-12-26T14:30:00+07:00'});
  const id=booking.reservations.at(-1).id;
  const data=await call('checkin',{id});
  const {body,rows}=await financialView(data,'LT-'+id);
  function findAction(el){
    if(el.id==='stay-action-select') return el;
    for(const child of el.children){
      const match=findAction(child);
      if(match) return match;
    }
  }
  const select=findAction(body);
  for(const value of ['extend','checkout']){
    select.value=value;
    select.listeners.change();
    assert.equal(rows()['Còn phải thu'],value==='extend'?'680.000 đ':'340.000 đ');
  }
  assert.deepEqual(await call(),data);
});
const serviceBody={id:'B1',quantity:2,service_id:'S1',request_id:'room-order'};
function guestSession(storage) {
  const fixture=structuredClone(seed);
  fixture.meta.guestId='G1';
  return session(storage,fixture);
}
test('Chỉ khách đang ở được đặt dịch vụ cho chính mình, không cho sửa giá hoặc đặt phụ thu',async()=>{
  const call=guestSession();
  await call('requestService',serviceBody,403);
  await call('role',{role:'Khách'});
  await call('requestService',{...serviceBody,id:'B2'},403);
  for (const extra of [{service_id:'S2'},{quantity:0},{quantity:100},{quantity:1.2},{amount:1},{unit_price:1}])
    await call('requestService',{...serviceBody,...extra},422);
  await call('processService',{id:'B1',op:'accept'},403);
  const other=session();
  await other('role',{role:'Khách'});
  await other('requestService',{...serviceBody,id:'DP-103'},409);
});
test('Yêu cầu theo khách khi đổi phòng, ghi phí một lần và giữ qua tải lại, trả phòng',async()=>{
  const storage=testStorage(),call=guestSession(storage);
  const before=(await call('role',{role:'Khách'})).folios[0];
  const pending=(await call('requestService',serviceBody)).folios[0];
  assert.equal(pending.balance,before.balance);
  await call('requestService',serviceBody,409);
  const body={id:'B1',service_request_id:pending.service_requests[0].id};
  await call('role',{role:'Lễ tân'});
  await call('checkout',{id:'B1',note:''},409);
  await call('processService',{...body,op:'complete'},409);
  await call('processService',{...body,op:'accept'});
  await call('transfer',{id:'B1',room_id:'R12'});
  const reload=guestSession(storage);
  await reload('processService',{...body,op:'complete',amount:0},422);
  await reload('processService',{...body,op:'complete'});
  await reload('processService',{...body,op:'complete',request_id:'new-key'},409);
  await reload('checkout',{id:'B1',note:''});
  const guest=await guestSession(storage)('role',{role:'Khách'});
  const f=guest.folios[0];
  assert.equal(f.balance,before.balance+40000);
  assert.equal(f.items.length,1);
  assert.equal(f.items[0].room_id,'R12');
  assert.equal(f.service_requests[0].status,'COMPLETED');
  assert.equal(f.service_requests[0].closed_by,undefined);
  const {$}=await financialView(guest);
  assert.match($('guest-services').children.at(-1).textContent,/Đã thực hiện/);
  const raw=JSON.parse(storage.getItem('an_nhien_hotel_v2'));
  raw.db.folios[0].items[0].quantity=4;
  assert.equal(require('../js/api.js').decodeSession(JSON.stringify(raw),seed),null);
});
test('Từ chối cần lý do, khách thấy lý do và không bị tính tiền',async()=>{
  const call=guestSession();
  const before=await call('role',{role:'Khách'});
  const f=(await call('requestService',serviceBody)).folios[0];
  const body={id:'B1',service_request_id:f.service_requests[0].id,op:'reject'};
  await call('role',{role:'Admin'});
  await call('processService',body,422);
  await call('processService',{...body,reason:'Hết hàng'});
  await call('processService',{...body,op:'accept'},409);
  const guest=await call('role',{role:'Khách'});
  assert.equal(guest.folios[0].balance,before.folios[0].balance);
  const {$}=await financialView(guest);
  assert.match($('guest-services').children.at(-1).textContent,/Đã từ chối · Hết hàng/);
});
