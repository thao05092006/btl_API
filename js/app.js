/* ==========================================================================
   Khách sạn An Nhiên — Tổng quan khách sạn (index.html) Controller
   Pure vanilla JavaScript, offline-first, accessible keyboard & screen-reader UI.
   ========================================================================== */

(async function () {
  'use strict';

  var DATA = {
    formatVnd: amount => Math.round(amount).toLocaleString('vi-VN') + ' đ',
    formatPctVi: pct => String(Math.round(pct*10)/10).replace('.', ',') + '%'
  };
  var state, busy = false;
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  async function request(action, params = {}, errorBox, scope = els.dialogBody) {
    if (busy) return false;
    busy = true;
    try {
      const result = await window.HotelAPI.submit(scope,action,{...params, revision:state?.revision});
      if (result.error) {
        if (errorBox) errorBox.textContent = result.error.message;
        else showToast(result.error.message, 'error');
        return false;
      }
      if (result.data?.role === 'Buồng phòng') {
        if (window.location?.replace) window.location.replace('buong-phong.html');
        return false;
      }
      state = window.dashboardState(result.data,action === 'reset' ? {} : state);
      DATA.INITIAL = result.data;
      return true;
    } finally { busy = false; }
  }
  var sortConfig = { key: 'checkoutTime', dir: 'asc' };
  var lastOpener = null;
  var lastOpenerSelector = null;
  var toastTimer = null;

  var mobileMq = window.matchMedia('(max-width: 1023px)');

  /* Role Permission Guards */
  function canViewStay() { return state.permissions.includes('dashboard'); }
  function canOperateStay() { return state.permissions.includes('operate'); }
  function canViewBooking(role,id) { return state.arrivals.some(a => a.id === id); }
  function canOperateBooking() { return canOperateStay(); }
  function canReconcileAccounting() { return state.permissions.includes('reconcile') && !canOperateStay(); }

  /* DOM Cache */
  var els = {
    appShell: document.getElementById('app-shell'),
    brandSub: document.getElementById('brand-sub'),
    railNavStaff: document.getElementById('rail-nav-staff'),
    railNavGuest: document.getElementById('rail-nav-guest'),
    skipLink: document.querySelector('.skip-link'),
    mobileBar: document.querySelector('.mobile-bar'),
    mainContent: document.getElementById('main-content'),
    rail: document.getElementById('sidebar-rail'),
    backdrop: document.getElementById('rail-backdrop'),
    mobileMenuOpen: document.getElementById('mobile-menu-open'),
    mobileMenuClose: document.getElementById('mobile-menu-close'),
    mobileRoleBadge: document.getElementById('mobile-role-badge'),
    heroHeadline: document.getElementById('hero-headline'),
    heroBody: document.getElementById('hero-body'),
    heroActions: document.getElementById('hero-actions'),
    roleBanner: document.getElementById('role-banner'),
    roleBannerText: document.getElementById('role-banner-text'),
    roleBannerReset: document.getElementById('role-banner-reset'),
    staffView: document.getElementById('staff-view'),
    guestView: document.getElementById('guest-view'),
    guestBookingCard: document.getElementById('guest-booking-card'),
    guestEmptyCard: document.getElementById('guest-empty-card'),
    guestEmptyRates: document.getElementById('guest-empty-rates'),
    guestEmptyBookBtn: document.getElementById('guest-empty-book-btn'),
    guestBookMoreBtn: document.getElementById('guest-book-more-btn'),
    guestRoomImg: document.getElementById('guest-room-img'),
    guestFallbackTitle: document.getElementById('guest-fallback-title'),
    guestFallbackSub: document.getElementById('guest-fallback-sub'),
    guestBannerTag: document.getElementById('guest-banner-tag'),
    guestBannerRate: document.getElementById('guest-banner-rate'),
    guestBookingTitle: document.getElementById('heading-guest-booking'),
    guestBookingSubtitle: document.getElementById('guest-booking-subtitle'),
    guestBookingStatus: document.getElementById('guest-booking-status'),
    guestRoomValue: document.getElementById('guest-room-value'),
    guestArrivalLabel: document.getElementById('guest-arrival-label'),
    guestArrivalTime: document.getElementById('guest-arrival-time'),
    guestStayDuration: document.getElementById('guest-stay-duration'),
    guestDepositLabel: document.getElementById('guest-deposit-label'),
    guestDepositValue: document.getElementById('guest-deposit-value'),
    guestBillBreakdown: document.getElementById('guest-bill-breakdown'),
    guestBalanceStrip: document.getElementById('guest-balance-strip'),
    guestBalanceNote: document.getElementById('guest-balance-note'),
    guestBalanceAmount: document.getElementById('guest-balance-amount'),
    guestOpenBookingBtn: document.getElementById('guest-open-booking-btn'),
    guestOtherSection: document.getElementById('guest-other-section'),
    guestOtherCount: document.getElementById('guest-other-count'),
    guestOtherBookings: document.getElementById('guest-other-bookings'),
    guestRoomStatusHeading: document.getElementById('guest-room-status-heading'),
    guestRoomStatusDesc: document.getElementById('guest-room-status-desc'),
    guestAvailableDesc: document.getElementById('guest-available-desc'),
    accountingSection: document.getElementById('accounting-section'),
    accountingSubtitle: document.getElementById('accounting-subtitle'),
    accountingKpis: document.getElementById('accounting-kpis'),
    accountingFoliosWrap: document.getElementById('accounting-folios-wrap'),
    accountingFoliosBadge: document.getElementById('accounting-folios-badge'),
    accountingFoliosTbody: document.getElementById('accounting-folios-tbody'),
    adminPulseSection: document.getElementById('admin-pulse-section'),
    adminPulseGrid: document.getElementById('admin-pulse-grid'),
    overdueAlertSection: document.getElementById('overdue-alert-section'),
    overdueAlertHeading: document.getElementById('heading-overdue-alert'),
    overdueAlertCount: document.getElementById('overdue-alert-count'),
    overdueAlertList: document.getElementById('overdue-alert-list'),
    receptionTasksSection: document.getElementById('reception-tasks-section'),
    receptionTasksSubtitle: document.getElementById('reception-tasks-subtitle'),
    receptionTasksGrid: document.getElementById('reception-tasks-grid'),
    railHousekeepingBtn: document.getElementById('rail-housekeeping-btn'),
    chartSubtitle: document.getElementById('chart-range-subtitle'),
    chartSvg: document.getElementById('occupancy-chart-svg'),
    chartStage: document.getElementById('chart-stage'),
    chartTooltip: document.getElementById('chart-tooltip'),
    chartPrevDayBtn: document.getElementById('chart-prev-day'),
    chartNextDayBtn: document.getElementById('chart-next-day'),
    chartDaySelect: document.getElementById('chart-day-select'),
    chartDataTbody: document.getElementById('chart-data-tbody'),
    dayDetailTitle: document.getElementById('heading-day-detail'),
    dayDetailWeekday: document.getElementById('day-detail-weekday'),
    dayDetailList: document.getElementById('day-detail-list'),
    jumpTodayBtn: document.getElementById('jump-today-btn'),
    departuresTbody: document.getElementById('departures-tbody'),
    departuresCountBadge: document.getElementById('departures-count-badge'),
    arrivalsList: document.getElementById('arrivals-list'),
    arrivalsCountBadge: document.getElementById('arrivals-count-badge'),
    currentRoleValue: document.getElementById('current-role-value'),
    currentRoleDesc: document.getElementById('current-role-desc'),
    railResetBtn: document.getElementById('rail-reset-btn'),
    panelResetBtn: document.getElementById('panel-reset-btn'),
    dialog: document.getElementById('record-dialog'),
    dialogTitle: document.getElementById('dialog-title'),
    dialogSubtitle: document.getElementById('dialog-subtitle'),
    dialogBody: document.getElementById('dialog-body'),
    dialogCloseBtn: document.getElementById('dialog-close-btn'),
    toast: document.getElementById('app-toast')
  };

  /* --------------------------------------------------------------------------
     Utilities
     -------------------------------------------------------------------------- */
  function createEl(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') node.className = attrs[k];
        else if (k === 'dataset') {
          Object.keys(attrs[k]).forEach(function (dk) {
            node.dataset[dk] = attrs[k][dk];
          });
        } else {
          node.setAttribute(k, attrs[k]);
        }
      });
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function createSvgEl(tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        node.setAttribute(k, String(attrs[k]));
      });
    }
    return node;
  }

  /* --------------------------------------------------------------------------
     GĐ2 Room Type Visual Media Registry (UI-only, never sent to API payload)
     -------------------------------------------------------------------------- */
  var ROOM_MEDIA_KEY = 'an_nhien_room_media_v1';
  var ROOM_PHOTO_PRESETS = [
    {
      id: 'linen',
      label: 'Tiêu chuẩn Ấm áp',
      specs: '24 m² · 1 giường Queen · Ánh sáng tự nhiên',
      gradient: 'linear-gradient(135deg, #EAE6DA 0%, #DFEAE4 55%, #EDE5D9 100%)',
      url: 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=960&q=80'
    },
    {
      id: 'balcony',
      label: 'Ban công Sân vườn',
      specs: '28 m² · Ban công hướng vườn · Bàn trà',
      gradient: 'linear-gradient(135deg, #E2ECE6 0%, #F1EBE0 60%, #E6DDD0 100%)',
      url: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=960&q=80'
    },
    {
      id: 'family',
      label: 'Gia đình Không gian mở',
      specs: '38 m² · 1 Queen + 1 giường đơn · Góc đọc sách',
      gradient: 'linear-gradient(135deg, #EFE7DC 0%, #E5ECE8 55%, #F3EBE0 100%)',
      url: 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=960&q=80'
    },
    {
      id: 'suite',
      label: 'Suite Vườn An Nhiên',
      specs: '48 m² · Phòng khách riêng · Bồn tắm đá',
      gradient: 'linear-gradient(135deg, #DCEAE2 0%, #EAE2D3 55%, #E0E7DF 100%)',
      url: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=960&q=80'
    },
    {
      id: 'oak',
      label: 'Tối giản Gỗ Sồi',
      specs: '26 m² · Nội thất gỗ sồi · Yên tĩnh',
      gradient: 'linear-gradient(135deg, #EFEBE3 0%, #E5DFD3 60%, #ECE6DB 100%)',
      url: 'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=960&q=80'
    },
    {
      id: 'botanical',
      label: 'Ánh nắng Thảo mộc',
      specs: '32 m² · Cửa kính lớn · Không gian xanh',
      gradient: 'linear-gradient(135deg, #DFECE4 0%, #EAF0E8 55%, #F2EDE3 100%)',
      url: 'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=960&q=80'
    }
  ];
  var DEFAULT_TYPE_PRESET = { T1: 'linen', T4: 'balcony', T7: 'family', T9: 'suite' };
  var roomMediaCache = (function () {
    try {
      const media = JSON.parse(window.sessionStorage.getItem(ROOM_MEDIA_KEY) ?? '{}');
      if (!media || typeof media !== 'object' || Array.isArray(media) ||
          Object.values(media).some(m=>typeof m?.presetId !== 'string' || typeof m.customUrl !== 'string')) throw new Error();
      return media;
    } catch (e) {
      HotelAPI.storageNotice('Không đọc được ảnh loại phòng. Đang dùng ảnh mặc định.',null,'media-alert');
      return {};
    }
  })();

  function persistRoomMedia(next) {
    try {
      const raw = JSON.stringify(next);
      window.sessionStorage.setItem(ROOM_MEDIA_KEY, raw);
      if (window.sessionStorage.getItem(ROOM_MEDIA_KEY) !== raw) throw new Error();
      roomMediaCache = next;
      HotelAPI.storageNotice(null,null,'media-alert');
      return true;
    } catch (e) {
      HotelAPI.storageNotice('Chưa xác nhận lưu ảnh loại phòng. Kiểm tra quyền lưu và dung lượng phiên.',null,'media-alert');
      return false;
    }
  }

  function getRoomMedia(typeId, fallbackIndex) {
    var saved = roomMediaCache[typeId];
    var defaultId = DEFAULT_TYPE_PRESET[typeId] || ROOM_PHOTO_PRESETS[(fallbackIndex || 0) % ROOM_PHOTO_PRESETS.length].id;
    var presetId = (saved && saved.presetId) || defaultId;
    var preset = ROOM_PHOTO_PRESETS.find(function (p) { return p.id === presetId; }) || ROOM_PHOTO_PRESETS[0];
    var customUrl = saved && typeof saved.customUrl === 'string' ? saved.customUrl.trim() : '';
    return {
      presetId: preset.id,
      label: preset.label,
      specs: preset.specs,
      gradient: preset.gradient,
      customUrl: customUrl,
      url: customUrl || preset.url
    };
  }

  function saveRoomMedia(typeId, presetId, customUrl) {
    if (!typeId) return;
    return persistRoomMedia({...roomMediaCache,[typeId]: {
      presetId: presetId || 'linen',
      customUrl: typeof customUrl === 'string' ? customUrl.trim() : ''
    }});
  }

  function createProgressiveImg(url, alt) {
    var img = createEl('img', { src: url, alt: alt || '', loading: 'lazy' });
    img.addEventListener('load', function () {
      if (img.naturalWidth > 0) img.classList.add('is-loaded');
    });
    img.addEventListener('error', function () {
      img.classList.remove('is-loaded');
    });
    if (img.complete && img.naturalWidth > 0) {
      img.classList.add('is-loaded');
    }
    return img;
  }

  function makeIcon(type) {
    var svg = createSvgEl('svg', {
      width: 14,
      height: 14,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.75,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    });
    if (type === 'alert') {
      svg.appendChild(createSvgEl('circle', { cx: 12, cy: 12, r: 10 }));
      svg.appendChild(createSvgEl('line', { x1: 12, x2: 12, y1: 8, y2: 12 }));
      svg.appendChild(createSvgEl('line', { x1: 12, x2: 12.01, y1: 16, y2: 16 }));
    } else if (type === 'clock') {
      svg.appendChild(createSvgEl('circle', { cx: 12, cy: 12, r: 10 }));
      svg.appendChild(createSvgEl('polyline', { points: '12 6 12 12 16 14' }));
    } else if (type === 'check') {
      svg.appendChild(createSvgEl('path', { d: 'M20 6 9 17l-5-5' }));
    } else if (type === 'user') {
      svg.appendChild(createSvgEl('path', { d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' }));
      svg.appendChild(createSvgEl('circle', { cx: 12, cy: 7, r: 4 }));
    } else if (type === 'plus') {
      svg.appendChild(createSvgEl('path', { d: 'M5 12h14' }));
      svg.appendChild(createSvgEl('path', { d: 'M12 5v14' }));
    } else if (type === 'bed') {
      svg.appendChild(createSvgEl('path', { d: 'M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8' }));
      svg.appendChild(createSvgEl('path', { d: 'M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4' }));
      svg.appendChild(createSvgEl('path', { d: 'M12 4v6' }));
      svg.appendChild(createSvgEl('path', { d: 'M2 18h20' }));
    } else if (type === 'users') {
      svg.appendChild(createSvgEl('path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }));
      svg.appendChild(createSvgEl('circle', { cx: 9, cy: 7, r: 4 }));
      svg.appendChild(createSvgEl('path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }));
      svg.appendChild(createSvgEl('path', { d: 'M16 3.13a4 4 0 0 1 0 7.75' }));
    } else if (type === 'arrow-left') {
      svg.appendChild(createSvgEl('path', { d: 'm12 19-7-7 7-7' }));
      svg.appendChild(createSvgEl('path', { d: 'M19 12H5' }));
    } else if (type === 'tag') {
      svg.appendChild(createSvgEl('path', { d: 'M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z' }));
      svg.appendChild(createSvgEl('circle', { cx: 7.5, cy: 7.5, r: 1, fill: 'currentColor' }));
    }
    return svg;
  }

  function showToast(message, tone) {
    if (!els.toast) return;
    if (window.HotelAPI?.ui?.toast) {
      window.HotelAPI.ui.toast(els.toast, message, tone, tone === 'error' ? 4600 : 3600);
      return;
    }
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 3600);
  }

  function setButtonBusy(btn, loadingText) {
    if (window.HotelAPI?.ui?.setButtonBusy) {
      return window.HotelAPI.ui.setButtonBusy(btn, loadingText);
    }
    if (!btn) return function () {};
    var prevText = btn.textContent;
    var prevDisabled = Boolean(btn.disabled);
    btn.disabled = true;
    btn.setAttribute('data-submitting', 'true');
    if (loadingText) btn.textContent = loadingText;
    return function () {
      btn.disabled = prevDisabled;
      btn.removeAttribute('data-submitting');
      if (loadingText) btn.textContent = prevText;
    };
  }

  function computeTodayStats() {
    var total = state.rooms.length;
    var vacant = state.rooms.filter(function (room) { return room.status === 'available'; });
    var available = vacant.length;
    var occupied = total - available;
    var waiting = state.arrivals.filter(function (a) { return a.status === 'waiting'; }).length;
    var overdueStays = state.stays.filter(function (s) { return s.status === 'overdue'; });
    var departingStays = state.stays.filter(function (s) { return s.status === 'departing'; });
    var pct = total ? Math.round((occupied / total) * 1000) / 10 : 0;
    var history = DATA.INITIAL.occupancy30Days;
    var change = history.length > 1 ? occupied - history[history.length - 2].occupied : 0;
    var yesterday = history.at(-2);
    var diffPct = yesterday ? Math.round((pct - yesterday.pct) * 10) / 10 : 0;

    return {
      change: change,
      vacantChange: yesterday ? available - ((yesterday.totalRooms ?? total) - yesterday.occupied) : 0,
      unreserved: vacant.filter(room => room.available_today ?? (!room.bookingId && room.housekeeping === 'CLEAN')).length,
      total: total,
      occupied: occupied,
      available: available,
      waiting: waiting,
      overdueStays: overdueStays,
      overdueCount: overdueStays.length,
      overdueFirst: overdueStays[0] || null,
      departingCount: departingStays.length,
      pct: pct,
      diffPct: diffPct
    };
  }

  function getSeriesForRange() {
    var all = DATA.INITIAL.occupancy30Days.slice();
    var stats = computeTodayStats();
    /* Reflect live simulated occupancy on today's point (26/12) */
    var lastIndex = all.length - 1;
    all[lastIndex] = Object.assign({}, all[lastIndex], {
      pct: stats.pct,
      occupied: stats.occupied,
      diffText: stats.diffPct === 0 ? 'Công suất bằng hôm qua' : stats.diffPct > 0
        ? 'Công suất cao hơn hôm qua ' + String(Math.abs(stats.diffPct)).replace('.', ',') + ' điểm phần trăm'
        : 'Công suất thấp hơn hôm qua ' + String(Math.abs(stats.diffPct)).replace('.', ',') + ' điểm phần trăm'
    });
    return state.rangeDays === 30 ? all : all.slice(-7);
  }


  function computeRoleOverview() {
    var data = DATA.INITIAL || {};
    var todayIso = (data.now || '').slice(0, 10);
    var localDay = function (stamp) {
      var ms = Date.parse(stamp);
      if (!Number.isFinite(ms)) return '';
      return new Date(ms + 7 * 3600000).toISOString().slice(0, 10);
    };
    var rooms = data.rooms || [];
    var reservations = data.reservations || [];
    var guests = data.guests || [];
    var folios = data.folios || [];
    var payments = data.payments || [];
    var invoices = data.invoices || [];
    var shifts = data.shifts || [];

    var occupiedIds = new Set(reservations.filter(function (r) { return r.status === 'CHECKED_IN'; }).map(function (r) { return r.room_id; }));
    var vacantRooms = rooms.filter(function (r) { return !occupiedIds.has(r.id); });
    var hk = {
      dirty: vacantRooms.filter(function (r) { return r.housekeeping === 'DIRTY'; }),
      cleaning: vacantRooms.filter(function (r) { return r.housekeeping === 'CLEANING'; }),
      inspection: vacantRooms.filter(function (r) { return r.housekeeping === 'INSPECTION'; }),
      maintenance: vacantRooms.filter(function (r) { return r.housekeeping === 'MAINTENANCE'; }),
      clean: vacantRooms.filter(function (r) { return r.housekeeping === 'CLEAN'; })
    };
    hk.attentionCount = hk.dirty.length + hk.cleaning.length + hk.inspection.length + hk.maintenance.length;

    var pendingServices = [];
    var openDebt = 0;
    var debtCount = 0;
    var refundDue = 0;
    var refundCount = 0;
    var unreconciledCount = 0;
    var awaitingInvoiceCount = 0;
    var priorityFolios = [];

    folios.forEach(function (f) {
      var r = reservations.find(function (x) { return x.id === f.reservation_id; });
      if (!r) return;
      var room = rooms.find(function (x) { return x.id === r.room_id; });
      var guest = guests.find(function (x) { return x.id === r.guest_id; });
      var activeStay = ['CHECKED_IN', 'CHECKED_OUT', 'CONFIRMED'].includes(r.status);

      if (f.balance > 0) {
        openDebt += f.balance;
        debtCount++;
      } else if (f.balance < 0) {
        refundDue += -f.balance;
        refundCount++;
      }
      if (activeStay && !f.reconciled) unreconciledCount++;
      var hasIssued = invoices.some(function (i) { return i.folio_id === f.id && i.status === 'ISSUED'; });
      if (r.status === 'CHECKED_OUT' && !hasIssued) awaitingInvoiceCount++;

      (f.service_requests || []).forEach(function (q) {
        if (q.status === 'PENDING' || q.status === 'ACCEPTED') {
          pendingServices.push({
            id: q.id,
            name: q.name,
            quantity: q.quantity,
            amount: q.amount,
            status: q.status,
            roomNumber: room ? room.number : '—',
            guestName: guest ? guest.name : 'Khách',
            stayId: r.stay_id || r.id,
            reservationId: r.id
          });
        }
      });

      var needsAttention = f.balance !== 0 || (activeStay && !f.reconciled) || (r.status === 'CHECKED_OUT' && !hasIssued);
      if (needsAttention) {
        var openKind = r.stay_id && state.stays.some(function (s) { return s.id === r.stay_id; }) ? 'stay'
          : (state.arrivals.some(function (a) { return a.id === r.id; }) ? 'booking' : 'link');
        priorityFolios.push({
          folioId: f.id,
          reservationId: r.id,
          stayId: r.stay_id,
          openKind: openKind,
          guestName: guest ? guest.name : 'Khách',
          roomNumber: room ? room.number : '—',
          status: r.status,
          total: f.total || 0,
          paidAmount: f.paid_amount || 0,
          balance: f.balance || 0,
          reconciled: Boolean(f.reconciled),
          hasIssued: hasIssued,
          priority: f.balance > 0 ? 1 : (f.balance < 0 ? 2 : (!f.reconciled ? 3 : 4))
        });
      }
    });

    priorityFolios.sort(function (a, b) {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return Math.abs(b.balance) - Math.abs(a.balance);
    });

    var receivedToday = 0;
    payments.forEach(function (p) {
      if (p.status !== 'SUCCEEDED') return;
      if (localDay(p.paid_at) !== todayIso) return;
      receivedToday += p.kind === 'REFUND' ? -p.amount : p.amount;
    });

    var activeShift = shifts.length && shifts[shifts.length - 1].status === 'OPEN'
      ? shifts[shifts.length - 1]
      : null;

    return {
      hk: hk,
      pendingServices: pendingServices,
      openDebt: openDebt,
      debtCount: debtCount,
      refundDue: refundDue,
      refundCount: refundCount,
      unreconciledCount: unreconciledCount,
      awaitingInvoiceCount: awaitingInvoiceCount,
      receivedToday: receivedToday,
      activeShift: activeShift,
      priorityFolios: priorityFolios
    };
  }

  function renderGuestServices() {
    const panel = document.getElementById('guest-services');
    if (!panel || DATA.INITIAL.role !== 'Khách') return;
    const data = DATA.INITIAL;
    const drafts = new Map(Array.from(panel.querySelectorAll('form'), form =>
      [form.dataset.id, [form.elements.service_id.value, form.elements.quantity.value]]));
    const openCount = data.reservations.reduce((sum, r) => {
      const orders = data.folios.find(f => f.reservation_id === r.id)?.service_requests || [];
      return sum + orders.filter(HotelAPI.openRequest).length;
    }, 0);
    const head = createEl('div', { className: 'section-header guest-service-head' });
    const headCopy = createEl('div');
    headCopy.append(
      createEl('h2', { className: 'section-title' }, 'Dịch vụ tại phòng'),
      createEl('p', { className: 'section-subtitle guest-service-lead' }, 'Gửi yêu cầu trực tiếp tới lễ tân và theo dõi trạng thái xử lý.')
    );
    head.append(headCopy);
    if (openCount > 0) {
      head.append(createEl('span', { className: 'status-badge status-badge--info tabular' }, openCount + ' đang xử lý'));
    }
    panel.replaceChildren(head);
    panel.hidden = true;
    for (const r of data.reservations) {
      const orders = data.folios.find(f => f.reservation_id === r.id)?.service_requests || [];
      if (r.status !== 'CHECKED_IN' && !orders.length) continue;
      panel.hidden = false;
      const room = data.rooms.find(x => x.id === r.room_id);
      panel.append(createEl('strong', { className: 'guest-service-room tabular' }, 'Phòng ' + room.number + ' · ' + r.id));
      if (r.status === 'CHECKED_IN') {
        const form = createEl('form', { className: 'guest-orders-list guest-service-form', dataset: { id: r.id } });
        const controls = createEl('div', { className: 'guest-service-controls' });
        const select = createEl('select', { name: 'service_id', className: 'form-control', 'aria-label': 'Dịch vụ' });
        const qtyWrap = createEl('div', { className: 'stay-qty-stepper guest-service-stepper' });
        const decBtn = createEl('button', { type: 'button', className: 'stay-qty-btn', 'aria-label': 'Giảm số lượng' }, '−');
        const qty = createEl('input', { name: 'quantity', type: 'number', min: 1, max: 99, required: '', value: 1, className: 'form-control stay-qty-input guest-service-qty tabular', 'aria-label': 'Số lượng' });
        const incBtn = createEl('button', { type: 'button', className: 'stay-qty-btn', 'aria-label': 'Tăng số lượng' }, '+');
        qtyWrap.append(decBtn, qty, incBtn);
        const catalog = data.services.filter(s => s.id !== 'S2');
        for (const s of catalog) select.append(createEl('option', { value: s.id }, s.name + ' · ' + DATA.formatVnd(s.unit_price)));
        const draft = drafts.get(r.id);
        if (draft) [select.value, qty.value] = draft;
        controls.append(select, qtyWrap);
        const send = createEl('button', { type: 'submit', className: 'btn-primary guest-service-submit' });
        const error = createEl('p', { role: 'alert', className: 'form-error' });
        const syncTotal = () => {
          const svc = catalog.find(s => s.id === select.value) || catalog[0];
          const count = Math.max(1, Math.min(99, Math.floor(Number(qty.value) || 1)));
          send.textContent = 'Gửi yêu cầu · ' + DATA.formatVnd((svc?.unit_price || 0) * count);
        };
        decBtn.onclick = () => {
          qty.value = String(Math.max(1, Math.floor(Number(qty.value) || 1) - 1));
          syncTotal();
        };
        incBtn.onclick = () => {
          qty.value = String(Math.min(99, Math.floor(Number(qty.value) || 1) + 1));
          syncTotal();
        };
        form.oninput = syncTotal;
        syncTotal();
        form.onsubmit = async e => {
          e.preventDefault();
          error.textContent = '';
          var restoreSend = setButtonBusy(send, 'Đang gửi…');
          try {
            if (await request('requestService', { id: r.id, service_id: select.value, quantity: Number(qty.value) }, error, form)) {
              qty.value = 1;
              renderAll();
              showToast('Đã gửi yêu cầu dịch vụ tới lễ tân.', 'success');
            }
          } finally {
            restoreSend();
          }
        };
        form.append(controls, createEl('small', { className: 'guest-service-note' }, 'Chỉ tính phí vào bảng kê khi lễ tân xác nhận đã thực hiện.'), send, error);
        panel.append(form);
      }
      for (const q of orders.slice().reverse()) {
        const statusTone = q.status === 'COMPLETED' ? 'ok'
          : (q.status === 'REJECTED' ? 'danger' : (q.status === 'ACCEPTED' ? 'info' : 'warn'));
        panel.append(createEl('p', {
          className: 'guest-service-row guest-service-row--' + statusTone + ' tabular',
          dataset: { serviceStatus: q.status }
        }, q.id + ' · ' + q.quantity + ' × ' + q.name + ' · ' + DATA.formatVnd(q.amount) + ' · ' +
          HotelAPI.serviceLabels[q.status] + (q.reason ? ' · ' + q.reason : '')));
      }
    }
  }

  function renderGuestView(personalBooking, stats) {
    renderGuestServices();
    if (els.guestRoomStatusHeading && els.guestRoomStatusHeading.parentElement) {
      els.guestRoomStatusHeading.parentElement.hidden = !personalBooking;
    }
    if (els.guestAvailableDesc) {
      els.guestAvailableDesc.textContent = stats.unreserved > 1
        ? 'Còn ' + stats.unreserved + ' phòng sạch sẵn sàng đặt ngay hôm nay.'
        : stats.unreserved === 1
          ? 'Hôm nay còn 1 phòng sạch sẵn sàng; chọn ngày khác khi đặt phòng để xem thêm lựa chọn.'
          : 'Hết phòng trống trong hôm nay — bạn có thể chọn ngày khác khi đặt phòng.';
    }

    if (els.guestBookingCard) els.guestBookingCard.hidden = !personalBooking;
    if (els.guestEmptyCard) els.guestEmptyCard.hidden = Boolean(personalBooking);

    /* Render empty-state rate showcase when guest has no bookings */
    if (!personalBooking && els.guestEmptyRates) {
      els.guestEmptyRates.replaceChildren();
      var todayIso = DATA.INITIAL.now.slice(0, 10);
      (DATA.INITIAL.room_types || []).forEach(function (t, idx) {
        var rate = window.HotelAPI.rateFor(DATA.INITIAL.rates || [], t.id, 'NIGHT', todayIso);
        var media = getRoomMedia(t.id, idx);
        var tile = createEl('div', { className: 'guest-empty-rate-tile' });
        tile.appendChild(createEl('span', { className: 'guest-empty-rate-name' }, t.name));
        tile.appendChild(createEl('span', { className: 'guest-empty-rate-spec' }, 'Tối đa ' + t.capacity + ' khách · ' + media.specs.split(' · ')[0]));
        tile.appendChild(createEl('strong', { className: 'guest-empty-rate-price tabular' }, rate ? DATA.formatVnd(rate.amount) + ' / đêm' : 'Liên hệ lễ tân'));
        els.guestEmptyRates.appendChild(tile);
      });
    }

    /* Render other personal bookings as structured interactive cards */
    var others = els.guestOtherBookings || document.getElementById('guest-other-bookings');
    if (others) {
      others.replaceChildren();
      if (personalBooking) {
        var otherList = state.arrivals.filter(function (b) { return b.id !== personalBooking.id; }).slice().reverse();
        otherList.forEach(function (b) {
          var tone = b.status === 'checked_in' ? 'status-badge--ok'
            : (b.status === 'checked_out' ? 'status-badge--neutral' : 'status-badge--info');
          var cardBtn = createEl('button', {
            type: 'button',
            className: 'guest-order-card',
            dataset: { openBooking: b.id }
          });

          var top = createEl('span', { className: 'guest-order-top' });
          top.appendChild(createEl('span', { className: 'guest-order-code tabular' }, b.id));
          top.appendChild(createEl('span', { className: 'status-badge ' + tone }, b.statusLabel));

          var main = createEl('span', { className: 'guest-order-room' }, 'Phòng ' + b.room + ' · ' + b.roomType);

          var foot = createEl('span', { className: 'guest-order-foot tabular' });
          foot.appendChild(createEl('span', { className: 'guest-order-dates' }, b.arrivalDate.slice(0, 5) + ' – ' + b.checkoutDate.slice(0, 5) + ' · ' + b.durationLabel));
          foot.appendChild(createEl('strong', { className: 'guest-order-price' }, DATA.formatVnd(b.total)));

          cardBtn.append(top, main, foot);
          others.appendChild(cardBtn);
        });
      }
      (state.closedBookings || []).forEach(function (b) {
        var card = createEl('div', {className:'guest-order-card'});
        card.appendChild(createEl('strong', null, b.id + ' · ' + b.statusLabel));
        if (b.refunded) card.appendChild(createEl('span', null, 'Đã hoàn · ' + DATA.formatVnd(b.refunded)));
        card.appendChild(createEl('span', null, b.refundDue
          ? 'Cọc chờ hoàn sau đối soát · ' + DATA.formatVnd(b.refundDue)
          : 'Không còn công nợ'));
        others.appendChild(card);
      });
      var hasOthers = others.childElementCount > 0;
      others.hidden = !hasOthers;
      if (els.guestOtherSection) els.guestOtherSection.hidden = !hasOthers;
      if (els.guestOtherCount) els.guestOtherCount.textContent = others.childElementCount + ' đơn';
    }

    if (!personalBooking) return;

    var isCheckedIn = personalBooking.status === 'checked_in';
    var isCheckedOut = personalBooking.status === 'checked_out';
    var totalCharge = personalBooking.total;
    var balance = personalBooking.balance;
    var shortStart = personalBooking.arrivalDate.slice(0, 5);
    var totalOrders = state.arrivals.length;

    if (els.guestBookingTitle) {
      els.guestBookingTitle.textContent = 'Đặt phòng của bạn · ' + personalBooking.id;
    }
    if (els.guestBookingSubtitle) {
      els.guestBookingSubtitle.textContent = isCheckedOut
        ? personalBooking.guest + ' · Đã trả phòng'
        : isCheckedIn
          ? 'Khách lưu trú: ' + personalBooking.guest + ' · Đã hoàn tất nhận phòng'
          : personalBooking.guest + ' · Nhận phòng lúc ' + personalBooking.arrivalTime + ' ngày ' + personalBooking.arrivalDate;
    }
    if (els.guestBookingStatus) {
      els.guestBookingStatus.textContent = '';
      var statusCls = isCheckedIn ? 'status-badge--ok' : (isCheckedOut ? 'status-badge--neutral' : 'status-badge--info');
      els.guestBookingStatus.className = 'status-badge ' + statusCls;
      els.guestBookingStatus.appendChild(makeIcon(isCheckedIn || isCheckedOut ? 'check' : 'user'));
      els.guestBookingStatus.appendChild(createEl('span', null, personalBooking.statusLabel));
    }
    if (els.guestRoomValue) {
      els.guestRoomValue.textContent = 'Phòng ' + personalBooking.room + ' · ' + personalBooking.roomType;
    }
    if (els.guestFallbackTitle) {
      els.guestFallbackTitle.textContent = 'Phòng ' + personalBooking.room + ' · ' + personalBooking.roomType;
    }
    var bookedRoom = (DATA.INITIAL.rooms || []).find(function (r) { return r.number === personalBooking.room; });
    var matchedType = bookedRoom
      ? (DATA.INITIAL.room_types || []).find(function (t) { return t.id === bookedRoom.room_type_id; })
      : (DATA.INITIAL.room_types || []).find(function (t) { return t.name === personalBooking.roomType; });
    var gMedia = getRoomMedia(matchedType ? matchedType.id : 'T1', 0);
    var bannerEl = document.getElementById('guest-room-banner');
    if (bannerEl) bannerEl.style.background = gMedia.gradient;
    if (els.guestFallbackSub) {
      els.guestFallbackSub.textContent = gMedia.specs;
    }
    if (els.guestBannerTag) {
      els.guestBannerTag.textContent = totalOrders > 1 ? 'Đơn gần nhất (' + totalOrders + ' đơn)' : 'Đặt phòng hiện tại';
    }
    if (els.guestBannerRate) {
      els.guestBannerRate.textContent = DATA.formatVnd(personalBooking.roomRate ?? personalBooking.roomAmount) + ' / đêm';
    }
    if (els.guestRoomImg && els.guestRoomImg.src !== gMedia.url) {
      els.guestRoomImg.classList.remove('is-loaded');
      els.guestRoomImg.src = gMedia.url;
      els.guestRoomImg.alt = 'Phòng ' + personalBooking.room + ' · ' + personalBooking.roomType + ' tại Khách sạn An Nhiên';
    }
    if (els.guestArrivalLabel) {
      els.guestArrivalLabel.textContent = isCheckedOut ? 'Trạng thái lưu trú'
        : (isCheckedIn ? 'Trạng thái nhận phòng' : 'Giờ nhận phòng dự kiến');
    }
    if (els.guestArrivalTime) {
      els.guestArrivalTime.textContent = isCheckedOut
        ? 'Đã trả phòng'
        : isCheckedIn
          ? 'Đã nhận phòng · ' + personalBooking.arrivalDate + ' (lịch ' + personalBooking.arrivalTime + ')'
          : personalBooking.arrivalTime + ' · ' + personalBooking.arrivalDate;
    }
    if (els.guestStayDuration) {
      els.guestStayDuration.textContent = personalBooking.durationLabel + ' (' + shortStart + ' – ' + personalBooking.checkoutDate + ')';
    }
    if (els.guestDepositLabel) {
      els.guestDepositLabel.textContent = personalBooking.paidAmount > 0 ? 'Đã thanh toán / Tổng tiền' : 'Tổng tiền lưu trú';
    }
    if (els.guestDepositValue) {
      els.guestDepositValue.textContent = personalBooking.paidAmount > 0
        ? DATA.formatVnd(personalBooking.paidAmount) + ' / ' + DATA.formatVnd(totalCharge)
        : DATA.formatVnd(totalCharge) + ' (đã gồm VAT)';
    }
    if (els.guestBillBreakdown) {
      var gServiceAmt = personalBooking.serviceAmount != null
        ? personalBooking.serviceAmount
        : Math.max(0, (personalBooking.surcharge || 0) - (personalBooking.lateFee || 0));
      var gLateFeeAmt = personalBooking.lateFee || 0;
      var breakdownRows = [
        ['Tiền phòng (' + personalBooking.durationLabel + ')', DATA.formatVnd(personalBooking.roomAmount), ''],
        ['Dịch vụ / Minibar', DATA.formatVnd(gServiceAmt), gServiceAmt === 0 ? ' guest-bill-row--muted' : ''],
        ['Phụ thu trả muộn', DATA.formatVnd(gLateFeeAmt), gLateFeeAmt === 0 ? ' guest-bill-row--muted' : ''],
        ['Tổng cộng (đã gồm VAT)', DATA.formatVnd(totalCharge), ' guest-bill-row--total'],
        ['Đã thanh toán', DATA.formatVnd(personalBooking.paidAmount), ' guest-bill-row--paid']
      ];
      els.guestBillBreakdown.replaceChildren();
      breakdownRows.forEach(function (pair) {
        var r = createEl('div', { className: 'guest-bill-row' + pair[2] });
        r.appendChild(createEl('span', null, pair[0]));
        r.appendChild(createEl('strong', null, pair[1]));
        els.guestBillBreakdown.appendChild(r);
      });
    }
    if (els.guestBalanceStrip && els.guestBalanceNote && els.guestBalanceAmount) {
      if (balance === 0) {
        els.guestBalanceStrip.className = 'guest-balance-strip guest-balance-strip--paid tabular';
        els.guestBalanceNote.textContent = 'Đã thanh toán đủ';
        els.guestBalanceAmount.textContent = '0 đ còn lại';
      } else if (balance < 0) {
        els.guestBalanceStrip.className = 'guest-balance-strip guest-balance-strip--credit tabular';
        els.guestBalanceNote.textContent = 'Thu dư';
        els.guestBalanceAmount.textContent = DATA.formatVnd(-balance);
      } else if (personalBooking.paidAmount > 0) {
        els.guestBalanceStrip.className = 'guest-balance-strip tabular';
        els.guestBalanceNote.textContent = 'Đã thanh toán ' + DATA.formatVnd(personalBooking.paidAmount) + ' · Còn thanh toán tại khách sạn';
        els.guestBalanceAmount.textContent = DATA.formatVnd(balance);
      } else {
        els.guestBalanceStrip.className = 'guest-balance-strip tabular';
        els.guestBalanceNote.textContent = 'Chưa thanh toán · Thanh toán tại quầy lễ tân';
        els.guestBalanceAmount.textContent = DATA.formatVnd(balance);
      }
    }
    if (els.guestOpenBookingBtn) {
      els.guestOpenBookingBtn.textContent = 'Xem chi tiết ' + personalBooking.id;
      els.guestOpenBookingBtn.setAttribute('data-open-booking', personalBooking.id);
    }
    if (els.guestRoomStatusHeading) {
      els.guestRoomStatusHeading.textContent = 'Tình trạng phòng ' + personalBooking.room;
    }
    if (els.guestRoomStatusDesc) {
      els.guestRoomStatusDesc.textContent = isCheckedOut
        ? 'Kỳ lưu trú đã kết thúc. Cảm ơn bạn đã chọn Khách sạn An Nhiên.'
        : isCheckedIn
          ? 'Phòng ' + personalBooking.room + ' đã hoàn tất bàn giao. Liên hệ lễ tân nếu bạn cần hỗ trợ thêm.'
          : personalBooking.roomReady;
    }
  }

  /* --------------------------------------------------------------------------
     Render: Permission-Filtered 7-Module Navigation & Guest Portal Chrome
     -------------------------------------------------------------------------- */
  function renderNavigation() {
    var perms = state.permissions || [];
    var isGuest = state.role === 'Khách';

    if (els.appShell) {
      if (isGuest) els.appShell.classList.add('is-guest-mode');
      else els.appShell.classList.remove('is-guest-mode');
    }
    if (els.brandSub) {
      els.brandSub.textContent = isGuest ? 'Cổng khách lưu trú' : 'Boutique · ' + state.rooms.length + ' phòng';
    }
    if (els.railNavStaff) {
      els.railNavStaff.hidden = isGuest;
    }
    if (els.railNavGuest) {
      els.railNavGuest.hidden = !isGuest;
    }

    document.querySelectorAll('[data-nav-permission]').forEach(function (item) {
      var need = item.getAttribute('data-nav-permission');
      item.hidden = !perms.includes(need);
    });

    document.querySelectorAll('[data-nav-group]').forEach(function (group) {
      var items = Array.prototype.slice.call(group.querySelectorAll('[data-nav-permission]'));
      group.hidden = items.length === 0 || items.every(function (el) { return el.hidden; });
    });
  }

  /* --------------------------------------------------------------------------
     Render: Header, Role Context, Metrics
     -------------------------------------------------------------------------- */
  function renderHeaderAndRole() {
    var stats = computeTodayStats();
    var roleInfo = DATA.INITIAL.roles[state.role] || DATA.INITIAL.roles.Admin;
    var personalBooking = state.role === 'Khách' ? state.arrivals.at(-1) : null;
    [els.panelResetBtn,els.railResetBtn].forEach(btn => { if(btn) btn.hidden = !!window.HOTEL_API_URL || !state.permissions.includes('reset'); });
    const {snapshotTime,snapshotDate} = DATA.INITIAL.hotel;
    const shortDate = snapshotDate.slice(0,5);
    document.querySelector('.workspace-footer-meta').textContent = 'Phiên '+snapshotTime+', '+snapshotDate;
    document.querySelector('.sim-meta').textContent = snapshotTime+' · '+shortDate;
    els.jumpTodayBtn.textContent = 'Về '+shortDate;
    document.getElementById('heading-accounting').textContent = 'Đối chiếu thanh toán trong ngày · '+shortDate;
    renderNavigation();
    window.HotelAPI?.ui?.syncAccountChrome?.(DATA.INITIAL);

    /* Sync role buttons in both rail & bottom panel */
    document.querySelectorAll('[data-role-btn]').forEach(function (btn) {
      var isActive = btn.getAttribute('data-role-btn') === state.role;
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    if (els.mobileRoleBadge) els.mobileRoleBadge.textContent = state.role;
    if (els.currentRoleValue) els.currentRoleValue.textContent = state.role;
    if (els.currentRoleDesc) els.currentRoleDesc.textContent = roleInfo.summary;

    /* Role Banner */
    if (state.role === 'Admin') {
      els.roleBanner.hidden = true;
    } else {
      els.roleBanner.hidden = false;
      els.roleBannerText.textContent = 'Đang xem với vai trò ' + state.role + ': ' + roleInfo.summary;
    }

    /* Always keep Guest View DOM synced from live state */
    renderGuestView(personalBooking, stats);

    /* Toggle Staff vs Guest layout & Role-specific layout mode */
    var isGuest = state.role === 'Khách';
    var roleViewKey = state.role === 'Lễ tân' ? 'reception'
      : (state.role === 'Kế toán' ? 'accounting' : (isGuest ? 'guest' : 'admin'));
    els.staffView.hidden = isGuest;
    els.staffView.setAttribute('data-role-view', roleViewKey);
    els.guestView.hidden = !isGuest;
    els.accountingSection.hidden = state.role !== 'Kế toán';
    if (els.adminPulseSection) els.adminPulseSection.hidden = state.role !== 'Admin';
    if (els.receptionTasksSection) els.receptionTasksSection.hidden = state.role !== 'Lễ tân';

    /* Header Copy & Primary Action */
    els.heroActions.textContent = '';

    if (isGuest) {
      var guestProfile = (DATA.INITIAL.guests || [])[0];
      if (personalBooking) {
        var orderCountNote = state.arrivals.length > 1 ? ' Bạn hiện có ' + state.arrivals.length + ' đơn đặt phòng.' : '';
        els.heroHeadline.textContent = 'Chào ' + personalBooking.guest + ' · Đặt phòng ' + personalBooking.id;
        els.heroBody.textContent = personalBooking.status === 'checked_in'
          ? 'Phòng ' + personalBooking.room + ' đã hoàn tất nhận phòng (lịch nhận ' + personalBooking.arrivalTime + ' ngày ' + personalBooking.arrivalDate + ').' + orderCountNote
          : 'Phòng ' + personalBooking.room + ' dự kiến nhận lúc ' + personalBooking.arrivalTime + ' ngày ' + personalBooking.arrivalDate + '. ' + personalBooking.roomReady + orderCountNote;
        if (personalBooking.status === 'checked_out') {
          els.heroBody.textContent = 'Bạn đã trả phòng. Cảm ơn bạn đã lưu trú tại Khách sạn An Nhiên.' + orderCountNote;
        }
      } else {
        els.heroHeadline.textContent = guestProfile ? ('Chào ' + guestProfile.name + ' · Đặt phòng An Nhiên') : 'Tra cứu & đặt phòng';
        els.heroBody.textContent = 'Bạn chưa có đặt phòng nào. Chọn ngày nhận – trả phòng để xem phòng còn trống và xác nhận ngay.';
      }
      const book = createEl('button', { type: 'button', id: 'guest-book', className: 'btn-primary' });
      book.appendChild(makeIcon('plus'));
      book.appendChild(createEl('span', null, 'Đặt phòng mới'));
      book.onclick = () => openGuestForm(book);
      els.heroActions.append(book);
      var guestLink = createEl('a', { href: '#lich-phong', className: 'btn-secondary' }, 'Phòng trống hôm nay');
      els.heroActions.appendChild(guestLink);
      return;
    }

    var overview = computeRoleOverview();

    /* Staff Roles — Tailored Headline, Context & Primary Action per Role */
    if (state.role === 'Kế toán') {
      els.heroHeadline.textContent = 'Tài chính & đối chiếu · ngày ' + shortDate;
      els.heroBody.textContent =
        DATA.INITIAL.hotel.snapshotWeekday + ', ' + DATA.INITIAL.hotel.snapshotDate + ', ' + DATA.INITIAL.hotel.snapshotTime + '. ' +
        'Công nợ mở ' + DATA.formatVnd(overview.openDebt) + ' (' + overview.debtCount + ' hồ sơ), ' +
        overview.unreconciledCount + ' hồ sơ chưa đối chiếu' +
        (overview.activeShift ? ' · Ca ' + overview.activeShift.id + ' đang mở.' : ' · Chưa mở ca quầy.');

      var accountStay = stats.overdueFirst || state.stays.find(s => s.balance > 0 && s.status !== 'occupied') || state.stays[0];
      if (accountStay) {
        var acctBtn = createEl('button', {
          type: 'button',
          className: 'btn-primary',
          dataset: { openStay: accountStay.id }
        }, 'Xem công nợ phòng ' + accountStay.room);
        els.heroActions.appendChild(acctBtn);
      }
      els.heroActions.appendChild(createEl('a', { href: 'thanh-toan.html', className: 'btn-secondary' }, 'Mở Folio & Hóa đơn'));
      return;
    }

    if (state.role === 'Lễ tân') {
      var firstWaiting = state.arrivals.find(function (a) { return a.status === 'waiting'; });
      els.heroHeadline.textContent = stats.overdueCount > 0
        ? 'Quầy lễ tân · ' + stats.overdueCount + ' phòng quá giờ cần xử lý'
        : (stats.waiting > 0
          ? 'Quầy lễ tân · ' + stats.waiting + ' khách chờ nhận phòng'
          : 'Quầy lễ tân · ' + stats.occupied + '/' + stats.total + ' phòng đang lưu trú');
      els.heroBody.textContent =
        DATA.INITIAL.hotel.snapshotWeekday + ', ' + DATA.INITIAL.hotel.snapshotDate + ', ' + DATA.INITIAL.hotel.snapshotTime + '. ' +
        stats.unreserved + ' phòng sạch sẵn sàng, ' +
        stats.departingCount + ' phòng sắp trả, ' +
        overview.pendingServices.length + ' yêu cầu dịch vụ đang chờ' +
        (overview.hk.attentionCount > 0 ? ' và ' + overview.hk.attentionCount + ' phòng cần xử lý vệ sinh.' : '.');

      if (stats.overdueFirst) {
        var deskOverdueBtn = createEl('button', {
          type: 'button',
          id: 'primary-cta-btn',
          className: 'btn-primary',
          dataset: { openStay: stats.overdueFirst.id }
        });
        deskOverdueBtn.appendChild(makeIcon('clock'));
        deskOverdueBtn.appendChild(createEl('span', null, 'Xử lý trả phòng quá giờ'));
        els.heroActions.appendChild(deskOverdueBtn);
      } else if (firstWaiting) {
        var deskCheckinBtn = createEl('button', {
          type: 'button',
          id: 'primary-cta-btn',
          className: 'btn-primary',
          dataset: { openBooking: firstWaiting.id }
        });
        deskCheckinBtn.appendChild(makeIcon('user'));
        deskCheckinBtn.appendChild(createEl('span', null, 'Đón khách phòng ' + firstWaiting.room));
        els.heroActions.appendChild(deskCheckinBtn);
      } else {
        els.heroActions.appendChild(createEl('a', { href: '#lich-phong', className: 'btn-secondary' }, 'Mở Lịch phòng'));
      }
      els.heroActions.appendChild(createEl('a', { href: 'dat-phong.html', className: 'btn-secondary' }, 'Đặt phòng mới'));
      return;
    }

    /* Admin Role — Executive Hotel Overview */
    els.heroHeadline.textContent = 'Hôm nay có ' + stats.occupied + '/' + stats.total + ' phòng đang ở';
    var overduePhrase = stats.overdueCount > 0
      ? stats.overdueCount + ' trường hợp trả phòng quá giờ.'
      : 'không còn trường hợp trả phòng quá giờ.';
    els.heroBody.textContent =
      DATA.INITIAL.hotel.snapshotWeekday + ', ' +
      DATA.INITIAL.hotel.snapshotDate + ', ' +
      DATA.INITIAL.hotel.snapshotTime + '. Còn ' +
      stats.available + ' phòng không có khách ở (' + stats.unreserved + ' sẵn sàng), ' +
      stats.waiting + ' khách chờ nhận phòng và ' +
      overduePhrase;

    if (stats.overdueFirst) {
      var ctaBtn = createEl('button', {
        type: 'button',
        id: 'primary-cta-btn',
        className: 'btn-primary',
        dataset: { openStay: stats.overdueFirst.id }
      });
      ctaBtn.appendChild(makeIcon('clock'));
      ctaBtn.appendChild(createEl('span', null, 'Xử lý trả phòng quá giờ'));
      els.heroActions.appendChild(ctaBtn);
    } else {
      var doneBtn = createEl('a', {
        href: '#lich-phong',
        className: 'btn-secondary'
      }, 'Mở Lịch phòng');
      els.heroActions.appendChild(doneBtn);
    }
  }

  function renderMetrics() {
    var stats = computeTodayStats();
    var occEl = document.querySelector('[data-metric="occupancy"]');
    var occDelta = document.querySelector('[data-metric-delta="occupancy"]');
    var occCount = document.querySelector('[data-metric="occupied"]');
    var occCountDelta = document.querySelector('[data-metric-delta="occupied"]');
    var availEl = document.querySelector('[data-metric="available"]');
    var availDelta = document.querySelector('[data-metric-delta="available"]');
    var waitEl = document.querySelector('[data-metric="waiting"]');
    var waitDelta = document.querySelector('[data-metric-delta="waiting"]');

    if (occEl) occEl.textContent = DATA.formatPctVi(stats.pct);
    var bar = document.querySelector('.metric-bar span');
    if (bar) bar.style.width = stats.pct + '%';
    if (occDelta) {
      var sign = stats.diffPct >= 0 ? '+' : '−';
      occDelta.textContent = stats.diffPct === 0 ? 'Bằng hôm qua' : sign + String(Math.abs(stats.diffPct)).replace('.', ',') + '% so với hôm qua';
      occDelta.className = 'metric-delta tabular ' + (stats.diffPct >= 0 ? 'metric-delta--up' : '');
    }
    if (occCount) occCount.textContent = String(stats.occupied);
    if (occCountDelta) {
      var dOcc = stats.change;
      occCountDelta.textContent = (dOcc >= 0 ? '+' : '−') + Math.abs(dOcc) + ' phòng';
    }
    if (availEl) availEl.textContent = String(stats.available);
    if (availDelta) {
      var dAvail = stats.vacantChange;
      availDelta.textContent = (dAvail >= 0 ? '+' : '−') + Math.abs(dAvail) + ' phòng';
    }
    if (waitEl) waitEl.textContent = String(stats.waiting);
    if (waitDelta && DATA.INITIAL.hotel.previousWaiting == null) waitDelta.textContent = 'Trong hôm nay';
    else if (waitDelta) {
      var dWait = stats.waiting - DATA.INITIAL.hotel.previousWaiting;
      waitDelta.textContent = (dWait >= 0 ? '+' : '−') + Math.abs(dWait) + ' lượt';
    }
  }

  /* --------------------------------------------------------------------------
     Render: Interactive SVG Occupancy Chart + Accessible Data Table
     -------------------------------------------------------------------------- */
  function renderChart() {
    var series = getSeriesForRange();
    var hasSelected = series.some(function (d) { return d.date === state.selectedDate; });
    if (!hasSelected) {
      state.selectedDate = series[series.length - 1].date;
    }

    /* Update segmented range buttons & subtitle */
    document.querySelectorAll('[data-chart-range]').forEach(function (btn) {
      var active = Number(btn.getAttribute('data-chart-range')) === state.rangeDays;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    if (els.chartSubtitle) {
      els.chartSubtitle.textContent = series.length + ' ngày từ ' + series[0].date + ' đến ' + DATA.INITIAL.hotel.snapshotDate;
    }

    /* SVG Geometry (adapts viewBox width on narrow viewports so SVG text stays readable >= 12px) */
    var svg = els.chartSvg;
    svg.textContent = '';

    if (els.chartTooltip) {
      els.chartTooltip.classList.remove('is-visible');
      els.chartTooltip.setAttribute('aria-hidden', 'true');
    }

    var stageW = els.chartStage ? els.chartStage.clientWidth : 680;
    var isCompact = stageW > 0 && stageW < 480;
    var width = isCompact ? Math.max(300, Math.round(stageW)) : 680;
    var height = isCompact ? 168 : 232;
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);

    var pad = { top: isCompact ? 18 : 26, right: isCompact ? 12 : 28, bottom: isCompact ? 24 : 32, left: isCompact ? 34 : 46 };
    var plotW = width - pad.left - pad.right;
    var plotH = height - pad.top - pad.bottom;

    /* Gradient fill under line (Deep Botanical Moss — matches --accent) */
    var defs = createSvgEl('defs');
    var grad = createSvgEl('linearGradient', { id: 'occupancyGradient', x1: '0', y1: '0', x2: '0', y2: '1' });
    grad.appendChild(createSvgEl('stop', { offset: '0%', 'stop-color': '#1B493D', 'stop-opacity': '0.18' }));
    grad.appendChild(createSvgEl('stop', { offset: '100%', 'stop-color': '#1B493D', 'stop-opacity': '0.01' }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    /* Non-interactive visual layer hidden from AT so screen readers announce day buttons cleanly */
    var visualLayer = createSvgEl('g', { class: 'chart-visual-layer', 'aria-hidden': 'true' });

    /* Horizontal Gridlines & Y-Axis Labels (0%, 25%, 50%, 75%, 100%) */
    [0, 25, 50, 75, 100].forEach(function (tick) {
      var y = pad.top + plotH - (tick / 100) * plotH;
      visualLayer.appendChild(createSvgEl('line', {
        x1: pad.left,
        y1: y,
        x2: width - pad.right,
        y2: y,
        class: tick === 0 ? 'chart-grid-line chart-baseline' : 'chart-grid-line'
      }));
      var label = createSvgEl('text', {
        x: pad.left - 10,
        y: y + 4,
        'text-anchor': 'end',
        class: 'chart-axis-text'
      });
      label.textContent = tick + '%';
      visualLayer.appendChild(label);
    });

    /* Map data points to coordinates */
    var stepX = series.length > 1 ? plotW / (series.length - 1) : 0;
    var coords = series.map(function (item, idx) {
      var x = pad.left + idx * stepX;
      var y = pad.top + plotH - (item.pct / 100) * plotH;
      return { item: item, idx: idx, x: x, y: y };
    });

    /* Area + Line paths */
    var lineD = coords.map(function (c, i) {
      return (i === 0 ? 'M ' : 'L ') + c.x.toFixed(1) + ' ' + c.y.toFixed(1);
    }).join(' ');
    var areaD = lineD +
      ' L ' + coords[coords.length - 1].x.toFixed(1) + ' ' + (pad.top + plotH) +
      ' L ' + coords[0].x.toFixed(1) + ' ' + (pad.top + plotH) + ' Z';

    visualLayer.appendChild(createSvgEl('path', { d: areaD, class: 'chart-area' }));
    visualLayer.appendChild(createSvgEl('path', { d: lineD, class: 'chart-line' }));

    /* Selected vertical guide line */
    var selectedCoord = coords.find(function (c) { return c.item.date === state.selectedDate; }) || coords[coords.length - 1];
    visualLayer.appendChild(createSvgEl('line', {
      x1: selectedCoord.x,
      y1: pad.top,
      x2: selectedCoord.x,
      y2: pad.top + plotH,
      class: 'chart-guide-line'
    }));

    /* X-Axis Labels (bounding-box collision-free placement prioritizing selected date & boundaries) */
    var showDirectLabels = state.rangeDays === 7 && !isCompact;
    var tickStride = state.rangeDays === 30 ? (isCompact ? 7 : 5) : (isCompact ? 2 : 1);
    var labelHalfW = 20;
    var labelPad = 10;
    var placedBounds = [];
    var tickMeta = {};

    function getLabelBounds(c) {
      var anchor = 'middle';
      var left = c.x - labelHalfW;
      var right = c.x + labelHalfW;
      if (c.x - pad.left < 16) {
        anchor = 'start';
        left = c.x;
        right = c.x + labelHalfW * 2;
      } else if (width - pad.right - c.x < 16) {
        anchor = 'end';
        left = c.x - labelHalfW * 2;
        right = c.x;
      }
      return { anchor: anchor, left: left, right: right };
    }

    function tryPlaceTick(idx) {
      if (idx < 0 || idx >= coords.length || tickMeta[idx]) return;
      var b = getLabelBounds(coords[idx]);
      var collides = placedBounds.some(function (pb) {
        return b.left < pb.right + labelPad && pb.left < b.right + labelPad;
      });
      if (!collides) {
        tickMeta[idx] = b;
        placedBounds.push(b);
      }
    }

    /* Always show selected date first, then boundaries, then evenly spaced ticks */
    tryPlaceTick(selectedCoord.idx);
    tryPlaceTick(0);
    tryPlaceTick(coords.length - 1);
    for (var ti = tickStride; ti < coords.length - 1; ti += tickStride) {
      tryPlaceTick(ti);
    }

    coords.forEach(function (c) {
      var isSelected = c.item.date === state.selectedDate;
      if (tickMeta[c.idx]) {
        var xLabel = createSvgEl('text', {
          x: c.x,
          y: height - 10,
          'text-anchor': tickMeta[c.idx].anchor,
          class: isSelected ? 'chart-axis-text chart-axis-text--selected' : 'chart-axis-text'
        });
        xLabel.textContent = c.item.date;
        visualLayer.appendChild(xLabel);
      }
    });

    svg.appendChild(visualLayer);

    /* Interactive points group exposed cleanly to assistive tech & keyboard */
    var pointsLayer = createSvgEl('g', {
      class: 'chart-points-layer',
      role: 'group',
      'aria-label': 'Các ngày trên biểu đồ công suất'
    });

    coords.forEach(function (c) {
      var isSelected = c.item.date === state.selectedDate;

      /* Non-overlapping column hit band computed from midpoints between adjacent dates */
      var prevMid = c.idx === 0 ? pad.left : (coords[c.idx - 1].x + c.x) / 2;
      var nextMid = c.idx === coords.length - 1 ? (width - pad.right) : (c.x + coords[c.idx + 1].x) / 2;
      var inset = coords.length > 1 ? 0.5 : 0;
      var hitX = c.idx === 0 ? prevMid : prevMid + inset;
      var hitRight = c.idx === coords.length - 1 ? nextMid : nextMid - inset;
      var hitW = Math.max(2, hitRight - hitX);

      var group = createSvgEl('g', {
        class: 'chart-point-group',
        tabindex: isSelected ? '0' : '-1',
        role: 'button',
        'aria-pressed': isSelected ? 'true' : 'false',
        'aria-label': 'Ngày ' + c.item.date + ', ' + c.item.weekday + ': công suất ' + DATA.formatPctVi(c.item.pct) + ', ' + c.item.occupied + '/' + (c.item.totalRooms ?? state.rooms.length) + ' phòng đang ở',
        'data-point-date': c.item.date,
        'data-point-index': c.idx
      });

      /* Disjoint vertical column hit target (never overlaps neighbor points even at equal %) */
      group.appendChild(createSvgEl('rect', {
        x: hitX.toFixed(2),
        y: pad.top,
        width: hitW.toFixed(2),
        height: plotH,
        class: 'chart-point-hit'
      }));

      group.appendChild(createSvgEl('circle', {
        cx: c.x,
        cy: c.y,
        r: isSelected ? 11 : 9,
        class: 'chart-point-ring',
        'aria-hidden': 'true'
      }));

      group.appendChild(createSvgEl('circle', {
        cx: c.x,
        cy: c.y,
        r: isSelected ? 6 : (state.rangeDays === 7 ? 4.5 : 3.2),
        class: 'chart-point-dot',
        'aria-hidden': 'true'
      }));

      if (showDirectLabels || isSelected) {
        var labelX = Math.max(pad.left + 18, Math.min(width - pad.right - 18, c.x));
        var valLabel = createSvgEl('text', {
          x: labelX,
          y: Math.max(16, c.y - 12),
          'text-anchor': 'middle',
          class: 'chart-point-value',
          'aria-hidden': 'true'
        });
        valLabel.textContent = DATA.formatPctVi(c.item.pct);
        group.appendChild(valLabel);
      }

      function showPointTooltip() {
        var tip = els.chartTooltip;
        tip.textContent = '';
        tip.appendChild(createEl('strong', null, c.item.date + ' · ' + c.item.weekday));
        tip.appendChild(createEl('span', null, DATA.formatPctVi(c.item.pct) + ' (' + c.item.occupied + '/' + (c.item.totalRooms ?? state.rooms.length) + ' phòng)'));
        var leftPct = (c.x / width) * 100;
        var clampedLeft = Math.max(14, Math.min(86, leftPct));
        var topPct = (c.y / height) * 100;
        tip.style.left = clampedLeft + '%';
        tip.style.top = Math.max(18, topPct - 6) + '%';
        tip.classList.add('is-visible');
        tip.setAttribute('aria-hidden', 'false');
      }

      function hidePointTooltip() {
        els.chartTooltip.classList.remove('is-visible');
        els.chartTooltip.setAttribute('aria-hidden', 'true');
      }

      group.addEventListener('mouseenter', showPointTooltip);
      group.addEventListener('mouseleave', hidePointTooltip);
      group.addEventListener('focus', showPointTooltip);
      group.addEventListener('blur', hidePointTooltip);

      group.addEventListener('click', function () {
        selectChartDate(c.item.date, 'svg');
      });

      group.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          selectChartDate(c.item.date, 'svg');
        } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault();
          var nextIdx = ev.key === 'ArrowRight'
            ? Math.min(coords.length - 1, c.idx + 1)
            : Math.max(0, c.idx - 1);
          selectChartDate(coords[nextIdx].item.date, 'svg');
        } else if (ev.key === 'Home') {
          ev.preventDefault();
          selectChartDate(coords[0].item.date, 'svg');
        } else if (ev.key === 'End') {
          ev.preventDefault();
          selectChartDate(coords[coords.length - 1].item.date, 'svg');
        } else if (ev.key === 'Escape') {
          hidePointTooltip();
        }
      });

      pointsLayer.appendChild(group);
    });

    svg.appendChild(pointsLayer);

    /* Sync touch-friendly Day Stepper & Select Dropdown below chart */
    if (els.chartDaySelect) {
      els.chartDaySelect.textContent = '';
      series.forEach(function (d) {
        var opt = createEl('option', { value: d.date }, d.date + ' · ' + d.weekday + ' (' + DATA.formatPctVi(d.pct) + ')');
        if (d.date === state.selectedDate) opt.selected = true;
        els.chartDaySelect.appendChild(opt);
      });
    }
    if (els.chartPrevDayBtn) {
      els.chartPrevDayBtn.disabled = selectedCoord.idx <= 0;
    }
    if (els.chartNextDayBtn) {
      els.chartNextDayBtn.disabled = selectedCoord.idx >= coords.length - 1;
    }

    /* Populate accessible table alternative with interactive date-selection buttons */
    els.chartDataTbody.textContent = '';
    series.slice().reverse().forEach(function (d) {
      var isRowSelected = d.date === state.selectedDate;
      var tr = createEl('tr', { className: isRowSelected ? 'is-selected' : '' });
      tr.appendChild(createEl('td', { className: 'tabular' }, d.date));
      tr.appendChild(createEl('td', null, d.weekday));
      tr.appendChild(createEl('td', { className: 'tabular' }, d.occupied + '/' + (d.totalRooms ?? state.rooms.length) + ' phòng'));
      tr.appendChild(createEl('td', { className: 'tabular' }, DATA.formatPctVi(d.pct)));

      var tdAct = createEl('td');
      var pickBtn = createEl('button', {
        type: 'button',
        className: 'table-select-btn',
        'aria-pressed': isRowSelected ? 'true' : 'false',
        'aria-label': 'Chọn ngày ' + d.date + ', ' + d.weekday + ', công suất ' + DATA.formatPctVi(d.pct),
        dataset: { selectDate: d.date }
      }, isRowSelected ? 'Đang chọn' : 'Xem ngày');
      tdAct.appendChild(pickBtn);
      tr.appendChild(tdAct);

      els.chartDataTbody.appendChild(tr);
    });
  }

  function selectChartDate(dateStr, focusSource) {
    state.selectedDate = dateStr;

    renderChart();
    renderDayDetail();
    if (focusSource === 'svg' || focusSource === true) {
      var target = els.chartSvg.querySelector('[data-point-date="' + dateStr + '"]');
      if (target) target.focus();
    } else if (focusSource === 'table') {
      var tableBtn = els.chartDataTbody.querySelector('[data-select-date="' + dateStr + '"]');
      if (tableBtn) tableBtn.focus();
    } else if (focusSource === 'prev') {
      if (els.chartPrevDayBtn && !els.chartPrevDayBtn.disabled) els.chartPrevDayBtn.focus();
      else if (els.chartDaySelect) els.chartDaySelect.focus();
    } else if (focusSource === 'next') {
      if (els.chartNextDayBtn && !els.chartNextDayBtn.disabled) els.chartNextDayBtn.focus();
      else if (els.chartDaySelect) els.chartDaySelect.focus();
    } else if (focusSource === 'today') {
      if (els.chartDaySelect) els.chartDaySelect.focus();
    }
  }

  /* --------------------------------------------------------------------------
     Render: Chi tiết ngày đã chọn
     -------------------------------------------------------------------------- */
  function renderDayDetail() {
    var series = getSeriesForRange();
    var day = series.find(function (d) { return d.date === state.selectedDate; }) || series[series.length - 1];
    var isToday = day.date === DATA.INITIAL.hotel.snapshotDate.slice(0,5);

    els.dayDetailTitle.textContent = 'Chi tiết ngày đã chọn · ' + day.date;
    els.dayDetailWeekday.textContent = isToday
      ? day.weekday + ' · Tình hình vận hành hôm nay'
      : day.weekday + ' · Dữ liệu lịch sử';
    els.jumpTodayBtn.hidden = isToday;

    els.dayDetailList.textContent = '';

    if (isToday) {
      var stats = computeTodayStats();
      var departingRooms = state.stays.filter(function (s) { return s.status === 'departing'; });
      var hasOverdue = stats.overdueCount > 0;

      /* Card 1: Occupancy */
      var li1 = createEl('li', { className: 'day-detail-item' });
      var top1 = createEl('div', { className: 'day-detail-top' });
      top1.appendChild(createEl('span', { className: 'day-detail-heading tabular' }, stats.occupied + '/' + state.rooms.length + ' phòng đang ở'));
      top1.appendChild(createEl('span', { className: 'day-detail-badge tabular' }, DATA.formatPctVi(stats.pct)));
      li1.appendChild(top1);
      var occBar1 = createEl('div', { className: 'metric-bar day-detail-bar', 'aria-hidden': 'true' });
      occBar1.appendChild(createEl('span', { style: 'width:' + Math.min(100, stats.pct) + '%' }));
      li1.appendChild(occBar1);
      li1.appendChild(createEl('p', { className: 'day-detail-desc' }, day.diffText));
      els.dayDetailList.appendChild(li1);

      /* Card 2: Upcoming Departures */
      var li2 = createEl('li', { className: 'day-detail-item' });
      var top2 = createEl('div', { className: 'day-detail-top' });
      top2.appendChild(createEl('span', { className: 'day-detail-heading' }, departingRooms.length + ' phòng sắp trả'));
      top2.appendChild(createEl('span', { className: 'day-detail-badge day-detail-badge--warn' }, 'Trong hôm nay'));
      li2.appendChild(top2);
      var depDesc = departingRooms.length > 0
        ? departingRooms.map(function (s) { return 'Phòng ' + s.room + ' lúc ' + s.checkoutTime; }).join(' và ')
        : 'Không còn phòng sắp trả hôm nay.';
      li2.appendChild(createEl('p', { className: 'day-detail-desc' }, depDesc));
      els.dayDetailList.appendChild(li2);

      /* Card 3: Overdue */
      var li3 = createEl('li', { className: hasOverdue ? 'day-detail-item day-detail-item--alert' : 'day-detail-item' });
      var top3 = createEl('div', { className: 'day-detail-top' });
      top3.appendChild(createEl('span', { className: 'day-detail-heading' }, stats.overdueCount + ' phòng quá giờ'));
      top3.appendChild(createEl('span', {
        className: hasOverdue ? 'day-detail-badge day-detail-badge--danger' : 'day-detail-badge'
      }, hasOverdue ? 'Cần xử lý' : 'Đã ổn định'));
      li3.appendChild(top3);
      if (!hasOverdue) {
        li3.appendChild(createEl('p', { className: 'day-detail-desc' }, 'Không có phòng nào quá giờ trả.'));
      }
      stats.overdueStays.forEach(function (stay) {
        li3.appendChild(createEl('p', { className: 'day-detail-desc' },
          'Phòng ' + stay.room + ' đã quá giờ trả ' + stay.overdueDuration));
        li3.appendChild(createEl('button', {
          type: 'button',
          className: 'inline-action-link',
          dataset: { openStay: stay.id }
        }, (state.role === 'Kế toán' ? 'Xem hóa đơn ' : 'Mở hồ sơ ') + stay.id));
      });
      els.dayDetailList.appendChild(li3);
      return;
    }

    /* Historical day details */
    var items = [
      {
        title: day.occupied + '/' + (day.totalRooms ?? state.rooms.length) + ' phòng đang ở',
        badge: DATA.formatPctVi(day.pct),
        badgeClass: 'day-detail-badge',
        desc: day.diffText
      },
      {
        title: 'Lượt nhận & trả phòng',
        badge: 'Lịch sử',
        badgeClass: 'day-detail-badge day-detail-badge--warn',
        desc: day.departures + ' · ' + day.arrivals
      },
      {
        title: 'Ghi chú vận hành',
        badge: 'Hoàn tất',
        badgeClass: 'day-detail-badge',
        desc: day.issue
      }
    ];

    items.forEach(function (it, idx) {
      var li = createEl('li', { className: 'day-detail-item' });
      var top = createEl('div', { className: 'day-detail-top' });
      top.appendChild(createEl('span', { className: 'day-detail-heading' }, it.title));
      top.appendChild(createEl('span', { className: it.badgeClass }, it.badge));
      li.appendChild(top);
      if (idx === 0) {
        var histBar = createEl('div', { className: 'metric-bar day-detail-bar', 'aria-hidden': 'true' });
        histBar.appendChild(createEl('span', { style: 'width:' + Math.min(100, day.pct) + '%' }));
        li.appendChild(histBar);
      }
      li.appendChild(createEl('p', { className: 'day-detail-desc' }, it.desc));
      els.dayDetailList.appendChild(li);
    });
  }

  /* --------------------------------------------------------------------------
     Render: Departures/Overdue Table & Arrivals List & Accounting Panel
     -------------------------------------------------------------------------- */
  function renderDepartures() {
    var rows = state.stays.filter(s => s.checkoutDate === DATA.INITIAL.hotel.snapshotDate || s.status === 'overdue');
    rows.sort(function (a, b) {
      var va = a[sortConfig.key] || '';
      var vb = b[sortConfig.key] || '';
      var cmp = String(va).localeCompare(String(vb), 'vi');
      return sortConfig.dir === 'asc' ? cmp : -cmp;
    });

    /* Update aria-sort headers */
    var thRoom = document.getElementById('th-room');
    var thCheckout = document.getElementById('th-checkout');
    if (thRoom) thRoom.setAttribute('aria-sort', sortConfig.key === 'room' ? (sortConfig.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    if (thCheckout) thCheckout.setAttribute('aria-sort', sortConfig.key === 'checkoutTime' ? (sortConfig.dir === 'asc' ? 'ascending' : 'descending') : 'none');

    var overdueN = rows.filter(function (r) { return r.status === 'overdue'; }).length;
    var departingN = rows.filter(function (r) { return r.status === 'departing'; }).length;
    if (els.departuresCountBadge) {
      els.departuresCountBadge.textContent = overdueN + ' quá giờ · ' + departingN + ' sắp trả';
      els.departuresCountBadge.className = 'status-badge tabular ' + (overdueN > 0 ? 'status-badge--danger' : 'status-badge--ok');
    }

    els.departuresTbody.textContent = '';
    if (rows.length === 0) {
      var emptyTr = createEl('tr');
      emptyTr.appendChild(createEl('td', { colspan: '5', className: 'table-empty-cell' }, 'Không có phòng sắp trả hoặc quá giờ trong hôm nay.'));
      els.departuresTbody.appendChild(emptyTr);
      return;
    }
    rows.forEach(function (stay) {
      var tr = createEl('tr', { className: stay.status === 'overdue' ? 'row-overdue' : '' });

      /* Guest name trigger */
      var tdGuest = createEl('td', { className: 'col-guest', 'data-label': 'Khách lưu trú' });
      tdGuest.appendChild(createEl('button', {
        type: 'button',
        className: 'record-trigger',
        dataset: { openStay: stay.id }
      }, stay.guest));
      tr.appendChild(tdGuest);

      /* Room */
      tr.appendChild(createEl('td', { className: 'col-room tabular', 'data-label': 'Phòng' }, stay.room));

      /* Checkout time */
      tr.appendChild(createEl('td', { className: 'col-time tabular', 'data-label': 'Giờ trả' }, stay.checkoutTime));

      /* Status with icon + text */
      var tdStatus = createEl('td', { className: 'col-status', 'data-label': 'Trạng thái' });
      var badgeClass = 'status-badge--warn';
      var iconType = 'clock';
      if (stay.status === 'overdue') {
        badgeClass = 'status-badge--danger';
        iconType = 'alert';
      } else if (stay.status === 'checked_out') {
        badgeClass = 'status-badge--ok';
        iconType = 'check';
      }
      var badge = createEl('span', { className: 'status-badge ' + badgeClass });
      badge.appendChild(makeIcon(iconType));
      badge.appendChild(createEl('span', null, stay.statusLabel));
      tdStatus.appendChild(badge);
      tr.appendChild(tdStatus);

      /* Record code chip */
      var tdCode = createEl('td', { className: 'col-code', 'data-label': 'Hồ sơ' });
      var codeLabel = state.role === 'Kế toán' ? stay.id + ' · Hóa đơn' : stay.id;
      tdCode.appendChild(createEl('button', {
        type: 'button',
        className: 'code-chip-btn',
        dataset: { openStay: stay.id }
      }, codeLabel));
      tr.appendChild(tdCode);

      els.departuresTbody.appendChild(tr);
    });
  }

  function renderArrivals() {
    var waitingCount = state.arrivals.filter(function (a) { return a.status === 'waiting'; }).length;
    if (els.arrivalsCountBadge) {
      els.arrivalsCountBadge.textContent = waitingCount + ' lượt chờ';
      els.arrivalsCountBadge.className = 'status-badge tabular ' + (waitingCount > 0 ? 'status-badge--info' : 'status-badge--ok');
    }

    els.arrivalsList.textContent = '';
    if (state.arrivals.length === 0) {
      var emptyArrival = createEl('li', { className: 'state-inline-empty' });
      emptyArrival.appendChild(createEl('p', null, 'Chưa có lượt khách dự kiến đến trong hôm nay.'));
      els.arrivalsList.appendChild(emptyArrival);
      return;
    }
    state.arrivals.slice().sort(function (a, b) {
      if (a.status !== b.status) return a.status === 'waiting' ? -1 : 1;
      return a.arrivalTime.localeCompare(b.arrivalTime);
    }).forEach(function (booking) {
      var li = createEl('li', { className: 'arrival-item' });

      var main = createEl('div', { className: 'arrival-main' });
      main.appendChild(createEl('button', {
        type: 'button',
        className: 'record-trigger',
        dataset: { openBooking: booking.id }
      }, booking.guest));

      var meta = createEl('div', { className: 'arrival-meta tabular' });
      meta.textContent = booking.arrivalTime + ' · Phòng ' + booking.room;
      main.appendChild(meta);

      var actions = createEl('div', { className: 'arrival-actions' });
      var stBadge = createEl('span', {
        className: 'status-badge ' + (booking.status === 'checked_in' ? 'status-badge--ok' : 'status-badge--info')
      });
      stBadge.appendChild(makeIcon(booking.status === 'checked_in' ? 'check' : 'user'));
      stBadge.appendChild(createEl('span', null, booking.statusLabel));
      actions.appendChild(stBadge);

      var codeLabel = state.role === 'Kế toán' ? booking.id + ' · Tiền cọc' : booking.id;
      actions.appendChild(createEl('button', {
        type: 'button',
        className: 'code-chip-btn',
        dataset: { openBooking: booking.id }
      }, codeLabel));

      li.appendChild(main);
      li.appendChild(actions);
      els.arrivalsList.appendChild(li);
    });
  }

  function renderOverdueAlert() {
    if (!els.overdueAlertSection || !els.overdueAlertList) return;
    if (state.role === 'Khách') {
      els.overdueAlertSection.hidden = true;
      els.overdueAlertList.replaceChildren();
      return;
    }
    var stats = computeTodayStats();
    var overdue = stats.overdueStays.slice().sort(function (a, b) {
      return (b.overdueMinutes || 0) - (a.overdueMinutes || 0);
    });
    if (overdue.length === 0) {
      els.overdueAlertSection.hidden = true;
      els.overdueAlertList.replaceChildren();
      return;
    }

    els.overdueAlertSection.hidden = false;
    if (els.overdueAlertHeading) {
      els.overdueAlertHeading.textContent = overdue.length > 1
        ? overdue.length + ' phòng quá giờ trả cần xử lý'
        : 'Cảnh báo trả phòng quá giờ';
    }
    if (els.overdueAlertCount) {
      els.overdueAlertCount.textContent = overdue.length + ' phòng quá giờ';
    }

    els.overdueAlertList.replaceChildren();
    overdue.forEach(function (stay) {
      var li = createEl('li', { className: 'overdue-alert-item' });

      var info = createEl('div', { className: 'overdue-alert-info' });
      var primary = createEl('div', { className: 'overdue-alert-primary' });
      primary.appendChild(createEl('strong', { className: 'overdue-alert-room tabular' }, 'Phòng ' + stay.room));
      primary.appendChild(createEl('span', { className: 'overdue-alert-guest' }, stay.guest));
      info.appendChild(primary);

      var metaText = 'Trả ' + stay.checkoutTime + ' · ' + stay.statusLabel;
      if (state.permissions.includes('billing') && stay.balance > 0) {
        metaText += ' · Còn nợ ' + DATA.formatVnd(stay.balance);
      }
      info.appendChild(createEl('span', { className: 'overdue-alert-meta tabular' }, metaText));

      var actionLabel = state.role === 'Kế toán' ? 'Hóa đơn ' + stay.id : 'Xử lý ' + stay.id;
      var btn = createEl('button', {
        type: 'button',
        className: 'overdue-alert-btn tabular',
        dataset: { openStay: stay.id }
      }, actionLabel);

      li.append(info, btn);
      els.overdueAlertList.appendChild(li);
    });
  }

  function renderAdminPulse() {
    if (state.role !== 'Admin' || !els.adminPulseGrid) return;
    var ov = computeRoleOverview();
    els.adminPulseGrid.replaceChildren();

    var items = [
      {
        label: 'Công nợ đang mở',
        value: DATA.formatVnd(ov.openDebt),
        meta: ov.debtCount + ' hồ sơ còn nợ' + (ov.refundCount > 0 ? ' · ' + ov.refundCount + ' chờ hoàn' : ''),
        href: 'thanh-toan.html',
        action: 'Thu & đối chiếu',
        tone: ov.openDebt > 0 ? 'warm' : 'ok'
      },
      {
        label: 'Tình trạng buồng phòng',
        value: ov.hk.attentionCount > 0 ? ov.hk.attentionCount + ' phòng cần xử lý' : ov.hk.clean.length + ' phòng sạch',
        meta: ov.hk.inspection.length > 0
          ? ov.hk.inspection.length + ' chờ duyệt sạch · ' + ov.hk.dirty.length + ' chờ dọn'
          : ov.hk.dirty.length + ' chờ dọn · ' + ov.hk.maintenance.length + ' bảo trì',
        href: 'buong-phong.html',
        action: 'Điều phối',
        tone: ov.hk.inspection.length > 0 || ov.hk.maintenance.length > 0 ? 'warn' : (ov.hk.dirty.length > 0 ? 'info' : 'ok')
      },
      {
        label: 'Yêu cầu dịch vụ khách',
        value: ov.pendingServices.length > 0 ? ov.pendingServices.length + ' yêu cầu chờ' : 'Đã xử lý hết',
        meta: ov.pendingServices.length > 0
          ? 'Phòng ' + ov.pendingServices[0].roomNumber + ' · ' + ov.pendingServices[0].name
          : 'Không có đơn dịch vụ tồn đọng',
        href: ov.pendingServices.length > 0 ? 'luu-tru.html?id=' + encodeURIComponent(ov.pendingServices[0].stayId) : 'luu-tru.html',
        action: 'Xem lưu trú',
        tone: ov.pendingServices.length > 0 ? 'danger' : 'ok'
      },
      {
        label: 'Ca làm việc & Báo cáo',
        value: ov.activeShift ? 'Ca ' + ov.activeShift.id + ' đang mở' : 'Chưa mở ca',
        meta: ov.activeShift
          ? 'Mở bởi ' + ov.activeShift.opened_by + ' · Thực thu hôm nay ' + DATA.formatVnd(ov.receivedToday)
          : 'Thực thu hôm nay ' + DATA.formatVnd(ov.receivedToday),
        href: 'bao-cao.html',
        action: 'Mở báo cáo',
        tone: ov.activeShift ? 'ok' : 'neutral'
      }
    ];

    items.forEach(function (item) {
      var card = createEl('a', { href: item.href, className: 'role-pulse-card role-pulse-card--' + item.tone });
      var head = createEl('div', { className: 'role-pulse-top' });
      head.appendChild(createEl('span', { className: 'role-pulse-label' }, item.label));
      head.appendChild(createEl('span', { className: 'role-pulse-action' }, item.action));
      card.appendChild(head);
      card.appendChild(createEl('strong', { className: 'role-pulse-value tabular' }, item.value));
      card.appendChild(createEl('span', { className: 'role-pulse-meta tabular' }, item.meta));
      els.adminPulseGrid.appendChild(card);
    });
  }

  function renderReceptionPanel() {
    if (state.role !== 'Lễ tân' || !els.receptionTasksGrid) return;
    var ov = computeRoleOverview();
    els.receptionTasksGrid.replaceChildren();

    /* Card 1: Guest Service Requests */
    var svcCard = createEl('div', { className: 'role-focus-card' + (ov.pendingServices.length ? ' role-focus-card--highlight' : '') });
    var svcHead = createEl('div', { className: 'role-focus-card-head' });
    svcHead.appendChild(createEl('strong', { className: 'role-focus-card-title' }, 'Yêu cầu dịch vụ từ khách'));
    svcHead.appendChild(createEl('span', {
      className: 'status-badge tabular ' + (ov.pendingServices.length ? 'status-badge--warn' : 'status-badge--ok')
    }, ov.pendingServices.length ? ov.pendingServices.length + ' chờ xử lý' : 'Ổn định'));
    svcCard.appendChild(svcHead);

    if (ov.pendingServices.length > 0) {
      var svcList = createEl('ul', { className: 'role-focus-list' });
      ov.pendingServices.slice(0, 3).forEach(function (q) {
        var li = createEl('li', { className: 'role-focus-list-item' });
        var info = createEl('span', { className: 'tabular' },
          'P.' + q.roomNumber + ' · ' + q.quantity + ' × ' + q.name + ' (' + (window.HotelAPI.serviceLabels[q.status] || q.status) + ')');
        var link = createEl('a', {
          href: 'luu-tru.html?id=' + encodeURIComponent(q.stayId),
          className: 'inline-action-link inline-action-link--accent'
        }, 'Xử lý');
        li.append(info, link);
        svcList.appendChild(li);
      });
      svcCard.appendChild(svcList);
    } else {
      svcCard.appendChild(createEl('p', { className: 'role-focus-desc' }, 'Chưa có yêu cầu minibar hay dịch vụ nào đang chờ tiếp nhận.'));
    }
    els.receptionTasksGrid.appendChild(svcCard);

    /* Card 2: Housekeeping Readiness */
    var hkCard = createEl('div', { className: 'role-focus-card' });
    var hkHead = createEl('div', { className: 'role-focus-card-head' });
    hkHead.appendChild(createEl('strong', { className: 'role-focus-card-title' }, 'Sẵn sàng buồng phòng'));
    hkHead.appendChild(createEl('span', {
      className: 'status-badge tabular ' + (ov.hk.inspection.length ? 'status-badge--info' : (ov.hk.dirty.length ? 'status-badge--warn' : 'status-badge--ok'))
    }, ov.hk.clean.length + ' sạch · ' + ov.hk.attentionCount + ' chưa sạch'));
    hkCard.appendChild(hkHead);

    var hkSummary = [];
    if (ov.hk.inspection.length) hkSummary.push(ov.hk.inspection.length + ' chờ duyệt sạch (P.' + ov.hk.inspection.map(function (r) { return r.number; }).join(', ') + ')');
    if (ov.hk.dirty.length) hkSummary.push(ov.hk.dirty.length + ' chờ dọn (P.' + ov.hk.dirty.map(function (r) { return r.number; }).join(', ') + ')');
    if (ov.hk.cleaning.length) hkSummary.push(ov.hk.cleaning.length + ' đang dọn');
    if (ov.hk.maintenance.length) hkSummary.push(ov.hk.maintenance.length + ' bảo trì');
    hkCard.appendChild(createEl('p', { className: 'role-focus-desc tabular' },
      hkSummary.length ? hkSummary.join(' · ') : 'Tất cả phòng không có khách đều đã sạch và sẵn sàng bàn giao.'));
    hkCard.appendChild(createEl('a', { href: 'buong-phong.html', className: 'inline-action-link inline-action-link--accent' },
      ov.hk.inspection.length ? 'Duyệt phòng sạch ngay' : 'Mở điều phối buồng phòng'));
    els.receptionTasksGrid.appendChild(hkCard);

    /* Card 3: Shift & Front-Desk Cashier */
    var shiftCard = createEl('div', { className: 'role-focus-card' });
    var shiftHead = createEl('div', { className: 'role-focus-card-head' });
    shiftHead.appendChild(createEl('strong', { className: 'role-focus-card-title' }, 'Ca quầy & Thu tiền'));
    shiftHead.appendChild(createEl('span', {
      className: 'status-badge ' + (ov.activeShift ? 'status-badge--ok' : 'status-badge--neutral')
    }, ov.activeShift ? 'Đang mở' : 'Chưa mở ca'));
    shiftCard.appendChild(shiftHead);
    shiftCard.appendChild(createEl('p', { className: 'role-focus-desc tabular' },
      ov.activeShift
        ? 'Ca ' + ov.activeShift.id + ' (' + ov.activeShift.opened_by + ') · Còn ' + ov.debtCount + ' hồ sơ có công nợ (' + DATA.formatVnd(ov.openDebt) + ').'
        : 'Hiện có ' + ov.debtCount + ' hồ sơ còn nợ (' + DATA.formatVnd(ov.openDebt) + '). Kiểm tra quầy thu tại Folio & Hóa đơn.'));
    shiftCard.appendChild(createEl('a', { href: 'thanh-toan.html', className: 'inline-action-link inline-action-link--accent' }, 'Mở Folio & Thu tiền'));
    els.receptionTasksGrid.appendChild(shiftCard);
  }

  function renderAccountingPanel() {
    if (state.role !== 'Kế toán') return;
    var ov = computeRoleOverview();
    var departures = state.stays.filter(s => s.checkoutDate === DATA.INITIAL.hotel.snapshotDate || s.status === 'overdue');
    var invoiceButton = document.getElementById('accounting-stay');
    var target = departures.find(s => s.status === 'overdue') || departures[0];
    if (invoiceButton) {
      invoiceButton.hidden = !target;
      if (target) {
        invoiceButton.setAttribute('data-open-stay', target.id);
        invoiceButton.textContent = 'Xem hóa đơn phòng ' + target.room;
      } else invoiceButton.removeAttribute('data-open-stay');
    }

    var totalSurcharge = departures.reduce(function (sum, s) { return sum + (s.surcharge || 0); }, 0);
    var totalDeposits = state.arrivals.filter(a => a.status === 'waiting').reduce(function (acc, a) { return acc + a.depositPaid; }, 0);

    els.accountingKpis.textContent = '';
    var shiftTotalCash = ov.activeShift && ov.activeShift.expected
      ? (ov.activeShift.expected.CASH + ov.activeShift.expected.TRANSFER + ov.activeShift.expected.CARD)
      : 0;
    var cards = [
      {
        label: 'Tổng công nợ còn phải thu',
        value: DATA.formatVnd(ov.openDebt),
        meta: ov.debtCount + ' hồ sơ còn nợ' + (ov.refundCount > 0 ? ' · ' + DATA.formatVnd(ov.refundDue) + ' chờ hoàn' : ''),
        tone: ov.openDebt > 0 ? 'warm' : 'ok'
      },
      {
        label: 'Thực thu hôm nay (đã trừ hoàn)',
        value: DATA.formatVnd(ov.receivedToday),
        meta: 'Cọc khách chờ đến: ' + DATA.formatVnd(totalDeposits) + ' · Phụ thu rời: ' + DATA.formatVnd(totalSurcharge),
        tone: 'accent'
      },
      {
        label: 'Chờ đối chiếu & lập hóa đơn',
        value: ov.unreconciledCount + ' chưa đối chiếu',
        meta: ov.awaitingInvoiceCount > 0 ? ov.awaitingInvoiceCount + ' hồ sơ đã trả chờ xuất hóa đơn' : 'Không có hóa đơn tồn đọng',
        tone: ov.unreconciledCount > 0 ? 'info' : 'ok'
      },
      {
        label: 'Trạng thái ca quầy',
        value: ov.activeShift ? 'Ca ' + ov.activeShift.id + ' đang mở' : 'Chưa mở ca',
        meta: ov.activeShift
          ? 'Dự kiến tổng quỹ: ' + DATA.formatVnd(shiftTotalCash) + ' (' + ov.activeShift.opened_by + ')'
          : 'Mở ca tại trang Folio hoặc Báo cáo để đối soát quỹ',
        tone: ov.activeShift ? 'ok' : 'neutral'
      }
    ];
    cards.forEach(function (c) {
      var box = createEl('div', { className: 'accounting-stat accounting-stat--' + c.tone });
      box.appendChild(createEl('span', { className: 'accounting-stat-label' }, c.label));
      box.appendChild(createEl('span', { className: 'accounting-stat-value tabular' }, c.value));
      box.appendChild(createEl('span', { className: 'accounting-stat-meta tabular' }, c.meta));
      els.accountingKpis.appendChild(box);
    });

    if (els.accountingFoliosWrap && els.accountingFoliosTbody) {
      els.accountingFoliosTbody.replaceChildren();
      var rows = ov.priorityFolios.slice(0, 8);
      els.accountingFoliosWrap.hidden = rows.length === 0;
      if (els.accountingFoliosBadge) {
        els.accountingFoliosBadge.textContent = ov.priorityFolios.length + ' hồ sơ';
      }
      rows.forEach(function (row) {
        var tr = createEl('tr');

        var tdGuest = createEl('td');
        var nameWrap = createEl('div', { className: 'accounting-row-guest' });
        if (row.openKind === 'stay') {
          nameWrap.appendChild(createEl('button', { type: 'button', className: 'record-trigger', dataset: { openStay: row.stayId } }, row.guestName));
        } else if (row.openKind === 'booking') {
          nameWrap.appendChild(createEl('button', { type: 'button', className: 'record-trigger', dataset: { openBooking: row.reservationId } }, row.guestName));
        } else {
          nameWrap.appendChild(createEl('a', { href: 'thanh-toan.html?folio=' + encodeURIComponent(row.folioId), className: 'record-trigger' }, row.guestName));
        }
        nameWrap.appendChild(createEl('span', { className: 'accounting-row-code tabular' }, row.folioId + ' · ' + (row.stayId || row.reservationId)));
        tdGuest.appendChild(nameWrap);
        tr.appendChild(tdGuest);

        tr.appendChild(createEl('td', { className: 'tabular' }, 'P.' + row.roomNumber));
        tr.appendChild(createEl('td', { className: 'col-num tabular' }, DATA.formatVnd(row.total)));
        tr.appendChild(createEl('td', { className: 'col-num tabular' }, DATA.formatVnd(row.paidAmount)));

        var tdBal = createEl('td', { className: 'col-num tabular' });
        var balClass = row.balance > 0 ? 'accounting-bal--due' : (row.balance < 0 ? 'accounting-bal--credit' : 'accounting-bal--ok');
        var balText = row.balance > 0 ? DATA.formatVnd(row.balance)
          : (row.balance < 0 ? 'Hoàn ' + DATA.formatVnd(-row.balance) : '0 đ');
        tdBal.appendChild(createEl('strong', { className: balClass }, balText));
        tr.appendChild(tdBal);

        var tdAct = createEl('td');
        var actWrap = createEl('div', { className: 'accounting-row-actions' });
        actWrap.appendChild(createEl('span', {
          className: 'status-badge ' + (row.reconciled ? 'status-badge--ok' : 'status-badge--warn')
        }, row.reconciled ? 'Đã đối chiếu' : 'Chờ đối chiếu'));
        actWrap.appendChild(createEl('a', {
          href: 'thanh-toan.html?folio=' + encodeURIComponent(row.folioId),
          className: 'code-chip-btn'
        }, 'Mở folio'));
        tdAct.appendChild(actWrap);
        tr.appendChild(tdAct);

        els.accountingFoliosTbody.appendChild(tr);
      });
    }
  }

  /* --------------------------------------------------------------------------
     Slide-Over Detail & Action Drawer (<dialog>)
     -------------------------------------------------------------------------- */
  function openStayDialog(stayId, triggerEl) {
    if (!canViewStay(state.role)) {
      showToast('Vai trò Khách không có quyền mở hồ sơ lưu trú ' + stayId + '. Chỉ được xem đặt phòng ' + (state.arrivals[0]?.id || '') + '.');
      return false;
    }

    var stay = state.stays.find(function (s) { return s.id === stayId; });
    if (!stay) return false;
    lastOpener = triggerEl || document.activeElement;
    lastOpenerSelector = '[data-open-stay="' + stay.id + '"]';

    var isAccounting = state.role === 'Kế toán';
    var remaining = Math.max(0, stay.balance);

    els.dialogTitle.textContent = (isAccounting ? 'Hóa đơn lưu trú · ' : 'Hồ sơ lưu trú · ') + stay.id;
    els.dialogSubtitle.textContent = stay.guest + ' · Phòng ' + stay.room + ' (' + stay.roomType + ')';
    els.dialogBody.textContent = '';

    /* Status Pill */
    var statusClass = stay.status === 'overdue' ? 'status-badge--danger' : (stay.status === 'checked_out' ? 'status-badge--ok' : 'status-badge--warn');
    var topStatus = createEl('span', { className: 'status-badge ' + statusClass }, stay.statusLabel);
    els.dialogBody.appendChild(topStatus);

    /* Key-Value Summary */
    var dl = createEl('dl', { className: 'detail-kv-grid' });
    [
      ['Khách lưu trú', stay.guest],
      ['Số điện thoại mẫu', stay.phone],
      ['Nhận phòng', stay.checkIn],
      ['Giờ trả dự kiến', stay.checkoutTime + ' · ' + stay.checkoutDate]
    ].forEach(function (pair) {
      var box = createEl('div', { className: 'detail-kv' });
      box.appendChild(createEl('dt', null, pair[0]));
      box.appendChild(createEl('dd', { className: 'tabular' }, pair[1]));
      dl.appendChild(box);
    });
    els.dialogBody.appendChild(dl);

    /* Note */
    var noteBox = createEl('div', { className: 'mode-row' });
    noteBox.appendChild(createEl('span', { className: 'mode-label' }, 'Ghi chú lễ tân'));
    noteBox.appendChild(createEl('p', { className: 'mode-desc' }, stay.note));
    els.dialogBody.appendChild(noteBox);

    /* Chi tiết công nợ theo quyền billing */
    var inv = null;
    if (state.permissions.includes('billing')) {
      var serviceAmt = stay.serviceAmount != null
        ? stay.serviceAmount
        : Math.max(0, (stay.surcharge || 0) - (stay.lateFee || 0));
      var lateFeeAmt = stay.lateFee || 0;
      var surchargeAmt = stay.surcharge || 0;
      var totalAmt = stay.total != null ? stay.total : (stay.roomAmount + surchargeAmt);
      var balanceTone = stay.balance < 0 ? ' invoice-row--credit' : (stay.balance === 0 ? ' invoice-row--ok' : ' invoice-row--due');
      inv = createEl('div', { className: 'invoice-box' });
      [
        ['Tiền phòng (' + stay.durationLabel + ')', DATA.formatVnd(stay.roomAmount), ''],
        ['Dịch vụ & phụ thu', DATA.formatVnd(surchargeAmt), surchargeAmt === 0 ? ' invoice-row--muted' : ''],
        ['↳ Dịch vụ / Minibar', DATA.formatVnd(serviceAmt), ' invoice-row--sub' + (serviceAmt === 0 ? ' invoice-row--muted' : '')],
        ['↳ Phụ thu trả muộn', DATA.formatVnd(lateFeeAmt), ' invoice-row--sub' + (lateFeeAmt === 0 ? ' invoice-row--muted' : '')],
        ['Tổng cộng (đã gồm VAT)', DATA.formatVnd(totalAmt), ' invoice-row--total'],
        ['Đã thanh toán', '−' + DATA.formatVnd(stay.paidAmount), ' invoice-row--paid'],
        [stay.balance < 0 ? 'Thu dư' : 'Còn phải thu', DATA.formatVnd(stay.balance < 0 ? -stay.balance : remaining), ' invoice-row--balance' + balanceTone]
      ].forEach(function (row) {
        var r = createEl('div', { className: 'invoice-row tabular' + row[2] });
        r.appendChild(createEl('span', null, row[0]));
        r.appendChild(createEl('span', null, row[1]));
        inv.appendChild(r);
      });
      els.dialogBody.appendChild(inv);
    }

    /* Role-Specific Action Area */
    if (canReconcileAccounting(state.role)) {
      var exported = !!state.receiptsExported[stay.id];
      var acctForm = createEl('div', { className: 'dialog-form' });
      acctForm.appendChild(createEl('p', { className: 'mode-desc' },
        'Vai trò Kế toán chỉ đối chiếu công nợ và biên lai, không thực hiện thao tác trả phòng hoặc gia hạn lưu trú.'));
      var acctActions = createEl('div', { className: 'dialog-actions' });
      var expBtn = createEl('button', { type: 'button', className: 'btn-primary' },
        exported ? 'Đã ghi nhận đối chiếu biên lai' : 'Ghi nhận đối chiếu biên lai mẫu');
      expBtn.addEventListener('click', async function () {
        if (!canReconcileAccounting(state.role)) {
          showToast('Vai trò hiện tại không có quyền đối chiếu hóa đơn.');
          closeDialog();
          return;
        }
        var restoreBtn = setButtonBusy(expBtn, 'Đang ghi nhận…');
        try {
          if (!await request('reconcile',{id:stay.reservationId})) return;
          showToast('Đã ghi nhận đối chiếu hóa đơn ' + stay.id + '.');
          openStayDialog(stay.id, lastOpener);
        } finally {
          restoreBtn();
        }
      });
      acctActions.appendChild(expBtn);
      acctForm.appendChild(acctActions);
      els.dialogBody.appendChild(acctForm);
    } else if (canOperateStay(state.role) && ['departing','overdue'].includes(stay.status)) {
      /* Admin / Lễ tân operational form */
      var form = createEl('form', { className: 'dialog-form', novalidate: '' });

      var fAction = createEl('div', { className: 'form-field' });
      fAction.appendChild(createEl('label', { className: 'form-label', for: 'stay-action-select' }, 'Thao tác xử lý'));
      var selAction = createEl('select', { id: 'stay-action-select', className: 'form-control' });
      selAction.appendChild(createEl('option', { value: 'checkout' }, 'Xác nhận hoàn tất trả phòng'));
      var nextHour = Number(stay.checkoutTime.slice(0, 2)) + 2;
      var nextTime = String(nextHour).padStart(2, '0') + stay.checkoutTime.slice(2);
      var extension = window.HotelAPI.stayQuote(DATA.INITIAL,'extend',{id:stay.reservationId});
      if (!extension.error) {
        selAction.appendChild(createEl('option', { value: 'extend' }, 'Gia hạn giờ trả phòng (+2 giờ, đến ' + nextTime + ')'));
      }
      fAction.appendChild(selAction);
      form.appendChild(fAction);

      var selFee = null;
      if (stay.status === 'overdue') {
        var fFee = createEl('div', { className: 'form-field' });
        fFee.appendChild(createEl('label', { className: 'form-label', for: 'stay-fee-select' }, 'Phụ thu trả muộn (' + stay.overdueDuration + ')'));
        selFee = createEl('select', { id: 'stay-fee-select', className: 'form-control' });
        selFee.appendChild(createEl('option', { value: '150000' }, 'Áp dụng phụ thu 150.000 đ'));
        selFee.appendChild(createEl('option', { value: '0' }, 'Miễn phụ thu cho khách'));
        selFee.value = String(stay.lateFee || 0);
        selFee.addEventListener('change', refreshExtension);
        fFee.appendChild(selFee);
        form.appendChild(fFee);
      }

      function refreshBill(q) {
          if (!inv) return;
          // Luôn tính chênh lệch từ folio gốc để giữ dịch vụ khi đổi phí nhiều lần.
          var nextFee = selFee ? Number(selFee.value) : stay.lateFee;
          var feeDelta = nextFee - stay.lateFee;
          var nextSurcharge = stay.surcharge + feeDelta;
          var nextTotal = (stay.total != null ? stay.total : (stay.roomAmount + stay.surcharge)) + feeDelta;
          var nextBalance = stay.balance + feeDelta;
          if (q) {
            nextTotal = q.total;
            nextBalance = q.balance;
          }
          inv.children[0].children[0].textContent = q ? 'Tiền phòng sau gia hạn' : 'Tiền phòng (' + stay.durationLabel + ')';
          inv.children[0].lastChild.textContent = DATA.formatVnd(q ? q.room_amount : stay.roomAmount);
          inv.children[1].lastChild.textContent = DATA.formatVnd(nextSurcharge);
          inv.children[1].className = 'invoice-row tabular' + (nextSurcharge === 0 ? ' invoice-row--muted' : '');
          inv.children[3].lastChild.textContent = DATA.formatVnd(nextFee);
          inv.children[3].className = 'invoice-row tabular invoice-row--sub' + (nextFee === 0 ? ' invoice-row--muted' : '');
          inv.children[4].lastChild.textContent = DATA.formatVnd(nextTotal);
          inv.lastChild.children[0].textContent = nextBalance < 0 ? 'Thu dư' : 'Còn phải thu';
          inv.lastChild.lastChild.textContent = DATA.formatVnd(Math.abs(nextBalance));
          inv.lastChild.className = 'invoice-row tabular invoice-row--balance ' +
            (nextBalance < 0 ? 'invoice-row--credit' : nextBalance === 0 ? 'invoice-row--ok' : 'invoice-row--due');
      }

      var preview = createEl('div', { className:'form-helper tabular','aria-live':'polite' });
      function refreshExtension() {
        preview.hidden = selAction.value !== 'extend';
        if (preview.hidden) return refreshBill(null);
        extension = window.HotelAPI.stayQuote(DATA.INITIAL,'extend',{id:stay.reservationId,fee:selFee ? Number(selFee.value) : stay.lateFee});
        const q = extension.data;
        refreshBill(q);
        preview.textContent = extension.error?.message || 'Gia hạn đến ' + nextTime +
          ' · Phát sinh ' + DATA.formatVnd(q.delta) + ' · Tổng ' + DATA.formatVnd(q.total) +
          (q.balance<0 ? ' · Thu dư ' : ' · Còn nợ ') + DATA.formatVnd(Math.abs(q.balance));
      }
      selAction.addEventListener('change',refreshExtension);

      refreshExtension();
      form.appendChild(preview);

      var fNote = createEl('div', { className: 'form-field' });
      fNote.appendChild(createEl('label', { className: 'form-label', for: 'stay-note-input' }, 'Ghi chú cập nhật'));
      var noteInput = createEl('input', {
        id: 'stay-note-input',
        type: 'text',
        className: 'form-control',
        value: stay.note,
        'aria-describedby': 'stay-note-helper'
      });
      fNote.appendChild(noteInput);
      fNote.appendChild(createEl('span', { id: 'stay-note-helper', className: 'form-helper' }, 'Lưu cục bộ trong phiên trình duyệt để kiểm thử vận hành.'));
      form.appendChild(fNote);

      var actions = createEl('div', { className: 'dialog-actions' });
      var staySubmitBtn = createEl('button', { type: 'submit', className: 'btn-primary' }, 'Lưu thao tác');
      actions.appendChild(staySubmitBtn);
      var cancelBtn = createEl('button', { type: 'button', className: 'btn-secondary' }, 'Đóng');
      cancelBtn.addEventListener('click', closeDialog);
      actions.appendChild(cancelBtn);
      form.appendChild(actions);

      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        if (!canOperateStay(state.role)) {
          showToast('Vai trò hiện tại (' + state.role + ') không có quyền trả phòng hoặc gia hạn lưu trú.');
          closeDialog();
          return;
        }
        var action = selAction.value;
        if (action === 'extend' && extension.error) return showToast(extension.error.message);
        var cleanNote = noteInput.value.trim() || stay.note;
        var restoreBtn = setButtonBusy(staySubmitBtn, action === 'checkout' ? 'Đang trả phòng…' : 'Đang gia hạn…');
        try {
          if (!await request(action,{id:stay.reservationId,note:cleanNote,...(action==='extend'?{expected_delta:extension.data.delta}:{}),fee:selFee ? Number(selFee.value) : stay.lateFee})) return;
          const updated = state.stays.find(s => s.id === stay.id);
          showToast(action === 'checkout'
            ? 'Phòng ' + stay.room + ' chờ dọn. Còn phải thu ' + DATA.formatVnd(updated.balance)
            : 'Đã gia hạn phòng ' + stay.room + ' đến ' + updated.checkoutTime);
          renderAll();
          closeDialog();
        } finally {
          restoreBtn();
        }
      });

      els.dialogBody.appendChild(form);
    } else if (stay.status === 'checked_out') {
      var doneNote = createEl('p', { className: 'mode-desc' }, 'Hồ sơ này đã hoàn tất trả phòng.');
      els.dialogBody.appendChild(doneNote);
    }

    showDialog();
    return true;
  }

  function openBookingDialog(bookingId, triggerEl) {
    if (!canViewBooking(state.role, bookingId)) {
      showToast('Vai trò Khách chỉ được xem đặt phòng cá nhân ' + (state.arrivals[0]?.id || '') + ', không thể mở hồ sơ ' + bookingId + '.');
      return false;
    }

    var booking = state.arrivals.find(function (a) { return a.id === bookingId; });
    if (!booking) return false;
    lastOpener = triggerEl || document.activeElement;
    lastOpenerSelector = '[data-open-booking="' + booking.id + '"]';

    var isGuest = state.role === 'Khách';
    var totalCharge = booking.total;
    var balance = booking.balance;

    els.dialogTitle.textContent = 'Hồ sơ đặt phòng · ' + booking.id;
    els.dialogSubtitle.textContent = booking.guest + ' · Phòng ' + booking.room + ' (' + booking.roomType + ')';
    els.dialogBody.textContent = '';

    var stBadge = createEl('span', {
      className: 'status-badge ' + (booking.status === 'checked_in' ? 'status-badge--ok' : 'status-badge--info')
    }, booking.statusLabel);
    els.dialogBody.appendChild(stBadge);

    var dl = createEl('dl', { className: 'detail-kv-grid' });
    [
      ['Khách đặt phòng', booking.guest],
      [booking.status === 'checked_in' ? 'Trạng thái nhận phòng' : 'Giờ đến dự kiến',
        booking.status === 'checked_in'
          ? 'Đã nhận phòng · ' + booking.arrivalDate + ' (lịch ' + booking.arrivalTime + ')'
          : booking.arrivalTime + ' · ' + booking.arrivalDate],
      ['Thời gian lưu trú', booking.durationLabel + ' (trả ' + booking.checkoutDate + ')'],
      ['Tình trạng phòng', booking.status === 'checked_out' ? 'Đã trả phòng' : booking.status === 'checked_in' ? 'Đã bàn giao phòng ' + booking.room + ' cho khách' : booking.roomReady]
    ].forEach(function (pair) {
      var box = createEl('div', { className: 'detail-kv' });
      box.appendChild(createEl('dt', null, pair[0]));
      box.appendChild(createEl('dd', null, pair[1]));
      dl.appendChild(box);
    });
    els.dialogBody.appendChild(dl);

    var noteBox = createEl('div', { className: 'mode-row' });
    noteBox.appendChild(createEl('span', { className: 'mode-label' }, 'Yêu cầu của khách'));
    noteBox.appendChild(createEl('p', { className: 'mode-desc' }, booking.note));
    if (booking.note) els.dialogBody.appendChild(noteBox);

    /* Deposit & Balance summary */
    var bServiceAmt = booking.serviceAmount != null
      ? booking.serviceAmount
      : Math.max(0, (booking.surcharge || 0) - (booking.lateFee || 0));
    var bLateFeeAmt = booking.lateFee || 0;
    var bBalanceTone = balance < 0 ? ' invoice-row--credit' : (balance === 0 ? ' invoice-row--ok' : ' invoice-row--due');
    var inv = createEl('div', { className: 'invoice-box' });
    [
      ['Tiền phòng (' + booking.durationLabel + ')', DATA.formatVnd(booking.roomAmount), ''],
      ['Dịch vụ / Minibar', DATA.formatVnd(bServiceAmt), bServiceAmt === 0 ? ' invoice-row--muted' : ''],
      ['Phụ thu trả muộn', DATA.formatVnd(bLateFeeAmt), bLateFeeAmt === 0 ? ' invoice-row--muted' : ''],
      ['Tổng tiền lưu trú', DATA.formatVnd(totalCharge), ' invoice-row--total'],
      ['Đã thanh toán', '−' + DATA.formatVnd(booking.paidAmount), ' invoice-row--paid'],
      [balance < 0 ? 'Thu dư' : 'Còn phải thu', DATA.formatVnd(Math.abs(balance)), ' invoice-row--balance' + bBalanceTone]
    ].forEach(function (row) {
      var r = createEl('div', { className: 'invoice-row tabular' + row[2] });
      r.appendChild(createEl('span', null, row[0]));
      r.appendChild(createEl('span', null, row[1]));
      inv.appendChild(r);
    });
    els.dialogBody.appendChild(inv);

    if (isGuest) {
      var guestActions = createEl('div', { className: 'dialog-actions' });
      var bookMoreInDialog = createEl('button', { type: 'button', className: 'btn-primary' }, 'Đặt thêm phòng');
      bookMoreInDialog.addEventListener('click', function () {
        openGuestForm(lastOpener);
      });
      guestActions.appendChild(bookMoreInDialog);
      guestActions.appendChild(createEl('a', { href: '#lich-phong', className: 'btn-secondary' }, 'Phòng trống hôm nay'));
      els.dialogBody.appendChild(guestActions);
    } else if (canReconcileAccounting(state.role)) {
      var exported = !!state.receiptsExported[booking.id];
      var acctForm = createEl('div', { className: 'dialog-form' });
      acctForm.appendChild(createEl('p', { className: 'mode-desc' },
        'Vai trò Kế toán kiểm tra khoản đặt cọc và công nợ dự kiến; thao tác nhận phòng do Lễ tân hoặc Admin thực hiện.'));
      var acctAct = createEl('div', { className: 'dialog-actions' });
      var recBtn = createEl('button', { type: 'button', className: 'btn-primary' },
        exported ? 'Đã đối chiếu tiền cọc' : 'Xác nhận đối chiếu tiền cọc mẫu');
      recBtn.addEventListener('click', async function () {
        if (!canReconcileAccounting(state.role)) {
          showToast('Vai trò hiện tại không có quyền đối chiếu tiền cọc.');
          closeDialog();
          return;
        }
        var restoreBtn = setButtonBusy(recBtn, 'Đang đối chiếu…');
        try {
          if (!await request('reconcile',{id:booking.id})) return;
          showToast('Đã đối chiếu tiền cọc cho ' + booking.id + '.');
          openBookingDialog(booking.id, lastOpener);
        } finally {
          restoreBtn();
        }
      });
      acctAct.appendChild(recBtn);
      acctForm.appendChild(acctAct);
      els.dialogBody.appendChild(acctForm);
    } else if (canOperateBooking(state.role) && booking.status === 'waiting') {
      var form = createEl('form', { className: 'dialog-form', novalidate: '' });

      var fAct = createEl('div', { className: 'form-field' });
      fAct.appendChild(createEl('label', { className: 'form-label', for: 'booking-action-select' }, 'Thao tác nhận phòng'));
      var selAct = createEl('select', { id: 'booking-action-select', className: 'form-control' });
      selAct.appendChild(createEl('option', { value: 'checkin' }, 'Xác nhận khách đã nhận phòng'));
      selAct.appendChild(createEl('option', { value: 'time' }, 'Cập nhật giờ đến dự kiến'));
      if (!booking.readyForCheckin) {
        selAct.options[0].disabled = true;
        selAct.value = 'time';
      }
      fAct.appendChild(selAct);
      form.appendChild(fAct);

      var fTime = createEl('div', { className: 'form-field', hidden: '' });
      fTime.appendChild(createEl('label', { className: 'form-label', for: 'booking-time-input' }, 'Giờ đến dự kiến mới (HH:MM)'));
      var timeInput = createEl('input', {
        id: 'booking-time-input',
        type: 'text',
        className: 'form-control',
        value: booking.arrivalTime,
        placeholder: '15:00',
        'aria-describedby': 'booking-time-error'
      });
      var timeErr = createEl('span', { id: 'booking-time-error', className: 'form-error', role: 'alert', hidden: '' });
      fTime.appendChild(timeInput);
      fTime.appendChild(timeErr);
      form.appendChild(fTime);

      fTime.hidden = selAct.value !== 'time';
      selAct.addEventListener('change', function () {
        fTime.hidden = selAct.value !== 'time';
        timeErr.hidden = true;
        timeInput.removeAttribute('aria-invalid');
      });

      timeInput.addEventListener('input', function () {
        if (!timeErr.hidden && /^([01]\d|2[0-3]):[0-5]\d$/.test(timeInput.value.trim())) {
          timeErr.hidden = true;
          timeInput.removeAttribute('aria-invalid');
        }
      });

      var actRow = createEl('div', { className: 'dialog-actions' });
      var bookingSubmitBtn = createEl('button', { type: 'submit', className: 'btn-primary' }, 'Xác nhận thao tác');
      actRow.appendChild(bookingSubmitBtn);
      var cancelB = createEl('button', { type: 'button', className: 'btn-secondary' }, 'Đóng');
      cancelB.addEventListener('click', closeDialog);
      actRow.appendChild(cancelB);
      form.appendChild(actRow);

      form.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        if (!canOperateBooking(state.role)) {
          showToast('Vai trò hiện tại (' + state.role + ') không có quyền xác nhận nhận phòng hoặc cập nhật đặt phòng.');
          closeDialog();
          return;
        }
        if (selAct.value === 'time') {
          var val = timeInput.value.trim();
          if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(val)) {
            timeErr.textContent = 'Nhập giờ hợp lệ theo định dạng HH:MM (ví dụ 15:30).';
            timeErr.hidden = false;
            timeInput.setAttribute('aria-invalid', 'true');
            timeInput.focus();
            return;
          }
          var restoreTimeBtn = setButtonBusy(bookingSubmitBtn, 'Đang cập nhật…');
          try {
            if (!await request('time',{id:booking.id,time:val})) return;
            showToast('Đã cập nhật giờ đến ' + val);
          } finally {
            restoreTimeBtn();
          }
        } else {
          var restoreCheckinBtn = setButtonBusy(bookingSubmitBtn, 'Đang nhận phòng…');
          try {
            if (!await request('checkin',{id:booking.id})) return;
            showToast('Đã nhận phòng ' + booking.room);
          } finally {
            restoreCheckinBtn();
          }
        }
        renderAll();
        closeDialog();
      });

      els.dialogBody.appendChild(form);
    } else if (booking.status === 'checked_in') {
      els.dialogBody.appendChild(createEl('p', { className: 'mode-desc' }, 'Khách đã hoàn tất nhận phòng.'));
    }

    showDialog();
    return true;
  }

  function openSchedule(trigger) {
    if (!els.dialog.open) {
      lastOpener = isMobileRailOpen() ? els.mobileMenuOpen : trigger;
      lastOpenerSelector = null;
    }
    closeMobileRail(false);
    var stats = computeTodayStats();
    var guest = state.role === 'Khách';
    els.dialogTitle.textContent = 'Lịch phòng · ' + DATA.INITIAL.hotel.snapshotDate;
    els.dialogSubtitle.textContent = guest
      ? stats.unreserved + ' phòng trống sẵn sàng đặt thêm hôm nay'
      : stats.occupied + '/' + stats.total + ' đang ở · ' + stats.unreserved + ' phòng có thể đặt thêm hôm nay';

    var frag = document.createDocumentFragment();

    /* Compact summary pills (non-list so dialog li count stays exact) */
    if (guest) {
      var schedBanner = createEl('div', { className: 'guest-sched-banner' });
      var schedCopy = createEl('div', { className: 'guest-sched-banner-copy' });
      var gChip = createEl('span', { className: 'schedule-chip tabular' });
      gChip.appendChild(createEl('strong', null, String(stats.unreserved)));
      gChip.appendChild(createEl('span', null, 'phòng trống sẵn sàng hôm nay'));
      schedCopy.appendChild(gChip);
      schedCopy.appendChild(createEl('p', { className: 'guest-sched-banner-hint' },
        stats.unreserved <= 1
          ? 'Phần lớn phòng đang có khách trong hôm nay. Chọn ngày nhận khác để xem thêm đến ' + (DATA.INITIAL.hotel?.totalRooms || 12) + ' phòng.'
          : 'Chọn đặt ngay cho hôm nay hoặc đổi ngày nhận để xem thêm lựa chọn.'));
      schedBanner.appendChild(schedCopy);
      if (stats.unreserved) {
        const search = createEl('button', { type: 'button', className: 'btn-secondary guest-sched-alt-btn' }, 'Tìm theo ngày khác');
        search.onclick = () => openGuestForm(trigger);
        schedBanner.appendChild(search);
      }
      frag.appendChild(schedBanner);
    } else {
      var summary = createEl('div', { className: 'schedule-summary' });
      var reservedCount = state.rooms.filter(r => r.bookingId).length;
      [
        [String(stats.occupied), 'đang ở'],
        [String(reservedCount), 'đã giữ'],
        [String(stats.available - reservedCount - stats.unreserved), 'chờ dọn'],
        [String(stats.unreserved), 'trống ngay']
      ].forEach(function (pair) {
        var chip = createEl('span', { className: 'schedule-chip tabular' });
        chip.appendChild(createEl('strong', null, pair[0]));
        chip.appendChild(createEl('span', null, pair[1]));
        summary.appendChild(chip);
      });
      frag.appendChild(summary);
      frag.appendChild(createEl('a', {href:'lich-phong.html', className:'btn-secondary'}, 'Xem lịch theo tầng và ngày'));
    }

    var list = createEl('ul', { className: 'schedule-room-list' });
    state.rooms.forEach(function (room) {
      var vacant = room.status === 'available';
      var dirty = room.housekeeping !== 'CLEAN';
      if (guest && (room.available_today === false || !vacant || room.bookingId || dirty)) return;
      var arrival = state.arrivals.find(function (b) { return b.id === room.bookingId; });
      var stay = state.stays.find(function (s) { return s.id === room.stayId && s.status !== 'checked_out'; });

      var label = vacant ? 'Còn trống' : 'Đang ở';
      var badgeCls = vacant ? 'status-badge--ok' : 'status-badge--neutral';
      var itemCls = 'schedule-room-item' + (vacant && !arrival && !dirty ? ' schedule-room-item--available' : '');
      if (dirty) { label = HotelAPI.housekeepingLabels[room.housekeeping]; badgeCls = 'status-badge--warn'; }

      if (vacant && arrival) {
        label = 'Đã giữ · ' + arrival.arrivalTime;
        badgeCls = 'status-badge--info';
      }
      if (stay && stay.status !== 'occupied') {
        label = stay.statusLabel + ' · ' + stay.checkoutTime;
        badgeCls = stay.status === 'overdue' ? 'status-badge--danger' : 'status-badge--warn';
        if (stay.status === 'overdue') itemCls = 'schedule-room-item schedule-room-item--overdue';
      }

      var item = createEl('li', { className: itemCls });

      var top = createEl('div', { className: 'schedule-room-top' });
      var titleWrap = createEl('span', { className: 'schedule-room-title tabular' });
      titleWrap.appendChild(createEl('span', null, 'Phòng ' + room.number));
      titleWrap.appendChild(createEl('span', { className: 'schedule-room-floor' }, 'Tầng ' + room.floor));
      top.appendChild(titleWrap);
      top.appendChild(createEl('span', { className: 'status-badge ' + badgeCls }, label));
      item.appendChild(top);

      item.appendChild(createEl('p', { className: 'schedule-room-meta tabular' }, room.type + ' · ' +
        (room.rate == null ? 'Chưa có giá đêm' : DATA.formatVnd(room.rate) + '/đêm')));
      if (HotelAPI.quickClean(room) && canOperateStay()) {
        const clean = createEl('button',{type:'button',className:'code-chip-btn'},'Xác nhận đã dọn');
        clean.addEventListener('click',async () => {
          var restoreClean = setButtonBusy(clean, 'Đang cập nhật…');
          try {
            if (await request('clean',{id:room.id})) {
              renderAll();
              openSchedule(trigger);
              showToast('Đã dọn sạch phòng ' + room.number + '.', 'success');
            }
          } finally {
            restoreClean();
          }
        });
        item.appendChild(clean);
      }
      if (!guest) {
        var hasFooter = room.guest || (vacant && arrival) || stay;
        if (hasFooter) {
          var foot = createEl('div', { className: 'schedule-room-foot' });
          var guestLabel = stay
            ? 'Khách: ' + stay.guest
            : (vacant && arrival ? 'Khách đặt: ' + arrival.guest : 'Khách: ' + room.guest);
          foot.appendChild(createEl('span', null, guestLabel));
          if (stay) {
            foot.appendChild(createEl('button', {
              type: 'button',
              className: 'code-chip-btn',
              dataset: { openStay: stay.id }
            }, stay.id));
          } else if (vacant && arrival) {
            foot.appendChild(createEl('button', {
              type: 'button',
              className: 'code-chip-btn',
              dataset: { openBooking: arrival.id }
            }, arrival.id));
          }
          item.appendChild(foot);
        }
      }

      if (guest) {
        var rType = (DATA.INITIAL.room_types || []).find(function (t) { return t.id === room.room_type_id; });
        var rMedia = getRoomMedia(room.room_type_id, 0);
        var guestFoot = createEl('div', { className: 'guest-sched-foot' });
        var capInfo = createEl('span', { className: 'guest-sched-spec' },
          (rType ? 'Tối đa ' + rType.capacity + ' khách · ' : '') + rMedia.specs.split(' · ').slice(0, 2).join(' · '));
        const book = createEl('button', { type: 'button', className: 'btn-primary guest-sched-cta' }, 'Đặt phòng ' + room.number);
        book.onclick = () => openGuestForm(trigger, room.id);
        guestFoot.append(capInfo, book);
        item.append(guestFoot);
      }
      list.appendChild(item);
    });

    frag.appendChild(list);
    if (guest && !list.childElementCount) {
      var emptySched = createEl('div', { className: 'guest-sched-empty' });
      emptySched.appendChild(createEl('p', { className: 'guest-sched-empty-text' },
        'Hôm nay hết phòng sẵn sàng. Bạn có thể chọn ngày khác để đặt trước.'));
      const find = createEl('button', { type: 'button', className: 'btn-primary' }, 'Tìm phòng theo ngày');
      find.onclick = () => openGuestForm(trigger);
      emptySched.appendChild(find);
      frag.append(emptySched);
    }
    els.dialogBody.replaceChildren(frag);
    els.dialogBody.scrollTop = 0;
    showDialog();
  }

  function openGuestForm(trigger, preferred) {
    if (state.role !== 'Khách') return;
    lastOpener = trigger;
    lastOpenerSelector = '#guest-book';
    var guestProfile = (DATA.INITIAL.guests || [])[0] || { name: 'Khách lưu trú', phone: '' };
    var vatPct = DATA.INITIAL.hotel?.vat_percent ?? 10;
    var maxCapacity = Math.max(1, ...(DATA.INITIAL.room_types || []).map(function (t) { return t.capacity || 2; }));
    var initials = guestProfile.name.trim().split(/\s+/).slice(-2).map(function (w) { return w[0]; }).join('').toUpperCase();

    els.dialogTitle.textContent = 'Đặt phòng mới';
    els.dialogSubtitle.textContent = guestProfile.name + ' · Nhận phòng 14:00 · Trả phòng 12:00';

    const form = createEl('form', { className: 'guest-booking-form', id: 'guest-form', novalidate: '' });

    /* Guest Identity Strip */
    var identityBar = createEl('div', { className: 'guest-identity-strip' });
    identityBar.appendChild(createEl('span', { className: 'guest-avatar', 'aria-hidden': 'true' }, initials || 'KH'));
    var idCopy = createEl('div', { className: 'guest-identity-copy' });
    idCopy.appendChild(createEl('strong', { className: 'guest-identity-name' }, guestProfile.name));
    idCopy.appendChild(createEl('span', { className: 'guest-identity-meta tabular' },
      (guestProfile.phone ? guestProfile.phone + ' · ' : '') + 'Nhận 14:00 · Trả 12:00'));
    identityBar.appendChild(idCopy);
    identityBar.appendChild(createEl('span', { className: 'status-badge status-badge--ok' }, 'Giá niêm yết'));
    form.appendChild(identityBar);

    /* Step 1: Stay Window & Guest Count */
    var searchSection = createEl('section', { className: 'guest-form-section' });
    var searchHead = createEl('div', { className: 'guest-form-section-head' });
    searchHead.appendChild(createEl('h3', { className: 'guest-form-section-title' }, 'Thời gian lưu trú & số khách'));
    var stayBadge = createEl('span', { className: 'status-badge status-badge--info tabular', id: 'guest-nights-badge' }, '1 đêm');
    searchHead.appendChild(stayBadge);
    searchSection.appendChild(searchHead);

    var dateGrid = createEl('div', { className: 'guest-date-grid' });
    var arrivalField = createEl('label', { className: 'form-field' });
    arrivalField.appendChild(createEl('span', { className: 'form-label' }, 'Ngày nhận phòng'));
    var arrival = createEl('input', { className: 'form-control tabular', type: 'date', name: 'arrival', required: '' });
    arrivalField.appendChild(arrival);

    var departureField = createEl('label', { className: 'form-field' });
    departureField.appendChild(createEl('span', { className: 'form-label' }, 'Ngày trả phòng'));
    var departure = createEl('input', { className: 'form-control tabular', type: 'date', name: 'departure', required: '' });
    departureField.appendChild(departure);
    dateGrid.append(arrivalField, departureField);

    var occupancyRow = createEl('div', { className: 'guest-occupancy-row' });
    var countField = createEl('label', { className: 'form-field guest-count-field' });
    countField.appendChild(createEl('span', { className: 'form-label' }, 'Số khách (tối đa ' + maxCapacity + ')'));
    var guest_count = createEl('input', {
      className: 'form-control tabular',
      type: 'number',
      name: 'guest_count',
      min: '1',
      value: '1',
      required: ''
    });
    countField.appendChild(guest_count);

    var windowPreview = createEl('div', { className: 'guest-window-preview' });
    windowPreview.appendChild(createEl('span', { className: 'guest-window-label' }, 'Lịch nhận – trả tiêu chuẩn'));
    var windowText = createEl('strong', { className: 'guest-window-value tabular' }, '—');
    windowPreview.appendChild(windowText);
    occupancyRow.append(countField, windowPreview);

    /* Quick-Date Strip with clear Active / Available / Sold-Out visual states */
    var quickDatesWrap = createEl('div', { className: 'guest-quick-dates-wrap' });
    var quickDatesHead = createEl('div', { className: 'guest-quick-dates-head' });
    quickDatesHead.appendChild(createEl('span', { className: 'guest-quick-dates-label' }, 'Chọn nhanh ngày nhận'));
    quickDatesHead.appendChild(createEl('span', { className: 'guest-quick-dates-meta' }, 'Giữ nguyên số đêm & khách'));
    const quickDates = createEl('div', {
      id: 'guest-quick-dates',
      className: 'guest-quick-dates',
      role: 'group',
      'aria-label': 'Đổi ngày nhận, giữ nguyên số đêm và số khách'
    });
    var dateHint = createEl('p', { className: 'guest-date-hint', id: 'guest-date-hint', hidden: '' });
    quickDatesWrap.append(quickDatesHead, quickDates, dateHint);

    searchSection.append(dateGrid, occupancyRow, quickDatesWrap);
    form.appendChild(searchSection);

    /* Step 2: Available Room Cards (Radiogroup — zero <button> inside to preserve QA #guest-form button) */
    var roomsSection = createEl('section', { className: 'guest-form-section' });
    var roomsHead = createEl('div', { className: 'guest-form-section-head' });
    roomsHead.appendChild(createEl('h3', { className: 'guest-form-section-title' }, 'Chọn phòng khả dụng'));
    var availCountPill = createEl('span', { className: 'status-badge status-badge--neutral tabular' }, 'Đang tìm…');
    roomsHead.appendChild(availCountPill);
    roomsSection.appendChild(roomsHead);

    var typeFiltersWrap = createEl('div', {
      className: 'guest-type-filters',
      id: 'guest-type-filters',
      role: 'group',
      'aria-label': 'Lọc phòng khả dụng theo hạng phòng',
      hidden: ''
    });
    roomsSection.appendChild(typeFiltersWrap);

    var roomCardsWrap = createEl('div', {
      className: 'guest-room-cards',
      id: 'guest-room-cards',
      role: 'radiogroup',
      'aria-label': 'Danh sách phòng khả dụng'
    });
    roomsSection.appendChild(roomCardsWrap);

    var selectRow = createEl('label', { className: 'guest-select-row' });
    selectRow.appendChild(createEl('span', { className: 'guest-select-row-label' }, 'Chọn nhanh'));
    var room_id = createEl('select', { className: 'form-control guest-select-compact tabular', name: 'room_id', required: '' });
    selectRow.appendChild(room_id);
    roomsSection.appendChild(selectRow);
    form.appendChild(roomsSection);

    /* Live Status / Validation Message */
    var message = createEl('p', { role: 'status', className: 'guest-form-status', 'aria-live': 'polite' });
    form.appendChild(message);

    /* Step 3: Live Price Breakdown Box */
    var quoteCard = createEl('div', { className: 'guest-quote-box', id: 'guest-quote-box', hidden: '' });
    var quoteHead = createEl('div', { className: 'guest-quote-head' });
    var quoteRoomTitle = createEl('strong', { className: 'guest-quote-room' });
    var quoteStayMeta = createEl('span', { className: 'guest-quote-meta tabular' });
    quoteHead.append(quoteRoomTitle, quoteStayMeta);

    var quoteRows = createEl('div', { className: 'guest-quote-rows' });
    var quoteUnitRow = createEl('div', { className: 'guest-quote-row tabular' });
    var quoteUnitLabel = createEl('span');
    var quoteUnitVal = createEl('span');
    quoteUnitRow.append(quoteUnitLabel, quoteUnitVal);

    var quoteVatRow = createEl('div', { className: 'guest-quote-row guest-quote-row--muted tabular' });
    quoteVatRow.appendChild(createEl('span', null, 'Đã gồm VAT (' + vatPct + '%)'));
    var quoteVatVal = createEl('span');
    quoteVatRow.appendChild(quoteVatVal);

    var quoteTotalRow = createEl('div', { className: 'guest-quote-row guest-quote-row--total tabular' });
    quoteTotalRow.appendChild(createEl('span', null, 'Tổng cộng dự kiến'));
    var quoteTotalVal = createEl('strong');
    quoteTotalRow.appendChild(quoteTotalVal);

    quoteRows.append(quoteUnitRow, quoteVatRow, quoteTotalRow);
    var quoteFoot = createEl('p', { className: 'guest-quote-foot' },
      'Giá chốt theo ngày nhận phòng · Không cần thanh toán trước, thanh toán tại quầy lễ tân khi nhận phòng.');
    quoteCard.append(quoteHead, quoteRows, quoteFoot);
    form.appendChild(quoteCard);

    /* Sticky Submit Action — ONLY <button> inside #guest-form */
    var submitBar = createEl('div', { className: 'guest-submit-bar' });
    var submit = createEl('button', { className: 'btn-primary guest-submit-btn', type: 'submit', disabled: '' }, 'Xác nhận đặt phòng');
    submitBar.appendChild(submit);
    form.appendChild(submitBar);

    const nextDay = date => new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
    const fmtVi = iso => iso ? iso.split('-').reverse().join('/') : '';
    const fmtShort = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
    const calcNights = (a, b) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 86400000));

    const now = DATA.INITIAL.now, today = now.slice(0, 10);
    arrival.min = arrival.value = now.slice(11, 19) > '14:00:00' ? nextDay(today) : today;
    departure.min = nextDay(arrival.value);
    departure.value = nextDay(arrival.value);

    let sequence = 0, criteria, currentOptions = [], activeRoomType = 'ALL';

    function renderQuickDateSkeleton() {
      quickDates.replaceChildren();
      for (var i = 0; i < 3; i++) {
        quickDates.appendChild(createEl('span', { className: 'guest-quick-date-skeleton', 'aria-hidden': 'true' }));
      }
      dateHint.hidden = true;
    }

    async function compareDates(seq, query, count) {
      const nights = calcNights(query.arrival, query.departure);
      const first = arrival.min;
      const days = [first, nextDay(first), nextDay(nextDay(first))];
      const choices = await Promise.all(days.map(async day => {
        const end = new Date(Date.parse(day) + nights * 86400000).toISOString().slice(0, 10);
        if (day === query.arrival) return { day, end, count };
        const result = await window.hotelApi('guestAvailability', {
          arrival: day, departure: end, guest_count: query.guest_count, revision: state.revision
        });
        return result.error ? null : { day, end, count: result.data.length };
      }));
      if (seq !== sequence || !form.isConnected) return;
      quickDates.replaceChildren();

      var validChoices = choices.filter(Boolean);
      for (const choice of validChoices) {
        const selected = choice.day === query.arrival;
        const isEmpty = choice.count === 0;
        const isScarce = choice.count === 1;
        const stateClasses = ['guest-quick-date', 'tabular'];
        if (selected) stateClasses.push('guest-quick-date--selected');
        if (isEmpty) stateClasses.push('guest-quick-date--empty');
        else if (isScarce) stateClasses.push('guest-quick-date--scarce');
        else stateClasses.push('guest-quick-date--available');

        const labelText = fmtShort(choice.day) + ' · ' + (isEmpty ? 'Hết phòng' : (choice.count + ' phòng'));
        const ariaDesc = (selected ? 'Đang chọn ngày ' : 'Chọn ngày ') + fmtShort(choice.day) + ', ' +
          (isEmpty ? 'hết phòng phù hợp' : ('còn ' + choice.count + ' phòng khả dụng'));

        const option = createEl('input', {
          type: 'button',
          className: stateClasses.join(' '),
          'data-arrival': choice.day,
          'data-availability': isEmpty ? 'empty' : (isScarce ? 'scarce' : 'plenty'),
          'aria-pressed': String(selected),
          'aria-label': ariaDesc,
          value: labelText
        });
        option.disabled = selected || isEmpty;
        option.onclick = () => {
          if (selected || isEmpty) return;
          arrival.value = choice.day;
          departure.value = choice.end;
          preferred = '';
          arrival.focus();
          refresh();
        };
        quickDates.appendChild(option);
      }

      /* Calm contextual guidance when current date is full or has only 1 room while nearby dates have more */
      var betterDays = validChoices.filter(function (c) { return c.day !== query.arrival && c.count > count; });
      if (count === 0 && betterDays.length) {
        dateHint.textContent = 'Ngày ' + fmtShort(query.arrival) + ' đã hết phòng phù hợp — chọn ' +
          betterDays.map(function (c) { return fmtShort(c.day) + ' (' + c.count + ' phòng)'; }).join(' hoặc ') + ' ở trên.';
        dateHint.className = 'guest-date-hint guest-date-hint--warn';
        dateHint.hidden = false;
      } else if (count === 1 && betterDays.length) {
        dateHint.textContent = 'Ngày ' + fmtShort(query.arrival) + ' chỉ còn 1 phòng sẵn sàng. Chọn ' +
          betterDays.map(function (c) { return fmtShort(c.day) + ' (' + c.count + ' phòng)'; }).join(' hoặc ') + ' để xem thêm lựa chọn.';
        dateHint.className = 'guest-date-hint';
        dateHint.hidden = false;
      } else {
        dateHint.hidden = true;
      }
    }

    function setMessage(text, tone) {
      message.textContent = text || '';
      message.className = 'guest-form-status' + (tone ? ' guest-form-status--' + tone : '');
    }

    function updateWindowMeta() {
      if (arrival.value && departure.value && departure.value > arrival.value) {
        var nights = calcNights(arrival.value, departure.value);
        stayBadge.textContent = nights + ' đêm';
        stayBadge.className = 'status-badge status-badge--info tabular';
        windowText.textContent = fmtShort(arrival.value) + ' (14:00) → ' + fmtShort(departure.value) + ' (12:00)';
      } else {
        stayBadge.textContent = 'Chưa hợp lệ';
        stayBadge.className = 'status-badge status-badge--warn tabular';
        windowText.textContent = 'Chọn ngày trả sau ngày nhận';
      }
    }

    function applyTypeFilter(typeName, ensureSelection) {
      activeRoomType = typeName || 'ALL';
      typeFiltersWrap.querySelectorAll('.guest-type-chip').forEach(function (chip) {
        chip.setAttribute('aria-pressed', String(chip.dataset.roomTypeFilter === activeRoomType));
      });
      var firstVisibleId = null;
      var selectedVisible = false;
      var visibleCount = 0;
      roomCardsWrap.querySelectorAll('.guest-room-option').forEach(function (card) {
        var match = activeRoomType === 'ALL' || card.dataset.roomType === activeRoomType;
        card.hidden = !match;
        if (match) {
          visibleCount += 1;
          var radio = card.querySelector('input[type="radio"]');
          if (!firstVisibleId && radio) firstVisibleId = radio.value;
          if (radio && radio.value === room_id.value) selectedVisible = true;
        }
      });
      roomCardsWrap.scrollTop = 0;
      if (currentOptions.length) {
        availCountPill.textContent = activeRoomType === 'ALL'
          ? (currentOptions.length + ' phòng khả dụng')
          : (visibleCount + '/' + currentOptions.length + ' phòng');
      }
      if (ensureSelection && !selectedVisible && firstVisibleId) {
        room_id.value = firstVisibleId;
        preferred = firstVisibleId;
        setMessage('', '');
        updateQuoteAndCards(false);
      }
    }

    function renderTypeFilters(options) {
      typeFiltersWrap.replaceChildren();
      var counts = {};
      options.forEach(function (rm) {
        counts[rm.type] = (counts[rm.type] || 0) + 1;
      });
      var orderedTypes = (DATA.INITIAL.room_types || [])
        .map(function (t) { return t.name; })
        .filter(function (name) { return counts[name]; });
      Object.keys(counts).forEach(function (name) {
        if (!orderedTypes.includes(name)) orderedTypes.push(name);
      });

      if (orderedTypes.length < 2) {
        typeFiltersWrap.hidden = true;
        return;
      }

      var allChip = createEl('input', {
        type: 'button',
        className: 'guest-type-chip tabular',
        'data-room-type-filter': 'ALL',
        'aria-pressed': String(activeRoomType === 'ALL'),
        value: 'Tất cả (' + options.length + ')'
      });
      allChip.onclick = function () { applyTypeFilter('ALL', false); };
      typeFiltersWrap.appendChild(allChip);

      orderedTypes.forEach(function (typeName) {
        var chip = createEl('input', {
          type: 'button',
          className: 'guest-type-chip tabular',
          'data-room-type-filter': typeName,
          'aria-pressed': String(activeRoomType === typeName),
          value: typeName + ' (' + counts[typeName] + ')'
        });
        chip.onclick = function () { applyTypeFilter(typeName, true); };
        typeFiltersWrap.appendChild(chip);
      });

      typeFiltersWrap.hidden = false;
    }

    function updateQuoteAndCards(scrollSelected) {
      var selectedId = room_id.value;
      var selectedCard = null;
      roomCardsWrap.querySelectorAll('input[type="radio"]').forEach(function (radio) {
        var isMatch = radio.value === selectedId;
        radio.checked = isMatch;
        if (radio.parentElement) {
          radio.parentElement.classList.toggle('is-selected', isMatch);
          if (isMatch) selectedCard = radio.parentElement;
        }
      });
      if (scrollSelected && selectedCard && !selectedCard.hidden && typeof selectedCard.scrollIntoView === 'function') {
        selectedCard.scrollIntoView({ block: 'nearest' });
      }

      var picked = currentOptions.find(function (opt) { return opt.id === selectedId; });
      if (!picked || !criteria) {
        quoteCard.hidden = true;
        submit.textContent = 'Xác nhận đặt phòng';
        submit.disabled = true;
        return;
      }

      var nights = calcNights(criteria.arrival, criteria.departure);
      var perNight = Math.round(picked.total / nights);
      var vatAmount = vatPct > 0 ? Math.round((picked.total * vatPct) / (100 + vatPct)) : 0;

      quoteRoomTitle.textContent = 'Phòng ' + picked.number + ' · ' + picked.type;
      quoteStayMeta.textContent = fmtVi(criteria.arrival) + ' – ' + fmtVi(criteria.departure) + ' · ' + nights + ' đêm · ' + criteria.guest_count + ' khách';
      quoteUnitLabel.textContent = 'Tiền phòng (' + nights + ' đêm × ' + DATA.formatVnd(perNight) + ')';
      quoteUnitVal.textContent = DATA.formatVnd(picked.total);
      quoteVatVal.textContent = DATA.formatVnd(vatAmount);
      quoteTotalVal.textContent = DATA.formatVnd(picked.total);
      quoteCard.hidden = false;

      submit.textContent = 'Xác nhận đặt Phòng ' + picked.number + ' · ' + DATA.formatVnd(picked.total);
      submit.disabled = false;
    }

    function getRoomFloorLabel(rm) {
      var snapRoom = (DATA.INITIAL.rooms || []).find(function (r) { return r.id === rm.id; });
      if (snapRoom && snapRoom.floor != null) return 'Tầng ' + snapRoom.floor;
      if (/^[1-9]\d{2,}$/.test(String(rm.number))) return 'Tầng ' + String(rm.number)[0];
      return '';
    }

    function renderRoomCards(options) {
      roomCardsWrap.replaceChildren();
      var useCompactGrid = options.length >= 3;
      roomCardsWrap.className = 'guest-room-cards' + (useCompactGrid ? ' guest-room-cards--grid' : '');
      if (!options.length) return;

      var nights = calcNights(criteria.arrival, criteria.departure);
      options.forEach(function (rm, idx) {
        var typeObj = (DATA.INITIAL.room_types || []).find(function (t) { return t.name === rm.type; });
        var media = getRoomMedia(typeObj ? typeObj.id : null, idx);
        var perNight = Math.round(rm.total / nights);
        var isPicked = room_id.value === rm.id;
        var floorLabel = getRoomFloorLabel(rm);

        var card = createEl('label', {
          className: 'guest-room-option' + (useCompactGrid ? ' guest-room-option--compact' : '') + (isPicked ? ' is-selected' : ''),
          'data-room-type': rm.type
        });
        var radio = createEl('input', {
          type: 'radio',
          name: 'guest_room_choice',
          value: rm.id,
          className: 'sr-only'
        });
        radio.checked = isPicked;
        radio.addEventListener('change', function () {
          if (radio.checked) {
            room_id.value = rm.id;
            preferred = rm.id;
            setMessage('', '');
            updateQuoteAndCards(false);
          }
        });

        var checkMark = createEl('span', { className: 'guest-room-option-check', 'aria-hidden': 'true' });
        checkMark.appendChild(makeIcon('check'));

        if (useCompactGrid) {
          var topRow = createEl('span', { className: 'guest-room-compact-top' });
          var idGroup = createEl('span', { className: 'guest-room-compact-id' });
          idGroup.appendChild(createEl('strong', { className: 'tabular' }, 'Phòng ' + rm.number));
          if (floorLabel) {
            idGroup.appendChild(createEl('span', { className: 'guest-room-floor-tag tabular' }, floorLabel));
          }
          topRow.append(idGroup, checkMark);

          var metaLine = createEl('span', { className: 'guest-room-compact-meta' },
            rm.type + (typeObj ? (' · ' + typeObj.capacity + ' khách') : ''));

          var footRow = createEl('span', { className: 'guest-room-compact-foot tabular' });
          var priceWrap = createEl('span', { className: 'guest-room-compact-price-wrap' });
          priceWrap.appendChild(createEl('strong', { className: 'guest-room-compact-price' }, DATA.formatVnd(rm.total)));
          priceWrap.appendChild(createEl('span', { className: 'guest-room-compact-unit' },
            nights > 1 ? (DATA.formatVnd(perNight) + '/đêm') : '/đêm'));
          footRow.appendChild(priceWrap);
          if (rm.season) {
            footRow.appendChild(createEl('span', { className: 'guest-room-season-tag' }, rm.season));
          }

          card.append(radio, topRow, metaLine, footRow);
        } else {
          var thumb = createEl('span', { className: 'guest-room-option-thumb' });
          thumb.style.background = media.gradient;
          thumb.appendChild(makeIcon('bed'));
          thumb.appendChild(createProgressiveImg(media.url, 'Phòng ' + rm.number + ' · ' + rm.type));

          var info = createEl('span', { className: 'guest-room-option-info' });
          var titleRow = createEl('span', { className: 'guest-room-option-title' });
          titleRow.appendChild(createEl('strong', { className: 'tabular' }, 'Phòng ' + rm.number));
          if (floorLabel) {
            titleRow.appendChild(createEl('span', { className: 'guest-room-floor-tag tabular' }, floorLabel));
          }
          titleRow.appendChild(createEl('span', { className: 'guest-room-option-type' }, rm.type));
          info.appendChild(titleRow);

          var specText = (typeObj ? 'Tối đa ' + typeObj.capacity + ' khách · ' : '') + media.specs.split(' · ').slice(0, 2).join(' · ');
          info.appendChild(createEl('span', { className: 'guest-room-option-specs' }, specText));

          if (rm.season) {
            info.appendChild(createEl('span', { className: 'guest-room-season-tag' }, 'Giá mùa · ' + rm.season));
          }

          var priceCol = createEl('span', { className: 'guest-room-option-price tabular' });
          priceCol.appendChild(createEl('strong', null, DATA.formatVnd(rm.total)));
          priceCol.appendChild(createEl('span', null, nights > 1 ? (DATA.formatVnd(perNight) + '/đêm') : '1 đêm · gồm VAT'));

          card.append(radio, thumb, info, priceCol, checkMark);
        }

        roomCardsWrap.appendChild(card);
      });
    }

    async function refresh() {
      const seq = ++sequence;
      activeRoomType = 'ALL';
      renderQuickDateSkeleton();
      typeFiltersWrap.replaceChildren();
      typeFiltersWrap.hidden = true;
      currentOptions = [];
      room_id.replaceChildren();
      roomCardsWrap.replaceChildren();
      roomCardsWrap.className = 'guest-room-cards';
      selectRow.hidden = true;
      updateQuoteAndCards(false);
      setMessage('', '');
      updateWindowMeta();

      if (!arrival.value || !arrival.validity.valid) {
        quickDates.replaceChildren();
        availCountPill.textContent = 'Chọn ngày nhận';
        availCountPill.className = 'status-badge status-badge--warn tabular';
        return;
      }
      departure.min = nextDay(arrival.value);
      if (!departure.validity.valid || !guest_count.validity.valid) {
        quickDates.replaceChildren();
        availCountPill.textContent = 'Kiểm tra thông tin';
        availCountPill.className = 'status-badge status-badge--warn tabular';
        setMessage('Chọn ngày trả sau ngày nhận và nhập số khách hợp lệ.', 'warn');
        return;
      }

      criteria = { arrival: arrival.value, departure: departure.value, guest_count: guest_count.valueAsNumber };
      availCountPill.textContent = 'Đang tìm…';
      availCountPill.className = 'status-badge status-badge--neutral tabular';
      setMessage('Đang tìm phòng phù hợp…', 'info');

      const result = await window.hotelApi('guestAvailability', { ...criteria, revision: state.revision });
      if (seq !== sequence) return;
      if (!result.error) compareDates(seq, criteria, result.data.length);
      else quickDates.replaceChildren();

      if (result.error || !result.data.length) {
        availCountPill.textContent = '0 phòng trống';
        availCountPill.className = 'status-badge status-badge--danger tabular';
        roomCardsWrap.appendChild(createEl('div', { className: 'guest-rooms-empty' },
          result.error?.message || 'Không còn phòng phù hợp trong khoảng ngày hoặc số khách này. Hãy chọn ngày nhận khác ở trên hoặc giảm số khách.'));
        setMessage(result.error?.message || 'Không có phòng phù hợp. Hãy đổi ngày hoặc số khách.', 'warn');
        return;
      }

      currentOptions = result.data;
      availCountPill.textContent = result.data.length + ' phòng khả dụng';
      availCountPill.className = 'status-badge status-badge--ok tabular';

      for (const room of result.data) {
        room_id.add(new Option(
          'Phòng ' + room.number + ' · ' + room.type + ' · ' + DATA.formatVnd(room.total),
          room.id
        ));
      }

      if (preferred && !result.data.some(room => room.id === preferred)) {
        room_id.add(new Option('Chọn phòng khác', ''), 0);
        room_id.value = '';
      } else if (preferred) {
        room_id.value = preferred;
      }

      selectRow.hidden = false;
      renderTypeFilters(result.data);
      renderRoomCards(result.data);
      updateQuoteAndCards(false);
      if (!room_id.value) {
        setMessage('Phòng đã chọn không còn phù hợp. Hãy chọn một phòng khả dụng ở trên.', 'warn');
      } else {
        setMessage('', '');
      }
    }

    room_id.onchange = () => {
      preferred = room_id.value;
      var picked = currentOptions.find(function (opt) { return opt.id === room_id.value; });
      if (picked && activeRoomType !== 'ALL' && picked.type !== activeRoomType) {
        applyTypeFilter('ALL', false);
      }
      setMessage('', '');
      updateQuoteAndCards(true);
    };
    arrival.oninput = () => {
      if (arrival.value && departure.value && departure.value <= arrival.value) {
        departure.value = nextDay(arrival.value);
      }
      refresh();
    };
    departure.oninput = refresh;
    guest_count.oninput = refresh;

    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled || !room_id.value) return;
      submit.disabled = true;
      submit.setAttribute('data-submitting', 'true');
      submit.textContent = 'Đang xác nhận đặt phòng…';
      if (!await request('reserveRoom', { ...criteria, room_id: room_id.value }, message)) {
        submit.removeAttribute('data-submitting');
        message.className = 'guest-form-status guest-form-status--danger';
        updateQuoteAndCards(false);
        return;
      }
      submit.removeAttribute('data-submitting');
      closeDialog();
      renderAll();
      showToast('Đã đặt phòng thành công · ' + state.arrivals.at(-1).id);
    };

    els.dialogBody.replaceChildren(form);
    els.dialogBody.scrollTop = 0;
    showDialog('guest');
    refresh();
  }

  function openCatalog(trigger) {
    lastOpener = isMobileRailOpen() ? els.mobileMenuOpen : trigger;
    lastOpenerSelector = null;
    closeMobileRail(false);
    const body = els.dialogBody;
    const labels = { rooms: 'Phòng', room_types: 'Loại phòng', rates: 'Bảng giá' };
    const units = { HOUR: 'Giờ', NIGHT: 'Đêm', DAY: 'Ngày' };
    const unitLower = { HOUR: 'giờ', NIGHT: 'đêm', DAY: 'ngày' };
    const cleaning = HotelAPI.housekeepingLabels;
    const error = createEl('div', { role: 'alert', className: 'catalog-alert-box' });

    const fmtDateVi = iso => (iso && iso.length >= 10) ? iso.slice(0, 10).split('-').reverse().join('/') : '';
    const roundVnd = amount => Math.max(50000, Math.round(amount / 10000) * 10000);

    const ui = {
      roomFloor: 'ALL',
      roomType: 'ALL',
      roomClean: 'ALL',
      rateType: 'ALL',
      rateUnit: 'ALL',
      rateScope: 'ALL',
      previewDate: DATA.INITIAL.now.slice(0, 10)
    };

    const makeBtn = (text, fn, cls, iconName) => {
      const b = createEl('button', { type: 'button', className: cls || 'btn-secondary' });
      if (iconName) b.appendChild(makeIcon(iconName));
      b.appendChild(createEl('span', null, text));
      b.addEventListener('click', fn);
      return b;
    };

    const getBaseNightAmount = (data, typeId) => {
      const todayIso = data.now.slice(0, 10);
      const base = data.rates.find(r => r.room_type_id === typeId && r.unit === 'NIGHT' && !r.season)
        || window.HotelAPI.rateFor(data.rates, typeId, 'NIGHT', todayIso);
      return base ? base.amount : 1000000;
    };

    const buildRateTemplates = (data, typeId) => {
      const base = getBaseNightAmount(data, typeId);
      const year = Number(data.now.slice(0, 4)) + 1;
      return [
        {
          id: 'std-night',
          name: 'Giá chuẩn cả năm',
          desc: 'Áp dụng theo đêm từ 01/01 – 31/12/' + year,
          values: {
            room_type_id: typeId,
            unit: 'NIGHT',
            amount: base,
            season: '',
            valid_from: year + '-01-01',
            valid_to: year + '-12-31'
          }
        },
        {
          id: 'tet-holiday',
          name: 'Mùa lễ Tết (+250k)',
          desc: 'Ưu tiên thay thế giá chuẩn dịp cao điểm lễ Tết',
          values: {
            room_type_id: typeId,
            unit: 'NIGHT',
            amount: base + 250000,
            season: 'Tết Nguyên đán',
            valid_from: year + '-02-05',
            valid_to: year + '-02-12'
          }
        },
        {
          id: 'weekend-peak',
          name: 'Cao điểm cuối tuần (+15%)',
          desc: 'Đề xuất ' + DATA.formatVnd(roundVnd(base * 1.15)) + '/đêm',
          values: {
            room_type_id: typeId,
            unit: 'NIGHT',
            amount: roundVnd(base * 1.15),
            season: 'Cuối tuần cao điểm',
            valid_from: year + '-01-08',
            valid_to: year + '-01-10'
          }
        },
        {
          id: 'hourly-pack',
          name: 'Nghỉ theo giờ (20%)',
          desc: 'Đề xuất ' + DATA.formatVnd(roundVnd(base * 0.2)) + '/giờ cho năm ' + year,
          values: {
            room_type_id: typeId,
            unit: 'HOUR',
            amount: roundVnd(base * 0.2),
            season: '',
            valid_from: year + '-01-01',
            valid_to: year + '-12-31'
          }
        },
        {
          id: 'day-use',
          name: 'Lưu trú nguyên ngày (150%)',
          desc: 'Đề xuất ' + DATA.formatVnd(roundVnd(base * 1.5)) + '/ngày cho năm ' + year,
          values: {
            room_type_id: typeId,
            unit: 'DAY',
            amount: roundVnd(base * 1.5),
            season: '',
            valid_from: year + '-01-01',
            valid_to: year + '-12-31'
          }
        }
      ];
    };

    function view(entity, row, deleting = false) {
      const data = DATA.INITIAL;
      const types = Object.fromEntries(data.room_types.map(t => [t.id, t.name]));
      const typeMap = Object.fromEntries(data.room_types.map((t, idx) => [t.id, { ...t, idx }]));
      const todayIso = data.now.slice(0, 10);

      const describe = r => {
        if (entity === 'rooms') {
          return 'Phòng ' + r.number + ' · Tầng ' + r.floor + ' · ' + (types[r.room_type_id] || '') + ' · ' + cleaning[r.housekeeping];
        }
        if (entity === 'room_types') {
          return r.name + ' · Tối đa ' + r.capacity + ' khách';
        }
        return (types[r.room_type_id] || '') + ' · ' + DATA.formatVnd(r.amount) + '/' + unitLower[r.unit] +
          ' · ' + (r.season || 'Giá chuẩn') + ' · ' + fmtDateVi(r.valid_from) + ' – ' + fmtDateVi(r.valid_to);
      };

      const back = () => view(entity);

      async function save(action, values, extraMedia, triggerBtn) {
        var restoreBtn = setButtonBusy(triggerBtn, action === 'delete' ? 'Đang xóa…' : 'Đang lưu…');
        try {
          if (await request(action, { entity, id: row?.id, values }, error)) {
            let mediaSaved = true;
            if (entity === 'room_types' && extraMedia && action !== 'delete') {
              const targetId = action === 'create'
                ? (DATA.INITIAL.room_types.at(-1)?.id)
                : row.id;
              mediaSaved = saveRoomMedia(targetId, extraMedia.presetId, extraMedia.customUrl);
            }
            if (action !== 'delete') {
              if (entity === 'rooms') {
                ui.roomFloor = 'ALL';
                ui.roomType = 'ALL';
                ui.roomClean = 'ALL';
              } else if (entity === 'rates') {
                ui.rateType = 'ALL';
                ui.rateUnit = 'ALL';
                ui.rateScope = 'ALL';
              }
            }
            renderAll();
            const verb = action === 'create' ? 'Đã thêm ' : action === 'update' ? 'Đã cập nhật ' : 'Đã xóa ';
            showToast(mediaSaved ? verb + labels[entity].toLowerCase() + ' thành công.' : 'Đã lưu thông tin loại phòng. Chưa xác nhận lưu ảnh.');
            back();
          }
        } finally {
          restoreBtn();
        }
      }

      body.replaceChildren();
      body.scrollTop = 0;
      error.textContent = '';
      els.dialogTitle.textContent = 'Phòng & Bảng giá';
      els.dialogSubtitle.textContent = data.rooms.length + ' phòng · ' + data.room_types.length + ' loại phòng · ' + data.rates.length + ' biểu giá';

      /* ================= LIST / OVERVIEW MODE ================= */
      if (!row) {
        const toolbar = createEl('div', { className: 'catalog-toolbar' });
        const tabs = createEl('div', { className: 'catalog-tabs', role: 'group', 'aria-label': 'Danh mục phòng và bảng giá' });
        for (const [key, label] of Object.entries(labels)) {
          const tab = createEl('button', {
            type: 'button',
            className: 'catalog-tab-btn',
            'aria-pressed': String(key === entity)
          }, label);
          tab.addEventListener('click', () => view(key));
          tabs.appendChild(tab);
        }
        const addBtn = makeBtn('Thêm ' + labels[entity].toLowerCase(), () => view(entity, {}), 'btn-primary', 'plus');
        toolbar.append(tabs, addBtn);
        body.appendChild(toolbar);

        /* ---------- TAB 1: DANH MỤC PHÒNG ---------- */
        if (entity === 'rooms') {
          const liveRooms = Object.fromEntries((state.rooms || []).map(r => [r.id, r]));
          const totalClean = data.rooms.filter(r => r.housekeeping === 'CLEAN').length;
          const totalOccupied = Object.values(liveRooms).filter(r => r.status !== 'available').length;

          const kpiStrip = createEl('div', { className: 'catalog-summary-strip' });
          [
            ['Tổng số phòng', data.rooms.length + ' phòng'],
            ['Đang có khách', totalOccupied + '/' + data.rooms.length + ' phòng'],
            ['Đã dọn sạch', totalClean + '/' + data.rooms.length + ' phòng']
          ].forEach(([lbl, val]) => {
            const box = createEl('div', { className: 'catalog-kpi' });
            box.append(createEl('span', { className: 'catalog-kpi-label' }, lbl), createEl('span', { className: 'catalog-kpi-value tabular' }, val));
            kpiStrip.appendChild(box);
          });
          body.appendChild(kpiStrip);

          /* Filter bar: Floor chips + Type select + Housekeeping select */
          const floors = Array.from(new Set(data.rooms.map(r => r.floor))).sort((a, b) => a - b);
          if (ui.roomFloor !== 'ALL' && !floors.includes(Number(ui.roomFloor))) ui.roomFloor = 'ALL';
          if (ui.roomType !== 'ALL' && !types[ui.roomType]) ui.roomType = 'ALL';

          const filtersRow = createEl('div', { className: 'catalog-filters' });
          const floorChips = createEl('div', { className: 'catalog-chip-group', role: 'group', 'aria-label': 'Lọc theo tầng' });
          const allFloorBtn = createEl('button', {
            type: 'button',
            className: 'catalog-filter-chip',
            'aria-pressed': String(ui.roomFloor === 'ALL')
          }, 'Tất cả tầng');
          allFloorBtn.addEventListener('click', () => { ui.roomFloor = 'ALL'; view('rooms'); });
          floorChips.appendChild(allFloorBtn);
          floors.forEach(fl => {
            const fBtn = createEl('button', {
              type: 'button',
              className: 'catalog-filter-chip tabular',
              'aria-pressed': String(String(ui.roomFloor) === String(fl))
            }, 'Tầng ' + fl);
            fBtn.addEventListener('click', () => { ui.roomFloor = String(fl); view('rooms'); });
            floorChips.appendChild(fBtn);
          });

          const selGroup = createEl('div', { className: 'catalog-select-group' });
          const typeSel = createEl('select', { className: 'catalog-select-sm', 'aria-label': 'Lọc theo loại phòng' });
          typeSel.appendChild(createEl('option', { value: 'ALL' }, 'Tất cả loại phòng'));
          data.room_types.forEach(t => typeSel.appendChild(createEl('option', { value: t.id }, t.name)));
          typeSel.value = ui.roomType;
          typeSel.addEventListener('change', () => { ui.roomType = typeSel.value; view('rooms'); });

          const cleanSel = createEl('select', { className: 'catalog-select-sm', 'aria-label': 'Lọc theo vệ sinh' });
          cleanSel.appendChild(createEl('option', { value: 'ALL' }, 'Mọi vệ sinh'));
          cleanSel.appendChild(createEl('option', { value: 'CLEAN' }, 'Đã dọn'));
          cleanSel.appendChild(createEl('option', { value: 'DIRTY' }, 'Chờ dọn'));
          for (const key of ['CLEANING','INSPECTION','MAINTENANCE'])
            cleanSel.appendChild(createEl('option',{value:key},cleaning[key]));
          cleanSel.value = ui.roomClean;
          cleanSel.addEventListener('change', () => { ui.roomClean = cleanSel.value; view('rooms'); });

          selGroup.append(typeSel, cleanSel);
          filtersRow.append(floorChips, selGroup);
          body.appendChild(filtersRow);

          const filtered = data.rooms.filter(r => {
            if (ui.roomFloor !== 'ALL' && String(r.floor) !== String(ui.roomFloor)) return false;
            if (ui.roomType !== 'ALL' && r.room_type_id !== ui.roomType) return false;
            if (ui.roomClean !== 'ALL' && r.housekeeping !== ui.roomClean) return false;
            return true;
          }).slice().sort((a, b) => a.floor - b.floor || a.number.localeCompare(b.number, 'vi', { numeric: true }));

          if (!filtered.length) {
            const emptyRooms = createEl('div', { className: 'catalog-empty-state state-inline-empty' });
            emptyRooms.appendChild(createEl('p', null, 'Không có phòng nào khớp bộ lọc hiện tại.'));
            emptyRooms.appendChild(makeBtn('Xóa bộ lọc', () => {
              ui.roomFloor = 'ALL';
              ui.roomType = 'ALL';
              ui.roomClean = 'ALL';
              view('rooms');
            }, 'btn-secondary'));
            body.appendChild(emptyRooms);
          } else {
            const grid = createEl('div', { className: 'catalog-grid--rooms' });
            filtered.forEach(item => {
              const tInfo = typeMap[item.room_type_id] || { name: '', capacity: 2, idx: 0 };
              const media = getRoomMedia(item.room_type_id, tInfo.idx);
              const live = liveRooms[item.id];
              const nightRate = window.HotelAPI.rateFor(data.rates, item.room_type_id, 'NIGHT', todayIso);

              const card = createEl('article', { className: 'schedule-room-item catalog-room-card' });
              const head = createEl('div', { className: 'catalog-room-head' });

              const thumb = createEl('div', { className: 'catalog-room-thumb' });
              thumb.style.background = media.gradient;
              thumb.appendChild(makeIcon('bed'));
              thumb.appendChild(createProgressiveImg(media.url, 'Phòng ' + item.number + ' · ' + tInfo.name));

              const info = createEl('div', { className: 'catalog-room-info' });
              const titleRow = createEl('div', { className: 'catalog-room-title-row' });
              const titleWrap = createEl('span', { className: 'schedule-room-title tabular' });
              titleWrap.appendChild(createEl('span', null, 'Phòng ' + item.number));
              titleWrap.appendChild(createEl('span', { className: 'schedule-room-floor' }, 'Tầng ' + item.floor));
              titleRow.appendChild(titleWrap);

              const cleanBadge = createEl('span', {
                className: 'status-badge ' + (item.housekeeping === 'CLEAN' ? 'status-badge--ok' : 'status-badge--warn')
              }, cleaning[item.housekeeping]);
              titleRow.appendChild(cleanBadge);

              const sub1 = createEl('p', { className: 'catalog-room-sub' }, tInfo.name + ' · Tối đa ' + tInfo.capacity + ' khách');
              const sub2 = createEl('p', { className: 'catalog-room-sub tabular' });
              if (nightRate) {
                sub2.appendChild(createEl('span', { className: 'catalog-room-price' }, DATA.formatVnd(nightRate.amount) + '/đêm'));
                if (nightRate.season) {
                  sub2.appendChild(createEl('span', null, ' · ' + nightRate.season));
                }
              } else {
                sub2.appendChild(createEl('span', { className: 'catalog-room-price catalog-room-price--missing' }, 'Chưa có giá đêm hôm nay'));
              }

              info.append(titleRow, sub1, sub2);
              head.append(thumb, info);

              const footer = createEl('div', { className: 'catalog-card-footer' });
              let opsText = 'Sẵn sàng';
              let opsCls = 'status-badge--ok';
              if (live && live.status !== 'available') {
                opsText = live.status === 'overdue' ? 'Quá giờ trả' : 'Đang có khách';
                opsCls = live.status === 'overdue' ? 'status-badge--danger' : 'status-badge--neutral';
              } else if (live && live.bookingId) {
                opsText = 'Đã giữ chỗ';
                opsCls = 'status-badge--info';
              }
              footer.appendChild(createEl('span', { className: 'status-badge ' + opsCls }, opsText));

              const cardActions = createEl('div', { className: 'catalog-card-actions' });
              cardActions.append(
                makeBtn('Sửa', () => view('rooms', item), 'btn-card-action'),
                makeBtn('Xóa', () => view('rooms', item, true), 'btn-card-action btn-card-action--danger')
              );
              footer.appendChild(cardActions);

              card.append(head, footer);
              grid.appendChild(card);
            });
            body.appendChild(grid);
          }
        }

        /* ---------- TAB 2: LOẠI PHÒNG & ẢNH PHÒNG ---------- */
        if (entity === 'room_types') {
          const totalCapacity = data.rooms.reduce((sum, r) => sum + (typeMap[r.room_type_id]?.capacity || 0), 0);
          const kpiStrip = createEl('div', { className: 'catalog-summary-strip' });
          [
            ['Hạng phòng', data.room_types.length + ' loại'],
            ['Phòng đang gắn', data.rooms.length + ' phòng'],
            ['Sức chứa toàn KS', totalCapacity + ' khách']
          ].forEach(([lbl, val]) => {
            const box = createEl('div', { className: 'catalog-kpi' });
            box.append(createEl('span', { className: 'catalog-kpi-label' }, lbl), createEl('span', { className: 'catalog-kpi-value tabular' }, val));
            kpiStrip.appendChild(box);
          });
          body.appendChild(kpiStrip);

          const grid = createEl('div', { className: 'catalog-grid--types' });
          data.room_types.forEach((item, idx) => {
            const media = getRoomMedia(item.id, idx);
            const assignedRooms = data.rooms.filter(r => r.room_type_id === item.id);
            const card = createEl('article', { className: 'schedule-room-item catalog-type-card' });

            /* 16:9 Photo Header with Offline Pastel Fallback */
            const photoFrame = createEl('div', { className: 'catalog-photo-frame' });
            photoFrame.style.background = media.gradient;
            const fallback = createEl('div', { className: 'catalog-photo-fallback', 'aria-hidden': 'true' });
            const iconBox = createEl('span', { className: 'catalog-photo-icon' });
            iconBox.appendChild(makeIcon('bed'));
            fallback.append(
              iconBox,
              createEl('span', { className: 'catalog-photo-caption' }, item.name),
              createEl('span', { className: 'catalog-photo-specs' }, media.specs)
            );
            photoFrame.append(
              fallback,
              createProgressiveImg(media.url, 'Ảnh phòng ' + item.name),
              createEl('span', { className: 'catalog-photo-pill tabular' }, assignedRooms.length + ' phòng')
            );

            const content = createEl('div', { className: 'catalog-type-body' });
            const head = createEl('div', { className: 'catalog-type-head' });
            head.appendChild(createEl('h3', { className: 'catalog-type-name' }, item.name));
            const capBadge = createEl('span', { className: 'status-badge status-badge--info tabular' });
            capBadge.append(makeIcon('users'), createEl('span', null, item.capacity + ' khách'));
            head.appendChild(capBadge);

            /* Today's Live Hour / Night / Day Rates Strip */
            const rateStrip = createEl('div', { className: 'catalog-rate-strip' });
            ['HOUR', 'NIGHT', 'DAY'].forEach(u => {
              const matched = window.HotelAPI.rateFor(data.rates, item.id, u, todayIso);
              const pill = createEl('div', { className: 'catalog-rate-pill' });
              pill.append(
                createEl('span', { className: 'catalog-rate-pill-unit' }, 'Theo ' + unitLower[u]),
                createEl('span', { className: 'catalog-rate-pill-amt tabular' }, matched ? DATA.formatVnd(matched.amount) : 'Chưa đặt')
              );
              rateStrip.appendChild(pill);
            });

            const roomListText = assignedRooms.length
              ? 'Phòng áp dụng: ' + assignedRooms.map(r => r.number).join(', ')
              : 'Chưa có phòng nào thuộc hạng này';
            const roomChips = createEl('div', { className: 'catalog-room-chips tabular' }, roomListText);

            const footer = createEl('div', { className: 'catalog-card-footer' });
            footer.appendChild(createEl('span', { className: 'catalog-card-meta-tag' }, media.label));
            const cardActions = createEl('div', { className: 'catalog-card-actions' });
            cardActions.append(
              makeBtn('Sửa', () => view('room_types', item), 'btn-card-action'),
              makeBtn('Xóa', () => view('room_types', item, true), 'btn-card-action btn-card-action--danger')
            );
            footer.appendChild(cardActions);

            content.append(head, rateStrip, roomChips, footer);
            card.append(photoFrame, content);
            grid.appendChild(card);
          });
          body.appendChild(grid);
        }

        /* ---------- TAB 3: BẢNG GIÁ & TEMPLATE RATE ---------- */
        if (entity === 'rates') {
          /* 1. Effective Rate Matrix by Date (Live HotelAPI.rateFor lookup) */
          const matrixCard = createEl('section', { className: 'catalog-section-card', 'aria-label': 'Bảng giá hiệu lực theo ngày' });
          const matrixTop = createEl('div', { className: 'catalog-section-top' });
          const mTitleWrap = createEl('div');
          mTitleWrap.append(
            createEl('h3', { className: 'catalog-section-title' }, 'Giá hiệu lực ngày ' + fmtDateVi(ui.previewDate)),
            createEl('p', { className: 'catalog-section-sub' }, 'Giá mùa tự động ưu tiên thay thế giá chuẩn cùng loại phòng và đơn vị tính.')
          );

          const dateCtrls = createEl('div', { className: 'catalog-date-controls' });
          const quickToday = createEl('button', {
            type: 'button',
            className: 'catalog-filter-chip',
            'aria-pressed': String(ui.previewDate === todayIso)
          }, 'Hôm nay');
          quickToday.addEventListener('click', () => { ui.previewDate = todayIso; view('rates'); });

          const seasonalSample = data.rates.find(r => r.season);
          dateCtrls.appendChild(quickToday);
          if (seasonalSample) {
            const quickSeason = createEl('button', {
              type: 'button',
              className: 'catalog-filter-chip',
              'aria-pressed': String(ui.previewDate === seasonalSample.valid_from)
            }, seasonalSample.season);
            quickSeason.addEventListener('click', () => { ui.previewDate = seasonalSample.valid_from; view('rates'); });
            dateCtrls.appendChild(quickSeason);
          }

          const dateInput = createEl('input', {
            type: 'date',
            className: 'catalog-date-input tabular',
            value: ui.previewDate,
            'aria-label': 'Chọn ngày tra cứu giá hiệu lực'
          });
          dateInput.addEventListener('change', () => {
            if (dateInput.value) {
              ui.previewDate = dateInput.value;
              view('rates');
            }
          });
          dateCtrls.appendChild(dateInput);
          matrixTop.append(mTitleWrap, dateCtrls);
          matrixCard.appendChild(matrixTop);

          const mWrap = createEl('div', { className: 'catalog-matrix-wrap' });
          const mTable = createEl('table', { className: 'catalog-matrix-table' });
          const mHead = createEl('thead');
          const mTrH = createEl('tr');
          ['Loại phòng', 'Theo giờ', 'Theo đêm', 'Theo ngày'].forEach(col => mTrH.appendChild(createEl('th', { scope: 'col' }, col)));
          mHead.appendChild(mTrH);
          const mBody = createEl('tbody');
          data.room_types.forEach(t => {
            const tr = createEl('tr');
            tr.appendChild(createEl('td', { className: 'catalog-matrix-type' }, t.name));
            ['HOUR', 'NIGHT', 'DAY'].forEach(u => {
              const td = createEl('td', { className: 'tabular' });
              const found = window.HotelAPI.rateFor(data.rates, t.id, u, ui.previewDate);
              if (found) {
                td.appendChild(createEl('span', { className: 'catalog-matrix-price' }, DATA.formatVnd(found.amount)));
                if (found.season) {
                  td.appendChild(createEl('span', { className: 'catalog-season-tag' }, found.season));
                }
              } else {
                td.appendChild(createEl('span', { className: 'catalog-matrix-empty' }, '—'));
              }
              tr.appendChild(td);
            });
            mBody.appendChild(tr);
          });
          mTable.append(mHead, mBody);
          mWrap.appendChild(mTable);
          matrixCard.appendChild(mWrap);
          body.appendChild(matrixCard);

          /* 2. Template Rate Shelf (Áp nhanh biểu giá mẫu) */
          const defaultTypeId = (ui.rateType !== 'ALL' && types[ui.rateType]) ? ui.rateType : (data.room_types[0]?.id || '');
          if (defaultTypeId) {
            const tplCard = createEl('section', { className: 'catalog-section-card', 'aria-label': 'Mẫu bảng giá nhanh' });
            const tplHead = createEl('div');
            tplHead.append(
              createEl('h3', { className: 'catalog-section-title' }, 'Mẫu bảng giá nhanh (Template)'),
              createEl('p', { className: 'catalog-section-sub' }, 'Chọn mẫu để điền sẵn biểu mẫu theo hạng phòng ' + (types[defaultTypeId] || '') + ', bạn có thể điều chỉnh trước khi lưu.')
            );
            const tplGrid = createEl('div', { className: 'catalog-template-grid' });
            buildRateTemplates(data, defaultTypeId).forEach(tpl => {
              const tBtn = createEl('button', { type: 'button', className: 'catalog-template-btn' });
              tBtn.append(
                createEl('span', { className: 'catalog-template-name' }, tpl.name),
                createEl('span', { className: 'catalog-template-desc' }, tpl.desc)
              );
              tBtn.addEventListener('click', () => view('rates', { ...tpl.values }));
              tplGrid.appendChild(tBtn);
            });
            tplCard.append(tplHead, tplGrid);
            body.appendChild(tplCard);
          }

          /* 3. Filterable Rate Rules List */
          if (ui.rateType !== 'ALL' && !types[ui.rateType]) ui.rateType = 'ALL';
          const rateFilters = createEl('div', { className: 'catalog-filters' });
          const scopeChips = createEl('div', { className: 'catalog-chip-group', role: 'group', 'aria-label': 'Lọc loại mức giá' });
          [
            ['ALL', 'Tất cả biểu giá'],
            ['BASE', 'Giá chuẩn'],
            ['SEASON', 'Giá mùa']
          ].forEach(([val, text]) => {
            const cBtn = createEl('button', {
              type: 'button',
              className: 'catalog-filter-chip',
              'aria-pressed': String(ui.rateScope === val)
            }, text);
            cBtn.addEventListener('click', () => { ui.rateScope = val; view('rates'); });
            scopeChips.appendChild(cBtn);
          });

          const rSelGroup = createEl('div', { className: 'catalog-select-group' });
          const rTypeSel = createEl('select', { className: 'catalog-select-sm', 'aria-label': 'Lọc biểu giá theo loại phòng' });
          rTypeSel.appendChild(createEl('option', { value: 'ALL' }, 'Tất cả loại phòng'));
          data.room_types.forEach(t => rTypeSel.appendChild(createEl('option', { value: t.id }, t.name)));
          rTypeSel.value = ui.rateType;
          rTypeSel.addEventListener('change', () => { ui.rateType = rTypeSel.value; view('rates'); });

          const rUnitSel = createEl('select', { className: 'catalog-select-sm', 'aria-label': 'Lọc biểu giá theo đơn vị' });
          rUnitSel.appendChild(createEl('option', { value: 'ALL' }, 'Mọi đơn vị'));
          Object.entries(units).forEach(([k, v]) => rUnitSel.appendChild(createEl('option', { value: k }, 'Theo ' + v.toLowerCase())));
          rUnitSel.value = ui.rateUnit;
          rUnitSel.addEventListener('change', () => { ui.rateUnit = rUnitSel.value; view('rates'); });

          rSelGroup.append(rTypeSel, rUnitSel);
          rateFilters.append(scopeChips, rSelGroup);
          body.appendChild(rateFilters);

          const filteredRates = data.rates.filter(r => {
            if (ui.rateType !== 'ALL' && r.room_type_id !== ui.rateType) return false;
            if (ui.rateUnit !== 'ALL' && r.unit !== ui.rateUnit) return false;
            if (ui.rateScope === 'BASE' && r.season) return false;
            if (ui.rateScope === 'SEASON' && !r.season) return false;
            return true;
          }).slice().sort((a, b) => {
            const sDiff = Number(Boolean(b.season)) - Number(Boolean(a.season));
            if (sDiff !== 0) return sDiff;
            return (types[a.room_type_id] || '').localeCompare(types[b.room_type_id] || '', 'vi') || a.unit.localeCompare(b.unit);
          });

          if (!filteredRates.length) {
            const emptyRates = createEl('div', { className: 'catalog-empty-state state-inline-empty' });
            emptyRates.appendChild(createEl('p', null, 'Chưa có quy tắc giá nào khớp bộ lọc hiện tại.'));
            emptyRates.appendChild(makeBtn('Xóa bộ lọc', () => {
              ui.rateType = 'ALL';
              ui.rateUnit = 'ALL';
              ui.rateScope = 'ALL';
              view('rates');
            }, 'btn-secondary'));
            body.appendChild(emptyRates);
          } else {
            const list = createEl('div', { className: 'catalog-rate-list' });
            filteredRates.forEach(item => {
              const isSeasonal = Boolean(item.season);
              const isActiveToday = item.valid_from <= todayIso && todayIso <= item.valid_to;
              const isUpcoming = item.valid_from > todayIso;
              const card = createEl('article', {
                className: 'schedule-room-item catalog-rate-card' + (isSeasonal ? ' catalog-rate-card--seasonal' : '')
              });

              const top = createEl('div', { className: 'catalog-rate-top' });
              const info = createEl('div', { className: 'catalog-rate-info' });
              const titleRow = createEl('div', { className: 'catalog-rate-title-row' });
              titleRow.appendChild(createEl('span', { className: 'catalog-rate-type' }, types[item.room_type_id] || item.room_type_id));
              titleRow.appendChild(createEl('span', { className: 'status-badge status-badge--neutral' }, 'Theo ' + unitLower[item.unit]));
              titleRow.appendChild(createEl('span', {
                className: 'status-badge ' + (isSeasonal ? 'status-badge--warm' : 'status-badge--ok')
              }, isSeasonal ? ('Giá mùa · ' + item.season) : 'Giá chuẩn'));

              const dateLine = createEl('p', { className: 'catalog-room-sub tabular' },
                'Hiệu lực: ' + fmtDateVi(item.valid_from) + ' – ' + fmtDateVi(item.valid_to));
              info.append(titleRow, dateLine);

              const amtCol = createEl('div', { className: 'catalog-rate-amount-col tabular' });
              amtCol.append(
                createEl('span', { className: 'catalog-rate-amount' }, DATA.formatVnd(item.amount)),
                createEl('span', { className: 'catalog-rate-unit-sub' }, '/ ' + unitLower[item.unit])
              );
              top.append(info, amtCol);

              const footer = createEl('div', { className: 'catalog-card-footer' });
              const lifeText = isActiveToday ? 'Đang áp dụng hôm nay' : (isUpcoming ? 'Sắp áp dụng' : 'Đã qua hạn');
              footer.appendChild(createEl('span', {
                className: 'status-badge ' + (isActiveToday ? 'status-badge--info' : 'status-badge--neutral')
              }, lifeText));
              const cardActions = createEl('div', { className: 'catalog-card-actions' });
              cardActions.append(
                makeBtn('Sửa', () => view('rates', item), 'btn-card-action'),
                makeBtn('Xóa', () => view('rates', item, true), 'btn-card-action btn-card-action--danger')
              );
              footer.appendChild(cardActions);

              card.append(top, footer);
              list.appendChild(card);
            });
            body.appendChild(list);
          }
        }

        addBtn.focus({ preventScroll: true });
        return;
      }

      /* ================= DELETE CONFIRMATION MODE ================= */
      if (deleting) {
        const backBtn = makeBtn('Quay lại danh sách', back, 'btn-ghost-sm', 'arrow-left');
        const delCard = createEl('div', { className: 'catalog-delete-card' });
        delCard.append(
          createEl('h3', { className: 'catalog-delete-title' }, 'Xác nhận xóa ' + labels[entity].toLowerCase()),
          createEl('p', { className: 'catalog-delete-summary tabular' }, describe(row)),
          createEl('p', { className: 'catalog-delete-hint' },
            'Hệ thống tự động chặn xóa nếu bản ghi đang được tham chiếu bởi đặt phòng, phòng hoặc biểu giá hiện hành.')
        );
        const bar = createEl('div', { className: 'dialog-actions' });
        const cancel = makeBtn('Hủy', back, 'btn-secondary');
        const confirmDel = makeBtn('Xác nhận xóa', () => save('delete', undefined, undefined, confirmDel), 'btn-danger');
        bar.append(cancel, confirmDel);
        body.append(backBtn, delCard, error, bar);
        cancel.focus();
        return;
      }

      /* ================= CREATE / EDIT FORM MODE ================= */
      const isEdit = Boolean(row.id);
      const formHead = createEl('div', { className: 'catalog-form-head' });
      formHead.append(
        createEl('h3', { className: 'catalog-form-title' }, (isEdit ? 'Cập nhật ' : 'Thêm ') + labels[entity].toLowerCase()),
        makeBtn('Quay lại', back, 'btn-ghost-sm', 'arrow-left')
      );
      body.appendChild(formHead);

      const form = createEl('form', { className: 'dialog-form' });
      const grid = createEl('div', { className: 'catalog-form-grid' });
      form.appendChild(grid);

      const inputs = {};
      function field(name, label, kind = 'text', fallback = '', spanFull = false, helperText = '') {
        const wrap = createEl('div', { className: 'form-field' + (spanFull ? ' catalog-form-span' : '') });
        const attrs = { id: 'catalog-' + name, name, className: 'form-control' };
        const options = typeof kind === 'object';
        const input = createEl(options ? 'select' : 'input', attrs);
        if (options) {
          for (const [value, text] of Object.entries(kind)) input.append(createEl('option', { value }, text));
        } else {
          input.type = kind;
        }
        input.required = name !== 'season';
        if (kind === 'number' && name !== 'floor') input.min = '1';
        input.value = row[name] ?? (options ? Object.keys(kind)[0] : fallback);
        wrap.append(createEl('label', { className: 'form-label', for: attrs.id }, label), input);
        if (helperText) {
          wrap.appendChild(createEl('span', { className: 'form-helper' }, helperText));
        }
        grid.appendChild(wrap);
        inputs[name] = { input, wrap };
        return input;
      }

      let selectedMedia = null;

      if (entity === 'room_types') {
        field('name', 'Tên loại phòng', 'text', '', false, 'Ví dụ: Tiêu chuẩn Đôi, Suite Vườn');
        field('capacity', 'Sức chứa tối đa (khách)', 'number', 2, false, 'Nguyên dương, không nhỏ hơn số khách đã đặt');

        /* Visual Room Photo Picker (Client UI media, intentionally without name attribute) */
        const currentMedia = getRoomMedia(row.id, data.room_types.length);
        selectedMedia = { presetId: currentMedia.presetId, customUrl: currentMedia.customUrl };

        const photoWrap = createEl('div', { className: 'form-field catalog-form-span' });
        photoWrap.appendChild(createEl('span', { className: 'form-label' }, 'Ảnh đại diện loại phòng'));
        const picker = createEl('div', { className: 'catalog-photo-picker', role: 'group', 'aria-label': 'Chọn ảnh đại diện cho loại phòng' });
        const pickerBtns = [];
        ROOM_PHOTO_PRESETS.forEach(preset => {
          const opt = createEl('button', {
            type: 'button',
            className: 'catalog-photo-opt',
            'aria-pressed': String(selectedMedia.presetId === preset.id)
          });
          const swatch = createEl('div', { className: 'catalog-photo-opt-swatch' });
          swatch.style.background = preset.gradient;
          swatch.append(makeIcon('bed'), createProgressiveImg(preset.url, preset.label));
          opt.append(swatch, createEl('span', { className: 'catalog-photo-opt-label' }, preset.label));
          opt.addEventListener('click', () => {
            selectedMedia.presetId = preset.id;
            pickerBtns.forEach(b => b.setAttribute('aria-pressed', String(b === opt)));
          });
          pickerBtns.push(opt);
          picker.appendChild(opt);
        });
        photoWrap.appendChild(picker);

        const customUrlInput = createEl('input', {
          id: 'catalog-photo-url',
          type: 'url',
          className: 'form-control',
          placeholder: 'Hoặc dán URL ảnh phòng tùy chọn (https://...)',
          value: selectedMedia.customUrl
        });
        customUrlInput.addEventListener('input', () => {
          selectedMedia.customUrl = customUrlInput.value.trim();
        });
        photoWrap.append(
          customUrlInput,
          createEl('span', { className: 'form-helper' }, 'Ảnh hiển thị trong danh mục phòng, loại phòng và cổng khách. Nếu không có mạng sẽ tự hiển thị thẻ minh họa pastel.')
        );
        grid.appendChild(photoWrap);
      } else if (entity === 'rooms') {
        field('room_type_id', 'Loại phòng', types, '', true);
        field('number', 'Số phòng', 'text', '', false, 'Duy nhất, ví dụ: 401 hoặc 4A');
        field('floor', 'Tầng', 'number', 1, false);
        if (!isEdit) field('housekeeping', 'Tình trạng vệ sinh', {CLEAN:'Sạch',DIRTY:'Chờ dọn'}, 'CLEAN', true);
      } else {
        /* Rates Form + Quick Template Fill Bar */
        let refreshTemplates = null;
        if (!isEdit) {
          const tplBar = createEl('div', { className: 'form-field catalog-form-span' });
          tplBar.appendChild(createEl('span', { className: 'form-label' }, 'Điền nhanh từ mẫu bảng giá'));
          const chipRow = createEl('div', { className: 'catalog-chip-group' });
          refreshTemplates = () => {
            chipRow.replaceChildren();
            const activeType = inputs.room_type_id ? inputs.room_type_id.input.value : (row.room_type_id || data.room_types[0]?.id);
            buildRateTemplates(data, activeType).forEach(tpl => {
              const btn = createEl('button', { type: 'button', className: 'catalog-filter-chip' }, tpl.name);
              btn.addEventListener('click', () => {
                inputs.unit.input.value = tpl.values.unit;
                inputs.amount.input.value = String(tpl.values.amount);
                inputs.season.input.value = tpl.values.season;
                inputs.valid_from.input.value = tpl.values.valid_from;
                inputs.valid_to.input.value = tpl.values.valid_to;
                updateAmountPreview();
              });
              chipRow.appendChild(btn);
            });
          };
          tplBar.appendChild(chipRow);
          grid.appendChild(tplBar);
        }

        const typeInput = field('room_type_id', 'Loại phòng', types, '', true);
        const unitInput = field('unit', 'Đơn vị tính', units);
        const amountInput = field('amount', 'Đơn giá (VND)', 'number');
        const amtHelper = createEl('span', { className: 'form-helper tabular' });
        inputs.amount.wrap.appendChild(amtHelper);

        field('season', 'Tên mùa (để trống nếu là giá chuẩn)', 'text', '', true,
          'Giá mùa sẽ ưu tiên thay thế giá chuẩn cùng loại phòng và đơn vị trong khoảng ngày áp dụng.');
        field('valid_from', 'Từ ngày', 'date', data.now.slice(0, 10));
        field('valid_to', 'Đến hết ngày', 'date');

        const updateAmountPreview = () => {
          const val = Number(amountInput.value);
          amtHelper.textContent = (Number.isFinite(val) && val > 0)
            ? '= ' + DATA.formatVnd(val) + ' / ' + (unitLower[unitInput.value] || '')
            : 'Nhập số nguyên dương (VND)';
        };
        amountInput.addEventListener('input', updateAmountPreview);
        unitInput.addEventListener('change', updateAmountPreview);
        if (typeof refreshTemplates === 'function') {
          typeInput.addEventListener('change', refreshTemplates);
          refreshTemplates();
        }
        updateAmountPreview();
      }

      const bar = createEl('div', { className: 'dialog-actions' });
      const cancel = makeBtn('Hủy', back, 'btn-secondary');
      const saveBtn = createEl('button', { type: 'submit', className: 'btn-primary' }, 'Lưu');
      bar.append(saveBtn, cancel);
      form.append(error, bar);
      form.addEventListener('submit', ev => {
        ev.preventDefault();
        const values = Object.fromEntries(new FormData(form));
        for (const key of ['floor', 'capacity', 'amount']) {
          if (key in values) values[key] = Number(values[key]);
        }
        save(row.id ? 'update' : 'create', values, selectedMedia, saveBtn);
      });
      body.appendChild(form);
      const firstInput = form.querySelector('input, select');
      if (firstInput) firstInput.focus();
    }

    view('rooms');
    showDialog(true);
  }

  function openModule(moduleKey, trigger) {
    if (!state.permissions.includes(moduleKey)) {
      showToast('Vai trò ' + state.role + ' không có quyền truy cập phân hệ này.');
      return;
    }
    if (moduleKey === 'rooms') return openCatalog(trigger);
  }

  function showDialog(size) {
    if (!els.dialog) return;
    els.dialog.classList.toggle('record-dialog--wide', size === true || size === 'wide');
    els.dialog.classList.toggle('record-dialog--guest', size === 'guest');
    if (typeof els.dialog.showModal === 'function') {
      if (!els.dialog.open) els.dialog.showModal();
    } else {
      els.dialog.setAttribute('open', '');
    }
    if (els.dialogCloseBtn) els.dialogCloseBtn.focus();
  }

  function closeDialog() {
    if (!els.dialog) return;
    els.dialog.classList.remove('record-dialog--wide', 'record-dialog--guest');
    if (typeof els.dialog.close === 'function' && els.dialog.open) {
      els.dialog.close();
    } else {
      els.dialog.removeAttribute('open');
    }
    window.HotelAPI?.ui?.restoreToastHost?.(els.toast);
    if (lastOpener && document.contains?.(lastOpener) && typeof lastOpener.focus === 'function' && !lastOpener.closest?.('[hidden]')) {
      lastOpener.focus();
    } else if (lastOpenerSelector) {
      var fallbackTrigger = document.querySelector(lastOpenerSelector);
      if (fallbackTrigger && !fallbackTrigger.closest?.('[hidden]')) {
        fallbackTrigger.focus();
      } else if (els.mainContent) {
        els.mainContent.focus();
      }
    }
  }

  /* --------------------------------------------------------------------------
     Mobile Navigation Drawer (inert when closed + focus trap when open)
     -------------------------------------------------------------------------- */
  function isMobileViewport() {
    return mobileMq.matches;
  }

  function isMobileRailOpen() {
    return isMobileViewport() && els.rail && els.rail.classList.contains('is-open');
  }

  function getFocusableElements(container) {
    if (!container) return [];
    var selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.prototype.slice.call(container.querySelectorAll(selector)).filter(function (el) {
      return !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0;
    });
  }

  function setBackgroundInert(isInert) {
    [els.skipLink, els.mobileBar, els.mainContent].forEach(function (node) {
      if (!node) return;
      node.inert = isInert;
      if (isInert) node.setAttribute('aria-hidden', 'true');
      else node.removeAttribute('aria-hidden');
    });
  }

  function syncMobileRailAccessibility() {
    if (!els.rail) return;
    if (!isMobileViewport()) {
      els.rail.classList.remove('is-open');
      if (els.backdrop) els.backdrop.classList.remove('is-open');
      els.rail.inert = false;
      els.rail.removeAttribute('aria-hidden');
      els.rail.removeAttribute('role');
      els.rail.removeAttribute('aria-modal');
      if (els.mobileMenuOpen) els.mobileMenuOpen.setAttribute('aria-expanded', 'false');
      setBackgroundInert(false);
      return;
    }

    var open = els.rail.classList.contains('is-open');
    if (open) {
      els.rail.inert = false;
      els.rail.removeAttribute('aria-hidden');
      els.rail.setAttribute('role', 'dialog');
      els.rail.setAttribute('aria-modal', 'true');
      if (els.mobileMenuOpen) els.mobileMenuOpen.setAttribute('aria-expanded', 'true');
      setBackgroundInert(true);
    } else {
      els.rail.inert = true;
      els.rail.setAttribute('aria-hidden', 'true');
      els.rail.removeAttribute('role');
      els.rail.removeAttribute('aria-modal');
      if (els.mobileMenuOpen) els.mobileMenuOpen.setAttribute('aria-expanded', 'false');
      setBackgroundInert(false);
    }
  }

  function openMobileRail() {
    if (!isMobileViewport() || !els.rail) return;
    els.rail.classList.add('is-open');
    if (els.backdrop) els.backdrop.classList.add('is-open');
    syncMobileRailAccessibility();
    if (els.mobileMenuClose) {
      els.mobileMenuClose.focus();
    } else {
      var focusables = getFocusableElements(els.rail);
      if (focusables.length > 0) focusables[0].focus();
    }
  }

  function closeMobileRail(restoreFocus) {
    if (!els.rail || !els.rail.classList.contains('is-open')) return;
    els.rail.classList.remove('is-open');
    if (els.backdrop) els.backdrop.classList.remove('is-open');
    syncMobileRailAccessibility();
    if (restoreFocus !== false && els.mobileMenuOpen) {
      els.mobileMenuOpen.focus();
    }
  }

  /* --------------------------------------------------------------------------
     Event Wiring & Master Render
     -------------------------------------------------------------------------- */
  function renderAll() {
    renderHeaderAndRole();
    if (state.role === 'Khách') {
      if (els.overdueAlertSection) els.overdueAlertSection.hidden = true;
      [els.departuresTbody,els.arrivalsList,els.accountingKpis,els.accountingFoliosTbody,els.adminPulseGrid,els.overdueAlertList,els.receptionTasksGrid,els.dayDetailList,els.chartDataTbody,els.chartDaySelect,els.chartSvg].forEach(el => el?.replaceChildren());
      els.dialogBody.replaceChildren();
      els.dialogTitle.textContent = els.dialogSubtitle.textContent = '';
      return;
    }
    renderMetrics();
    renderOverdueAlert();
    document.querySelector('.legend-item span:last-child').textContent = 'Tỷ lệ có khách / ' + state.rooms.length + ' phòng hôm nay';
    renderAdminPulse();
    renderReceptionPanel();
    renderChart();
    renderDayDetail();
    renderDepartures();
    renderArrivals();
    renderAccountingPanel();
  }

  async function setRole(roleName, triggerBtn) {
    if (!DATA.INITIAL.roles[roleName]) return;
    if (els.dialog && els.dialog.open) {
      closeDialog();
    }
    var restoreRoleBtn = setButtonBusy(triggerBtn);
    try {
      if (!await request('role',{role:roleName})) return;
      renderAll();
      closeMobileRail(true);
      showToast('Đã chuyển sang chế độ xem vai trò ' + roleName + ' (mô phỏng cục bộ).', 'success');
    } finally {
      restoreRoleBtn();
    }
  }

  async function handleReset(ev) {
    if (!window.confirm('Khôi phục dữ liệu mẫu và bỏ mọi thay đổi trong phiên này?')) return;
    var triggerBtn = ev?.currentTarget || els.panelResetBtn;
    var restoreReset = setButtonBusy(triggerBtn, 'Đang khôi phục…');
    try {
      if (!await request('reset')) return;
      const mediaReset = persistRoomMedia({});
      renderAll();
      showToast(
        mediaReset ? 'Đã khôi phục toàn bộ dữ liệu mẫu lúc 12:30 ngày 26/12/2026.' : 'Đã đặt lại dữ liệu khách sạn. Chưa xác nhận đặt lại ảnh.',
        mediaReset ? 'success' : 'warn'
      );
    } finally {
      restoreReset();
    }
  }

  function bindEvents() {
    /* Delegated clicks for role switchers, chart ranges, stay/booking triggers, sorting */
    document.addEventListener('click', function (ev) {
      var schedule = ev.target.closest('a[href="#lich-phong"]');
      if (schedule) {
        ev.preventDefault();
        openSchedule(schedule);
        return;
      }
      var moduleBtn = ev.target.closest('[data-module]');
      if (moduleBtn) {
        openModule(moduleBtn.getAttribute('data-module'), moduleBtn);
        return;
      }
      var roleBtn = ev.target.closest('[data-role-btn]');
      if (roleBtn) {
        setRole(roleBtn.getAttribute('data-role-btn'), roleBtn);
        return;
      }
      var hkBtn = ev.target.closest('[data-switch-housekeeping]');
      if (hkBtn) {
        setRole('Buồng phòng', hkBtn);
        return;
      }

      var rangeBtn = ev.target.closest('[data-chart-range]');
      if (rangeBtn) {
        var nextRange = Number(rangeBtn.getAttribute('data-chart-range'));
        if (nextRange === 7 || nextRange === 30) {
          state.rangeDays = nextRange;

          renderChart();
          renderDayDetail();
        }
        return;
      }

      var stayBtn = ev.target.closest('[data-open-stay]');
      if (stayBtn) {
        openStayDialog(stayBtn.getAttribute('data-open-stay'), stayBtn);
        return;
      }

      var bookingBtn = ev.target.closest('[data-open-booking]');
      if (bookingBtn) {
        openBookingDialog(bookingBtn.getAttribute('data-open-booking'), bookingBtn);
        return;
      }

      var sortBtn = ev.target.closest('[data-sort-stays]');
      if (sortBtn) {
        var key = sortBtn.getAttribute('data-sort-stays');
        if (sortConfig.key === key) {
          sortConfig.dir = sortConfig.dir === 'asc' ? 'desc' : 'asc';
        } else {
          sortConfig.key = key;
          sortConfig.dir = 'asc';
        }
        renderDepartures();
        return;
      }

      var selectDateBtn = ev.target.closest('[data-select-date]');
      if (selectDateBtn) {
        selectChartDate(selectDateBtn.getAttribute('data-select-date'), 'table');
      }
    });

    if (els.chartDaySelect) {
      els.chartDaySelect.addEventListener('change', function () {
        if (els.chartDaySelect.value) {
          selectChartDate(els.chartDaySelect.value, 'select');
        }
      });
    }

    if (els.chartPrevDayBtn) {
      els.chartPrevDayBtn.addEventListener('click', function () {
        var series = getSeriesForRange();
        var curIdx = series.findIndex(function (d) { return d.date === state.selectedDate; });
        if (curIdx > 0) {
          selectChartDate(series[curIdx - 1].date, 'prev');
        }
      });
    }

    if (els.chartNextDayBtn) {
      els.chartNextDayBtn.addEventListener('click', function () {
        var series = getSeriesForRange();
        var curIdx = series.findIndex(function (d) { return d.date === state.selectedDate; });
        if (curIdx >= 0 && curIdx < series.length - 1) {
          selectChartDate(series[curIdx + 1].date, 'next');
        }
      });
    }

    if (els.jumpTodayBtn) {
      els.jumpTodayBtn.addEventListener('click', function () {
        selectChartDate(DATA.INITIAL.hotel.snapshotDate.slice(0,5), 'today');
      });
    }

    if (els.roleBannerReset) {
      els.roleBannerReset.addEventListener('click', function () {
        setRole('Admin', els.roleBannerReset);
      });
    }

    if (els.railResetBtn) els.railResetBtn.addEventListener('click', handleReset);
    if (els.panelResetBtn) els.panelResetBtn.addEventListener('click', handleReset);
    if (els.guestBookMoreBtn) {
      els.guestBookMoreBtn.addEventListener('click', function () {
        openGuestForm(els.guestBookMoreBtn);
      });
    }
    if (els.guestEmptyBookBtn) {
      els.guestEmptyBookBtn.addEventListener('click', function () {
        openGuestForm(els.guestEmptyBookBtn);
      });
    }

    /* Mobile drawer controls */
    if (els.mobileMenuOpen) els.mobileMenuOpen.addEventListener('click', openMobileRail);
    if (els.mobileMenuClose) {
      els.mobileMenuClose.addEventListener('click', function () {
        closeMobileRail(true);
      });
    }
    if (els.backdrop) {
      els.backdrop.addEventListener('click', function () {
        closeMobileRail(true);
      });
    }

    if (typeof mobileMq.addEventListener === 'function') {
      mobileMq.addEventListener('change', syncMobileRailAccessibility);
    } else if (typeof mobileMq.addListener === 'function') {
      mobileMq.addListener(syncMobileRailAccessibility);
    }

    /* Dialog controls */
    if (els.dialogCloseBtn) els.dialogCloseBtn.addEventListener('click', closeDialog);
    if (els.dialog) {
      els.dialog.addEventListener('click', function (ev) {
        if (ev.target === els.dialog) closeDialog();
      });
      els.dialog.addEventListener('close', function () {
        window.HotelAPI?.ui?.restoreToastHost?.(els.toast);
      });
      els.dialog.addEventListener('cancel', function () {
        els.dialog.classList.remove('record-dialog--wide', 'record-dialog--guest');
        window.HotelAPI?.ui?.restoreToastHost?.(els.toast);
        if (lastOpener && document.contains?.(lastOpener) && typeof lastOpener.focus === 'function') {
          window.setTimeout(function () { lastOpener.focus(); }, 0);
        }
      });
    }

    /* Escape & Focus Trap inside open mobile drawer */
    document.addEventListener('keydown', function (ev) {
      if (!isMobileRailOpen()) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeMobileRail(true);
        return;
      }
      if (ev.key === 'Tab') {
        var focusables = getFocusableElements(els.rail);
        if (focusables.length === 0) {
          ev.preventDefault();
          return;
        }
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (ev.shiftKey) {
          if (document.activeElement === first || !els.rail.contains(document.activeElement)) {
            ev.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !els.rail.contains(document.activeElement)) {
          ev.preventDefault();
          first.focus();
        }
      }
    });

    /* Guest room banner image progressive reveal (falls back gracefully to pastel card) */
    if (els.guestRoomImg) {
      els.guestRoomImg.addEventListener('load', function () {
        if (els.guestRoomImg.naturalWidth > 0) {
          els.guestRoomImg.classList.add('is-loaded');
        }
      });
      els.guestRoomImg.addEventListener('error', function () {
        els.guestRoomImg.classList.remove('is-loaded');
      });
      if (els.guestRoomImg.complete && els.guestRoomImg.naturalWidth > 0) {
        els.guestRoomImg.classList.add('is-loaded');
      }
    }

    /* Debounced resize redraw so SVG chart labels & mobile drawer inert state stay accurate */
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      syncMobileRailAccessibility();
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        if (!els.staffView.hidden) renderChart();
      }, 150);
    });
  }

  /* Deep-link support (e.g. index.html?id=LT-104 or #ho-so-DP-103) with role permission check */
  function checkInitialDeepLink() {
    try {
      var params = new URLSearchParams(window.location.search);
      var id = params.get('id');
      if (!id && window.location.hash && window.location.hash.indexOf('#ho-so-') === 0) {
        id = window.location.hash.replace('#ho-so-', '');
      }
      if (id) {
        if (id.indexOf('LT-') === 0) openStayDialog(id);
        else if (id.indexOf('DP-') === 0) openBookingDialog(id);
      }
    } catch (err) {
      /* Ignore URL parsing errors */
    }
  }

  if (!await request('snapshot')) {
    window.HotelAPI?.ui?.setPageLoading?.(false);
    els.staffView.hidden = els.guestView.hidden = true;
    els.heroHeadline.textContent = 'Không thể tải dữ liệu';
    els.heroBody.textContent = 'Vui lòng tải lại trang để thử lại.';
    els.heroActions.replaceChildren();
    window.HotelAPI?.ui?.renderError?.(document.getElementById('page-error'), {
      title: 'Không thể tải bảng điều khiển khách sạn',
      message: 'Kết nối hoặc dữ liệu phiên đang gặp sự cố. Hãy thử tải lại trang.'
    });
    return;
  }
  window.HotelAPI?.ui?.setPageLoading?.(false);
  var pageErrorEl = document.getElementById('page-error');
  if (pageErrorEl) pageErrorEl.hidden = true;
  if (window.HOTEL_API_URL) {
    document.querySelectorAll('[data-role-btn], [data-switch-housekeeping], #role-banner-reset').forEach(el => el.hidden = true);
  }
  window.watchHotelTime?.(()=>busy ? null : DATA.INITIAL, next=>{
    if (state.selectedDate===DATA.INITIAL.hotel.snapshotDate.slice(0,5)) state.selectedDate = null;
    state = window.dashboardState(next,state);
    DATA.INITIAL = next;
    renderAll();
  });
  bindEvents();
  syncMobileRailAccessibility();
  renderAll();
  if (window.location.hash === '#lich-phong') openSchedule(els.mainContent);
  else if (location.hash === '#phong-gia') openModule('rooms',els.mainContent);
  else checkInitialDeepLink();
})();
