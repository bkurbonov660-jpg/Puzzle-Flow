/**
 * «Sello» / «Sello» — Core Application Shell
 * Classic global script (zero dependencies, ES5-compatible for legacy 2013 PCs).
 * Exposes window.YK_APP.
 */
(function (global) {
  'use strict';

  var ROUTES = ['pos', 'products', 'receipts', 'reports', 'shift', 'settings'];

  var NAV_ITEMS = [
    { id: 'pos', labelKey: 'nav.pos', fallbackRu: 'Касса', fallbackTg: 'Хазина', shortcut: 'F2' },
    { id: 'products', labelKey: 'nav.products', fallbackRu: 'Товары', fallbackTg: 'Молҳо' },
    { id: 'receipts', labelKey: 'nav.receipts', fallbackRu: 'Чеки', fallbackTg: 'Чекҳо' },
    { id: 'reports', labelKey: 'nav.reports', fallbackRu: 'Отчёты', fallbackTg: 'Ҳисоботҳо' },
    { id: 'shift', labelKey: 'nav.shift', fallbackRu: 'Смена', fallbackTg: 'Баст' },
    { id: 'settings', labelKey: 'nav.settings', fallbackRu: 'Настройки', fallbackTg: 'Танзимот' }
  ];

  /* Inline SVG icons — zero icon font download, crisp at any DPI */
  var ICONS = {
    pos: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="14" rx="2"/><line x1="8" y1="22" x2="16" y2="22"/><line x1="12" y1="18" x2="12" y2="22"/><path d="M6 10h4M6 14h2M14 10h4v4h-4z"/></svg>',
    products: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
    receipts: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="8" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="13" y2="15"/></svg>',
    reports: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg>',
    shift: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
    settings: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    help: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    scan: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="10" y1="8" x2="10" y2="16"/><line x1="14" y1="8" x2="14" y2="16"/><line x1="17" y1="8" x2="17" y2="16"/></svg>',
    close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    ok: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    err: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    warn: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    info: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
  };

  var state = {
    route: 'pos',
    modalOpen: false,
    modalOptions: null,
    lastFocused: null,
    clockTimer: null,
    initialized: false
  };

  function getEl(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSettings() {
    try {
      if (global.YK_STORE && typeof global.YK_STORE.getSettings === 'function') {
        return global.YK_STORE.getSettings() || {};
      }
    } catch (err) {
      // ignore
    }
    return {};
  }

  function updateSettings(patch) {
    try {
      if (global.YK_STORE) {
        if (typeof global.YK_STORE.updateSettings === 'function') {
          global.YK_STORE.updateSettings(patch);
          return;
        }
        if (typeof global.YK_STORE.saveSettings === 'function') {
          var next = Object.assign({}, getSettings(), patch);
          global.YK_STORE.saveSettings(next);
          return;
        }
      }
    } catch (err) {
      if (global.console && console.warn) {
        console.warn('[YK_APP] Could not persist settings:', err);
      }
    }
  }

  function lang() {
    var s = getSettings();
    var l = s.lang || s.language;
    if (l === 'tg' || l === 'ru') return l;
    if (global.YK_I18N && typeof global.YK_I18N.getLang === 'function') {
      l = global.YK_I18N.getLang();
      if (l === 'tg' || l === 'ru') return l;
    }
    if (global.YK_I18N && typeof global.YK_I18N.getLanguage === 'function') {
      l = global.YK_I18N.getLanguage();
      if (l === 'tg' || l === 'ru') return l;
    }
    try {
      var saved = global.localStorage.getItem('yk_lang');
      if (saved === 'tg' || saved === 'ru') return saved;
    } catch (err) {
      // ignore
    }
    return 'ru';
  }

  function currency() {
    var s = getSettings();
    var c = s.currency;
    if (c === 'TJS' || c === 'RUB') return c;
    try {
      var saved = global.localStorage.getItem('yk_currency');
      if (saved === 'TJS' || saved === 'RUB') return saved;
    } catch (err) {
      // ignore
    }
    return 'RUB';
  }

  function interpolate(text, vars) {
    if (!vars || typeof text !== 'string') return text;
    return text.replace(/\{(\w+)\}/g, function (match, key) {
      return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match;
    });
  }

  function t(key, vars) {
    if (!key) return '';
    try {
      if (global.YK_I18N && typeof global.YK_I18N.t === 'function') {
        var res = global.YK_I18N.t(key, lang(), vars);
        if (typeof res === 'string' && res.length > 0 && res !== key) {
          return res;
        }
        // Try 2-arg call in case signature expects (key, vars)
        var res2 = global.YK_I18N.t(key, vars);
        if (typeof res2 === 'string' && res2.length > 0) {
          return res2;
        }
      }
    } catch (err) {
      // fallback below
    }
    return interpolate(String(key), vars);
  }

  function setLanguage(code) {
    var next = code === 'tg' ? 'tg' : 'ru';
    updateSettings({ lang: next, language: next });
    try {
      global.localStorage.setItem('yk_lang', next);
    } catch (err) {
      // ignore
    }
    if (global.YK_I18N) {
      if (typeof global.YK_I18N.setLang === 'function') {
        global.YK_I18N.setLang(next);
      } else if (typeof global.YK_I18N.setLanguage === 'function') {
        global.YK_I18N.setLanguage(next);
      }
    }
    document.documentElement.lang = next;
    render({ preserveModal: true });
    return next;
  }

  function setCurrency(code) {
    var next = code === 'TJS' ? 'TJS' : 'RUB';
    updateSettings({ currency: next });
    try {
      global.localStorage.setItem('yk_currency', next);
    } catch (err) {
      // ignore
    }
    render({ preserveModal: true });
    return next;
  }

  function getProductName(product) {
    if (!product) return '';
    if (lang() === 'tg' && typeof product.nameTg === 'string' && product.nameTg.trim().length > 0) {
      return product.nameTg.trim();
    }
    return product.name || product.title || '';
  }

  function getExchangeRate() {
    var s = getSettings();
    // Preferred: how many TJS per 1 RUB (e.g. 0.115), or rubPerTjs (e.g. 8.7)
    var rate = Number(s.rateRubToTjs || s.rubToTjs || s.exchangeRate);
    if (rate > 0 && isFinite(rate)) {
      return rate;
    }
    var rubPerTjs = Number(s.rubPerTjs || s.tjsToRub);
    if (rubPerTjs > 0 && isFinite(rubPerTjs)) {
      return 1 / rubPerTjs;
    }
    return 0.115;
  }

  function convertFromBase(amountBase, targetCurr) {
    var num = Number(amountBase);
    if (!isFinite(num)) num = 0;

    try {
      if (global.YK_STORE && typeof global.YK_STORE.convert === 'function') {
        var converted = global.YK_STORE.convert(num, targetCurr);
        if (typeof converted === 'number' && isFinite(converted)) {
          return converted;
        }
      }
    } catch (err) {
      // fallback below
    }

    var s = getSettings();
    var baseCurr = (s.baseCurrency || 'RUB').toUpperCase();
    var dest = (targetCurr || currency()).toUpperCase();
    if (dest === baseCurr) return num;

    var rateRubToTjs = getExchangeRate();
    if (baseCurr === 'RUB' && dest === 'TJS') {
      return num * rateRubToTjs;
    }
    if (baseCurr === 'TJS' && dest === 'RUB') {
      return rateRubToTjs > 0 ? num / rateRubToTjs : num;
    }
    return num;
  }

  function formatNumber(val, decimals) {
    var fixed = Number(val || 0).toFixed(decimals);
    var parts = fixed.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
    return parts.length > 1 ? parts[0] + '.' + parts[1] : parts[0];
  }

  function formatMoney(amountBase, currOverride) {
    var target = (currOverride || currency()).toUpperCase();
    if (target !== 'TJS' && target !== 'RUB') target = 'RUB';

    try {
      if (global.YK_STORE && typeof global.YK_STORE.formatMoney === 'function') {
        var out = global.YK_STORE.formatMoney(amountBase, target);
        if (typeof out === 'string' && out.length > 0) {
          return out;
        }
      }
    } catch (err) {
      // fallback below
    }

    var amount = convertFromBase(amountBase, target);
    var decimals = Math.abs(amount % 1) < 0.005 ? 0 : 2;
    if (target === 'TJS') {
      decimals = 2;
      return formatNumber(amount, decimals) + '\u00A0с.';
    }
    return formatNumber(amount, decimals) + '\u00A0₽';
  }

  function formatSecondary(amountBase) {
    var s = getSettings();
    if (!s.showDualCurrency) return '';
    var other = currency() === 'RUB' ? 'TJS' : 'RUB';
    return formatMoney(amountBase, other);
  }

  function getNavLabel(item) {
    var translated = t(item.labelKey);
    if (translated && translated !== item.labelKey) {
      return translated;
    }
    return lang() === 'tg' ? item.fallbackTg : item.fallbackRu;
  }

  function getShiftSummary() {
    try {
      if (global.YK_STORE) {
        if (typeof global.YK_STORE.getCurrentShift === 'function') {
          return global.YK_STORE.getCurrentShift();
        }
        if (typeof global.YK_STORE.getActiveShift === 'function') {
          return global.YK_STORE.getActiveShift();
        }
      }
    } catch (err) {
      // ignore
    }
    return null;
  }

  function formatClock() {
    var d = new Date();
    var hh = String(d.getHours());
    var mm = String(d.getMinutes());
    if (hh.length < 2) hh = '0' + hh;
    if (mm.length < 2) mm = '0' + mm;
    return hh + ':' + mm;
  }

  function renderSidebar() {
    var el = getEl('sidebar');
    if (!el) return;

    var s = getSettings();
    var shopName = s.shopName || (lang() === 'tg' ? 'Sello' : 'Sello');
    var appTitle = lang() === 'tg' ? 'Sello' : 'Sello';
    var shift = getShiftSummary();
    var shiftOpen = Boolean(shift && shift.status !== 'closed' && !shift.closedAt);

    var navHtml = '';
    for (var i = 0; i < NAV_ITEMS.length; i++) {
      var item = NAV_ITEMS[i];
      var isActive = state.route === item.id;
      var badge = '';
      if (item.id === 'shift') {
        badge = '<span class="nav-dot ' + (shiftOpen ? 'is-open' : 'is-closed') + '" title="' +
          escapeHtml(shiftOpen ? (lang() === 'tg' ? 'Баст кушода аст' : 'Смена открыта') : (lang() === 'tg' ? 'Баст пӯшида аст' : 'Смена закрыта')) +
          '"></span>';
      } else if (item.shortcut) {
        badge = '<span class="nav-kbd">' + escapeHtml(item.shortcut) + '</span>';
      }
      navHtml +=
        '<button type="button" class="nav-item' + (isActive ? ' active' : '') + '" data-route="' + item.id + '"' +
        (isActive ? ' aria-current="page"' : '') + '>' +
          '<span class="nav-icon">' + (ICONS[item.id] || '') + '</span>' +
          '<span class="nav-label">' + escapeHtml(getNavLabel(item)) + '</span>' +
          badge +
        '</button>';
    }

    el.innerHTML =
      '<div class="sidebar-brand">' +
        '<img src="assets/icon.svg" alt="" class="brand-logo" width="34" height="34">' +
        '<div class="brand-text">' +
          '<div class="brand-name">' + escapeHtml(appTitle) + '</div>' +
          '<div class="brand-sub">' + escapeHtml(lang() === 'tg' ? 'Хазина ва фоида' : 'Касса и прибыль') + '</div>' +
        '</div>' +
      '</div>' +
      '<nav class="sidebar-nav" aria-label="' + escapeHtml(lang() === 'tg' ? 'Бахшҳо' : 'Разделы') + '">' +
        navHtml +
      '</nav>' +
      '<div class="sidebar-footer">' +
        '<button type="button" class="scanner-status-pill" id="sidebar-scanner-status" title="' + escapeHtml(lang() === 'tg' ? 'Барои санҷиши сканер пахш кунед' : 'Нажмите для проверки сканера') + '">' +
          '<span class="scanner-dot"></span>' +
          ICONS.scan +
          '<span class="scanner-status-text">' + escapeHtml(getScannerStatusText()) + '</span>' +
        '</button>' +
        '<button type="button" class="nav-item nav-backup-btn" id="btn-open-backup">' +
          '<span class="nav-icon"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></span>' +
          '<span class="nav-label">' + escapeHtml(lang() === 'tg' ? 'Бэкап (Нусха)' : 'Бэкап данных') + '</span>' +
        '</button>' +
        '<button type="button" class="nav-item nav-help-btn" id="btn-open-help">' +
          '<span class="nav-icon"><span class="yk-help-badge-sm">!?</span></span>' +
          '<span class="nav-label">' + escapeHtml(lang() === 'tg' ? 'Омӯзиш' : 'Обучение') + '</span>' +
          '<span class="nav-kbd">F1</span>' +
        '</button>' +
      '</div>';

    var buttons = el.querySelectorAll('[data-route]');
    for (var j = 0; j < buttons.length; j++) {
      buttons[j].addEventListener('click', function () {
        navigate(this.getAttribute('data-route'));
      });
    }

    var scanPill = getEl('sidebar-scanner-status');
    if (scanPill) {
      scanPill.addEventListener('click', function () {
        navigate('settings');
      });
    }

    var backupBtn = getEl('btn-open-backup');
    if (backupBtn) {
      backupBtn.addEventListener('click', function () {
        openBackupModal();
      });
    }

    var helpBtn = getEl('btn-open-help');
    if (helpBtn) {
      helpBtn.addEventListener('click', function () {
        openHelp();
      });
    }

    updateScannerStatusUI();
  }

  function getScannerStatusText() {
    var status = 'disabled';
    if (global.YK_SCANNER && typeof global.YK_SCANNER.getStatus === 'function') {
      status = global.YK_SCANNER.getStatus();
    }
    if (status === 'scanning') {
      return lang() === 'tg' ? 'Сканер мехонад...' : 'Сканирование...';
    }
    if (status === 'ready') {
      return lang() === 'tg' ? 'Сканер пайваст' : 'Сканер подключён';
    }
    return lang() === 'tg' ? 'Сканер пайваст нест' : 'Сканер не подключён';
  }

  function updateScannerStatusUI() {
    var pill = getEl('sidebar-scanner-status');
    if (!pill) return;
    var status = 'disabled';
    if (global.YK_SCANNER && typeof global.YK_SCANNER.getStatus === 'function') {
      status = global.YK_SCANNER.getStatus();
    }
    pill.className = 'scanner-status-pill is-' + status;
    var txt = pill.querySelector('.scanner-status-text');
    if (txt) {
      txt.textContent = getScannerStatusText();
    }
  }

  function openBackupModal() {
    var isTg = lang() === 'tg';
    var html =
      '<div style="display:flex;flex-direction:column;gap:14px;">' +
        '<p style="margin:0;color:#475569;font-size:14px;line-height:1.5;">' +
          escapeHtml(isTg
            ? 'Нусхаи эҳтиётӣ (бэкап) ҳамаи молҳо, чекҳо, бастҳо ва танзимотро дар як файл нигоҳ медорад — барои ба дигар компютер кӯчонидан ё ҳифз кардан.'
            : 'Резервная копия (бэкап) сохраняет все товары, чеки, смены и настройки в один файл. Удобно хранить на флешке или перенести программу на другой ПК.') +
        '</p>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">' +
          '<button type="button" id="yk-bk-export" style="padding:14px 16px;border-radius:10px;border:0;background:#0D9488;color:#fff;font-weight:700;font-size:14px;cursor:pointer;">' +
            '⬇ ' + escapeHtml(isTg ? 'Боргирии бэкап (.json)' : 'Скачать бэкап (.json)') +
          '</button>' +
          '<label style="padding:14px 16px;border-radius:10px;border:1.5px dashed #94A3B8;background:#F8FAFC;color:#0F172A;font-weight:700;font-size:14px;cursor:pointer;text-align:center;">' +
            '⬆ ' + escapeHtml(isTg ? 'Барқарор кардан (.json)' : 'Восстановить (.json)') +
            '<input type="file" id="yk-bk-import" accept=".json,application/json" style="display:none;">' +
          '</label>' +
        '</div>' +
        '<div style="font-size:12.5px;color:#64748B;background:#F1F5F9;padding:10px 12px;border-radius:8px;">' +
          '<strong>!</strong> ' + escapeHtml(isTg
            ? 'Ҳангоми барқарор кардан ҳамаи маълумоти ҷорӣ бо файл иваз карда мешаванд.'
            : 'Совет: делайте бэкап раз в неделю. При восстановлении текущие данные заменятся данными из файла.') +
        '</div>' +
      '</div>';

    var dlg = openModal(html, {
      title: isTg ? 'Бэкап ва кӯчонидани маълумот' : 'Резервная копия (бэкап)',
      width: 520
    });
    if (!dlg) return;

    var expBtn = dlg.querySelector('#yk-bk-export');
    if (expBtn) {
      expBtn.addEventListener('click', function () {
        if (!global.YK_STORE || typeof global.YK_STORE.exportBackupJSON !== 'function') return;
        var json = global.YK_STORE.exportBackupJSON();
        var blob = new Blob([json], { type: 'application/json;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        var d = new Date();
        var stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        a.href = url;
        a.download = 'sello-backup-' + stamp + '.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 500);
        toast(isTg ? 'Бэкап боргирӣ шуд!' : 'Бэкап скачан!', 'success');
      });
    }

    var impInput = dlg.querySelector('#yk-bk-import');
    if (impInput) {
      impInput.addEventListener('change', function () {
        var file = this.files && this.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          try {
            if (global.YK_STORE && typeof global.YK_STORE.importBackupJSON === 'function') {
              global.YK_STORE.importBackupJSON(String(ev.target.result || ''));
              toast(isTg ? 'Маълумот барқарор шуд!' : 'Данные восстановлены из бэкапа!', 'success');
              closeModal();
              render();
            }
          } catch (err) {
            toast((isTg ? 'Хатогии файл: ' : 'Ошибка файла: ') + (err && err.message ? err.message : ''), 'error');
          }
        };
        reader.readAsText(file, 'utf-8');
      });
    }
  }

  function openContextTip() {
    var isTg = lang() === 'tg';
    var tips = {
      pos: isTg
        ? ['Сканери USB-ро пайваст кунед — штрихкод худкор ба чек илова мешавад.', 'Тугмаи «Санҷиши сканер» барои санҷиш бе сканер аст.', 'Барои пардохт тугмаи F9-ро пахш кунед.']
        : ['Подключите USB-сканер — штрихкод сам добавится в чек.', 'Нет сканера под рукой? Нажмите «Тест сканера».', 'Чтобы быстро принять оплату — нажмите F9.'],
      products: isTg
        ? ['Нархи харид ва фурӯшро ворид кунед — сутуни «Фойда» худкор фоидаро нишон медиҳад.', 'Молҳои каммонда бо ранги норанҷӣ нишон дода мешаванд.']
        : ['Укажите закупку и продажу — колонка «Плюс» сама посчитает прибыль с каждого товара.', 'Товары, которые заканчиваются, подсвечиваются янтарным цветом.'],
      receipts: isTg
        ? ['Ҳар як чекро метавонед аз нав чоп кунед ё бозгашт кунед.', 'Ҳангоми бозгашт миқдори мол ба анбор бармегардад.']
        : ['Любой чек можно открыть, перепечатать (58/80 мм) или оформить возврат.', 'При возврате товар автоматически возвращается на остаток.'],
      reports: isTg
        ? ['Фоидаи соф аз рӯи фарқияти нархи фурӯш ва харид ҳисоб мешавад.', 'Давраро иваз кунед: Имрӯз, 7 рӯз, 30 рӯз ё Ҳамаи вақт.']
        : ['Прибыль считается честно: Продажа минус Закупка.', 'Переключайте период: Сегодня, 7 дней, 30 дней или Всё время.'],
      shift: isTg
        ? ['Дар охири рӯз блоки «Дар фоида» нишон медиҳад, ки чанд қадар фоида гирифтед.', 'Тугмаи «Пӯшидани баст» барои сверкаи нақдӣ дар хазина аст.']
        : ['В блоке «Итог смены · На сколько мы в плюсе» сразу видна чистая прибыль за день.', 'В конце дня нажмите «Закрыть смену» и сверьте наличные в кассе.'],
      settings: isTg
        ? ['Дар ин ҷо забон, асъор, маълумоти мағоза ва санҷиши сканер ҷойгиранд.', 'Барои кӯчонидан ба дигар компютер «Бэкап»-ро истифода баред.']
        : ['Здесь настраиваются язык, валюта, данные чека и проверка USB-сканера.', 'Используйте бэкап, чтобы сохранить данные или перенести их на другой ПК.']
    };
    var list = tips[state.route] || tips.pos;
    var itemsHtml = list.map(function (t) {
      return '<li style="margin-bottom:8px;line-height:1.5;color:#334155;">' + escapeHtml(t) + '</li>';
    }).join('');
    openModal(
      '<ul style="margin:0 0 16px;padding-left:20px;font-size:14.5px;">' + itemsHtml + '</ul>' +
      '<div style="display:flex;justify-content:flex-end;gap:10px;">' +
        '<button type="button" data-modal-close style="padding:9px 16px;border-radius:8px;border:1px solid #E2E8F0;background:#fff;font-weight:600;cursor:pointer;">' + escapeHtml(isTg ? 'Фаҳмо' : 'Понятно') + '</button>' +
        '<button type="button" id="yk-tip-full" style="padding:9px 16px;border-radius:8px;border:0;background:#0D9488;color:#fff;font-weight:600;cursor:pointer;">' + escapeHtml(isTg ? '!? Омӯзиши пурра' : '!? Полное обучение') + '</button>' +
      '</div>',
      { title: isTg ? '!? Кӯмаки зуд барои ин бахш' : '!? Подсказка по разделу', width: 460 }
    );
    var fullBtn = document.getElementById('yk-tip-full');
    if (fullBtn) {
      fullBtn.addEventListener('click', function () {
        closeModal();
        openHelp();
      });
    }
  }

  function renderTopbar() {
    var el = getEl('topbar');
    if (!el) return;

    var currentItem = NAV_ITEMS[0];
    for (var i = 0; i < NAV_ITEMS.length; i++) {
      if (NAV_ITEMS[i].id === state.route) {
        currentItem = NAV_ITEMS[i];
        break;
      }
    }

    var l = lang();
    var c = currency();
    var shift = getShiftSummary();
    var shiftOpen = Boolean(shift && shift.status !== 'closed' && !shift.closedAt);
    var shiftText = shiftOpen
      ? (l === 'tg' ? 'Баст кушода' : 'Смена открыта')
      : (l === 'tg' ? 'Баст пӯшида' : 'Смена закрыта');

    el.innerHTML =
      '<div class="topbar-left">' +
        '<h1 class="topbar-title">' + escapeHtml(getNavLabel(currentItem)) + '</h1>' +
        '<button type="button" class="topbar-shift-badge ' + (shiftOpen ? 'is-open' : 'is-closed') + '" id="topbar-shift-btn">' +
          '<span class="status-dot"></span>' +
          '<span>' + escapeHtml(shiftText) + '</span>' +
        '</button>' +
        '<button type="button" class="yk-topbar-help-btn" id="topbar-tip-btn" title="' + escapeHtml(l === 'tg' ? 'Кӯмак ва омӯзиш (!?)' : 'Подсказка и обучение (!?)') + '">?</button>' +
        '<button type="button" class="yk-topbar-info-btn" id="topbar-guide-btn" title="' + escapeHtml(l === 'tg' ? 'Қоидаҳои кор (!)' : 'Важная памятка (!)') + '">!</button>' +
      '</div>' +
      '<div class="topbar-right">' +
        '<div class="segmented" role="group" aria-label="Currency">' +
          '<button type="button" class="seg-btn' + (c === 'RUB' ? ' active' : '') + '" data-currency="RUB">₽ RUB</button>' +
          '<button type="button" class="seg-btn' + (c === 'TJS' ? ' active' : '') + '" data-currency="TJS">смн TJS</button>' +
        '</div>' +
        '<div class="segmented" role="group" aria-label="Language">' +
          '<button type="button" class="seg-btn' + (l === 'ru' ? ' active' : '') + '" data-lang="ru">RU</button>' +
          '<button type="button" class="seg-btn' + (l === 'tg' ? ' active' : '') + '" data-lang="tg">TG</button>' +
        '</div>' +
        '<span class="topbar-clock" id="topbar-clock">' + formatClock() + '</span>' +
      '</div>';

    var shiftBtn = getEl('topbar-shift-btn');
    if (shiftBtn) {
      shiftBtn.addEventListener('click', function () {
        navigate('shift');
      });
    }

    var tipBtn = getEl('topbar-tip-btn');
    if (tipBtn) {
      tipBtn.addEventListener('click', function () {
        openContextTip();
      });
    }

    var guideBtn = getEl('topbar-guide-btn');
    if (guideBtn) {
      guideBtn.addEventListener('click', function () {
        openHelp();
      });
    }

    var currBtns = el.querySelectorAll('[data-currency]');
    for (var j = 0; j < currBtns.length; j++) {
      currBtns[j].addEventListener('click', function () {
        setCurrency(this.getAttribute('data-currency'));
      });
    }

    var langBtns = el.querySelectorAll('[data-lang]');
    for (var k = 0; k < langBtns.length; k++) {
      langBtns[k].addEventListener('click', function () {
        setLanguage(this.getAttribute('data-lang'));
      });
    }
  }

  function renderActiveView() {
    var root = getEl('view-root');
    if (!root) return;

    root.setAttribute('data-route', state.route);
    var views = global.YK_VIEWS || {};
    var view = views[state.route];

    try {
      if (view && typeof view.render === 'function') {
        view.render(root);
        return;
      }
      if (typeof view === 'function') {
        view(root);
        return;
      }
      // Also support alternative YK_VIEWS.render<Name> naming if used
      var cap = state.route.charAt(0).toUpperCase() + state.route.slice(1);
      if (typeof views['render' + cap] === 'function') {
        views['render' + cap](root);
        return;
      }
    } catch (err) {
      if (global.console && console.error) {
        console.error('[YK_APP] Error rendering view "' + state.route + '":', err);
      }
      root.innerHTML =
        '<div class="card empty-state">' +
          '<h2>' + escapeHtml(lang() === 'tg' ? 'Хатогии кушодани саҳифа' : 'Ошибка отображения раздела') + '</h2>' +
          '<p>' + escapeHtml(err && err.message ? err.message : String(err)) + '</p>' +
        '</div>';
      return;
    }

    root.innerHTML =
      '<div class="card empty-state">' +
        '<h2>' + escapeHtml(getNavLabel(NAV_ITEMS[0])) + '</h2>' +
        '<p>' + escapeHtml(lang() === 'tg' ? 'Ин бахш бор карда мешавад...' : 'Раздел загружается...') + '</p>' +
      '</div>';
  }

  function render(opts) {
    renderSidebar();
    renderTopbar();
    renderActiveView();
    if (opts && opts.preserveModal) {
      return;
    }
  }

  function navigate(route) {
    var next = String(route || 'pos').toLowerCase();
    if (ROUTES.indexOf(next) === -1) {
      next = 'pos';
    }
    state.route = next;

    try {
      if (global.location.hash !== '#/' + next) {
        global.history.replaceState(null, '', '#/' + next);
      }
    } catch (err) {
      // ignore on restricted file:// contexts
    }

    renderSidebar();
    renderTopbar();
    renderActiveView();

    // Auto-focus POS scan input when switching to POS and no modal is open
    if (next === 'pos' && !state.modalOpen) {
      setTimeout(function () {
        focusScanInput();
      }, 40);
    }
  }

  function toast(message, type) {
    var root = getEl('toast-root');
    if (!root) return;

    var kind = type || 'info';
    if (kind !== 'success' && kind !== 'error' && kind !== 'warning' && kind !== 'info') {
      kind = 'info';
    }

    var icon = kind === 'success' ? ICONS.ok
      : kind === 'error' ? ICONS.err
      : kind === 'warning' ? ICONS.warn
      : ICONS.info;

    // Cap visible toasts at 4 to keep DOM tiny on weak PCs
    while (root.children.length >= 4) {
      root.removeChild(root.firstChild);
    }

    var el = document.createElement('div');
    el.className = 'toast toast-' + kind;
    el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    el.innerHTML =
      '<span class="toast-icon">' + icon + '</span>' +
      '<span class="toast-message">' + escapeHtml(message) + '</span>';

    function removeToast() {
      if (!el.parentNode) return;
      el.classList.add('is-leaving');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 180);
    }

    el.addEventListener('click', removeToast);
    root.appendChild(el);

    setTimeout(removeToast, kind === 'error' ? 4200 : 3000);
  }

  function openModal(html, opts) {
    var root = getEl('modal-root');
    if (!root) return;

    var options = opts || {};
    if (!state.modalOpen) {
      state.lastFocused = document.activeElement;
    }

    state.modalOpen = true;
    state.modalOptions = options;

    var widthStyle = '';
    if (options.width) {
      widthStyle = ' style="max-width:' +
        (typeof options.width === 'number' ? options.width + 'px' : escapeHtml(String(options.width))) +
        ';"';
    }

    var extraClass = options.className ? ' ' + escapeHtml(options.className) : '';
    var headerHtml = '';
    if (options.title) {
      headerHtml =
        '<div class="modal-header">' +
          '<h2 class="modal-title">' + escapeHtml(options.title) + '</h2>' +
          '<button type="button" class="btn-icon modal-close-btn" data-modal-close aria-label="' + escapeHtml(lang() === 'tg' ? 'Пӯшидан' : 'Закрыть') + '">' +
            ICONS.close +
          '</button>' +
        '</div>';
    }

    root.innerHTML =
      '<div class="modal-overlay" data-modal-overlay>' +
        '<div class="modal-dialog modal' + extraClass + '" role="dialog" aria-modal="true"' + widthStyle + '>' +
          headerHtml +
          '<div class="modal-body">' + (html || '') + '</div>' +
        '</div>' +
      '</div>';

    root.setAttribute('aria-hidden', 'false');
    root.classList.add('is-open');

    var closeOnOverlay = options.closeOnOverlay !== false;
    var overlay = root.querySelector('[data-modal-overlay]');
    if (overlay && closeOnOverlay) {
      overlay.addEventListener('mousedown', function (e) {
        if (e.target === overlay) {
          closeModal();
        }
      });
    }

    var closeBtns = root.querySelectorAll('[data-modal-close]');
    for (var i = 0; i < closeBtns.length; i++) {
      closeBtns[i].addEventListener('click', function () {
        closeModal();
      });
    }

    return root.querySelector('.modal-dialog');
  }

  function closeModal() {
    var root = getEl('modal-root');
    if (!root) return;

    var opts = state.modalOptions;
    state.modalOpen = false;
    state.modalOptions = null;

    root.innerHTML = '';
    root.setAttribute('aria-hidden', 'true');
    root.classList.remove('is-open');

    if (opts && typeof opts.onClose === 'function') {
      try {
        opts.onClose();
      } catch (err) {
        if (global.console && console.error) {
          console.error('[YK_APP] modal onClose error:', err);
        }
      }
    }

    if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
      try {
        state.lastFocused.focus();
      } catch (err) {
        // ignore
      }
    }
    state.lastFocused = null;
  }

  function printReceipt(receipt) {
    var area = getEl('receipt-print-area');
    if (!area) return;

    var s = getSettings();
    var width = Number(s.receiptWidth) === 80 ? 80 : 58;
    area.className = 'receipt-print-area width-' + width;

    var html = '';
    try {
      if (global.YK_VIEWS && typeof global.YK_VIEWS.renderReceiptHTML === 'function') {
        html = global.YK_VIEWS.renderReceiptHTML(receipt);
      } else if (global.YK_VIEWS && global.YK_VIEWS.receipts && typeof global.YK_VIEWS.receipts.renderReceiptHTML === 'function') {
        html = global.YK_VIEWS.receipts.renderReceiptHTML(receipt);
      }
    } catch (err) {
      if (global.console && console.error) {
        console.error('[YK_APP] renderReceiptHTML error:', err);
      }
    }

    if (!html && receipt) {
      var lines = '';
      var items = receipt.items || [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        lines +=
          '<div class="receipt-line">' +
            '<span>' + escapeHtml(getProductName(it) || it.name || '') + ' × ' + escapeHtml(it.qty || 1) + '</span>' +
            '<span>' + escapeHtml(formatMoney((it.price || 0) * (it.qty || 1))) + '</span>' +
          '</div>';
      }
      html =
        '<div class="receipt-paper">' +
          '<div class="receipt-header"><strong>' + escapeHtml(s.shopName || 'Sello') + '</strong></div>' +
          '<div class="receipt-meta">№ ' + escapeHtml(receipt.number || receipt.id || '') + '</div>' +
          '<hr>' +
          lines +
          '<hr>' +
          '<div class="receipt-total"><strong>' + escapeHtml(lang() === 'tg' ? 'Ҳамагӣ' : 'ИТОГО') + '</strong><strong>' + escapeHtml(formatMoney(receipt.total || 0)) + '</strong></div>' +
        '</div>';
    }

    area.innerHTML = html;

    try {
      global.print();
    } catch (err) {
      toast(lang() === 'tg' ? 'Чоп дастрас нест' : 'Печать недоступна', 'error');
    }
  }

  function focusScanInput() {
    var selector = state.modalOpen
      ? '#modal-root [data-barcode-target], #modal-root [data-scanner-input]'
      : '[data-scanner-input], #pos-scan-input, #pos-barcode-input, #pos-search-input, [data-barcode-target]';
    var input = document.querySelector(selector);
    if (input && typeof input.focus === 'function') {
      input.focus();
      if (typeof input.select === 'function') {
        try {
          input.select();
        } catch (err) {
          // ignore
        }
      }
      return true;
    }
    return false;
  }

  function openHelp() {
    var views = global.YK_VIEWS || {};
    var ob = views.onboarding;
    if (ob) {
      if (typeof ob.open === 'function') { ob.open(); return; }
      if (typeof ob.show === 'function') { ob.show(); return; }
      if (typeof ob.renderModal === 'function') { ob.renderModal(); return; }
    }
    if (typeof views.openOnboarding === 'function') {
      views.openOnboarding();
      return;
    }

    var isTg = lang() === 'tg';
    var html =
      '<div class="help-content">' +
        '<p>' + escapeHtml(isTg
          ? 'Тугмаҳои зуд барои кори тез дар хазина:'
          : 'Горячие клавиши для быстрой работы на кассе:') + '</p>' +
        '<ul class="help-list">' +
          '<li><kbd>F1</kbd> — ' + escapeHtml(isTg ? 'Кӯмак ва оғози кор' : 'Справка и быстрый старт') + '</li>' +
          '<li><kbd>F2</kbd> — ' + escapeHtml(isTg ? 'Фокус ба майдони штрихкод' : 'Фокус на поле штрихкода / поиска') + '</li>' +
          '<li><kbd>F9</kbd> — ' + escapeHtml(isTg ? 'Пардохт дар Хазина' : 'Перейти к оплате в Кассе') + '</li>' +
          '<li><kbd>Esc</kbd> — ' + escapeHtml(isTg ? 'Пӯшидани равзана' : 'Закрыть окно') + '</li>' +
        '</ul>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-primary" data-modal-close>' + escapeHtml(isTg ? 'Фаҳмо' : 'Понятно') + '</button>' +
        '</div>' +
      '</div>';

    openModal(html, {
      title: isTg ? 'Кӯмак — Sello' : 'Справка — Sello',
      width: 440
    });
  }

  function wireScanner() {
    if (!global.YK_SCANNER) return;

    if (typeof global.YK_SCANNER.subscribeStatus === 'function') {
      global.YK_SCANNER.subscribeStatus(function () {
        updateScannerStatusUI();
      });
    }

    if (typeof global.YK_SCANNER.subscribe === 'function') {
      global.YK_SCANNER.subscribe(function (code, meta) {
        handleGlobalBarcodeScan(code, meta);
      });
    }
  }

  function handleGlobalBarcodeScan(code, meta) {
    if (!code) return;

    // 1. If a modal is open and has a focused [data-barcode-target] input, fill it
    if (state.modalOpen) {
      var active = document.activeElement;
      if (active && active.hasAttribute && active.hasAttribute('data-barcode-target')) {
        active.value = code;
        try {
          active.dispatchEvent(new Event('input', { bubbles: true }));
          active.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (err) {
          // ignore
        }
        if (global.YK_SCANNER && typeof global.YK_SCANNER.playBeep === 'function') {
          global.YK_SCANNER.playBeep('ok');
        }
        return;
      }
      var targetInput = document.querySelector('#modal-root [data-barcode-target]');
      if (targetInput) {
        targetInput.value = code;
        try {
          targetInput.dispatchEvent(new Event('input', { bubbles: true }));
          targetInput.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (err) {
          // ignore
        }
        if (global.YK_SCANNER && typeof global.YK_SCANNER.playBeep === 'function') {
          global.YK_SCANNER.playBeep('ok');
        }
        return;
      }
    }

    // 2. Settings diagnostic log
    if (state.route === 'settings') {
      var sv = global.YK_VIEWS && global.YK_VIEWS.settings;
      if (sv) {
        if (typeof sv.handleBarcodeScan === 'function') {
          sv.handleBarcodeScan(code, meta);
          return;
        }
        if (typeof sv.onScan === 'function') {
          sv.onScan(code, meta);
          return;
        }
      }
      return;
    }

    // 3. POS checkout scan
    if (state.route === 'pos') {
      var pv = global.YK_VIEWS && global.YK_VIEWS.pos;
      if (pv && typeof pv.handleBarcodeScan === 'function') {
        pv.handleBarcodeScan(code, meta);
      }
    }
  }

  function wireKeyboardShortcuts() {
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (state.modalOpen) {
          e.preventDefault();
          closeModal();
        }
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        openHelp();
        return;
      }

      if (e.key === 'F2') {
        e.preventDefault();
        if (state.route !== 'pos' && !state.modalOpen) {
          navigate('pos');
        }
        setTimeout(focusScanInput, 20);
        return;
      }

      if (e.key === 'F9') {
        if (state.route === 'pos' && !state.modalOpen) {
          e.preventDefault();
          var pv = global.YK_VIEWS && global.YK_VIEWS.pos;
          if (pv) {
            if (typeof pv.openPayment === 'function') { pv.openPayment(); return; }
            if (typeof pv.openPayModal === 'function') { pv.openPayModal(); return; }
            if (typeof pv.checkout === 'function') { pv.checkout(); return; }
          }
          var payBtn = document.querySelector('#pos-pay-btn, [data-action="pos-pay"]');
          if (payBtn && !payBtn.disabled) {
            payBtn.click();
          }
        }
      }
    });
  }

  function getInitialRoute() {
    var hash = (global.location && global.location.hash) || '';
    var match = hash.match(/^#\/?([a-z]+)/i);
    if (match && ROUTES.indexOf(match[1].toLowerCase()) !== -1) {
      return match[1].toLowerCase();
    }
    return 'pos';
  }

  function startClock() {
    if (state.clockTimer) {
      global.clearInterval(state.clockTimer);
    }
    state.clockTimer = global.setInterval(function () {
      var el = getEl('topbar-clock');
      if (el) el.textContent = formatClock();
    }, 30000);
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;

    // Sync document language with saved preference
    document.documentElement.lang = lang();

    state.route = getInitialRoute();

    render();
    wireScanner();
    wireKeyboardShortcuts();
    startClock();

    // Auto-open onboarding on very first launch
    var s = getSettings();
    if (!s.onboardingDone && s.onboardingCompleted !== true) {
      var ob = global.YK_VIEWS && global.YK_VIEWS.onboarding;
      if (ob && (typeof ob.open === 'function' || typeof ob.show === 'function')) {
        setTimeout(function () {
          openHelp();
        }, 120);
      }
    }
  }

  var api = {
    t: t,
    lang: lang,
    currency: currency,
    setLanguage: setLanguage,
    setCurrency: setCurrency,
    navigate: navigate,
    render: render,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    getProductName: getProductName,
    formatMoney: formatMoney,
    formatSecondary: formatSecondary,
    printReceipt: printReceipt,
    escapeHtml: escapeHtml,
    focusScanInput: focusScanInput,
    openHelp: openHelp,
    getRoute: function () { return state.route; },
    isModalOpen: function () { return state.modalOpen; },
    init: init
  };

  global.YK_APP = api;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : this);
