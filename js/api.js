(function (root) {
  'use strict';
  const permissions = {
    Admin: ['manageHousekeeping','dashboard','calendar','booking','stay','rooms','billing','reports','operate','reconcile','refund','reset'],
    'Buồng phòng': ['housekeeping'],
    'Lễ tân': ['manageHousekeeping','dashboard','calendar','booking','stay','billing','operate'],
    'Kế toán': ['dashboard','calendar','billing','reports','reconcile','refund'],
    'Khách': ['portal','availability']
  };
  const housekeepingLabels = {CLEAN:'Sạch',DIRTY:'Chờ dọn',CLEANING:'Đang dọn',INSPECTION:'Chờ kiểm tra',MAINTENANCE:'Bảo trì'};
  const quickClean = room => room.housekeeping==='DIRTY' && !room.assignee;
  const clone = value => JSON.parse(JSON.stringify(value));
  const netPayment = p => p.kind==='REFUND' ? -p.amount : p.amount;
  function refundable(payments,source) {
    return payments.reduce((left,p)=>p.kind==='REFUND' && p.status==='SUCCEEDED' &&
      p.original_payment_id===source.id ? left-p.amount : left,source.amount);
  }
  const fail = (status, code, message) => ({status, data:null, error:{code,message}});
  const conflict = () => fail(409,'CONFLICT','Trạng thái đã thay đổi hoặc phòng chưa sẵn sàng.');
  const invalid = () => fail(422,'INVALID_INPUT','Thông tin không hợp lệ.');
  const forbidden = () => fail(403,'FORBIDDEN','Vai trò hiện tại không có quyền thao tác.');
  const missing = () => fail(404,'NOT_FOUND','Không tìm thấy hồ sơ.');
  const key = 'an_nhien_hotel_v2';
  const fields = {
    rooms:['number','floor','room_type_id','housekeeping'],
    room_types:['name','capacity'],
    rates:['room_type_id','unit','amount','season','valid_from','valid_to']
  };
  const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
    && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  const tidy = s => typeof s === 'string' ? s.normalize().trim().replace(/\s+/g,' ') : null;
  const blocked = message => fail(409,'CONFLICT',message);
  function rateFor(rates, typeId, unit, date) {
    if (!validDate(date)) return null;
    const matches = rates.filter(r => r.room_type_id === typeId && r.unit === unit &&
      r.valid_from <= date && date <= r.valid_to);
    return matches.find(r => r.season) || matches[0] || null;
  }

  function editCatalog(db, action, {entity,id,values}, revision) {
    if (typeof entity !== 'string' || !Object.hasOwn(fields,entity)) return invalid();
    const rows = db[entity];
    const creating = action === 'create';
    const current = creating ? null : rows.find(r => r.id === id);
    if (!creating && !current) return missing();
    const linked = creating ? [] : db.reservations.filter(r =>
      entity === 'rooms' ? r.room_id === id : entity === 'rates' && r.rate_id === id);
    if (action === 'delete') {
      if (entity==='rooms' && (current.assignee || current.housekeeping==='MAINTENANCE')) return conflict();
      if (linked.length || (entity === 'rooms' && db.reservations.some(r=>r.history?.some(e=>e.room_id===id)))) return blocked('Đã có đặt phòng tham chiếu bản ghi này.');
      if (entity === 'room_types' && [...db.rooms,...db.rates].some(r => r.room_type_id === id))
        return blocked('Loại phòng đang được dùng trong danh mục phòng hoặc bảng giá.');
      rows.splice(rows.indexOf(current),1);
      return;
    }
    if (!values || typeof values !== 'object' || Array.isArray(values) ||
        !Object.keys(values).length || Object.keys(values).some(k => !fields[entity].includes(k))) return invalid();
    const next = {...(current || {id:entity+'-'+(revision+1)}),...values};
    const others = rows.filter(r => r !== current);
    if (others.some(r => r.id === next.id)) return conflict();
    const type = db.room_types.find(t => t.id === next.room_type_id);
    if (entity !== 'room_types' && !type) return fail(422,'INVALID_INPUT','Loại phòng không tồn tại.');
    if (entity === 'rooms') {
      next.number = tidy(next.number)?.toUpperCase();
      if (!next.number || !/^[\p{L}\d][\p{L}\d .-]{0,19}$/u.test(next.number) ||
          !Number.isSafeInteger(next.floor)) return invalid();
      if (creating && next.housekeeping === undefined) next.housekeeping = 'CLEAN';
      if (!Object.hasOwn(housekeepingLabels,next.housekeeping)) return invalid();
      if (creating && !['CLEAN','DIRTY'].includes(next.housekeeping)) return invalid();
      if (!creating && next.housekeeping!==current.housekeeping &&
          !(current.housekeeping==='CLEAN' && next.housekeeping==='DIRTY'))
        return blocked('Hãy xử lý trạng thái tại trang Buồng phòng.');
      if (others.some(r => r.number.toUpperCase() === next.number)) return blocked('Số phòng đã tồn tại.');
      if (linked.some(r => ['CHECKED_IN','CONFIRMED'].includes(r.status)) &&
          (next.room_type_id !== current.room_type_id || next.number !== current.number))
        return blocked('Không thể đổi số hoặc loại phòng khi đang có khách hoặc có đặt trước.');
      if (linked.some(r => r.status === 'CHECKED_IN') && next.housekeeping !== current.housekeeping)
        return blocked('Không thể đổi trạng thái dọn phòng khi khách đang ở.');
    } else if (entity === 'room_types') {
      next.name = tidy(next.name);
      if (!next.name || next.name.length > 80 || !Number.isSafeInteger(next.capacity) || next.capacity < 1)
        return invalid();
      if (others.some(t => t.name.toLowerCase() === next.name.toLowerCase())) return blocked('Tên loại phòng đã tồn tại.');
      if (db.reservations.some(r => ['CHECKED_IN','CONFIRMED'].includes(r.status) &&
          r.guest_count > next.capacity && db.rooms.some(room => room.id === r.room_id && room.room_type_id === next.id)))
        return blocked('Sức chứa thấp hơn số khách đã đặt.');
    } else {
      next.currency = 'VND';
      next.season = next.season === undefined ? '' : tidy(next.season);
      if (next.season === null || next.season.length > 80 || !['HOUR','DAY','NIGHT'].includes(next.unit)
          || !Number.isSafeInteger(next.amount) || next.amount <= 0 || !validDate(next.valid_from)
          || !validDate(next.valid_to) || next.valid_from > next.valid_to) return invalid();
      if (linked.length && (next.room_type_id !== current.room_type_id || next.unit !== current.unit))
        return blocked('Không thể đổi loại phòng hoặc đơn vị của giá đã được đặt.');
      if (others.some(r => r.room_type_id === next.room_type_id && r.unit === next.unit &&
          Boolean(r.season) === Boolean(next.season) && r.valid_from <= next.valid_to && next.valid_from <= r.valid_to))
        return blocked('Trùng thời gian áp dụng với giá cùng loại phòng, đơn vị và mức ưu tiên.');
    }
    if (creating) rows.push(next);
    else Object.assign(current,next);
  }

  // Ngày vận hành theo giờ Việt Nam. Mốc kết thúc không thuộc khoảng lưu trú.
  function schedule(data, {date = data.now.slice(0,10), floor = '', status = ''} = {}) {
    if (!data.permissions.includes('calendar') || data.role === 'Khách') return forbidden();
    if (!validDate(date) || !['','available','reserved','occupied','dirty','overdue'].includes(status)) return invalid();
    const today = data.now.slice(0,10);
    const start = Date.parse(date+'T00:00:00+07:00'), end = start+86400000;
    const now = Date.parse(data.now);
    const byRoom = new Map();
    // Mỗi lần chuyển kết thúc một khoảng ở phòng cũ.
    const segments = data.reservations.flatMap(r => {
      let from = r.checked_in_at;
      const past = [];
      for (const e of r.history || []) {
        if (e.action !== 'transfer') continue;
        if (from < e.at) past.push({...r,room_id:e.from_room_id,checked_in_at:from,
          checked_out_at:e.at,booked_amount:e.old_rate ?? r.booked_amount,status:'CHECKED_OUT'});
        from = e.at;
      }
      return [...past,{...r,checked_in_at:from}];
    });
    for (const r of segments) {
      if (!['CONFIRMED','CHECKED_IN','CHECKED_OUT'].includes(r.status)) continue;
      const active = r.status === 'CHECKED_IN';
      const from = r.checked_in_at || r.start_at;
      const until = r.checked_out_at || r.end_at;
      const live = active && date === today && Date.parse(from) <= now;
      const effectiveEnd = active ? Math.max(now,Date.parse(until)) : Date.parse(until);
      if (!live && (Date.parse(from) >= end || effectiveEnd <= start)) continue;
      const overdue = live && Date.parse(r.end_at) < now;
      const state = overdue ? 'overdue' : live ? 'occupied' :
        r.status === 'CONFIRMED' || date > today ? 'reserved' : 'occupied';
      const rate = data.rates.find(x => x.id === r.rate_id);
      const entries = byRoom.get(r.room_id) || [];
      entries.push({id:r.id, stayId:r.stay_id, from, until, state,
        history:date < today || r.status === 'CHECKED_OUT',
        guest:data.guests.find(g => g.id === r.guest_id)?.name, count:r.guest_count,
        amount:r.booked_amount ?? rate?.amount, unit:r.booked_unit ?? rate?.unit,
        overdueMinutes:overdue ? Math.floor((now-Date.parse(r.end_at))/60000) : 0});
      byRoom.set(r.room_id,entries);
    }
    const groups = new Map();
    const floors = [...new Set(data.rooms.map(r=>r.floor))].sort((a,b)=>a-b);
    for (const level of floors) groups.set(level,[]);
    for (const room of data.rooms) {
      if (floor !== '' && String(room.floor) !== String(floor)) continue;
      const entries = (byRoom.get(room.id) || []).sort((a,b)=>Date.parse(a.from)-Date.parse(b.from));
      const relevant = entries.filter(e=>date < today || !e.history);
      const primary = relevant.find(e=>e.state !== 'reserved') || relevant[0];
      const dirty = room.housekeeping === 'MAINTENANCE' || (date === today && room.housekeeping !== 'CLEAN');
      const state = primary?.state || (dirty ? 'dirty' : 'available');
      if (status && status !== state && !(status === 'dirty' && dirty)
          && !relevant.some(e=>e.state === status || (status === 'occupied' && e.state === 'overdue'))) continue;
      const type = data.room_types.find(t=>t.id === room.room_type_id);
      groups.get(room.floor).push({...room, type:type?.name, capacity:type?.capacity,
        rate:rateFor(data.rates,room.room_type_id,'NIGHT',date)?.amount ?? null,
        state, dirty, primary, entries});
    }
    const sections = Array.from(groups, ([floor,rooms])=>({floor,
      rooms:rooms.sort((a,b)=>a.number.localeCompare(b.number,'vi',{numeric:true}))
    })).filter(group=>group.rooms.length);
    return {status:200,error:null,data:{date,today,floors,sections}};
  }

  // Mọi mốc đặt phòng dùng giờ Việt Nam, khoảng [nhận, trả).
  function validStamp(value) {
    return typeof value === 'string' && validDate(value.slice(0,10)) &&
      /^T([01]\d|2[0-3]):[0-5]\d:[0-5]\d\+07:00$/.test(value.slice(10));
  }

  function overlaps(db, id, room, start, end, now) {
    return db.reservations.some(r => r.id !== id && r.room_id === room &&
      ['CONFIRMED','CHECKED_IN'].includes(r.status) &&
      (r.checked_in_at || r.start_at) < end &&
      (start < r.end_at || (r.status === 'CHECKED_IN' && start <= now)));
  }

  function bookingQuantity(start_at,end_at,unit) {
    const date = start_at.slice(0,10);
    const duration = Date.parse(end_at)-Date.parse(start_at);
    return unit === 'NIGHT'
      ? Math.max(1,(Date.parse(end_at.slice(0,10))-Date.parse(date))/86400000)
      : Math.ceil(duration/(unit === 'HOUR' ? 3600000 : 86400000));
  }

  function quote(db, now, current, values) {
    const {room_id, start_at, end_at, guest_count, unit} = values;
    const room = db.rooms.find(x => x.id === room_id);
    if (room?.housekeeping==='MAINTENANCE') return blocked('Phòng đang bảo trì.');
    if (!room || !validStamp(start_at) || !validStamp(end_at) || start_at >= end_at ||
        start_at < now || !['NIGHT','DAY','HOUR'].includes(unit))
      return fail(422,'INVALID_INPUT','Kiểm tra phòng, thời gian nhận và trả theo giờ Việt Nam.');
    const type = db.room_types.find(t => t.id === room.room_type_id);
    if (!Number.isSafeInteger(guest_count) || guest_count < 1 || guest_count > type.capacity)
      return fail(422,'INVALID_INPUT','Phòng chỉ nhận từ 1 đến '+type.capacity+' khách.');
    if (overlaps(db,current?.id,room_id,start_at,end_at,now))
      return blocked('Phòng '+room.number+' đã có khách hoặc trùng lịch đặt phòng.');
    const date = start_at.slice(0,10);
    const locked = current?.room_id === room_id && current.start_at.startsWith(date) &&
      current.booked_unit === unit;
    const rate = locked ? {id:current.rate_id,amount:current.booked_amount}
      : rateFor(db.rates,room.room_type_id,unit,date);
    if (!rate) return fail(422,'NO_RATE','Chưa có giá áp dụng cho ngày nhận phòng.');
    const quantity = bookingQuantity(start_at,end_at,unit);
    const room_amount = quantity*rate.amount;
    if (!Number.isSafeInteger(room_amount)) return invalid();
    return {status:200,error:null,data:{rate_id:rate.id,booked_amount:rate.amount,
      booked_unit:unit,quantity,room_amount}};
  }

  function bookingQuote(data, values) {
    if (!data.permissions.includes('booking')) return forbidden();
    if (!values || typeof values !== 'object') return invalid();
    const current = data.reservations.find(r=>r.id === values.id);
    if (values.id && !current) return missing();
    if (current && current.status !== 'CONFIRMED') return conflict();
    return quote(data,data.now,current,values);
  }

  function closurePolicy(r, now) {
    const start = Date.parse(r.start_at);
    const deadline = Math.min(start + 60*60000, Date.parse(r.end_at));
    return {canNoShow: Date.parse(now) >= deadline, late: Date.parse(now) >= start,
      deadline: new Date(deadline + 7*3600000).toISOString().slice(0,19)+'+07:00'};
  }

  function editBooking(db, now, action, body, revision) {
    const creating = action === 'createBooking';
    const current = creating ? null : db.reservations.find(r=>r.id === body.id);
    if (!creating && !current) return missing();
    if (current && current.status !== 'CONFIRMED') return blocked('Chỉ được sửa hoặc hủy hồ sơ chờ nhận phòng.');
    const folio = current && db.folios.find(f=>f.reservation_id === current.id);
    if (current && (!folio || db.invoices.some(i=>i.folio_id === folio.id && i.status !== 'DRAFT')))
      return blocked('Hồ sơ thiếu folio hoặc đã xuất hóa đơn.');
    if (action === 'cancelBooking' || action === 'noShowBooking') {
      const noShow = action === 'noShowBooking';
      const policy = closurePolicy(current, now);
      if (noShow && !policy.canNoShow) return blocked('Chưa hết thời gian chờ nhận phòng.');
      if (Object.keys(body).some(k=>!['revision','id','reason'].includes(k))) return invalid();
      const reason = body.reason === undefined && !noShow ? 'Hủy đặt phòng' : body.reason;
      if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 300) return invalid();
      if (current.stay_id || current.checked_in_at || folio.items.length || folio.late_fee)
        return blocked('Hồ sơ đã có lưu trú hoặc phát sinh phí. Cần kiểm tra trước khi đóng.');
      const paid = statement(db,folio,current,folio.vat_percent).paid_amount;
      current.status = noShow ? 'NO_SHOW' : 'CANCELLED';
      current[noShow ? 'no_show_at' : 'cancelled_at'] = now;
      current.history.push({action,at:now,room_id:current.room_id,reason:reason.trim(),
        policy:noShow?'NO_SHOW':policy.late?'LATE_CANCEL':'FREE_CANCEL',fee:0,refund_due:paid});
      Object.assign(folio,{room_amount:0,reconciled:false});
      delete folio.reconciled_at;
      delete folio.reconciled_balance;
      for (const draft of db.invoices.filter(i=>i.folio_id===folio.id && i.status==='DRAFT'))
        draft.total = 0;
      return;
    }
    const allowed = ['revision','guest_id','guest_name','phone','room_id','start_at','end_at','guest_count','unit','note'];
    if (!creating) allowed.push('id');
    if (Object.keys(body).some(k=>!allowed.includes(k))) return invalid();
    const values = {unit:current?.booked_unit ?? 'NIGHT',guest_count:1,note:'',...current,...body};
    const result = quote(db,now,current,values);
    if (result.error) return result;
    const note = typeof values.note === 'string' ? values.note.trim() : null;
    if (note === null || note.length > 2000) return invalid();
    const suffix = String(revision+1).padStart(5,'0');
    let guest_id = values.guest_id, guest;
    if ('guest_name' in body) {
      const name = tidy(body.guest_name);
      const phone = tidy(body.phone ?? '');
      if ('guest_id' in body || !name || name.length > 100 || phone === null ||
          (phone && !/^\+?[0-9]{8,15}$/.test(phone))) return invalid();
      guest_id = 'G-'+suffix;
      guest = {id:guest_id,name,phone:phone || null};
    } else if ('phone' in body || !db.guests.some(g=>g.id === guest_id)) return invalid();
    if (current && guest_id !== current.guest_id &&
        db.payments.some(p=>p.folio_id === folio.id && p.status === 'SUCCEEDED'))
      return blocked('Đã nhận tiền cọc, không thể đổi chủ đặt phòng.');
    const {room_id,start_at,end_at,guest_count} = values;
    const {rate_id,booked_amount,booked_unit,room_amount} = result.data;
    const changes = {room_id,start_at,end_at,guest_count,guest_id,note,rate_id,booked_amount,booked_unit};
    const id = 'DP-'+suffix;
    if (creating && (db.reservations.some(r=>r.id === id) || db.folios.some(f=>f.id === 'F-'+suffix))) return conflict();
    if (guest) db.guests.push(guest);
    if (creating) {
      db.reservations.push({id,...changes,status:'CONFIRMED',channel:'DIRECT',
        history:[],stay_id:null,checked_in_at:null,checked_out_at:null});
      db.folios.push({id:'F-'+suffix,reservation_id:id,room_amount,items:[],late_fee:0,surcharge:0,currency:'VND',reconciled:false});
    } else {
      Object.assign(current,changes);
      Object.assign(folio,{room_amount,reconciled:false});
    }
  }

  function canAssign(db, r, room, now) {
    const type = room && db.room_types.find(t=>t.id===room.room_type_id);
    return !!type && room.housekeeping === 'CLEAN' && Number.isSafeInteger(r.guest_count)
      && r.guest_count > 0 && r.guest_count <= type.capacity && now < r.end_at
      && !db.reservations.some(x=>x.room_id===room.id && x.status==='CHECKED_IN')
      && !overlaps(db,r.id,room.id,now,r.end_at,now);
  }

  function transferRooms(data,id) {
    const r = data.reservations.find(x=>x.id===id);
    if (!data.permissions.includes('operate') || r?.status !== 'CHECKED_IN') return [];
    return data.rooms.filter(room=>canAssign(data,r,room,data.now));
  }

  // Cùng phép tính cho bản xem trước và giao dịch ghi.
  function stayQuote(db,action,body,now=db.now) {
    if (db.permissions && !db.permissions.includes('operate')) return forbidden();
    const r=db.reservations.find(x=>x.id===body.id);
    const f=db.folios.find(x=>x.reservation_id===body.id);
    if (!f || r?.status!=='CHECKED_IN' || db.invoices.some(i=>i.folio_id===f.id && i.status!=='DRAFT'))
      return blocked('Hồ sơ không còn cho phép thay đổi.');
    const before=statement(db,f,r,f.vat_percent);
    const next={...r};
    let fee=f.late_fee;
    const details={old_rate:r.booked_amount,old_end_at:r.end_at,old_fee:fee};
    if (action==='transfer') {
      const target=db.rooms.find(x=>x.id===body.room_id);
      if (!canAssign(db,r,target,now))
        return blocked('Phòng đích chưa sẵn sàng, không đủ chỗ, trùng lịch hoặc đã hết hạn lưu trú.');
      const rate=rateFor(db.rates,target.room_type_id,r.booked_unit,now.slice(0,10));
      if (body.apply_rate!==undefined && typeof body.apply_rate!=='boolean') return invalid();
      // Đêm tính từ ngày chuyển. Giờ/ngày đã bắt đầu giữ giá cũ.
      const elapsed=r.booked_unit==='NIGHT'
        ? (Date.parse(now.slice(0,10))-Date.parse(r.start_at.slice(0,10)))/86400000
        : Math.ceil((Date.parse(now)-Date.parse(r.start_at))/(r.booked_unit==='HOUR'?3600000:86400000));
      const prior=r.prior_rates || [];
      const locked=prior.reduce((sum,l)=>sum+l.quantity,0);
      const used=Math.min(before.quantity,Math.max(locked,elapsed));
      Object.assign(details,{target_rate:rate?.amount??null,remaining:before.quantity-used,
        rate_delta:rate ? rate.amount-r.booked_amount : null,apply_rate:body.apply_rate===true});
      if (body.apply_rate) {
        if (!rate) return blocked('Thiếu giá phòng đích cho đơn vị đã đặt.');
        next.prior_rates=prior.slice();
        if (used>locked) next.prior_rates.push({quantity:used-locked,unit_price:r.booked_amount});
        next.booked_amount=rate.amount;
        next.rate_id=rate.id;
      }
    } else if (action==='extend') {
      fee=body.fee ?? fee;
      if (![0,150000].includes(fee) || (now<r.end_at && fee!==f.late_fee)) return invalid();
      if (r.end_at.slice(0,10)!==now.slice(0,10)) return blocked('Chỉ gia hạn trong ngày trả phòng.');
      const hour=Number(r.end_at.slice(11,13))+2;
      next.end_at=r.end_at.slice(0,11)+String(hour).padStart(2,'0')+r.end_at.slice(13);
      if (next.end_at.slice(11,19)>'20:00:00' || next.end_at<=now)
        return fail(422,'INVALID_INPUT','Hạn mới phải sau giờ hiện tại và không quá 20:00.');
      if (overlaps(db,r.id,r.room_id,now<r.end_at ? now : r.end_at,next.end_at,now)) return blocked('Gia hạn trùng lịch phòng kế tiếp.');
    } else return invalid();
    let after;
    try { after=statement(db,{...f,late_fee:fee},next,f.vat_percent); }
    catch { return invalid(); }
    const result={...details,new_rate:next.booked_amount,end_at:next.end_at,fee,
      room_delta:after.room_amount-before.room_amount,delta:after.total-before.total,
      total:after.total,balance:after.balance,room_amount:after.room_amount};
    if (body.expected_delta!==undefined && body.expected_delta!==result.delta)
      return blocked('Chi phí đã thay đổi. Vui lòng kiểm tra lại.');
    return {status:200,data:result,error:null,changes:next};
  }

  // Giá niêm yết đã gồm VAT. Tách thuế một lần trên tổng, làm tròn đến đồng.
  function statement(db, f, r, vat_percent) {
    const quantity = ['CANCELLED','NO_SHOW'].includes(r.status) ? 0 : bookingQuantity(r.start_at,r.end_at,r.booked_unit);
    const room_lines = (r.prior_rates || []).map(line=>({...line}));
    let remaining = quantity;
    for (const line of room_lines) {
      if (!Number.isSafeInteger(line.quantity) || line.quantity<=0 || line.quantity>remaining ||
          !Number.isSafeInteger(line.unit_price) || line.unit_price<0) throw new RangeError('Sai giá chuyển phòng.');
      remaining -= line.quantity;
    }
    if (remaining) room_lines.push({quantity:remaining,unit_price:r.booked_amount});
    const room_amount = room_lines.reduce((sum,line)=>sum+line.quantity*line.unit_price,0);
    const service_amount = f.items.reduce((sum,item)=>sum+item.amount,0);
    const surcharge = f.late_fee+service_amount;
    const total = room_amount+surcharge;
    const paid_amount = db.payments.reduce((sum,p)=>
      p.folio_id===f.id && p.status==='SUCCEEDED' ? sum+netPayment(p) : sum,0);
    if (![total,paid_amount,vat_percent].every(n=>Number.isSafeInteger(n) && n>=0) || vat_percent>100)
      throw new RangeError('Dữ liệu thanh toán không hợp lệ.');
    const divisor = BigInt(100+vat_percent);
    const vat_amount = Number((BigInt(total)*BigInt(vat_percent)+divisor/2n)/divisor);
    return {...(r.prior_rates?.length ? {room_lines} : {}),quantity,unit:r.booked_unit,unit_price:r.booked_amount,room_amount,service_amount,
      surcharge,subtotal:total-vat_amount,vat_percent,vat_amount,total,paid_amount,balance:total-paid_amount};
  }

  // Một folio thuộc ngày nhận khách, một khoản thu thuộc ngày giao dịch.
  function report(data, {from, to} = {}) {
    if (!data.permissions.includes('reports') || !['Admin','Kế toán'].includes(data.role)) return forbidden();
    const today = data.now.slice(0,10);
    const shift = n => new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
    const history = data.occupancy30Days;
    const first = shift(1-history.length);
    from ??= shift(-Math.min(6,history.length-1));
    to ??= today;
    if (!validDate(from) || !validDate(to) || from>to || from<first || to>today)
      return fail(422,'INVALID_RANGE','Chọn khoảng ngày trong lịch sử công suất, từ ngày bắt đầu đến ngày kết thúc.');
    const days = new Map();
    history.forEach(({occupied,totalRooms},i)=>{
      const date = shift(i+1-history.length);
      if (date>=from && date<=to) days.set(date,{date,occupied,totalRooms,revenue:0,
        provisional:0,received:0,debt:0,folios:[],payments:[]});
    });
    const localDay = stamp => new Date(Date.parse(stamp)+7*3600000).toISOString().slice(0,10);
    const stays = new Map(data.reservations.map(r=>[r.id,r]));
    const folios = new Map(data.folios.map(f=>[f.id,f]));
    for (const f of folios.values()) {
      const r = stays.get(f.reservation_id);
      if (!r || !['CHECKED_IN','CHECKED_OUT'].includes(r.status)) continue;
      const day = days.get(localDay(r.checked_in_at));
      if (!day) continue;
      day.folios.push(f.id);
      day.revenue += f.total;
      if (r.status==='CHECKED_IN') day.provisional += f.total;
      day.debt += Math.max(0,f.balance);
    }
    for (const p of data.payments) {
      if (p.status!=='SUCCEEDED' || !folios.has(p.folio_id)) continue;
      const day = days.get(localDay(p.paid_at));
      if (!day) continue;
      day.received += netPayment(p);
      day.payments.push(p.id);
    }
    const totals = {occupied:0,totalRooms:0,revenue:0,provisional:0,received:0,debt:0};
    const pct = d => d.totalRooms ? Math.round(d.occupied*1000/d.totalRooms)/10 : 0;
    for (const day of days.values()) {
      for (const k of Object.keys(totals)) {
        totals[k] += day[k];
        if (!Number.isSafeInteger(totals[k])) return invalid();
      }
      day.pct = pct(day);
    }
    totals.pct = pct(totals);
    return {status:200,error:null,data:{from,to,first,today,totals,days:[...days.values()]}};
  }

  const backupKey = key + '_backup';
  const storageError = e => ['QuotaExceededError','NS_ERROR_DOM_QUOTA_REACHED'].includes(e?.name)
    ? fail(507,'STORAGE_FULL','Không đủ dung lượng lưu phiên. Hãy giải phóng dung lượng rồi thử lại.')
    : fail(503,'STORAGE_UNAVAILABLE','Không thể truy cập bộ nhớ phiên. Hãy kiểm tra quyền lưu dữ liệu của trình duyệt.');
  const serviceLabels = {PENDING:'Chờ tiếp nhận',ACCEPTED:'Đang thực hiện',COMPLETED:'Đã thực hiện',REJECTED:'Đã từ chối'};
  const serviceActions = {requestService:'portal',processService:'operate'};
  const openRequest = q => ['PENDING','ACCEPTED'].includes(q.status);
  const protectedWrites = new Set([...Object.keys(serviceActions),'extend','transfer','manageRoom','roomWork','openShift','closeShift','cancelBooking','noShowBooking','createBooking','reserveRoom','checkin','checkout','pay','refund']);
  const channels = ['CASH','TRANSFER','CARD'];
  const cashAmount = n => Number.isSafeInteger(n) && n>=0;
  const activeShift = db => db.shifts?.at(-1)?.status==='OPEN' ? db.shifts.at(-1) : null;
  function shiftTotals(db,shift) {
    const totals={CASH:shift.opening_cash,TRANSFER:0,CARD:0};
    for (const p of db.payments) {
      if (p.shift_id!==shift.id || p.status!=='SUCCEEDED') continue;
      if (!channels.includes(p.method)) return null;
      totals[p.method]+=netPayment(p);
      if (!Number.isSafeInteger(totals[p.method])) return null;
    }
    return totals;
  }
  function discrepancy(actual,expected) {
    if (!actual || !expected || !cashAmount(actual.CASH) || Object.keys(actual).length!==3) return null;
    const diff={};
    for (const k of channels) {
      if (!Number.isSafeInteger(actual[k]) || !Number.isSafeInteger(actual[k]-expected[k])) return null;
      diff[k]=actual[k]-expected[k];
    }
    return diff;
  }
  function validShifts(db) {
    const shifts=db.shifts===undefined ? [] : db.shifts;
    if (!Array.isArray(shifts)) return false;
    const ids=new Map();
    let previousEnd;
    for (const s of shifts) {
      if (!validRequestId(s.id) || ids.has(s.id) || !cashAmount(s.opening_cash) ||
          !validStamp(s.opened_at) || s.opened_at<previousEnd || !tidy(s.opened_by)) return false;
      previousEnd=s.closed_at;
      ids.set(s.id,{shift:s,payments:[]});
    }
    for (const p of db.payments) {
      if (p.shift_id===undefined) continue;
      const entry=ids.get(p.shift_id);
      if (!entry || !validStamp(p.paid_at) || p.paid_at<entry.shift.opened_at ||
          p.paid_at>entry.shift.closed_at) return false;
      entry.payments.push(p);
    }
    for (const entry of ids.values()) {
      const s=entry.shift, expected=shiftTotals(entry,s);
      if (!expected) return false;
      if (s.status==='OPEN' && s===shifts.at(-1) &&
          !['closed_at','closed_by','actual','difference','handover_to','note','expected'].some(k=>Object.hasOwn(s,k))) continue;
      const diff=discrepancy(s.actual,expected);
      if (s.status!=='CLOSED' || !validStamp(s.closed_at) || s.closed_at<s.opened_at ||
          !tidy(s.closed_by) || !tidy(s.handover_to) || !tidy(s.note) || !diff ||
          channels.some(k=>diff[k]!==s.difference?.[k] || expected[k]!==s.expected?.[k])) return false;
    }
    return true;
  }
  const validRequestId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
  const pending = () => fail(409,'IN_PROGRESS','Đang xử lý yêu cầu trước. Vui lòng chờ.');
  function decodeSession(raw, seed) {
    try {
      const saved = JSON.parse(raw);
      const {db,role,revision} = saved;
      if (typeof role !== 'string' || !Object.hasOwn(permissions,role) ||
          !Number.isSafeInteger(revision) || revision < 0) return null;
      if (db.requestIds !== undefined && (!Array.isArray(db.requestIds) ||
          !db.requestIds.every(validRequestId))) return null;
      const ids = {};
      for (const name of Object.keys(seed.db)) {
        const rows = db[name];
        if (!Array.isArray(rows) || rows.some(r=>typeof r?.id !== 'string' || !r.id)) return null;
        ids[name] = new Set(rows.map(r=>r.id));
        if (ids[name].size !== rows.length) return null;
      }
      const money = n => Number.isSafeInteger(n) && n >= 0;
      const orders = new Set();
      if (db.rooms.some(r=>!Object.hasOwn(housekeepingLabels,r.housekeeping) ||
          (r.assignee!==undefined && (!tidy(r.assignee) || !['DIRTY','CLEANING','INSPECTION'].includes(r.housekeeping))) ||
          (['CLEANING','INSPECTION'].includes(r.housekeeping) && !r.assignee) ||
          !ids.room_types.has(r.room_type_id) || !tidy(r.number) || !Number.isInteger(r.floor)) ||
          db.room_types.some(t=>!tidy(t.name)) || db.guests.some(g=>!tidy(g.name)) ||
          db.rates.some(r=>!ids.room_types.has(r.room_type_id) || !money(r.amount) || !['NIGHT','DAY','HOUR'].includes(r.unit)) ||
          db.services.some(s=>!money(s.unit_price)) ||
          db.reservations.some(r=>!ids.rooms.has(r.room_id) || !ids.guests.has(r.guest_id) ||
            !ids.rates.has(r.rate_id) || !['CONFIRMED','CHECKED_IN','CHECKED_OUT','CANCELLED','NO_SHOW'].includes(r.status) ||
            typeof r.start_at !== 'string' || typeof r.end_at !== 'string' || !(Date.parse(r.start_at)<Date.parse(r.end_at)) ||
            (r.booked_amount !== undefined && !money(r.booked_amount)) ||
            (r.booked_unit !== undefined && !['NIGHT','DAY','HOUR'].includes(r.booked_unit)) ||
            (r.history !== undefined && (!Array.isArray(r.history) || r.history.some(e=>!e?.action))) ||
            db.folios.filter(f=>f.reservation_id===r.id).length !== 1) ||
          db.folios.some(f=>{
            const items = f.items === undefined ? [] : f.items;
            if (!ids.reservations.has(f.reservation_id) || !money(f.room_amount) || !money(f.surcharge) ||
                !Array.isArray(items) || items.some(i=>!money(i?.amount))) return true;
            const fee = f.surcharge-items.reduce((sum,i)=>sum+i.amount,0);
            if (!money(fee) || (f.late_fee !== undefined && fee!==f.late_fee)) return true;
            const r = db.reservations.find(row=>row.id===f.reservation_id);
            const requests = f.service_requests === undefined ? [] : f.service_requests;
            if (!Array.isArray(requests)) return true;
            for (const q of requests) {
              if (!/^SR-[0-9]+$/.test(q.id) || orders.has(q.id) || !ids.services.has(q.service_id) ||
                  q.service_id==='S2' || !tidy(q.name) || !money(q.unit_price) || !q.unit_price ||
                  !Number.isSafeInteger(q.quantity) || q.quantity<1 || q.quantity>99 ||
                  !money(q.amount) || q.amount!==q.unit_price*q.quantity ||
                  !Object.hasOwn(serviceLabels,q.status) || (openRequest(q) && r.status!=='CHECKED_IN') ||
                  !Number.isFinite(Date.parse(q.created_at)) || (q.status==='REJECTED' && !tidy(q.reason))) return true;
              orders.add(q.id);
              const lines=items.filter(i=>i.service_request_id===q.id);
              if (lines.length!==(q.status==='COMPLETED'?1:0) ||
                  lines.some(i=>['name','service_id','quantity','unit_price','amount'].some(k=>i[k]!==q[k]))) return true;
            }
            if (items.some(i=>i.service_request_id!==undefined && !requests.some(q=>q.id===i.service_request_id))) return true;
            const rate = db.rates.find(row=>row.id===r.rate_id);
            const vat = f.vat_percent ?? db.invoices.find(i=>i.folio_id===f.id && i.status==='ISSUED')?.vat_percent
              ?? seed.meta.hotel.vat_percent;
            statement(db,{...f,items,late_fee:fee},{booked_amount:rate.amount,booked_unit:rate.unit,...r},vat);
            return false;
          }) ||
          db.payments.some(p=>!ids.folios.has(p.folio_id) || !money(p.amount)) ||
          db.invoices.some(i=>!ids.folios.has(i.folio_id) || !money(i.total))) return null;
      for (const p of db.payments.filter(p=>p.kind==='REFUND')) {
        const source=db.payments.find(x=>x.id===p.original_payment_id);
        if (!source || source.folio_id!==p.folio_id || source.kind==='REFUND' ||
            source.status!=='SUCCEEDED' || p.status!=='SUCCEEDED' || !p.amount ||
            !tidy(p.reason) || !validRequestId(p.request_id) || !permissions[p.role]?.includes('refund') ||
            refundable(db.payments,source)<0) return null;
      }
      return validShifts(db) ? saved : null;
    } catch { return null; }
  }

  const serverRights = {
    openShift:'billing',closeShift:'billing',
    create:'rooms',update:'rooms',delete:'rooms',
    createBooking:'booking',updateBooking:'booking',cancelBooking:'booking',noShowBooking:'booking',
    pay:'billing',refund:'refund',issueInvoice:'reconcile',reconcile:'reconcile',
    manageRoom:'manageHousekeeping',roomWork:'housekeeping',clean:'operate',checkin:'operate',transfer:'operate',addService:'operate',
    checkout:'operate',extend:'operate',time:'operate',
    ...serviceActions,guestAvailability:'availability',reserveRoom:'availability'
  };
  // Historical occupancy at the close of each Vietnam business day.
  function liveHistory(db,now) {
    const today = Date.parse(now.slice(0,10));
    const totalRooms = db.rooms.length;
    const stays = db.reservations.filter(r=>r.checked_in_at);
    return Array.from({length:30},(_,i)=>{
      const date = new Date(today+(i-29)*86400000);
      const iso = date.toISOString().slice(0,10);
      const next = new Date(+date+86400000).toISOString().slice(0,10);
      const occupied = stays.filter(r=>r.checked_in_at < next && (!r.checked_out_at || r.checked_out_at >= next)).length;
      const arrivals = stays.filter(r=>r.checked_in_at.startsWith(iso)).length;
      const departures = stays.filter(r=>r.checked_out_at?.startsWith(iso)).length;
      const late = stays.filter(r=>r.checked_in_at < next && r.end_at < next && (!r.checked_out_at || r.checked_out_at >= next)).length;
      return {date:iso.slice(5).split('-').reverse().join('/'),isToday:i===29,
        weekday:['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'][date.getUTCDay()],
        occupied,totalRooms,pct:totalRooms?Math.round(occupied*1000/totalRooms)/10:0,
        diffText:'Công suất cuối ngày',arrivals:arrivals+' lượt nhận',departures:departures+' lượt trả',
        issue:late+' phòng quá giờ cuối ngày'};
    });
  }
  function mock(seed, storage, session) {
    const meta = session ? {...seed.meta,guestId:session.guestId,now:session.now ?? seed.meta.now} : seed.meta;
    let db = clone(session?.db ?? seed.db), role = session ? session.role : 'Admin', revision = session?.revision ?? 0;
    let raw, locked;
    if (storage != null) {
      try {
        raw = storage.getItem(key);
        const saved = decodeSession(raw,seed);
        if (saved) ({db,role,revision} = saved);
        else {
          const backup = storage.getItem(backupKey);
          if (raw != null || backup != null) {
            const copy = decodeSession(backup,seed);
            const problem = fail(503,'STORAGE_CORRUPT','Dữ liệu phiên bị hỏng hoặc thiếu. Đã dừng thao tác để tránh ghi đè.');
            problem.error.backupRevision = copy?.revision ?? null;
            return async action => {
              if (action !== 'recoverSession') return problem;
              try {
                if (storage.getItem(key)!==raw || storage.getItem(backupKey)!==backup) return conflict();
                const next = copy ? backup : JSON.stringify({db,role,revision});
                storage.setItem(key,next);
                if (storage.getItem(key)!==next) return storageError();
                return {status:200,data:{reload:true},error:null};
              } catch (e) { return storageError(e); }
            };
          }
        }
      } catch (e) { return async () => storageError(e); }
    }
    // Nâng cấp phiên GĐ1 một lần, giữ giao dịch và trạng thái lưu trú.
    if (db.room_types.some(t => t.capacity === undefined)) {
      for (const t of db.room_types) t.capacity ??= seed.db.room_types.find(x => x.id === t.id)?.capacity ?? 2;
      for (const rate of db.rates) rate.season ??= '';
      db.rates.push(...clone(seed.db.rates.filter(r => !db.rates.some(x => x.id === r.id))));
    }
    // Bổ sung danh mục mới cho phiên cũ, giữ đơn giá đã lưu.
    db.services.push(...clone(seed.db.services.filter(s=>!db.services.some(x=>x.id===s.id))));
    function captureBookedRates() {
      for (const r of db.reservations) {
        const rate = db.rates.find(x => x.id === r.rate_id);
        r.booked_amount ??= rate?.amount;
        r.booked_unit ??= rate?.unit;
        r.history ??= [];
        if (!r.history.length && r.checked_in_at) {
          r.history.push({action:'checkin',at:r.checked_in_at,room_id:r.room_id});
          if (r.checked_out_at) r.history.push({action:'checkout',at:r.checked_out_at,room_id:r.room_id});
        }
      }
      for (const f of db.folios) {
        f.items ??= [];
        f.late_fee ??= f.surcharge-f.items.reduce((sum,i)=>sum+i.amount,0);
        f.vat_percent ??= db.invoices.find(i=>i.folio_id===f.id && i.status==='ISSUED')?.vat_percent
          ?? meta.hotel.vat_percent;
      }
    }
    captureBookedRates();

    function guestBooking(action, body) {
      if (role !== 'Khách' || !db.guests.some(g=>g.id===meta.guestId)) return forbidden();
      const reserve = action === 'reserveRoom';
      const allowed = ['revision','arrival','departure','guest_count'];
      if (reserve) allowed.push('room_id');
      const {arrival,departure,guest_count,room_id} = body;
      if (Object.keys(body).some(k=>!allowed.includes(k)) ||
          !validDate(arrival) || !validDate(departure) || departure <= arrival ||
          !Number.isSafeInteger(guest_count) || guest_count < 1) return invalid();
      const values = {start_at:arrival+'T14:00:00+07:00',end_at:departure+'T12:00:00+07:00',
        guest_count,unit:'NIGHT'};
      if (values.start_at < meta.now) return blocked('Vui lòng chọn ngày nhận phòng khác.');
      const available = [];
      for (const room of db.rooms) {
        if (reserve && room.id !== room_id) continue;
        if (arrival === meta.now.slice(0,10) && (room.housekeeping !== 'CLEAN' ||
            db.reservations.some(r=>r.room_id===room.id && r.status==='CHECKED_IN'))) continue;
        const result = quote(db,meta.now,null,{...values,room_id:room.id});
        if (result.error) continue;
        const type = db.room_types.find(t=>t.id===room.room_type_id);
        const rate = db.rates.find(r => r.id === result.data.rate_id);
        available.push({id:room.id,number:room.number,type:type.name,total:result.data.room_amount,
          season:rate.season || ''});
      }
      if (!reserve) return {status:200,error:null,data:available};
      if (!available.length) return blocked('Phòng không còn phù hợp. Vui lòng tìm lại.');
      const error = editBooking(db,meta.now,'createBooking',{...values,room_id,guest_id:meta.guestId},revision);
      if (!error) db.folios.at(-1).vat_percent = meta.hotel.vat_percent;
      return error;
    }

    const workers = session ? (session.workers || []) : ['buong01'];
    const actorName = () => session?.username ?? (role==='Buồng phòng' ? 'buong01' : role);
    function snapshot() {
      if (role==='Buồng phòng') {
        const rooms = db.rooms.filter(r=>r.assignee===actorName())
          .map(({id,number,floor,housekeeping,updated_at})=>({id,number,floor,housekeeping,updated_at}));
        return {status:200,error:null,data:{role,revision,now:meta.now,permissions:[...permissions[role]],rooms}};
      }
      const view = clone(db);
      delete view.requestIds;
      if (permissions[role].includes('manageHousekeeping')) view.workers=[...workers];
      else for (const room of view.rooms) {
        delete room.assignee;
        delete room.updated_at;
      }
      if (activeShift(view)) activeShift(view).expected=shiftTotals(view,activeShift(view));
      if (role === 'Khách') {
        delete view.shifts;
        const mine = view.reservations.filter(r => r.guest_id === meta.guestId);
        view.reservations = mine;
        mine.forEach(r => { delete r.note; delete r.history; });
        view.guests = view.guests.filter(g => g.id === meta.guestId);
        const arrival = meta.now.slice(0,10);
        const departure = new Date(Date.parse(arrival)+86400000).toISOString().slice(0,10);
        const today = guestBooking('guestAvailability',{arrival,departure,guest_count:1}).data || [];
        for (const room of view.rooms) room.available_today = today.some(x=>x.id===room.id);
        view.rooms = view.rooms.filter(room => room.available_today || mine.some(r=>r.room_id===room.id));
        view.folios = view.folios.filter(f => mine.some(r => r.id === f.reservation_id));
        for (const f of view.folios) for (const q of f.service_requests || []) {
          delete q.accepted_by;
          delete q.closed_by;
        }
        for (const k of ['payments','invoices']) {
          view[k] = view[k].filter(row => view.folios.some(f => f.id === row.folio_id));
        }
        for (const payment of view.payments) {
          delete payment.request_id;
          delete payment.reason;
          delete payment.approved_by;
          delete payment.shift_id;
        }
      }
      for (const f of view.folios) {
        const r = view.reservations.find(x=>x.id===f.reservation_id);
        Object.assign(f,statement(view,f,r,f.vat_percent));
        for (const i of view.invoices.filter(i=>i.folio_id===f.id && i.status==='DRAFT'))
          i.total = f.total;
      }
      const history = session?.now ? liveHistory(db,meta.now) : clone(meta.occupancy30Days);
      const hotel = {...meta.hotel,totalRooms:db.rooms.length};
      if (session?.now) {
        hotel.snapshotDate = meta.now.slice(0,10).split('-').reverse().join('/');
        hotel.snapshotTime = meta.now.slice(11,16);
        hotel.snapshotLabel = hotel.snapshotTime+' ngày '+hotel.snapshotDate;
        hotel.snapshotWeekday = history.at(-1).weekday;
        delete hotel.simulationNote;
        delete hotel.previousWaiting;
      }
      const occupied = db.reservations.filter(r => r.status === 'CHECKED_IN').length;
      for (const day of history) day.totalRooms ??= meta.hotel.totalRooms;
      Object.assign(history.at(-1), {occupied,totalRooms:db.rooms.length,
        pct:db.rooms.length ? Math.round(occupied*1000/db.rooms.length)/10 : 0});
      return {status:200,error:null,data:{...view,role,revision,permissions:permissions[role].filter(p=>!session || p!=='reset'),
        hotel,roles:clone(meta.roles),now:meta.now,
        occupancy30Days:role === 'Khách' ? [] : history}};
    }

    function bill(action, body) {
      const f = db.folios.find(x=>x.id===body.folio_id);
      const r = f && db.reservations.find(x=>x.id===f.reservation_id);
      if (!r) return missing();
      const totals = statement(db,f,r,f.vat_percent);
      const suffix = String(revision+1).padStart(6,'0');
      if (action==='refund') {
        const {amount,request_id,payment_id}=body;
        const reason=tidy(body.reason);
        if (Object.keys(body).some(k=>!['revision','folio_id','payment_id','amount','reason','request_id','refund_method'].includes(k)) ||
            !validRequestId(request_id) || !Number.isSafeInteger(amount) || amount<=0 ||
            !reason || reason.length>300) return invalid();
        const source=db.payments.find(p=>p.id===payment_id && p.folio_id===f.id);
        if (!source) return missing();
        const known=channels.includes(source.method);
        if (Object.hasOwn(body,'refund_method') && (known || !channels.includes(body.refund_method))) return invalid();
        if (!known && activeShift(db) && !body.refund_method)
          return fail(422,'INVALID_INPUT','Chọn phương thức đã hoàn để đối soát ca.');
        if (source.status!=='SUCCEEDED' || source.kind==='REFUND' ||
            amount>refundable(db.payments,source) || amount>totals.paid_amount)
          return blocked('Khoản thu không hợp lệ hoặc số tiền vượt mức còn được hoàn.');
        const id='RF-'+suffix;
        if (db.payments.some(p=>p.request_id===request_id || p.id===id))
          return blocked('Giao dịch đã được ghi nhận.');
        db.payments.push({id,folio_id:f.id,original_payment_id:source.id,request_id,amount,
          method:known ? source.method : body.refund_method ?? 'UNKNOWN',status:'SUCCEEDED',kind:'REFUND',currency:'VND',
          paid_at:meta.now,reason,role,approved_by:session?.username ?? role});
        f.reconciled=false;
        return;
      }
      if (action==='pay') {
        const {amount,method,request_id} = body;
        if (Object.keys(body).some(k=>!['revision','folio_id','amount','method','request_id'].includes(k)) ||
            !Number.isSafeInteger(amount) || amount<=0 || !['CASH','CARD','TRANSFER'].includes(method) ||
            !validRequestId(request_id)) return invalid();
        const id = 'P-'+suffix;
        if (db.payments.some(p=>p.request_id===request_id || p.id===id))
          return blocked('Giao dịch đã được ghi nhận.');
        if (['CANCELLED','NO_SHOW'].includes(r.status) || amount>totals.balance)
          return blocked('Không thể thu trên hồ sơ đã hủy hoặc vượt số dư.');
        db.payments.push({id,folio_id:f.id,request_id,amount,method,status:'SUCCEEDED',
          kind:r.status==='CONFIRMED'?'DEPOSIT':'ROOM',paid_at:meta.now,role,currency:'VND'});
        f.reconciled = false;
        return;
      }
      if (Object.keys(body).some(k=>!['revision','folio_id'].includes(k))) return invalid();
      if (r.status!=='CHECKED_OUT') return blocked('Cần trả phòng trước khi lập hóa đơn.');
      const existing = db.invoices.filter(i=>i.folio_id===f.id);
      if (existing.length>1 || existing.some(i=>i.status!=='DRAFT')) return blocked('Đã lập hóa đơn.');
      const id = existing[0]?.id ?? 'I-'+suffix;
      if (!existing.length && db.invoices.some(i=>i.id===id)) return conflict();
      const invoice = {id,folio_id:f.id,reservation_id:r.id,status:'ISSUED',currency:'VND',
        issued_at:meta.now,issued_by:role,hotel_name:meta.hotel.name,
        guest_name:db.guests.find(g=>g.id===r.guest_id).name,
        room_number:db.rooms.find(room=>room.id===r.room_id).number,
        start_at:r.start_at,end_at:r.end_at,checked_out_at:r.checked_out_at,
        items:clone(f.items),late_fee:f.late_fee,...totals};
      if (existing.length) Object.assign(existing[0],invoice);
      else db.invoices.push(invoice);
    }

    function manageShift(action,body) {
      if (!permissions[role].includes('billing')) return forbidden();
      const actor=session?.username ?? role;
      const current=activeShift(db);
      if (action==='openShift') {
        if (Object.keys(body).some(k=>!['revision','opening_cash'].includes(k)) || !cashAmount(body.opening_cash)) return invalid();
        if (current) return blocked('Quầy đang có ca mở.');
        if (meta.now<db.shifts?.at(-1)?.closed_at) return blocked('Giờ hệ thống đang trước thời điểm kết ca gần nhất.');
        (db.shifts ??= []).push({id:'CA-'+(revision+1),status:'OPEN',opened_at:meta.now,opened_by:actor,opening_cash:body.opening_cash});
        return;
      }
      if (!current || current.id!==body.shift_id) return blocked('Ca không còn mở.');
      const handover_to=tidy(body.handover_to), note=tidy(body.note);
      const expected=shiftTotals(db,current), difference=discrepancy(body.actual,expected);
      if (Object.keys(body).some(k=>!['revision','shift_id','actual','handover_to','note'].includes(k)) ||
          !difference || !handover_to || handover_to.length>100 || !note || note.length>500 ||
          meta.now<current.opened_at || db.payments.some(p=>p.shift_id===current.id && p.paid_at>meta.now)) return invalid();
      Object.assign(current,{status:'CLOSED',closed_at:meta.now,closed_by:actor,expected,
        actual:clone(body.actual),difference,handover_to,note});
    }

    function mutate(action, body) {
      if (action==='openShift' || action==='closeShift') return manageShift(action,body);
      if (action === 'role') {
        if (typeof body.role !== 'string' || !Object.hasOwn(permissions,body.role)) return invalid();
        role = body.role;
        return;
      }
      if (['create','update','delete'].includes(action)) {
        if (!permissions[role].includes('rooms')) return forbidden();
        return editCatalog(db,action,body,revision);
      }
      if (['createBooking','updateBooking','cancelBooking','noShowBooking'].includes(action)) {
        if (!permissions[role].includes('booking')) return forbidden();
        const error = editBooking(db,meta.now,action,body,revision);
        if (!error && action==='createBooking') db.folios.at(-1).vat_percent = meta.hotel.vat_percent;
        return error;
      }
      const need = {...serviceActions,pay:'billing',refund:'refund',issueInvoice:'reconcile',reset:'reset',reconcile:'reconcile',manageRoom:'manageHousekeeping',roomWork:'housekeeping',clean:'operate',checkin:'operate',
        transfer:'operate',addService:'operate',checkout:'operate',extend:'operate',time:'operate'};
      if (!Object.hasOwn(need,action)) return missing();
      if (!permissions[role].includes(need[action])) return forbidden();
      if (action==='issueInvoice') return bill(action,body);
      if (action==='pay' || action==='refund') {
        const shift=activeShift(db);
        if (db.shifts?.length && !shift) return blocked('Vui lòng mở ca trước khi thu hoặc hoàn tiền.');
        if (shift && meta.now<shift.opened_at) return blocked('Giờ hệ thống đang trước thời điểm mở ca.');
        const error=bill(action,body);
        if (error || !shift) return error;
        db.payments.at(-1).shift_id=shift.id;
        if (!shiftTotals(db,shift)) return invalid();
        return;
      }
      if (action === 'reset') {
        db = clone(seed.db);
        captureBookedRates();
        return;
      }
      if (action==='manageRoom' || action==='roomWork') {
        const room=db.rooms.find(x=>x.id===body.id);
        if (!room) return missing();
        if (db.reservations.some(r=>r.room_id===room.id && r.status==='CHECKED_IN')) return conflict();
        const state=room.housekeeping;
        if (action==='roomWork') {
          if (room.assignee!==actorName()) return forbidden();
          if (body.op==='start' && state==='DIRTY') room.housekeeping='CLEANING';
          else if (body.op==='finish' && state==='CLEANING') room.housekeeping='INSPECTION';
          else if (body.op==='maintenance' && ['DIRTY','CLEANING'].includes(state)) {
            room.housekeeping='MAINTENANCE';
            delete room.assignee;
          } else return conflict();
        } else if (body.op==='assign') {
          if (!workers.includes(body.assignee)) return invalid();
          if (!['CLEAN','DIRTY','CLEANING'].includes(state) || room.assignee===body.assignee) return conflict();
          room.assignee=body.assignee;
          room.housekeeping='DIRTY';
        } else if (body.op==='maintenance' && state!=='MAINTENANCE') {
          room.housekeeping='MAINTENANCE';
          delete room.assignee;
        } else if (body.op==='repairDone' && state==='MAINTENANCE') room.housekeeping='DIRTY';
        else if (body.op==='approve' && state==='INSPECTION') {
          room.housekeeping='CLEAN';
          delete room.assignee;
        } else if (body.op==='redo' && state==='INSPECTION') room.housekeeping='DIRTY';
        else return conflict();
        room.updated_at=meta.now;
        return;
      }
      if (action === 'clean') {
        const room = db.rooms.find(x => x.id === body.id);
        if (!room) return missing();
        if (!quickClean(room) || db.reservations.some(r =>
          r.room_id === room.id && r.status === 'CHECKED_IN')) return conflict();
        room.housekeeping = 'CLEAN';
        room.updated_at=meta.now;
        return;
      }
      const r = db.reservations.find(x => x.id === body.id);
      if (action==='requestService' && (!r || r.guest_id!==meta.guestId)) return forbidden();
      if (!r) return missing();
      const room = db.rooms.find(x => x.id === r.room_id);
      const f = db.folios.find(x => x.reservation_id === r.id);
      if (!f) return missing();
      if (action === 'reconcile') {
        f.reconciled = true;
        f.reconciled_balance = statement(db,f,r,f.vat_percent).balance;
        f.reconciled_at = meta.now;
        return;
      }
      if (!room || !f || db.invoices.some(i=>i.folio_id===f.id && i.status!=='DRAFT'))
        return blocked('Thiếu phòng, folio hoặc hồ sơ đã xuất hóa đơn.');
      const record = details => r.history.push({action,at:meta.now,room_id:r.room_id,role,...details});
      function updateTotal() {
        f.surcharge = f.late_fee + f.items.reduce((sum,item)=>sum+item.amount,0);
        f.reconciled = false;
        for (const draft of db.invoices.filter(i=>i.folio_id===f.id && i.status==='DRAFT'))
          draft.total = f.room_amount + f.surcharge;
      }
      if (action === 'time' || action === 'checkin') {
        if (r.status !== 'CONFIRMED') return conflict();
        if (action === 'time') {
          if (typeof body.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)) return invalid();
          const start = r.start_at.slice(0,11)+body.time+r.start_at.slice(16);
          if (start >= r.end_at) return invalid();
          return editBooking(db,meta.now,'updateBooking',{id:r.id,start_at:start},revision);
        } else {
          if (meta.now.slice(0,10) < r.start_at.slice(0,10) || meta.now >= r.end_at ||
              !canAssign(db,r,room,meta.now) || (body.room_id !== undefined && body.room_id !== room.id)) return conflict();
          r.status = 'CHECKED_IN';
          r.checked_in_at = meta.now;
          r.stay_id = 'LT-'+r.id;
          record();
        }
        return;
      }
      if (r.status !== 'CHECKED_IN') return conflict();
      if (action === 'transfer' || action === 'extend') {
        if (action==='extend' && (typeof body.note!=='string' || body.note.length>2000)) return invalid();
        const quote=stayQuote(db,action,body,meta.now);
        if (quote.error) return quote;
        const q=quote.data;
        Object.assign(r,quote.changes);
        f.room_amount=q.room_amount;
        f.late_fee=q.fee;
        if (q.delta || action==='extend') updateTotal();
        if (action==='extend') {
          r.note=body.note;
          record(q);
          return;
        }
        const target=db.rooms.find(x=>x.id===body.room_id);
        room.housekeeping = 'DIRTY';
        room.updated_at=meta.now;
        r.room_id = target.id;
        record({...q,from_room_id:room.id,from_number:room.number,to_number:target.number});
        return;
      }
      if (action==='requestService') {
        const {service_id,quantity}=body;
        const svc=db.services.find(s=>s.id===service_id);
        if (Object.keys(body).some(k=>!['revision','id','service_id','quantity'].includes(k)) ||
            !svc || service_id==='S2' || !Number.isSafeInteger(quantity) || quantity<1 || quantity>99 ||
            !Number.isSafeInteger(svc.unit_price) || svc.unit_price<=0 ||
            !Number.isSafeInteger(quantity*svc.unit_price)) return invalid();
        const order={id:'SR-'+(revision+1),service_id,quantity,name:svc.name,unit_price:svc.unit_price,
          amount:quantity*svc.unit_price,status:'PENDING',created_at:meta.now};
        (f.service_requests ??= []).push(order);
        record({service_request_id:order.id,status:order.status});
        return;
      }
      if (action==='processService') {
        const {op,service_request_id}=body;
        if (!['accept','complete','reject'].includes(op) ||
            Object.keys(body).some(k=>!['revision','id','op','service_request_id'].includes(k) &&
              !(op==='reject' && k==='reason'))) return invalid();
        const q=f.service_requests?.find(x=>x.id===service_request_id);
        if (!q) return missing();
        if (!openRequest(q) || (op==='accept' && q.status!=='PENDING') ||
            (op==='complete' && q.status!=='ACCEPTED')) return blocked('Trạng thái yêu cầu đã thay đổi.');
        const actor=session?.username ?? role;
        if (op==='accept') Object.assign(q,{status:'ACCEPTED',accepted_at:meta.now,accepted_by:actor});
        else {
          if (op==='reject') {
            const reason=tidy(body.reason);
            if (!reason || reason.length>300) return invalid();
            Object.assign(q,{status:'REJECTED',reason});
          } else {
            const {service_id,name,quantity,unit_price,amount}=q;
            if (!Number.isSafeInteger(f.room_amount+f.surcharge+amount)) return invalid();
            if (f.items.some(i=>i.service_request_id===q.id)) return blocked('Đã ghi phí dịch vụ.');
            f.items.push({service_request_id,service_id,name,quantity,unit_price,amount,at:meta.now,room_id:r.room_id});
            q.status='COMPLETED';
            updateTotal();
          }
          Object.assign(q,{closed_at:meta.now,closed_by:actor});
        }
        record({service_request_id,status:q.status});
        return;
      }
      if (action === 'addService') {
        const {request_id,service_id,quantity} = body;
        const service = db.services.find(x=>x.id===service_id);
        if (!service || service.id==='S2' || !Number.isSafeInteger(quantity) || quantity<1 ||
            typeof request_id!=='string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(request_id)) return invalid();
        if (db.folios.some(x=>x.items.some(i=>i.request_id===request_id)))
          return blocked('Dịch vụ đã được ghi nhận.');
        const {name,unit_price} = service;
        const amount = quantity*unit_price;
        if (!Number.isSafeInteger(unit_price) || unit_price<=0 ||
            !Number.isSafeInteger(f.room_amount+f.surcharge+amount)) return invalid();
        f.items.push({request_id,service_id,name,quantity,unit_price,amount,at:meta.now,room_id:r.room_id});
        updateTotal();
        record({request_id});
        return;
      }
      if (f.service_requests?.some(openRequest)) return blocked('Hãy hoàn tất hoặc từ chối yêu cầu dịch vụ trước khi trả phòng.');
      const fee = body.fee ?? f.late_fee;
      if (!Number.isSafeInteger(f.room_amount+f.surcharge-f.late_fee+fee) ||
          ![0,150000].includes(fee) || (r.end_at > meta.now && fee !== f.late_fee)
          || typeof body.note !== 'string' || body.note.length > 2000) return invalid();
      r.status = 'CHECKED_OUT';
      r.checked_out_at = meta.now;
      room.housekeeping = 'DIRTY';
      room.updated_at=meta.now;
      r.note = body.note;
      if (fee !== f.late_fee) {
        f.late_fee = fee;
        updateTotal();
      }
      record({end_at:r.end_at,fee});
    }

    function dispatch(action, body) {
      if (session) {
        if (!Object.hasOwn(permissions,role) ||
            (role==='Khách' && !db.guests.some(g=>g.id===meta.guestId))) return forbidden();
        if (action!=='snapshot' && (!Object.hasOwn(serverRights,action) ||
            !permissions[role].includes(serverRights[action]))) return forbidden();
      }
      if (locked) return locked;
      if (action === 'snapshot') return snapshot();
      if (!body || typeof body !== 'object') return invalid();
      if (body.revision !== revision) return session
        ? fail(409,'STALE_REVISION','Dữ liệu đã thay đổi trên thiết bị khác. Hãy tải lại và kiểm tra trước khi gửi lại.')
        : conflict();
      if (action === 'guestAvailability') return guestBooking(action,body);
      // Payments already store their key on the receipt.
      const track = protectedWrites.has(action) && !['pay','refund'].includes(action) && Object.hasOwn(body,'request_id');
      const requestId = body.request_id;
      if ((Object.hasOwn(serviceActions,action) || ['openShift','closeShift'].includes(action)) && !track) return invalid();
      if (track) {
        if (!validRequestId(requestId)) return invalid();
        if (db.requestIds?.includes(requestId)) return blocked('Yêu cầu đã được ghi nhận. Vui lòng kiểm tra hồ sơ.');
        body = {...body};
        delete body.request_id;
      }
      const previous = {db,role,revision};
      let committed = false;
      try {
        db = clone(db);
        const error = action === 'reserveRoom' ? guestBooking(action,body) : mutate(action,body);
        if (error) return error;
        if (track) (db.requestIds ??= []).push(requestId);
        revision++;
        const result = snapshot();
        if (storage != null) {
          const next = JSON.stringify({db,role,revision});
          try {
            if (storage.getItem(key)!==raw) return conflict();
            storage.setItem(key,next);
          } catch (e) { return storageError(e); }
          try {
            if (storage.getItem(key)!==next) throw new Error();
          } catch {
            locked = fail(503,'STORAGE_UNVERIFIED','Chưa xác minh được lần lưu. Tải lại và đối chiếu dữ liệu trước khi thử lại.');
            return locked;
          }
          raw = next;
          try {
            storage.setItem(backupKey,next);
            if (storage.getItem(backupKey)!==next) throw new Error();
          } catch {
            result.warning = 'Đã lưu phiên chính nhưng chưa cập nhật được bản dự phòng. Kiểm tra dung lượng lưu trữ.';
          }
        }
        if (session) session.commit(db,revision,previous.db);
        committed = true;
        return result;
      } finally {
        if (!committed) ({db,role,revision} = previous);
      }
    }
    // SQLite must finish validation and persistence without yielding the connection.
    return session ? dispatch : async (action,body) => dispatch(action,body);
  }

  function http(baseUrl, send = root.fetch.bind(root)) {
    return async (action,body) => {
      const read = action === 'snapshot';
      const response = await send(baseUrl+'/'+encodeURIComponent(action),read ? {} : {
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
      });
      const result = await response.json();
      if (response.status===409 && result.error?.code==='STALE_REVISION' &&
          root.HOTEL_API_URL==='/api' && root.confirm?.(result.error.message+
            '\nTải lại trang bây giờ? Nội dung chưa lưu sẽ mất.')) root.location.reload();
      if (response.status===401 && root.HOTEL_API_URL==='/api') root.location.replace('/login');
      if (root.HOTEL_API_URL==='/api' && response.ok)
        root.hotelSessionTimer?.(Number(response.headers.get('X-Session-Remaining')));
      if (response.ok && result.data) return {status:response.status,data:result.data,error:null};
      return fail(response.ok ? 502 : response.status,result.error?.code || 'API_ERROR',
        result.error?.message || 'Phản hồi API không hợp lệ.');
    };
  }
  function create(adapter) {
    let writing = false, retry;
    return async (action='snapshot',body={}) => {
      const guarded = protectedWrites.has(action);
      if (guarded && writing) return pending();
      if (guarded) writing = true;
      try {
        if (guarded && action !== 'pay' && body && !Object.hasOwn(body,'request_id')) {
          const draft = JSON.stringify([action,Object.keys(body).sort().map(k=>[k,body[k]])]);
          if (retry?.draft !== draft) {
            const id = root.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
            retry = {draft,id};
          }
          body = {...body,request_id:retry.id};
        }
        const result = await adapter(action,body);
        if (guarded && !result.error) retry = undefined;
        return result;
      } catch { return fail(503,'UNAVAILABLE','Không thể tải dữ liệu khách sạn.'); }
      finally { if (guarded) writing = false; }
    };
  }
  async function submit(scope, action, body) {
    if (!scope || !protectedWrites.has(action)) return root.hotelApi(action,body);
    if (scope.getAttribute('aria-busy') === 'true') return pending();
    const buttons = Array.from(scope.querySelectorAll('button:enabled'));
    const active = root.document?.activeElement;
    const trigger = (active && buttons.includes(active))
      ? active
      : buttons.find(btn => btn.type === 'submit' || btn.classList?.contains('btn-primary') || btn.classList?.contains('btn-danger'))
        || buttons[0];
    scope.setAttribute('aria-busy','true');
    scope.inert = true;
    buttons.forEach(btn=>{
      btn.disabled = true;
      if (btn === trigger) btn.setAttribute?.('data-submitting','true');
    });
    try { return await root.hotelApi(action,body); }
    finally {
      buttons.forEach(btn=>{
        btn.disabled = false;
        btn.removeAttribute?.('data-submitting');
      });
      scope.inert = false;
      scope.removeAttribute('aria-busy');
    }
  }
  /* Shared UI State Primitives (Drawer focus/top-layer, Semantic Toast, Busy Button, Error/Loading) */
  const toastTimers = new WeakMap();
  function detectToastTone(message, explicitTone) {
    if (explicitTone) return explicitTone;
    const text = String(message || '').toLowerCase();
    if (/^(không thể|lỗi|thất bại|vui lòng|chưa thể|trùng|từ chối|bị chặn|vai trò .+ không có quyền)/.test(text)) return 'error';
    if (/^(đã |hoàn tất|thành công|chuyển sang|chuyển vai trò)/.test(text)) return 'success';
    return 'info';
  }
  function uiToast(el, message, tone, duration) {
    if (!el || !message) return;
    const doc = root.document;
    const resolvedTone = detectToastTone(message, tone);
    if (doc?.querySelectorAll && typeof el.parentElement !== 'undefined') {
      const openDialogs = Array.from(doc.querySelectorAll('dialog[open]'));
      const host = openDialogs.at(-1) || doc.body;
      if (host && el.parentElement !== host && typeof host.append === 'function') {
        host.append(el);
      }
    }
    el.setAttribute?.('data-tone', resolvedTone);
    el.setAttribute?.('role', resolvedTone === 'error' ? 'alert' : 'status');
    el.textContent = message;
    el.classList?.add?.('is-visible');
    const prevTimer = toastTimers.get(el);
    if (prevTimer) root.clearTimeout?.(prevTimer);
    const ms = duration ?? (resolvedTone === 'error' ? 4600 : 3200);
    if (typeof root.setTimeout === 'function') {
      toastTimers.set(el, root.setTimeout(() => {
        el.classList?.remove?.('is-visible');
      }, ms));
    }
  }
  function uiRestoreToastHost(el) {
    const doc = root.document;
    if (!el || !doc?.body || typeof doc.body.append !== 'function') return;
    const openDialogs = doc.querySelectorAll ? Array.from(doc.querySelectorAll('dialog[open]')) : [];
    const host = openDialogs.at(-1) || doc.body;
    if (host && el.parentElement !== host && typeof host.append === 'function') {
      host.append(el);
    }
  }
  function uiSetButtonBusy(btn, loadingText) {
    if (!btn) return () => {};
    const prevText = btn.textContent;
    const prevDisabled = Boolean(btn.disabled);
    btn.disabled = true;
    btn.setAttribute?.('data-submitting', 'true');
    btn.setAttribute?.('aria-busy', 'true');
    if (loadingText) btn.textContent = loadingText;
    return () => {
      btn.disabled = prevDisabled;
      btn.removeAttribute?.('data-submitting');
      btn.removeAttribute?.('aria-busy');
      if (loadingText && prevText !== undefined) btn.textContent = prevText;
    };
  }
  function uiBindDrawer(dialog, closeBtn, toastEl) {
    let opener = null;
    const restore = () => {
      uiRestoreToastHost(toastEl);
      const target = opener;
      opener = null;
      if (target && typeof target.focus === 'function' && (!root.document?.contains || root.document.contains(target))) {
        if (!target.closest || !target.closest('[hidden]')) {
          try { target.focus(); } catch {}
        }
      }
    };
    if (closeBtn) closeBtn.onclick = () => dialog?.close?.();
    if (dialog && typeof dialog.addEventListener === 'function') {
      dialog.addEventListener('click', ev => {
        if (ev.target === dialog) dialog.close?.();
      });
      dialog.addEventListener('close', restore);
    }
    return {
      open(trigger) {
        if (!dialog) return;
        if (!dialog.open) opener = trigger || root.document?.activeElement || null;
        if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
        else if (!dialog.open) dialog.setAttribute?.('open', '');
      },
      close() {
        if (!dialog) return;
        if (typeof dialog.close === 'function' && dialog.open) dialog.close();
        else {
          dialog.removeAttribute?.('open');
          restore();
        }
      }
    };
  }
  function uiSetPageLoading(visible, id = 'page-loading') {
    const el = root.document?.getElementById?.(id);
    if (el) el.hidden = !visible;
  }
  function uiRenderError(container, { title = 'Không thể tải dữ liệu', message = 'Đã xảy ra sự cố kết nối. Vui lòng thử lại.', onRetry, backHref, backLabel = 'Về Tổng quan' } = {}) {
    if (!container || !root.document?.createElement) return;
    container.hidden = false;
    container.replaceChildren?.();
    const card = root.document.createElement('section');
    card.className = 'surface state-panel state-panel--error';
    card.setAttribute?.('role', 'alert');

    const icon = root.document.createElement('span');
    icon.className = 'state-panel-icon state-panel-icon--error';
    icon.setAttribute?.('aria-hidden', 'true');
    icon.textContent = '!';

    const heading = root.document.createElement('h2');
    heading.className = 'section-title';
    heading.textContent = title;

    const desc = root.document.createElement('p');
    desc.className = 'state-panel-desc';
    desc.textContent = message;

    const actions = root.document.createElement('div');
    actions.className = 'state-panel-actions';

    const retryBtn = root.document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn-primary';
    retryBtn.textContent = 'Thử lại';
    retryBtn.onclick = () => {
      uiSetButtonBusy(retryBtn, 'Đang tải lại…');
      if (typeof onRetry === 'function') onRetry();
      else root.location?.reload?.();
    };
    actions.append?.(retryBtn);

    if (backHref) {
      const backLink = root.document.createElement('a');
      backLink.href = backHref;
      backLink.className = 'btn-secondary';
      backLink.textContent = backLabel;
      actions.append?.(backLink);
    }

    card.append?.(icon, heading, desc, actions);
    container.append?.(card);
  }
  const roleAccountMeta = {
    Admin: { initials: 'AD', title: 'Quản trị viên', tone: 'admin', badge: 'status-badge--info' },
    'Lễ tân': { initials: 'LT', title: 'Lễ tân trực quầy', tone: 'reception', badge: 'status-badge--info' },
    'Kế toán': { initials: 'KT', title: 'Kế toán tổng hợp', tone: 'accounting', badge: 'status-badge--warm' },
    'Buồng phòng': { initials: 'BP', title: 'Buồng phòng · buong01', tone: 'housekeeping', badge: 'status-badge--ok' },
    'Khách': { initials: 'KH', title: 'Khách lưu trú', tone: 'guest', badge: 'status-badge--ok' }
  };
  function uiSyncAccountChrome(snapshot) {
    const doc = root.document;
    if (!doc || !snapshot) return;
    const role = snapshot.role || 'Admin';
    const meta = roleAccountMeta[role] || roleAccountMeta.Admin;
    const isServer = Boolean(root.HOTEL_API_URL);
    const now = typeof snapshot.now === 'string' ? snapshot.now : '';
    const timePart = now.length >= 16 ? now.slice(11, 16) : (snapshot.hotel?.snapshotTime || '12:30');
    const dayShort = now.length >= 10 ? (now.slice(8, 10) + '/' + now.slice(5, 7)) : (snapshot.hotel?.snapshotDate?.slice(0, 5) || '26/12');
    const guestName = role === 'Khách' && snapshot.guests?.[0]?.name ? snapshot.guests[0].name : null;

    const avatarEl = doc.getElementById?.('rail-account-avatar');
    if (avatarEl) {
      avatarEl.textContent = meta.initials;
      avatarEl.setAttribute?.('data-role-tone', meta.tone);
    }
    const nameEl = doc.getElementById?.('rail-account-name');
    if (nameEl) nameEl.textContent = guestName || meta.title;
    const roleEl = doc.getElementById?.('rail-account-role');
    if (roleEl) roleEl.textContent = role;
    const clockEl = doc.getElementById?.('rail-session-meta');
    if (clockEl) clockEl.textContent = timePart + ' · ' + dayShort;
    const demoPill = doc.getElementById?.('rail-demo-pill');
    if (demoPill) demoPill.hidden = isServer;
    const mobileBadge = doc.getElementById?.('mobile-role-badge');
    if (mobileBadge) {
      mobileBadge.textContent = role;
      mobileBadge.className = 'status-badge ' + meta.badge;
      mobileBadge.setAttribute?.('data-role-tone', meta.tone);
    }
    if (isServer && typeof doc.querySelectorAll === 'function') {
      doc.querySelectorAll('[data-switch-housekeeping]').forEach(el => { el.hidden = true; });
    }
  }

  root.HotelAPI = {serviceLabels,openRequest,housekeepingLabels,quickClean,refundable,closurePolicy,submit,mock,http,create,rateFor,report,schedule,transferRooms,stayQuote,bookingQuote,bookingQuantity,ui:{toast:uiToast,restoreToastHost:uiRestoreToastHost,setButtonBusy:uiSetButtonBusy,bindDrawer:uiBindDrawer,setPageLoading:uiSetPageLoading,renderError:uiRenderError,syncAccountChrome:uiSyncAccountChrome}};
  if (root.HOTEL_API_URL) root.document?.querySelectorAll('.rail-sim-panel').forEach(el=>el.hidden=true);
  function storageNotice(message, problem, id='storage-alert') {
    if (!root.document) return;
    let bar = document.getElementById(id);
    if (!message) return bar?.remove();
    const isWarn = !problem || (id === 'media-alert');
    if (!bar) {
      bar = document.createElement('aside');
      bar.id = id;
      bar.setAttribute('role','alert');
      bar.setAttribute('aria-live','assertive');
      bar.setAttribute('aria-atomic','true');
      bar.style.cssText = 'position:sticky;top:0;z-index:9999';
      document.body.prepend(bar);
    }
    bar.className = 'storage-alert-banner ' + (isWarn ? 'storage-alert-banner--warn' : 'storage-alert-banner--danger');
    bar.setAttribute('data-severity', isWarn ? 'warn' : 'danger');
    bar.textContent = message + ' ';
    function button(label, handler, primary = false) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = primary ? 'storage-alert-btn storage-alert-btn--primary' : 'storage-alert-btn';
      btn.textContent = label;
      btn.onclick = handler;
      bar.append(btn);
      return btn;
    }
    button('Tải lại',()=>root.location.reload());
    if (problem?.code === 'STORAGE_CORRUPT') {
      const rev = problem.backupRevision;
      const label = rev == null ? 'Khôi phục dữ liệu mẫu' : 'Khôi phục bản dự phòng số ' + rev;
      const recoverBtn = button(label,async () => {
        if (recoverBtn.disabled) return;
        if (!root.confirm(label + '? Dữ liệu phiên hiện tại sẽ bị thay thế và có thể mất các thay đổi mới hơn.')) return;
        recoverBtn.disabled = true;
        recoverBtn.setAttribute?.('data-submitting','true');
        try {
          const res = await root.hotelApi('recoverSession');
          if (!res.error) root.location.reload();
          else storageNotice(res.error.message,problem);
        } finally {
          recoverBtn.disabled = false;
          recoverBtn.removeAttribute?.('data-submitting');
        }
      }, true);
    }
  }
  root.HotelAPI.storageNotice = storageNotice;
  if (typeof module !== 'undefined' && module.exports && !root.document) {
    module.exports = {run:(seed,session,action,body)=>mock(seed,null,session)(action,body),permissions,decodeSession};
  }
  if (root.HOTEL_API_URL) root.hotelApi = create(http(root.HOTEL_API_URL));
  else {
    let storage;
    try { storage = root.sessionStorage; } catch {}
    const call = root.document && !storage ? async () => storageError() : create(mock(root.HotelSeed,storage));
    root.hotelApi = async (action='snapshot',body) => {
      const result = await call(action,body);
      if (result.data?.role==='Buồng phòng' && root.location?.pathname &&
          !root.location.pathname.endsWith('/buong-phong.html')) root.location.replace('buong-phong.html');
      if (result.error?.code.startsWith('STORAGE_')) storageNotice(result.error.message,result.error);
      else if (!result.error && !['snapshot','guestAvailability'].includes(action)) storageNotice(result.warning);
      return result;
    };
  }
  delete root.HotelSeed;
})(globalThis);
