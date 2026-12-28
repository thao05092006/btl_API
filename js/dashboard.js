// Chỉ chuyển đổi dữ liệu cho giao diện. Mọi thay đổi nghiệp vụ đi qua hotelApi.
globalThis.dashboardState = function (data, previous = {}) {
  const date = iso => iso.slice(0,10).split('-').reverse().join('/');
  const time = iso => iso.slice(11,16);
  const nowMs = Date.parse(data.now);
  const today = date(data.now);
  const dayStart = Date.parse(data.now.slice(0,10)+'T00:00:00+07:00');
  const rooms = data.rooms.map(room => ({
    ...room, status:'available',
    type:data.room_types.find(t => t.id === room.room_type_id).name,
    rate:HotelAPI.rateFor(data.rates,room.room_type_id,'NIGHT',data.now.slice(0,10))?.amount ?? null
  }));
  const closedBookings = [];
  const stays = [], arrivals = [], receiptsExported = {};
  for (const r of data.reservations) {
    if (data.role === 'Khách' && ['CANCELLED','NO_SHOW'].includes(r.status)) {
      const f = data.folios.find(x=>x.reservation_id===r.id);
      closedBookings.push({id:r.id,statusLabel:r.status==='NO_SHOW'?'Khách không đến':'Đã hủy',
        refunded:data.payments.filter(p=>p.folio_id===f.id && p.kind==='REFUND' && p.status==='SUCCEEDED')
          .reduce((sum,p)=>sum+p.amount,0),
        refundDue:Math.max(0,-f.balance)});
    }
    if (!['CHECKED_IN','CHECKED_OUT','CONFIRMED'].includes(r.status)) continue;
    if (r.status === 'CONFIRMED' && data.role !== 'Khách' &&
        (Date.parse(r.start_at) >= dayStart+86400000 || Date.parse(r.end_at) <= dayStart)) continue;
    const room = rooms.find(x => x.id === r.room_id);
    const guest = data.guests.find(g => g.id === r.guest_id);
    const folio = data.folios.find(f => f.reservation_id === r.id);
    const unit = r.booked_unit || data.rates.find(x=>x.id===r.rate_id)?.unit || 'NIGHT';
    const quantity = HotelAPI.bookingQuantity(r.start_at,r.end_at,unit);
    const common = {
      durationLabel:quantity+' '+({NIGHT:'đêm',HOUR:'giờ',DAY:'ngày'})[unit],
      reservationId:r.id, guest:guest.name, phone:guest.phone || 'Chưa cập nhật',
      room:room.number, roomType:room.type, note:r.note || '', guestsCount:r.guest_count,
      checkoutTime:time(r.end_at), checkoutDate:date(r.end_at),
      nights:(Date.parse(r.end_at.slice(0,10))-Date.parse(r.start_at.slice(0,10)))/86400000,
      roomRate:r.booked_amount ?? data.rates.find(x => x.id === r.rate_id)?.amount,
      roomAmount:folio.room_amount, serviceAmount:folio.service_amount ?? (folio.items || []).reduce((sum,item)=>sum+item.amount,0), total:folio.total,
      paidAmount:folio.paid_amount, lateFee:folio.late_fee ?? folio.surcharge, surcharge:folio.surcharge,balance:folio.balance
    };
    if (r.status === 'CONFIRMED' && !room.available_today) room.bookingId = r.id;
    if (date(r.start_at) === today || data.role === 'Khách') {
      const waiting = r.status === 'CONFIRMED';
      arrivals.push({...common,id:r.id,arrivalDate:date(r.start_at),arrivalTime:time(r.start_at),
        depositPaid:folio.paid_amount,status:waiting?'waiting':r.status.toLowerCase(),
        statusLabel:waiting?'Chờ nhận phòng':r.status==='CHECKED_IN'?'Đã nhận phòng':'Đã trả phòng',
        readyForCheckin:room.housekeeping==='CLEAN' && !data.reservations.some(x=>x.room_id===room.id && x.status==='CHECKED_IN'),
        roomReady:waiting && data.role==='Khách' && date(r.start_at)!==today
          ? 'Phòng đã được giữ theo lịch đặt.'
          : waiting && data.reservations.some(x=>x.room_id===room.id && x.status==='CHECKED_IN')
          ? 'Phòng đang có khách, cần trả và dọn phòng trước khi bàn giao'
          : room.housekeeping==='CLEAN'?'Phòng đã dọn sạch, sẵn sàng bàn giao':'Phòng chưa sẵn sàng · '+HotelAPI.housekeepingLabels[room.housekeeping]});
      receiptsExported[r.id] = folio.reconciled;
    }
    if (!r.stay_id || data.role === 'Khách') continue;
    const out = r.status === 'CHECKED_OUT';
    const lateMs = r.status === 'CHECKED_IN' ? Math.max(0, nowMs - Date.parse(r.end_at)) : 0;
    const overdueMinutes = Math.floor(lateMs / 60000);
    const overdueDuration = overdueMinutes ? overdueMinutes + ' phút' : 'dưới 1 phút';
    const status = out?'checked_out':lateMs > 0?'overdue':common.checkoutDate === today?'departing':'occupied';
    const labels = {checked_out:'Đã trả phòng',occupied:'Đang ở',departing:'Sắp trả',
      overdue:'Quá '+overdueDuration};
    stays.push({...common,id:r.stay_id,status,overdueMinutes,overdueDuration:lateMs ? overdueDuration : null,statusLabel:labels[status],
      checkIn:date(r.checked_in_at)+' · '+time(r.checked_in_at)});
    receiptsExported[r.stay_id] = folio.reconciled;
    if (!out) Object.assign(room,{status,guest:guest.name,stayId:r.stay_id});
  }
  if (data.role === 'Khách') {
    for (const r of data.reservations.filter(x => x.status === 'CHECKED_IN')) {
      rooms.find(x => x.id === r.room_id).status = 'occupied';
    }
  }
  return {role:data.role,revision:data.revision,permissions:data.permissions,rooms,arrivals,stays,closedBookings,
    receiptsExported,rangeDays:previous.rangeDays || 7,selectedDate:previous.selectedDate || today.slice(0,5)};
};
