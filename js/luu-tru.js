(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const dialog = $('record-dialog');
  const money = n => (Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('vi-VN') + ' ₫';
  const day = iso => iso.slice(0, 10).split('-').reverse().join('/');
  const stamp = iso => day(iso) + ' ' + iso.slice(11, 16);
  const shortStamp = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + ' ' + iso.slice(11, 16);
  const room = r => data.rooms.find(x => x.id === r.room_id);
  const roomType = rm => rm && data.room_types.find(t => t.id === rm.room_type_id);
  const guest = r => data.guests.find(x => x.id === r.guest_id);
  const folio = r => data.folios.find(x => x.reservation_id === r.id);

  const labels = {
    waiting: 'Chờ nhận',
    active: 'Đang ở',
    due: 'Sắp trả',
    late: 'Quá giờ',
    out: 'Đã trả'
  };
  const tones = {
    waiting: 'warn',
    active: 'info',
    due: 'warm',
    late: 'danger',
    out: 'ok'
  };
  const unitLabel = {
    NIGHT: 'đêm',
    HOUR: 'giờ',
    DAY: 'ngày'
  };
  const roleDesc = {
    Admin: 'Quyền quản trị đầy đủ: nhận trả phòng, gia hạn, chuyển phòng, ghi minibar và xác nhận dọn phòng',
    'Lễ tân': 'Quyền lễ tân: nhận trả phòng, gia hạn, chuyển phòng, ghi minibar và xác nhận dọn phòng',
    'Kế toán': 'Vai trò kế toán không thao tác lễ tân; dùng Tổng quan và Lịch phòng để đối chiếu',
    'Khách': 'Cổng khách chỉ xem hồ sơ đặt phòng cá nhân tại Tổng quan'
  };

  const drawer = HotelAPI.ui.bindDrawer(dialog, $('close'), $('toast'));
  let data;
  let busy = false;
  let pendingDirtyRoom = null;

  function el(tag, text = '', cls = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== '' && text !== null && text !== undefined) node.textContent = text;
    return node;
  }

  function svgIcon(paths) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '17');
    svg.setAttribute('height', '17');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const def of paths) {
      const node = document.createElementNS(ns, def[0]);
      for (const [k, v] of Object.entries(def[1])) node.setAttribute(k, v);
      svg.append(node);
    }
    return svg;
  }

  const kpiIcons = {
    waiting: [
      ['path', { d: 'm19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z' }],
      ['path', { d: 'm9 10 2 2 4-4' }]
    ],
    active: [
      ['path', { d: 'M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8' }],
      ['path', { d: 'M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4' }],
      ['path', { d: 'M12 4v6' }],
      ['path', { d: 'M2 18h20' }]
    ],
    due: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['polyline', { points: '12 6 12 12 16 14' }]
    ],
    late: [
      ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' }],
      ['path', { d: 'M12 9v4' }],
      ['path', { d: 'M12 17h.01' }]
    ]
  };

  function quoteText(q) {
    return 'Tiền phòng thay đổi ' + money(q.room_delta) + ' · Phụ thu ' + money(q.fee) +
      ' · Phát sinh ' + money(q.delta) + ' · Tổng ' + money(q.total) +
      (q.balance < 0 ? ' · Thu dư ' : ' · Còn nợ ') + money(Math.abs(q.balance));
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

  for (const [key, label] of Object.entries(labels)) {
    $('status').add(new Option(label, key));
  }

  function group(r) {
    if (r.status === 'CONFIRMED') return 'waiting';
    if (r.status === 'CHECKED_OUT') return 'out';
    if (r.end_at < data.now) return 'late';
    return r.end_at.startsWith(data.now.slice(0, 10)) ? 'due' : 'active';
  }

  function overdueMinutes(r) {
    return Math.floor((Date.parse(data.now) - Date.parse(r.end_at)) / 60000);
  }

  function overdueText(r) {
    const mins = overdueMinutes(r);
    return mins < 1 ? 'Quá dưới 1 phút' : 'Quá ' + mins + ' phút';
  }

  function durationText(r) {
    const unit = r.booked_unit || 'NIGHT';
    const qty = HotelAPI.bookingQuantity(r.start_at, r.end_at, unit);
    return qty + ' ' + (unitLabel[unit] || 'đêm');
  }

  function button(label, click, cls = 'btn-secondary') {
    const b = el('button', label, cls);
    b.type = 'button';
    if (click) b.onclick = click;
    return b;
  }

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
    HotelAPI.ui?.syncAccountChrome?.(data);

    document.querySelectorAll('[data-role-btn]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.roleBtn === data.role));
    });
    document.querySelectorAll('[data-nav-permission]').forEach(n => {
      n.hidden = !data.permissions.includes(n.dataset.navPermission);
    });
    document.querySelectorAll('[data-nav-group]').forEach(group => {
      const items = [...group.querySelectorAll('[data-nav-permission]')];
      group.hidden = items.length === 0 || items.every(item => item.hidden);
    });
  }

  function renderRestricted() {
    const box = $('restricted-view');
    box.hidden = false;
    box.replaceChildren();

    const card = el('section', '', 'surface schedule-empty-state');
    card.append(
      el('h2', 'Màn hình Lưu trú & Lễ tân dành cho Admin & Lễ tân', 'section-title'),
      el(
        'p',
        'Vai trò ' + data.role + ' không có quyền xem hoặc xử lý hồ sơ lưu trú, chuyển phòng và minibar. Chuyển sang vai trò Lễ tân để vận hành hoặc quay về Tổng quan.',
        'schedule-empty-desc'
      )
    );
    const actions = el('div', '', 'schedule-empty-actions');
    actions.append(
      button('Chuyển sang Lễ tân', ev => executeSave('role', { role: 'Lễ tân' }, 'Chuyển vai trò Lễ tân', null, ev.currentTarget, 'Đang chuyển…'), 'btn-primary')
    );
    const back = el('a', 'Về Tổng quan', 'btn-secondary');
    back.href = 'index.html';
    actions.append(back);
    card.append(actions);
    box.append(card);
  }

  function renderPriorityStrip(lateRows, dirtyRooms, openServiceItems) {
    const strip = $('stay-alerts-strip');
    const overdueCard = $('overdue-alert-card');
    const serviceCard = $('service-req-card');
    const dirtyCard = $('dirty-card');
    const dirtyList = $('dirty');
    const dirtyConfirm = $('dirty-confirm');

    overdueCard.replaceChildren();
    if (serviceCard) serviceCard.replaceChildren();
    dirtyList.replaceChildren();

    if (lateRows.length) {
      overdueCard.hidden = false;
      const head = el('div', '', 'stay-priority-head');
      const headCopy = el('div');
      headCopy.append(
        el('h2', lateRows.length + ' phòng đang quá giờ trả', 'stay-priority-title'),
        el('p', 'Cần liên hệ khách xác nhận gia hạn, phụ thu trả muộn hoặc làm thủ tục trả phòng ngay.', 'stay-priority-desc')
      );
      head.append(headCopy, el('span', 'Cần xử lý', 'status-badge status-badge--danger'));

      const list = el('div', '', 'stay-overdue-list');
      for (const r of lateRows) {
        const rm = room(r);
        const g = guest(r);
        const f = folio(r);
        const item = el('div', '', 'stay-overdue-item');
        const info = el('div', '', 'stay-overdue-info');
        info.append(
          el('strong', 'Phòng ' + (rm?.number || r.room_id) + ' · ' + (g?.name || r.guest_id)),
          el(
            'span',
            overdueText(r) + ' (hạn ' + r.end_at.slice(11, 16) + ') · Còn nợ ' + money(f.balance),
            'stay-overdue-meta tabular'
          )
        );
        const openBtn = button('Mở hồ sơ ' + (r.stay_id || r.id), () => openRecord(r), 'btn-card-action btn-card-action--danger');
        item.append(info, openBtn);
        list.append(item);
      }
      overdueCard.append(head, list);
    } else {
      overdueCard.hidden = true;
    }

    if (serviceCard) {
      if (openServiceItems.length) {
        serviceCard.hidden = false;
        const pendingCount = openServiceItems.filter(x => x.q.status === 'PENDING').length;
        const head = el('div', '', 'stay-priority-head');
        const headCopy = el('div');
        headCopy.append(
          el('h2', openServiceItems.length + ' yêu cầu dịch vụ tại phòng', 'stay-priority-title'),
          el(
            'p',
            pendingCount
              ? pendingCount + ' yêu cầu mới chờ tiếp nhận — xử lý sớm để phục vụ khách và tránh chặn trả phòng.'
              : 'Đang thực hiện phục vụ — nhớ xác nhận hoàn tất để ghi phí vào bảng kê.',
            'stay-priority-desc'
          )
        );
        head.append(headCopy, el('span', pendingCount ? pendingCount + ' chờ tiếp nhận' : 'Đang thực hiện', 'status-badge status-badge--' + (pendingCount ? 'warn' : 'info') + ' tabular'));

        const list = el('div', '', 'stay-overdue-list');
        for (const { r, q } of openServiceItems) {
          const rm = room(r);
          const item = el('div', '', 'stay-overdue-item stay-service-queue-item');
          const info = el('div', '', 'stay-overdue-info');
          info.append(
            el('strong', 'Phòng ' + (rm?.number || r.room_id) + ' · ' + q.quantity + ' × ' + q.name),
            el(
              'span',
              q.id + ' · ' + HotelAPI.serviceLabels[q.status] + ' · ' + money(q.amount) + ' · ' + shortStamp(q.created_at),
              'stay-service-queue-meta tabular'
            )
          );
          const actLabel = q.status === 'PENDING' ? 'Tiếp nhận' : 'Hoàn tất';
          const openBtn = button(actLabel, () => openRecord(r), 'btn-card-action');
          item.append(info, openBtn);
          list.append(item);
        }
        serviceCard.append(head, list);
      } else {
        serviceCard.hidden = true;
      }
    }

    if (dirtyRooms.length) {
      dirtyCard.hidden = false;
      $('dirty-count-badge').textContent = dirtyRooms.length + ' phòng';
      for (const rm of dirtyRooms) {
        const rt = roomType(rm);
        const btn = button(
          'Đã dọn phòng ' + rm.number + (rt ? ' · Tầng ' + rm.floor : ''),
          () => {
            pendingDirtyRoom = rm;
            $('dirty-confirm-text').textContent =
              'Xác nhận phòng ' + rm.number + (rt ? ' (' + rt.name + ')' : '') + ' đã dọn sạch và sẵn sàng đón khách?';
            dirtyConfirm.hidden = false;
          },
          'stay-dirty-chip'
        );
        dirtyList.append(btn);
      }
      if (!pendingDirtyRoom || !dirtyRooms.some(x => x.id === pendingDirtyRoom.id)) {
        pendingDirtyRoom = null;
        dirtyConfirm.hidden = true;
      }
    } else {
      dirtyCard.hidden = true;
      pendingDirtyRoom = null;
      dirtyConfirm.hidden = true;
    }

    const visibleCount = Number(!overdueCard.hidden) + Number(serviceCard ? !serviceCard.hidden : false) + Number(!dirtyCard.hidden);
    strip.hidden = visibleCount === 0;
    strip.classList.toggle('is-single', visibleCount === 1);
  }

  $('dirty-confirm-no').onclick = () => {
    pendingDirtyRoom = null;
    $('dirty-confirm').hidden = true;
  };
  $('dirty-confirm-yes').onclick = () => {
    if (!pendingDirtyRoom) return;
    const rm = pendingDirtyRoom;
    pendingDirtyRoom = null;
    $('dirty-confirm').hidden = true;
    executeSave('clean', { id: rm.id }, 'Đã dọn phòng ' + rm.number, rm.id, $('dirty-confirm-yes'), 'Đang xác nhận…');
  };

  function render() {
    if (!data) return;
    syncChrome();

    const allowed = data.permissions.includes('stay');
    $('desk').hidden = $('booking-link').hidden = !allowed;
    const priorityCta = $('priority-cta');

    for (const id of ['records', 'dirty', 'metrics']) $(id).replaceChildren();

    if (!allowed) {
      priorityCta.hidden = true;
      $('summary').textContent = 'Vai trò hiện tại không có quyền xem hồ sơ lưu trú.';
      renderRestricted();
      return;
    }

    $('restricted-view').hidden = true;

    const allRows = data.reservations.filter(r => !['CANCELLED','NO_SHOW'].includes(r.status));
    const grouped = { waiting: [], active: [], due: [], late: [], out: [] };
    for (const r of allRows) grouped[group(r)].push(r);

    const checkedInTotal = allRows.filter(r => r.status === 'CHECKED_IN').length;
    const totalRooms = data.rooms.length || 1;
    const dirtyRooms = data.rooms.filter(HotelAPI.quickClean);

    /* Header Summary & Smart Primary CTA */
    const summaryParts = [
      stamp(data.now),
      checkedInTotal + '/' + totalRooms + ' phòng đang có khách',
      grouped.waiting.length + ' chờ nhận'
    ];
    if (grouped.late.length) summaryParts.push(grouped.late.length + ' quá giờ trả');
    else if (grouped.due.length) summaryParts.push(grouped.due.length + ' sắp trả hôm nay');
    $('summary').textContent = summaryParts.join(' · ');

    if (grouped.late.length) {
      const firstLate = grouped.late.slice().sort((a, b) => a.end_at.localeCompare(b.end_at))[0];
      priorityCta.hidden = false;
      priorityCta.className = 'btn-danger';
      priorityCta.textContent = 'Xử lý quá giờ · P.' + (room(firstLate)?.number || '');
      priorityCta.onclick = () => openRecord(firstLate);
    } else if (grouped.waiting.length) {
      const firstWait = grouped.waiting.slice().sort((a, b) => a.start_at.localeCompare(b.start_at))[0];
      priorityCta.hidden = false;
      priorityCta.className = 'btn-primary';
      priorityCta.textContent = 'Nhận phòng · P.' + (room(firstWait)?.number || '');
      priorityCta.onclick = () => openRecord(firstWait);
    } else {
      priorityCta.hidden = true;
    }

    /* Tier 2: 4-Card KPI Strip (waiting, active, due, late) */
    const occupancyPct = Math.round((checkedInTotal * 100) / totalRooms);
    const todayIso = data.now.slice(0, 10);
    const waitingToday = grouped.waiting.filter(r => r.start_at.startsWith(todayIso)).length;
    const earliestDue = grouped.due.slice().sort((a, b) => a.end_at.localeCompare(b.end_at))[0];
    const firstLate = grouped.late.slice().sort((a, b) => a.end_at.localeCompare(b.end_at))[0];

    const kpiDefs = [
      {
        key: 'waiting',
        label: labels.waiting,
        value: grouped.waiting.length,
        sub: waitingToday + ' lượt dự kiến đến hôm nay',
        iconTone: 'warm',
        cardCls: ''
      },
      {
        key: 'active',
        label: labels.active,
        value: grouped.active.length,
        sub: 'Tổng ' + checkedInTotal + '/' + totalRooms + ' phòng có khách (' + occupancyPct + '%)',
        iconTone: 'accent',
        cardCls: 'metric-cell--primary',
        barPct: occupancyPct
      },
      {
        key: 'due',
        label: labels.due,
        value: grouped.due.length,
        sub: earliestDue
          ? 'Sớm nhất P.' + (room(earliestDue)?.number || '') + ' lúc ' + earliestDue.end_at.slice(11, 16)
          : 'Không có phòng trả hôm nay',
        iconTone: 'stone',
        cardCls: ''
      },
      {
        key: 'late',
        label: labels.late,
        value: grouped.late.length,
        sub: firstLate
          ? 'P.' + (room(firstLate)?.number || '') + ' · ' + overdueText(firstLate)
          : 'Không có phòng quá giờ',
        iconTone: grouped.late.length ? 'danger' : 'ok',
        cardCls: grouped.late.length ? 'metric-cell--alert' : ''
      }
    ];

    const currentStatus = $('status').value;
    for (const def of kpiDefs) {
      const card = el('button', '', 'metric-cell stay-kpi-btn ' + def.cardCls);
      card.type = 'button';
      card.setAttribute('aria-pressed', String(currentStatus === def.key));
      card.onclick = () => {
        $('status').value = $('status').value === def.key ? '' : def.key;
        render();
      };

      const top = el('div', '', 'metric-top');
      const iconWrap = el('span', '', 'metric-icon metric-icon--' + def.iconTone);
      iconWrap.append(svgIcon(kpiIcons[def.key]));
      top.append(el('span', def.label, 'metric-label'), iconWrap);

      card.append(top, el('strong', String(def.value), 'metric-value tabular'));
      if (def.barPct !== undefined) {
        const bar = el('div', '', 'metric-bar');
        const fill = el('span');
        fill.style.width = def.barPct + '%';
        bar.append(fill);
        card.append(bar);
      }
      card.append(el('span', def.sub, 'metric-delta tabular'));
      $('metrics').append(card);
    }

    /* Tier 3: Priority Overdue, Open Service Requests & Dirty Rooms */
    const openServiceItems = [];
    for (const r of allRows) {
      const f = folio(r);
      for (const q of f?.service_requests || []) {
        if (HotelAPI.openRequest(q)) openServiceItems.push({ r, q });
      }
    }
    openServiceItems.sort((a, b) => (a.q.status === 'PENDING' ? 0 : 1) - (b.q.status === 'PENDING' ? 0 : 1) || a.q.created_at.localeCompare(b.q.created_at));
    renderPriorityStrip(grouped.late, dirtyRooms, openServiceItems);

    /* Quick-filter chips synced with #status */
    const chipBox = $('stay-status-chips');
    chipBox.replaceChildren();
    const chipDefs = [
      { key: '', label: 'Tất cả', count: allRows.length, tone: 'neutral' },
      { key: 'late', label: labels.late, count: grouped.late.length, tone: 'danger' },
      { key: 'due', label: labels.due, count: grouped.due.length, tone: 'warm' },
      { key: 'waiting', label: labels.waiting, count: grouped.waiting.length, tone: 'warn' },
      { key: 'active', label: labels.active, count: grouped.active.length, tone: 'info' },
      { key: 'out', label: labels.out, count: grouped.out.length, tone: 'ok' }
    ];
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

    /* Tier 4: Filtered & Priority-Sorted Table */
    const q = $('search').value.trim().toLowerCase();
    const order = ['late', 'due', 'waiting', 'active', 'out'];
    const filtered = allRows
      .filter(r => {
        const key = group(r);
        const g = guest(r);
        const rm = room(r);
        return (
          (!currentStatus || currentStatus === key) &&
          [g?.name, g?.phone, r.id, r.stay_id, rm?.number].join(' ').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => order.indexOf(group(a)) - order.indexOf(group(b)) || a.end_at.localeCompare(b.end_at));

    $('stay-count-badge').textContent = filtered.length + '/' + allRows.length + ' hồ sơ';

    for (const r of filtered) {
      const key = group(r);
      const g = guest(r);
      const rm = room(r);
      const rt = roomType(rm);
      const f = folio(r);
      const subtotalAmt = f.room_amount + f.surcharge;
      const itemCount = f.items.length;

      const tr = el('tr', '', 'booking-row stay-row stay-row--' + key + (key === 'late' ? ' row-overdue' : ''));
      tr.onclick = e => {
        if (e.target.closest('button')) return;
        openRecord(r);
      };

      /* Col 1: Guest + Stay/Booking Code */
      const tdGuest = el('td', '', 'stay-cell-guest');
      tdGuest.dataset.label = 'Khách lưu trú';
      const nameBtn = button(g?.name || r.guest_id, () => openRecord(r), 'record-trigger booking-guest-name');
      const metaParts = [r.stay_id || r.id, r.guest_count + ' khách'];
      if (g?.phone) metaParts.push(g.phone);
      tdGuest.append(nameBtn, el('span', metaParts.join(' · '), 'booking-cell-sub tabular'));

      /* Col 2: Room & Type */
      const tdRoom = el('td', '', 'stay-cell-room');
      tdRoom.dataset.label = 'Phòng';
      tdRoom.append(
        el('span', 'Phòng ' + (rm?.number || r.room_id), 'booking-room-num tabular'),
        el('span', (rt?.name || 'Tiêu chuẩn') + (rm?.housekeeping !== 'CLEAN' ? ' · '+HotelAPI.housekeepingLabels[rm?.housekeeping] : ''), 'booking-cell-sub')
      );

      /* Col 3: Check-in */
      const tdIn = el('td', '', 'stay-cell-in');
      tdIn.dataset.label = 'Nhận phòng';
      tdIn.append(
        el('span', shortStamp(r.checked_in_at || r.start_at), 'booking-time-main tabular'),
        el('span', r.checked_in_at ? 'Đã nhận phòng' : 'Dự kiến nhận', 'booking-cell-sub')
      );

      /* Col 4: Check-out / Deadline */
      const tdOut = el('td', '', 'stay-cell-out');
      tdOut.dataset.label = 'Hạn trả';
      const outTime = r.checked_out_at || r.end_at;
      const outSub =
        key === 'late'
          ? overdueText(r)
          : r.checked_out_at
          ? 'Đã trả thực tế'
          : durationText(r);
      tdOut.append(
        el('span', shortStamp(outTime), 'booking-time-main tabular'),
        el('span', outSub, 'booking-cell-sub tabular' + (key === 'late' ? ' stay-text-danger' : ''))
      );

      /* Col 5: Status Badge */
      const tdStatus = el('td', '', 'stay-cell-status');
      tdStatus.dataset.label = 'Trạng thái';
      const badgeLabel = key === 'late' ? overdueText(r) : labels[key];
      const badgeStack = el('div', '', 'booking-status-stack');
      badgeStack.append(el('span', badgeLabel, 'status-badge status-badge--' + tones[key]));
      if (itemCount > 0) {
        badgeStack.append(el('span', itemCount + ' DV', 'status-badge status-badge--neutral tabular'));
      }
      const pending = (f?.service_requests || []).filter(HotelAPI.openRequest).length;
      if (pending) {
        const svcBtn = button(pending + ' yêu cầu dịch vụ', () => openRecord(r), 'stay-service-pill tabular');
        badgeStack.append(svcBtn);
      }
      tdStatus.append(badgeStack);

      /* Col 6: Subtotal & Balance */
      const tdBal = el('td', '', 'stay-cell-balance col-right');
      tdBal.dataset.label = 'Còn nợ';
      const balCls = 'booking-amount-main tabular' + (f.balance > 0 ? ' stay-balance-due' : f.balance < 0 ? ' stay-balance-credit' : ' stay-balance-ok');
      const balText = f.balance > 0 ? money(f.balance) : f.balance < 0 ? 'Thu dư ' + money(-f.balance) : '0 ₫';
      const balSub =
        'Tổng ' + money(f.total ?? subtotalAmt) + (f.balance === 0 ? ' · Đủ' : '');
      tdBal.append(el('span', balText, balCls), el('span', balSub, 'booking-cell-sub tabular'));

      /* Col 7: Quick Action Button */
      const tdAction = el('td', '', 'stay-cell-action col-right');
      tdAction.dataset.label = 'Thao tác';
      const actLabel =
        key === 'late'
          ? 'Xử lý ngay'
          : key === 'waiting'
          ? 'Nhận phòng'
          : key === 'out'
          ? 'Xem hồ sơ'
          : 'Hồ sơ & DV';
      const actCls =
        key === 'late'
          ? 'btn-card-action btn-card-action--danger booking-row-btn'
          : 'btn-card-action booking-row-btn';
      const actBtn = button(actLabel, () => openRecord(r), actCls);
      actBtn.dataset.stayRecordId = r.id;
      tdAction.append(actBtn);

      tr.append(tdGuest, tdRoom, tdIn, tdOut, tdStatus, tdBal, tdAction);
      $('records').append(tr);
    }

    const hasRows = filtered.length > 0;
    $('stay-table-wrap').hidden = !hasRows;
    $('empty').hidden = hasRows;
  }

  async function executeSave(action, body, label, reopenId = body.id, triggerBtn = null, loadingText = '') {
    if (busy) return;
    busy = true;
    const restoreBtn = HotelAPI.ui.setButtonBusy(triggerBtn, loadingText);
    let result;
    try {
      result = await window.HotelAPI.submit($('dialog-body'), action, { ...body, revision: data.revision });
    } finally {
      busy = false;
      restoreBtn();
    }
    if (result.error) {
      if (dialog.open && $('stay-error')) {
        $('stay-error').textContent = result.error.message;
        $('stay-error').scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      }
      toast(result.error.message, 'error');
      return;
    }
    if (result.data?.role === 'Buồng phòng') {
      location.replace('buong-phong.html');
      return;
    }
    data = result.data;
    const reopen = dialog.open && ['transfer', 'addService', 'processService', 'extend', 'checkin', 'clean'].includes(action);
    if (!reopen) drawer.close();
    render();
    if (reopen) {
      const updated = data.reservations.find(r => r.id === reopenId);
      if (updated) {
        openRecord(updated);
        if ($('stay-message')) $('stay-message').textContent = 'Đã lưu · ' + label;
      }
    }
    toast('Đã lưu · ' + label, 'success');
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

  function openRecord(r) {
    const f = folio(r);
    const rm = room(r);
    const rt = roomType(rm);
    const g = guest(r);
    const body = $('dialog-body');
    const id = r.id;
    const key = group(r);
    const canOperate = data.permissions.includes('operate');

    $('dialog-title').textContent = (g?.name || r.guest_id) + ' · Phòng ' + (rm?.number || r.room_id);
    $('dialog-subtitle').textContent = [r.stay_id, id, rt?.name, labels[key]].filter(Boolean).join(' · ');

    const message = el('p', '', 'stay-status-banner');
    message.id = 'stay-message';
    message.setAttribute('role', 'status');

    const error = el('p', '', 'catalog-alert-box');
    error.id = 'stay-error';
    error.setAttribute('role', 'alert');

    body.replaceChildren(message, error);

    /* Contextual Status Banner */
    if (key === 'late') {
      const alertBox = el('div', '', 'stay-alert-banner stay-alert-banner--danger');
      alertBox.append(
        el('strong', 'Quá giờ trả phòng ' + overdueText(r).toLowerCase()),
        el(
          'p',
          'Hạn trả phòng ' + stamp(r.end_at) + '. Vui lòng kiểm tra phụ thu trả muộn, gia hạn thêm 2 giờ hoặc hoàn tất thủ tục trả phòng.'
        )
      );
      body.append(alertBox);
    } else if (key === 'out') {
      const doneBox = el('div', '', 'stay-alert-banner stay-alert-banner--ok');
      doneBox.append(
        el('strong', 'Hồ sơ đã hoàn tất trả phòng'),
        el(
          'p',
          'Trả phòng lúc ' + stamp(r.checked_out_at || r.end_at) + '. ' +
            (f.balance > 0 ? 'Còn nợ ' + money(f.balance) + ' cần tất toán.' : 'Đã thanh toán đủ.')
        )
      );
      body.append(doneBox);
    } else if (key === 'waiting' && rm?.housekeeping !== 'CLEAN') {
      const dirtyWarn = el('div', '', 'stay-alert-banner stay-alert-banner--warm');
      dirtyWarn.append(
        el('strong', 'Phòng ' + rm.number + ' · '+HotelAPI.housekeepingLabels[rm.housekeeping]),
        el('p', 'Cần xác nhận đã dọn sạch phòng trước khi thực hiện nhận phòng cho khách.')
      );
      if (canOperate && HotelAPI.quickClean(rm)) {
        dirtyWarn.append(
          button(
            'Đánh dấu đã dọn phòng ' + rm.number,
            () => showConfirm({
              title: 'Xác nhận dọn phòng ' + rm.number,
              summary: 'Chuyển phòng ' + rm.number + ' sang trạng thái Sạch.',
              hint: 'Sau khi xác nhận, lễ tân có thể tiến hành nhận phòng ngay cho khách ' + (g?.name || '') + '.',
              confirmLabel: 'Xác nhận đã dọn',
              tone: 'primary',
              onConfirm: btn => executeSave('clean', { id: rm.id }, 'Đã dọn phòng ' + rm.number, id, btn, 'Đang xác nhận…')
            }),
            'btn-secondary stay-btn-sm'
          )
        );
      }
      body.append(dirtyWarn);
    }

    /* Key-Value Profile Grid */
    const kv = el('dl', '', 'detail-kv-grid');
    kv.append(
      makeKv('Khách lưu trú', (g?.name || r.guest_id) + (g?.phone ? ' · ' + g.phone : '')),
      makeKv(
        'Phòng & giá chốt',
        'Phòng ' +
          (rm?.number || r.room_id) +
          (rt ? ' (' + rt.name + ')' : '') +
          ' · ' +
          money(r.booked_amount) +
          '/' +
          (unitLabel[r.booked_unit || 'NIGHT'] || 'đêm')
      ),
      makeKv('Nhận phòng', el('span', stamp(r.checked_in_at || r.start_at), 'tabular')),
      makeKv(
        r.checked_out_at ? 'Đã trả phòng' : 'Hạn trả phòng',
        el('span', stamp(r.checked_out_at || r.end_at), 'tabular')
      )
    );
    body.append(kv);

    if (r.note && r.status !== 'CHECKED_IN') {
      const noteBox = el('div', '', 'mode-row');
      noteBox.append(el('span', 'Ghi chú lưu trú', 'mode-label'), el('p', r.note, 'mode-desc'));
      body.append(noteBox);
    }

    /* Service Breakdown & Subtotal Card */
    const folioSection = el('section', '', 'stay-folio-section');
    const folioHead = el('div', '', 'stay-folio-head');
    const folioBadgeText = f.balance > 0
      ? 'Còn nợ ' + money(f.balance)
      : f.balance < 0
      ? 'Thu dư ' + money(-f.balance)
      : 'Đã thanh toán đủ';
    const folioBadgeTone = f.balance > 0 ? 'status-badge--warm' : f.balance < 0 ? 'status-badge--info' : 'status-badge--ok';
    folioHead.append(
      el('h3', 'Bảng kê tiền phòng, dịch vụ & phụ thu', 'stay-panel-title'),
      el('span', folioBadgeText, 'status-badge tabular ' + folioBadgeTone)
    );

    const box = el('div', '', 'invoice-box stay-invoice-box');
    function addRow(leftNode, amountText, cls = '') {
      const row = el('div', '', 'invoice-row tabular ' + cls);
      if (typeof leftNode === 'string') row.append(el('span', leftNode));
      else row.append(leftNode);
      row.append(el('strong', amountText));
      box.append(row);
    }

    const serviceAmt = f.service_amount ?? f.items.reduce((s, i) => s + i.amount, 0);
    const totalAmt = f.total ?? (f.room_amount + f.surcharge);
    const balanceRowTone = f.balance > 0 ? 'invoice-row--due' : f.balance < 0 ? 'invoice-row--credit' : 'invoice-row--ok';

    addRow('Tiền phòng (' + durationText(r) + ')', money(f.room_amount));

    if (f.items.length) {
      for (const item of f.items) {
        const left = el('div', '', 'stay-invoice-item-label');
        left.append(
          el('span', item.name + ' · ' + item.quantity + ' × ' + money(item.unit_price)),
          el('small', 'Ghi lúc ' + shortStamp(item.at), 'stay-invoice-item-time tabular')
        );
        addRow(left, money(item.amount), 'stay-invoice-row--service');
      }
      if (f.items.length > 1) {
        addRow('Tổng dịch vụ / Minibar (' + f.items.length + ' món)', money(serviceAmt), 'invoice-row--sub');
      }
    } else {
      addRow('Dịch vụ / Minibar', money(0), 'invoice-row--muted');
    }

    addRow('Phụ thu trả muộn', money(f.late_fee), f.late_fee === 0 ? 'invoice-row--muted' : '');
    addRow('Tổng cộng (đã gồm VAT)', money(totalAmt), 'stay-invoice-row--subtotal invoice-row--total');
    addRow('Đã thu / Tiền cọc', '−' + money(f.paid_amount), 'invoice-row--paid');
    addRow(
      f.balance < 0 ? 'Thu dư' : f.balance === 0 ? 'Đã thanh toán đủ' : 'Còn nợ',
      money(Math.abs(f.balance)),
      'stay-invoice-row--balance invoice-row--balance ' + balanceRowTone
    );

    folioSection.append(folioHead, box);
    body.append(folioSection);

    /* Inline Confirmation Container (Shared inside Drawer) */
    const confirmCard = el('div', '', 'stay-confirm-card');
    confirmCard.id = 'stay-confirm';
    confirmCard.hidden = true;
    const confirmTitle = el('h3', '', 'stay-confirm-title');
    const confirmSummary = el('p', '', 'stay-confirm-summary');
    const confirmHint = el('p', '', 'stay-confirm-hint');
    const confirmActions = el('div', '', 'dialog-actions');
    const confirmYes = button('Xác nhận', null, 'btn-primary');
    confirmYes.id = 'stay-confirm-yes';
    const confirmNo = button('Quay lại', () => {
      confirmCard.hidden = true;
    }, 'btn-secondary');
    confirmNo.id = 'stay-confirm-no';
    confirmActions.append(confirmYes, confirmNo);
    confirmCard.append(confirmTitle, confirmSummary, confirmHint, confirmActions);
    body.append(confirmCard);

    function showConfirm({ title, summary, hint, confirmLabel, tone = 'primary', onConfirm }) {
      error.textContent = '';
      confirmCard.className = 'stay-confirm-card stay-confirm-card--' + tone;
      confirmTitle.textContent = title;
      confirmSummary.textContent = summary;
      confirmHint.textContent = hint;
      confirmYes.textContent = confirmLabel;
      confirmYes.className = tone === 'danger' ? 'btn-danger' : 'btn-primary';
      confirmYes.onclick = async () => {
        await onConfirm(confirmYes);
        if (confirmCard.isConnected) confirmCard.hidden = true;
      };
      confirmCard.hidden = false;
      confirmCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const requests = f.service_requests || [];
    if (requests.length) {
      const openReqs = requests.filter(HotelAPI.openRequest);
      const reqSection = el('section', '', 'stay-service-requests-section');
      const reqSectionHead = el('div', '', 'stay-folio-head');
      reqSectionHead.append(
        el('h3', 'Yêu cầu dịch vụ từ khách', 'stay-panel-title'),
        el(
          'span',
          openReqs.length ? openReqs.length + ' đang chờ xử lý' : requests.length + ' đã đóng',
          'status-badge tabular ' + (openReqs.length ? 'status-badge--warn' : 'status-badge--ok')
        )
      );
      reqSection.append(reqSectionHead);

      if (openReqs.length && r.status === 'CHECKED_IN') {
        reqSection.append(
          el('p', 'Cần hoàn tất hoặc từ chối toàn bộ yêu cầu đang mở trước khi thực hiện trả phòng.', 'service-req-note')
        );
      }

      for (const q of requests.slice().reverse()) {
        const panel = el('section', '', 'stay-panel service-req-panel service-req-panel--' + q.status.toLowerCase());
        const summary = q.quantity + ' × ' + q.name + ' · ' + money(q.amount);
        const tone = q.status === 'COMPLETED' ? 'ok' : (q.status === 'REJECTED' ? 'danger' : (q.status === 'ACCEPTED' ? 'info' : 'warn'));
        const head = el('div', '', 'service-req-head');
        const titleWrap = el('div', '', 'service-req-title-wrap');
        titleWrap.append(
          el('strong', q.quantity + ' × ' + q.name, 'service-req-name'),
          el('span', q.id + ' · ' + money(q.amount), 'service-req-amount tabular')
        );
        head.append(titleWrap, el('span', HotelAPI.serviceLabels[q.status], 'status-badge status-badge--' + tone));
        panel.append(head);

        const timeParts = ['Gửi lúc ' + stamp(q.created_at)];
        if (q.accepted_at) timeParts.push('Tiếp nhận ' + shortStamp(q.accepted_at));
        if (q.closed_at) timeParts.push((q.status === 'COMPLETED' ? 'Hoàn tất ' : 'Đóng ') + shortStamp(q.closed_at));
        panel.append(el('p', timeParts.join(' · '), 'service-req-meta tabular'));

        if (q.reason) {
          panel.append(el('p', 'Lý do từ chối (hiển thị cho khách): ' + q.reason, 'service-req-reject-reason'));
        }
        if (canOperate && HotelAPI.openRequest(q)) {
          const save = (op, extra = {}, triggerBtn = null, loadingText = 'Đang xử lý…') =>
            executeSave('processService', { id, service_request_id: q.id, op, ...extra }, 'Yêu cầu ' + q.id, id, triggerBtn, loadingText);
          const actionRow = el('div', '', 'service-req-actions');
          if (q.status === 'PENDING') {
            actionRow.append(button('Tiếp nhận', ev => save('accept', {}, ev.currentTarget, 'Đang tiếp nhận…'), 'btn-primary stay-btn-sm'));
          } else {
            actionRow.append(button('Xác nhận đã thực hiện', () => showConfirm({
              title: 'Hoàn tất yêu cầu ' + q.id,
              summary,
              hint: 'Hệ thống sẽ đổi trạng thái sang Đã thực hiện và ghi đúng 1 dòng phí vào bảng kê Phòng ' + rm.number + '.',
              confirmLabel: 'Hoàn tất và ghi phí',
              onConfirm: btn => save('complete', {}, btn, 'Đang ghi phí…')
            }), 'btn-primary stay-btn-sm'));
          }
          panel.append(actionRow);

          const rejectRow = el('div', '', 'service-req-reject-row');
          const reason = el('input', '', 'form-control');
          reason.placeholder = 'Nhập lý do từ chối (gửi cho khách)…';
          reason.setAttribute('aria-label', 'Lý do từ chối gửi cho khách');
          reason.maxLength = 300;
          rejectRow.append(reason, button('Từ chối', () => {
            if (!reason.value.trim()) {
              reason.focus();
              error.textContent = 'Nhập lý do từ chối để thông báo cho khách.';
              return;
            }
            const note = reason.value.trim();
            showConfirm({
              title: 'Từ chối yêu cầu ' + q.id,
              summary,
              hint: 'Lý do gửi khách: ' + note + '. Không tính phí vào bảng kê phòng.',
              confirmLabel: 'Xác nhận từ chối',
              tone: 'danger',
              onConfirm: btn => save('reject', { reason: note }, btn, 'Đang từ chối…')
            });
          }, 'btn-secondary stay-btn-sm'));
          panel.append(rejectRow);
        }
        reqSection.append(panel);
      }
      body.append(reqSection);
    }

    /* Actions for Waiting (CONFIRMED) */
    if (r.status === 'CONFIRMED' && canOperate) {
      const checkinPanel = el('section', '', 'stay-panel');
      const head = el('div', '', 'stay-panel-head');
      const headCopy = el('div');
      headCopy.append(
        el('h3', 'Thủ tục nhận phòng', 'stay-panel-title'),
        el('p', 'Xác nhận bàn giao phòng ' + (rm?.number || '') + ' và tạo mã lưu trú chính thức.', 'stay-panel-sub')
      );
      head.append(headCopy, el('span', 'Chờ nhận', 'status-badge status-badge--warn'));

      const checkinBtn = button(
        'Nhận phòng ' + (rm?.number || ''),
        () => showConfirm({
          title: 'Xác nhận nhận phòng ' + (rm?.number || ''),
          summary: (g?.name || '') + ' · Phòng ' + (rm?.number || '') + ' (' + durationText(r) + ')',
          hint: 'Hệ thống sẽ ghi nhận giờ nhận thực tế ' + stamp(data.now) + ' và chuyển phòng sang trạng thái Đang ở.',
          confirmLabel: 'Xác nhận nhận phòng',
          tone: 'primary',
          onConfirm: btn => executeSave('checkin', { id }, 'Nhận phòng ' + (rm?.number || ''), id, btn, 'Đang nhận phòng…')
        }),
        'btn-primary'
      );
      checkinBtn.disabled = rm?.housekeeping !== 'CLEAN';
      const actionsWrap = el('div', '', 'stay-panel-actions');
      actionsWrap.append(checkinBtn);
      checkinPanel.append(head, actionsWrap);
      body.append(checkinPanel);
    }

    /* Actions for Checked-In (Minibar, Transfer, Extend / Checkout) */
    if (r.status === 'CHECKED_IN' && canOperate) {
      body.append($('stay-actions').content.cloneNode(true));

      /* 1. Minibar & Services */
      const services = $('services');
      const { service_id, quantity } = services.elements;
      const catalog = data.services.filter(s => s.id !== 'S2');
      for (const s of catalog) {
        service_id.add(new Option(s.name + ' · ' + money(s.unit_price), s.id));
      }
      const selectedService = () => catalog[service_id.selectedIndex] || catalog[0];
      const updateSubtotal = () => {
        const qty = Math.max(1, Math.floor(Number(quantity.value) || 1));
        const svc = selectedService();
        $('subtotal').textContent = 'Thành tiền: ' + money((svc?.unit_price || 0) * qty);
      };
      services.oninput = updateSubtotal;
      $('sv-qty-dec').onclick = () => {
        const current = Math.max(1, Math.floor(Number(quantity.value) || 1));
        quantity.value = String(Math.max(1, current - 1));
        updateSubtotal();
      };
      $('sv-qty-inc').onclick = () => {
        const current = Math.max(1, Math.floor(Number(quantity.value) || 1));
        quantity.value = String(current + 1);
        updateSubtotal();
      };
      updateSubtotal();

      const request_id = 'DV-' + id + '-' + data.revision;
      services.onsubmit = e => {
        e.preventDefault();
        const qty = Number(quantity.value);
        const svc = selectedService();
        const totalLine = money(svc.unit_price * qty);
        showConfirm({
          title: 'Xác nhận ghi nhận dịch vụ',
          summary: qty + ' × ' + svc.name + ' · Thành tiền ' + totalLine,
          hint: 'Dịch vụ sẽ được cộng ngay vào tạm tính và công nợ của Phòng ' + (rm?.number || '') + '.',
          confirmLabel: 'Xác nhận ghi dịch vụ',
          tone: 'primary',
          onConfirm: btn =>
            executeSave(
              'addService',
              { id, request_id, service_id: service_id.value, quantity: qty },
              'Ghi ' + qty + ' × ' + svc.name + ' (' + totalLine + ')',
              id,
              btn,
              'Đang ghi dịch vụ…'
            )
        });
      };

      /* 2. Room Transfer */
      const move = $('transfer');
      const targets = HotelAPI.transferRooms(data, id);
      const availBadge = $('transfer-avail-badge');
      availBadge.textContent = targets.length + ' phòng trống';
      availBadge.className = 'status-badge tabular ' + (targets.length ? 'status-badge--ok' : 'status-badge--neutral');

      if (!targets.length) {
        move.replaceChildren(
          el(
            'p',
            key === 'late'
              ? 'Hồ sơ đã quá giờ trả nên không thể chuyển phòng. Vui lòng gia hạn hoặc làm thủ tục trả phòng.'
              : 'Không có phòng sạch và phù hợp sức chứa để chuyển trong thời gian lưu trú còn lại.',
            'stay-empty-inline'
          )
        );
      } else {
        const chipList = $('transfer-room-chips');
        const applyRate = move.elements.apply_rate;
        const transferQuote = () => HotelAPI.stayQuote(data,'transfer',{
          id,room_id:move.elements.room_id.value,apply_rate:applyRate.checked
        });
        const priceText = q => 'Giá chốt ' + money(q.old_rate) +
          (q.target_rate == null ? ' · Chưa có giá đích' : ' → Giá đích ' + money(q.target_rate) +
            ' · Chênh ' + money(q.rate_delta) + '/' + unitLabel[r.booked_unit]) +
          ' · Còn ' + q.remaining + ' ' + unitLabel[r.booked_unit] +
          (q.apply_rate ? ' theo giá mới. ' : ' giữ giá cũ. ') + quoteText(q);
        const syncTransferChips = () => {
          const base = HotelAPI.stayQuote(data,'transfer',{id,room_id:move.elements.room_id.value});
          applyRate.disabled = base.data?.target_rate == null || base.data.rate_delta === 0;
          if (applyRate.disabled) applyRate.checked = false;
          const quote = transferQuote();
          $('transfer-preview').textContent = quote.error?.message || priceText(quote.data);
          chipList.querySelectorAll('button').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.roomTarget === move.elements.room_id.value));
          });
        };
        for (const targetRm of targets) {
          const tType = roomType(targetRm);
          const optText =
            'Phòng ' + targetRm.number + (tType ? ' · ' + tType.name + ' (tối đa ' + tType.capacity + ' khách)' : '');
          move.elements.room_id.add(new Option(optText, targetRm.id));

          const chip = el('button', '', 'stay-transfer-chip');
          chip.type = 'button';
          chip.dataset.roomTarget = targetRm.id;
          chip.append(
            el('strong', 'Phòng ' + targetRm.number, 'tabular'),
            el('span', tType ? tType.name : 'Tầng ' + targetRm.floor)
          );
          chip.onclick = () => {
            move.elements.room_id.value = targetRm.id;
            syncTransferChips();
          };
          chipList.append(chip);
        }
        applyRate.onchange = syncTransferChips;
        move.elements.room_id.onchange = syncTransferChips;
        syncTransferChips();

        move.onsubmit = e => {
          e.preventDefault();
          const destId = move.elements.room_id.value;
          const quote = transferQuote();
          if (quote.error) return toast(quote.error.message);
          const change = {id,room_id:destId,apply_rate:applyRate.checked,expected_delta:quote.data.delta};
          const destRoom = targets.find(x => x.id === destId);
          showConfirm({
            title: 'Xác nhận chuyển phòng',
            summary: 'Phòng ' + (rm?.number || '') + ' → Phòng ' + (destRoom?.number || ''),
            hint: priceText(quote.data) + '. Phòng cũ sẽ chuyển sang Chưa dọn.',
            confirmLabel: 'Xác nhận chuyển phòng',
            tone: 'primary',
            onConfirm: btn => executeSave('transfer', change, 'Chuyển sang Phòng ' + (destRoom?.number || ''), id, btn, 'Đang chuyển phòng…')
          });
        };
      }

      /* 3. Extend & Checkout */
      const leave = $('departure');
      leave.elements.note.value = r.note || '';
      leave.elements.fee.value = String(f.late_fee);
      const feeLocked = r.end_at > data.now;
      leave.elements.fee.disabled = feeLocked;
      $('dep-fee-helper').textContent = feeLocked
        ? 'Phòng chưa đến hạn trả nên không áp dụng phụ thu trả muộn.'
        : 'Đang quá giờ trả ' + overdueText(r).toLowerCase() + ' — chọn áp dụng hoặc miễn phí phụ thu.';

      const extendBtn = leave.querySelector('[value="extend"]');
      const canExtend = r.end_at.startsWith(data.now.slice(0, 10)) && Number(r.end_at.slice(11, 13)) <= 18;
      extendBtn.hidden = !canExtend;

      const depPreview = $('dep-preview');
      const updateDepPreview = () => {
        const preview = HotelAPI.stayQuote(data,'extend',{id,fee:Number(leave.elements.fee.value)});
        extendBtn.disabled = !!preview.error;
        $('extend-preview').hidden = !canExtend;
        $('extend-preview').textContent = preview.error?.message ||
          'Gia hạn đến ' + stamp(preview.data.end_at) + ' · ' + quoteText(preview.data);
        if (feeLocked) {
          depPreview.hidden = true;
          return;
        }
        const selectedFee = Number(leave.elements.fee.value);
        const nextBalance = f.balance - f.late_fee + selectedFee;
        depPreview.hidden = false;
        depPreview.textContent = nextBalance < 0
          ? 'Thu dư dự kiến khi trả phòng: ' + money(-nextBalance) +
            (selectedFee === 0 && f.late_fee > 0 ? ' (đã miễn phụ thu trả muộn)' : '')
          : 'Còn nợ dự kiến khi trả phòng: ' + money(nextBalance) +
            (selectedFee === 0 && f.late_fee > 0 ? ' (đã miễn phụ thu trả muộn)' : '');
      };
      leave.elements.fee.onchange = updateDepPreview;
      updateDepPreview();

      leave.onsubmit = e => {
        e.preventDefault();
        const act = e.submitter?.value || 'checkout';
        const feeVal = Number(leave.elements.fee.value);
        const noteVal = leave.elements.note.value;
        const isCheckout = act === 'checkout';
        const nextBalance = f.balance - f.late_fee + feeVal;
        const params = {id,fee:feeVal,note:noteVal};
        const quote = isCheckout ? null : HotelAPI.stayQuote(data,'extend',params);
        if (quote?.error) return toast(quote.error.message);
        if (quote) params.expected_delta = quote.data.delta;

        showConfirm({
          title: isCheckout ? 'Xác nhận trả phòng ' + (rm?.number || '') : 'Xác nhận gia hạn thêm 2 giờ',
          summary: isCheckout
            ? (g?.name || '') + ' · ' + (nextBalance < 0 ? 'Thu dư ' + money(-nextBalance) : 'Còn nợ ' + money(nextBalance))
            : 'Phòng ' + (rm?.number || '') + ' · Hạn trả mới ' + stamp(quote.data.end_at),
          hint: isCheckout
            ? 'Phòng ' + (rm?.number || '') + ' sẽ chuyển sang trạng thái Chưa dọn, giữ nguyên toàn bộ giao dịch và công nợ trên folio.'
            : quoteText(quote.data),
          confirmLabel: isCheckout ? 'Xác nhận trả phòng' : 'Xác nhận gia hạn',
          tone: isCheckout ? 'danger' : 'primary',
          onConfirm: btn =>
            executeSave(
              act,
              params,
              (isCheckout ? 'Trả phòng ' : 'Gia hạn 2 giờ · Phòng ') + (rm?.number || ''),
              id,
              btn,
              isCheckout ? 'Đang trả phòng…' : 'Đang gia hạn…'
            )
        });
      };
    }

    /* Stay History Timeline */
    if (r.history.length) {
      const histSection = el('section', '', 'stay-history-section');
      histSection.append(el('h3', 'Lịch sử lưu trú', 'stay-panel-title'));
      const list = el('ol', '', 'stay-timeline');

      for (const event of r.history) {
        const li = el('li', '', 'stay-timeline-item stay-timeline-item--' + event.action);
        let title = event.action;
        let detail = '';

        if (event.action === 'checkin') {
          title = 'Nhận phòng';
        } else if (event.action === 'transfer') {
          title = 'Chuyển phòng ' + event.from_number + ' → ' + event.to_number;
        } else if (event.action === 'extend') {
          title = 'Gia hạn đến ' + (event.end_at || '').slice(11, 16);
          if (event.fee > 0) detail = 'Phụ thu ' + money(event.fee);
        } else if (event.action === 'checkout') {
          title = 'Trả phòng';
          if (event.fee > 0) detail = 'Phụ thu ' + money(event.fee);
        } else if (['requestService','processService'].includes(event.action)) {
          title = 'Dịch vụ ' + event.service_request_id + ' · ' + HotelAPI.serviceLabels[event.status];
          const order = f.service_requests?.find(q=>q.id===event.service_request_id);
          if (order) detail = order.quantity+' × '+order.name;
        } else if (event.action === 'addService') {
          const item = f.items.find(x => x.request_id === event.request_id);
          title = item ? 'Ghi dịch vụ · ' + item.quantity + ' × ' + item.name : 'Ghi dịch vụ';
          if (item) detail = money(item.amount);
        }

        if (event.delta != null) {
          detail = (event.action === 'transfer'
            ? money(event.old_rate) + ' → ' + money(event.new_rate)
            : 'Hạn cũ ' + stamp(event.old_end_at)) + ' · ' + quoteText(event);
        }
        const top = el('div', '', 'stay-timeline-top');
        top.append(el('strong', title), el('span', shortStamp(event.at), 'stay-timeline-time tabular'));
        li.append(top);
        if (detail || event.role) {
          const meta = [detail, event.role ? 'Bởi ' + event.role : ''].filter(Boolean).join(' · ');
          li.append(el('span', meta, 'stay-timeline-meta tabular'));
        }
        list.append(li);
      }

      histSection.append(list);
      body.append(histSection);
    }

    drawer.open();
    body.scrollTop = 0;
  }

  function clearFilters() {
    $('search').value = '';
    $('status').value = '';
    render();
  }

  $('search').oninput = $('status').onchange = () => data && render();
  $('clear').onclick = $('reset-filter').onclick = clearFilters;

  document.querySelectorAll('[data-role-btn]').forEach(b => {
    b.onclick = () => {
      menu(false);
      if (data && data.role !== b.dataset.roleBtn) {
        executeSave('role', { role: b.dataset.roleBtn }, 'Chuyển sang vai trò ' + b.dataset.roleBtn, null, b);
      }
    };
  });
  document.querySelectorAll('[data-switch-housekeeping]').forEach(b => {
    b.onclick = () => {
      menu(false);
      if (data && data.role !== 'Buồng phòng') {
        executeSave('role', { role: 'Buồng phòng' }, 'Chuyển sang vai trò Buồng phòng', null, b);
      }
    };
  });

  hotelApi().then(result => {
    HotelAPI.ui.setPageLoading(false);
    if (result.error) {
      $('summary').textContent = result.error.message;
      HotelAPI.ui.renderError($('page-error'), {
        title: 'Không thể tải hồ sơ lưu trú',
        message: result.error.message,
        backHref: 'index.html'
      });
      return;
    }
    if (result.data?.role === 'Buồng phòng') {
      location.replace('buong-phong.html');
      return;
    }
    data = result.data;
    render();
    window.watchHotelTime?.(()=>busy ? null : data, next=>{ data = next; render(); });
    const ref = new URLSearchParams(location.search).get('id');
    const match = ref && data.reservations.find(r => r.id === ref || r.stay_id === ref);
    if (data.permissions.includes('stay') && match && !['CANCELLED','NO_SHOW'].includes(match.status)) {
      openRecord(match);
    }
  });
})();
