(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const dialog = $('record-dialog');
  const previewDialog = $('invoice-preview-dialog');
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });

  const money = n => (Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('vi-VN') + ' ₫';
  const day = iso => iso.slice(0, 10).split('-').reverse().join('/');
  const date = iso => day(iso) + ' ' + iso.slice(11, 16);
  const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

  const units = { NIGHT: 'đêm', DAY: 'ngày', HOUR: 'giờ' };
  const methods = { CASH: 'Tiền mặt', CARD: 'Thẻ', TRANSFER: 'Chuyển khoản' };
  const states = {
    CONFIRMED: 'Chờ nhận phòng',
    CHECKED_IN: 'Đang ở',
    CHECKED_OUT: 'Đã trả phòng',
    NO_SHOW: 'Khách không đến', CANCELLED: 'Đã hủy'
  };
  const stateTones = {
    CONFIRMED: 'warn',
    CHECKED_IN: 'info',
    CHECKED_OUT: 'ok',
    NO_SHOW: 'warm', CANCELLED: 'neutral'
  };
  const paymentStates = {
    SUCCEEDED: 'Thành công',
    PENDING: 'Đang chờ',
    FAILED: 'Thất bại'
  };
  const paymentTones = {
    SUCCEEDED: 'ok',
    PENDING: 'warn',
    FAILED: 'danger'
  };
  const roleDesc = {
    Admin: 'Quyền quản trị đầy đủ: theo dõi folio, thu tiền, đối soát công nợ và lập, in hóa đơn VAT',
    'Lễ tân': 'Quyền lễ tân: xem folio, thu tiền cọc/thanh toán và in hóa đơn VAT đã phát hành',
    'Kế toán': 'Quyền kế toán: thu tiền, đối soát công nợ, lập và in hóa đơn VAT bất biến',
    'Khách': 'Cổng khách chỉ xem thông tin đặt phòng cá nhân tại Tổng quan'
  };

  let data;
  let rows = [];
  let busy = false;
  let timer;
  let activeFolioId = null;
  let activeInvoiceForPrint = null;

  const can = permission => Boolean(data && data.permissions.includes(permission));

  function newRequestId() {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      return 'pay-' + Array.from(crypto.getRandomValues(new Uint32Array(4)), v => v.toString(16)).join('-');
    }
    return 'pay-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function vndToWords(amount) {
    const n = Math.round(Math.abs(Number(amount) || 0));
    if (n === 0) return 'Không đồng';
    const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
    const scales = ['', ' nghìn', ' triệu', ' tỷ', ' nghìn tỷ'];

    function readTriple(num, full) {
      const h = Math.floor(num / 100);
      const t = Math.floor((num % 100) / 10);
      const u = num % 10;
      const parts = [];
      if (h > 0 || full) {
        parts.push(digits[h] + ' trăm');
        if (t === 0 && u > 0) parts.push('linh');
      }
      if (t > 1) {
        parts.push(digits[t] + ' mươi');
        if (u === 1) parts.push('mốt');
        else if (u === 4) parts.push('tư');
        else if (u === 5) parts.push('lăm');
        else if (u > 0) parts.push(digits[u]);
      } else if (t === 1) {
        parts.push('mười');
        if (u === 5) parts.push('lăm');
        else if (u > 0) parts.push(digits[u]);
      } else if (u > 0) {
        parts.push(digits[u]);
      }
      return parts.join(' ');
    }

    const groups = [];
    let rem = n;
    while (rem > 0) {
      groups.push(rem % 1000);
      rem = Math.floor(rem / 1000);
    }

    const out = [];
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i] === 0) continue;
      const full = i < groups.length - 1;
      out.push(readTriple(groups[i], full) + (scales[i] || ''));
    }
    const text = out.join(' ').replace(/\s+/g, ' ').trim();
    return text.charAt(0).toUpperCase() + text.slice(1) + ' đồng';
  }

  const drawer = HotelAPI.ui.bindDrawer(dialog, $('close'), $('toast'));
  const previewDrawer = HotelAPI.ui.bindDrawer(previewDialog, $('a4-preview-close'), $('toast'));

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
    if ($('billing-vat-pill')) $('billing-vat-pill').textContent = 'Giá đã gồm VAT ' + (data.hotel?.vat_percent ?? 10) + '%';
    HotelAPI.ui?.syncAccountChrome?.(data);

    document.querySelectorAll('[data-nav-permission]').forEach(el => {
      el.hidden = !can(el.dataset.navPermission);
    });
    document.querySelectorAll('[data-nav-group]').forEach(group => {
      const items = [...group.querySelectorAll('[data-nav-permission]')];
      group.hidden = items.length === 0 || items.every(item => item.hidden);
    });
    document.querySelectorAll('[data-role-btn]').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.roleBtn === data.role));
    });
  }

  function renderRestricted() {
    const box = $('restricted-view');
    box.hidden = false;
    box.innerHTML = `
      <section class="surface schedule-empty-state">
        <h2 class="section-title">Phân hệ Thanh toán &amp; Hóa đơn VAT dành cho nhân sự nội bộ</h2>
        <p class="schedule-empty-desc">
          Vai trò <strong>${esc(data.role)}</strong> không có quyền truy cập công nợ toàn khách sạn hoặc lập hóa đơn VAT.
          Chuyển sang vai trò Kế toán để đối soát &amp; lập hóa đơn, hoặc quay về Tổng quan.
        </p>
        <div class="schedule-empty-actions">
          <button type="button" class="btn-primary" id="switch-accountant">Chuyển sang Kế toán</button>
          <a href="index.html" class="btn-secondary">Về Tổng quan</a>
        </div>
      </section>`;
    $('switch-accountant').onclick = () => run('role', { role: 'Kế toán' }, 'Đã chuyển sang vai trò Kế toán', null, $('switch-accountant'), 'Đang chuyển…');
  }

  function balance(f) {
    return f.balance < 0 ? 'Thu dư ' + money(-f.balance) : f.balance > 0 ? 'Còn nợ ' + money(f.balance) : 'Đã đủ · 0 ₫';
  }

  function balanceBadge(f, r) {
    if (f.balance < 0) {
      return `<span class="status-badge status-badge--info tabular">Thu dư ${money(-f.balance)}</span>`;
    }
    if (f.balance > 0) {
      return `<span class="status-badge status-badge--warm tabular">Còn nợ ${money(f.balance)}</span>`;
    }
    if (['CANCELLED','NO_SHOW'].includes(r.status)) {
      return `<span class="status-badge status-badge--neutral tabular">0 ₫ · ${states[r.status]}</span>`;
    }
    return `<span class="status-badge status-badge--ok tabular">Đã đủ · 0 ₫</span>`;
  }

  function invoiceCellHtml(row) {
    const { invoice, draft, ready } = row;
    if (invoice) {
      return `
        <div class="billing-invoice-cell">
          <span class="status-badge status-badge--ok tabular">${esc(invoice.id)}</span>
          <span class="booking-cell-sub">Đã phát hành</span>
        </div>`;
    }
    if (ready) {
      return `
        <div class="billing-invoice-cell">
          <span class="status-badge status-badge--warn">Chờ lập VAT</span>
          <span class="booking-cell-sub">${draft ? 'Từ nháp ' + esc(draft.id) : 'Sẵn sàng lập'}</span>
        </div>`;
    }
    if (draft) {
      return `
        <div class="billing-invoice-cell">
          <span class="status-badge status-badge--neutral tabular">Nháp ${esc(draft.id)}</span>
          <span class="booking-cell-sub">Chờ trả phòng</span>
        </div>`;
    }
    return `<span class="billing-muted-dash">—</span>`;
  }

  function countsByStatus() {
    return {
      all: rows.length,
      due: rows.filter(x => x.f.balance > 0).length,
      paid: rows.filter(x => x.f.balance === 0 && !['CANCELLED','NO_SHOW'].includes(x.r.status)).length,
      credit: rows.filter(x => x.f.balance < 0).length,
      ready: rows.filter(x => x.ready).length,
      issued: rows.filter(x => Boolean(x.invoice)).length
    };
  }

  function renderMetrics() {
    const totalAmount = rows.reduce((s, { f }) => s + f.total, 0);
    const paidAmount = rows.reduce((s, { f }) => s + f.paid_amount, 0);
    const dueAmount = rows.reduce((s, { f }) => s + Math.max(f.balance, 0), 0);
    const creditAmount = rows.reduce((s, { f }) => s + Math.max(-f.balance, 0), 0);
    const collectedPct = totalAmount > 0 ? Math.min(100, Math.round((paidAmount * 1000) / totalAmount) / 10) : 0;
    const c = countsByStatus();
    const succeededCount = data.payments.filter(p => p.status === 'SUCCEEDED').length;
    const currentFilter = $('status').value;

    const cards = [
      {
        key: '',
        label: 'Tổng phát sinh',
        value: money(totalAmount),
        delta: `Đã thu ${collectedPct.toLocaleString('vi-VN')}% · ${c.all} hồ sơ`,
        tone: 'primary',
        iconTone: 'accent',
        barPct: collectedPct,
        icon: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M13 16H8"/>'
      },
      {
        key: 'paid',
        label: 'Thực thu sau hoàn',
        value: money(paidAmount),
        delta: `${succeededCount} giao dịch hợp lệ · ${c.paid} đủ tiền`,
        tone: 'default',
        iconTone: 'ok',
        icon: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>'
      },
      {
        key: 'due',
        label: 'Công nợ cần thu',
        value: money(dueAmount),
        delta: c.due ? `${c.due} hồ sơ còn số dư cần thu` : 'Không có công nợ tồn đọng',
        tone: dueAmount > 0 ? 'alert' : 'default',
        iconTone: dueAmount > 0 ? 'warm' : 'stone',
        icon: '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>'
      },
      {
        key: creditAmount > 0 ? 'credit' : c.ready > 0 ? 'ready' : 'issued',
        label: 'Thu dư & Hóa đơn',
        value: money(creditAmount),
        delta: `${c.credit} thu dư · ${c.ready} chờ VAT · ${c.issued} đã lập`,
        tone: 'default',
        iconTone: 'stone',
        icon: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>'
      }
    ];

    $('metrics').innerHTML = cards.map(card => {
      const pressed = currentFilter === card.key && (card.key !== '' || currentFilter === '');
      const cls = [
        'metric-cell',
        'billing-kpi-btn',
        card.tone === 'primary' ? 'metric-cell--primary' : '',
        card.tone === 'alert' ? 'billing-kpi--due' : ''
      ].filter(Boolean).join(' ');
      return `
        <button type="button" class="${cls}" data-kpi-filter="${card.key}" aria-pressed="${pressed}">
          <div class="metric-top">
            <span class="metric-label">${card.label}</span>
            <span class="metric-icon metric-icon--${card.iconTone}" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${card.icon}</svg>
            </span>
          </div>
          <strong class="metric-value billing-kpi-value tabular">${card.value}</strong>
          ${card.barPct !== undefined ? `<div class="metric-bar" aria-hidden="true"><span style="width:${card.barPct}%"></span></div>` : ''}
          <span class="metric-delta ${card.tone === 'primary' ? 'metric-delta--up' : ''}">${card.delta}</span>
        </button>`;
    }).join('');

    $('metrics').querySelectorAll('[data-kpi-filter]').forEach(btn => {
      btn.onclick = () => {
        const next = btn.dataset.kpiFilter;
        $('status').value = $('status').value === next ? '' : next;
        filter();
      };
    });
  }

  function renderChips() {
    const c = countsByStatus();
    const active = $('status').value;
    const defs = [
      { value: '', label: 'Tất cả', count: c.all, dot: 'all' },
      { value: 'due', label: 'Còn nợ', count: c.due, dot: 'warm' },
      { value: 'paid', label: 'Đã đủ tiền', count: c.paid, dot: 'ok' },
      { value: 'credit', label: 'Thu dư', count: c.credit, dot: 'info' },
      { value: 'ready', label: 'Chờ lập VAT', count: c.ready, dot: 'warn' },
      { value: 'issued', label: 'Đã lập VAT', count: c.issued, dot: 'accent' }
    ];
    $('billing-status-chips').innerHTML = defs.map(d => `
      <button type="button" class="schedule-chip billing-chip ${active === d.value ? 'is-active' : ''}" data-chip-status="${d.value}" aria-pressed="${active === d.value}">
        <span class="billing-chip-dot billing-chip-dot--${d.dot}" aria-hidden="true"></span>
        <span>${d.label}</span>
        <span class="billing-chip-count tabular">${d.count}</span>
      </button>`).join('');

    $('billing-status-chips').querySelectorAll('[data-chip-status]').forEach(btn => {
      btn.onclick = () => {
        $('status').value = btn.dataset.chipStatus;
        filter();
      };
    });
  }

  function render() {
    syncChrome();
    const allowed = can('billing');
    $('shift').hidden = !allowed;
    $('shift').textContent = currentShift() ? 'Đối soát ' + currentShift().id : 'Mở ca';
    $('desk').hidden = !allowed;
    $('debt').hidden = !allowed;
    if ($('stay-link')) $('stay-link').hidden = !can('stay');
    rows = [];

    if (!allowed) {
      dialog.close();
      previewDialog.close();
      $('search').value = '';
      $('status').value = '';
      $('dialog-title').textContent = '';
      $('dialog-subtitle').textContent = '';
      $('records').replaceChildren();
      $('metrics').replaceChildren();
      $('dialog-body').replaceChildren();
      $('summary').textContent = 'Vai trò hiện tại không có quyền quản lý thanh toán.';
      renderRestricted();
      return;
    }

    $('restricted-view').hidden = true;
    $('restricted-view').replaceChildren();

    rows = data.folios.map(f => {
      const r = data.reservations.find(x => x.id === f.reservation_id);
      const g = data.guests.find(x => x.id === r.guest_id);
      const rm = data.rooms.find(x => x.id === r.room_id);
      const invoice = data.invoices.find(i => i.folio_id === f.id && i.status === 'ISSUED');
      const draft = data.invoices.find(i => i.folio_id === f.id && i.status === 'DRAFT');
      const payments = data.payments.filter(p => p.folio_id === f.id);
      return {
        f,
        r,
        guest: g.name,
        phone: g.phone,
        room: rm.number,
        invoice,
        draft,
        payments,
        ready: r.status === 'CHECKED_OUT' && !invoice
      };
    });

    const c = countsByStatus();
    const vatPct = data.hotel?.vat_percent ?? 10;
    const summaryParts = [
      `Giá đã gồm VAT ${vatPct}%`,
      c.due ? `${c.due} hồ sơ còn công nợ` : 'Không còn công nợ chưa thu',
      c.ready ? `${c.ready} hồ sơ chờ lập hóa đơn VAT` : `${c.issued} hóa đơn VAT đã phát hành`
    ];
    $('summary').textContent = summaryParts.join(' · ') + '.';

    const debtBtnLabel = $('debt').querySelector('span');
    if (debtBtnLabel) {
      debtBtnLabel.textContent = c.due ? `Xem ${c.due} khoản cần thu` : 'Xem khoản cần thu';
    }

    renderShiftBanner();
    renderMetrics();
    renderChips();
    filter();
  }

  function renderShiftBanner() {
    const banner = $('shift-banner');
    if (!banner) return;
    if (!can('billing')) {
      banner.hidden = true;
      banner.replaceChildren();
      return;
    }
    const s = currentShift();
    const closedCount = (data.shifts || []).filter(x => x.status === 'CLOSED').length;
    banner.hidden = false;

    if (s) {
      const receipts = data.payments.filter(p => p.shift_id === s.id && p.status === 'SUCCEEDED');
      banner.className = 'surface billing-shift-banner billing-shift-banner--open';
      banner.innerHTML = `
        <div class="billing-shift-banner-main">
          <div class="billing-shift-banner-head">
            <span class="status-badge status-badge--ok">Ca đang mở · ${esc(s.id)}</span>
            <span class="billing-shift-banner-meta tabular">Mở lúc ${date(s.opened_at)} · ${esc(s.opened_by)} · ${receipts.length} giao dịch</span>
          </div>
          <div class="billing-shift-banner-kpis tabular">
            <span>Tiền mặt <strong>${money(s.expected.CASH)}</strong></span>
            <span>Chuyển khoản <strong>${money(s.expected.TRANSFER)}</strong></span>
            <span>Thẻ <strong>${money(s.expected.CARD)}</strong></span>
          </div>
        </div>
        <div class="billing-shift-banner-actions">
          <button type="button" class="btn-secondary stay-btn-sm" id="shift-banner-btn">Đối soát &amp; Bàn giao ca</button>
        </div>`;
    } else if (closedCount > 0) {
      const last = (data.shifts || []).at(-1);
      banner.className = 'surface billing-shift-banner billing-shift-banner--locked';
      banner.innerHTML = `
        <div class="billing-shift-banner-main">
          <div class="billing-shift-banner-head">
            <span class="status-badge status-badge--warn">Chưa mở ca mới</span>
            <span class="billing-shift-banner-meta tabular">Ca gần nhất ${esc(last.id)} đã bàn giao cho ${esc(last.handover_to)} lúc ${date(last.closed_at)}</span>
          </div>
          <p class="billing-shift-banner-desc">Cần mở ca mới và nhập tiền mặt đầu ca trước khi thực hiện thu hoặc hoàn tiền tại quầy.</p>
        </div>
        <div class="billing-shift-banner-actions">
          <button type="button" class="btn-primary stay-btn-sm" id="shift-banner-btn">Mở ca mới</button>
        </div>`;
    } else {
      banner.className = 'surface billing-shift-banner billing-shift-banner--idle';
      banner.innerHTML = `
        <div class="billing-shift-banner-main">
          <div class="billing-shift-banner-head">
            <span class="status-badge status-badge--neutral">Quản lý ca tại quầy</span>
            <span class="billing-shift-banner-meta">Chưa mở ca trong phiên này</span>
          </div>
          <p class="billing-shift-banner-desc">Mở ca để tự động theo dõi thu, hoàn theo 3 kênh (Tiền mặt · Chuyển khoản · Thẻ) và lưu biên bản bàn giao.</p>
        </div>
        <div class="billing-shift-banner-actions">
          <button type="button" class="btn-secondary stay-btn-sm" id="shift-banner-btn">Mở ca tại quầy</button>
        </div>`;
    }

    const trigger = $('shift-banner-btn');
    if (trigger) trigger.onclick = openShiftPanel;
  }

  function filter() {
    const q = $('search').value.trim().toLowerCase();
    const statusVal = $('status').value;
    const selected = rows.filter(({ f, r, guest, phone, room, invoice, draft, ready }) => {
      const match = {
        due: f.balance > 0,
        paid: f.balance === 0 && !['CANCELLED','NO_SHOW'].includes(r.status),
        credit: f.balance < 0,
        ready,
        issued: Boolean(invoice)
      };
      return (!statusVal || match[statusVal]) &&
        [guest, phone, room, f.id, r.id, r.stay_id, invoice?.id, draft?.id]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
    });

    // Keep KPI buttons & chips synced with current filter state
    $('metrics').querySelectorAll('[data-kpi-filter]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.kpiFilter === statusVal));
    });
    $('billing-status-chips').querySelectorAll('[data-chip-status]').forEach(btn => {
      const isActive = btn.dataset.chipStatus === statusVal;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });

    $('list').hidden = !selected.length;
    $('empty').hidden = Boolean(selected.length);
    $('count').textContent = selected.length + ' hồ sơ thanh toán';

    $('records').innerHTML = selected.map(row => {
      const { f, r, guest, room, payments } = row;
      const succeededCount = payments.filter(p => p.status === 'SUCCEEDED').length;
      const rowCls = [
        f.balance > 0 ? 'billing-row--due' : '',
        f.balance < 0 ? 'billing-row--credit' : '',
        row.ready ? 'billing-row--ready' : ''
      ].filter(Boolean).join(' ');
      const refCode = r.stay_id || r.id;

      return `
        <tr data-id="${esc(f.id)}" class="${rowCls}" tabindex="0">
          <td class="billing-cell-guest">
            <div class="billing-guest-primary">
              <strong class="booking-guest-name">${esc(guest)}</strong>
              <span class="billing-room-pill tabular">P.${esc(room)}</span>
            </div>
            <div class="billing-guest-meta">
              <span class="status-badge status-badge--${stateTones[r.status] || 'neutral'} billing-state-badge">${esc(states[r.status])}</span>
              <span class="booking-cell-sub tabular">${esc(refCode)}</span>
            </div>
          </td>
          <td class="billing-cell-folio">
            <button type="button" class="billing-folio-btn tabular">${esc(f.id)}</button>
            <span class="billing-reconcile-tag ${f.reconciled ? 'is-ok' : ''}">
              ${f.reconciled ? 'Đã đối soát' : 'Chưa đối soát'}
            </span>
          </td>
          <td class="col-right billing-cell-total tabular" data-label="Tổng tiền">
            <strong>${money(f.total)}</strong>
            <span class="booking-cell-sub">VAT ${f.vat_percent}%: ${money(f.vat_amount)}</span>
          </td>
          <td class="col-right billing-cell-paid tabular" data-label="Đã thu">
            <strong>${money(f.paid_amount)}</strong>
            <span class="booking-cell-sub">${succeededCount ? succeededCount + ' giao dịch' : 'Chưa thu'}</span>
          </td>
          <td class="col-right billing-cell-balance" data-label="Số dư">
            ${balanceBadge(f, r)}
          </td>
          <td class="billing-cell-invoice" data-label="Hóa đơn VAT">
            ${invoiceCellHtml(row)}
          </td>
        </tr>`;
    }).join('');
  }

  $('search').oninput = $('status').onchange = filter;
  $('clear').onclick = $('reset-filter').onclick = () => {
    $('status').value = '';
    $('search').value = '';
    filter();
  };
  $('debt').onclick = () => {
    $('search').value = '';
    $('status').value = 'due';
    filter();
  };
  $('records').onclick = e => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) openFolio(tr.dataset.id);
  };
  $('records').onkeydown = e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const tr = e.target.closest('tr[data-id]');
    if (!tr || e.target.closest('button')) return;
    e.preventDefault();
    openFolio(tr.dataset.id);
  };

  function breakdownTableHtml(doc) {
    const unitName = units[doc.unit] || 'đêm';
    const serviceTotal = doc.service_amount ?? (doc.items || []).reduce((s, i) => s + i.amount, 0);
    const balTone = doc.balance < 0 ? 'invoice-row--credit' : doc.balance === 0 ? 'invoice-row--ok' : 'invoice-row--due';
    const itemRows = (doc.items || []).map(i => `
      <div class="invoice-row stay-invoice-row--service">
        <div class="stay-invoice-item-label">
          <span>${esc(i.name)} <span class="billing-qty-tag tabular">× ${i.quantity}</span></span>
          <span class="stay-invoice-item-time tabular">${money(i.unit_price)} / đơn vị${i.at ? ' · ' + date(i.at) : ''}</span>
        </div>
        <span class="tabular">${money(i.amount)}</span>
      </div>`).join('');
    const serviceSummaryRow = (doc.items || []).length > 1
      ? `<div class="invoice-row invoice-row--sub"><span>Tổng dịch vụ / Minibar (${doc.items.length} món)</span><span class="tabular">${money(serviceTotal)}</span></div>`
      : '';

    return `
      <div class="invoice-box billing-breakdown-box">
        <div class="invoice-row">
          <div class="stay-invoice-item-label">
            <span>Tiền phòng (${(doc.room_lines || [doc]).map(l=>l.quantity+' '+unitName+' × '+money(l.unit_price)).join(' + ')})</span>
            <span class="stay-invoice-item-time tabular">${date(doc.start_at)} → ${date(doc.end_at)}</span>
          </div>
          <span class="tabular">${money(doc.room_amount)}</span>
        </div>
        ${itemRows || '<div class="invoice-row stay-invoice-row--muted invoice-row--muted"><span>Dịch vụ / Minibar</span><span class="tabular">0 ₫</span></div>'}
        ${serviceSummaryRow}
        <div class="invoice-row ${doc.late_fee > 0 ? '' : 'stay-invoice-row--muted invoice-row--muted'}">
          <span>Phụ thu trả phòng muộn</span>
          <span class="tabular">${money(doc.late_fee)}</span>
        </div>
        <div class="invoice-row stay-invoice-row--subtotal">
          <span>Thành tiền trước thuế</span>
          <span class="tabular">${money(doc.subtotal)}</span>
        </div>
        <div class="invoice-row">
          <span>Thuế GTGT (VAT ${doc.vat_percent}% · đã gồm trong giá)</span>
          <span class="tabular">${money(doc.vat_amount)}</span>
        </div>
        <div class="invoice-row billing-invoice-total invoice-row--total">
          <strong>Tổng tiền thanh toán</strong>
          <strong class="tabular">${money(doc.total)}</strong>
        </div>
        <div class="invoice-row invoice-row--paid">
          <span>Đã thanh toán (giao dịch thành công)</span>
          <span class="tabular">−${money(doc.paid_amount)}</span>
        </div>
        <div class="invoice-row stay-invoice-row--balance invoice-row--balance ${balTone}">
          <span>Số dư ${doc.balance < 0 ? '(thu dư)' : doc.balance > 0 ? '(còn phải thu)' : '(đã đủ)'}</span>
          <strong class="tabular">${balance(doc)}</strong>
        </div>
      </div>`;
  }

  function invoiceA4Html(invoice, currentFolio) {
    const unitName = units[invoice.unit] || 'đêm';
    const lineItems = [];
    for (const line of invoice.room_lines || [invoice]) lineItems.push({
      name: `Tiền phòng lưu trú (Phòng ${invoice.room_number}, ${date(invoice.start_at)} – ${date(invoice.end_at)})`,
      unit: unitName,
      qty: line.quantity,
      price: line.unit_price,
      amount: line.quantity * line.unit_price
    });
    for (const item of invoice.items || []) {
      lineItems.push({
        name: item.name,
        unit: 'Lần',
        qty: item.quantity,
        price: item.unit_price,
        amount: item.amount
      });
    }
    if (invoice.late_fee > 0) {
      lineItems.push({
        name: 'Phụ thu trả phòng muộn',
        unit: 'Lần',
        qty: 1,
        price: invoice.late_fee,
        amount: invoice.late_fee
      });
    }

    const postPaymentNote = currentFolio && currentFolio.paid_amount !== invoice.paid_amount
      ? `<p class="a4-post-note">Ghi chú đối soát nội bộ: Số liệu hóa đơn khóa bất biến tại thời điểm lập (${date(invoice.issued_at)}). Folio ${esc(invoice.folio_id)} hiện đã cập nhật thực thu ${money(currentFolio.paid_amount)}, số dư hiện tại ${balance(currentFolio)}.</p>`
      : '';

    return `
      <article class="invoice-sheet" aria-label="Hóa đơn VAT ${esc(invoice.id)}">
        <header class="a4-header">
          <div class="a4-seller">
            <div class="a4-brand-row">
              <span class="a4-brand-badge" aria-hidden="true">AN</span>
              <div>
                <h3 class="a4-hotel-name">${esc(invoice.hotel_name)}</h3>
                <p class="a4-seller-meta">Dịch vụ lưu trú boutique · Hóa đơn nội bộ chuẩn A4</p>
              </div>
            </div>
          </div>
          <div class="a4-doc-meta tabular">
            <span class="a4-doc-tag">ĐÃ PHÁT HÀNH · BẢN MÔ PHỎNG</span>
            <p class="a4-doc-no">Số HĐ: <strong>${esc(invoice.id)}</strong></p>
            <p class="a4-doc-date">Ngày lập: ${date(invoice.issued_at)}</p>
            <p class="a4-doc-date">Người lập: ${esc(invoice.issued_by || 'Kế toán')}</p>
          </div>
        </header>

        <div class="a4-title-block">
          <h4 class="a4-title">HÓA ĐƠN GIÁ TRỊ GIA TĂNG (MÔ PHỎNG)</h4>
          <p class="a4-subtitle">Giá niêm yết đã bao gồm thuế GTGT (${invoice.vat_percent}%) · Đơn vị tính: Đồng Việt Nam (VND)</p>
        </div>

        <section class="a4-info-grid" aria-label="Thông tin khách hàng và lưu trú">
          <div class="a4-info-col">
            <div class="a4-info-row"><span>Khách hàng:</span><strong>${esc(invoice.guest_name)}</strong></div>
            <div class="a4-info-row"><span>Phòng lưu trú:</span><strong class="tabular">Phòng ${esc(invoice.room_number)}</strong></div>
            <div class="a4-info-row"><span>Mã đặt phòng:</span><span class="tabular">${esc(invoice.reservation_id)}</span></div>
          </div>
          <div class="a4-info-col">
            <div class="a4-info-row"><span>Mã Folio:</span><strong class="tabular">${esc(invoice.folio_id)}</strong></div>
            <div class="a4-info-row"><span>Thời gian lưu trú:</span><span class="tabular">${date(invoice.start_at)} – ${date(invoice.end_at)}</span></div>
            <div class="a4-info-row"><span>Trả phòng lúc:</span><span class="tabular">${invoice.checked_out_at ? date(invoice.checked_out_at) : '—'}</span></div>
          </div>
        </section>

        <table class="a4-table">
          <thead>
            <tr>
              <th class="a4-col-stt">STT</th>
              <th>Tên hàng hóa, dịch vụ</th>
              <th class="a4-col-unit">ĐVT</th>
              <th class="a4-col-qty">SL</th>
              <th class="a4-col-money">Đơn giá</th>
              <th class="a4-col-money">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            ${lineItems.map((item, idx) => `
              <tr>
                <td class="a4-col-stt tabular">${idx + 1}</td>
                <td>${esc(item.name)}</td>
                <td class="a4-col-unit">${esc(item.unit)}</td>
                <td class="a4-col-qty tabular">${item.qty}</td>
                <td class="a4-col-money tabular">${money(item.price)}</td>
                <td class="a4-col-money tabular">${money(item.amount)}</td>
              </tr>`).join('')}
          </tbody>
        </table>

        <div class="a4-summary-grid">
          <div class="a4-words-box">
            <p class="a4-words-label">Số tiền viết bằng chữ:</p>
            <p class="a4-words-value">${esc(vndToWords(invoice.total))}</p>
            <p class="a4-payment-snapshot tabular">
              Tại thời điểm phát hành: Đã thu <strong>${money(invoice.paid_amount)}</strong> ·
              Số dư <strong>${balance(invoice)}</strong>
            </p>
          </div>
          <div class="a4-totals-box tabular">
            <div class="a4-total-row">
              <span>Cộng tiền hàng (trước thuế):</span>
              <span>${money(invoice.subtotal)}</span>
            </div>
            <div class="a4-total-row">
              <span>Thuế GTGT (${invoice.vat_percent}% · gồm trong giá):</span>
              <span>${money(invoice.vat_amount)}</span>
            </div>
            <div class="a4-total-row a4-total-row--grand">
              <span>Tổng cộng thanh toán:</span>
              <strong>${money(invoice.total)}</strong>
            </div>
          </div>
        </div>

        ${postPaymentNote}

        <footer class="a4-signatures">
          <div class="a4-sign-col">
            <strong>Người mua hàng</strong>
            <span>(Ký, ghi rõ họ tên)</span>
          </div>
          <div class="a4-sign-col">
            <strong>Người bán hàng / Thu ngân</strong>
            <span>(Ký, ghi rõ họ tên)</span>
          </div>
        </footer>

        <p class="a4-legal-foot">
          Số liệu chốt bất biến tại thời điểm lập (${date(invoice.issued_at)}) · Bản mô phỏng phục vụ vận hành nội bộ, không thay thế hóa đơn điện tử có mã cơ quan thuế.
        </p>
      </article>`;
  }

  function syncPrintArea(invoice, currentFolio) {
    if (!invoice) return;
    activeInvoiceForPrint = { invoice, currentFolio };
    $('print-area').innerHTML = invoiceA4Html(invoice, currentFolio);
  }

  function openA4Preview(invoice, currentFolio) {
    syncPrintArea(invoice, currentFolio);
    $('a4-preview-title').textContent = 'Xem trước hóa đơn VAT · ' + invoice.id;
    $('a4-preview-sub').textContent = `Khổ giấy A4 đứng · ${invoice.guest_name} · Phòng ${invoice.room_number}`;
    $('a4-preview-sheet').innerHTML = invoiceA4Html(invoice, currentFolio);
    previewDrawer.open();
  }

  function printInvoiceA4(invoice, currentFolio) {
    syncPrintArea(invoice, currentFolio);
    window.print();
  }

  $('a4-print-btn').onclick = () => {
    if (!activeInvoiceForPrint) return;
    window.print();
  };

  window.addEventListener('beforeprint', () => {
    if (activeInvoiceForPrint) {
      $('print-area').innerHTML = invoiceA4Html(activeInvoiceForPrint.invoice, activeInvoiceForPrint.currentFolio);
    }
  });

  const currentShift = () => data.shifts?.at(-1)?.status === 'OPEN' ? data.shifts.at(-1) : null;
  function shiftSummary(s) {
    const receipts = data.payments.filter(p => p.shift_id === s.id && p.status === 'SUCCEEDED');
    return `<div class="billing-shift-summary">
      <div class="billing-shift-meta tabular">
        <span>Mở lúc <strong>${date(s.opened_at)}</strong> · ${esc(s.opened_by)}</span>
        <span>Tiền mặt đầu ca: <strong>${money(s.opening_cash)}</strong></span>
      </div>
      <div class="shift-channel-grid">
        ${Object.entries(methods).map(([k, name]) => {
          const items = receipts.filter(p => p.method === k);
          const sum = refund => items.reduce((n, p) => n + ((p.kind === 'REFUND') === refund ? p.amount : 0), 0);
          const diff = s.difference ? s.difference[k] : null;
          const diffLabel = diff == null ? '' : (diff === 0 ? 'Khớp sổ' : (diff > 0 ? 'Dư +' + money(diff) : 'Thiếu ' + money(diff)));
          const diffTone = diff === 0 ? 'ok' : 'danger';
          return `<section class="shift-channel-card">
            <div class="shift-channel-head">
              <span class="shift-channel-label">${name}</span>
              ${diff != null ? `<span class="status-badge status-badge--${diffTone} tabular">${diffLabel}</span>` : ''}
            </div>
            <strong class="shift-channel-expected tabular">${money(s.expected[k])}</strong>
            <div class="shift-channel-split tabular">
              <span>Thu +${money(sum(false))}</span>
              <span>Hoàn −${money(sum(true))}</span>
            </div>
            ${s.actual ? `<p class="shift-channel-actual tabular">Thực đếm: <strong>${money(s.actual[k])}</strong></p>` : ''}
          </section>`;
        }).join('')}
      </div>
      <details class="stay-panel shift-tx-details">
        <summary class="stay-panel-title tabular">Giao dịch trong ca (${receipts.length})</summary>
        ${receipts.length
          ? `<ul class="shift-tx-list">${receipts.map(p => `
              <li class="shift-tx-item ${p.kind === 'REFUND' ? 'is-refund' : ''} tabular">
                <div>
                  <strong>${esc(p.id)} · ${esc(p.folio_id)}</strong>
                  <span>${methods[p.method]} · ${p.paid_at ? date(p.paid_at) : ''}</span>
                </div>
                <strong class="shift-tx-amount">${p.kind === 'REFUND' ? '−' : '+'}${money(p.amount)}</strong>
              </li>`).join('')}</ul>`
          : '<p class="service-req-meta">Chưa phát sinh giao dịch nào trong ca này.</p>'}
      </details>
    </div>`;
  }

  function openShiftPanel() {
    if (busy || !can('billing')) return;
    const s = currentShift();
    const history = (data.shifts || []).filter(x => x.status === 'CLOSED').reverse();
    $('dialog-title').textContent = s ? 'Đối soát & Bàn giao ' + s.id : 'Mở ca tại quầy';
    $('dialog-subtitle').textContent = s
      ? 'Kiểm đếm tiền mặt và đối chiếu số thu ròng sau hoàn theo từng phương thức.'
      : 'Sau khi áp dụng quản lý ca, chỉ được thu và hoàn tiền khi có ca đang mở.';
    $('dialog-body').innerHTML = `
      <div id="drawer-error" class="catalog-alert-box" role="alert"></div>
      ${s ? shiftSummary(s) : ''}
      <form id="shift-form" class="stay-panel stay-panel-form" novalidate>
        ${s ? `
          <div class="stay-panel-head">
            <div>
              <h3 class="stay-panel-title">Kiểm đếm thực tế &amp; Bàn giao</h3>
              <p class="stay-panel-sub">Nhập tiền mặt thực đếm và số ròng trên sao kê chuyển khoản, máy POS thẻ.</p>
            </div>
            <input type="button" class="btn-subtle stay-btn-sm" id="shift-fill-expected" value="Điền số khớp sổ" />
          </div>
          <div class="shift-actual-grid">
            ${Object.entries(methods).map(([k, label]) => `
              <div class="form-field">
                <label class="form-label" for="actual-${k}">${label} thực tế (₫)</label>
                <input class="form-control tabular" type="number" id="actual-${k}" step="1" ${k === 'CASH' ? 'min="0"' : ''} placeholder="${s.expected[k]}" required />
                <output id="diff-${k}" class="billing-shift-diff tabular" for="actual-${k}"></output>
              </div>`).join('')}
          </div>
          <div class="form-field">
            <label class="form-label" for="receiver">Người nhận bàn giao</label>
            <input class="form-control" id="receiver" maxlength="100" placeholder="Họ tên nhân viên nhận ca tiếp theo" required />
          </div>
          <div class="form-field">
            <label class="form-label" for="handover">Nội dung bàn giao &amp; giải trình chênh lệch (nếu có)</label>
            <textarea class="form-control booking-textarea" id="handover" maxlength="500" rows="3" placeholder="Tình trạng quỹ tiền mặt, hóa đơn còn mở hoặc giải thích nếu có chênh lệch…" required></textarea>
          </div>
          <div id="shift-form-error" class="catalog-alert-box" role="alert"></div>
          <div id="shift-submit-row" class="stay-panel-actions">
            <button class="btn-primary" type="submit">Đóng ca và bàn giao</button>
          </div>` : `
          <div class="stay-panel-head">
            <div>
              <h3 class="stay-panel-title">Bắt đầu ca làm việc mới</h3>
              <p class="stay-panel-sub">Nhập số tiền mặt đầu ca hiện có trong ngăn kéo quầy lễ tân.</p>
            </div>
            <span class="status-badge status-badge--info">UTC+7</span>
          </div>
          <div class="form-field">
            <label class="form-label" for="opening">Tiền mặt đầu ca (₫)</label>
            <input class="form-control tabular" type="number" id="opening" step="1" min="0" value="0" required />
            <div class="billing-quick-amounts">
              <input type="button" class="billing-quick-btn tabular" data-open-cash="0" value="0 ₫" />
              <input type="button" class="billing-quick-btn tabular" data-open-cash="500000" value="500.000 ₫" />
              <input type="button" class="billing-quick-btn tabular" data-open-cash="1000000" value="1.000.000 ₫" />
              <input type="button" class="billing-quick-btn tabular" data-open-cash="2000000" value="2.000.000 ₫" />
            </div>
          </div>
          <div id="shift-form-error" class="catalog-alert-box" role="alert"></div>
          <div class="stay-panel-actions">
            <button class="btn-primary" type="submit">Mở ca</button>
          </div>`}
      </form>
      <section class="shift-history-section" aria-label="Lịch sử bàn giao ca">
        <div class="stay-folio-head">
          <h3 class="stay-panel-title">Lịch sử bàn giao ca</h3>
          <span class="schedule-floor-count tabular">${history.length} ca đã đóng</span>
        </div>
        ${history.length
          ? `<div class="shift-history-list">${history.map(x => {
              const hasDiff = Object.values(x.difference).some(Boolean);
              return `<details class="stay-panel shift-history-item">
                <summary class="shift-history-summary">
                  <div class="shift-history-main">
                    <strong class="tabular">${esc(x.id)} · ${date(x.closed_at)}</strong>
                    <span class="service-req-meta">${esc(x.closed_by)} bàn giao cho <strong>${esc(x.handover_to)}</strong></span>
                  </div>
                  <span class="status-badge status-badge--${hasDiff ? 'danger' : 'ok'}">${hasDiff ? 'Có chênh lệch' : 'Khớp sổ'}</span>
                </summary>
                <p class="shift-history-note">${esc(x.note)}</p>
                ${shiftSummary(x)}
              </details>`;
            }).join('')}</div>`
          : '<p class="stay-empty-inline">Chưa có ca nào được đóng và bàn giao.</p>'}
      </section>`;

    const form = $('shift-form');
    const errBox = $('shift-form-error');

    const syncDiffs = () => {
      if (!s) return;
      for (const k of Object.keys(methods)) {
        const n = $('actual-' + k).valueAsNumber;
        const out = $('diff-' + k);
        if (Number.isFinite(n)) {
          const d = n - s.expected[k];
          out.textContent = d === 0 ? 'Khớp sổ (0 ₫)' : (d > 0 ? 'Dư +' + money(d) : 'Thiếu ' + money(d));
          out.className = 'billing-shift-diff tabular ' + (d === 0 ? 'is-ok' : 'is-diff');
        } else {
          out.textContent = '';
          out.className = 'billing-shift-diff tabular';
        }
      }
    };

    if (s) {
      form.oninput = () => {
        if (errBox) errBox.textContent = '';
        syncDiffs();
      };
      const fillBtn = $('shift-fill-expected');
      if (fillBtn) {
        fillBtn.onclick = () => {
          for (const k of Object.keys(methods)) $('actual-' + k).value = String(s.expected[k]);
          if (errBox) errBox.textContent = '';
          syncDiffs();
        };
      }
    } else {
      form.querySelectorAll('[data-open-cash]').forEach(btn => {
        btn.onclick = () => {
          $('opening').value = btn.dataset.openCash;
          if (errBox) errBox.textContent = '';
        };
      });
    }

    form.onsubmit = e => {
      e.preventDefault();
      if ($('drawer-error')) $('drawer-error').textContent = '';
      if (errBox) errBox.textContent = '';
      if (!s) {
        const openVal = $('opening').valueAsNumber;
        if (!Number.isSafeInteger(openVal) || openVal < 0) {
          if (errBox) errBox.textContent = 'Tiền mặt đầu ca phải là số nguyên VND không âm.';
          $('opening').focus();
          return;
        }
        return run('openShift', { opening_cash: openVal }, 'Đã mở ca tại quầy', null, e.submitter, 'Đang mở ca…');
      }

      const actual = {};
      for (const k of Object.keys(methods)) {
        const val = $('actual-' + k).valueAsNumber;
        if (!Number.isSafeInteger(val) || (k === 'CASH' && val < 0)) {
          if (errBox) errBox.textContent = `Số thực tế kênh ${methods[k]} không hợp lệ.`;
          $('actual-' + k).focus();
          return;
        }
        actual[k] = val;
      }
      const handover_to = $('receiver').value.trim();
      const note = $('handover').value.trim();
      if (!handover_to || !note) {
        if (errBox) errBox.textContent = 'Vui lòng nhập đầy đủ người nhận và nội dung bàn giao.';
        (!handover_to ? $('receiver') : $('handover')).focus();
        return;
      }
      const diffParts = Object.keys(methods).map(k => {
        const d = actual[k] - s.expected[k];
        return methods[k] + ': ' + (d === 0 ? 'khớp' : (d > 0 ? 'dư +' + money(d) : 'thiếu ' + money(d)));
      });
      const confirmMsg = `Xác nhận đóng ${s.id} và bàn giao cho ${handover_to}?\n${diffParts.join(' · ')}.\nBiên bản đối soát sẽ được lưu cố định vào lịch sử.`;
      if (!window.confirm(confirmMsg)) return;
      run('closeShift', { shift_id: s.id, actual, handover_to, note }, 'Đã đóng ca và lưu bàn giao', null, e.submitter, 'Đang đóng ca…');
    };
    drawer.open();
    $('dialog-body').scrollTop = 0;
  }
  $('shift').onclick = openShiftPanel;

  function openFolio(id, opts = {}) {
    const row = rows.find(x => x.f.id === id);
    if (!row) return toast('Không tìm thấy folio.');
    activeFolioId = id;
    const { f, r, guest, phone, room, invoice, draft, payments, ready } = row;
    if (invoice) {
      syncPrintArea(invoice, f);
    } else {
      activeInvoiceForPrint = null;
      $('print-area').replaceChildren();
    }

    $('dialog-title').textContent = guest + ' · Phòng ' + room;
    $('dialog-subtitle').textContent = [
      id,
      r.stay_id || r.id,
      states[r.status],
      phone || null
    ].filter(Boolean).join(' · ');

    const quickHalf = f.balance > 200000 ? Math.round(f.balance / 2 / 1000) * 1000 : 0;
    const payLabel = r.status === 'CONFIRMED' ? 'Thu tiền cọc' : 'Thu tiền thanh toán';
    const sources = can('refund') ? payments.filter(p => p.status === 'SUCCEEDED' && p.kind !== 'REFUND')
      .map(p => ({ ...p, left: window.HotelAPI.refundable(payments, p) })).filter(p => p.left > 0) : [];
    const totalRefundable = sources.reduce((sum, p) => sum + p.left, 0);
    const refundForm = sources.length ? `
      <details class="stay-panel billing-refund-panel" ${f.balance < 0 ? 'open' : ''}>
        <summary class="billing-refund-summary">
          <div class="billing-refund-summary-copy">
            <span class="stay-panel-title">Hoàn cọc hoặc hoàn tiền</span>
            <span class="service-req-meta tabular">Có thể hoàn tối đa ${money(totalRefundable)} từ ${sources.length} phiếu thu</span>
          </div>
          <span class="status-badge status-badge--${f.balance < 0 ? 'info' : 'warm'} tabular">${f.balance < 0 ? 'Cần hoàn ' + money(-f.balance) : 'Duyệt hoàn'}</span>
        </summary>
        <form id="refund" class="stay-panel-form billing-refund-form" novalidate>
          <div class="form-field">
            <label class="form-label" for="refund-source">Phiếu thu gốc · Số còn được hoàn</label>
            <select class="form-control" id="refund-source" required>
              ${sources.map(p => `<option value="${esc(p.id)}" data-known="${!!methods[p.method]}" data-limit="${p.left}">${esc(p.id)} · ${esc(methods[p.method] || 'Chưa rõ phương thức')} · Còn ${money(p.left)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field" id="refund-channel">
            <label class="form-label" for="refund-method">Phương thức đã hoàn (bắt buộc trong ca)</label>
            <select class="form-control" id="refund-method" required>
              <option value="">Chọn phương thức</option>
              ${Object.entries(methods).map(([k, label]) => `<option value="${k}">${label}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="refund-amount">Số tiền hoàn (₫)</label>
            <input id="refund-amount" class="form-control tabular" type="number" min="1" step="1" required />
            <div id="refund-quick-amounts" class="billing-quick-amounts"></div>
          </div>
          <div class="form-field">
            <label class="form-label" for="refund-reason">Lý do nội bộ (ẩn với khách)</label>
            <input id="refund-reason" class="form-control" maxlength="300" placeholder="Ví dụ: Hoàn cọc theo chính sách hủy, hoàn khoản thu dư…" required />
          </div>
          <div id="refund-preview" class="stay-dep-preview tabular" aria-live="polite"></div>
          <p class="form-helper">Chỉ ghi sổ sau khi đã trả tiền thực tế cho khách. Hệ thống không tự chuyển khoản hoặc hoàn thẻ.</p>
          <div id="refund-error" class="catalog-alert-box" role="alert"></div>
          <div id="refund-submit-row" class="stay-panel-actions">
            <button class="btn-primary" type="submit">Duyệt và ghi nhận hoàn</button>
          </div>
          <div id="refund-confirm" class="stay-confirm-card stay-confirm-card--danger" hidden>
            <h4 class="stay-confirm-title">Xác nhận duyệt hoàn tiền</h4>
            <p id="refund-confirm-summary" class="stay-confirm-summary tabular"></p>
            <p id="refund-confirm-hint" class="stay-confirm-hint"></p>
            <div class="stay-inline-confirm-actions">
              <button type="button" class="btn-danger stay-btn-sm" id="refund-confirm-yes">Xác nhận đã hoàn tiền</button>
              <button type="button" class="btn-secondary stay-btn-sm" id="refund-confirm-no">Quay lại</button>
            </div>
          </div>
        </form>
      </details>` : (!can('refund') && f.balance < 0 ? `
      <div class="stay-alert-banner stay-alert-banner--warm">
        <strong>Cần Kế toán hoặc Admin duyệt hoàn ${money(-f.balance)}</strong>
        <p>Vai trò ${esc(data.role)} không có quyền duyệt hoàn cọc hoặc hoàn tiền.</p>
      </div>` : '');
    const paymentListHtml = payments.length
      ? `<ul class="billing-payment-list">
          ${payments.map(p => `
            <li class="billing-payment-item ${p.kind === 'REFUND' ? 'billing-payment-item--refund' : ''}">
              <div class="billing-payment-main">
                <div class="billing-payment-top">
                  <strong class="tabular ${p.kind === 'REFUND' ? 'billing-amount-refund' : ''}">${p.kind === 'REFUND' ? '−' : ''}${money(p.amount)}</strong>
                  ${p.kind === 'REFUND' ? '<span class="status-badge status-badge--warm">Hoàn tiền</span>' : ''}
                  <span class="status-badge status-badge--${paymentTones[p.status] || 'neutral'}">${esc(paymentStates[p.status] || p.status)}</span>
                </div>
                <span class="billing-payment-meta tabular">
                  ${esc(p.id)} · ${p.kind === 'REFUND' ? 'Hoàn phiếu ' + esc(p.original_payment_id) : p.kind === 'DEPOSIT' ? 'Tiền cọc' : 'Thanh toán phòng'} · ${esc(methods[p.method] || 'Chưa ghi phương thức')}
                  ${p.shift_id ? ' · ' + esc(p.shift_id) : ''}
                </span>
                ${p.kind === 'REFUND' ? `<span class="billing-refund-audit">Duyệt bởi <strong>${esc(p.approved_by)}</strong> · ${esc(p.reason)}</span>` : ''}
              </div>
              <span class="billing-payment-time tabular">${p.paid_at ? date(p.paid_at) : 'Chưa thu'}</span>
            </li>`).join('')}
        </ul>`
      : `<p class="stay-empty-inline">Chưa có giao dịch thu tiền nào cho folio này.</p>`;

    const reconcileBlock = f.reconciled
      ? `<div class="billing-reconcile-banner is-ok">
          <div>
            <strong>Đã đối soát số dư</strong>
            <p class="tabular">Số dư lúc đối soát: ${f.reconciled_balance < 0 ? 'Thu dư ' + money(-f.reconciled_balance) : money(f.reconciled_balance ?? f.balance)}${f.reconciled_at ? ' · ' + date(f.reconciled_at) : ''}</p>
          </div>
          <span class="status-badge status-badge--ok">Đã đối soát</span>
        </div>`
      : can('reconcile')
        ? `<div class="billing-reconcile-banner">
            <div>
              <strong>Chưa đối soát số dư</strong>
              <p>Ghi nhận trạng thái kiểm tra số dư hiện tại (${balance(f)}). Sẽ tự đặt lại nếu phát sinh thu hoặc chi phí mới.</p>
            </div>
            <button type="button" class="btn-secondary stay-btn-sm" id="reconcile">Đối soát số dư</button>
          </div>`
        : `<div class="billing-reconcile-banner">
            <div>
              <strong>Chưa đối soát số dư</strong>
              <p>Chỉ Kế toán hoặc Admin mới có quyền đánh dấu đối soát công nợ.</p>
            </div>
            <span class="status-badge status-badge--neutral">Chờ kế toán</span>
          </div>`;

    const issueBlock = ready
      ? can('reconcile')
        ? `<section class="stay-panel billing-issue-panel" aria-labelledby="issue-panel-title">
            <div class="stay-panel-head">
              <div>
                <h3 id="issue-panel-title" class="stay-panel-title">Lập hóa đơn VAT</h3>
                <p class="stay-panel-sub">Khách đã trả phòng. Lập hóa đơn sẽ chốt số liệu ${money(f.total)} (gồm VAT ${f.vat_percent}%) và khóa bất biến.</p>
              </div>
              <span class="status-badge status-badge--warn">Sẵn sàng lập</span>
            </div>
            <div class="billing-issue-actions" id="issue-trigger-wrap">
              <button type="button" class="btn-primary" id="issue">Lập hóa đơn VAT</button>
            </div>
            <div id="issue-confirm" class="stay-confirm-card" hidden>
              <h4 class="stay-confirm-title">Xác nhận phát hành hóa đơn VAT</h4>
              <p class="stay-confirm-summary tabular">${esc(guest)} · Phòng ${esc(room)} · Tổng ${money(f.total)}</p>
              <p class="stay-confirm-hint">
                Trước thuế ${money(f.subtotal)} + VAT ${f.vat_percent}% (${money(f.vat_amount)}). Sau khi lập, hóa đơn được khóa bất biến; bạn vẫn có thể thu phần công nợ còn lại (nếu có) vào folio.
              </p>
              <div class="stay-inline-confirm-actions">
                <button type="button" class="btn-primary stay-btn-sm" id="issue-confirm-yes">Xác nhận phát hành</button>
                <button type="button" class="btn-secondary stay-btn-sm" id="issue-confirm-no">Quay lại</button>
              </div>
            </div>
          </section>`
        : `<div class="stay-alert-banner stay-alert-banner--warm">
            <strong>Hồ sơ sẵn sàng lập hóa đơn VAT</strong>
            <p>Khách đã trả phòng${draft ? ' (đang có bản nháp ' + esc(draft.id) + ')' : ''}. Vui lòng chuyển Kế toán hoặc Admin để phát hành hóa đơn VAT.</p>
          </div>`
      : draft && !invoice
        ? `<div class="stay-alert-banner">
            <strong>Đang có hóa đơn nháp ${esc(draft.id)}</strong>
            <p>Hóa đơn nháp tự động đồng bộ theo folio và sẽ đủ điều kiện phát hành sau khi khách trả phòng.</p>
          </div>`
        : '';

    const invoiceSection = invoice
      ? `<details id="invoice" class="billing-invoice-details" ${opts.openInvoice ? 'open' : ''}>
          <summary class="billing-invoice-summary">
            <div class="billing-invoice-summary-left">
              <span class="status-badge status-badge--ok tabular">${esc(invoice.id)}</span>
              <div>
                <strong>Hóa đơn VAT đã phát hành</strong>
                <span class="billing-invoice-summary-meta tabular">Lập lúc ${date(invoice.issued_at)} · ${money(invoice.total)}</span>
              </div>
            </div>
            <span class="billing-invoice-toggle-hint">Xem chi tiết</span>
          </summary>
          <div class="billing-invoice-body">
            <div class="billing-invoice-actions">
              <button type="button" class="btn-secondary stay-btn-sm" id="preview-a4-btn">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                <span>Xem trước A4</span>
              </button>
              <button type="button" class="btn-primary stay-btn-sm" id="print-a4-btn">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />
                  <rect x="6" y="14" width="12" height="8" rx="1" />
                </svg>
                <span>In hóa đơn A4</span>
              </button>
            </div>
            <div class="billing-invoice-mini-wrap">
              ${invoiceA4Html(invoice, f)}
            </div>
          </div>
        </details>`
      : '';

    const payFormSection = f.balance > 0 && !['CANCELLED','NO_SHOW'].includes(r.status)
      ? `<section class="stay-panel billing-pay-panel" aria-labelledby="pay-panel-title">
          <div class="stay-panel-head">
            <div>
              <h3 id="pay-panel-title" class="stay-panel-title">${payLabel}</h3>
              <p class="stay-panel-sub">Hỗ trợ thu nhiều đợt, chống ghi trùng mã giao dịch và cập nhật số dư tức thì.</p>
            </div>
            <span class="status-badge status-badge--warm tabular">Dư ${money(f.balance)}</span>
          </div>

          <form id="pay" class="stay-panel-form" novalidate>
            <div class="billing-pay-grid">
              <div class="form-field">
                <label class="form-label" for="pay-amount">Số tiền thu (₫)</label>
                <input id="pay-amount" class="form-control tabular" name="amount" type="number" min="1" max="${f.balance}" step="1000" value="${f.balance}" required />
                <div class="billing-quick-amounts">
                  <button type="button" class="billing-quick-btn tabular" data-quick-amount="${f.balance}">Thu đủ (${money(f.balance)})</button>
                  ${quickHalf ? `<button type="button" class="billing-quick-btn tabular" data-quick-amount="${quickHalf}">50% (${money(quickHalf)})</button>` : ''}
                </div>
              </div>

              <div class="form-field">
                <label class="form-label" for="pay-method">Phương thức</label>
                <select id="pay-method" class="form-control" name="method">
                  ${Object.entries(methods).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
                </select>
                <div class="billing-method-pills" role="group" aria-label="Chọn nhanh phương thức thanh toán">
                  ${Object.entries(methods).map(([k, v], idx) => `<button type="button" class="billing-method-pill ${idx === 0 ? 'is-selected' : ''}" data-method-pick="${k}" aria-pressed="${idx === 0}">${v}</button>`).join('')}
                </div>
              </div>
            </div>

            <div id="pay-error" class="catalog-alert-box" role="alert"></div>

            <div id="pay-submit-row" class="stay-panel-actions">
              <button type="submit" class="btn-primary">${r.status === 'CONFIRMED' ? 'Thu cọc' : 'Thu tiền'}</button>
            </div>

            <div id="pay-confirm" class="stay-confirm-card" hidden>
              <h4 class="stay-confirm-title">Xác nhận đã nhận tiền</h4>
              <p id="pay-confirm-summary" class="stay-confirm-summary tabular"></p>
              <p id="pay-confirm-hint" class="stay-confirm-hint"></p>
              <div class="stay-inline-confirm-actions">
                <button type="button" class="btn-primary stay-btn-sm" id="pay-confirm-yes">Xác nhận ghi nhận thu</button>
                <button type="button" class="btn-secondary stay-btn-sm" id="pay-confirm-no">Chỉnh lại</button>
              </div>
            </div>
          </form>
        </section>`
      : f.balance < 0
        ? `<div class="stay-alert-banner stay-alert-banner--ok">
            <strong>Folio đang thu dư ${money(-f.balance)}</strong>
            <p>Số tiền thu dư được giữ riêng trên folio này để kế toán đối soát hoàn tiền, không tự bù chéo sang hồ sơ khác.</p>
          </div>`
        : ['CANCELLED','NO_SHOW'].includes(r.status)
          ? `<div class="stay-alert-banner">
              <strong>${states[r.status]}</strong>
              <p>Không thể thu thêm trên hồ sơ đã đóng. Các khoản cọc đã thu (nếu có) được bảo toàn để đối soát.</p>
            </div>`
          : `<div class="stay-alert-banner stay-alert-banner--ok">
              <strong>Đã thanh toán đủ 100%</strong>
              <p>Số dư công nợ hiện tại là 0 ₫.</p>
            </div>`;

    $('dialog-body').innerHTML = `
      <div id="drawer-error" class="catalog-alert-box" role="alert"></div>
      <section class="billing-drawer-summary" aria-label="Tóm tắt số dư folio">
        <div class="billing-summary-tile">
          <span class="billing-summary-label">Tổng thanh toán</span>
          <strong class="billing-summary-val tabular">${money(f.total)}</strong>
        </div>
        <div class="billing-summary-tile">
          <span class="billing-summary-label">Đã thu hợp lệ</span>
          <strong class="billing-summary-val billing-val--ok tabular">${money(f.paid_amount)}</strong>
        </div>
        <div class="billing-summary-tile ${f.balance > 0 ? 'is-due' : f.balance < 0 ? 'is-credit' : 'is-ok'}">
          <span class="billing-summary-label">${f.balance < 0 ? 'Thu dư' : 'Còn phải thu'}</span>
          <strong class="billing-summary-val tabular">${money(Math.abs(f.balance))}</strong>
        </div>
      </section>

      <section class="stay-folio-section" aria-label="Bảng kê chi tiết folio">
        <div class="stay-folio-head">
          <h3 class="stay-panel-title">Bảng kê chi tiết &amp; tách thuế VAT</h3>
          <span class="status-badge status-badge--${stateTones[r.status] || 'neutral'}">${esc(states[r.status])}</span>
        </div>
        ${breakdownTableHtml({ ...f, start_at: r.start_at, end_at: r.end_at })}
      </section>

      ${data.shifts?.length && !currentShift() ? '<button type="button" class="btn-secondary" id="start-shift">Mở ca để thu hoặc hoàn tiền</button>' : payFormSection+refundForm}
      ${reconcileBlock}
      ${issueBlock}
      ${invoiceSection}

      <section class="billing-history-section" aria-label="Lịch sử giao dịch thanh toán">
        <div class="stay-folio-head">
          <h3 class="stay-panel-title">Lịch sử giao dịch</h3>
          <span class="schedule-floor-count tabular">${payments.length} giao dịch</span>
        </div>
        ${paymentListHtml}
      </section>`;

    if ($('start-shift')) $('start-shift').onclick=openShiftPanel;
    bindDrawerHandlers(row);
    drawer.open();
  }

  function bindDrawerHandlers(row) {
    const { f, r, guest, invoice } = row;
    const id = f.id;

    if ($('refund')) {
      const source = $('refund-source');
      const amount = $('refund-amount');
      const reason = $('refund-reason');
      const channel = $('refund-method');
      const quickWrap = $('refund-quick-amounts');
      const preview = $('refund-preview');
      const errBox = $('refund-error');
      const confirmBox = $('refund-confirm');
      const submitRow = $('refund-submit-row');
      let pendingRefund = null;

      const resetRefundConfirm = () => {
        pendingRefund = null;
        if (confirmBox) confirmBox.hidden = true;
        if (submitRow) submitRow.hidden = false;
      };

      const updateRefundPreview = () => {
        const limit = Number(source.selectedOptions[0]?.dataset.limit || 0);
        const val = Number(amount.value);
        if (!Number.isSafeInteger(val) || val <= 0 || val > limit) {
          preview.textContent = `Hạn mức hoàn của phiếu ${source.value}: tối đa ${money(limit)}.`;
          return;
        }
        const after = f.balance + val;
        const afterText = after > 0 ? 'Còn phải thu ' + money(after) : after < 0 ? 'Còn thu dư ' + money(-after) : 'Số dư về 0 ₫ (Hết công nợ)';
        const invNote = invoice && after > 0 ? ' · Lưu ý: hóa đơn ' + invoice.id + ' giữ nguyên, folio mở lại công nợ.' : '';
        preview.textContent = `Dự kiến sau hoàn ${money(val)}: ${afterText}${invNote}`;
      };

      const renderRefundQuick = () => {
        const limit = Number(source.selectedOptions[0]?.dataset.limit || 0);
        const credit = f.balance < 0 ? Math.min(-f.balance, limit) : 0;
        const btns = [];
        if (credit > 0 && credit < limit) {
          btns.push(`<button type="button" class="billing-quick-btn tabular" data-refund-quick="${credit}">Hoàn đúng phần thu dư (${money(credit)})</button>`);
        }
        btns.push(`<button type="button" class="billing-quick-btn tabular" data-refund-quick="${limit}">Hoàn toàn bộ phiếu (${money(limit)})</button>`);
        quickWrap.innerHTML = btns.join('');
        quickWrap.querySelectorAll('[data-refund-quick]').forEach(btn => {
          btn.onclick = () => {
            amount.value = btn.dataset.refundQuick;
            errBox.textContent = '';
            resetRefundConfirm();
            updateRefundPreview();
          };
        });
      };

      source.onchange = () => {
        const limit = Number(source.selectedOptions[0].dataset.limit);
        const defaultAmt = f.balance < 0 ? Math.min(-f.balance, limit) : limit;
        amount.value = String(defaultAmt);
        amount.max = String(limit);
        channel.disabled = $('refund-channel').hidden = source.selectedOptions[0].dataset.known === 'true' || !currentShift();
        channel.value = '';
        errBox.textContent = '';
        resetRefundConfirm();
        renderRefundQuick();
        updateRefundPreview();
      };
      amount.oninput = () => {
        errBox.textContent = '';
        resetRefundConfirm();
        updateRefundPreview();
      };
      reason.oninput = channel.onchange = () => {
        errBox.textContent = '';
        resetRefundConfirm();
      };
      source.onchange();

      if ($('refund-confirm-no')) $('refund-confirm-no').onclick = resetRefundConfirm;
      if ($('refund-confirm-yes')) {
        $('refund-confirm-yes').onclick = () => {
          if (!pendingRefund) return;
          run('refund', pendingRefund, 'Đã ghi nhận hoàn ' + money(pendingRefund.amount), id, $('refund-confirm-yes'), 'Đang ghi nhận…');
        };
      }

      $('refund').onsubmit = event => {
        event.preventDefault();
        if (busy) return;
        errBox.textContent = '';
        const limit = Number(source.selectedOptions[0].dataset.limit);
        const value = Number(amount.value);
        const cleanReason = reason.value.trim();
        if (!Number.isSafeInteger(value) || value <= 0 || value > limit) {
          errBox.textContent = `Số tiền hoàn phải là số nguyên từ 1 ₫ đến ${money(limit)}.`;
          amount.focus();
          return;
        }
        if (!channel.disabled && !channel.value) {
          errBox.textContent = 'Vui lòng chọn phương thức đã hoàn để đối soát ca.';
          channel.focus();
          return;
        }
        if (!cleanReason) {
          errBox.textContent = 'Vui lòng nhập lý do hoàn tiền nội bộ.';
          reason.focus();
          return;
        }
        const after = f.balance + value;
        const summary = after > 0 ? 'Còn phải thu ' + money(after) : after < 0 ? 'Còn thu dư ' + money(-after) : 'Hết công nợ (0 ₫)';
        pendingRefund = {
          folio_id: id,
          payment_id: source.value,
          amount: value,
          reason: cleanReason,
          ...(channel.disabled ? {} : { refund_method: channel.value })
        };
        $('refund-confirm-summary').textContent = `Hoàn ${money(value)} cho ${guest} từ phiếu ${source.value}`;
        $('refund-confirm-hint').textContent = `Lý do: ${cleanReason}. Sau khi hoàn: ${summary}. Đối soát số dư sẽ được đặt lại để kiểm tra.`;
        submitRow.hidden = true;
        confirmBox.hidden = false;
        $('refund-confirm-yes').focus();
      };
    }
    if ($('pay')) {
      const formEl = $('pay');
      const amountInput = $('pay-amount');
      const methodSelect = $('pay-method');
      const errorBox = $('pay-error');
      const confirmBox = $('pay-confirm');
      const submitRow = $('pay-submit-row');
      let pendingPayload = null;

      const resetConfirm = () => {
        confirmBox.hidden = true;
        submitRow.hidden = false;
        pendingPayload = null;
      };

      const syncMethodPills = () => {
        formEl.querySelectorAll('[data-method-pick]').forEach(btn => {
          const active = btn.dataset.methodPick === methodSelect.value;
          btn.classList.toggle('is-selected', active);
          btn.setAttribute('aria-pressed', String(active));
        });
      };

      formEl.querySelectorAll('[data-quick-amount]').forEach(btn => {
        btn.onclick = () => {
          amountInput.value = btn.dataset.quickAmount;
          errorBox.textContent = '';
          resetConfirm();
        };
      });

      formEl.querySelectorAll('[data-method-pick]').forEach(btn => {
        btn.onclick = () => {
          methodSelect.value = btn.dataset.methodPick;
          syncMethodPills();
          resetConfirm();
        };
      });

      methodSelect.onchange = () => {
        syncMethodPills();
        resetConfirm();
      };
      amountInput.oninput = () => {
        errorBox.textContent = '';
        resetConfirm();
      };

      formEl.onsubmit = e => {
        e.preventDefault();
        errorBox.textContent = '';
        const amount = Number(amountInput.value);
        const method = methodSelect.value;
        if (!Number.isSafeInteger(amount) || amount <= 0) {
          errorBox.textContent = 'Số tiền thu phải là số nguyên dương (VND).';
          amountInput.focus();
          return;
        }
        if (amount > f.balance) {
          errorBox.textContent = `Số tiền thu không được vượt quá số dư hiện tại (${money(f.balance)}).`;
          amountInput.focus();
          return;
        }
        if (!Object.hasOwn(methods, method)) {
          errorBox.textContent = 'Phương thức thanh toán không hợp lệ.';
          return;
        }

        // Reuse the same request_id if retrying the exact same draft submission
        const reqId = (pendingPayload && pendingPayload.amount === amount && pendingPayload.method === method)
          ? pendingPayload.request_id
          : newRequestId();
        pendingPayload = { folio_id: id, amount, method, request_id: reqId };

        const afterBalance = f.balance - amount;
        $('pay-confirm-summary').textContent = `${money(amount)} · ${methods[method]} · ${guest} (${id})`;
        $('pay-confirm-hint').textContent = `${r.status === 'CONFIRMED' ? 'Ghi nhận tiền cọc' : 'Ghi nhận thanh toán phòng'}. Số dư dự kiến sau khi thu: ${afterBalance === 0 ? '0 ₫ (Đã đủ tiền)' : money(afterBalance)}.`;
        submitRow.hidden = true;
        confirmBox.hidden = false;
        $('pay-confirm-yes').focus();
      };

      $('pay-confirm-no').onclick = resetConfirm;
      $('pay-confirm-yes').onclick = () => {
        if (!pendingPayload) return;
        run('pay', pendingPayload, 'Đã ghi nhận khoản thu ' + money(pendingPayload.amount), id, $('pay-confirm-yes'), 'Đang ghi nhận thu…');
      };
    }

    if ($('reconcile')) {
      $('reconcile').onclick = () => run('reconcile', { id: r.id }, 'Đã đối soát số dư folio ' + id, id, $('reconcile'), 'Đang đối soát…');
    }

    if ($('issue')) {
      const triggerWrap = $('issue-trigger-wrap');
      const confirmBox = $('issue-confirm');
      $('issue').onclick = () => {
        triggerWrap.hidden = true;
        confirmBox.hidden = false;
        $('issue-confirm-yes').focus();
      };
      $('issue-confirm-no').onclick = () => {
        confirmBox.hidden = true;
        triggerWrap.hidden = false;
      };
      $('issue-confirm-yes').onclick = () => {
        run('issueInvoice', { folio_id: id }, 'Đã phát hành hóa đơn VAT', id, $('issue-confirm-yes'), 'Đang phát hành…');
      };
    }

    if (invoice) {
      if ($('preview-a4-btn')) {
        $('preview-a4-btn').onclick = () => openA4Preview(invoice, f);
      }
      if ($('print-a4-btn')) {
        $('print-a4-btn').onclick = () => printInvoiceA4(invoice, f);
      }
    }
  }

  async function run(action, body, message, id, triggerBtn = null, loadingText = '') {
    if (busy) return;
    busy = true;
    const restoreBtn = HotelAPI.ui.setButtonBusy(triggerBtn, loadingText);
    let result;
    try {
      result = await window.HotelAPI.submit($('dialog-body'), action, { ...body, revision: data?.revision });
    } finally {
      busy = false;
      restoreBtn();
    }
    if (action === 'snapshot') HotelAPI.ui.setPageLoading(false);
    if (result.error) {
      if (!data) {
        $('summary').textContent = result.error.message;
        HotelAPI.ui.renderError($('page-error'), {
          title: 'Không thể tải dữ liệu thanh toán',
          message: result.error.message,
          backHref: 'index.html'
        });
      } else if (dialog.open) {
        const errBox = $('drawer-error') || $('pay-error');
        if (errBox) {
          errBox.textContent = result.error.message;
          errBox.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
        }
      }
      return toast(result.error.message, 'error');
    }
    if (result.data?.role === 'Buồng phòng') {
      location.replace('buong-phong.html');
      return;
    }
    data = result.data;
    if ($('page-error')) $('page-error').hidden = true;
    render();
    if (dialog.open && ['openShift','closeShift'].includes(action)) openShiftPanel();
    if (id && dialog.open && can('billing')) {
      openFolio(id, { openInvoice: action === 'issueInvoice' });
    }
    if (message) toast(message, 'success');
  }

  document.querySelectorAll('[data-role-btn]').forEach(btn => {
    btn.onclick = () => {
      menu(false);
      run('role', { role: btn.dataset.roleBtn }, 'Đã chuyển sang vai trò ' + btn.dataset.roleBtn, null, btn);
    };
  });
  document.querySelectorAll('[data-switch-housekeeping]').forEach(btn => {
    btn.onclick = () => {
      menu(false);
      run('role', { role: 'Buồng phòng' }, 'Đã chuyển sang vai trò Buồng phòng', null, btn);
    };
  });

  run('snapshot').then(() => {
    if (!data || !can('billing')) return;
    window.watchHotelTime?.(()=>busy ? null : data, next=>{ data = next; render(); });
    const params = new URLSearchParams(location.search);
    const invoiceParam = params.get('invoice');
    const folioParam = params.get('folio');
    const targetId = invoiceParam
      ? rows.find(x => x.invoice?.id === invoiceParam)?.f.id
      : folioParam;
    if (targetId || invoiceParam) {
      openFolio(targetId, { openInvoice: Boolean(invoiceParam) });
    }
  });
})();
