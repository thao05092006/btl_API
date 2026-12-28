(async function () {
  'use strict';

  const get = id => document.getElementById(id);
  const labels = {
    available: 'Phòng trống',
    reserved: 'Đã đặt',
    occupied: 'Đang ở',
    dirty: 'Chưa sẵn sàng',
    overdue: 'Quá giờ'
  };
  const colors = {
    available: 'ok',
    reserved: 'warn',
    occupied: 'info',
    dirty: 'warm',
    overdue: 'danger'
  };
  const roleDesc = {
    Admin: 'Quyền quản trị đầy đủ: xem lịch phòng và xác nhận dọn phòng',
    'Lễ tân': 'Quyền vận hành lễ tân: theo dõi lịch phòng và cập nhật vệ sinh',
    'Kế toán': 'Chế độ chỉ xem lịch phòng để đối chiếu lưu trú và giá chốt',
    'Khách': 'Cổng khách chỉ xem đặt phòng cá nhân và phòng trống tại Tổng quan'
  };

  const money = amount => amount == null ? 'Chưa có giá' : Math.round(amount).toLocaleString('vi-VN') + ' đ';
  const day = iso => iso.slice(0, 10).split('-').reverse().join('/');
  const stamp = iso => day(iso) + ' ' + iso.slice(11, 16);
  const shortStamp = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7) + ' ' + iso.slice(11, 16);
  const formatPct = pct => String(Math.round(pct * 10) / 10).replace('.', ',') + '%';

  const dialog = get('record-dialog');
  const dialogTitle = get('dialog-title');
  const dialogSubtitle = get('dialog-subtitle');
  const dialogBody = get('dialog-body');
  const summary = get('summary');
  const list = get('rooms');
  const filtersBox = get('filters');
  const kpiSection = get('schedule-kpis');
  const statusChips = get('status-chips');
  const date = get('date');
  const floor = get('floor');
  const status = get('status');
  const toastEl = get('toast');
  const rail = get('sidebar-rail');
  const backdrop = get('rail-backdrop');
  const mobileMenuOpen = get('mobile-menu-open');
  const mobileMenuClose = get('mobile-menu-close');

  const drawer = HotelAPI.ui.bindDrawer(dialog, get('close'), toastEl);
  let snapshot = null;
  let today = '';
  let busyRole = false;

  function element(tag, text, cls = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null && text !== '') node.textContent = text;
    return node;
  }

  function action(labelText, handler, cls = 'btn-secondary') {
    const button = element('button', labelText, cls);
    button.type = 'button';
    button.onclick = handler;
    return button;
  }

  function showToast(message, tone) {
    HotelAPI.ui.toast(toastEl, message, tone);
  }

  function shiftDate(iso, deltaDays) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return today;
    const ms = Date.parse(iso + 'T00:00:00Z');
    if (!Number.isFinite(ms)) return today;
    return new Date(ms + deltaDays * 86400000).toISOString().slice(0, 10);
  }

  /* Mobile Drawer Control */
  function setMobileMenu(open) {
    if (!rail || !backdrop) return;
    rail.classList.toggle('is-open', open);
    backdrop.classList.toggle('is-open', open);
    if (mobileMenuOpen) mobileMenuOpen.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  if (mobileMenuOpen) mobileMenuOpen.onclick = () => setMobileMenu(true);
  if (mobileMenuClose) mobileMenuClose.onclick = () => setMobileMenu(false);
  if (backdrop) backdrop.onclick = () => setMobileMenu(false);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && rail?.classList.contains('is-open')) setMobileMenu(false);
  });

  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });

  function syncChrome() {
    if (!snapshot) return;
    const role = snapshot.role;
    const totalRooms = snapshot.hotel?.totalRooms ?? snapshot.rooms?.length ?? 12;
    const timePart = snapshot.now ? snapshot.now.slice(11, 16) : '12:30';
    const dayShort = snapshot.now ? snapshot.now.slice(8, 10) + '/' + snapshot.now.slice(5, 7) : '26/12';
    const dayFull = snapshot.now ? day(snapshot.now) : '26/12/2026';

    if (get('brand-sub')) get('brand-sub').textContent = 'Boutique · ' + totalRooms + ' phòng';
    if (get('mobile-role-badge')) get('mobile-role-badge').textContent = role;
    if (get('rail-session-meta')) get('rail-session-meta').textContent = timePart + ' · ' + dayShort;
    if (get('footer-role-pill')) get('footer-role-pill').textContent = role;
    if (get('footer-role-desc')) get('footer-role-desc').textContent = roleDesc[role] || '';
    if (get('footer-session-meta')) get('footer-session-meta').textContent = 'Phiên ' + timePart + ', ' + dayFull;
    HotelAPI.ui?.syncAccountChrome?.(snapshot);

    document.querySelectorAll('[data-role-btn]').forEach(btn => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-role-btn') === role ? 'true' : 'false');
    });

    document.querySelectorAll('[data-nav-permission]').forEach(item => {
      const perm = item.getAttribute('data-nav-permission');
      item.hidden = !snapshot.permissions.includes(perm);
    });
    document.querySelectorAll('[data-nav-group]').forEach(group => {
      const items = [...group.querySelectorAll('[data-nav-permission]')];
      group.hidden = items.length === 0 || items.every(item => item.hidden);
    });
  }

  function populateSelects(floors) {
    const prevFloor = floor.value;
    floor.length = 1;
    for (const level of floors) floor.add(new Option('Tầng ' + level, String(level)));
    if ([...floor.options].some(o => o.value === prevFloor)) floor.value = prevFloor;

    if (status.options.length === 1) {
      for (const [key, labelText] of Object.entries(labels)) {
        status.add(new Option(labelText, key));
      }
    }
  }

  function label(room) {
    if (date.value < today && room.state === 'occupied') return 'Đã ở';
    return room.state==='dirty' ? HotelAPI.housekeepingLabels[room.housekeeping] : labels[room.state];
  }

  function clearFilters() {
    floor.value = '';
    status.value = '';
    if (!date.value) date.value = today;
    render();
  }

  function updateKpis(fullRooms) {
    const total = fullRooms.length;
    const counts = { available: 0, reserved: 0, occupied: 0, dirty: 0, overdue: 0 };
    let dirtyTotal = 0;

    for (const r of fullRooms) {
      if (Object.hasOwn(counts, r.state)) counts[r.state]++;
      if (r.dirty) dirtyTotal++;
    }

    const activeOccupied = counts.occupied + counts.overdue;
    const pct = total ? (activeOccupied * 100) / total : 0;
    const attention = counts.overdue + dirtyTotal;

    const isPast = date.value < today;
    const isFuture = date.value > today;

    get('kpi-occupied-label').textContent = isPast ? 'Đã ở trong ngày' : 'Đang ở';
    get('kpi-occupied-val').textContent = String(activeOccupied);
    get('kpi-occupancy-bar').style.width = Math.min(100, Math.round(pct * 10) / 10) + '%';
    get('kpi-occupied-sub').textContent = formatPct(pct) + ' công suất (' + activeOccupied + '/' + total + ' phòng)';

    get('kpi-available-val').textContent = String(counts.available);
    get('kpi-available-sub').textContent = isFuture
      ? 'Chưa có lịch đặt ngày này'
      : isPast
        ? 'Không ghi nhận lưu trú'
        : 'Sẵn sàng đón khách';

    get('kpi-reserved-val').textContent = String(counts.reserved);
    get('kpi-reserved-sub').textContent = isFuture ? 'Lịch đặt giữ phòng' : 'Khách chờ nhận phòng';

    get('kpi-attention-val').textContent = String(attention);
    get('kpi-attention-sub').textContent = counts.overdue + ' quá giờ · ' + dirtyTotal + ' chưa sẵn sàng';

    const attnIcon = get('kpi-attention-icon');
    const attnCard = get('kpi-attention-card');
    attnIcon.className = 'metric-icon ' + (counts.overdue > 0 ? 'metric-icon--danger' : dirtyTotal > 0 ? 'metric-icon--warm' : 'metric-icon--stone');
    attnCard.classList.toggle('metric-cell--alert', counts.overdue > 0);

    /* Render interactive quick-filter status legend */
    statusChips.replaceChildren();
    const chipItems = [
      { key: '', text: 'Tất cả', count: total, tone: 'neutral' },
      { key: 'occupied', text: isPast ? 'Đã ở' : labels.occupied, count: activeOccupied, tone: 'info' },
      { key: 'available', text: labels.available, count: counts.available, tone: 'ok' },
      { key: 'reserved', text: labels.reserved, count: counts.reserved, tone: 'warn' },
      { key: 'dirty', text: labels.dirty, count: dirtyTotal, tone: 'warm' },
      { key: 'overdue', text: labels.overdue, count: counts.overdue, tone: 'danger' }
    ];

    for (const item of chipItems) {
      const chip = element('button', '', 'schedule-legend-chip schedule-legend-chip--' + item.tone);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', status.value === item.key ? 'true' : 'false');
      chip.append(
        element('span', '', 'schedule-legend-dot'),
        element('span', item.text),
        element('span', String(item.count), 'schedule-legend-count tabular')
      );
      chip.onclick = () => {
        status.value = status.value === item.key && item.key !== '' ? '' : item.key;
        render();
      };
      statusChips.append(chip);
    }
  }

  function makeKv(term, valueNode) {
    const wrap = element('div', '', 'detail-kv');
    wrap.append(element('dt', term));
    const dd = element('dd', '');
    if (typeof valueNode === 'string') dd.textContent = valueNode;
    else dd.append(valueNode);
    wrap.append(dd);
    return wrap;
  }

  function detail(room, triggerEl) {
    dialogTitle.textContent = 'Phòng ' + room.number + ' · ' + label(room);
    if (dialogSubtitle) {
      dialogSubtitle.textContent = 'Tầng ' + room.floor + ' · ' + room.type + ' · Tối đa ' + room.capacity + ' khách';
    }

    dialogBody.replaceChildren();

    /* Structured KV overview */
    const kvGrid = element('dl', '', 'detail-kv-grid');
    const stateBadge = element('span', label(room), 'status-badge status-badge--' + colors[room.state]);
    const hkBadge = element(
      'span',
      HotelAPI.housekeepingLabels[room.housekeeping],
      'status-badge ' + (room.housekeeping !== 'CLEAN' ? 'status-badge--warm' : 'status-badge--ok')
    );

    kvGrid.append(
      makeKv('Trạng thái ngày ' + day(date.value), stateBadge),
      makeKv('Vệ sinh hiện tại', hkBadge),
      makeKv('Giá đêm ' + day(date.value), element('span', money(room.rate), 'tabular')),
      makeKv('Loại phòng & sức chứa', room.type + ' · ' + room.capacity + ' khách')
    );
    dialogBody.append(kvGrid);

    /* Entries list */
    const entriesWrap = element('section', '', 'schedule-dialog-section');
    const headingText = date.value < today
      ? 'Hồ sơ lưu trú ngày ' + day(date.value)
      : 'Hồ sơ đặt phòng & lưu trú (' + room.entries.length + ')';
    entriesWrap.append(element('h3', headingText, 'schedule-dialog-heading'));

    if (!room.entries.length) {
      const emptyBox = element('div', '', 'mode-row');
      emptyBox.append(
        element('span', 'Phòng chưa có lượt đặt', 'mode-label'),
        element('p', 'Không có hồ sơ đặt phòng hoặc lưu trú nào trùng ngày ' + day(date.value) + '.', 'mode-desc')
      );
      entriesWrap.append(emptyBox);
    } else {
      const stack = element('div', '', 'schedule-entry-stack');
      for (const entry of room.entries) {
        const card = element('article', '', 'schedule-entry-card schedule-entry-card--' + entry.state);
        const top = element('div', '', 'schedule-entry-top');
        const guestBlock = element('div', '', 'schedule-entry-guest');
        guestBlock.append(
          element('strong', entry.guest || 'Khách lưu trú'),
          element('span', entry.count + ' khách', 'schedule-entry-sub')
        );

        const codes = [entry.id, entry.stayId].filter(Boolean).join(' · ');
        top.append(guestBlock, element('span', codes, 'schedule-entry-code tabular'));

        const timeRow = element('p', stamp(entry.from) + ' – ' + stamp(entry.until), 'schedule-entry-line tabular');
        const rateRow = element(
          'p',
          'Giá chốt: ' + money(entry.amount) + (entry.unit === 'HOUR' ? '/giờ' : '/đêm'),
          'schedule-entry-line schedule-entry-rate tabular'
        );

        card.append(top, timeRow, rateRow);
        if (entry.state === 'overdue') {
          card.append(
            element('span', 'Quá giờ ' + entry.overdueMinutes + ' phút', 'status-badge status-badge--danger')
          );
        }
        stack.append(card);
      }
      entriesWrap.append(stack);
    }
    dialogBody.append(entriesWrap);

    /* Housekeeping confirmation action (when eligible & permitted) */
    if (
      room.dirty && HotelAPI.quickClean(room) &&
      snapshot.permissions.includes('operate') &&
      !room.entries.some(e => !e.history && e.state !== 'reserved')
    ) {
      const actionBox = element('section', '', 'schedule-dialog-action');
      const errorBox = element('div', '', 'catalog-alert-box');
      errorBox.setAttribute('role', 'alert');

      const copy = element('div', '', 'schedule-dialog-action-copy');
      copy.append(
        element('strong', 'Phòng đang chờ dọn vệ sinh'),
        element('p', 'Xác nhận khi buồng phòng đã hoàn tất vệ sinh để mở lại trạng thái sẵn sàng đón khách.')
      );

      const cleanTrigger = action('Đánh dấu đã dọn sạch', () => {
        errorBox.textContent = '';
        cleanTrigger.hidden = true;
        confirmBox.hidden = false;
        confirmYes.focus();
      }, 'btn-primary');

      const confirmBox = element('div', '', 'confirm-card');
      confirmBox.hidden = true;
      confirmBox.append(
        element('h4', 'Xác nhận dọn phòng ' + room.number, 'stay-confirm-title'),
        element('p', 'Phòng ' + room.number + ' (Tầng ' + room.floor + ' · ' + room.type + ') sẽ chuyển sang trạng thái Sẵn sàng đón khách.', 'stay-confirm-hint')
      );
      const confirmActions = element('div', '', 'dialog-actions');
      const confirmYes = action('Xác nhận đã dọn', async event => {
        const restoreBtn = HotelAPI.ui.setButtonBusy(event.currentTarget, 'Đang cập nhật…');
        errorBox.textContent = '';
        let response;
        try {
          response = await HotelAPI.submit(dialogBody, 'clean', { id: room.id, revision: snapshot.revision });
        } finally {
          restoreBtn();
        }
        if (response.error) {
          errorBox.textContent = response.error.message;
          showToast(response.error.message, 'error');
          if (!actionBox.querySelector('.schedule-reload-btn')) {
            actionBox.append(action('Tải lại', () => location.reload(), 'btn-secondary schedule-reload-btn'));
          }
          return;
        }
        snapshot = response.data;
        drawer.close();
        render();
        showToast('Đã dọn phòng ' + room.number, 'success');
      }, 'btn-primary');
      const confirmNo = action('Quay lại', () => {
        confirmBox.hidden = true;
        cleanTrigger.hidden = false;
        cleanTrigger.focus();
      }, 'btn-secondary');
      confirmActions.append(confirmYes, confirmNo);
      confirmBox.append(confirmActions);

      actionBox.append(copy, errorBox, cleanTrigger, confirmBox);
      dialogBody.append(actionBox);
    }

    drawer.open(triggerEl);
    dialogBody.scrollTop = 0;
  }

  function renderRestricted(message) {
    filtersBox.hidden = true;
    kpiSection.hidden = true;
    summary.textContent = message;
    list.replaceChildren();

    const card = element('section', '', 'surface schedule-empty-state');
    card.append(
      element('h2', 'Lịch phòng chỉ dành cho nhân sự vận hành', 'section-title'),
      element('p', 'Vai trò Khách không có quyền xem sơ đồ phòng toàn khách sạn. Bạn có thể quay về Cổng khách hoặc chuyển sang vai trò nhân sự.', 'schedule-empty-desc')
    );

    const actions = element('div', '', 'schedule-empty-actions');
    actions.append(
      action('Chuyển sang Admin', event => switchRole('Admin', event.currentTarget), 'btn-primary')
    );
    const backLink = element('a', 'Về Tổng quan', 'btn-secondary');
    backLink.href = 'index.html';
    actions.append(backLink);

    card.append(actions);
    list.append(card);
  }

  function render() {
    syncChrome();
    list.replaceChildren();

    const fullView = HotelAPI.schedule(snapshot, { date: date.value });
    if (fullView.error) {
      if (fullView.status === 403) {
        renderRestricted(fullView.error.message);
        return;
      }
      summary.textContent = 'Hãy chọn ngày hợp lệ.';
      kpiSection.hidden = true;
      return;
    }

    filtersBox.hidden = false;
    kpiSection.hidden = false;
    today = fullView.data.today;
    populateSelects(fullView.data.floors);

    const allDayRooms = fullView.data.sections.flatMap(s => s.rooms);
    updateKpis(allDayRooms);

    const view = HotelAPI.schedule(snapshot, {
      date: date.value,
      floor: floor.value,
      status: status.value
    });

    if (view.error) {
      summary.textContent = 'Hãy chọn ngày hợp lệ.';
      return;
    }

    const { sections } = view.data;
    const count = sections.reduce((n, s) => n + s.rooms.length, 0);
    const modeNote = date.value > today
      ? ' · Dự kiến theo lịch đặt'
      : date.value < today
        ? ' · Theo hồ sơ lưu trú hiện có'
        : ' · Trạng thái vận hành hôm nay';

    summary.textContent = day(date.value) + ' · ' + snapshot.role + ' · ' + count + '/' + allDayRooms.length + ' phòng' + modeNote;

    if (!count) {
      const empty = element('section', '', 'surface schedule-empty-state state-panel state-panel--empty');
      const iconWrap = element('span', '', 'state-panel-icon state-panel-icon--empty');
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
      empty.append(
        iconWrap,
        element('h2', 'Không tìm thấy phòng phù hợp', 'section-title'),
        element('p', 'Không có phòng nào khớp với bộ lọc tầng và trạng thái trong ngày ' + day(date.value) + '.', 'schedule-empty-desc state-panel-desc'),
        action('Xóa bộ lọc', clearFilters, 'btn-primary')
      );
      list.append(empty);
      return;
    }

    for (const group of sections) {
      const section = element('section', '', 'surface schedule-floor-section');

      /* Floor Header with concise breakdown */
      const floorHead = element('div', '', 'section-header schedule-floor-header');
      const floorTitleWrap = element('div', '', 'schedule-floor-title-wrap');
      floorTitleWrap.append(
        element('h2', 'Tầng ' + group.floor, 'section-title'),
        element('span', group.rooms.length + ' phòng', 'schedule-floor-count tabular')
      );

      const floorStats = element('div', '', 'schedule-floor-stats');
      const fOccupied = group.rooms.filter(r => r.state === 'occupied' || r.state === 'overdue').length;
      const fAvail = group.rooms.filter(r => r.state === 'available').length;
      const fOverdue = group.rooms.filter(r => r.state === 'overdue').length;
      const statParts = [];
      if (fOccupied) statParts.push(fOccupied + (date.value < today ? ' đã ở' : ' đang ở'));
      if (fAvail) statParts.push(fAvail + ' trống');
      if (fOverdue) statParts.push(fOverdue + ' quá giờ');
      if (statParts.length) {
        floorStats.append(element('span', statParts.join(' · '), 'schedule-floor-summary tabular'));
      }

      floorHead.append(floorTitleWrap, floorStats);

      const grid = element('div', '', 'schedule-floor-grid');
      for (const room of group.rooms) {
        const card = element(
          'button',
          '',
          'schedule-room-item schedule-room-item--' + room.state + ' schedule-card'
        );
        card.type = 'button';
        card.dataset.roomId = room.id;
        card.onclick = () => detail(room, card);

        /* Card Top: Room Number + Semantic Status Badge */
        const heading = element('span', '', 'schedule-room-top');
        heading.append(
          element('strong', 'Phòng ' + room.number, 'schedule-card-number tabular'),
          element('span', label(room), 'status-badge status-badge--' + colors[room.state])
        );

        /* Card Meta: Room Type & Nightly Rate */
        const meta = element('span', '', 'schedule-card-meta');
        meta.append(
          element('span', room.type, 'schedule-card-type'),
          element('span', money(room.rate) + '/đêm', 'schedule-card-rate tabular')
        );

        /* Card Primary Guest / Availability Context */
        const guestWrap = element('span', '', 'schedule-card-body');
        if (room.primary) {
          guestWrap.append(
            element('span', room.primary.guest, 'schedule-card-guest'),
            element('span', shortStamp(room.primary.from) + ' – ' + shortStamp(room.primary.until), 'schedule-card-time tabular')
          );
          if (room.primary.state === 'overdue') {
            guestWrap.append(
              element('span', 'Quá giờ ' + room.primary.overdueMinutes + ' phút', 'schedule-card-alert tabular')
            );
          }
        } else {
          const hint = room.dirty
            ? 'Chưa sẵn sàng bàn giao'
            : date.value > today
              ? 'Trống · Có thể nhận đặt trước'
              : 'Sẵn sàng đón khách · Tối đa ' + room.capacity + ' khách';
          guestWrap.append(element('span', hint, 'schedule-card-empty'));
        }

        card.append(heading, meta, guestWrap);

        /* Optional Card Foot Badges (Dirty secondary state / Multiple entries) */
        const hasSecondaryDirty = room.dirty && room.state !== 'dirty';
        const hasMulti = room.entries.length > 1;
        if (hasSecondaryDirty || hasMulti) {
          const foot = element('span', '', 'schedule-card-tags');
          if (hasSecondaryDirty) {
            foot.append(element('span', HotelAPI.housekeepingLabels[room.housekeeping], 'status-badge status-badge--warm'));
          }
          if (hasMulti) {
            foot.append(element('span', room.entries.length + ' hồ sơ trong ngày', 'schedule-card-multi tabular'));
          }
          card.append(foot);
        }

        grid.append(card);
      }

      section.append(floorHead, grid);
      list.append(section);
    }
  }

  async function switchRole(nextRole, triggerBtn) {
    if (busyRole || !snapshot || snapshot.role === nextRole) {
      setMobileMenu(false);
      return;
    }
    busyRole = true;
    const restoreBtn = HotelAPI.ui.setButtonBusy(triggerBtn);
    try {
      const response = await hotelApi('role', { role: nextRole, revision: snapshot.revision });
      if (response.error) {
        showToast(response.error.message, 'error');
        return;
      }
      if (response.data?.role === 'Buồng phòng') {
        location.replace('buong-phong.html');
        return;
      }
      snapshot = response.data;
      setMobileMenu(false);
      render();
      showToast('Đã chuyển sang vai trò ' + nextRole, 'success');
    } finally {
      restoreBtn();
      busyRole = false;
    }
  }

  document.querySelectorAll('[data-role-btn]').forEach(btn => {
    btn.onclick = () => switchRole(btn.getAttribute('data-role-btn'), btn);
  });
  document.querySelectorAll('[data-switch-housekeeping]').forEach(btn => {
    btn.onclick = () => switchRole('Buồng phòng', btn);
  });

  /* Initial Load */
  const result = await hotelApi();
  HotelAPI.ui.setPageLoading(false);
  if (result.error) {
    summary.textContent = result.error.message;
    HotelAPI.ui.renderError(get('page-error'), {
      title: 'Không thể tải lịch phòng',
      message: result.error.message,
      backHref: 'index.html'
    });
    return;
  }
  if (result.data?.role === 'Buồng phòng') {
    location.replace('buong-phong.html');
    return;
  }

  snapshot = result.data;
  window.watchHotelTime?.(()=>busyRole ? null : snapshot, next=>{
    if (date.value===today) date.value = next.now.slice(0,10);
    snapshot = next;
    render();
  });
  today = snapshot.now.slice(0, 10);
  date.value = new URLSearchParams(location.search).get('date') || today;
  if (!date.value) date.value = today;

  get('today').onclick = () => {
    date.value = today;
    render();
  };
  if (get('prev-date')) {
    get('prev-date').onclick = () => {
      date.value = shiftDate(date.value || today, -1);
      render();
    };
  }
  if (get('next-date')) {
    get('next-date').onclick = () => {
      date.value = shiftDate(date.value || today, 1);
      render();
    };
  }
  get('clear').onclick = clearFilters;
  for (const input of [date, floor, status]) {
    input.onchange = render;
  }

  render();
})();
