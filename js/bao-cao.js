(async () => {
  'use strict';

  const $ = id => document.getElementById(id);
  const money = n => (Number.isFinite(n) ? Math.round(n) : 0).toLocaleString('vi-VN') + ' ₫';
  const shortMoney = n => {
    const abs = Math.abs(Number(n) || 0);
    if (abs >= 1000000) return (n / 1000000).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + 'tr';
    if (abs >= 1000) return Math.round(n / 1000).toLocaleString('vi-VN') + 'k';
    return String(Math.round(n || 0));
  };
  const day = iso => iso.split('-').reverse().join('/');
  const shortDay = iso => iso.slice(8, 10) + '/' + iso.slice(5, 7);
  const pct = n => (Number.isFinite(n) ? n : 0).toLocaleString('vi-VN') + '%';
  const esc = s => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

  const methods = { CASH: 'Tiền mặt', CARD: 'Thẻ', TRANSFER: 'Chuyển khoản' };
  const roleDesc = {
    Admin: 'Quyền quản trị đầy đủ: tổng hợp doanh thu, thực thu, công nợ và công suất theo khoảng ngày',
    'Kế toán': 'Quyền kế toán: xem báo cáo tài chính, công suất và truy xuất folio đối soát',
    'Lễ tân': 'Vai trò lễ tân không truy cập báo cáo tài chính tổng hợp',
    'Khách': 'Cổng khách chỉ xem thông tin đặt phòng cá nhân tại Tổng quan'
  };

  const dialog = $('record-dialog');
  const drawer = HotelAPI.ui?.bindDrawer ? HotelAPI.ui.bindDrawer(dialog, $('close'), $('toast')) : null;
  let data;
  let timer;
  let busy = false;
  let chartMode = 'finance';
  let currentReport = null;

  function toast(message, tone) {
    const el = $('toast');
    if (!el) return;
    if (HotelAPI.ui?.toast) {
      HotelAPI.ui.toast(el, message, tone);
      return;
    }
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('is-visible'), 3200);
  }

  function menu(open) {
    for (const id of ['sidebar-rail', 'rail-backdrop']) {
      const node = $(id);
      if (node) node.classList.toggle('is-open', open);
    }
    const openBtn = $('mobile-menu-open');
    if (openBtn) openBtn.setAttribute('aria-expanded', String(open));
    if (open && $('mobile-menu-close')?.focus) $('mobile-menu-close').focus();
  }

  $('mobile-menu-open').onclick = () => menu(true);
  $('mobile-menu-close').onclick = $('rail-backdrop').onclick = () => menu(false);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') menu(false);
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) location.reload();
  });

  if (!drawer) {
    $('close').onclick = () => dialog.close();
    dialog.onclick = e => {
      if (e.target === dialog) dialog.close();
    };
  }

  function resolveFolioMeta(folioId) {
    const f = data.folios.find(x => x.id === folioId);
    const r = f && data.reservations.find(x => x.id === f.reservation_id);
    const g = r && data.guests.find(x => x.id === r.guest_id);
    const rm = r && data.rooms.find(x => x.id === r.room_id);
    return { f, r, g, rm };
  }

  function details(d) {
    $('dialog-title').textContent = 'Ngày ' + day(d.date);
    $('dialog-subtitle').textContent =
      d.occupied + '/' + d.totalRooms + ' phòng đang ở · Công suất ' + pct(d.pct);

    const summaryEl = $('dialog-summary');
    if (summaryEl) {
      summaryEl.innerHTML =
        '<div class="billing-drawer-summary">' +
          '<div class="billing-summary-tile">' +
            '<span class="billing-summary-label">Doanh thu ngày</span>' +
            '<strong class="billing-summary-val tabular">' + money(d.revenue) + '</strong>' +
          '</div>' +
          '<div class="billing-summary-tile is-ok">' +
            '<span class="billing-summary-label">Thực thu ngày</span>' +
            '<strong class="billing-summary-val tabular">' + money(d.received) + '</strong>' +
          '</div>' +
          '<div class="billing-summary-tile ' + (d.debt > 0 ? 'is-due' : '') + '">' +
            '<span class="billing-summary-label">Công nợ hiện tại</span>' +
            '<strong class="billing-summary-val tabular">' + money(d.debt) + '</strong>' +
          '</div>' +
        '</div>' +
        (d.provisional > 0
          ? '<p class="report-drawer-note tabular">Gồm <strong>' + money(d.provisional) + '</strong> tạm tính từ khách đang lưu trú.</p>'
          : '');
    }

    const body = $('dialog-body');
    body.replaceChildren();

    for (const id of d.folios) {
      const { f, r, g, rm } = resolveFolioMeta(id);
      if (!f) continue;
      const debt = Math.max(f.balance, 0);
      const isLive = r && r.status === 'CHECKED_IN';
      const a = document.createElement('a');
      a.href = 'thanh-toan.html?folio=' + encodeURIComponent(id);
      a.className = 'report-folio-card';
      a.innerHTML =
        '<div class="report-folio-head">' +
          '<span class="report-folio-id tabular">' + esc(id) + ' · Phòng ' + esc(rm ? rm.number : '—') + '</span>' +
          '<span class="status-badge ' + (isLive ? 'status-badge--info' : 'status-badge--ok') + '">' +
            (isLive ? 'Đang ở (tạm tính)' : 'Đã trả phòng') +
          '</span>' +
        '</div>' +
        '<div class="report-folio-guest">' + esc(g ? g.name : f.reservation_id) + '</div>' +
        '<div class="report-folio-foot tabular">' +
          '<span>Phát sinh <strong>' + money(f.total) + '</strong></span>' +
          '<span class="' + (debt > 0 ? 'report-val-due' : 'report-val-ok') + '">' +
            (debt > 0 ? 'Còn nợ ' + money(debt) : 'Đã đủ') +
          '</span>' +
        '</div>';
      body.append(a);
    }

    for (const id of d.payments) {
      const p = data.payments.find(x => x.id === id);
      if (!p) continue;
      const { g, rm } = resolveFolioMeta(p.folio_id);
      const a = document.createElement('a');
      a.href = 'thanh-toan.html?folio=' + encodeURIComponent(p.folio_id);
      a.className = 'report-folio-card report-folio-card--payment';
      a.innerHTML =
        '<div class="report-folio-head">' +
          '<span class="report-folio-id tabular">' + esc(p.id) + ' · ' + esc(p.folio_id) + '</span>' +
          '<span class="status-badge status-badge--ok">' + (p.kind === 'REFUND' ? 'Hoàn phiếu '+esc(p.original_payment_id) : p.kind === 'DEPOSIT' ? 'Tiền cọc' : 'Thanh toán') + '</span>' +
        '</div>' +
        '<div class="report-folio-guest">' +
          esc(g ? g.name : p.folio_id) + (rm ? ' · Phòng ' + esc(rm.number) : '') +
        '</div>' +
        '<div class="report-folio-foot tabular">' +
          '<span>' + esc(methods[p.method] || p.method) + (p.paid_at ? ' · ' + esc(p.paid_at.slice(11, 16)) : '') + '</span>' +
          '<strong>' + (p.kind==='REFUND'?'−':'+') + money(p.amount) + '</strong>' +
        '</div>';
      body.append(a);
    }

    if (!body.childElementCount) {
      const empty = document.createElement('div');
      empty.className = 'catalog-empty-state state-inline-empty';
      empty.textContent = 'Không có hồ sơ nhận phòng hoặc khoản thu phát sinh trong ngày ' + day(d.date) + '.';
      body.append(empty);
    }

    if (drawer) drawer.open();
    else dialog.showModal();
  }

  function renderChart(report) {
    const stage = $('report-chart-stage');
    const legend = $('report-chart-legend');
    const title = $('report-chart-heading');
    const subtitle = $('report-chart-subtitle');
    if (!stage || !report) return;

    const { days, from, to } = report;
    const isFinance = chartMode === 'finance';
    if ($('mode-finance')) $('mode-finance').setAttribute('aria-pressed', String(isFinance));
    if ($('mode-occupancy')) $('mode-occupancy').setAttribute('aria-pressed', String(!isFinance));

    if (title) {
      title.textContent = isFinance ? 'Biểu đồ doanh thu & thực thu' : 'Biểu đồ công suất phòng theo ngày';
    }
    if (subtitle) {
      subtitle.textContent = days.length + ' ngày từ ' + day(from) + ' đến ' + day(to);
    }

    const width = 680;
    const height = 232;
    const pad = { top: 24, right: 24, bottom: 32, left: 54 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxTicks = days.length > 14 ? 6 : days.length;
    const stride = Math.max(1, Math.ceil((days.length - 1) / Math.max(1, maxTicks - 1)));
    const showTick = idx => idx === 0 || idx === days.length - 1 || (idx % stride === 0 && days.length - 1 - idx >= Math.ceil(stride / 2));

    if (isFinance) {
      if (legend) {
        legend.innerHTML =
          '<span class="legend-item"><span class="legend-swatch report-swatch--rev" aria-hidden="true"></span><span>Doanh thu phát sinh</span></span>' +
          '<span class="legend-item"><span class="legend-swatch report-swatch--rec" aria-hidden="true"></span><span>Thực thu trong ngày</span></span>';
      }

      const rawMax = days.reduce((m, d) => Math.max(m, d.revenue, d.received), 0);
      const niceMax = rawMax > 0 ? Math.ceil(rawMax / 1000000) * 1000000 : 1000000;
      const min = Math.floor(Math.min(0,...days.map(d=>d.received))/1000000)*1000000;
      const scale = plotH/(niceMax-min);
      const zero = pad.top + niceMax*scale;
      const ticks = min<0 ? [min,min/2,0,niceMax/2,niceMax] : [0,niceMax/4,niceMax/2,3*niceMax/4,niceMax];
      let svg = '<svg class="chart-svg report-chart-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Biểu đồ doanh thu và thực thu theo ngày">';

      for (const val of ticks) {
        const y = (zero - val * scale).toFixed(1);
        if (val && Math.abs(val*scale)<18) continue;
        svg += '<line x1="' + pad.left + '" y1="' + y + '" x2="' + (width - pad.right) + '" y2="' + y + '" class="' + (val === 0 ? 'chart-grid-line chart-baseline' : 'chart-grid-line') + '" />';
        svg += '<text x="' + (pad.left - 10) + '" y="' + (Number(y) + 4) + '" text-anchor="end" class="chart-axis-text">' + esc(shortMoney(val)) + '</text>';
      }

      const slotW = plotW / Math.max(1, days.length);
      const groupW = Math.min(34, Math.max(6, slotW * 0.68));
      const gap = Math.max(1.5, Math.min(4, groupW * 0.14));
      const barW = Math.max(2, (groupW - gap) / 2);

      days.forEach((d, idx) => {
        const cx = pad.left + idx * slotW + slotW / 2;
        const revH = d.revenue * scale;
        const recH = d.received * scale;
        const x1 = cx - groupW / 2;
        const x2 = x1 + barW + gap;
        const y1 = zero - revH;
        const y2 = zero - Math.max(0,recH);

        svg += '<g class="report-bar-group" data-chart-date="' + esc(d.date) + '">';
        svg += '<rect x="' + (cx - slotW / 2).toFixed(1) + '" y="' + pad.top + '" width="' + slotW.toFixed(1) + '" height="' + plotH + '" class="chart-point-hit" />';
        if (revH > 0) {
          svg += '<rect x="' + x1.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, revH).toFixed(1) + '" rx="4" class="report-bar-rev"><title>' + esc(day(d.date) + ' · Doanh thu ' + money(d.revenue)) + '</title></rect>';
        }
        if (recH !== 0) {
          svg += '<rect x="' + x2.toFixed(1) + '" y="' + y2.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, Math.abs(recH)).toFixed(1) + '" rx="4" class="report-bar-rec"><title>' + esc(day(d.date) + ' · Thực thu ' + money(d.received)) + '</title></rect>';
        }
        if (revH === 0 && recH === 0) {
          svg += '<rect x="' + (cx - groupW / 4).toFixed(1) + '" y="' + (zero - 2).toFixed(1) + '" width="' + (groupW / 2).toFixed(1) + '" height="2" rx="1" class="report-bar-zero" />';
        }
        svg += '</g>';

        if (showTick(idx)) {
          const anchor = idx === 0 ? 'start' : idx === days.length - 1 ? 'end' : 'middle';
          svg += '<text x="' + cx.toFixed(1) + '" y="' + (height - 9) + '" text-anchor="' + anchor + '" class="chart-axis-text">' + esc(shortDay(d.date)) + '</text>';
        }
      });

      svg += '</svg>';
      stage.innerHTML = svg;
      return;
    }

    // Occupancy line + area chart
    if (legend) {
      legend.innerHTML =
        '<span class="legend-item"><span class="legend-swatch" aria-hidden="true"></span><span>Công suất phòng (%) theo tổng phòng từng ngày</span></span>';
    }

    let svg = '<svg class="chart-svg report-chart-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Biểu đồ công suất phòng theo ngày">';
    svg += '<defs><linearGradient id="reportOccGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1B493D" stop-opacity="0.18" /><stop offset="100%" stop-color="#1B493D" stop-opacity="0.01" /></linearGradient></defs>';

    for (const tick of [0, 25, 50, 75, 100]) {
      const y = (pad.top + plotH - (tick / 100) * plotH).toFixed(1);
      svg += '<line x1="' + pad.left + '" y1="' + y + '" x2="' + (width - pad.right) + '" y2="' + y + '" class="' + (tick === 0 ? 'chart-grid-line chart-baseline' : 'chart-grid-line') + '" />';
      svg += '<text x="' + (pad.left - 10) + '" y="' + (Number(y) + 4) + '" text-anchor="end" class="chart-axis-text">' + tick + '%</text>';
    }

    const stepX = days.length > 1 ? plotW / (days.length - 1) : 0;
    const pts = days.map((d, idx) => ({
      d,
      idx,
      x: days.length === 1 ? pad.left + plotW / 2 : pad.left + idx * stepX,
      y: pad.top + plotH - (d.pct / 100) * plotH
    }));

    if (pts.length > 1) {
      const lineD = pts.map((p, i) => (i === 0 ? 'M ' : 'L ') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
      const areaD = lineD + ' L ' + pts[pts.length - 1].x.toFixed(1) + ' ' + (pad.top + plotH) + ' L ' + pts[0].x.toFixed(1) + ' ' + (pad.top + plotH) + ' Z';
      svg += '<path d="' + areaD + '" fill="url(#reportOccGrad)" />';
      svg += '<path d="' + lineD + '" class="chart-line" />';
    }

    for (const p of pts) {
      svg += '<g class="report-bar-group" data-chart-date="' + esc(p.d.date) + '">';
      svg += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (days.length <= 10 ? '4.5' : '3') + '" class="chart-point-dot"><title>' + esc(day(p.d.date) + ' · ' + p.d.occupied + '/' + p.d.totalRooms + ' phòng (' + pct(p.d.pct) + ')') + '</title></circle>';
      svg += '</g>';
      if (showTick(p.idx)) {
        const anchor = p.idx === 0 && pts.length > 1 ? 'start' : p.idx === pts.length - 1 && pts.length > 1 ? 'end' : 'middle';
        svg += '<text x="' + p.x.toFixed(1) + '" y="' + (height - 9) + '" text-anchor="' + anchor + '" class="chart-axis-text">' + esc(shortDay(p.d.date)) + '</text>';
      }
    }

    svg += '</svg>';
    stage.innerHTML = svg;
  }

  function renderInsights(report) {
    const box = $('report-insights');
    if (!box) return;
    box.replaceChildren();

    const { days, totals: t } = report;
    if (!days.length) return;

    const peakOcc = days.reduce((best, cur) => (cur.pct >= best.pct ? cur : best), days[0]);
    const topDebt = days.reduce((best, cur) => (cur.debt > best.debt ? cur : best), days[0]);
    const topReceived = days.reduce((best, cur) => (cur.received > best.received ? cur : best), days[0]);
    const confirmedRev = Math.max(0, t.revenue - t.provisional);
    const provShare = t.revenue > 0 ? Math.round((t.provisional * 1000) / t.revenue) / 10 : 0;

    // Insight 1: Peak Occupancy
    const peakCard = document.createElement('div');
    peakCard.className = 'day-detail-item';
    peakCard.innerHTML =
      '<div class="day-detail-top">' +
        '<span class="day-detail-heading">Cao điểm công suất</span>' +
        '<span class="day-detail-badge tabular">' + pct(peakOcc.pct) + '</span>' +
      '</div>' +
      '<p class="day-detail-desc tabular">Ngày <strong>' + day(peakOcc.date) + '</strong> đạt ' + peakOcc.occupied + '/' + peakOcc.totalRooms + ' phòng đang ở.</p>';
    const peakBtn = document.createElement('button');
    peakBtn.type = 'button';
    peakBtn.className = 'inline-action-link inline-action-link--accent';
    peakBtn.textContent = 'Xem chi tiết ngày ' + shortDay(peakOcc.date);
    peakBtn.onclick = () => details(peakOcc);
    peakCard.append(peakBtn);
    box.append(peakCard);

    // Insight 2: Revenue Split (Settled vs Provisional)
    const revCard = document.createElement('div');
    revCard.className = 'day-detail-item';
    revCard.innerHTML =
      '<div class="day-detail-top">' +
        '<span class="day-detail-heading">Cơ cấu doanh thu kỳ</span>' +
        '<span class="day-detail-badge day-detail-badge--warn tabular">' + pct(provShare) + ' tạm tính</span>' +
      '</div>' +
      '<p class="day-detail-desc tabular">Đã trả phòng: <strong>' + money(confirmedRev) + '</strong> · Đang ở: <strong>' + money(t.provisional) + '</strong>.</p>' +
      '<div class="metric-bar report-split-bar" aria-hidden="true"><span style="width:' + Math.min(100, provShare) + '%"></span></div>';
    box.append(revCard);

    // Insight 3: Priority Debt or Top Collection Day
    const focusCard = document.createElement('div');
    if (topDebt.debt > 0) {
      focusCard.className = 'day-detail-item day-detail-item--alert';
      focusCard.innerHTML =
        '<div class="day-detail-top">' +
          '<span class="day-detail-heading">Tâm điểm công nợ</span>' +
          '<span class="day-detail-badge day-detail-badge--danger tabular">' + money(topDebt.debt) + '</span>' +
        '</div>' +
        '<p class="day-detail-desc tabular">Các hồ sơ nhận ngày <strong>' + day(topDebt.date) + '</strong> đang có số dư cần thu cao nhất trong kỳ.</p>';
      const debtBtn = document.createElement('button');
      debtBtn.type = 'button';
      debtBtn.className = 'inline-action-link';
      debtBtn.textContent = 'Mở hồ sơ ngày ' + shortDay(topDebt.date);
      debtBtn.onclick = () => details(topDebt);
      focusCard.append(debtBtn);
    } else {
      focusCard.className = 'day-detail-item';
      focusCard.innerHTML =
        '<div class="day-detail-top">' +
          '<span class="day-detail-heading">Dòng tiền thực thu</span>' +
          '<span class="day-detail-badge tabular">' + money(topReceived.received) + '</span>' +
        '</div>' +
        '<p class="day-detail-desc tabular">' +
          (topReceived.received > 0
            ? 'Ngày <strong>' + day(topReceived.date) + '</strong> ghi nhận thực thu cao nhất kỳ (' + topReceived.payments.length + ' giao dịch).'
            : 'Không có ngày nào thu nhiều hơn số tiền hoàn.') +
        '</p>';
      if (topReceived.received > 0) {
        const recBtn = document.createElement('button');
        recBtn.type = 'button';
        recBtn.className = 'inline-action-link inline-action-link--accent';
        recBtn.textContent = 'Xem giao dịch ' + shortDay(topReceived.date);
        recBtn.onclick = () => details(topReceived);
        focusCard.append(recBtn);
      }
    }
    box.append(focusCard);
  }

  function render(range, announce = false) {
    const result = HotelAPI.report(data, range);
    for (const id of ['metrics', 'days', 'dialog-body']) {
      if ($(id)) $(id).replaceChildren();
    }
    if ($('dialog-summary')) $('dialog-summary').innerHTML = '';
    if ($('report-insights')) $('report-insights').replaceChildren();
    if ($('report-chart-stage')) $('report-chart-stage').innerHTML = '';

    const hasError = Boolean(result.error);
    $('error').hidden = !hasError;
    $('daily').hidden = $('metrics').hidden = hasError;
    if ($('analytics')) $('analytics').hidden = hasError;

    if (hasError) {
      currentReport = null;
      $('summary').textContent = 'Chưa hiển thị báo cáo';
      const errBox = $('error');
      errBox.replaceChildren?.();
      const msgSpan = document.createElement('span');
      msgSpan.textContent = result.error.message;
      const resetRangeBtn = document.createElement('button');
      resetRangeBtn.type = 'button';
      resetRangeBtn.className = 'btn-secondary stay-btn-sm';
      resetRangeBtn.textContent = 'Về 7 ngày gần nhất';
      resetRangeBtn.onclick = () => render({}, true);
      if (typeof errBox.append === 'function') {
        errBox.textContent = '';
        errBox.append(msgSpan, resetRangeBtn);
      } else {
        errBox.textContent = result.error.message;
      }
      return;
    }

    currentReport = result.data;
    const { days, totals: t, from, to, first, today } = result.data;
    for (const id of ['from', 'to']) {
      Object.assign($(id), { min: first, max: today, value: result.data[id] });
    }

    $('summary').textContent = day(from) + ' – ' + day(to) + ' · ' + days.length + ' ngày phân tích';
    if ($('range-bounds')) {
      $('range-bounds').textContent = 'Phạm vi dữ liệu khả dụng: ' + day(first) + ' – ' + day(today);
    }
    if ($('daily-count-pill')) {
      $('daily-count-pill').textContent = days.length + ' ngày';
    }

    const params = new URLSearchParams({ from, to });
    try {
      history.replaceState(null, '', '?' + params);
    } catch { /* file:// */ }

    // Highlight active quick-range buttons
    const isFull30 = from === first && to === today;
    const isDefault7 = days.length === Math.min(7, data.occupancy30Days.length) && to === today;
    if ($('month')) $('month').setAttribute('aria-pressed', String(isFull30));
    if ($('clear')) $('clear').setAttribute('aria-pressed', String(isDefault7 && !isFull30));

    // Tier 2: 4-Card KPI Strip
    const paymentCount = days.reduce((sum, d) => sum + d.payments.length, 0);
    const folioCount = days.reduce((sum, d) => sum + d.folios.length, 0);
    const collectedRatio = t.revenue > 0 ? Math.min(100, Math.round((t.received * 1000) / t.revenue) / 10) : 0;

    const kpis = [
      {
        label: 'Doanh thu',
        value: money(t.revenue),
        note: 'Tạm tính ' + money(t.provisional) + ' · ' + folioCount + ' hồ sơ',
        cardCls: 'metric-cell metric-cell--primary',
        iconCls: 'metric-icon metric-icon--accent',
        barPct: Math.max(0,collectedRatio),
        icon: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />'
      },
      {
        label: 'Thực thu',
        value: money(t.received),
        note: paymentCount + ' giao dịch · Thu trừ hoàn',
        cardCls: 'metric-cell',
        iconCls: 'metric-icon metric-icon--ok',
        icon: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><path d="m9 11 3 3L22 4" />'
      },
      {
        label: 'Công nợ',
        value: money(t.debt),
        note: t.debt > 0 ? 'Còn phải thu của hồ sơ kỳ này' : 'Không có công nợ tồn đọng',
        cardCls: t.debt > 0 ? 'metric-cell metric-cell--alert' : 'metric-cell',
        iconCls: t.debt > 0 ? 'metric-icon metric-icon--danger' : 'metric-icon metric-icon--stone',
        icon: '<rect width="20" height="14" x="2" y="5" rx="2" /><line x1="2" x2="22" y1="10" y2="10" />'
      },
      {
        label: 'Công suất',
        value: pct(t.pct),
        note: t.occupied + '/' + t.totalRooms + ' lượt phòng theo ngày',
        cardCls: 'metric-cell',
        iconCls: 'metric-icon metric-icon--warm',
        barPct: Math.min(100, t.pct),
        icon: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" />'
      }
    ];

    for (const k of kpis) {
      const card = document.createElement('article');
      card.className = k.cardCls;
      card.innerHTML =
        '<div class="metric-top">' +
          '<span class="metric-label">' + k.label + '</span>' +
          '<span class="' + k.iconCls + '" aria-hidden="true">' +
            '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
              k.icon +
            '</svg>' +
          '</span>' +
        '</div>' +
        '<strong class="metric-value billing-kpi-value tabular">' + k.value + '</strong>' +
        (k.barPct !== undefined
          ? '<div class="metric-bar" aria-hidden="true"><span style="width:' + k.barPct + '%"></span></div>'
          : '') +
        '<span class="metric-delta tabular">' + k.note + '</span>';
      $('metrics').append(card);
    }

    // Tier 3: Chart & Highlights
    renderChart(result.data);
    renderInsights(result.data);

    // Tier 4: Daily Rows (1 direct <button> per day inside #days for test & QA contract)
    for (const d of days.slice().reverse()) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'report-day-row tabular' + (d.debt > 0 ? ' is-debt' : '') + (d.date === today ? ' is-today' : '');
      row.dataset.date = d.date;

      const docCount = d.folios.length + d.payments.length;
      const docLabel = docCount
        ? (d.folios.length ? d.folios.length + ' folio' : '') +
          (d.folios.length && d.payments.length ? ' · ' : '') +
          (d.payments.length ? d.payments.length + ' giao dịch' : '')
        : 'Không phát sinh';

      row.innerHTML =
        '<span class="report-col-date">' +
          '<strong class="report-date-main">' + day(d.date) + '</strong>' +
          (d.date === today ? '<span class="status-badge status-badge--info report-today-tag">Hôm nay</span>' : '') +
        '</span>' +
        '<span class="report-col-occ">' +
          '<span class="report-occ-text">' + d.occupied + '/' + d.totalRooms + ' phòng · <strong>' + pct(d.pct) + '</strong></span>' +
          '<span class="report-occ-track" aria-hidden="true"><span style="width:' + Math.min(100, d.pct) + '%"></span></span>' +
        '</span>' +
        '<span class="report-col-money col-right" data-label="Doanh thu">' +
          '<strong>' + money(d.revenue) + '</strong>' +
          (d.provisional > 0 ? '<span class="report-sub-note">Tạm ' + shortMoney(d.provisional) + '</span>' : '') +
        '</span>' +
        '<span class="report-col-money col-right" data-label="Thực thu">' +
          '<strong class="' + (d.received > 0 ? 'report-val-ok' : 'report-val-muted') + '">' + money(d.received) + '</strong>' +
        '</span>' +
        '<span class="report-col-money col-right" data-label="Công nợ">' +
          '<strong class="' + (d.debt > 0 ? 'report-val-due' : 'report-val-muted') + '">' + money(d.debt) + '</strong>' +
        '</span>' +
        '<span class="report-col-docs col-right">' +
          '<span class="status-badge ' + (docCount ? 'status-badge--neutral' : 'report-badge-empty') + '">' + esc(docLabel) + '</span>' +
          '<svg class="report-row-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>' +
        '</span>';

      row.onclick = () => details(d);
      $('days').append(row);
    }

    if (announce) toast('Đã cập nhật báo cáo', 'success');
  }

  function syncNavGroups() {
    document.querySelectorAll('[data-nav-group]').forEach(group => {
      if (typeof group.querySelectorAll !== 'function') return;
      const items = [...group.querySelectorAll('[data-nav-permission]')];
      group.hidden = items.length === 0 || items.every(item => item.hidden);
    });
  }

  function refresh(range) {
    const allowed = data.permissions.includes('reports');
    const totalRooms = data.hotel?.totalRooms ?? data.rooms.length;
    const timePart = data.now.slice(11, 16);
    const dayFull = day(data.now.slice(0, 10));

    $('desk').hidden = $('billing').hidden = !allowed;
    if ($('schedule-link')) $('schedule-link').hidden = !data.permissions.includes('calendar') || !allowed;
    $('back').hidden = allowed;
    if ($('restricted-view')) $('restricted-view').hidden = allowed;

    $('mobile-role-badge').textContent = data.role;
    $('rail-session-meta').textContent = timePart + ' · ' + dayFull.slice(0, 5);
    if ($('brand-sub')) $('brand-sub').textContent = 'Boutique · ' + totalRooms + ' phòng';
    if ($('footer-role-pill')) $('footer-role-pill').textContent = data.role;
    if ($('footer-role-desc')) $('footer-role-desc').textContent = roleDesc[data.role] || '';
    if ($('footer-session-meta')) $('footer-session-meta').textContent = 'Phiên ' + timePart + ', ' + dayFull;
    HotelAPI.ui?.syncAccountChrome?.(data);

    document.querySelectorAll('[data-nav-permission]').forEach(el => {
      el.hidden = !data.permissions.includes(el.dataset.navPermission);
    });
    syncNavGroups();
    document.querySelectorAll('[data-role-btn]').forEach(el => {
      el.setAttribute('aria-pressed', String(el.dataset.roleBtn === data.role));
    });

    if (!allowed) {
      currentReport = null;
      for (const id of ['metrics', 'days', 'dialog-body']) {
        if ($(id)) $(id).replaceChildren();
      }
      if ($('dialog-summary')) $('dialog-summary').innerHTML = '';
      if ($('report-insights')) $('report-insights').replaceChildren();
      if ($('report-chart-stage')) $('report-chart-stage').innerHTML = '';
      if ($('restricted-desc')) {
        $('restricted-desc').textContent =
          'Vai trò ' + data.role + ' không có quyền xem doanh thu, thực thu và công nợ toàn khách sạn. Chuyển sang Kế toán để đối chiếu báo cáo hoặc quay về Tổng quan.';
      }
      $('summary').textContent = 'Chỉ Admin và Kế toán được xem báo cáo.';
      return;
    }

    const params = new URLSearchParams(location.search);
    render(range ?? { from: params.get('from') ?? undefined, to: params.get('to') ?? undefined });
  }

  async function switchRole(nextRole, triggerBtn) {
    if (!data || busy) return;
    menu(false);
    busy = true;
    const restoreBtn = HotelAPI.ui?.setButtonBusy ? HotelAPI.ui.setButtonBusy(triggerBtn) : () => {};
    let result;
    try {
      result = await hotelApi('role', { role: nextRole, revision: data.revision });
    } finally {
      restoreBtn();
      busy = false;
    }
    if (result.error) return toast(result.error.message, 'error');
    if (result.data?.role === 'Buồng phòng') {
      location.replace?.('buong-phong.html');
      return;
    }
    data = result.data;
    refresh();
    toast('Đã chuyển sang vai trò ' + data.role, 'success');
  }

  $('range').onsubmit = e => {
    e.preventDefault();
    render({ from: $('from').value, to: $('to').value }, true);
  };
  $('clear').onclick = () => render({}, true);
  $('month').onclick = () => render({ from: HotelAPI.report(data).data.first }, true);

  if ($('mode-finance')) {
    $('mode-finance').onclick = () => {
      chartMode = 'finance';
      if (currentReport) renderChart(currentReport);
    };
  }
  if ($('mode-occupancy')) {
    $('mode-occupancy').onclick = () => {
      chartMode = 'occupancy';
      if (currentReport) renderChart(currentReport);
    };
  }
  if ($('report-chart-stage')) {
    $('report-chart-stage').onclick = e => {
      const target = e.target?.closest?.('[data-chart-date]');
      if (!target || !currentReport) return;
      const found = currentReport.days.find(d => d.date === target.dataset.chartDate);
      if (found) details(found);
    };
  }
  if ($('switch-accountant')) {
    $('switch-accountant').onclick = () => switchRole('Kế toán', $('switch-accountant'));
  }

  document.querySelectorAll('[data-role-btn]').forEach(btn => {
    btn.onclick = () => switchRole(btn.dataset.roleBtn, btn);
  });
  document.querySelectorAll('[data-switch-housekeeping]').forEach(btn => {
    btn.onclick = () => switchRole('Buồng phòng', btn);
  });

  const result = await hotelApi();
  HotelAPI.ui?.setPageLoading?.(false);
  if (result.error) {
    $('summary').textContent = result.error.message;
    if ($('page-error') && HotelAPI.ui?.renderError) {
      HotelAPI.ui.renderError($('page-error'), {
        title: 'Không thể tải báo cáo vận hành',
        message: result.error.message,
        backHref: 'index.html'
      });
    } else {
      if ($('restricted-view')) $('restricted-view').hidden = false;
      if ($('switch-accountant')) $('switch-accountant').hidden = true;
    }
    $('back').hidden = false;
    return;
  }
  if (result.data?.role === 'Buồng phòng') {
    location.replace?.('buong-phong.html');
    return;
  }
  data = result.data;
  refresh();
  window.watchHotelTime?.(()=>busy ? null : data, next=>{
    const r = currentReport;
    const from = $('from').value, to = $('to').value;
    const rolling = r && r.to===r.today && [7,30].includes(r.days.length);
    data = next;
    const bounds = HotelAPI.report(data).data;
    refresh(rolling ? {from:r.days.length===30 ? bounds.first : undefined} :
      r && r.from>=bounds.first ? {from:r.from,to:r.to} : {});
    if (!r || from!==r.from || to!==r.to) {
      $('from').value = from;
      $('to').value = to;
    }
  });
})();
