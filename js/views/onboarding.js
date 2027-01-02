/* ==========================================================================
   «Sello» / «Sello» — Onboarding Welcome Modal
   Exposes:
     window.YK_VIEWS.onboarding.open()
     window.YK_VIEWS.onboarding.shouldShow()
   ========================================================================== */
(function () {
  'use strict';

  window.YK_VIEWS = window.YK_VIEWS || {};

  var STORAGE_KEY = 'yk_hide_onboarding';

  function getApp() { return window.YK_APP || {}; }
  function getStore() { return window.YK_STORE || {}; }

  function getLang() {
    var app = getApp();
    if (typeof app.lang === 'function') return app.lang() || 'ru';
    var store = getStore();
    var settings = (typeof store.getSettings === 'function') ? (store.getSettings() || {}) : {};
    return settings.lang || 'ru';
  }

  function tr(key, ruFallback, tgFallback) {
    var app = getApp();
    if (typeof app.t === 'function') {
      var res = app.t(key);
      if (res && res !== key) return res;
    }
    return (getLang() === 'tg') ? (tgFallback || ruFallback) : ruFallback;
  }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function shouldShow() {
    try {
      if (window.localStorage && localStorage.getItem(STORAGE_KEY) === '1') {
        return false;
      }
    } catch (_) { /* ignore storage restrictions */ }

    var store = getStore();
    if (typeof store.getSettings === 'function') {
      var s = store.getSettings() || {};
      if (s.hideOnboarding === true || s.onboardingDone === true) {
        return false;
      }
    }
    return true;
  }

  function savePreference(hideNextTime) {
    try {
      if (window.localStorage) {
        if (hideNextTime) localStorage.setItem(STORAGE_KEY, '1');
        else localStorage.removeItem(STORAGE_KEY);
      }
    } catch (_) { /* ignore storage restrictions */ }

    var store = getStore();
    if (typeof store.updateSettings === 'function') {
      store.updateSettings({ hideOnboarding: !!hideNextTime, onboardingDone: !!hideNextTime });
    } else if (typeof store.saveSettings === 'function' && typeof store.getSettings === 'function') {
      var next = Object.assign({}, store.getSettings() || {}, {
        hideOnboarding: !!hideNextTime,
        onboardingDone: !!hideNextTime
      });
      store.saveSettings(next);
    }
  }

  function navigateToSettings() {
    var app = getApp();
    if (typeof app.navigate === 'function') {
      app.navigate('settings');
      return;
    }
    if (typeof app.setView === 'function') {
      app.setView('settings');
      return;
    }
    var btn = document.querySelector('[data-view="settings"], [data-tab="settings"], [data-nav="settings"]');
    if (btn) btn.click();
  }

  function injectStyles() {
    if (document.getElementById('yk-onboarding-styles')) return;
    var style = document.createElement('style');
    style.id = 'yk-onboarding-styles';
    style.textContent = [
      '.yk-onb{display:flex;flex-direction:column;gap:20px;padding:4px 2px;}',
      '.yk-onb-head{display:flex;align-items:center;gap:14px;}',
      '.yk-onb-logo{width:52px;height:52px;border-radius:15px;background:var(--yk-primary,#0f766e);color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 6px 16px rgba(15,118,110,.25);}',
      '.yk-onb-title{margin:0;font-size:23px;font-weight:800;color:var(--yk-text,#0f172a);letter-spacing:-.02em;line-height:1.15;}',
      '.yk-onb-subtitle{margin:4px 0 0;font-size:14.5px;color:var(--yk-muted,#475569);line-height:1.4;}',
      '.yk-onb-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}',
      '@media(max-width:600px){.yk-onb-steps{grid-template-columns:1fr;}}',
      '.yk-onb-step{background:var(--yk-bg-soft,#f8fafc);border:1px solid var(--yk-border,#e2e8f0);border-radius:14px;padding:16px 14px;display:flex;flex-direction:column;gap:10px;}',
      '.yk-onb-step-top{display:flex;align-items:center;justify-content:space-between;}',
      '.yk-onb-num{width:26px;height:26px;border-radius:999px;background:var(--yk-primary,#0f766e);color:#fff;font-size:13px;font-weight:800;display:flex;align-items:center;justify-content:center;}',
      '.yk-onb-icon{color:var(--yk-primary,#0f766e);display:flex;align-items:center;}',
      '.yk-onb-step-title{font-size:14.5px;font-weight:700;color:var(--yk-text,#0f172a);line-height:1.3;}',
      '.yk-onb-step-desc{font-size:12.5px;color:var(--yk-muted,#64748b);line-height:1.4;}',
      '.yk-onb-check{display:inline-flex;align-items:center;gap:9px;font-size:13.5px;font-weight:500;color:var(--yk-text-secondary,#334155);cursor:pointer;user-select:none;}',
      '.yk-onb-check input{width:17px;height:17px;accent-color:var(--yk-primary,#0f766e);cursor:pointer;}',
      '.yk-onb-actions{display:flex;gap:10px;align-items:center;}',
      '@media(max-width:480px){.yk-onb-actions{flex-direction:column-reverse;align-items:stretch;}}',
      '.yk-onb-btn-main{flex:1.4;border:0;border-radius:12px;background:var(--yk-primary,#0f766e);color:#fff;font-size:16px;font-weight:800;padding:14px 20px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 4px 12px rgba(15,118,110,.25);transition:background .15s;}',
      '.yk-onb-btn-main:hover{background:#0d655e;}',
      '.yk-onb-btn-sec{flex:1;border:1px solid var(--yk-border,#cbd5e1);border-radius:12px;background:#fff;color:var(--yk-text,#0f172a);font-size:14.5px;font-weight:700;padding:14px 16px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;transition:all .15s;}',
      '.yk-onb-btn-sec:hover{background:#f8fafc;border-color:var(--yk-primary,#0f766e);color:var(--yk-primary,#0f766e);}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function open() {
    var app = getApp();
    if (typeof app.openModal !== 'function') return;
    injectStyles();

    var iconBrand = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v6H4z"/><path d="M6 10v10h12V10"/><path d="M9 14h6"/><path d="M9 17h4"/></svg>';
    var iconScanner = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="17" y1="8" x2="17" y2="16"/></svg>';
    var iconCart = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>';
    var iconReceipt = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1-2-1z"/><line x1="8" y1="8" x2="16" y2="8"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/></svg>';

    var alreadyHidden = !shouldShow();

    var html = [
      '<div class="yk-onb" id="yk-onb-root">',
      '  <div class="yk-onb-head">',
      '    <div class="yk-onb-logo" aria-hidden="true">' + iconBrand + '</div>',
      '    <div>',
      '      <h2 class="yk-onb-title">' + escapeHTML(tr('onb.title', 'Добро пожаловать в Sello', 'Хуш омадед ба Sello')) + '</h2>',
      '      <p class="yk-onb-subtitle">' + escapeHTML(tr('onb.subtitle', 'Простая и быстрая касса для магазина: сканируйте товары, считайте сдачу и печатайте чеки без лишних настроек.', 'Хазинаи содда ва зуд барои мағоза: молҳоро скан кунед, бақияро ҳисоб кунед ва чекро бе танзимоти зиёдатӣ чоп кунед.')) + '</p>',
      '    </div>',
      '  </div>',

      '  <div class="yk-onb-steps">',
      '    <div class="yk-onb-step">',
      '      <div class="yk-onb-step-top">',
      '        <span class="yk-onb-num">1</span>',
      '        <span class="yk-onb-icon">' + iconScanner + '</span>',
      '      </div>',
      '      <div class="yk-onb-step-title">' + escapeHTML(tr('onb.step1_title', 'Подключите USB-сканер', 'Сканери USB-ро пайваст кунед')) + '</div>',
      '      <div class="yk-onb-step-desc">' + escapeHTML(tr('onb.step1_desc', 'Работает сразу, без драйверов. Просто вставьте сканер в USB-порт.', 'Дарҳол кор мекунад, бе драйвер. Сканерро ба USB пайваст кунед.')) + '</div>',
      '    </div>',

      '    <div class="yk-onb-step">',
      '      <div class="yk-onb-step-top">',
      '        <span class="yk-onb-num">2</span>',
      '        <span class="yk-onb-icon">' + iconCart + '</span>',
      '      </div>',
      '      <div class="yk-onb-step-title">' + escapeHTML(tr('onb.step2_title', 'Добавьте товары в чек', 'Молҳоро ба чек илова кунед')) + '</div>',
      '      <div class="yk-onb-step-desc">' + escapeHTML(tr('onb.step2_desc', 'Отсканируйте товар или просто нажмите на карточку в каталоге.', 'Молро скан кунед ё ба корти мол дар каталог пахш кунед.')) + '</div>',
      '    </div>',

      '    <div class="yk-onb-step">',
      '      <div class="yk-onb-step-top">',
      '        <span class="yk-onb-num">3</span>',
      '        <span class="yk-onb-icon">' + iconReceipt + '</span>',
      '      </div>',
      '      <div class="yk-onb-step-title">' + escapeHTML(tr('onb.step3_title', 'Примите оплату и чек', 'Пардохт ва чекро қабул кунед')) + '</div>',
      '      <div class="yk-onb-step-desc">' + escapeHTML(tr('onb.step3_desc', 'Выберите наличные, карту или перевод — касса сама посчитает сдачу и откроет чек.', 'Нақд, корт ё интиқолро интихоб кунед — хазина худаш бақияро ҳисоб мекунад ва чекро мекушояд.')) + '</div>',
      '    </div>',
      '  </div>',

      '  <label class="yk-onb-check">',
      '    <input type="checkbox" id="yk-onb-dont-show"' + (alreadyHidden ? ' checked' : '') + '>',
      '    <span>' + escapeHTML(tr('onb.dont_show', 'Не показывать при следующем запуске', 'Ҳангоми кушодани навбатӣ нишон надиҳед')) + '</span>',
      '  </label>',

      '  <div class="yk-onb-actions">',
      '    <button type="button" class="yk-onb-btn-sec" id="yk-onb-test-scanner">',
      '      <span>' + escapeHTML(tr('onb.test_scanner', 'Проверить сканер', 'Санҷиши сканер')) + '</span>',
      '    </button>',
      '    <button type="button" class="yk-onb-btn-main" id="yk-onb-start">',
      '      <span>' + escapeHTML(tr('onb.start', 'Начать работу', 'Оғози кор')) + '</span>',
      '    </button>',
      '  </div>',
      '</div>'
    ].join('\n');

    app.openModal(html, { width: '640px', className: 'yk-onboarding-modal' });

    var checkbox = document.getElementById('yk-onb-dont-show');
    var startBtn = document.getElementById('yk-onb-start');
    var testBtn = document.getElementById('yk-onb-test-scanner');

    if (startBtn) {
      startBtn.focus();
      startBtn.addEventListener('click', function () {
        savePreference(checkbox ? checkbox.checked : false);
        if (typeof app.closeModal === 'function') app.closeModal();
        var search = document.getElementById('yk-pos-search');
        if (search) setTimeout(function () { search.focus(); }, 40);
      });
    }

    if (testBtn) {
      testBtn.addEventListener('click', function () {
        savePreference(checkbox ? checkbox.checked : false);
        if (typeof app.closeModal === 'function') app.closeModal();
        navigateToSettings();
      });
    }
  }

  window.YK_VIEWS.onboarding = {
    open: open,
    shouldShow: shouldShow,
    markHidden: savePreference
  };
})();
