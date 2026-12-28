(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const dialog = $('record-dialog');
  const states = {
    CONFIRMED: 'Chờ nhận phòng',
    CHECKED_IN: 'Đang ở',
    CHECKED_OUT: 'Đã trả phòng',
    NO_SHOW: 'Khách không đến', CANCELLED: 'Đã hủy'
  };
  const stateTone = {
    CONFIRMED: 'warn',
    CHECKED_IN: 'info',
    CHECKED_OUT: 'ok',
    NO_SHOW: 'warm', CANCELLED: 'neutral'
  };
  const unitLabel = {
    NIGHT: 'đêm',
    HOUR: 'giờ',
    DAY: 'ngày'
  };
  const roleDesc = {
    Admin: 'Quyền quản trị đầy đủ: tạo, điều chỉnh, hủy đặt phòng và kiểm soát lịch trùng',
    'Lễ tân': 'Quyền lễ tân: tạo đặt phòng mới, đổi lịch nhận trả và xử lý hủy đặt phòng',
    'Kế toán': 'Vai trò kế toán không chỉnh sửa đặt phòng; dùng Tổng quan và Lịch phòng để đối chiếu',
    'Khách': 'Vào Tổng quan để tự đặt phòng và xem các đơn của bạn'
  };

  const money = n => (Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('vi-VN') + ' ₫';
  const day = iso => iso.slice(0, 10).split('-').reverse().join('/');
  const stamp = iso => day(iso) + ' ' + iso.slice(11, 16);
  const shortStamp = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + ' ' + iso.slice(11, 16);
  const room = r => data.rooms.find(x => x.id === r.room_id);
  const roomType = rm => rm && data.room_types.find(t => t.id === rm.room_type_id);
  const guest = r => data.guests.find(x => x.id === r.guest_id);
  const folio = r => data.folios.find(x => x.reservation_id === r.id);

  const drawer = HotelAPI.ui.bindDrawer(dialog, $('close'), $('toast'));
  let data;
  let busy = false;

  function el(tag, text = '', cls = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '' && text !== null && text !== undefined) node.textContent = text;
    return node;
  }

  function toast(message, tone) {
    HotelAPI.ui.toast($('toast'), message, tone);
  }

  function menu(open) {
    for (const id of ['sidebar-rail', 'rail-backdrop']) {
      const node = $(id);
      if (node) node.classList.toggle('is-open', open);
    }
    const trigger = $('mobile-menu-open');
    if (trigger) trigger.setAttribute('aria-expanded', String(open));
  }

  $('mobile-menu-open').onclick = () => menu(true);
  $('mobile-menu-close').onclick = $('rail-backdrop').onclick = () => menu(false);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') menu(false);
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) location.reload();
  });

  for (const [value, label] of Object.entries(states)) {
    $('status').add(new Option(label, value));
  }
  for (const id of ['search', 'date', 'status']) {
    $(id).oninput = render;
  }

  function clearFilters() {
    for (const id of ['search', 'date', 'status']) $(id).value = '';
    render();
  }

  $('clear').onclick = clearFilters;
  $('new-booking').onclick = () => openRecord(undefined, $('new-booking'));

  document.querySelectorAll('[data-role-btn]').forEach(btn => {
    btn.onclick = () => {
      menu(false);
      if (data && data.role !== btn.dataset.roleBtn) {
        save('role', { role: btn.dataset.roleBtn }, 'Đã chuyển sang vai trò ' + btn.dataset.roleBtn, btn);
      }
    };
  });
  document.querySelectorAll('[data-switch-housekeeping]').forEach(btn => {
    btn.onclick = () => {
      menu(false);
      if (data && data.role !== 'Buồng phòng') {
        save('role', { role: 'Buồng phòng' }, 'Đã chuyển sang vai trò Buồng phòng', btn);
      }
    };
  });

  function syncChrome() {
    const totalRooms = data.hotel?.totalRooms ?? data.rooms.length;
    const timePart = data.now.slice(11, 16);
    const dayShort = data.now.slice(8, 10) + '/' + data.now.slice(5, 7);
    const dayFull = day(data.now);

    if ($('brand-sub')) $('brand-sub').textContent = 'Boutique · ' + totalRooms + ' phòng';
    $('mobile-role-badge').textContent = data.role;
    if ($('rail-session-meta')) $('rail-session-meta').textContent = timePart + ' · ' + dayShort;
    if ($('footer-role-pill')) $('footer-role-pill').textContent = data.role;
    if ($('footer-role-desc')) $('footer-role-desc').textContent = roleDesc[data.role] || '';
    if ($('footer-session-meta')) $('footer-session-meta').textContent = 'Phiên ' + timePart + ', ' + dayFull;
    if ($('header-schedule-link')) $('header-schedule-link').hidden = !data.permissions.includes('calendar');
    HotelAPI.ui?.syncAccountChrome?.(data);

    document.querySelectorAll('[data-role-btn]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.roleBtn === data.role));
    });
    document.querySelectorAll('[data-nav-permission]').forEach(li => {
      li.hidden = !data.permissions.includes(li.dataset.navPermission);
    });
    document.querySelectorAll('[data-nav-group]').forEach(group => {
      const items = [...group.querySelectorAll('[data-nav-permission]')];
      group.hidden = items.length === 0 || items.every(item => item.hidden);
    });
  }

  function updateKpisAndChips() {
    const today = data.now.slice(0, 10);
    const counts = { CONFIRMED: 0, CHECKED_IN: 0, CHECKED_OUT: 0, NO_SHOW: 0, CANCELLED: 0 };
    let todayArrivals = 0;
    let depositReconcile = 0;

    for (const r of data.reservations) {
      if (Object.hasOwn(counts, r.status)) counts[r.status]++;
      if (r.status === 'CONFIRMED' && r.start_at.startsWith(today)) todayArrivals++;
      if (['CANCELLED','NO_SHOW'].includes(r.status) && (folio(r)?.paid_amount || 0) > 0) depositReconcile++;
    }

    let availableToday = 0;
    const sched = HotelAPI.schedule(data, { date: today });
    if (!sched.error) {
      availableToday = sched.data.sections
        .flatMap(s => s.rooms)
        .filter(rm => rm.state === 'available').length;
    }

    const activeTotal = counts.CONFIRMED + counts.CHECKED_IN;
    const confirmedShare = activeTotal ? Math.round((counts.CONFIRMED * 100) / activeTotal) : 0;

    $('kpi-confirmed-val').textContent = String(counts.CONFIRMED);
    $('kpi-confirmed-bar').style.width = confirmedShare + '%';
    $('kpi-confirmed-sub').textContent = todayArrivals + ' lượt nhận phòng hôm nay';

    $('kpi-checkedin-val').textContent = String(counts.CHECKED_IN);
    $('kpi-checkedin-sub').textContent = counts.CHECKED_IN
      ? 'Đang sử dụng ' + counts.CHECKED_IN + '/' + data.rooms.length + ' phòng'
      : 'Chưa có khách đang ở';

    $('kpi-available-val').textContent = String(availableToday);
    $('kpi-available-sub').textContent = availableToday
      ? 'Phòng sạch sẵn sàng nhận đặt'
      : 'Hết phòng trống trong hôm nay';

    $('kpi-cancelled-val').textContent = String(counts.CANCELLED + counts.NO_SHOW);
    $('kpi-cancelled-sub').textContent = depositReconcile
      ? depositReconcile + ' hồ sơ cần đối soát cọc'
      : counts.CHECKED_OUT + ' đã trả phòng · Không tồn đọng';

    const cancelCard = $('kpi-cancelled-card');
    const cancelIcon = $('kpi-cancelled-icon');
    cancelCard.classList.toggle('metric-cell--warn', depositReconcile > 0);
    cancelIcon.className = 'metric-icon ' + (depositReconcile > 0 ? 'metric-icon--warm' : 'metric-icon--stone');

    /* Quick-filter status chips synced with #status */
    const chipBox = $('booking-status-chips');
    chipBox.replaceChildren();
    const chipDefs = [
      { key: '', label: 'Tất cả', count: data.reservations.length, tone: 'neutral' },
      { key: 'CONFIRMED', label: states.CONFIRMED, count: counts.CONFIRMED, tone: 'warn' },
      { key: 'CHECKED_IN', label: states.CHECKED_IN, count: counts.CHECKED_IN, tone: 'info' },
      { key: 'CHECKED_OUT', label: states.CHECKED_OUT, count: counts.CHECKED_OUT, tone: 'ok' },
      { key: 'NO_SHOW', label: states.NO_SHOW, count: counts.NO_SHOW, tone: 'warm' },
      { key: 'CANCELLED', label: states.CANCELLED, count: counts.CANCELLED, tone: 'danger' }
    ];

    const currentStatus = $('status').value;
    for (const item of chipDefs) {
      const chip = el('button', '', 'schedule-legend-chip schedule-legend-chip--' + item.tone);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(currentStatus === item.key));
      chip.append(
        el('span', '', 'schedule-legend-dot'),
        el('span', item.label),
        el('span', String(item.count), 'schedule-legend-count tabular')
      );
      chip.onclick = () => {
        $('status').value = currentStatus === item.key && item.key !== '' ? '' : item.key;
        render();
      };
      chipBox.append(chip);
    }
  }

  function renderRestricted() {
    const box = $('restricted-view');
    box.hidden = false;
    box.replaceChildren();

    const card = el('section', '', 'surface schedule-empty-state');
    card.append(
      el('h2', 'Quản lý đặt phòng dành cho Admin & Lễ tân', 'section-title'),
      el(
        'p',
        'Vai trò ' + data.role + ' không có quyền tạo, chỉnh sửa hoặc hủy đặt phòng. Bạn có thể chuyển sang vai trò Lễ tân hoặc quay về Tổng quan.',
        'schedule-empty-desc'
      )
    );

    const actions = el('div', '', 'schedule-empty-actions');
    const toReception = el('button', 'Chuyển sang Lễ tân', 'btn-primary');
    toReception.type = 'button';
    toReception.onclick = () => save('role', { role: 'Lễ tân' }, 'Đã chuyển sang vai trò Lễ tân', toReception, 'Đang chuyển…');

    const backLink = el('a', 'Về Tổng quan', 'btn-secondary');
    backLink.href = 'index.html';

    actions.append(toReception, backLink);
    card.append(actions);
    box.append(card);
  }

  function durationText(r) {
    const unit = r.booked_unit || 'NIGHT';
    const qty = HotelAPI.bookingQuantity(r.start_at, r.end_at, unit);
    return qty + ' ' + (unitLabel[unit] || 'đêm');
  }

  function render() {
    if (!data) return;
    syncChrome();

    const allowed = data.permissions.includes('booking');
    $('bookings').hidden = $('new-booking').hidden = $('booking-kpis').hidden = !allowed;
    const list = $('booking-list');
    list.replaceChildren();

    if (!allowed) {
      $('summary').textContent = 'Chỉ Admin và Lễ tân được quản lý đặt phòng.';
      renderRestricted();
      return;
    }

    $('restricted-view').hidden = true;
    updateKpisAndChips();

    const query = $('search').value.trim().toLowerCase();
    const statusFilter = $('status').value;
    const dateFilter = $('date').value;

    const rows = data.reservations
      .filter(r =>
        (!statusFilter || r.status === statusFilter) &&
        r.start_at.startsWith(dateFilter) &&
        [r.id, room(r)?.number, guest(r)?.name, guest(r)?.phone].some(v => v?.toLowerCase().includes(query))
      )
      .sort((a, b) => Number(b.status === 'CONFIRMED') - Number(a.status === 'CONFIRMED') || a.start_at.localeCompare(b.start_at));

    const confirmedCount = rows.filter(r => r.status === 'CONFIRMED').length;
    $('summary').textContent = rows.length + ' hồ sơ · ' + confirmedCount + ' chờ nhận · Phiên ' + stamp(data.now);
    $('booking-count-badge').textContent = rows.length + '/' + data.reservations.length + ' hồ sơ';

    if (!rows.length) {
      const empty = el('div', '', 'schedule-empty-state booking-empty-state state-panel state-panel--empty');
      const iconWrap = el('span', '', 'state-panel-icon state-panel-icon--empty');
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
      empty.append(
        iconWrap,
        el('h3', 'Không có hồ sơ đặt phòng phù hợp', 'section-title'),
        el('p', 'Không tìm thấy hồ sơ nào khớp với từ khóa, ngày nhận phòng hoặc trạng thái đang chọn.', 'schedule-empty-desc state-panel-desc')
      );
      const resetBtn = el('button', 'Xóa bộ lọc', 'btn-primary');
      resetBtn.type = 'button';
      resetBtn.onclick = clearFilters;
      empty.append(resetBtn);
      list.append(empty);
      return;
    }

    const wrap = el('div', '', 'table-wrap booking-table-wrap');
    const table = el('table', '', 'data-table booking-table');

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const cols = [
      { label: 'Mã hồ sơ', cls: '' },
      { label: 'Khách hàng', cls: '' },
      { label: 'Phòng', cls: '' },
      { label: 'Nhận – Trả phòng', cls: '' },
      { label: 'Tiền phòng & cọc', cls: 'col-right' },
      { label: 'Trạng thái', cls: '' },
      { label: 'Thao tác', cls: 'col-right' }
    ];
    for (const col of cols) {
      const th = el('th', col.label, col.cls);
      th.scope = 'col';
      headRow.append(th);
    }
    thead.append(headRow);

    const tbody = document.createElement('tbody');
    for (const r of rows) {
      const rm = room(r);
      const rt = roomType(rm);
      const g = guest(r);
      const f = folio(r);
      const needsDepositCheck = ['CANCELLED','NO_SHOW'].includes(r.status) && (f?.paid_amount || 0) > 0;

      const tr = document.createElement('tr');
      tr.className = 'booking-row booking-row--' + r.status.toLowerCase() + (needsDepositCheck ? ' booking-row--deposit' : '');
      tr.onclick = e => {
        if (e.target.closest('button')) return;
        openRecord(r);
      };

      /* Col 1: Booking ID */
      const tdCode = el('td', '', 'booking-cell-code');
      tdCode.dataset.label = 'Mã hồ sơ';
      const codeBtn = el('button', r.id, 'code-chip-btn');
      codeBtn.type = 'button';
      codeBtn.onclick = () => openRecord(r);
      tdCode.append(codeBtn);

      /* Col 2: Guest Name & Phone/Count */
      const tdGuest = el('td', '', 'booking-cell-guest');
      tdGuest.dataset.label = 'Khách hàng';
      const guestBtn = el('button', g?.name || r.guest_id, 'record-trigger booking-guest-name');
      guestBtn.type = 'button';
      guestBtn.onclick = () => openRecord(r);
      const guestSub = el(
        'span',
        [g?.phone || 'Chưa có SĐT', r.guest_count + ' khách'].join(' · '),
        'booking-cell-sub tabular'
      );
      tdGuest.append(guestBtn, guestSub);

      /* Col 3: Room & Room Type */
      const tdRoom = el('td', '', 'booking-cell-room');
      tdRoom.dataset.label = 'Phòng';
      const roomMain = el('span', 'Phòng ' + (rm?.number || r.room_id), 'booking-room-num tabular');
      const roomSub = el('span', rt?.name || 'Phòng tiêu chuẩn', 'booking-cell-sub');
      tdRoom.append(roomMain, roomSub);

      /* Col 4: Window & Duration */
      const tdTime = el('td', '', 'booking-cell-time');
      tdTime.dataset.label = 'Nhận – Trả';
      const timeMain = el('span', shortStamp(r.start_at) + ' → ' + shortStamp(r.end_at), 'booking-time-main tabular');
      const timeSub = el('span', durationText(r) + ' · ' + money(r.booked_amount) + '/' + (unitLabel[r.booked_unit || 'NIGHT']), 'booking-cell-sub tabular');
      tdTime.append(timeMain, timeSub);

      /* Col 5: Folio Amount & Paid/Deposit */
      const tdAmount = el('td', '', 'booking-cell-amount col-right');
      tdAmount.dataset.label = 'Tiền phòng';
      const amtMain = el('span', money(f ? f.room_amount : 0), 'booking-amount-main tabular');
      let amtSubText = 'Chưa thu cọc';
      let amtSubCls = 'booking-cell-sub tabular';
      if (needsDepositCheck) {
        amtSubText = 'Đối soát cọc ' + money(f.paid_amount);
        amtSubCls = 'booking-cell-sub booking-cell-sub--warn tabular';
      } else if (f && f.paid_amount > 0) {
        amtSubText = 'Đã thu ' + money(f.paid_amount);
      }
      tdAmount.append(amtMain, el('span', amtSubText, amtSubCls));

      /* Col 6: Semantic Status Badge */
      const tdStatus = el('td', '', 'booking-cell-status');
      tdStatus.dataset.label = 'Trạng thái';
      const statusStack = el('div', '', 'booking-status-stack');
      statusStack.append(el('span', states[r.status] || r.status, 'status-badge status-badge--' + (stateTone[r.status] || 'neutral')));
      if (needsDepositCheck) {
        statusStack.append(el('span', 'Giữ tiền cọc', 'status-badge status-badge--warm'));
      }
      tdStatus.append(statusStack);

      /* Col 7: Primary Row Trigger Button (preserves data-booking-id) */
      const tdAction = el('td', '', 'booking-cell-action col-right');
      tdAction.dataset.label = 'Thao tác';
      const actionBtn = el('button', r.status === 'CONFIRMED' ? 'Sửa / Hủy' : 'Xem hồ sơ', 'btn-card-action booking-row-btn');
      actionBtn.type = 'button';
      actionBtn.dataset.bookingId = r.id;
      actionBtn.onclick = () => openRecord(r);
      tdAction.append(actionBtn);

      tr.append(tdCode, tdGuest, tdRoom, tdTime, tdAmount, tdStatus, tdAction);
      tbody.append(tr);
    }

    table.append(thead, tbody);
    wrap.append(table);
    list.append(wrap);
  }

  async function save(action, body, message, triggerBtn = null, loadingText = '') {
    if (busy) return;
    busy = true;
    const restoreBtn = HotelAPI.ui.setButtonBusy(triggerBtn, loadingText);
    let res;
    try {
      res = await window.HotelAPI.submit($('dialog-body'), action, { ...body, revision: data.revision });
    } finally {
      busy = false;
      restoreBtn();
    }
    if (res.error) {
      if (dialog.open) {
        const errBox = $('booking-error');
        if (errBox) {
          errBox.textContent = res.error.message;
          errBox.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        }
        toast(res.error.message, 'error');
      } else {
        toast(res.error.message, 'error');
      }
      return;
    }
    if (res.data?.role === 'Buồng phòng') {
      location.replace('buong-phong.html');
      return;
    }
    data = res.data;
    drawer.close();
    $('dialog-body').replaceChildren();
    if (action === 'createBooking' || action === 'role') clearFilters();
    else render();
    toast(message, 'success');
  }

  function makeKv(label, valueNode) {
    const item = el('div', '', 'detail-kv');
    item.append(el('dt', label));
    const dd = document.createElement('dd');
    if (typeof valueNode === 'string') dd.textContent = valueNode;
    else dd.append(valueNode);
    item.append(dd);
    return item;
  }

  function makeInvoiceRow(label, amountText, extraCls = '') {
    const row = el('div', '', 'invoice-row tabular' + (extraCls ? ' ' + extraCls : ''));
    row.append(el('span', label), el('span', amountText, 'tabular'));
    return row;
  }

  function renderReadOnlyRecord(r, f) {
    const body = $('dialog-body');
    const rm = room(r);
    const rt = roomType(rm);
    const g = guest(r);

    /* Context Banner */
    if (['CANCELLED','NO_SHOW'].includes(r.status) && (f?.paid_amount || 0) > 0) {
      const warn = el('div', '', 'booking-notice booking-notice--warm');
      warn.append(
        el('strong', 'Cần đối soát tiền cọc ' + money(f.paid_amount)),
        el('p', 'Đã giải phóng lịch đặt. Hệ thống giữ nguyên giao dịch đã thu để kế toán xử lý hoàn hoặc đối trừ riêng.')
      );
      body.append(warn);
    } else if (r.status === 'CHECKED_IN') {
      const info = el('div', '', 'booking-notice booking-notice--info');
      info.append(
        el('strong', 'Khách đã nhận phòng' + (r.stay_id ? ' (' + r.stay_id + ')' : '')),
        el('p', 'Hồ sơ đang lưu trú nên khóa chỉnh sửa tại màn hình Đặt phòng để bảo toàn lịch sử nhận phòng và công nợ.')
      );
      body.append(info);
    } else if (['CANCELLED','NO_SHOW'].includes(r.status)) {
      const muted = el('div', '', 'booking-notice booking-notice--neutral');
      muted.append(
        el('strong', states[r.status]),
        el('p', 'Phòng đã được giải phóng khỏi lịch đặt và hồ sơ ở trạng thái chỉ đọc.')
      );
      body.append(muted);
    }

    const event = r.history?.find(e => ['cancelBooking','noShowBooking'].includes(e.action));
    if (event) body.append(el('p', shortStamp(event.at) + ' · ' + event.reason + ' · Miễn phí', 'booking-notice'));

    /* Key-Value Summary Grid */
    const kv = el('dl', '', 'detail-kv-grid');
    kv.append(
      makeKv('Khách hàng', (g?.name || r.guest_id) + (g?.phone ? ' · ' + g.phone : '')),
      makeKv('Phòng & loại phòng', 'Phòng ' + (rm?.number || r.room_id) + (rt ? ' · ' + rt.name : '')),
      makeKv('Nhận phòng', el('span', stamp(r.checked_in_at || r.start_at), 'tabular')),
      makeKv('Trả phòng', el('span', stamp(r.checked_out_at || r.end_at), 'tabular')),
      makeKv('Số khách & đơn vị', r.guest_count + ' khách · ' + durationText(r)),
      makeKv('Trạng thái', el('span', states[r.status] || r.status, 'status-badge status-badge--' + (stateTone[r.status] || 'neutral')))
    );
    body.append(kv);

    /* Folio Breakdown */
    if (f) {
      const serviceAmt = f.service_amount ?? (f.items || []).reduce((sum, i) => sum + i.amount, 0);
      const lateFeeAmt = f.late_fee ?? Math.max(0, (f.surcharge || 0) - serviceAmt);
      const totalAmt = f.total ?? (f.room_amount + (f.surcharge || 0));
      const balTone = f.balance < 0 ? 'invoice-row--credit' : f.balance === 0 ? 'invoice-row--ok' : 'invoice-row--due';
      const inv = el('div', '', 'invoice-box');
      inv.append(
        makeInvoiceRow('Tiền phòng (' + durationText(r) + ')', money(f.room_amount)),
        makeInvoiceRow('Dịch vụ / Minibar', money(serviceAmt), serviceAmt === 0 ? 'invoice-row--muted' : ''),
        makeInvoiceRow('Phụ thu trả muộn', money(lateFeeAmt), lateFeeAmt === 0 ? 'invoice-row--muted' : ''),
        makeInvoiceRow('Tổng cộng (đã gồm VAT)', money(totalAmt), 'invoice-row--total'),
        makeInvoiceRow('Đã thanh toán / Tiền cọc', '−' + money(f.paid_amount), 'invoice-row--paid'),
        makeInvoiceRow(
          f.balance < 0 ? 'Thu dư (cọc cần đối soát)' : f.balance === 0 ? 'Đã thanh toán đủ' : 'Còn phải thu',
          money(Math.abs(f.balance)),
          'invoice-row--balance ' + balTone
        )
      );
      body.append(inv);
    }

    /* Note */
    if (r.note) {
      const noteBox = el('div', '', 'mode-row');
      noteBox.append(el('span', 'Ghi chú đặt phòng', 'mode-label'), el('p', r.note, 'mode-desc'));
      body.append(noteBox);
    }

    /* Footer Actions */
    const footer = el('div', '', 'dialog-actions');
    const schedLink = el('a', 'Xem trên Lịch phòng', 'btn-secondary');
    schedLink.href = 'lich-phong.html';
    const closeBtn = el('button', 'Đóng', 'btn-primary');
    closeBtn.type = 'button';
    closeBtn.onclick = () => dialog.close();
    footer.append(closeBtn, schedLink);
    body.append(footer);
  }

  function openRecord(r, triggerEl) {
    if (busy || !data.permissions.includes('booking')) return;
    const body = $('dialog-body');
    body.replaceChildren();

    const f = r && folio(r);
    $('dialog-title').textContent = r ? r.id + ' · ' + states[r.status] : 'Tạo đặt phòng mới';
    $('dialog-subtitle').textContent = f
      ? 'Tiền phòng ' + money(f.room_amount) + ' · Đã thu ' + money(f.paid_amount)
      : 'Múi giờ Việt Nam (GMT+7) · Kiểm tra trùng lịch tự động';

    if (r && r.status !== 'CONFIRMED') {
      renderReadOnlyRecord(r, f);
      drawer.open(triggerEl);
      body.scrollTop = 0;
      return;
    }

    body.append($('booking-template').content.cloneNode(true));
    const form = $('booking-form');
    const fields = form.elements;

    fields.guest_id.add(new Option('+ Thêm khách hàng mới', ''));
    for (const g of data.guests) {
      fields.guest_id.add(new Option(g.name + ' · ' + (g.phone || g.id), g.id));
    }
    fields.guest_id.value = r?.guest_id || '';
    const guestLocked = Boolean(f?.paid_amount);
    fields.guest_id.disabled = guestLocked;
    $('guest-lock-note').hidden = !guestLocked;

    fields.start_at.value = (r?.start_at || data.now).slice(0, 16);
    fields.start_at.min = data.now.slice(0, 16);
    fields.end_at.value = r
      ? r.end_at.slice(0, 16)
      : new Date(Date.parse(data.now.slice(0, 10)) + 86400000).toISOString().slice(0, 10) + 'T12:00';
    fields.guest_count.value = r?.guest_count ?? 1;
    fields.unit.value = r?.booked_unit || 'NIGHT';
    fields.note.value = r?.note || '';

    $('submit-booking').textContent = r ? 'Cập nhật đặt phòng' : 'Tạo đặt phòng';

    function values() {
      const payload = {
        room_id: fields.room_id.value,
        start_at: fields.start_at.value + ':00+07:00',
        end_at: fields.end_at.value + ':00+07:00',
        guest_count: fields.guest_count.valueAsNumber,
        unit: fields.unit.value,
        note: fields.note.value
      };
      if (r) payload.id = r.id;
      return fields.guest_id.value
        ? { ...payload, guest_id: fields.guest_id.value }
        : { ...payload, guest_name: fields.guest_name.value, phone: fields.phone.value };
    }

    function preview() {
      const isExistingGuest = Boolean(fields.guest_id.value);
      $('new-guest').hidden = fields.guest_name.disabled = fields.phone.disabled = isExistingGuest;

      const payload = values();
      const selected = payload.room_id || r?.room_id;
      fields.room_id.replaceChildren();

      const availableRooms = [];
      const unavailableRooms = [];

      for (const x of data.rooms) {
        const result = HotelAPI.bookingQuote(data, { ...payload, room_id: x.id });
        const rt = roomType(x);
        const label =
          'Phòng ' +
          x.number +
          (rt ? ' (' + rt.name + ')' : '') +
          ' · ' +
          (result.error
            ? result.error.message
            : money(result.data.room_amount) + (x.housekeeping !== 'CLEAN' ? ' · Chưa dọn' : ''));
        const option = new Option(label, x.id);
        option.disabled = Boolean(result.error);
        fields.room_id.add(option);

        if (result.error) {
          unavailableRooms.push({ room: x, type: rt, reason: result.error.message });
        } else {
          availableRooms.push({ room: x, type: rt, quote: result.data });
        }
      }

      const firstValid = Array.from(fields.room_id.options).find(o => !o.disabled)?.value;
      fields.room_id.value = selected || firstValid || data.rooms[0]?.id;

      /* Update availability badge */
      const availPill = $('room-availability-pill');
      availPill.textContent = availableRooms.length + '/' + data.rooms.length + ' phòng khả dụng';
      availPill.className =
        'status-badge tabular ' + (availableRooms.length > 0 ? 'status-badge--ok' : 'status-badge--danger');

      /* Render interactive quick available-room picker + collapsible busy reasons */
      const picker = $('room-picker');
      picker.replaceChildren();

      if (availableRooms.length) {
        const grid = el('div', '', 'booking-room-grid');
        for (const item of availableRooms) {
          const isPicked = fields.room_id.value === item.room.id;
          const chip = el('button', '', 'booking-room-chip');
          chip.type = 'button';
          chip.setAttribute('aria-pressed', String(isPicked));
          chip.onclick = () => {
            fields.room_id.value = item.room.id;
            preview();
          };

          const top = el('span', '', 'booking-room-chip-top');
          top.append(
            el('strong', 'Phòng ' + item.room.number, 'tabular'),
            el('span', money(item.quote.room_amount), 'booking-room-chip-price tabular')
          );

          const subText =
            (item.type ? item.type.name + ' · ' + item.type.capacity + ' khách' : 'Tầng ' + item.room.floor) +
            (item.room.housekeeping !== 'CLEAN' ? ' · Chưa dọn' : '');
          chip.append(top, el('span', subText, 'booking-room-chip-sub'));
          grid.append(chip);
        }
        picker.append(grid);
      } else {
        picker.append(
          el('p', 'Không có phòng khả dụng trong khung giờ hoặc số khách đã chọn.', 'booking-picker-empty')
        );
      }

      if (unavailableRooms.length) {
        const details = el('details', '', 'booking-busy-details');
        const summaryEl = el('summary', 'Xem ' + unavailableRooms.length + ' phòng không khả dụng / trùng lịch');
        const ul = el('ul', '', 'booking-busy-list');
        for (const item of unavailableRooms) {
          const li = el('li', '', 'booking-busy-item');
          li.append(
            el('strong', 'Phòng ' + item.room.number, 'tabular'),
            el('span', item.reason)
          );
          ul.append(li);
        }
        details.append(summaryEl, ul);
        picker.append(details);
      }

      /* Evaluate selected room quote & conflict message */
      const result = HotelAPI.bookingQuote(data, values());
      const errEl = $('booking-error');
      const quoteCard = $('quote-card');
      const quoteEl = $('quote');
      const quoteMeta = $('quote-meta');
      const dirtyBadge = $('quote-dirty-badge');

      errEl.textContent = result.error?.message || '';
      quoteCard.classList.toggle('is-invalid', Boolean(result.error));

      if (result.error) {
        quoteEl.textContent = 'Chưa thể tính giá dự kiến';
        quoteMeta.textContent = 'Điều chỉnh thời gian nhận/trả, số khách hoặc chọn một phòng khả dụng phía trên.';
        dirtyBadge.hidden = true;
      } else {
        const activeRoom = data.rooms.find(x => x.id === fields.room_id.value);
        const activeType = roomType(activeRoom);
        const uText = unitLabel[result.data.booked_unit] || 'đêm';
        quoteEl.textContent =
          result.data.quantity + ' ' + uText + ' × ' + money(result.data.booked_amount) + ' = ' + money(result.data.room_amount);
        quoteMeta.textContent =
          'Phòng ' +
          (activeRoom?.number || '') +
          (activeType ? ' · ' + activeType.name + ' (tối đa ' + activeType.capacity + ' khách)' : '');
        dirtyBadge.hidden = activeRoom?.housekeeping === 'CLEAN';
      }

      form.querySelector('[type=submit]').disabled = Boolean(result.error);
    }

    form.oninput = () => { if (cancelBox.hidden) preview(); };
    form.onsubmit = e => {
      e.preventDefault();
      if (!cancelBox.hidden) return;
      save(
        r ? 'updateBooking' : 'createBooking',
        values(),
        r ? 'Đã cập nhật hồ sơ ' + r.id : 'Đã tạo đặt phòng mới',
        $('submit-booking'),
        r ? 'Đang cập nhật…' : 'Đang tạo đặt phòng…'
      );
    };

    /* Inline Cancel Confirmation */
    const cancelBtn = $('cancel-booking');
    const cancelBox = $('cancel-confirm');
    cancelBtn.hidden = !r;

    if (r) {
      const policy = HotelAPI.closurePolicy(r, data.now);
      const absent = $('no-show-booking');
      const reason = $('closure-reason');
      const yes = $('confirm-cancel-yes');
      absent.hidden = false;
      absent.disabled = !policy.canNoShow;
      if (absent.disabled) absent.textContent = 'Không đến · từ ' + shortStamp(policy.deadline);
      function confirmClosure(noShow) {
        $('closure-title').textContent = noShow ? 'Xác nhận khách không đến' : 'Xác nhận hủy đặt phòng';
        $('cancel-confirm-summary').textContent = r.id + ' · Phòng ' + (room(r)?.number || r.room_id) + ' · ' + (guest(r)?.name || r.guest_id);
        $('cancel-confirm-hint').textContent = (noShow ? 'Khách không đến' : policy.late ? 'Hủy muộn' : 'Hủy trước giờ nhận') +
          ' · Miễn phí. Chỉ giải phóng lịch đặt này.' + (f?.paid_amount ? ' Cần hoàn ' + money(f.paid_amount) + ' sau đối soát. Chưa hoàn tiền.' : ' Chưa thu cọc.');
        reason.value = '';
        reason.setCustomValidity('');
        reason.oninput = () => reason.setCustomValidity('');
        yes.textContent = noShow ? 'Xác nhận không đến' : 'Xác nhận hủy';
        yes.onclick = () => {
          if (!reason.value.trim()) {
            reason.setCustomValidity('Vui lòng nhập lý do.');
            return reason.reportValidity();
          }
          save(noShow ? 'noShowBooking' : 'cancelBooking', {id:r.id, reason:reason.value.trim()},
            (noShow ? 'Đã ghi nhận khách không đến · ' : 'Đã hủy đặt phòng ') + r.id, yes, 'Đang lưu…');
        };
        cancelBox.hidden = false;
        $('submit-booking').disabled = true;
        reason.focus();
        cancelBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      cancelBtn.onclick = () => confirmClosure(false);
      absent.onclick = () => confirmClosure(true);
      $('confirm-cancel-no').onclick = () => {
        cancelBox.hidden = true;
        reason.setCustomValidity('');
        preview();
      };
    }

    preview();
    drawer.open(triggerEl);
    body.scrollTop = 0;
  }

  hotelApi().then(res => {
    HotelAPI.ui.setPageLoading(false);
    if (res.error) {
      $('summary').textContent = res.error.message;
      HotelAPI.ui.renderError($('page-error'), {
        title: 'Không thể tải danh sách đặt phòng',
        message: res.error.message,
        backHref: 'index.html'
      });
      return;
    }
    if (res.data?.role === 'Buồng phòng') {
      location.replace('buong-phong.html');
      return;
    }
    data = res.data;
    render();
    window.watchHotelTime?.(()=>busy ? null : data, next=>{ data = next; render(); });
    const id = new URLSearchParams(location.search).get('id');
    const row = data.reservations.find(r => r.id === id);
    if (row) openRecord(row);
  });
})();
