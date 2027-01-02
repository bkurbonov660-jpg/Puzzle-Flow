/* ==========================================================================
   «Sello» / «Sello» — POS (Cash Register) View
   Exposes:
     window.YK_VIEWS.pos
     window.YK_VIEWS.renderReceiptHTML(receipt)
   ========================================================================== */
(function () {
  'use strict';

  window.YK_VIEWS = window.YK_VIEWS || {};

  // ---- Internal POS state --------------------------------------------------
  var state = {
    search: '',
    category: 'all',
    cart: [], // [{ productId, qty }]
    discountType: 'fixed', // 'fixed' | 'percent'
    discountValue: '',
    lastAddedId: null,
    lastAddedTimer: null,
    keyHandlerBound: null,
    activeContainer: null,
    payment: {
      method: 'cash', // 'cash' | 'card' | 'transfer'
      receivedRaw: '',
      totalBase: 0,
      subtotalBase: 0,
      discountBase: 0,
      discountType: 'fixed',
      discountValue: 0
    }
  };

  var CATEGORIES = [
    { id: 'all', ru: 'Все', tg: 'Ҳама' },
    { id: 'drinks', ru: 'Напитки', tg: 'Нӯшокиҳо' },
    { id: 'bakery', ru: 'Выпечка', tg: 'Нонвойӣ' },
    { id: 'dairy', ru: 'Молочное', tg: 'Ширӣ' },
    { id: 'grocery', ru: 'Бакалея', tg: 'Баққолӣ' },
    { id: 'sweets', ru: 'Сладости', tg: 'Ширинӣ' },
    { id: 'household', ru: 'Быт', tg: 'Рӯзгор' }
  ];

  // ---- Safe helper accessors ----------------------------------------------
  function getApp() { return window.YK_APP || {}; }
  function getStore() { return window.YK_STORE || {}; }
  function getScanner() { return window.YK_SCANNER || {}; }

  function getLang() {
    var app = getApp();
    if (typeof app.lang === 'function') return app.lang() || 'ru';
    var store = getStore();
    var settings = (typeof store.getSettings === 'function') ? (store.getSettings() || {}) : {};
    return settings.lang || 'ru';
  }

  function getActiveCurrency() {
    var app = getApp();
    if (typeof app.currency === 'function') return app.currency() || 'RUB';
    var store = getStore();
    var settings = (typeof store.getSettings === 'function') ? (store.getSettings() || {}) : {};
    return settings.currency || 'RUB';
  }

  function getSettings() {
    var store = getStore();
    if (typeof store.getSettings === 'function') return store.getSettings() || {};
    return {};
  }

  function getBaseCurrency() {
    var s = getSettings();
    return s.baseCurrency || 'RUB';
  }

  function getExchangeRate() {
    var s = getSettings();
    // Rate represents how many TJS per 1 RUB (or 1 RUB = ~0.12 TJS, fallback safely)
    var rate = Number(s.exchangeRate || s.rate || 9.0);
    if (rate > 1) return 1 / rate;
    if (rate > 0) return rate;
    return 1 / 9.0;
  }

  function currencySymbol(code) {
    if (code === 'TJS') return 'смн';
    if (code === 'RUB') return '₽';
    return code || '₽';
  }

  function activeSymbol() {
    return currencySymbol(getActiveCurrency());
  }

  function baseToActive(baseAmount) {
    var n = Number(baseAmount) || 0;
    var app = getApp();
    if (typeof app.convertToActive === 'function') return app.convertToActive(n);
    var base = getBaseCurrency();
    var active = getActiveCurrency();
    if (base === active) return n;
    var rate = getExchangeRate();
    if (base === 'RUB' && active === 'TJS') return n * rate;
    if (base === 'TJS' && active === 'RUB') return n / rate;
    return n;
  }

  function activeToBase(activeAmount) {
    var n = Number(activeAmount) || 0;
    var app = getApp();
    if (typeof app.convertToBase === 'function') return app.convertToBase(n);
    var base = getBaseCurrency();
    var active = getActiveCurrency();
    if (base === active) return n;
    var rate = getExchangeRate();
    if (base === 'RUB' && active === 'TJS') return n / rate;
    if (base === 'TJS' && active === 'RUB') return n * rate;
    return n;
  }

  function formatMoney(baseAmount) {
    var n = Number(baseAmount) || 0;
    var app = getApp();
    if (typeof app.formatMoney === 'function') return app.formatMoney(n);
    var activeVal = baseToActive(n);
    return activeVal.toFixed(2).replace(/\.00$/, '') + ' ' + activeSymbol();
  }

  function formatSecondary(baseAmount) {
    var n = Number(baseAmount) || 0;
    var app = getApp();
    if (typeof app.formatSecondary === 'function') return app.formatSecondary(n);
    var base = getBaseCurrency();
    var active = getActiveCurrency();
    var other = active === 'RUB' ? 'TJS' : 'RUB';
    var rate = getExchangeRate();
    var val;
    if (base === other) {
      val = n;
    } else if (base === 'RUB' && other === 'TJS') {
      val = n * rate;
    } else {
      val = n / rate;
    }
    return val.toFixed(2).replace(/\.00$/, '') + ' ' + currencySymbol(other);
  }

  function tr(key, ruFallback, tgFallback, vars) {
    var app = getApp();
    var text = '';
    if (typeof app.t === 'function') {
      var res = app.t(key, vars);
      if (res && res !== key) text = res;
    }
    if (!text) {
      text = (getLang() === 'tg') ? (tgFallback || ruFallback) : ruFallback;
    }
    if (vars && typeof text === 'string') {
      Object.keys(vars).forEach(function (k) {
        text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return text;
  }

  function toast(msg, type) {
    var app = getApp();
    if (typeof app.toast === 'function') {
      app.toast(msg, type || 'info');
    }
  }

  function playBeep(kind) {
    var sc = getScanner();
    if (typeof sc.beep === 'function') {
      try { sc.beep(kind); } catch (_) { /* ignore audio errors */ }
    } else if (typeof sc.playSound === 'function') {
      try { sc.playSound(kind); } catch (_) { /* ignore audio errors */ }
    }
  }

  function getProductName(p) {
    if (!p) return '';
    var app = getApp();
    if (typeof app.getProductName === 'function') {
      var n = app.getProductName(p);
      if (n) return n;
    }
    if (getLang() === 'tg') return p.nameTg || p.name_tg || p.name || p.nameRu || '';
    return p.nameRu || p.name_ru || p.name || p.nameTg || '';
  }

  function getProducts() {
    var store = getStore();
    if (typeof store.getProducts === 'function') return store.getProducts() || [];
    if (Array.isArray(store.products)) return store.products;
    return [];
  }

  function getProductById(id) {
    var list = getProducts();
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) return list[i];
    }
    return null;
  }

  function getProductByBarcode(barcode) {
    var clean = String(barcode || '').trim();
    if (!clean) return null;
    var store = getStore();
    if (typeof store.getProductByBarcode === 'function') {
      var found = store.getProductByBarcode(clean);
      if (found) return found;
    }
    var list = getProducts();
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].barcode || '').trim() === clean) return list[i];
    }
    return null;
  }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function navigateTo(viewName) {
    var app = getApp();
    if (typeof app.navigate === 'function') {
      app.navigate(viewName);
      return;
    }
    if (typeof app.setView === 'function') {
      app.setView(viewName);
      return;
    }
    var btn = document.querySelector('[data-view="' + viewName + '"], [data-tab="' + viewName + '"], [data-nav="' + viewName + '"]');
    if (btn) btn.click();
  }

  function getPaymentLabel(method) {
    if (method === 'card') return tr('payment.card', 'Карта', 'Корт');
    if (method === 'transfer') return tr('payment.transfer', 'Перевод', 'Интиқол');
    return tr('payment.cash', 'Наличные', 'Нақд');
  }

  function formatDateTime(ts) {
    var d = ts ? new Date(ts) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function getReceiptNumber(receipt) {
    return receipt.number || receipt.receiptNumber || receipt.num || String(receipt.id || '').slice(-6) || '000001';
  }

  // ---- Scoped CSS (injected once) -----------------------------------------
  function injectStyles() {
    if (document.getElementById('yk-pos-styles')) return;
    var style = document.createElement('style');
    style.id = 'yk-pos-styles';
    style.textContent = [
      '.yk-pos-layout{display:grid;grid-template-columns:minmax(0,1fr) 370px;gap:20px;align-items:start;}',
      '@media(max-width:1024px){.yk-pos-layout{grid-template-columns:minmax(0,1fr) 330px;gap:14px;}}',
      '@media(max-width:820px){.yk-pos-layout{grid-template-columns:1fr;}}',
      '.yk-pos-catalog{min-width:0;display:flex;flex-direction:column;gap:14px;}',
      '.yk-pos-search-wrap{position:relative;display:flex;align-items:center;gap:8px;background:var(--yk-surface,#fff);border:2px solid var(--yk-border,#cbd5e1);border-radius:14px;padding:6px 10px 6px 14px;transition:border-color .15s,box-shadow .15s;}',
      '.yk-pos-search-wrap:focus-within{border-color:var(--yk-primary,#0f766e);box-shadow:0 0 0 4px rgba(15,118,110,.12);}',
      '.yk-pos-search-icon{color:var(--yk-primary,#0f766e);display:flex;align-items:center;flex-shrink:0;}',
      '.yk-pos-search-input{flex:1;min-width:0;border:0;outline:0;background:transparent;font-size:16px;font-weight:500;color:var(--yk-text,#0f172a);padding:8px 4px;}',
      '.yk-pos-search-input::placeholder{color:var(--yk-muted,#94a3b8);font-weight:400;}',
      '.yk-pos-search-clear{border:0;background:var(--yk-bg-soft,#f1f5f9);color:var(--yk-muted,#475569);width:28px;height:28px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:16px;line-height:1;}',
      '.yk-pos-search-clear:hover{background:#e2e8f0;color:#0f172a;}',
      '.yk-pos-sim-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--yk-border,#cbd5e1);background:var(--yk-bg-soft,#f8fafc);color:var(--yk-text-secondary,#334155);font-size:12px;font-weight:600;padding:7px 10px;border-radius:9px;cursor:pointer;white-space:nowrap;transition:all .15s;}',
      '.yk-pos-sim-btn:hover{border-color:var(--yk-primary,#0f766e);color:var(--yk-primary,#0f766e);background:rgba(15,118,110,.06);}',
      '.yk-pos-search-hint{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12px;color:var(--yk-muted,#64748b);margin-top:-8px;padding:0 4px;}',
      '.yk-pos-cats{display:flex;flex-wrap:wrap;gap:8px;}',
      '.yk-pos-cat-pill{border:1px solid var(--yk-border,#e2e8f0);background:var(--yk-surface,#fff);color:var(--yk-text-secondary,#334155);border-radius:999px;padding:7px 14px;font-size:13px;font-weight:600;cursor:pointer;transition:all .15s;display:inline-flex;align-items:center;gap:6px;}',
      '.yk-pos-cat-pill:hover{border-color:var(--yk-primary,#0f766e);color:var(--yk-primary,#0f766e);}',
      '.yk-pos-cat-pill.is-active{background:var(--yk-primary,#0f766e);border-color:var(--yk-primary,#0f766e);color:#fff;}',
      '.yk-pos-cat-count{font-size:11px;opacity:.75;font-variant-numeric:tabular-nums;}',
      '.yk-pos-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;}',
      '@media(max-width:480px){.yk-pos-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;}}',
      '.yk-pos-card{position:relative;display:flex;flex-direction:column;justify-content:space-between;gap:10px;background:var(--yk-surface,#fff);border:1px solid var(--yk-border,#e2e8f0);border-radius:14px;padding:13px;text-align:left;cursor:pointer;transition:transform .12s,border-color .15s,box-shadow .15s;user-select:none;min-height:126px;}',
      '.yk-pos-card:hover{border-color:var(--yk-primary,#0f766e);box-shadow:0 6px 18px rgba(15,23,42,.07);transform:translateY(-1px);}',
      '.yk-pos-card:active{transform:translateY(0) scale(.985);}',
      '.yk-pos-card.is-flash{border-color:#16a34a;box-shadow:0 0 0 3px rgba(22,163,74,.25);}',
      '.yk-pos-card.is-out{opacity:.65;}',
      '.yk-pos-card-in-cart{position:absolute;top:-8px;right:-8px;min-width:24px;height:24px;padding:0 6px;border-radius:999px;background:var(--yk-primary,#0f766e);color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,118,110,.35);font-variant-numeric:tabular-nums;}',
      '.yk-pos-card-name{font-size:14px;font-weight:600;color:var(--yk-text,#0f172a);line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}',
      '.yk-pos-card-barcode{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;color:var(--yk-muted,#64748b);margin-top:3px;letter-spacing:.02em;}',
      '.yk-pos-card-foot{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;}',
      '.yk-pos-price-main{font-size:17px;font-weight:800;color:var(--yk-text,#0f172a);font-variant-numeric:tabular-nums;line-height:1.15;}',
      '.yk-pos-price-sub{font-size:11px;color:var(--yk-muted,#64748b);font-variant-numeric:tabular-nums;margin-top:2px;}',
      '.yk-pos-stock{font-size:11px;font-weight:700;padding:3px 7px;border-radius:6px;white-space:nowrap;font-variant-numeric:tabular-nums;}',
      '.yk-pos-stock.is-ok{background:#f0fdf4;color:#15803d;}',
      '.yk-pos-stock.is-low{background:#fffbeb;color:#b45309;}',
      '.yk-pos-stock.is-out{background:#fef2f2;color:#b91c1c;}',
      '.yk-pos-empty-grid{grid-column:1/-1;background:var(--yk-surface,#fff);border:1px dashed var(--yk-border,#cbd5e1);border-radius:14px;padding:36px 20px;text-align:center;color:var(--yk-muted,#64748b);}',

      /* Cart panel */
      '.yk-pos-cart{position:sticky;top:16px;display:flex;flex-direction:column;background:var(--yk-surface,#fff);border:1px solid var(--yk-border,#e2e8f0);border-radius:16px;box-shadow:0 4px 20px rgba(15,23,42,.05);max-height:calc(100vh - 96px);overflow:hidden;}',
      '.yk-pos-cart-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--yk-border,#e2e8f0);}',
      '.yk-pos-cart-title{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:700;color:var(--yk-text,#0f172a);margin:0;}',
      '.yk-pos-cart-badge{background:var(--yk-bg-soft,#f1f5f9);color:var(--yk-text,#0f172a);font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;font-variant-numeric:tabular-nums;}',
      '.yk-pos-clear-btn{border:0;background:transparent;color:#dc2626;font-size:12px;font-weight:600;padding:5px 8px;border-radius:8px;cursor:pointer;}',
      '.yk-pos-clear-btn:hover{background:#fef2f2;}',
      '.yk-pos-clear-btn:disabled{opacity:.4;cursor:not-allowed;}',
      '.yk-pos-cart-body{flex:1;overflow-y:auto;padding:10px 14px;display:flex;flex-direction:column;gap:8px;min-height:180px;}',
      '.yk-pos-cart-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:var(--yk-muted,#64748b);padding:34px 14px;gap:10px;}',
      '.yk-pos-cart-item{display:flex;flex-direction:column;gap:7px;padding:10px;border:1px solid var(--yk-border,#f1f5f9);border-radius:11px;background:var(--yk-bg-soft,#f8fafc);}',
      '.yk-pos-cart-item-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;}',
      '.yk-pos-cart-item-name{font-size:13.5px;font-weight:600;color:var(--yk-text,#0f172a);line-height:1.3;}',
      '.yk-pos-cart-item-unit{font-size:11.5px;color:var(--yk-muted,#64748b);font-variant-numeric:tabular-nums;}',
      '.yk-pos-cart-item-rm{border:0;background:transparent;color:#94a3b8;width:24px;height:24px;border-radius:6px;cursor:pointer;font-size:17px;line-height:1;display:flex;align-items:center;justify-content:center;flex-shrink:0;}',
      '.yk-pos-cart-item-rm:hover{background:#fee2e2;color:#dc2626;}',
      '.yk-pos-cart-item-bot{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.yk-pos-qty{display:inline-flex;align-items:center;background:#fff;border:1px solid var(--yk-border,#cbd5e1);border-radius:9px;overflow:hidden;}',
      '.yk-pos-qty button{width:32px;height:30px;border:0;background:transparent;color:var(--yk-text,#0f172a);font-size:17px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;}',
      '.yk-pos-qty button:hover{background:#f1f5f9;}',
      '.yk-pos-qty span{min-width:30px;text-align:center;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums;}',
      '.yk-pos-cart-line-total{font-size:14.5px;font-weight:800;color:var(--yk-text,#0f172a);font-variant-numeric:tabular-nums;}',
      '.yk-pos-cart-foot{border-top:1px solid var(--yk-border,#e2e8f0);padding:12px 16px 16px;background:var(--yk-surface,#fff);display:flex;flex-direction:column;gap:12px;}',
      '.yk-pos-discount-row{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
      '.yk-pos-discount-label{font-size:12.5px;font-weight:600;color:var(--yk-muted,#475569);white-space:nowrap;}',
      '.yk-pos-discount-ctrl{display:flex;align-items:center;gap:4px;}',
      '.yk-pos-disc-mode{display:inline-flex;border:1px solid var(--yk-border,#cbd5e1);border-radius:8px;overflow:hidden;background:#f8fafc;}',
      '.yk-pos-disc-mode button{border:0;background:transparent;padding:4px 8px;font-size:12px;font-weight:700;color:var(--yk-muted,#64748b);cursor:pointer;}',
      '.yk-pos-disc-mode button.is-active{background:var(--yk-primary,#0f766e);color:#fff;}',
      '.yk-pos-disc-input{width:76px;border:1px solid var(--yk-border,#cbd5e1);border-radius:8px;padding:4px 8px;font-size:13px;font-weight:700;text-align:right;font-variant-numeric:tabular-nums;outline:0;}',
      '.yk-pos-disc-input:focus{border-color:var(--yk-primary,#0f766e);}',
      '.yk-pos-summary-line{display:flex;justify-content:space-between;font-size:12.5px;color:var(--yk-muted,#64748b);font-variant-numeric:tabular-nums;}',
      '.yk-pos-total-row{display:flex;justify-content:space-between;align-items:baseline;gap:8px;}',
      '.yk-pos-total-label{font-size:15px;font-weight:700;color:var(--yk-text,#0f172a);}',
      '.yk-pos-total-vals{text-align:right;}',
      '.yk-pos-total-main{font-size:28px;font-weight:800;color:var(--yk-text,#0f172a);font-variant-numeric:tabular-nums;letter-spacing:-.02em;line-height:1.1;}',
      '.yk-pos-total-sub{font-size:13px;color:var(--yk-muted,#64748b);font-variant-numeric:tabular-nums;margin-top:2px;}',
      '.yk-pos-pay-btn{width:100%;border:0;border-radius:12px;background:var(--yk-primary,#0f766e);color:#fff;font-size:16px;font-weight:800;padding:14px 16px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;transition:background .15s,transform .1s;box-shadow:0 4px 12px rgba(15,118,110,.25);}',
      '.yk-pos-pay-btn:hover:not(:disabled){background:#0d655e;}',
      '.yk-pos-pay-btn:active:not(:disabled){transform:scale(.99);}',
      '.yk-pos-pay-btn:disabled{background:#cbd5e1;color:#64748b;box-shadow:none;cursor:not-allowed;}',
      '.yk-kbd{display:inline-flex;align-items:center;padding:2px 6px;border-radius:5px;background:rgba(255,255,255,.22);font-size:11px;font-weight:700;font-family:ui-monospace,monospace;}',

      /* Payment Modal */
      '.yk-pay-modal{display:flex;flex-direction:column;gap:16px;}',
      '.yk-pay-head{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.yk-pay-head h3{margin:0;font-size:20px;font-weight:800;color:var(--yk-text,#0f172a);}',
      '.yk-pay-due{background:var(--yk-bg-soft,#f8fafc);border:1px solid var(--yk-border,#e2e8f0);border-radius:12px;padding:14px 16px;display:flex;align-items:center;justify-content:space-between;}',
      '.yk-pay-due-label{font-size:13px;font-weight:600;color:var(--yk-muted,#475569);}',
      '.yk-pay-due-vals{text-align:right;}',
      '.yk-pay-due-main{font-size:28px;font-weight:800;color:var(--yk-text,#0f172a);font-variant-numeric:tabular-nums;line-height:1.1;}',
      '.yk-pay-due-sub{font-size:13px;color:var(--yk-muted,#64748b);font-variant-numeric:tabular-nums;}',
      '.yk-pay-methods{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;}',
      '.yk-pay-method{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px 10px;border-radius:13px;border:2px solid var(--yk-border,#e2e8f0);background:#fff;color:var(--yk-text,#0f172a);font-size:14px;font-weight:700;cursor:pointer;transition:all .15s;}',
      '.yk-pay-method:hover{border-color:var(--yk-primary,#0f766e);}',
      '.yk-pay-method.is-active{border-color:var(--yk-primary,#0f766e);background:rgba(15,118,110,.08);color:var(--yk-primary,#0f766e);}',
      '.yk-pay-cash-box{display:flex;flex-direction:column;gap:12px;}',
      '.yk-pay-input-wrap{position:relative;display:flex;align-items:center;}',
      '.yk-pay-input-wrap input{width:100%;border:2px solid var(--yk-border,#cbd5e1);border-radius:12px;padding:12px 54px 12px 14px;font-size:22px;font-weight:800;font-variant-numeric:tabular-nums;outline:0;color:var(--yk-text,#0f172a);}',
      '.yk-pay-input-wrap input:focus{border-color:var(--yk-primary,#0f766e);box-shadow:0 0 0 3px rgba(15,118,110,.12);}',
      '.yk-pay-input-suf{position:absolute;right:14px;font-size:15px;font-weight:700;color:var(--yk-muted,#64748b);}',
      '.yk-pay-quick{display:flex;flex-wrap:wrap;gap:8px;}',
      '.yk-pay-quick button{border:1px solid var(--yk-border,#cbd5e1);background:#f8fafc;color:var(--yk-text,#0f172a);border-radius:9px;padding:8px 12px;font-size:13px;font-weight:700;cursor:pointer;font-variant-numeric:tabular-nums;}',
      '.yk-pay-quick button:hover{border-color:var(--yk-primary,#0f766e);color:var(--yk-primary,#0f766e);background:rgba(15,118,110,.06);}',
      '.yk-pay-change{border-radius:12px;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;}',
      '.yk-pay-change.is-ok{background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;}',
      '.yk-pay-change.is-short{background:#fffbeb;border:1px solid #fde68a;color:#92400e;}',
      '.yk-pay-change-label{font-size:14px;font-weight:700;}',
      '.yk-pay-change-vals{text-align:right;}',
      '.yk-pay-change-main{font-size:26px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.1;}',
      '.yk-pay-change-sub{font-size:12.5px;opacity:.85;font-variant-numeric:tabular-nums;}',
      '.yk-pay-note{background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;font-size:14px;color:#334155;text-align:center;}',
      '.yk-pay-actions{display:flex;gap:10px;margin-top:4px;}',
      '.yk-btn-primary{flex:1;border:0;border-radius:12px;background:var(--yk-primary,#0f766e);color:#fff;font-size:16px;font-weight:800;padding:13px 16px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;}',
      '.yk-btn-primary:hover:not(:disabled){background:#0d655e;}',
      '.yk-btn-primary:disabled{background:#cbd5e1;color:#64748b;cursor:not-allowed;}',
      '.yk-btn-secondary{border:1px solid var(--yk-border,#cbd5e1);border-radius:12px;background:#fff;color:var(--yk-text,#0f172a);font-size:15px;font-weight:700;padding:13px 16px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;}',
      '.yk-btn-secondary:hover{background:#f8fafc;border-color:#94a3b8;}',

      /* Thermal receipt */
      '.yk-receipt-wrap{display:flex;flex-direction:column;align-items:center;gap:14px;}',
      '.yk-receipt{width:100%;max-width:320px;background:#fff;color:#111827;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;padding:18px 16px;border:1px solid #e2e8f0;border-radius:6px;box-shadow:0 4px 16px rgba(15,23,42,.08);}',
      '.yk-receipt-center{text-align:center;}',
      '.yk-receipt-shop{font-size:15px;font-weight:800;letter-spacing:.02em;margin-bottom:2px;}',
      '.yk-receipt-meta{font-size:11px;color:#4b5563;}',
      '.yk-receipt-div{border-top:1px dashed #9ca3af;margin:10px 0;}',
      '.yk-receipt-item{margin-bottom:7px;}',
      '.yk-receipt-item-name{font-weight:700;word-break:break-word;}',
      '.yk-receipt-row{display:flex;justify-content:space-between;gap:8px;font-variant-numeric:tabular-nums;}',
      '.yk-receipt-total{font-size:15px;font-weight:800;margin-top:4px;}',
      '.yk-receipt-sub{font-size:11px;color:#4b5563;text-align:right;font-variant-numeric:tabular-nums;}',
      '.yk-receipt-barcode{margin:10px auto 4px;display:flex;justify-content:center;}',
      '.yk-receipt-actions{display:flex;gap:10px;width:100%;max-width:340px;}'
    ].join('\n');
    document.head.appendChild(style);
  }

  // ---- Shared thermal receipt renderer (used by Receipts view too!) --------
  function renderReceiptHTML(receipt) {
    injectStyles();
    if (!receipt) return '';
    var settings = getSettings();
    var shopName = receipt.shopName || settings.shopName || settings.storeName || tr('app.name', 'Sello', 'Sello');
    var shopAddress = receipt.shopAddress || settings.shopAddress || settings.address || '';
    var shopPhone = receipt.shopPhone || settings.shopPhone || settings.phone || '';
    var footer = receipt.footer || settings.receiptFooter || tr('receipt.thanks', 'Спасибо за покупку!', 'Ташаккур барои харид!');
    var num = getReceiptNumber(receipt);
    var dateStr = formatDateTime(receipt.createdAt || receipt.date || receipt.timestamp);
    var cashier = receipt.cashier || settings.cashierName || '';
    var items = Array.isArray(receipt.items) ? receipt.items : [];

    var subtotal = Number(receipt.subtotal != null ? receipt.subtotal : receipt.subtotalBase || 0);
    var discount = Number(receipt.discount != null ? receipt.discount : receipt.discountBase || 0);
    var total = Number(receipt.total != null ? receipt.total : receipt.totalBase || subtotal - discount);
    var method = receipt.paymentMethod || receipt.method || 'cash';
    var cashReceived = Number(receipt.cashReceived != null ? receipt.cashReceived : receipt.received || 0);
    var changeDue = Number(receipt.changeDue != null ? receipt.changeDue : receipt.change || 0);

    var itemsHTML = items.map(function (it) {
      var name = it.name || getProductName(it) || tr('pos.unknown_item', 'Товар', 'Мол');
      var qty = Number(it.qty || 1);
      var unitPrice = Number(it.price != null ? it.price : (it.priceBase != null ? it.priceBase : (it.unitPrice != null ? it.unitPrice : (it.sellPriceBase != null ? it.sellPriceBase : 0))));
      var lineTotal = Number(it.total != null ? it.total : (it.lineTotalBase != null ? it.lineTotalBase : (it.totalBase != null ? it.totalBase : qty * unitPrice)));
      return [
        '<div class="yk-receipt-item">',
        '  <div class="yk-receipt-item-name">' + escapeHTML(name) + '</div>',
        '  <div class="yk-receipt-row">',
        '    <span>' + qty + ' × ' + escapeHTML(formatMoney(unitPrice)) + '</span>',
        '    <span>' + escapeHTML(formatMoney(lineTotal)) + '</span>',
        '  </div>',
        '</div>'
      ].join('');
    }).join('');

    // Simple deterministic pseudo-barcode SVG from receipt number
    var bars = [];
    var x = 0;
    var seed = String(num);
    for (var i = 0; i < 36; i++) {
      var ch = seed.charCodeAt(i % seed.length) || 49;
      var w = ((ch + i * 7) % 3) + 1;
      if (i % 2 === 0) {
        bars.push('<rect x="' + x + '" y="0" width="' + w + '" height="34" fill="#111827"/>');
      }
      x += w + 1.5;
    }

    return [
      '<div class="yk-receipt">',
      '  <div class="yk-receipt-center">',
      '    <div class="yk-receipt-shop">' + escapeHTML(shopName) + '</div>',
      shopAddress ? '    <div class="yk-receipt-meta">' + escapeHTML(shopAddress) + '</div>' : '',
      shopPhone ? '    <div class="yk-receipt-meta">' + escapeHTML(shopPhone) + '</div>' : '',
      '  </div>',
      '  <div class="yk-receipt-div"></div>',
      '  <div class="yk-receipt-row yk-receipt-meta"><span>' + escapeHTML(tr('receipt.number', 'Чек №', 'Чек №')) + '</span><strong>' + escapeHTML(num) + '</strong></div>',
      '  <div class="yk-receipt-row yk-receipt-meta"><span>' + escapeHTML(tr('receipt.date', 'Дата', 'Сана')) + '</span><span>' + escapeHTML(dateStr) + '</span></div>',
      cashier ? '  <div class="yk-receipt-row yk-receipt-meta"><span>' + escapeHTML(tr('receipt.cashier', 'Кассир', 'Хазинадор')) + '</span><span>' + escapeHTML(cashier) + '</span></div>' : '',
      '  <div class="yk-receipt-div"></div>',
      itemsHTML,
      '  <div class="yk-receipt-div"></div>',
      discount > 0 ? [
        '  <div class="yk-receipt-row yk-receipt-meta"><span>' + escapeHTML(tr('pos.subtotal', 'Подытог', 'Ҷамъи пешакӣ')) + '</span><span>' + escapeHTML(formatMoney(subtotal)) + '</span></div>',
        '  <div class="yk-receipt-row yk-receipt-meta"><span>' + escapeHTML(tr('pos.discount', 'Скидка', 'Тахфиф')) + '</span><span>-' + escapeHTML(formatMoney(discount)) + '</span></div>'
      ].join('') : '',
      '  <div class="yk-receipt-row yk-receipt-total"><span>' + escapeHTML(tr('pos.total', 'ИТОГО', 'ҲАМАГӢ')) + '</span><span>' + escapeHTML(formatMoney(total)) + '</span></div>',
      formatSecondary(total) ? '  <div class="yk-receipt-sub">≈ ' + escapeHTML(formatSecondary(total)) + '</div>' : '',
      '  <div class="yk-receipt-div"></div>',
      '  <div class="yk-receipt-row"><span>' + escapeHTML(tr('receipt.payment', 'Оплата', 'Пардохт')) + '</span><strong>' + escapeHTML(getPaymentLabel(method)) + '</strong></div>',
      method === 'cash' && cashReceived > 0 ? [
        '  <div class="yk-receipt-row"><span>' + escapeHTML(tr('payment.received', 'Получено', 'Гирифта шуд')) + '</span><span>' + escapeHTML(formatMoney(cashReceived)) + '</span></div>',
        '  <div class="yk-receipt-row"><span>' + escapeHTML(tr('payment.change', 'Сдача', 'Бақия')) + '</span><strong>' + escapeHTML(formatMoney(changeDue)) + '</strong></div>'
      ].join('') : '',
      '  <div class="yk-receipt-barcode"><svg width="' + Math.round(x) + '" height="34" viewBox="0 0 ' + Math.round(x) + ' 34" aria-hidden="true">' + bars.join('') + '</svg></div>',
      '  <div class="yk-receipt-center yk-receipt-meta">' + escapeHTML(footer) + '</div>',
      '</div>'
    ].join('\n');
  }

  // ---- Cart math -----------------------------------------------------------
  function computeTotals() {
    var subtotalBase = 0;
    var itemCount = 0;
    state.cart.forEach(function (line) {
      var p = getProductById(line.productId);
      if (!p) return;
      subtotalBase += (Number(p.sellPrice != null ? p.sellPrice : p.price) || 0) * line.qty;
      itemCount += line.qty;
    });

    var rawDisc = parseFloat(String(state.discountValue || '').replace(',', '.'));
    if (isNaN(rawDisc) || rawDisc < 0) rawDisc = 0;

    var discountBase = 0;
    if (rawDisc > 0 && subtotalBase > 0) {
      if (state.discountType === 'percent') {
        var pct = Math.min(100, rawDisc);
        discountBase = subtotalBase * (pct / 100);
      } else {
        discountBase = Math.min(subtotalBase, activeToBase(rawDisc));
      }
    }
    var totalBase = Math.max(0, subtotalBase - discountBase);

    return {
      itemCount: itemCount,
      subtotalBase: subtotalBase,
      discountBase: discountBase,
      totalBase: totalBase,
      discountRaw: rawDisc
    };
  }

  function getFilteredProducts() {
    var products = getProducts();
    var q = state.search.trim().toLowerCase();
    return products.filter(function (p) {
      if (state.category !== 'all' && p.category !== state.category) return false;
      if (!q) return true;
      var nameRu = String(p.nameRu || p.name_ru || p.name || '').toLowerCase();
      var nameTg = String(p.nameTg || p.name_tg || '').toLowerCase();
      var barcode = String(p.barcode || '').toLowerCase();
      return nameRu.indexOf(q) !== -1 || nameTg.indexOf(q) !== -1 || barcode.indexOf(q) !== -1;
    });
  }

  function getCartQtyForProduct(productId) {
    for (var i = 0; i < state.cart.length; i++) {
      if (String(state.cart[i].productId) === String(productId)) return state.cart[i].qty;
    }
    return 0;
  }

  // ---- Cart mutations ------------------------------------------------------
  function addToCart(productId, qty) {
    var p = getProductById(productId);
    if (!p) return false;
    var addQty = Number(qty || 1);
    var stock = Number(p.stock != null ? p.stock : 999);
    var existing = null;
    for (var i = 0; i < state.cart.length; i++) {
      if (String(state.cart[i].productId) === String(productId)) {
        existing = state.cart[i];
        break;
      }
    }
    var nextQty = (existing ? existing.qty : 0) + addQty;
    if (stock <= 0) {
      toast(tr('pos.out_of_stock_warn', 'Товар «{name}» закончился на складе', 'Моли «{name}» дар анбор тамом шудааст', { name: getProductName(p) }), 'warning');
    } else if (nextQty > stock) {
      toast(tr('pos.stock_limit', 'В наличии только {stock} шт. («{name}»)', 'Дар анбор танҳо {stock} дона ҳаст («{name}»)', { stock: stock, name: getProductName(p) }), 'warning');
    }

    if (existing) {
      existing.qty = nextQty;
    } else {
      state.cart.push({ productId: p.id, qty: addQty });
    }

    state.lastAddedId = p.id;
    clearTimeout(state.lastAddedTimer);
    state.lastAddedTimer = setTimeout(function () {
      state.lastAddedId = null;
      var el = document.querySelector('.yk-pos-card.is-flash');
      if (el) el.classList.remove('is-flash');
    }, 450);

    refreshUI();
    return true;
  }

  function updateQty(productId, delta) {
    for (var i = 0; i < state.cart.length; i++) {
      if (String(state.cart[i].productId) === String(productId)) {
        var next = state.cart[i].qty + delta;
        if (next <= 0) {
          state.cart.splice(i, 1);
        } else {
          state.cart[i].qty = next;
        }
        break;
      }
    }
    refreshUI();
  }

  function removeFromCart(productId) {
    state.cart = state.cart.filter(function (line) {
      return String(line.productId) !== String(productId);
    });
    refreshUI();
  }

  function clearCart() {
    state.cart = [];
    state.discountValue = '';
    refreshUI();
  }

  // ---- Barcode scan handler (called by YK_APP & Enter & Test button) -------
  function handleBarcodeScan(barcode) {
    var clean = String(barcode || '').trim();
    if (!clean) return false;
    var p = getProductByBarcode(clean);
    if (p) {
      addToCart(p.id, 1);
      playBeep('ok');
      toast(
        tr('pos.scan_added', 'Добавлено: {name} · {price}', 'Илова шуд: {name} · {price}', {
          name: getProductName(p),
          price: formatMoney(p.sellPrice != null ? p.sellPrice : p.price)
        }),
        'success'
      );
      return true;
    }

    playBeep('error');
    var notFoundMsg = tr(
      'pos.barcode_not_found',
      'Штрихкод {code} не найден. Добавьте товар в разделе «Товары».',
      'Штрихкод {code} ёфт нашуд. Молро дар бахши «Молҳо» илова кунед.',
      { code: clean }
    );
    toast(notFoundMsg, 'error');
    // Save pending barcode so Products view can prefill if user clicks quick link
    window.YK_PENDING_BARCODE = clean;
    renderMissingBarcodeBanner(clean);
    return false;
  }

  function renderMissingBarcodeBanner(code) {
    var banner = document.getElementById('yk-pos-missing-banner');
    if (!banner) return;
    banner.style.display = 'flex';
    banner.innerHTML = [
      '<span>',
      escapeHTML(tr('pos.not_found_short', 'Штрихкод {code} не найден', 'Штрихкод {code} ёфт нашуд', { code: code })),
      '</span>',
      '<div style="display:flex;gap:8px;align-items:center;">',
      '  <button type="button" id="yk-pos-add-missing" style="border:0;background:#b91c1c;color:#fff;font-size:12px;font-weight:700;padding:5px 10px;border-radius:7px;cursor:pointer;">',
      escapeHTML(tr('pos.add_product_link', '+ Добавить товар', '+ Иловаи мол')),
      '  </button>',
      '  <button type="button" id="yk-pos-dismiss-missing" style="border:0;background:transparent;color:#991b1b;font-size:16px;cursor:pointer;line-height:1;">×</button>',
      '</div>'
    ].join('');
    var addBtn = document.getElementById('yk-pos-add-missing');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        navigateTo('products');
      });
    }
    var dismissBtn = document.getElementById('yk-pos-dismiss-missing');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        banner.style.display = 'none';
      });
    }
  }

  function simulateScan() {
    var list = getProducts();
    if (!list.length) {
      toast(tr('pos.no_products', 'Каталог пуст', 'Каталог холӣ аст'), 'warning');
      return;
    }
    var inStock = list.filter(function (p) { return (Number(p.stock) || 0) > 0 && p.barcode; });
    var pool = inStock.length ? inStock : list.filter(function (p) { return p.barcode; });
    if (!pool.length) pool = list;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    handleBarcodeScan(pick.barcode);
  }

  // ---- Payment modal & receipt flow ---------------------------------------
  function buildQuickCashOptions(totalActive) {
    var active = getActiveCurrency();
    var stepList = active === 'TJS' ? [5, 10, 20, 50, 100, 200] : [50, 100, 200, 500, 1000, 2000, 5000];
    var values = [];
    var pushUnique = function (v) {
      var rounded = Math.round(v * 100) / 100;
      if (rounded >= totalActive && values.indexOf(rounded) === -1) values.push(rounded);
    };
    pushUnique(Math.ceil(totalActive));
    stepList.forEach(function (step) {
      var nextMult = Math.ceil(totalActive / step) * step;
      if (nextMult > totalActive) pushUnique(nextMult);
    });
    // Also ensure up to 4 buttons
    return values.slice(0, 5);
  }

  function openPaymentModal() {
    var totals = computeTotals();
    if (totals.itemCount === 0) {
      toast(tr('pos.cart_empty_toast', 'Сначала добавьте товары в чек', 'Аввал молҳоро ба чек илова кунед'), 'warning');
      return;
    }
    var activeTotal = Math.round(baseToActive(totals.totalBase) * 100) / 100;
    state.payment = {
      method: 'cash',
      receivedRaw: String(activeTotal),
      totalBase: totals.totalBase,
      subtotalBase: totals.subtotalBase,
      discountBase: totals.discountBase,
      discountType: state.discountType,
      discountValue: totals.discountRaw
    };
    renderPaymentModal();
  }

  function renderPaymentModal() {
    var app = getApp();
    if (typeof app.openModal !== 'function') return;

    var p = state.payment;
    var activeSym = activeSymbol();
    var activeTotal = Math.round(baseToActive(p.totalBase) * 100) / 100;
    var quickValues = buildQuickCashOptions(activeTotal);

    var iconCash = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>';
    var iconCard = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>';
    var iconTransfer = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10l5-5 5 5"/><path d="M12 5v14"/><path d="M17 14l-5 5-5-5"/></svg>';

    var html = [
      '<div class="yk-pay-modal" id="yk-pay-modal-root">',
      '  <div class="yk-pay-head">',
      '    <h3>' + escapeHTML(tr('payment.title', 'Оплата чека', 'Пардохти чек')) + '</h3>',
      '  </div>',
      '  <div class="yk-pay-due">',
      '    <span class="yk-pay-due-label">' + escapeHTML(tr('payment.to_pay', 'К оплате', 'Барои пардохт')) + '</span>',
      '    <div class="yk-pay-due-vals">',
      '      <div class="yk-pay-due-main">' + escapeHTML(formatMoney(p.totalBase)) + '</div>',
      formatSecondary(p.totalBase) ? '      <div class="yk-pay-due-sub">≈ ' + escapeHTML(formatSecondary(p.totalBase)) + '</div>' : '',
      '    </div>',
      '  </div>',
      '  <div class="yk-pay-methods">',
      '    <button type="button" class="yk-pay-method' + (p.method === 'cash' ? ' is-active' : '') + '" data-pay-method="cash">' + iconCash + '<span>' + escapeHTML(tr('payment.cash', 'Наличные', 'Нақд')) + '</span></button>',
      '    <button type="button" class="yk-pay-method' + (p.method === 'card' ? ' is-active' : '') + '" data-pay-method="card">' + iconCard + '<span>' + escapeHTML(tr('payment.card', 'Карта', 'Корт')) + '</span></button>',
      '    <button type="button" class="yk-pay-method' + (p.method === 'transfer' ? ' is-active' : '') + '" data-pay-method="transfer">' + iconTransfer + '<span>' + escapeHTML(tr('payment.transfer', 'Перевод', 'Интиқол')) + '</span></button>',
      '  </div>',
      p.method === 'cash' ? [
        '  <div class="yk-pay-cash-box">',
        '    <label for="yk-pay-received" style="font-size:13px;font-weight:700;color:var(--yk-text,#0f172a);">' + escapeHTML(tr('payment.received', 'Получено от покупателя', 'Аз харидор гирифта шуд')) + '</label>',
        '    <div class="yk-pay-input-wrap">',
        '      <input id="yk-pay-received" type="number" step="any" min="0" inputmode="decimal" value="' + escapeHTML(p.receivedRaw) + '" placeholder="0">',
        '      <span class="yk-pay-input-suf">' + escapeHTML(activeSym) + '</span>',
        '    </div>',
        '    <div class="yk-pay-quick">',
        '      <button type="button" data-quick-cash="' + escapeHTML(String(activeTotal)) + '">' + escapeHTML(tr('payment.exact', 'Без сдачи', 'Бе бақия')) + '</button>',
        quickValues.map(function (v) {
          return '<button type="button" data-quick-cash="' + escapeHTML(String(v)) + '">' + escapeHTML(String(v)) + ' ' + escapeHTML(activeSym) + '</button>';
        }).join(''),
        '    </div>',
        '    <div id="yk-pay-change-box" class="yk-pay-change is-ok"></div>',
        '  </div>'
      ].join('') : [
        '  <div class="yk-pay-note">',
        escapeHTML(p.method === 'card'
          ? tr('payment.card_note', 'Подтвердите оплату на банковском терминале и нажмите «Пробить чек».', 'Пардохтро дар терминали бонкӣ тасдиқ карда, «Сабти чек»-ро пахш кунед.')
          : tr('payment.transfer_note', 'Убедитесь, что перевод поступил, и нажмите «Пробить чек».', 'Боварӣ ҳосил кунед, ки интиқол ворид шуд, ва «Сабти чек»-ро пахш кунед.')),
        '  </div>'
      ].join(''),
      '  <div class="yk-pay-actions">',
      '    <button type="button" class="yk-btn-secondary" id="yk-pay-cancel">' + escapeHTML(tr('common.cancel', 'Отмена', 'Бекор кардан')) + '</button>',
      '    <button type="button" class="yk-btn-primary" id="yk-pay-confirm">' + escapeHTML(tr('payment.submit', 'Пробить чек', 'Сабти чек')) + '</button>',
      '  </div>',
      '</div>'
    ].join('\n');

    app.openModal(html, { width: '480px', className: 'yk-modal-payment' });

    // Bind modal controls
    var root = document.getElementById('yk-pay-modal-root');
    if (!root) return;

    root.querySelectorAll('[data-pay-method]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.payment.method = btn.getAttribute('data-pay-method');
        renderPaymentModal();
      });
    });

    var cancelBtn = document.getElementById('yk-pay-cancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () {
        if (typeof app.closeModal === 'function') app.closeModal();
      });
    }

    var confirmBtn = document.getElementById('yk-pay-confirm');
    var receivedInput = document.getElementById('yk-pay-received');

    function updateChangeDisplay() {
      var box = document.getElementById('yk-pay-change-box');
      if (!box) return;
      var recActive = parseFloat(String(state.payment.receivedRaw || '').replace(',', '.'));
      if (isNaN(recActive) || recActive < 0) recActive = 0;
      var recBase = activeToBase(recActive);
      var diffBase = recBase - state.payment.totalBase;
      if (diffBase >= -0.005) {
        var changeBase = Math.max(0, diffBase);
        box.className = 'yk-pay-change is-ok';
        box.innerHTML = [
          '<span class="yk-pay-change-label">' + escapeHTML(tr('payment.change', 'Сдача', 'Бақия')) + '</span>',
          '<div class="yk-pay-change-vals">',
          '  <div class="yk-pay-change-main">' + escapeHTML(formatMoney(changeBase)) + '</div>',
          formatSecondary(changeBase) ? '  <div class="yk-pay-change-sub">≈ ' + escapeHTML(formatSecondary(changeBase)) + '</div>' : '',
          '</div>'
        ].join('');
        if (confirmBtn) confirmBtn.disabled = false;
      } else {
        var shortBase = Math.abs(diffBase);
        box.className = 'yk-pay-change is-short';
        box.innerHTML = [
          '<span class="yk-pay-change-label">' + escapeHTML(tr('payment.short', 'Не хватает', 'Намерасад')) + '</span>',
          '<div class="yk-pay-change-vals">',
          '  <div class="yk-pay-change-main">' + escapeHTML(formatMoney(shortBase)) + '</div>',
          formatSecondary(shortBase) ? '  <div class="yk-pay-change-sub">≈ ' + escapeHTML(formatSecondary(shortBase)) + '</div>' : '',
          '</div>'
        ].join('');
        if (confirmBtn) confirmBtn.disabled = true;
      }
    }

    if (receivedInput) {
      updateChangeDisplay();
      receivedInput.focus();
      receivedInput.select();
      receivedInput.addEventListener('input', function () {
        state.payment.receivedRaw = receivedInput.value;
        updateChangeDisplay();
      });
      receivedInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && confirmBtn && !confirmBtn.disabled) {
          e.preventDefault();
          finalizeSale();
        }
      });
    }

    root.querySelectorAll('[data-quick-cash]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var val = btn.getAttribute('data-quick-cash');
        state.payment.receivedRaw = val;
        if (receivedInput) receivedInput.value = val;
        updateChangeDisplay();
      });
    });

    if (confirmBtn) {
      confirmBtn.addEventListener('click', finalizeSale);
    }
  }

  function finalizeSale() {
    var store = getStore();
    var p = state.payment;
    var items = state.cart.map(function (line) {
      var prod = getProductById(line.productId);
      if (!prod) return null;
      var price = Number(prod.sellPrice != null ? prod.sellPrice : prod.price) || 0;
      return {
        productId: prod.id,
        barcode: prod.barcode || '',
        name: getProductName(prod),
        nameRu: prod.nameRu || prod.name_ru || prod.name || '',
        nameTg: prod.nameTg || prod.name_tg || '',
        qty: line.qty,
        price: price,
        total: price * line.qty
      };
    }).filter(Boolean);

    if (!items.length) return;

    var recBase = p.method === 'cash'
      ? activeToBase(parseFloat(String(p.receivedRaw || '').replace(',', '.')) || 0)
      : p.totalBase;
    var changeBase = p.method === 'cash' ? Math.max(0, recBase - p.totalBase) : 0;

    var payload = {
      items: items,
      subtotal: p.subtotalBase,
      discount: p.discountBase,
      discountType: p.discountType,
      discountValue: p.discountValue,
      total: p.totalBase,
      paymentMethod: p.method,
      cashReceived: recBase,
      changeDue: changeBase,
      currency: getActiveCurrency(),
      createdAt: new Date().toISOString()
    };

    var receipt;
    if (typeof store.createReceipt === 'function') {
      receipt = store.createReceipt(payload);
    }
    if (!receipt) {
      receipt = Object.assign({ id: String(Date.now()), number: String(Date.now()).slice(-6) }, payload);
    }

    playBeep('cash');
    state.cart = [];
    state.discountValue = '';
    refreshUI();

    showReceiptPreviewModal(receipt);
  }

  function showReceiptPreviewModal(receipt) {
    var app = getApp();
    if (typeof app.openModal !== 'function') return;

    var html = [
      '<div class="yk-receipt-wrap">',
      '  <div style="text-align:center;">',
      '    <div style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:50%;background:#dcfce7;color:#15803d;margin-bottom:6px;">',
      '      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
      '    </div>',
      '    <h3 style="margin:0;font-size:18px;font-weight:800;color:var(--yk-text,#0f172a);">' + escapeHTML(tr('receipt.saved', 'Чек пробит!', 'Чек сабт шуд!')) + '</h3>',
      '  </div>',
      renderReceiptHTML(receipt),
      '  <div class="yk-receipt-actions">',
      '    <button type="button" class="yk-btn-secondary" id="yk-receipt-print" style="flex:1;">',
      '      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
      '      <span>' + escapeHTML(tr('receipt.print', 'Печать', 'Чоп')) + '</span>',
      '    </button>',
      '    <button type="button" class="yk-btn-primary" id="yk-receipt-new" style="flex:1.2;">',
      '      <span>' + escapeHTML(tr('pos.new_sale', 'Новая продажа', 'Фурӯши нав')) + '</span>',
      '    </button>',
      '  </div>',
      '</div>'
    ].join('\n');

    app.openModal(html, { width: '420px', className: 'yk-modal-receipt' });

    var printBtn = document.getElementById('yk-receipt-print');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        if (typeof app.printReceipt === 'function') {
          app.printReceipt(receipt);
        } else {
          window.print();
        }
      });
    }

    var newBtn = document.getElementById('yk-receipt-new');
    if (newBtn) {
      newBtn.focus();
      newBtn.addEventListener('click', function () {
        if (typeof app.closeModal === 'function') app.closeModal();
        focusSearchInput();
      });
    }
  }

  // ---- Partial / full DOM builders ----------------------------------------
  function buildCategoriesHTML() {
    var allProducts = getProducts();
    var counts = { all: allProducts.length };
    allProducts.forEach(function (p) {
      var c = p.category || 'other';
      counts[c] = (counts[c] || 0) + 1;
    });
    var lang = getLang();
    return CATEGORIES.map(function (cat) {
      var label = tr('cat.' + cat.id, cat.ru, cat.tg);
      if (label === 'cat.' + cat.id) label = lang === 'tg' ? cat.tg : cat.ru;
      var active = state.category === cat.id ? ' is-active' : '';
      var count = counts[cat.id] || 0;
      return '<button type="button" class="yk-pos-cat-pill' + active + '" data-pos-cat="' + escapeHTML(cat.id) + '">' +
        '<span>' + escapeHTML(label) + '</span>' +
        '<span class="yk-pos-cat-count">' + count + '</span>' +
        '</button>';
    }).join('');
  }

  function buildGridHTML() {
    var list = getFilteredProducts();
    if (!list.length) {
      return [
        '<div class="yk-pos-empty-grid">',
        '  <div style="font-size:15px;font-weight:700;color:var(--yk-text,#0f172a);margin-bottom:4px;">' + escapeHTML(tr('pos.nothing_found', 'Ничего не найдено', 'Ҳеҷ чиз ёфт нашуд')) + '</div>',
        '  <div style="font-size:13px;">' + escapeHTML(tr('pos.try_other_query', 'Измените поиск или выберите другую категорию.', 'Ҷустуҷӯро тағйир диҳед ё категорияи дигарро интихоб кунед.')) + '</div>',
        '</div>'
      ].join('');
    }

    return list.map(function (p) {
      var stock = Number(p.stock != null ? p.stock : 0);
      var minStock = Number(p.minStock != null ? p.minStock : 5);
      var stockCls = stock <= 0 ? 'is-out' : (stock <= minStock ? 'is-low' : 'is-ok');
      var stockLabel = stock <= 0
        ? tr('pos.stock_zero', 'Нет', 'Нест')
        : (stock + ' ' + (p.unit === 'kg' ? 'кг' : p.unit === 'l' ? 'л' : p.unit === 'pack' ? (getLang() === 'tg' ? 'қуттӣ' : 'уп') : (getLang() === 'tg' ? 'дона' : 'шт')));
      var inCart = getCartQtyForProduct(p.id);
      var flash = String(state.lastAddedId) === String(p.id) ? ' is-flash' : '';
      var outCls = stock <= 0 ? ' is-out' : '';

      return [
        '<button type="button" class="yk-pos-card' + flash + outCls + '" data-pos-add="' + escapeHTML(p.id) + '">',
        inCart > 0 ? '  <span class="yk-pos-card-in-cart">' + inCart + '</span>' : '',
        '  <div>',
        '    <div class="yk-pos-card-name">' + escapeHTML(getProductName(p)) + '</div>',
        p.barcode ? '    <div class="yk-pos-card-barcode">' + escapeHTML(p.barcode) + '</div>' : '',
        '  </div>',
        '  <div class="yk-pos-card-foot">',
        '    <div>',
        '      <div class="yk-pos-price-main">' + escapeHTML(formatMoney(p.sellPrice != null ? p.sellPrice : p.price)) + '</div>',
        
        '    </div>',
        '    <span class="yk-pos-stock ' + stockCls + '">' + escapeHTML(stockLabel) + '</span>',
        '  </div>',
        '</button>'
      ].join('');
    }).join('');
  }

  function buildCartItemsHTML() {
    if (!state.cart.length) {
      return [
        '<div class="yk-pos-cart-empty">',
        '  <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="opacity:.5;"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
        '  <div style="font-size:14px;font-weight:700;color:var(--yk-text,#0f172a);">' + escapeHTML(tr('pos.cart_empty', 'Чек пока пуст', 'Чек ҳоло холӣ аст')) + '</div>',
        '  <div style="font-size:12.5px;max-width:220px;">' + escapeHTML(tr('pos.cart_empty_hint', 'Отсканируйте штрихкод или нажмите на карточку товара', 'Штрихкодро скан кунед ё ба корти мол пахш кунед')) + '</div>',
        '</div>'
      ].join('');
    }

    return state.cart.map(function (line) {
      var p = getProductById(line.productId);
      if (!p) return '';
      var price = Number(p.sellPrice != null ? p.sellPrice : p.price) || 0;
      var lineTotal = price * line.qty;
      return [
        '<div class="yk-pos-cart-item">',
        '  <div class="yk-pos-cart-item-top">',
        '    <div style="min-width:0;">',
        '      <div class="yk-pos-cart-item-name">' + escapeHTML(getProductName(p)) + '</div>',
        '      <div class="yk-pos-cart-item-unit">' + escapeHTML(formatMoney(price)) + '</div>',
        '    </div>',
        '    <button type="button" class="yk-pos-cart-item-rm" data-cart-rm="' + escapeHTML(p.id) + '" title="' + escapeHTML(tr('common.remove', 'Удалить', 'Нест кардан')) + '">×</button>',
        '  </div>',
        '  <div class="yk-pos-cart-item-bot">',
        '    <div class="yk-pos-qty">',
        '      <button type="button" data-cart-dec="' + escapeHTML(p.id) + '" aria-label="−">−</button>',
        '      <span>' + line.qty + '</span>',
        '      <button type="button" data-cart-inc="' + escapeHTML(p.id) + '" aria-label="+">+</button>',
        '    </div>',
        '    <div class="yk-pos-cart-line-total">' + escapeHTML(formatMoney(lineTotal)) + '</div>',
        '  </div>',
        '</div>'
      ].join('');
    }).join('');
  }

  function buildHTML() {
    var totals = computeTotals();
    var sym = activeSymbol();
    return [
      '<div class="yk-pos-layout" id="yk-pos-root">',
      '  <section class="yk-pos-catalog">',
      '    <div class="yk-pos-search-wrap">',
      '      <span class="yk-pos-search-icon" aria-hidden="true">',
      '        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 5v14M7 5v14M10 5v14M14 5v14M17 5v14M21 5v14"/></svg>',
      '      </span>',
      '      <input id="yk-pos-search" class="yk-pos-search-input" type="text" autocomplete="off" spellcheck="false" value="' + escapeHTML(state.search) + '" placeholder="' + escapeHTML(tr('pos.search_placeholder', 'Отсканируйте штрихкод или введите название', 'Штрихкодро скан кунед ё номро нависед')) + '">',
      '      <button type="button" id="yk-pos-search-clear" class="yk-pos-search-clear" style="display:' + (state.search ? 'flex' : 'none') + ';" title="' + escapeHTML(tr('common.clear', 'Очистить', 'Тоза кардан')) + '">×</button>',
      '    </div>',
      '    <div class="yk-pos-search-hint">',
      '      <span>' + escapeHTML(tr('pos.scan_hint', 'Отсканируйте штрихкод или введите название · Enter — добавить', 'Штрихкодро скан кунед ё номро нависед · Enter — илова')) + '</span>',
      '      <span>' + escapeHTML(tr('pos.f9_hint', 'F9 — оплата', 'F9 — пардохт')) + '</span>',
      '    </div>',
      '    <div id="yk-pos-missing-banner" style="display:none;align-items:center;justify-content:space-between;gap:10px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;border-radius:10px;padding:9px 12px;font-size:13px;font-weight:600;"></div>',
      '    <div class="yk-pos-cats" id="yk-pos-cats">' + buildCategoriesHTML() + '</div>',
      '    <div class="yk-pos-grid" id="yk-pos-grid">' + buildGridHTML() + '</div>',
      '  </section>',

      '  <aside class="yk-pos-cart" aria-label="' + escapeHTML(tr('pos.cart', 'Чек', 'Чек')) + '">',
      '    <div class="yk-pos-cart-head">',
      '      <h2 class="yk-pos-cart-title">',
      '        <span>' + escapeHTML(tr('pos.cart', 'Чек', 'Чек')) + '</span>',
      '        <span class="yk-pos-cart-badge" id="yk-pos-cart-count">' + totals.itemCount + '</span>',
      '      </h2>',
      '      <button type="button" id="yk-pos-clear-cart" class="yk-pos-clear-btn"' + (totals.itemCount === 0 ? ' disabled' : '') + '>' + escapeHTML(tr('pos.clear_cart', 'Очистить', 'Тоза кардан')) + '</button>',
      '    </div>',
      '    <div class="yk-pos-cart-body" id="yk-pos-cart-body">' + buildCartItemsHTML() + '</div>',
      '    <div class="yk-pos-cart-foot">',
      '      <div class="yk-pos-discount-row">',
      '        <span class="yk-pos-discount-label">' + escapeHTML(tr('pos.discount', 'Скидка', 'Тахфиф')) + '</span>',
      '        <div class="yk-pos-discount-ctrl">',
      '          <div class="yk-pos-disc-mode">',
      '            <button type="button" data-disc-type="fixed" class="' + (state.discountType === 'fixed' ? 'is-active' : '') + '">' + escapeHTML(sym) + '</button>',
      '            <button type="button" data-disc-type="percent" class="' + (state.discountType === 'percent' ? 'is-active' : '') + '">%</button>',
      '          </div>',
      '          <input id="yk-pos-disc-input" class="yk-pos-disc-input" type="number" min="0" step="any" inputmode="decimal" placeholder="0" value="' + escapeHTML(state.discountValue) + '">',
      '        </div>',
      '      </div>',
      '      <div id="yk-pos-disc-summary" class="yk-pos-summary-line" style="display:' + (totals.discountBase > 0 ? 'flex' : 'none') + ';">',
      '        <span>' + escapeHTML(tr('pos.discount_applied', 'Скидка по чеку', 'Тахфифи чек')) + '</span>',
      '        <span id="yk-pos-disc-amount">−' + escapeHTML(formatMoney(totals.discountBase)) + '</span>',
      '      </div>',
      '      <div class="yk-pos-total-row">',
      '        <span class="yk-pos-total-label">' + escapeHTML(tr('pos.total', 'Итого', 'Ҳамагӣ')) + '</span>',
      '        <div class="yk-pos-total-vals">',
      '          <div class="yk-pos-total-main" id="yk-pos-total-main">' + escapeHTML(formatMoney(totals.totalBase)) + '</div>',
      '          <div class="yk-pos-total-sub" id="yk-pos-total-sub" style="' + (formatSecondary(totals.totalBase) ? '' : 'display:none') + '">' + (formatSecondary(totals.totalBase) ? '≈ ' + escapeHTML(formatSecondary(totals.totalBase)) : '') + '</div>',
      '        </div>',
      '      </div>',
      '      <button type="button" id="yk-pos-pay-btn" class="yk-pos-pay-btn"' + (totals.itemCount === 0 ? ' disabled' : '') + '>',
      '        <span>' + escapeHTML(tr('pos.pay', 'Оплатить', 'Пардохт')) + '</span>',
      '        <span class="yk-kbd">F9</span>',
      '      </button>',
      '    </div>',
      '  </aside>',
      '</div>'
    ].join('\n');
  }

  // ---- Efficient partial DOM refresh (preserves search focus!) -------------
  function refreshGridAndCats() {
    var catsEl = document.getElementById('yk-pos-cats');
    if (catsEl) {
      catsEl.innerHTML = buildCategoriesHTML();
      bindCategoryEvents(catsEl);
    }
    var gridEl = document.getElementById('yk-pos-grid');
    if (gridEl) {
      gridEl.innerHTML = buildGridHTML();
      bindGridEvents(gridEl);
    }
  }

  function refreshCart() {
    var totals = computeTotals();
    var countEl = document.getElementById('yk-pos-cart-count');
    if (countEl) countEl.textContent = String(totals.itemCount);

    var clearBtn = document.getElementById('yk-pos-clear-cart');
    if (clearBtn) clearBtn.disabled = totals.itemCount === 0;

    var bodyEl = document.getElementById('yk-pos-cart-body');
    if (bodyEl) {
      bodyEl.innerHTML = buildCartItemsHTML();
      bindCartItemEvents(bodyEl);
    }

    var discSum = document.getElementById('yk-pos-disc-summary');
    var discAmt = document.getElementById('yk-pos-disc-amount');
    if (discSum && discAmt) {
      discSum.style.display = totals.discountBase > 0 ? 'flex' : 'none';
      discAmt.textContent = '−' + formatMoney(totals.discountBase);
    }

    var totalMain = document.getElementById('yk-pos-total-main');
    var totalSub = document.getElementById('yk-pos-total-sub');
    if (totalMain) totalMain.textContent = formatMoney(totals.totalBase);
    if (totalSub) { var _s = formatSecondary(totals.totalBase); totalSub.textContent = _s ? ('≈ ' + _s) : ''; totalSub.style.display = _s ? '' : 'none'; }

    var payBtn = document.getElementById('yk-pos-pay-btn');
    if (payBtn) payBtn.disabled = totals.itemCount === 0;
  }

  function refreshUI() {
    if (!document.getElementById('yk-pos-root')) return;
    refreshGridAndCats();
    refreshCart();
  }

  function focusSearchInput() {
    var input = document.getElementById('yk-pos-search');
    if (input) {
      setTimeout(function () {
        input.focus();
      }, 30);
    }
  }

  // ---- Event binding -------------------------------------------------------
  function bindCategoryEvents(catsEl) {
    catsEl.querySelectorAll('[data-pos-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.category = btn.getAttribute('data-pos-cat');
        refreshGridAndCats();
      });
    });
  }

  function bindGridEvents(gridEl) {
    gridEl.querySelectorAll('[data-pos-add]').forEach(function (card) {
      card.addEventListener('click', function () {
        var id = card.getAttribute('data-pos-add');
        addToCart(id, 1);
      });
    });
  }

  function bindCartItemEvents(bodyEl) {
    bodyEl.querySelectorAll('[data-cart-inc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        updateQty(btn.getAttribute('data-cart-inc'), 1);
      });
    });
    bodyEl.querySelectorAll('[data-cart-dec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        updateQty(btn.getAttribute('data-cart-dec'), -1);
      });
    });
    bodyEl.querySelectorAll('[data-cart-rm]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        removeFromCart(btn.getAttribute('data-cart-rm'));
      });
    });
  }

  function bindGlobalKeyShortcuts() {
    if (state.keyHandlerBound) {
      document.removeEventListener('keydown', state.keyHandlerBound);
    }
    state.keyHandlerBound = function (e) {
      // Only handle when POS view is mounted
      if (!document.getElementById('yk-pos-root')) return;
      // Do not trigger F9 if a modal is already open
      var modalOpen = document.getElementById('yk-pay-modal-root');
      if (e.key === 'F9' && !modalOpen) {
        e.preventDefault();
        openPaymentModal();
      }
    };
    document.addEventListener('keydown', state.keyHandlerBound);
  }

  function bind() {
    var searchInput = document.getElementById('yk-pos-search');
    var clearSearchBtn = document.getElementById('yk-pos-search-clear');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.search = searchInput.value;
        if (clearSearchBtn) clearSearchBtn.style.display = state.search ? 'flex' : 'none';
        refreshGridAndCats();
      });
      searchInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var val = searchInput.value.trim();
          if (!val) {
            // Empty Enter with items in cart opens Payment quickly
            if (state.cart.length > 0) openPaymentModal();
            return;
          }
          // Try exact barcode first
          if (getProductByBarcode(val)) {
            handleBarcodeScan(val);
            state.search = '';
            searchInput.value = '';
            if (clearSearchBtn) clearSearchBtn.style.display = 'none';
            refreshGridAndCats();
            return;
          }
          // If search yields exactly 1 product, add it immediately
          var filtered = getFilteredProducts();
          if (filtered.length === 1) {
            addToCart(filtered[0].id, 1);
            playBeep('ok');
            toast(tr('pos.scan_added', 'Добавлено: {name} · {price}', 'Илова шуд: {name} · {price}', {
              name: getProductName(filtered[0]),
              price: formatMoney(filtered[0].sellPrice != null ? filtered[0].sellPrice : filtered[0].price)
            }), 'success');
            state.search = '';
            searchInput.value = '';
            if (clearSearchBtn) clearSearchBtn.style.display = 'none';
            refreshGridAndCats();
            return;
          }
          // If looks like a numeric barcode (>= 4 digits), report not found
          if (/^\d{4,}$/.test(val)) {
            handleBarcodeScan(val);
            state.search = '';
            searchInput.value = '';
            if (clearSearchBtn) clearSearchBtn.style.display = 'none';
            refreshGridAndCats();
          }
        } else if (e.key === 'Escape' && searchInput.value) {
          state.search = '';
          searchInput.value = '';
          if (clearSearchBtn) clearSearchBtn.style.display = 'none';
          refreshGridAndCats();
        }
      });
    }

    if (clearSearchBtn) {
      clearSearchBtn.addEventListener('click', function () {
        state.search = '';
        if (searchInput) searchInput.value = '';
        clearSearchBtn.style.display = 'none';
        refreshGridAndCats();
        focusSearchInput();
      });
    }

    var simBtn = document.getElementById('yk-pos-sim-scan');
    if (simBtn) {
      simBtn.addEventListener('click', function () {
        simulateScan();
        focusSearchInput();
      });
    }

    var catsEl = document.getElementById('yk-pos-cats');
    if (catsEl) bindCategoryEvents(catsEl);

    var gridEl = document.getElementById('yk-pos-grid');
    if (gridEl) bindGridEvents(gridEl);

    var cartBody = document.getElementById('yk-pos-cart-body');
    if (cartBody) bindCartItemEvents(cartBody);

    var clearCartBtn = document.getElementById('yk-pos-clear-cart');
    if (clearCartBtn) {
      clearCartBtn.addEventListener('click', function () {
        if (!state.cart.length) return;
        clearCart();
        focusSearchInput();
      });
    }

    document.querySelectorAll('[data-disc-type]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.discountType = btn.getAttribute('data-disc-type');
        document.querySelectorAll('[data-disc-type]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        refreshCart();
      });
    });

    var discInput = document.getElementById('yk-pos-disc-input');
    if (discInput) {
      discInput.addEventListener('input', function () {
        state.discountValue = discInput.value;
        refreshCart();
      });
    }

    var payBtn = document.getElementById('yk-pos-pay-btn');
    if (payBtn) {
      payBtn.addEventListener('click', openPaymentModal);
    }

    bindGlobalKeyShortcuts();
    focusSearchInput();
  }

  function render(container) {
    injectStyles();
    var html = buildHTML();
    if (container && typeof container === 'object' && 'innerHTML' in container) {
      state.activeContainer = container;
      container.innerHTML = html;
      bind();
    }
    return html;
  }

  // ---- Public exports ------------------------------------------------------
  window.YK_VIEWS.renderReceiptHTML = renderReceiptHTML;
  window.YK_VIEWS.pos = {
    render: render,
    bind: bind,
    handleBarcodeScan: handleBarcodeScan,
    addToCart: addToCart,
    updateQty: updateQty,
    removeFromCart: removeFromCart,
    clearCart: clearCart,
    openPaymentModal: openPaymentModal,
    simulateScan: simulateScan,
    getCartState: function () {
      return {
        items: state.cart.slice(),
        totals: computeTotals(),
        discountType: state.discountType,
        discountValue: state.discountValue
      };
    }
  };
})();
