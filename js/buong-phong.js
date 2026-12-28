'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const list = byId('rooms'), notice = byId('notice'), demo = byId('demo');
  const kpis = byId('hk-kpis'), filtersWrap = byId('hk-filters');
  const emptyBox = byId('hk-empty'), emptyTitle = byId('hk-empty-title'), emptyDesc = byId('hk-empty-desc'), clearFilterBtn = byId('hk-clear-filter');
  const shell = byId('app-shell'), titleEl = byId('hk-title'), brandSub = byId('brand-sub');
  const roleLabel = byId('hk-role-label'), mobileBadge = byId('mobile-role-badge'), clockMeta = byId('hk-clock-meta');
  const navManager = byId('hk-nav-manager'), navWorker = byId('hk-nav-worker'), brandLink = byId('hk-brand-link');
  const navRooms = byId('hk-nav-rooms'), navReports = byId('hk-nav-reports');
  const listHeading = byId('hk-list-heading'), listSubtitle = byId('hk-list-subtitle');
  const searchWrap = byId('hk-search-wrap'), searchInput = byId('hk-search');
  const confirmDialog = byId('hk-confirm-dialog');

  const priorityOrder = { INSPECTION: 0, DIRTY: 1, CLEANING: 2, MAINTENANCE: 3, CLEAN: 4 };
  const workflowSteps = [
    ['DIRTY', 'Chờ dọn'],
    ['CLEANING', 'Đang dọn'],
    ['INSPECTION', 'Kiểm tra'],
    ['CLEAN', 'Sạch']
  ];
  const stepIndex = { DIRTY: 0, CLEANING: 1, INSPECTION: 2, CLEAN: 3 };
  const kpiIconPaths = {
    primary: [['path', { d: 'M9 11l3 3L22 4' }], ['path', { d: 'M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' }]],
    warm: [['circle', { cx: '12', cy: '12', r: '10' }], ['polyline', { points: '12 6 12 12 16 14' }]],
    info: [['path', { d: 'M3 20h18' }], ['path', { d: 'M5 16l4-7 7 4-3 6' }], ['path', { d: 'M13 11l5-9' }]],
    ok: [['path', { d: 'M22 11.08V12a10 10 0 1 1-5.93-9.14' }], ['path', { d: 'm9 11 3 3L22 4' }]]
  };

  let data, busy = false, activeFilter = 'ALL', searchQuery = '';
  let closeMobileMenu = () => {};

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function makeSvg(paths) {
    if (typeof document.createElementNS !== 'function') return null;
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
    for (const [tag, attrs] of paths) {
      const node = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      svg.appendChild(node);
    }
    return svg;
  }

  function setupMobileDrawer() {
    const openBtn = byId('mobile-menu-open');
    const closeBtn = byId('mobile-menu-close');
    const rail = byId('sidebar-rail');
    const backdrop = byId('rail-backdrop');
    if (!openBtn || !rail || !rail.classList) return;
    const setOpen = open => {
      rail.classList.toggle('is-open', open);
      if (backdrop?.classList) backdrop.classList.toggle('is-open', open);
      openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    closeMobileMenu = () => setOpen(false);
    openBtn.onclick = () => setOpen(true);
    if (closeBtn) closeBtn.onclick = () => setOpen(false);
    if (backdrop) backdrop.onclick = () => setOpen(false);
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('keydown', ev => {
        if (ev.key === 'Escape' && rail.classList.contains('is-open')) setOpen(false);
      });
    }
  }

  function askConfirm({ title, summary, desc, confirmLabel, danger = false, fallbackText, onAccept }) {
    if (!confirmDialog || typeof confirmDialog.showModal !== 'function') {
      if (confirm(fallbackText)) onAccept();
      return;
    }
    const titleNode = byId('hk-confirm-title');
    const summaryNode = byId('hk-confirm-summary');
    const descNode = byId('hk-confirm-desc');
    const yesBtn = byId('hk-confirm-yes');
    const noBtn = byId('hk-confirm-no');
    const closeBtn = byId('hk-confirm-close');
    if (titleNode) titleNode.textContent = title;
    if (summaryNode) summaryNode.textContent = summary;
    if (descNode) descNode.textContent = desc;
    if (yesBtn) {
      yesBtn.textContent = confirmLabel;
      yesBtn.className = danger ? 'btn-danger' : 'btn-primary';
    }
    const close = () => {
      if (confirmDialog.open) confirmDialog.close();
    };
    if (noBtn) noBtn.onclick = close;
    if (closeBtn) closeBtn.onclick = close;
    confirmDialog.onclick = ev => {
      if (ev.target === confirmDialog) close();
    };
    if (yesBtn) {
      yesBtn.onclick = () => {
        close();
        onAccept();
      };
    }
    confirmDialog.showModal();
    yesBtn?.focus?.();
  }

  function renderKpis(allRooms, manager) {
    if (!kpis) return;
    kpis.replaceChildren();
    const count = state => allRooms.filter(r => r.housekeeping === state).length;
    const dirty = count('DIRTY'), cleaning = count('CLEANING'), inspection = count('INSPECTION');
    const clean = count('CLEAN'), maintenance = count('MAINTENANCE');

    const cards = manager
      ? [
          { label: 'Chờ duyệt sạch', value: inspection, delta: inspection ? 'Cần duyệt sạch ngay' : 'Không có phòng chờ duyệt', tone: inspection ? 'primary' : 'stone', icon: 'primary' },
          { label: 'Chờ dọn', value: dirty, delta: dirty ? 'Cần giao nhân viên' : 'Đã giao hết', tone: 'warm', icon: 'warm' },
          { label: 'Đang dọn', value: cleaning, delta: 'Nhân viên đang thực hiện', tone: 'info', icon: 'info' },
          { label: 'Sẵn sàng (Sạch)', value: clean, delta: maintenance ? maintenance + ' phòng đang bảo trì' : 'Không có phòng bảo trì', tone: 'ok', icon: 'ok' }
        ]
      : [
          { label: 'Phòng được giao', value: allRooms.length, delta: allRooms.length ? 'Trong ca làm việc của bạn' : 'Chưa có phân công mới', tone: 'primary', icon: 'primary' },
          { label: 'Chờ bắt đầu', value: dirty, delta: dirty ? 'Bấm Bắt đầu dọn khi vào phòng' : 'Đã bắt đầu hết', tone: 'warm', icon: 'warm' },
          { label: 'Đang dọn', value: cleaning, delta: cleaning ? 'Bấm Gửi kiểm tra khi hoàn tất' : 'Không có phòng đang dọn', tone: 'info', icon: 'info' },
          { label: 'Chờ lễ tân duyệt', value: inspection, delta: inspection ? 'Đã hoàn thành phần dọn' : 'Chưa có phòng chờ duyệt', tone: 'ok', icon: 'ok' }
        ];

    for (const c of cards) {
      const cell = element('div', '', 'metric-cell' + (c.tone === 'primary' ? ' metric-cell--primary' : ''));
      const top = element('div', '', 'metric-top');
      top.append(element('span', c.label, 'metric-label'));
      const svg = makeSvg(kpiIconPaths[c.icon]);
      if (svg) {
        const iconTone = c.tone === 'primary' ? 'accent' : c.tone;
        const iconWrap = element('span', '', 'metric-icon metric-icon--' + iconTone);
        iconWrap.append(svg);
        top.append(iconWrap);
      }
      cell.append(
        top,
        element('span', String(c.value), 'metric-value tabular'),
        element('span', c.delta, 'metric-delta')
      );
      kpis.append(cell);
    }
  }

  function renderFilters(allRooms, manager) {
    if (!filtersWrap) return;
    filtersWrap.replaceChildren();
    const options = manager
      ? [
          ['ALL', 'Tất cả'],
          ['INSPECTION', 'Cần duyệt'],
          ['DIRTY', 'Chờ dọn'],
          ['CLEANING', 'Đang dọn'],
          ['MAINTENANCE', 'Bảo trì'],
          ['CLEAN', 'Sạch']
        ]
      : [
          ['ALL', 'Tất cả'],
          ['DIRTY', 'Chờ dọn'],
          ['CLEANING', 'Đang dọn'],
          ['INSPECTION', 'Chờ duyệt']
        ];
    if (!options.some(([key]) => key === activeFilter)) activeFilter = 'ALL';

    for (const [key, label] of options) {
      const n = key === 'ALL' ? allRooms.length : allRooms.filter(r => r.housekeeping === key).length;
      const chip = element('button', label + ' (' + n + ')', 'hk-filter-chip' + (activeFilter === key ? ' is-active' : ''));
      chip.setAttribute('type', 'button');
      chip.setAttribute('aria-pressed', activeFilter === key ? 'true' : 'false');
      chip.onclick = () => {
        activeFilter = key;
        render(data);
      };
      filtersWrap.append(chip);
    }
  }

  function renderWorkflowStepper(state) {
    if (state === 'MAINTENANCE') {
      const pill = element('div', 'Phòng đang tạm ngưng khai thác để bảo trì kỹ thuật', 'hk-maintenance-note');
      return pill;
    }
    const current = stepIndex[state] ?? 0;
    const track = element('ol', '', 'hk-stepper');
    track.setAttribute('aria-label', 'Tiến trình dọn phòng');
    for (let i = 0; i < workflowSteps.length; i++) {
      const cls = 'hk-step' + (i < current ? ' is-done' : i === current ? ' is-current' : '');
      const item = element('li', '', cls);
      item.append(element('span', '', 'hk-step-dot'), element('span', workflowSteps[i][1], 'hk-step-label'));
      track.append(item);
    }
    return track;
  }

  async function send(action = 'snapshot', body = {}, opts = {}) {
    if (busy) return;
    busy = true;
    list.inert = true;
    const restoreBtn = HotelAPI.ui?.setButtonBusy ? HotelAPI.ui.setButtonBusy(opts.triggerBtn, opts.loadingText) : () => {};
    notice.textContent = 'Đang cập nhật…';
    try {
      const response = await hotelApi(action, { ...body, revision: data?.revision });
      HotelAPI.ui?.setPageLoading?.(false);
      if (response.error) {
        notice.textContent = response.error.message;
        HotelAPI.ui?.toast?.(byId('toast'), response.error.message, 'error');
        if (!data && byId('page-error') && HotelAPI.ui?.renderError) {
          HotelAPI.ui.renderError(byId('page-error'), {
            title: 'Không thể tải danh sách buồng phòng',
            message: response.error.message,
            onRetry: () => send('snapshot')
          });
        }
      } else {
        const errWrap = byId('page-error');
        if (errWrap) errWrap.hidden = true;
        render(response.data);
        if (opts.successMessage) {
          HotelAPI.ui?.toast?.(byId('toast'), opts.successMessage, 'success');
        }
      }
    } finally {
      restoreBtn();
      list.inert = false;
      busy = false;
    }
  }

  function render(next) {
    data = next;
    const manager = data.permissions.includes('manageHousekeeping');
    if (!manager && !data.permissions.includes('housekeeping')) return location.replace('index.html');

    byId('home').hidden = !manager;
    demo.hidden = !!window.HOTEL_API_URL;
    demo.textContent = manager ? 'Demo nhân viên buong01' : 'Demo quản trị';
    demo.onclick = () => {
      closeMobileMenu();
      activeFilter = 'ALL';
      searchQuery = '';
      if (searchInput) searchInput.value = '';
      const nextRole = manager ? 'Buồng phòng' : 'Admin';
      return send('role', { role: nextRole }, {
        triggerBtn: demo,
        loadingText: 'Đang chuyển…',
        successMessage: 'Đã chuyển sang vai trò ' + nextRole
      });
    };

    if (shell) shell.setAttribute('data-hk-role', manager ? 'manager' : 'worker');
    if (navManager) navManager.hidden = !manager;
    if (navWorker) navWorker.hidden = manager;
    if (navRooms) navRooms.hidden = !data.permissions.includes('rooms');
    if (navReports) navReports.hidden = !data.permissions.includes('reports');
    if (searchWrap) searchWrap.hidden = !manager;
    if (brandLink) brandLink.setAttribute('href', manager ? 'index.html' : 'buong-phong.html');
    if (titleEl) titleEl.textContent = manager ? 'Điều phối buồng phòng' : 'Công việc buồng phòng của bạn';
    if (brandSub) brandSub.textContent = manager ? 'Điều phối buồng phòng' : 'Nhân viên Buồng phòng';
    if (roleLabel) roleLabel.textContent = data.role || (manager ? 'Quản lý' : 'Buồng phòng');
    if (mobileBadge) mobileBadge.textContent = data.role || (manager ? 'Quản lý' : 'Buồng phòng');
    if (clockMeta && data.now) {
      const hhmm = data.now.slice(11, 16);
      const ddmm = data.now.slice(8, 10) + '/' + data.now.slice(5, 7);
      clockMeta.textContent = hhmm + ' · ' + ddmm;
    }
    HotelAPI.ui?.syncAccountChrome?.(data);
    if (listHeading) listHeading.textContent = manager ? 'Danh sách phòng không có khách đang ở' : 'Phòng được giao trong ca';
    if (listSubtitle) {
      listSubtitle.textContent = manager
        ? 'Giao dọn, duyệt phòng sạch và chuyển bảo trì nhanh chóng.'
        : 'Cập nhật trạng thái từng bước: Chờ dọn → Đang dọn → Gửi kiểm tra.';
    }

    list.replaceChildren();
    const occupied = new Set(data.reservations?.filter(r => r.status === 'CHECKED_IN').map(r => r.room_id));
    const todayIso = data.now ? data.now.slice(0, 10) : '';
    const arrivingByRoom = new Map();
    if (manager && data.reservations) {
      for (const r of data.reservations) {
        if (r.status === 'CONFIRMED' && r.start_at?.startsWith(todayIso)) {
          const prev = arrivingByRoom.get(r.room_id);
          if (!prev || r.start_at < prev.start_at) arrivingByRoom.set(r.room_id, r);
        }
      }
    }
    const roomTypes = new Map((data.room_types || []).map(t => [t.id, t]));

    const allRooms = data.rooms.filter(r => !occupied.has(r.id));
    allRooms.sort((a, b) => {
      const diff = (priorityOrder[a.housekeeping] ?? 9) - (priorityOrder[b.housekeeping] ?? 9);
      return diff !== 0 ? diff : String(a.number).localeCompare(String(b.number), 'vi', { numeric: true });
    });

    renderKpis(allRooms, manager);
    renderFilters(allRooms, manager);

    const q = manager ? searchQuery.trim().toLowerCase() : '';
    const rooms = allRooms.filter(r => {
      if (activeFilter !== 'ALL' && r.housekeeping !== activeFilter) return false;
      if (!q) return true;
      const rt = roomTypes.get(r.room_type_id);
      return ['phòng ' + r.number, r.number, 'tầng ' + r.floor, r.assignee || '', rt?.name || '']
        .join(' ').toLowerCase().includes(q);
    });

    notice.textContent = manager
      ? (data.workers.length ? 'Chỉ hiển thị phòng không có khách đang ở.' : 'Chưa có tài khoản Buồng phòng để giao việc.')
      : (allRooms.length ? 'Phòng được giao cho bạn' : 'Bạn chưa có phòng được giao.');

    if (emptyBox) {
      emptyBox.hidden = rooms.length > 0;
      if (!emptyBox.hidden) {
        const hasFilter = activeFilter !== 'ALL' || Boolean(q);
        if (emptyTitle) emptyTitle.textContent = hasFilter
          ? 'Không tìm thấy phòng phù hợp'
          : (manager ? 'Không có phòng trống cần xử lý' : 'Chưa có phòng được giao');
        if (emptyDesc) emptyDesc.textContent = hasFilter
          ? 'Chọn trạng thái khác hoặc xóa bộ lọc để xem toàn bộ danh sách phòng.'
          : (manager ? 'Tất cả phòng hiện đang có khách lưu trú.' : 'Khi lễ tân hoặc quản trị giao phòng, danh sách sẽ hiển thị tại đây.');
        if (clearFilterBtn) {
          clearFilterBtn.hidden = !hasFilter;
          clearFilterBtn.onclick = () => {
            activeFilter = 'ALL';
            searchQuery = '';
            if (searchInput) searchInput.value = '';
            render(data);
          };
        }
      }
    }

    const opHints = {
      assign: 'Phòng sẽ chuyển sang trạng thái Chờ dọn và xuất hiện ngay trên danh sách của nhân viên được giao.',
      approve: 'Phòng sẽ chuyển sang trạng thái Sạch và sẵn sàng đón khách hoặc chuyển phòng.',
      redo: 'Phòng sẽ quay lại trạng thái Chờ dọn để nhân viên hiện tại vệ sinh bổ sung.',
      maintenance: 'Phòng sẽ tạm khóa đặt mới và nhận khách cho đến khi xác nhận đã sửa xong.',
      repairDone: 'Phòng hoàn tất bảo trì và chuyển về Chờ dọn để vệ sinh trước khi đón khách.',
      start: 'Cập nhật trạng thái phòng sang Đang dọn để lễ tân theo dõi tiến độ.',
      finish: 'Gửi phòng sang Chờ kiểm tra để quản lý hoặc lễ tân duyệt sạch.'
    };

    for (const room of rooms) {
      const state = room.housekeeping;
      const row = document.createElement('article');
      row.className = 'surface hk-room-card';
      row.setAttribute('data-hk-state', state);
      const title = 'Phòng ' + room.number;
      const rt = roomTypes.get(room.room_type_id);
      const arrival = arrivingByRoom.get(room.id);

      const info = element('div', '', 'hk-room-info');
      const head = element('div', '', 'hk-room-head');
      const headCopy = element('div', '', 'hk-room-head-copy');
      headCopy.append(element('strong', title + ' · Tầng ' + room.floor, 'hk-room-title tabular'));
      if (rt) headCopy.append(element('span', rt.name, 'hk-room-type'));
      head.append(headCopy);
      if (arrival) {
        const badgeText = 'Khách đến ' + arrival.start_at.slice(11, 16);
        head.append(element('span', badgeText, 'status-badge status-badge--warn tabular'));
      }
      info.append(
        head,
        element('p', HotelAPI.housekeepingLabels[state] + (room.assignee ? ' · ' + room.assignee : ''), 'hk-room-status'),
        renderWorkflowStepper(state)
      );
      if (!manager && state === 'INSPECTION') {
        info.append(element('small', 'Đã gửi lễ tân hoặc quản trị xác nhận sạch.', 'hk-room-hint'));
      }
      if (room.updated_at) {
        info.append(element('small', 'Cập nhật ' + room.updated_at.slice(11, 16) + ' · ' + room.updated_at.slice(0, 10), 'hk-room-meta tabular'));
      }

      const actions = document.createElement('nav');
      actions.className = 'hk-room-actions';
      actions.setAttribute('aria-label', title);

      function button(op, label, select, variant = 'btn-secondary') {
        const btn = element('button', label, variant);
        btn.setAttribute('type', 'button');
        btn.onclick = () => {
          const assignee = select?.value;
          const summary = title + ' · ' + label + (assignee ? ' cho ' + assignee : '');
          askConfirm({
            title: label + ' · ' + title,
            summary,
            desc: opHints[op] || 'Xác nhận cập nhật trạng thái buồng phòng.',
            confirmLabel: label,
            danger: op === 'maintenance' || op === 'redo',
            fallbackText: summary + '?',
            onAccept: () => send(manager ? 'manageRoom' : 'roomWork', { id: room.id, op, assignee }, {
              triggerBtn: btn,
              loadingText: 'Đang cập nhật…',
              successMessage: summary
            })
          });
        };
        actions.append(btn);
      }

      if (manager) {
        const workers = data.workers.filter(name => name !== room.assignee);
        if (workers.length && ['CLEAN', 'DIRTY', 'CLEANING'].includes(state)) {
          const select = document.createElement('select');
          select.className = 'form-control hk-worker-select';
          select.setAttribute('aria-label', 'Nhân viên nhận ' + title);
          for (const name of workers) select.add(new Option(name, name));
          actions.append(select);
          button('assign', room.assignee ? 'Giao lại' : 'Giao dọn', select, state === 'DIRTY' ? 'btn-primary' : 'btn-secondary');
        }
        if (state === 'INSPECTION') {
          button('approve', 'Xác nhận sạch', undefined, 'btn-primary');
          button('redo', 'Yêu cầu dọn lại', undefined, 'btn-secondary');
        }
        if (state === 'MAINTENANCE') button('repairDone', 'Đã sửa xong, chờ dọn', undefined, 'btn-primary');
        else button('maintenance', 'Chuyển bảo trì', undefined, 'btn-subtle');
      } else if (state !== 'INSPECTION') {
        if (state === 'DIRTY') button('start', 'Bắt đầu dọn', undefined, 'btn-primary');
        if (state === 'CLEANING') button('finish', 'Gửi kiểm tra', undefined, 'btn-primary');
        button('maintenance', 'Báo bảo trì', undefined, 'btn-subtle');
      }

      row.append(info, actions);
      list.append(row);
    }
  }

  setupMobileDrawer();
  if (searchInput) {
    searchInput.oninput = () => {
      searchQuery = searchInput.value || '';
      if (data) render(data);
    };
  }
  byId('reload').onclick = () => send('snapshot', {}, {
    triggerBtn: byId('reload'),
    loadingText: 'Đang tải…',
    successMessage: 'Đã làm mới danh sách buồng phòng'
  });
  send();
  window.watchHotelTime?.(() => data, next => {
    if (!busy && next.revision !== data.revision) render(next);
  });
})();
