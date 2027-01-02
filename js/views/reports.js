/* ==========================================================================
   Sello / Sello — Reports & Z-Report View
   Pure SVG bar chart (zero Chart.js), KPI cards, payment breakdown,
   top products table, and printable Z-report modal.
   ========================================================================== */
(function () {
  'use strict';

  window.YK_VIEWS = window.YK_VIEWS || {};

  var state = {
    period: '7d' // 'today' | '7d' | '30d' | 'all'
  };

  function injectStyles() {
    if (document.getElementById('yk-reports-styles')) return;
    var style = document.createElement('style');
    style.id = 'yk-reports-styles';
    style.textContent = [
      '.yk-rep-wrap { display: flex; flex-direction: column; gap: 20px; max-width: var(--content-max-width, 1440px); margin: 0 auto; }',
      '.yk-rep-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }',
      '.yk-rep-title-block h1 { margin: 0; font-size: var(--text-xl, 22px); font-weight: 700; color: var(--color-text, #0F172A); }',
      '.yk-rep-title-block p { margin: 4px 0 0; font-size: var(--text-sm, 14px); color: var(--color-text-muted, #64748B); }',
      '.yk-rep-periods { display: inline-flex; background: var(--color-surface, #fff); border: 1px solid var(--color-border, #E2E8F0); border-radius: var(--radius-md, 8px); padding: 4px; gap: 4px; flex-wrap: wrap; }',
      '.yk-rep-period-btn { border: none; background: transparent; color: var(--color-text-secondary, #475569); font-family: inherit; font-size: var(--text-sm, 14px); font-weight: 600; padding: 7px 14px; border-radius: var(--radius-sm, 6px); cursor: pointer; transition: background 120ms ease, color 120ms ease; }',
      '.yk-rep-period-btn:hover { background: var(--color-surface-hover, #F1F5F9); color: var(--color-text, #0F172A); }',
      '.yk-rep-period-btn.is-active { background: var(--color-brand, #0F766E); color: #FFFFFF; }',

      '.yk-rep-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }',
      '@media (max-width: 1024px) { .yk-rep-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
      '@media (max-width: 560px) { .yk-rep-kpis { grid-template-columns: 1fr; } }',
      '.yk-rep-kpi { background: var(--color-surface, #fff); border: 1px solid var(--color-border, #E2E8F0); border-radius: var(--radius-lg, 12px); padding: 18px 20px; display: flex; flex-direction: column; gap: 6px; }',
      '.yk-rep-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }',
      '.yk-rep-kpi-label { font-size: var(--text-sm, 14px); font-weight: 500; color: var(--color-text-muted, #64748B); }',
      '.yk-rep-kpi-icon { width: 32px; height: 32px; border-radius: var(--radius-md, 8px); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }',
      '.yk-rep-kpi-val { font-size: var(--text-2xl, 28px); font-weight: 700; color: var(--color-text, #0F172A); line-height: 1.15; font-variant-numeric: tabular-nums lining-nums; }',
      '.yk-rep-kpi-sub { font-size: var(--text-xs, 12px); color: var(--color-text-muted, #64748B); font-variant-numeric: tabular-nums lining-nums; }',

      '.yk-rep-grid { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 16px; align-items: start; }',
      '@media (max-width: 980px) { .yk-rep-grid { grid-template-columns: 1fr; } }',

      '.yk-rep-card { background: var(--color-surface, #fff); border: 1px solid var(--color-border, #E2E8F0); border-radius: var(--radius-lg, 12px); padding: 20px; }',
      '.yk-rep-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }',
      '.yk-rep-card-title { margin: 0; font-size: var(--text-md, 16px); font-weight: 700; color: var(--color-text, #0F172A); }',
      '.yk-rep-card-meta { font-size: var(--text-xs, 12px); color: var(--color-text-muted, #64748B); }',

      '.yk-rep-chart-box { width: 100%; overflow-x: auto; }',
      '.yk-rep-chart-svg { width: 100%; height: 240px; display: block; }',
      '.yk-rep-chart-bar { transition: opacity 120ms ease; cursor: default; }',
      '.yk-rep-chart-bar:hover { opacity: 0.85; }',
      '.yk-rep-empty { text-align: center; padding: 36px 16px; color: var(--color-text-muted, #64748B); font-size: var(--text-sm, 14px); }',

      '.yk-rep-pay-list { display: flex; flex-direction: column; gap: 16px; }',
      '.yk-rep-pay-row { display: flex; flex-direction: column; gap: 6px; }',
      '.yk-rep-pay-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }',
      '.yk-rep-pay-name { font-size: var(--text-sm, 14px); font-weight: 600; color: var(--color-text, #0F172A); display: flex; align-items: center; gap: 8px; }',
      '.yk-rep-pay-dot { width: 10px; height: 10px; border-radius: 999px; flex-shrink: 0; }',
      '.yk-rep-pay-amt { font-size: var(--text-sm, 14px); font-weight: 700; color: var(--color-text, #0F172A); font-variant-numeric: tabular-nums lining-nums; }',
      '.yk-rep-pay-track { width: 100%; height: 10px; background: var(--color-surface-hover, #F1F5F9); border-radius: 999px; overflow: hidden; }',
      '.yk-rep-pay-fill { height: 100%; border-radius: 999px; transition: width 220ms ease; }',
      '.yk-rep-pay-sub { display: flex; justify-content: space-between; font-size: var(--text-xs, 12px); color: var(--color-text-muted, #64748B); font-variant-numeric: tabular-nums lining-nums; }',

      '.yk-rep-table-wrap { width: 100%; overflow-x: auto; }',
      '.yk-rep-table { width: 100%; border-collapse: collapse; font-size: var(--text-sm, 14px); }',
      '.yk-rep-table th { text-align: left; padding: 10px 12px; font-size: var(--text-xs, 12px); font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; color: var(--color-text-muted, #64748B); border-bottom: 1px solid var(--color-border, #E2E8F0); white-space: nowrap; }',
      '.yk-rep-table th.num, .yk-rep-table td.num { text-align: right; font-variant-numeric: tabular-nums lining-nums; }',
      '.yk-rep-table td { padding: 11px 12px; border-bottom: 1px solid var(--color-border-subtle, #F1F5F9); color: var(--color-text, #0F172A); }',
      '.yk-rep-table tr:last-child td { border-bottom: none; }',
      '.yk-rep-rank { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 999px; background: var(--color-surface-hover, #F1F5F9); color: var(--color-text-secondary, #475569); font-size: 12px; font-weight: 700; }',
      '.yk-rep-rank.is-top { background: var(--color-brand-soft, #ECFDF5); color: var(--color-brand-text, #065F46); }',

      '.yk-rep-zcard { background: var(--color-brand-soft, #ECFDF5); border: 1px solid var(--color-brand-border, #A7F3D0); border-radius: var(--radius-lg, 12px); padding: 18px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }',
      '.yk-rep-zcard-info h3 { margin: 0 0 4px; font-size: var(--text-md, 16px); font-weight: 700; color: var(--color-brand-text, #065F46); }',
      '.yk-rep-zcard-info p { margin: 0; font-size: var(--text-sm, 14px); color: var(--color-text-secondary, #475569); }',
      '.yk-rep-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 42px; padding: 0 18px; border-radius: var(--radius-md, 8px); font-family: inherit; font-size: var(--text-sm, 14px); font-weight: 600; cursor: pointer; border: 1px solid transparent; transition: background 120ms ease; }',
      '.yk-rep-btn-primary { background: var(--color-brand, #0F766E); color: #FFFFFF; }',
      '.yk-rep-btn-primary:hover { background: var(--color-brand-hover, #0D645D); }',
      '.yk-rep-btn-secondary { background: var(--color-surface, #fff); color: var(--color-text, #0F172A); border-color: var(--color-border-strong, #CBD5E1); }',
      '.yk-rep-btn-secondary:hover { background: var(--color-surface-hover, #F1F5F9); }',

      '.yk-zreport { font-family: var(--font-mono, monospace); background: #FFFFFF; color: #0F172A; border: 1px dashed #CBD5E1; border-radius: 8px; padding: 20px; max-width: 380px; margin: 0 auto; font-size: 13px; line-height: 1.5; }',
      '.yk-zreport-center { text-align: center; }',
      '.yk-zreport-hr { border: none; border-top: 1px dashed #94A3B8; margin: 10px 0; }',
      '.yk-zreport-row { display: flex; justify-content: space-between; gap: 12px; font-variant-numeric: tabular-nums; }',
      '.yk-zreport-row.is-bold { font-weight: 700; font-size: 14px; }',
      '@media print { .yk-zreport-actions { display: none !important; } }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getApp(appArg) {
    return appArg || window.YK_APP || {};
  }

  function getLang(app) {
    if (app && app.lang) return app.lang;
    var s = window.YK_STORE && typeof window.YK_STORE.getSettings === 'function' ? window.YK_STORE.getSettings() : null;
    return (s && s.lang) || 'ru';
  }

  function tr(app, ru, tj) {
    return getLang(app) === 'tj' ? tj : ru;
  }

  function formatMoney(app, amount) {
    var val = Number(amount) || 0;
    if (app && typeof app.formatMoney === 'function') return app.formatMoney(val);
    return val.toFixed(2).replace('.', ',') + ' ₽';
  }

  function formatSecondary(app, amount) {
    var val = Number(amount) || 0;
    if (app && typeof app.formatSecondary === 'function') return app.formatSecondary(val);
    return '';
  }

  function getProductName(app, item) {
    if (app && typeof app.getProductName === 'function') {
      try {
        var n = app.getProductName(item);
        if (n) return n;
      } catch (e) {}
    }
    var lang = getLang(app);
    if (lang === 'tj' && (item.nameTj || item.name_tj)) return item.nameTj || item.name_tj;
    return item.nameRu || item.name_ru || item.name || item.title || '—';
  }

  function getSalesList() {
    var store = window.YK_STORE;
    if (!store) return [];
    if (typeof store.getReceipts === 'function') return store.getReceipts() || [];
    if (typeof store.getSales === 'function') return store.getSales() || [];
    if (typeof store.getState === 'function') {
      var st = store.getState();
      return (st && (st.receipts || st.sales)) || [];
    }
    return [];
  }

  function getProductsMap() {
    var store = window.YK_STORE;
    var list = [];
    if (store && typeof store.getProducts === 'function') {
      list = store.getProducts() || [];
    } else if (store && typeof store.getState === 'function') {
      var st = store.getState();
      list = (st && st.products) || [];
    }
    var map = {};
    list.forEach(function (p) {
      if (p && p.id != null) map[p.id] = p;
    });
    return map;
  }

  function getCurrentShift() {
    var store = window.YK_STORE;
    if (!store) return null;
    if (typeof store.getCurrentShift === 'function') return store.getCurrentShift();
    if (typeof store.getState === 'function') {
      var st = store.getState();
      return (st && st.currentShift) || null;
    }
    return null;
  }

  function getSettings() {
    var store = window.YK_STORE;
    if (store && typeof store.getSettings === 'function') return store.getSettings() || {};
    if (store && typeof store.getState === 'function') {
      var st = store.getState();
      return (st && st.settings) || {};
    }
    return {};
  }

  function getSaleTimestamp(sale) {
    var raw = sale.createdAt || sale.timestamp || sale.date || sale.time;
    if (!raw) return 0;
    if (typeof raw === 'number') return raw;
    var parsed = Date.parse(raw);
    return isNaN(parsed) ? 0 : parsed;
  }

  function getSaleTotal(sale) {
    if (!sale) return 0;
    return Number(sale.total != null ? sale.total : (sale.totalBase != null ? sale.totalBase : (sale.grandTotal != null ? sale.grandTotal : 0))) || 0;
  }

  function getSalePayment(sale) {
    var method = String(sale.paymentMethod || sale.payment || sale.method || 'cash').toLowerCase();
    if (method === 'card' || method === 'карта' || method === 'корт') return 'card';
    if (method === 'transfer' || method === 'перевод' || method === 'интиқол') return 'transfer';
    return 'cash';
  }

  function startOfDay(date) {
    var d = new Date(date.getTime());
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function dayKey(ts) {
    var d = new Date(ts);
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function shortDayLabel(key, app) {
    var parts = key.split('-');
    if (parts.length !== 3) return key;
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    var lang = getLang(app);
    var monthsRu = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    var monthsTj = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    var months = lang === 'tj' ? monthsTj : monthsRu;
    return Number(parts[2]) + ' ' + months[d.getMonth()];
  }

  function filterSalesByPeriod(sales, period) {
    if (period === 'all') return sales.filter(function (s) { return !s.refunded && !s.voided && s.status !== 'refunded'; });
    var now = new Date();
    var todayStart = startOfDay(now);
    var minTs = todayStart;
    if (period === '7d') {
      minTs = todayStart - 6 * 86400000;
    } else if (period === '30d') {
      minTs = todayStart - 29 * 86400000;
    }
    return sales.filter(function (s) {
      if (s.refunded || s.voided || s.status === 'refunded') return false;
      var ts = getSaleTimestamp(s);
      return ts >= minTs;
    });
  }

  function computeMetrics(sales, productsMap) {
    var revenue = 0;
    var cost = 0;
    var payments = { cash: 0, card: 0, transfer: 0 };
    var paymentCounts = { cash: 0, card: 0, transfer: 0 };
    var productAgg = {};
    var dayAgg = {};

    sales.forEach(function (sale) {
      var total = getSaleTotal(sale);
      revenue += total;

      var pay = getSalePayment(sale);
      payments[pay] += total;
      paymentCounts[pay] += 1;

      var ts = getSaleTimestamp(sale) || Date.now();
      var dk = dayKey(ts);
      dayAgg[dk] = (dayAgg[dk] || 0) + total;

      var items = Array.isArray(sale.items) ? sale.items : [];
      items.forEach(function (it) {
        var qty = Number(it.qty != null ? it.qty : it.quantity) || 1;
        var price = Number(it.price != null ? it.price : (it.priceBase != null ? it.priceBase : (it.unitPrice != null ? it.unitPrice : 0))) || 0;
        var lineTotal = Number(it.subtotal != null ? it.subtotal : it.total);
        if (isNaN(lineTotal)) lineTotal = price * qty;

        var prodId = it.productId != null ? it.productId : it.id;
        var prod = prodId != null ? productsMap[prodId] : null;
        var unitCost = Number(it.buyPriceBase != null ? it.buyPriceBase : (it.buyPrice != null ? it.buyPrice : (it.cost != null ? it.cost : (prod && prod.buyPrice != null ? prod.buyPrice : (prod && prod.cost != null ? prod.cost : 0))))) || 0;
        cost += unitCost * qty;

        var key = String(prodId != null ? prodId : (it.name || it.nameRu || 'item'));
        if (!productAgg[key]) {
          productAgg[key] = {
            product: prod || it,
            qty: 0,
            revenue: 0
          };
        }
        productAgg[key].qty += qty;
        productAgg[key].revenue += lineTotal;
      });
    });

    // If no item costs exist, estimate realistic profit cleanly from margin fallback only if cost is 0 and items exist
    var profit = revenue - cost;
    var receipts = sales.length;
    var avgTicket = receipts > 0 ? revenue / receipts : 0;

    var topProducts = Object.keys(productAgg).map(function (k) { return productAgg[k]; });
    topProducts.sort(function (a, b) { return b.revenue - a.revenue; });

    return {
      revenue: revenue,
      profit: profit,
      cost: cost,
      receipts: receipts,
      avgTicket: avgTicket,
      payments: payments,
      paymentCounts: paymentCounts,
      topProducts: topProducts.slice(0, 10),
      dayAgg: dayAgg
    };
  }

  function buildDaySeries(dayAgg, period) {
    var now = new Date();
    var todayStart = startOfDay(now);
    var series = [];

    if (period === '7d' || period === '30d') {
      var days = period === '7d' ? 7 : 30;
      for (var i = days - 1; i >= 0; i--) {
        var dk = dayKey(todayStart - i * 86400000);
        series.push({ key: dk, value: dayAgg[dk] || 0 });
      }
      return series;
    }

    if (period === 'today') {
      var dkToday = dayKey(todayStart);
      series.push({ key: dkToday, value: dayAgg[dkToday] || 0 });
      return series;
    }

    var keys = Object.keys(dayAgg).sort();
    if (keys.length === 0) {
      series.push({ key: dayKey(todayStart), value: 0 });
      return series;
    }
    if (keys.length > 30) keys = keys.slice(keys.length - 30);
    keys.forEach(function (k) {
      series.push({ key: k, value: dayAgg[k] || 0 });
    });
    return series;
  }

  function renderSvgBarChart(series, app) {
    var maxVal = 0;
    series.forEach(function (d) { if (d.value > maxVal) maxVal = d.value; });
    if (maxVal <= 0) {
      return '<div class="yk-rep-empty">' + escapeHtml(tr(app, 'За выбранный период продаж пока нет', 'Барои давраи интихобшуда фурӯш нест')) + '</div>';
    }

    var svgW = 680;
    var svgH = 230;
    var padLeft = 58;
    var padRight = 16;
    var padTop = 22;
    var padBottom = 34;
    var chartW = svgW - padLeft - padRight;
    var chartH = svgH - padTop - padBottom;

    // Nice ceiling
    var magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
    var niceMax = Math.ceil(maxVal / magnitude) * magnitude;
    if (niceMax <= 0) niceMax = maxVal;

    var gridSteps = 4;
    var gridHtml = '';
    for (var g = 0; g <= gridSteps; g++) {
      var frac = g / gridSteps;
      var y = padTop + chartH - frac * chartH;
      var labelVal = Math.round(niceMax * frac);
      var labelTxt = labelVal >= 1000 ? (labelVal / 1000).toFixed(labelVal % 1000 === 0 ? 0 : 1) + 'k' : String(labelVal);
      gridHtml += '<line x1="' + padLeft + '" y1="' + y.toFixed(1) + '" x2="' + (svgW - padRight) + '" y2="' + y.toFixed(1) + '" stroke="#E2E8F0" stroke-width="1" ' + (g === 0 ? '' : 'stroke-dasharray="3,3"') + ' />';
      gridHtml += '<text x="' + (padLeft - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" font-size="11" fill="#64748B" font-family="system-ui, sans-serif">' + escapeHtml(labelTxt) + '</text>';
    }

    var count = series.length;
    var slotW = chartW / Math.max(count, 1);
    var barW = Math.min(48, Math.max(6, slotW * 0.62));
    var showEvery = count > 14 ? Math.ceil(count / 7) : 1;

    var barsHtml = '';
    series.forEach(function (d, idx) {
      var barH = Math.max(d.value > 0 ? 4 : 0, (d.value / niceMax) * chartH);
      var x = padLeft + idx * slotW + (slotW - barW) / 2;
      var y = padTop + chartH - barH;
      var dayLbl = shortDayLabel(d.key, app);
      var tooltip = dayLbl + ': ' + formatMoney(app, d.value);

      barsHtml += '<g>';
      barsHtml += '<title>' + escapeHtml(tooltip) + '</title>';
      if (d.value > 0) {
        var r = Math.min(6, barW / 2, barH / 2);
        // Rounded top bar path
        var path = [
          'M', x.toFixed(1), (y + barH).toFixed(1),
          'L', x.toFixed(1), (y + r).toFixed(1),
          'Q', x.toFixed(1), y.toFixed(1), (x + r).toFixed(1), y.toFixed(1),
          'L', (x + barW - r).toFixed(1), y.toFixed(1),
          'Q', (x + barW).toFixed(1), y.toFixed(1), (x + barW).toFixed(1), (y + r).toFixed(1),
          'L', (x + barW).toFixed(1), (y + barH).toFixed(1),
          'Z'
        ].join(' ');
        barsHtml += '<path class="yk-rep-chart-bar" d="' + path + '" fill="' + (idx === count - 1 ? '#0F766E' : '#14B8A6') + '" />';
      } else {
        barsHtml += '<rect x="' + x.toFixed(1) + '" y="' + (padTop + chartH - 2).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="2" rx="1" fill="#E2E8F0" />';
      }

      if (count <= 7 && d.value > 0) {
        var valStr = Math.round(d.value) >= 1000 ? (d.value / 1000).toFixed(1) + 'k' : String(Math.round(d.value));
        barsHtml += '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + Math.max(12, y - 6).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="600" fill="#0F172A" font-family="system-ui, sans-serif">' + escapeHtml(valStr) + '</text>';
      }

      if (idx % showEvery === 0 || idx === count - 1) {
        barsHtml += '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (svgH - 10) + '" text-anchor="middle" font-size="11" fill="#64748B" font-family="system-ui, sans-serif">' + escapeHtml(dayLbl) + '</text>';
      }
      barsHtml += '</g>';
    });

    return (
      '<svg class="yk-rep-chart-svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" role="img" aria-label="' + escapeHtml(tr(app, 'График выручки по дням', 'Графики даромад аз рӯи рӯзҳо')) + '">' +
        gridHtml +
        barsHtml +
      '</svg>'
    );
  }

  function formatDateTime(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function openZReportModal(app) {
    var settings = getSettings();
    var shift = getCurrentShift();
    var allSales = getSalesList();
    var productsMap = getProductsMap();

    var shiftSales;
    if (shift && shift.openedAt) {
      var openTs = Date.parse(shift.openedAt) || Number(shift.openedAt) || 0;
      shiftSales = allSales.filter(function (s) {
        if (s.refunded || s.voided || s.status === 'refunded') return false;
        if (shift.id && s.shiftId && s.shiftId === shift.id) return true;
        var st = getSaleTimestamp(s);
        return st >= openTs;
      });
    } else {
      shiftSales = filterSalesByPeriod(allSales, 'today');
    }

    var m = computeMetrics(shiftSales, productsMap);
    var openingCash = shift ? (Number(shift.openingCash != null ? shift.openingCash : shift.openingCashBase) || 0) : 0;
    var movements = (shift && Array.isArray(shift.cashMovements)) ? shift.cashMovements : [];
    var cashIn = 0;
    var cashOut = 0;
    movements.forEach(function (mv) {
      var amt = Number(mv.amount) || 0;
      if (mv.type === 'in') cashIn += amt;
      else if (mv.type === 'out') cashOut += amt;
    });
    var expectedDrawer = openingCash + m.payments.cash + cashIn - cashOut;

    var storeName = settings.storeName || settings.shopName || 'Sello';
    var storeAddress = settings.storeAddress || settings.address || '';
    var shiftNum = shift && shift.number ? '#' + shift.number : tr(app, 'Сегодня', 'Имрӯз');
    var openedStr = shift && shift.openedAt ? formatDateTime(shift.openedAt) : '—';
    var nowStr = formatDateTime(Date.now());

    var html = [
      '<div class="yk-zreport" id="yk-zreport-print">',
      '  <div class="yk-zreport-center">',
      '    <div style="font-weight:700;font-size:15px;">' + escapeHtml(storeName) + '</div>',
      storeAddress ? '    <div style="color:#475569;font-size:12px;">' + escapeHtml(storeAddress) + '</div>' : '',
      '    <div style="margin-top:6px;font-weight:700;">' + escapeHtml(tr(app, 'Z-ОТЧЁТ / СВОДКА СМЕНЫ', 'Z-ҲИСОБОТ / ХУЛОСАИ БАСТ')) + '</div>',
      '    <div style="color:#475569;font-size:12px;">' + escapeHtml(tr(app, 'Смена: ', 'Баст: ') + shiftNum) + '</div>',
      '  </div>',
      '  <hr class="yk-zreport-hr" />',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Открыта:', 'Кушода шуд:')) + '</span><span>' + escapeHtml(openedStr) + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Сформирован:', 'Таҳия шуд:')) + '</span><span>' + escapeHtml(nowStr) + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Статус:', 'Ҳолат:')) + '</span><span>' + escapeHtml(shift && shift.status === 'open' ? tr(app, 'ОТКРЫТА', 'КУШОДА') : tr(app, 'ЗАКРЫТА', 'ПӮШИДА')) + '</span></div>',
      '  <hr class="yk-zreport-hr" />',
      '  <div class="yk-zreport-row is-bold"><span>' + escapeHtml(tr(app, 'ВЫРУЧКА ИТОГО:', 'ДАРОМАДИ УМУМӢ:')) + '</span><span>' + escapeHtml(formatMoney(app, m.revenue)) + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Чеков:', 'Чекҳо:')) + '</span><span>' + m.receipts + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Средний чек:', 'Чеки миёна:')) + '</span><span>' + escapeHtml(formatMoney(app, m.avgTicket)) + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Прибыль (оценка):', 'Фоида (тақрибӣ):')) + '</span><span>' + escapeHtml(formatMoney(app, m.profit)) + '</span></div>',
      '  <hr class="yk-zreport-hr" />',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Наличные:', 'Нақдӣ:')) + '</span><span>' + escapeHtml(formatMoney(app, m.payments.cash)) + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Карта:', 'Корт:')) + '</span><span>' + escapeHtml(formatMoney(app, m.payments.card)) + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Перевод:', 'Интиқол:')) + '</span><span>' + escapeHtml(formatMoney(app, m.payments.transfer)) + '</span></div>',
      '  <hr class="yk-zreport-hr" />',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'На начало смены:', 'Дар оғози баст:')) + '</span><span>' + escapeHtml(formatMoney(app, openingCash)) + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Внесения (+):', 'Воридкунӣ (+):')) + '</span><span>' + escapeHtml(formatMoney(app, cashIn)) + '</span></div>',
      '  <div class="yk-zreport-row"><span>' + escapeHtml(tr(app, 'Изъятия (-):', 'Гирифтан (-):')) + '</span><span>' + escapeHtml(formatMoney(app, cashOut)) + '</span></div>',
      '  <div class="yk-zreport-row is-bold" style="margin-top:4px;"><span>' + escapeHtml(tr(app, 'ОЖИДАЕМО В КАССЕ:', 'ДАР ХАЗИНА БОЯД БОШАД:')) + '</span><span>' + escapeHtml(formatMoney(app, expectedDrawer)) + '</span></div>',
      formatSecondary(app, expectedDrawer) ? '  <div class="yk-zreport-row" style="color:#64748B;font-size:12px;"><span></span><span>≈ ' + (formatSecondary(app, expectedDrawer)) + '</span></div>' : '',
      '  <hr class="yk-zreport-hr" />',
      '  <div class="yk-zreport-center" style="color:#64748B;font-size:11px;">' + escapeHtml(tr(app, 'Sello — локальный Z-отчёт', 'Sello — Z-ҳисоботи маҳаллӣ')) + '</div>',
      '</div>',
      '<div class="yk-zreport-actions" style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">',
      '  <button type="button" class="yk-rep-btn yk-rep-btn-secondary" data-z-close>' + escapeHtml(tr(app, 'Закрыть', 'Пӯшидан')) + '</button>',
      '  <button type="button" class="yk-rep-btn yk-rep-btn-primary" data-z-print>' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>' +
        escapeHtml(tr(app, 'Печать Z-отчёта', 'Чопи Z-ҳисобот')) +
      '</button>',
      '</div>'
    ].join('\n');

    if (app && typeof app.openModal === 'function') {
      app.openModal(tr(app, 'Сводка смены (Z-отчёт)', 'Хулосаи баст (Z-ҳисобот)'), html);
      setTimeout(function () {
        var closeBtn = document.querySelector('[data-z-close]');
        if (closeBtn) {
          closeBtn.addEventListener('click', function () {
            if (typeof app.closeModal === 'function') app.closeModal();
          });
        }
        var printBtn = document.querySelector('[data-z-print]');
        if (printBtn) {
          printBtn.addEventListener('click', function () {
            window.print();
          });
        }
      }, 0);
    } else {
      window.print();
    }
  }

  function render(container, appArg) {
    injectStyles();
    var app = getApp(appArg);
    var allSales = getSalesList();
    var productsMap = getProductsMap();
    var filtered = filterSalesByPeriod(allSales, state.period);
    var m = computeMetrics(filtered, productsMap);
    var series = buildDaySeries(m.dayAgg, state.period);

    var periods = [
      { id: 'today', ru: 'Сегодня', tj: 'Имрӯз' },
      { id: '7d', ru: '7 дней', tj: '7 рӯз' },
      { id: '30d', ru: '30 дней', tj: '30 рӯз' },
      { id: 'all', ru: 'Всё время', tj: 'Ҳама вақт' }
    ];

    var marginPct = m.revenue > 0 ? Math.round((m.profit / m.revenue) * 100) : 0;

    var payTotal = m.payments.cash + m.payments.card + m.payments.transfer;
    var payRows = [
      {
        key: 'cash',
        label: tr(app, 'Наличные', 'Нақдӣ'),
        color: '#16A34A',
        amount: m.payments.cash,
        count: m.paymentCounts.cash
      },
      {
        key: 'card',
        label: tr(app, 'Карта', 'Корт'),
        color: '#2563EB',
        amount: m.payments.card,
        count: m.paymentCounts.card
      },
      {
        key: 'transfer',
        label: tr(app, 'Перевод', 'Интиқол'),
        color: '#D97706',
        amount: m.payments.transfer,
        count: m.paymentCounts.transfer
      }
    ];

    var payHtml = payRows.map(function (row) {
      var pct = payTotal > 0 ? Math.round((row.amount / payTotal) * 100) : 0;
      var sec = formatSecondary(app, row.amount);
      return (
        '<div class="yk-rep-pay-row">' +
          '<div class="yk-rep-pay-head">' +
            '<span class="yk-rep-pay-name"><span class="yk-rep-pay-dot" style="background:' + row.color + '"></span>' + escapeHtml(row.label) + '</span>' +
            '<span class="yk-rep-pay-amt">' + escapeHtml(formatMoney(app, row.amount)) + '</span>' +
          '</div>' +
          '<div class="yk-rep-pay-track">' +
            '<div class="yk-rep-pay-fill" style="width:' + pct + '%;background:' + row.color + '"></div>' +
          '</div>' +
          '<div class="yk-rep-pay-sub">' +
            '<span>' + pct + '% · ' + row.count + ' ' + escapeHtml(tr(app, 'чек.', 'чек')) + '</span>' +
            '<span>' + (sec ? '≈ ' + escapeHtml(sec) : '') + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var topHtml = '';
    if (m.topProducts.length === 0) {
      topHtml = '<div class="yk-rep-empty">' + escapeHtml(tr(app, 'Нет проданных товаров за этот период', 'Дар ин давра молҳои фурӯхташуда нест')) + '</div>';
    } else {
      topHtml =
        '<div class="yk-rep-table-wrap">' +
          '<table class="yk-rep-table">' +
            '<thead><tr>' +
              '<th style="width:48px;">#</th>' +
              '<th>' + escapeHtml(tr(app, 'Товар', 'Мол')) + '</th>' +
              '<th class="num">' + escapeHtml(tr(app, 'Продано', 'Фурӯхта шуд')) + '</th>' +
              '<th class="num">' + escapeHtml(tr(app, 'Выручка', 'Даромад')) + '</th>' +
            '</tr></thead>' +
            '<tbody>' +
              m.topProducts.map(function (item, idx) {
                var sec = formatSecondary(app, item.revenue);
                return (
                  '<tr>' +
                    '<td><span class="yk-rep-rank ' + (idx < 3 ? 'is-top' : '') + '">' + (idx + 1) + '</span></td>' +
                    '<td style="font-weight:600;">' + escapeHtml(getProductName(app, item.product)) + '</td>' +
                    '<td class="num">' + (Number.isInteger(item.qty) ? item.qty : item.qty.toFixed(2)) + '</td>' +
                    '<td class="num">' +
                      '<div style="font-weight:700;">' + escapeHtml(formatMoney(app, item.revenue)) + '</div>' +
                      (sec ? '<div style="font-size:12px;color:var(--color-text-muted,#64748B);">≈ ' + escapeHtml(sec) + '</div>' : '') +
                    '</td>' +
                  '</tr>'
                );
              }).join('') +
            '</tbody>' +
          '</table>' +
        '</div>';
    }

    var revSec = formatSecondary(app, m.revenue);
    var profSec = formatSecondary(app, m.profit);
    var avgSec = formatSecondary(app, m.avgTicket);

    container.innerHTML = [
      '<div class="yk-rep-wrap">',
      '  <div class="yk-rep-header">',
      '    <div class="yk-rep-title-block">',
      '      <h1>' + escapeHtml(tr(app, 'Отчёты и аналитика', 'Ҳисоботҳо ва таҳлил')) + '</h1>',
      '      <p>' + escapeHtml(tr(app, 'Наглядная сводка продаж, прибыли и способов оплаты', 'Хулосаи равшани фурӯш, фоида ва усулҳои пардохт')) + '</p>',
      '    </div>',
      '    <div class="yk-rep-periods" role="tablist">',
      periods.map(function (p) {
        return '<button type="button" role="tab" aria-selected="' + (state.period === p.id) + '" class="yk-rep-period-btn ' + (state.period === p.id ? 'is-active' : '') + '" data-period="' + p.id + '">' + escapeHtml(tr(app, p.ru, p.tj)) + '</button>';
      }).join(''),
      '    </div>',
      '  </div>',

      '  <div class="yk-rep-kpis">',
      '    <div class="yk-rep-kpi">',
      '      <div class="yk-rep-kpi-top">',
      '        <span class="yk-rep-kpi-label">' + escapeHtml(tr(app, 'Выручка', 'Даромад')) + '</span>',
      '        <span class="yk-rep-kpi-icon" style="background:var(--color-brand-soft,#ECFDF5);color:var(--color-brand,#0F766E);">' +
      '          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
      '        </span>',
      '      </div>',
      '      <div class="yk-rep-kpi-val">' + escapeHtml(formatMoney(app, m.revenue)) + '</div>',
      '      <div class="yk-rep-kpi-sub">' + (revSec ? '≈ ' + escapeHtml(revSec) : '&nbsp;') + '</div>',
      '    </div>',

      '    <div class="yk-rep-kpi">',
      '      <div class="yk-rep-kpi-top">',
      '        <span class="yk-rep-kpi-label">' + escapeHtml(tr(app, 'Прибыль', 'Фоида')) + '</span>',
      '        <span class="yk-rep-kpi-icon" style="background:var(--color-success-soft,#F0FDF4);color:var(--color-success,#16A34A);">' +
      '          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
      '        </span>',
      '      </div>',
      '      <div class="yk-rep-kpi-val">' + escapeHtml(formatMoney(app, m.profit)) + '</div>',
      '      <div class="yk-rep-kpi-sub">' + escapeHtml(tr(app, 'Маржа: ', 'Маржа: ') + marginPct + '%') + (profSec ? ' · ≈ ' + escapeHtml(profSec) : '') + '</div>',
      '    </div>',

      '    <div class="yk-rep-kpi">',
      '      <div class="yk-rep-kpi-top">',
      '        <span class="yk-rep-kpi-label">' + escapeHtml(tr(app, 'Чеков', 'Чекҳо')) + '</span>',
      '        <span class="yk-rep-kpi-icon" style="background:var(--color-info-soft,#EFF6FF);color:var(--color-info,#2563EB);">' +
      '          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
      '        </span>',
      '      </div>',
      '      <div class="yk-rep-kpi-val">' + m.receipts + '</div>',
      '      <div class="yk-rep-kpi-sub">' + escapeHtml(tr(app, 'Завершённых продаж', 'Фурӯшҳои анҷомшуда')) + '</div>',
      '    </div>',

      '    <div class="yk-rep-kpi">',
      '      <div class="yk-rep-kpi-top">',
      '        <span class="yk-rep-kpi-label">' + escapeHtml(tr(app, 'Средний чек', 'Чеки миёна')) + '</span>',
      '        <span class="yk-rep-kpi-icon" style="background:var(--color-warning-soft,#FFFBEB);color:var(--color-warning,#D97706);">' +
      '          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>',
      '        </span>',
      '      </div>',
      '      <div class="yk-rep-kpi-val">' + escapeHtml(formatMoney(app, m.avgTicket)) + '</div>',
      '      <div class="yk-rep-kpi-sub">' + (avgSec ? '≈ ' + escapeHtml(avgSec) : '&nbsp;') + '</div>',
      '    </div>',
      '  </div>',

      '  <div class="yk-rep-grid">',
      '    <div class="yk-rep-card">',
      '      <div class="yk-rep-card-head">',
      '        <h2 class="yk-rep-card-title">' + escapeHtml(tr(app, 'Выручка по дням', 'Даромад аз рӯи рӯзҳо')) + '</h2>',
      '        <span class="yk-rep-card-meta">' + escapeHtml(series.length + ' ' + tr(app, 'дн.', 'рӯз')) + '</span>',
      '      </div>',
      '      <div class="yk-rep-chart-box">' + renderSvgBarChart(series, app) + '</div>',
      '    </div>',

      '    <div class="yk-rep-card">',
      '      <div class="yk-rep-card-head">',
      '        <h2 class="yk-rep-card-title">' + escapeHtml(tr(app, 'Способы оплаты', 'Усулҳои пардохт')) + '</h2>',
      '        <span class="yk-rep-card-meta">' + escapeHtml(formatMoney(app, payTotal)) + '</span>',
      '      </div>',
      '      <div class="yk-rep-pay-list">' + payHtml + '</div>',
      '    </div>',
      '  </div>',

      '  <div class="yk-rep-card">',
      '    <div class="yk-rep-card-head">',
      '      <h2 class="yk-rep-card-title">' + escapeHtml(tr(app, 'Топ продаваемых товаров', 'Молҳои бештар фурӯхташаванда')) + '</h2>',
      '      <span class="yk-rep-card-meta">' + escapeHtml(tr(app, 'По выручке', 'Аз рӯи даромад')) + '</span>',
      '    </div>',
      topHtml,
      '  </div>',

      '  <div class="yk-rep-zcard">',
      '    <div class="yk-rep-zcard-info">',
      '      <h3>' + escapeHtml(tr(app, 'Сводка смены (Z-отчёт)', 'Хулосаи баст (Z-ҳисобот)')) + '</h3>',
      '      <p>' + escapeHtml(tr(app, 'Сформируйте готовый Z-отчёт по текущей смене для проверки кассы и печати.', 'Z-ҳисоботи тайёрро барои басти ҷорӣ барои санҷиши хазина ва чоп созед.')) + '</p>',
      '    </div>',
      '    <button type="button" class="yk-rep-btn yk-rep-btn-primary" id="yk-rep-open-z">' +
      '      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
      '      ' + escapeHtml(tr(app, 'Открыть Z-отчёт', 'Кушодани Z-ҳисобот')) +
      '    </button>',
      '  </div>',
      '</div>'
    ].join('\n');

    container.querySelectorAll('[data-period]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.period = btn.getAttribute('data-period') || 'today';
        render(container, app);
      });
    });

    var zBtn = container.querySelector('#yk-rep-open-z');
    if (zBtn) {
      zBtn.addEventListener('click', function () {
        openZReportModal(app);
      });
    }
  }

  window.YK_VIEWS.reports = {
    render: render
  };
})();
