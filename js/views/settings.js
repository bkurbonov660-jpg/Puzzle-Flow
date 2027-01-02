/* ==========================================================================
   Sello / Sello — Settings View
   Grouped cards: Language & Currency (+ live rate preview), Store info for
   receipts, USB Scanner test bench & history log, Convenience & Sound,
   and Backup / Restore / CSV Export / Demo Reset.
   ========================================================================== */
(function () {
  'use strict';

  window.YK_VIEWS = window.YK_VIEWS || {};

  var scanHistoryLocal = [];
  var lastScanUnsub = null;

  function injectStyles() {
    if (document.getElementById('yk-settings-styles')) return;
    var style = document.createElement('style');
    style.id = 'yk-settings-styles';
    style.textContent = [
      '.yk-set-wrap { display: flex; flex-direction: column; gap: 20px; max-width: 980px; margin: 0 auto; }',
      '.yk-set-header h1 { margin: 0; font-size: var(--text-xl, 22px); font-weight: 700; color: var(--color-text, #0F172A); }',
      '.yk-set-header p { margin: 4px 0 0; font-size: var(--text-sm, 14px); color: var(--color-text-muted, #64748B); }',

      '.yk-set-card { background: var(--color-surface, #fff); border: 1px solid var(--color-border, #E2E8F0); border-radius: var(--radius-lg, 12px); padding: 22px; display: flex; flex-direction: column; gap: 18px; }',
      '.yk-set-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid var(--color-border-subtle, #F1F5F9); padding-bottom: 12px; }',
      '.yk-set-card-title { margin: 0; font-size: var(--text-lg, 18px); font-weight: 700; color: var(--color-text, #0F172A); display: flex; align-items: center; gap: 10px; }',
      '.yk-set-card-icon { width: 32px; height: 32px; border-radius: 8px; background: var(--color-brand-soft, #ECFDF5); color: var(--color-brand, #0F766E); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }',

      '.yk-set-label { display: block; font-size: var(--text-sm, 14px); font-weight: 600; color: var(--color-text, #0F172A); margin-bottom: 8px; }',
      '.yk-set-sublabel { font-size: var(--text-xs, 12px); color: var(--color-text-muted, #64748B); margin-top: 4px; }',

      '.yk-set-toggle-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }',
      '@media (max-width: 560px) { .yk-set-toggle-grid { grid-template-columns: 1fr; } }',
      '.yk-set-toggle-card { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 16px; border: 2px solid var(--color-border, #E2E8F0); border-radius: var(--radius-md, 8px); background: var(--color-surface, #fff); cursor: pointer; text-align: left; font-family: inherit; transition: border-color 120ms ease, background 120ms ease; }',
      '.yk-set-toggle-card:hover { background: var(--color-surface-alt, #F8FAFC); border-color: var(--color-border-strong, #CBD5E1); }',
      '.yk-set-toggle-card.is-active { border-color: var(--color-brand, #0F766E); background: var(--color-brand-soft, #ECFDF5); }',
      '.yk-set-toggle-main { font-size: var(--text-md, 16px); font-weight: 700; color: var(--color-text, #0F172A); }',
      '.yk-set-toggle-desc { font-size: var(--text-xs, 12px); color: var(--color-text-muted, #64748B); margin-top: 2px; }',
      '.yk-set-toggle-check { width: 22px; height: 22px; border-radius: 999px; border: 2px solid var(--color-border-strong, #CBD5E1); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }',
      '.yk-set-toggle-card.is-active .yk-set-toggle-check { background: var(--color-brand, #0F766E); border-color: var(--color-brand, #0F766E); color: #FFFFFF; }',

      '.yk-set-rate-box { background: var(--color-surface-alt, #F8FAFC); border: 1px solid var(--color-border, #E2E8F0); border-radius: var(--radius-md, 8px); padding: 14px 16px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; }',
      '.yk-set-rate-eq { display: inline-flex; align-items: center; gap: 10px; font-size: var(--text-md, 16px); font-weight: 600; color: var(--color-text, #0F172A); }',
      '.yk-set-rate-input { width: 104px; height: 42px; padding: 0 12px; border: 1px solid var(--color-border-strong, #CBD5E1); border-radius: var(--radius-md, 8px); font-family: inherit; font-size: var(--text-md, 16px); font-weight: 700; text-align: center; color: var(--color-text, #0F172A); background: #FFFFFF; font-variant-numeric: tabular-nums; }',
      '.yk-set-rate-input:focus { outline: none; border-color: var(--color-brand, #0F766E); box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.14); }',
      '.yk-set-rate-preview { font-size: var(--text-sm, 14px); color: var(--color-brand-text, #065F46); background: var(--color-brand-soft, #ECFDF5); border: 1px solid var(--color-brand-border, #A7F3D0); padding: 8px 12px; border-radius: var(--radius-sm, 6px); font-weight: 600; font-variant-numeric: tabular-nums; }',

      '.yk-set-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }',
      '@media (max-width: 640px) { .yk-set-form-grid { grid-template-columns: 1fr; } }',
      '.yk-set-field.full { grid-column: 1 / -1; }',
      '.yk-set-input, .yk-set-textarea { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid var(--color-border-strong, #CBD5E1); border-radius: var(--radius-md, 8px); font-family: inherit; font-size: var(--text-sm, 14px); color: var(--color-text, #0F172A); background: #FFFFFF; }',
      '.yk-set-input { height: 42px; }',
      '.yk-set-textarea { min-height: 70px; resize: vertical; }',
      '.yk-set-input:focus, .yk-set-textarea:focus { outline: none; border-color: var(--color-brand, #0F766E); box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.14); }',

      '.yk-set-seg { display: inline-flex; border: 1px solid var(--color-border-strong, #CBD5E1); border-radius: var(--radius-md, 8px); overflow: hidden; }',
      '.yk-set-seg button { border: none; background: #FFFFFF; color: var(--color-text-secondary, #475569); padding: 9px 18px; font-family: inherit; font-size: var(--text-sm, 14px); font-weight: 600; cursor: pointer; }',
      '.yk-set-seg button.is-active { background: var(--color-brand, #0F766E); color: #FFFFFF; }',

      '.yk-set-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 42px; padding: 0 18px; border-radius: var(--radius-md, 8px); font-family: inherit; font-size: var(--text-sm, 14px); font-weight: 600; cursor: pointer; border: 1px solid transparent; transition: background 120ms ease; }',
      '.yk-set-btn-primary { background: var(--color-brand, #0F766E); color: #FFFFFF; }',
      '.yk-set-btn-primary:hover { background: var(--color-brand-hover, #0D645D); }',
      '.yk-set-btn-secondary { background: #FFFFFF; color: var(--color-text, #0F172A); border-color: var(--color-border-strong, #CBD5E1); }',
      '.yk-set-btn-secondary:hover { background: var(--color-surface-hover, #F1F5F9); }',
      '.yk-set-btn-danger { background: #FFFFFF; color: var(--color-danger-text, #991B1B); border-color: #FCA5A5; }',
      '.yk-set-btn-danger:hover { background: var(--color-danger-soft, #FEF2F2); }',

      '.yk-set-scan-badge { display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px; border-radius: 999px; font-size: var(--text-xs, 12px); font-weight: 700; background: var(--color-success-soft, #F0FDF4); color: var(--color-success-text, #166534); border: 1px solid #BBF7D0; }',
      '.yk-set-scan-badge-dot { width: 8px; height: 8px; border-radius: 999px; background: var(--color-success, #16A34A); }',
      '.yk-set-scan-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }',
      '.yk-set-scan-input { flex: 1 1 240px; height: 44px; padding: 0 14px; border: 2px dashed var(--color-border-strong, #CBD5E1); border-radius: var(--radius-md, 8px); font-family: var(--font-mono, monospace); font-size: var(--text-md, 16px); color: var(--color-text, #0F172A); background: var(--color-surface-alt, #F8FAFC); }',
      '.yk-set-scan-input:focus { outline: none; border-style: solid; border-color: var(--color-brand, #0F766E); background: #FFFFFF; }',
      '.yk-set-scan-log { border: 1px solid var(--color-border, #E2E8F0); border-radius: var(--radius-md, 8px); overflow: hidden; }',
      '.yk-set-scan-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border-bottom: 1px solid var(--color-border-subtle, #F1F5F9); font-size: var(--text-sm, 14px); }',
      '.yk-set-scan-item:last-child { border-bottom: none; }',
      '.yk-set-scan-code { font-family: var(--font-mono, monospace); font-weight: 700; color: var(--color-text, #0F172A); }',
      '.yk-set-src { display: inline-flex; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }',
      '.yk-set-src.usb { background: var(--color-info-soft, #EFF6FF); color: var(--color-info-text, #1E40AF); }',
      '.yk-set-src.test { background: var(--color-warning-soft, #FFFBEB); color: var(--color-warning-text, #92400E); }',
      '.yk-set-src.manual { background: var(--color-surface-hover, #F1F5F9); color: var(--color-text-secondary, #475569); }',

      '.yk-set-switch-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid var(--color-border-subtle, #F1F5F9); }',
      '.yk-set-switch-row:last-child { border-bottom: none; }',
      '.yk-set-switch { position: relative; display: inline-block; width: 48px; height: 26px; flex-shrink: 0; }',
      '.yk-set-switch input { opacity: 0; width: 0; height: 0; }',
      '.yk-set-slider { position: absolute; cursor: pointer; inset: 0; background: #CBD5E1; border-radius: 999px; transition: background 140ms ease; }',
      '.yk-set-slider:before { content: ""; position: absolute; height: 20px; width: 20px; left: 3px; bottom: 3px; background: #FFFFFF; border-radius: 999px; transition: transform 140ms ease; }',
      '.yk-set-switch input:checked + .yk-set-slider { background: var(--color-brand, #0F766E); }',
      '.yk-set-switch input:checked + .yk-set-slider:before { transform: translateX(22px); }',

      '.yk-set-backup-grid { display: flex; flex-wrap: wrap; gap: 10px; }',
      '.yk-set-empty { padding: 18px 14px; text-align: center; color: var(--color-text-muted, #64748B); font-size: var(--text-sm, 14px); }'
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

  function getSettings() {
    var store = window.YK_STORE;
    if (store && typeof store.getSettings === 'function') return store.getSettings() || {};
    if (store && typeof store.getState === 'function') {
      var st = store.getState();
      return (st && st.settings) || {};
    }
    return {};
  }

  function updateSettings(patch, app) {
    var store = window.YK_STORE;
    if (store && typeof store.updateSettings === 'function') {
      store.updateSettings(patch);
    } else if (store && typeof store.saveSettings === 'function') {
      store.saveSettings(Object.assign({}, getSettings(), patch));
    } else if (store && typeof store.getState === 'function') {
      var st = store.getState();
      st.settings = Object.assign({}, st.settings || {}, patch);
      if (typeof store.save === 'function') store.save();
    }
    if (app) {
      if (patch.lang != null) app.lang = patch.lang;
      if (patch.currency != null) app.currency = patch.currency;
    }
  }

  function getLang(app) {
    var s = getSettings();
    return (app && app.lang) || s.lang || 'ru';
  }

  function tr(app, ru, tj) {
    return getLang(app) === 'tj' ? tj : ru;
  }

  function toast(app, msg, type) {
    if (app && typeof app.toast === 'function') app.toast(msg, type || 'success');
  }

  function getScanLog() {
    var scanner = window.YK_SCANNER;
    if (scanner && typeof scanner.getHistory === 'function') {
      var h = scanner.getHistory();
      if (Array.isArray(h) && h.length) return h;
    }
    if (scanner && Array.isArray(scanner.history) && scanner.history.length) {
      return scanner.history;
    }
    return scanHistoryLocal;
  }

  function pushLocalScan(code, source) {
    scanHistoryLocal.unshift({
      code: code,
      source: source || 'test',
      time: new Date().toISOString()
    });
    if (scanHistoryLocal.length > 15) scanHistoryLocal.length = 15;
  }

  function formatTime(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function formatRatePreview(rate) {
    var r = Number(rate) || 9;
    if (r <= 0) r = 9;
    var rubToTjs = (100 / r).toFixed(2).replace('.', ',');
    var tjsToRub = (10 * r).toFixed(2).replace('.', ',');
    return '100 ₽ = ' + rubToTjs + ' смн  ·  10 смн = ' + tjsToRub + ' ₽';
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  function exportJsonBackup(app) {
    var store = window.YK_STORE;
    var payload = null;
    if (store && typeof store.exportBackup === 'function') {
      payload = store.exportBackup();
    } else if (store && typeof store.exportJSON === 'function') {
      payload = store.exportJSON();
    } else if (store && typeof store.getState === 'function') {
      payload = store.getState();
    } else {
      payload = { settings: getSettings() };
    }
    var json = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
    var stamp = new Date().toISOString().slice(0, 10);
    downloadFile('yasnaya-kassa-backup-' + stamp + '.json', json, 'application/json;charset=utf-8');
    toast(app, tr(app, 'Резервная копия JSON сохранена', 'Нусхаи эҳтиётии JSON захира шуд'), 'success');
  }

  function exportProductsCsv(app) {
    var store = window.YK_STORE;
    var products = [];
    if (store && typeof store.getProducts === 'function') products = store.getProducts() || [];
    else if (store && typeof store.getState === 'function') products = (store.getState() || {}).products || [];

    var headers = ['ID', 'Barcode', 'Name RU', 'Name TJ', 'Category', 'Price', 'Cost', 'Stock', 'Unit'];
    var rows = [headers.join(';')];
    products.forEach(function (p) {
      var cells = [
        p.id || '',
        p.barcode || '',
        p.nameRu || p.name || '',
        p.nameTj || '',
        p.category || '',
        p.price != null ? p.price : '',
        p.cost != null ? p.cost : '',
        p.stock != null ? p.stock : '',
        p.unit || ''
      ].map(function (val) {
        var s = String(val).replace(/"/g, '""');
        return '"' + s + '"';
      });
      rows.push(cells.join(';'));
    });

    var stamp = new Date().toISOString().slice(0, 10);
    // UTF-8 BOM for clean Excel opening
    downloadFile('yasnaya-kassa-products-' + stamp + '.csv', '\uFEFF' + rows.join('\r\n'), 'text/csv;charset=utf-8');
    toast(app, tr(app, 'Список товаров экспортирован в CSV', 'Рӯйхати молҳо ба CSV содир шуд'), 'success');
  }

  function pickDemoBarcode() {
    var store = window.YK_STORE;
    var products = [];
    if (store && typeof store.getProducts === 'function') products = store.getProducts() || [];
    else if (store && typeof store.getState === 'function') products = (store.getState() || {}).products || [];
    for (var i = 0; i < products.length; i++) {
      if (products[i] && products[i].barcode) return String(products[i].barcode);
    }
    return '4607004891234';
  }

  function renderScanLogHtml(app) {
    var log = getScanLog();
    if (!log.length) {
      return '<div class="yk-set-empty">' + escapeHtml(tr(app, 'Сканирований пока не было', 'Ҳанӯз скан нашудааст')) + '</div>';
    }
    return log.slice(0, 8).map(function (entry) {
      var src = String(entry.source || 'usb').toLowerCase();
      var srcLabel = src === 'test' ? tr(app, 'Тест', 'Санҷиш') : (src === 'manual' ? tr(app, 'Вручную', 'Дастӣ') : 'USB');
      var srcCls = src === 'test' ? 'test' : (src === 'manual' ? 'manual' : 'usb');
      return (
        '<div class="yk-set-scan-item">' +
          '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
            '<span class="yk-set-scan-code">' + escapeHtml(entry.code || entry.barcode || '—') + '</span>' +
            '<span class="yk-set-src ' + srcCls + '">' + escapeHtml(srcLabel) + '</span>' +
          '</div>' +
          '<span style="font-size:12px;color:var(--color-text-muted,#64748B);white-space:nowrap;">' + escapeHtml(formatTime(entry.time || entry.timestamp)) + '</span>' +
        '</div>'
      );
    }).join('');
  }

  function render(container, appArg) {
    injectStyles();
    var app = getApp(appArg);
    var s = getSettings();
    var lang = s.lang || (app && app.lang) || 'ru';
    var currency = s.currency || (app && app.currency) || 'RUB';
    var rate = Number(s.exchangeRate != null ? s.exchangeRate : (s.rate || 9.0));
    if (!rate || rate <= 0) rate = 9.0;
    var receiptWidth = Number(s.receiptWidth) === 80 ? 80 : 58;
    var soundEnabled = s.soundEnabled !== false;
    var showWelcome = s.showWelcomeOnStart !== false && s.showOnboarding !== false;

    container.innerHTML = [
      '<div class="yk-set-wrap">',
      '  <div class="yk-set-header">',
      '    <h1>' + escapeHtml(tr(app, 'Настройки', 'Танзимот')) + '</h1>',
      '    <p>' + escapeHtml(tr(app, 'Язык, валюта, реквизиты чека, проверка USB-сканера и резервные копии', 'Забон, асъор, маълумоти чек, санҷиши USB-сканер ва нусхаҳои эҳтиётӣ')) + '</p>',
      '  </div>',

      /* 1. Language & Currency */
      '  <section class="yk-set-card">',
      '    <div class="yk-set-card-head">',
      '      <h2 class="yk-set-card-title">',
      '        <span class="yk-set-card-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg></span>',
      '        ' + escapeHtml(tr(app, 'Язык и валюта', 'Забон ва асъор')),
      '      </h2>',
      '    </div>',

      '    <div>',
      '      <div class="yk-set-label">' + escapeHtml(tr(app, 'Язык интерфейса', 'Забони интерфейс')) + '</div>',
      '      <div class="yk-set-toggle-grid">',
      '        <button type="button" class="yk-set-toggle-card ' + (lang === 'ru' ? 'is-active' : '') + '" data-lang="ru">',
      '          <div><div class="yk-set-toggle-main">Русский</div><div class="yk-set-toggle-desc">Sello</div></div>',
      '          <span class="yk-set-toggle-check">' + (lang === 'ru' ? '✓' : '') + '</span>',
      '        </button>',
      '        <button type="button" class="yk-set-toggle-card ' + (lang === 'tj' ? 'is-active' : '') + '" data-lang="tj">',
      '          <div><div class="yk-set-toggle-main">Тоҷикӣ</div><div class="yk-set-toggle-desc">Sello</div></div>',
      '          <span class="yk-set-toggle-check">' + (lang === 'tj' ? '✓' : '') + '</span>',
      '        </button>',
      '      </div>',
      '    </div>',

      '    <div>',
      '      <div class="yk-set-label">' + escapeHtml(tr(app, 'Основная валюта', 'Асъори асосӣ')) + '</div>',
      '      <div class="yk-set-toggle-grid">',
      '        <button type="button" class="yk-set-toggle-card ' + (currency === 'RUB' ? 'is-active' : '') + '" data-currency="RUB">',
      '          <div><div class="yk-set-toggle-main">RUB (₽)</div><div class="yk-set-toggle-desc">' + escapeHtml(tr(app, 'Российский рубль', 'Рубли русӣ')) + '</div></div>',
      '          <span class="yk-set-toggle-check">' + (currency === 'RUB' ? '✓' : '') + '</span>',
      '        </button>',
      '        <button type="button" class="yk-set-toggle-card ' + (currency === 'TJS' ? 'is-active' : '') + '" data-currency="TJS">',
      '          <div><div class="yk-set-toggle-main">TJS (смн)</div><div class="yk-set-toggle-desc">' + escapeHtml(tr(app, 'Таджикский сомони', 'Сомонии тоҷикӣ')) + '</div></div>',
      '          <span class="yk-set-toggle-check">' + (currency === 'TJS' ? '✓' : '') + '</span>',
      '        </button>',
      '      </div>',
      '    </div>',

      '    <div class="yk-set-rate-box">',
      '      <div class="yk-set-rate-eq">',
      '        <span>1 смн =</span>',
      '        <input type="number" step="0.01" min="0.01" id="yk-set-rate" class="yk-set-rate-input" value="' + rate.toFixed(2) + '" />',
      '        <span>₽</span>',
      '      </div>',
      '      <div class="yk-set-rate-preview" id="yk-set-rate-preview">' + escapeHtml(formatRatePreview(rate)) + '</div>',
      '    </div>',
      '  </section>',

      /* 2. Store Info */
      '  <section class="yk-set-card">',
      '    <div class="yk-set-card-head">',
      '      <h2 class="yk-set-card-title">',
      '        <span class="yk-set-card-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg></span>',
      '        ' + escapeHtml(tr(app, 'Данные магазина (для чека)', 'Маълумоти мағоза (барои чек)')),
      '      </h2>',
      '    </div>',
      '    <form id="yk-set-store-form">',
      '      <div class="yk-set-form-grid">',
      '        <div class="yk-set-field">',
      '          <label class="yk-set-label" for="yk-set-store-name">' + escapeHtml(tr(app, 'Название магазина', 'Номи мағоза')) + '</label>',
      '          <input id="yk-set-store-name" class="yk-set-input" type="text" value="' + escapeHtml(s.storeName || s.shopName || 'Sello') + '" />',
      '        </div>',
      '        <div class="yk-set-field">',
      '          <label class="yk-set-label" for="yk-set-store-phone">' + escapeHtml(tr(app, 'Телефон', 'Телефон')) + '</label>',
      '          <input id="yk-set-store-phone" class="yk-set-input" type="text" value="' + escapeHtml(s.storePhone || s.phone || '') + '" placeholder="+7 / +992 ..." />',
      '        </div>',
      '        <div class="yk-set-field full">',
      '          <label class="yk-set-label" for="yk-set-store-addr">' + escapeHtml(tr(app, 'Адрес', 'Суроға')) + '</label>',
      '          <input id="yk-set-store-addr" class="yk-set-input" type="text" value="' + escapeHtml(s.storeAddress || s.address || '') + '" />',
      '        </div>',
      '        <div class="yk-set-field full">',
      '          <label class="yk-set-label" for="yk-set-store-footer">' + escapeHtml(tr(app, 'Текст внизу чека', 'Матни поёни чек')) + '</label>',
      '          <textarea id="yk-set-store-footer" class="yk-set-textarea">' + escapeHtml(s.receiptFooter || s.footerText || tr(app, 'Спасибо за покупку!', 'Ташаккур барои харид!')) + '</textarea>',
      '        </div>',
      '        <div class="yk-set-field full" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">',
      '          <div>',
      '            <div class="yk-set-label" style="margin-bottom:6px;">' + escapeHtml(tr(app, 'Ширина чековой ленты', 'Бари лентаи чек')) + '</div>',
      '            <div class="yk-set-seg">',
      '              <button type="button" data-width="58" class="' + (receiptWidth === 58 ? 'is-active' : '') + '">58 мм</button>',
      '              <button type="button" data-width="80" class="' + (receiptWidth === 80 ? 'is-active' : '') + '">80 мм</button>',
      '            </div>',
      '          </div>',
      '          <button type="submit" class="yk-set-btn yk-set-btn-primary">' + escapeHtml(tr(app, 'Сохранить реквизиты', 'Захираи маълумот')) + '</button>',
      '        </div>',
      '      </div>',
      '    </form>',
      '  </section>',

      /* 3. USB Scanner Check */
      '  <section class="yk-set-card">',
      '    <div class="yk-set-card-head">',
      '      <h2 class="yk-set-card-title">',
      '        <span class="yk-set-card-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg></span>',
      '        ' + escapeHtml(tr(app, 'Проверка USB-сканера', 'Санҷиши USB-сканер')),
      '      </h2>',
      '      <span class="yk-set-scan-badge"><span class="yk-set-scan-badge-dot"></span>' + escapeHtml(tr(app, 'Сканер готов к проверке', 'Сканер ба санҷиш омода аст')) + '</span>',
      '    </div>',
      '    <p style="margin:0;font-size:14px;color:var(--color-text-secondary,#475569);">' + escapeHtml(tr(app, 'Подключите сканер в USB и отсканируйте любой товар — код появится ниже.', 'Сканерро ба USB пайваст кунед ва дилхоҳ молро скан кунед — код дар поён пайдо мешавад.')) + '</p>',
      '    <div class="yk-set-scan-row">',
      '      <input type="text" id="yk-set-scan-input" class="yk-set-scan-input" placeholder="' + escapeHtml(tr(app, 'Нажмите сюда и отсканируйте штрихкод...', 'Ба ин ҷо пахш кунед ва штрихкодро скан кунед...')) + '" autocomplete="off" />',
      
      '    </div>',
      '    <div>',
      '      <div class="yk-set-label">' + escapeHtml(tr(app, 'Последние сканирования', 'Сканҳои охирин')) + '</div>',
      '      <div class="yk-set-scan-log" id="yk-set-scan-log">' + renderScanLogHtml(app) + '</div>',
      '    </div>',
      '  </section>',

      /* 4. Convenience & Sound */
      '  <section class="yk-set-card">',
      '    <div class="yk-set-card-head">',
      '      <h2 class="yk-set-card-title">',
      '        <span class="yk-set-card-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg></span>',
      '        ' + escapeHtml(tr(app, 'Удобство и звук', 'Бароҳатӣ ва садо')),
      '      </h2>',
      '    </div>',
      '    <div>',
      '      <div class="yk-set-switch-row">',
      '        <div>',
      '          <div style="font-size:14px;font-weight:600;color:var(--color-text,#0F172A);">' + escapeHtml(tr(app, 'Звуковой сигнал при сканировании', 'Садо ҳангоми сканкунӣ')) + '</div>',
      '          <div class="yk-set-sublabel">' + escapeHtml(tr(app, 'Короткий сигнал при успешном добавлении товара в чек', 'Садои кӯтоҳ ҳангоми илова кардани мол ба чек')) + '</div>',
      '        </div>',
      '        <label class="yk-set-switch"><input type="checkbox" id="yk-set-sound" ' + (soundEnabled ? 'checked' : '') + ' /><span class="yk-set-slider"></span></label>',
      '      </div>',
      '      <div class="yk-set-switch-row">',
      '        <div>',
      '          <div style="font-size:14px;font-weight:600;color:var(--color-text,#0F172A);">' + escapeHtml(tr(app, 'Показывать приветствие при запуске', 'Нишон додани дастур ҳангоми оғоз')) + '</div>',
      '          <div class="yk-set-sublabel">' + escapeHtml(tr(app, 'Краткая подсказка по работе с кассой при входе', 'Роҳнамои кӯтоҳ оид ба кор бо хазина ҳангоми воридшавӣ')) + '</div>',
      '        </div>',
      '        <label class="yk-set-switch"><input type="checkbox" id="yk-set-welcome" ' + (showWelcome ? 'checked' : '') + ' /><span class="yk-set-slider"></span></label>',
      '      </div>',
      '    </div>',
      '    <div>',
      '      <button type="button" class="yk-set-btn yk-set-btn-secondary" id="yk-set-replay-guide">' + escapeHtml(tr(app, 'Показать обучение снова', 'Омӯзишро дубора нишон додан')) + '</button>',
      '    </div>',
      '  </section>',

      /* 5. Backup */
      '  <section class="yk-set-card">',
      '    <div class="yk-set-card-head">',
      '      <h2 class="yk-set-card-title">',
      '        <span class="yk-set-card-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></span>',
      '        ' + escapeHtml(tr(app, 'Резервное копирование', 'Нусхаи эҳтиётӣ')),
      '      </h2>',
      '    </div>',
      '    <p style="margin:0;font-size:14px;color:var(--color-text-secondary,#475569);">' + escapeHtml(tr(app, 'Все данные хранятся локально в браузере. Периодически сохраняйте копию JSON на флешку или компьютер.', 'Ҳамаи маълумот дар браузер маҳаллӣ захира мешаванд. Гоҳ-гоҳ нусхаи JSON-ро ба флешка ё компютер захира кунед.')) + '</p>',
      '    <div class="yk-set-backup-grid">',
      '      <button type="button" class="yk-set-btn yk-set-btn-primary" id="yk-set-exp-json">' + escapeHtml(tr(app, 'Скачать копию (JSON)', 'Боргирии нусха (JSON)')) + '</button>',
      '      <button type="button" class="yk-set-btn yk-set-btn-secondary" id="yk-set-imp-json-btn">' + escapeHtml(tr(app, 'Восстановить из JSON', 'Барқарор кардан аз JSON')) + '</button>',
      '      <input type="file" id="yk-set-imp-json" accept="application/json,.json" style="display:none;" />',
      '      <button type="button" class="yk-set-btn yk-set-btn-secondary" id="yk-set-exp-csv">' + escapeHtml(tr(app, 'Экспорт товаров (CSV)', 'Содироти молҳо (CSV)')) + '</button>',
      '      <button type="button" class="yk-set-btn yk-set-btn-danger" id="yk-set-reset-demo">' + escapeHtml(tr(app, 'Очистить все данные', 'Тоза кардани ҳамаи маълумот')) + '</button>',
      '    </div>',
      '  </section>',
      '</div>'
    ].join('\n');

    // Language toggle cards
    container.querySelectorAll('[data-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var newLang = btn.getAttribute('data-lang');
        updateSettings({ lang: newLang }, app);
        toast(app, newLang === 'tj' ? 'Забон ба тоҷикӣ иваз шуд' : 'Язык переключён на русский', 'success');
        if (app && typeof app.render === 'function') app.render();
        else render(container, app);
      });
    });

    // Currency toggle cards
    container.querySelectorAll('[data-currency]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var newCur = btn.getAttribute('data-currency');
        updateSettings({ currency: newCur }, app);
        toast(app, tr(app, 'Основная валюта: ', 'Асъори асосӣ: ') + newCur, 'success');
        if (app && typeof app.render === 'function') app.render();
        else render(container, app);
      });
    });

    // Exchange rate input with live preview
    var rateInput = container.querySelector('#yk-set-rate');
    var ratePreview = container.querySelector('#yk-set-rate-preview');
    if (rateInput && ratePreview) {
      rateInput.addEventListener('input', function () {
        var val = parseFloat(String(rateInput.value).replace(',', '.'));
        if (val > 0) {
          ratePreview.textContent = formatRatePreview(val);
        }
      });
      rateInput.addEventListener('change', function () {
        var val = parseFloat(String(rateInput.value).replace(',', '.'));
        if (!val || val <= 0) val = 9.0;
        updateSettings({ exchangeRate: val, rate: val }, app);
        ratePreview.textContent = formatRatePreview(val);
        toast(app, tr(app, 'Курс обновлён', 'Қурб нав карда шуд'), 'success');
      });
    }

    // Receipt width toggle
    var selectedWidth = receiptWidth;
    container.querySelectorAll('[data-width]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        selectedWidth = Number(btn.getAttribute('data-width')) === 80 ? 80 : 58;
        container.querySelectorAll('[data-width]').forEach(function (b) {
          b.classList.toggle('is-active', Number(b.getAttribute('data-width')) === selectedWidth);
        });
      });
    });

    // Store info save
    var storeForm = container.querySelector('#yk-set-store-form');
    if (storeForm) {
      storeForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = (container.querySelector('#yk-set-store-name').value || '').trim();
        var phone = (container.querySelector('#yk-set-store-phone').value || '').trim();
        var addr = (container.querySelector('#yk-set-store-addr').value || '').trim();
        var footer = (container.querySelector('#yk-set-store-footer').value || '').trim();
        updateSettings({
          storeName: name,
          shopName: name,
          storePhone: phone,
          phone: phone,
          storeAddress: addr,
          address: addr,
          receiptFooter: footer,
          footerText: footer,
          receiptWidth: selectedWidth
        }, app);
        toast(app, tr(app, 'Реквизиты магазина сохранены', 'Маълумоти мағоза захира шуд'), 'success');
      });
    }

    // Scanner live test input & button
    var scanInput = container.querySelector('#yk-set-scan-input');
    var scanLogEl = container.querySelector('#yk-set-scan-log');
    var testScanBtn = container.querySelector('#yk-set-test-scan');

    function refreshScanLog() {
      if (scanLogEl) scanLogEl.innerHTML = renderScanLogHtml(app);
    }

    function recordScan(code, source) {
      var clean = String(code || '').trim();
      if (!clean) return;
      pushLocalScan(clean, source);
      if (window.YK_SCANNER && typeof window.YK_SCANNER.beep === 'function') {
        try { window.YK_SCANNER.beep(); } catch (e) {}
      }
      refreshScanLog();
    }

    if (scanInput) {
      scanInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          var val = scanInput.value.trim();
          if (val) {
            recordScan(val, val.length >= 8 ? 'usb' : 'manual');
            toast(app, tr(app, 'Считан код: ', 'Код хонда шуд: ') + val, 'success');
            scanInput.value = '';
          }
        }
      });
    }

    if (testScanBtn) {
      testScanBtn.addEventListener('click', function () {
        var demoCode = pickDemoBarcode();
        if (window.YK_SCANNER && typeof window.YK_SCANNER.simulate === 'function') {
          try {
            window.YK_SCANNER.simulate(demoCode);
          } catch (e) {}
        }
        recordScan(demoCode, 'test');
        if (scanInput) scanInput.value = demoCode;
        toast(app, tr(app, 'Тестовый скан: ', 'Скани санҷишӣ: ') + demoCode, 'success');
      });
    }

    // Subscribe to hardware scanner if supported
    if (lastScanUnsub) {
      try { lastScanUnsub(); } catch (e) {}
      lastScanUnsub = null;
    }
    if (window.YK_SCANNER && typeof window.YK_SCANNER.onScan === 'function') {
      try {
        var unsub = window.YK_SCANNER.onScan(function (code, meta) {
          var src = (meta && meta.source) || 'usb';
          pushLocalScan(code, src);
          if (document.getElementById('yk-set-scan-log')) {
            document.getElementById('yk-set-scan-log').innerHTML = renderScanLogHtml(app);
          }
        });
        if (typeof unsub === 'function') lastScanUnsub = unsub;
      } catch (e) {}
    }

    // Sound toggle
    var soundToggle = container.querySelector('#yk-set-sound');
    if (soundToggle) {
      soundToggle.addEventListener('change', function () {
        updateSettings({ soundEnabled: soundToggle.checked }, app);
        if (soundToggle.checked && window.YK_SCANNER && typeof window.YK_SCANNER.beep === 'function') {
          try { window.YK_SCANNER.beep(); } catch (e) {}
        }
        toast(app, soundToggle.checked ? tr(app, 'Звук включён', 'Садо фаъол шуд') : tr(app, 'Звук выключен', 'Садо хомӯш шуд'), 'success');
      });
    }

    // Welcome toggle
    var welcomeToggle = container.querySelector('#yk-set-welcome');
    if (welcomeToggle) {
      welcomeToggle.addEventListener('change', function () {
        updateSettings({ showWelcomeOnStart: welcomeToggle.checked, showOnboarding: welcomeToggle.checked }, app);
      });
    }

    // Replay onboarding guide button
    var replayBtn = container.querySelector('#yk-set-replay-guide');
    if (replayBtn) {
      replayBtn.addEventListener('click', function () {
        if (app && typeof app.openOnboarding === 'function') {
          app.openOnboarding();
        } else if (app && typeof app.showWelcome === 'function') {
          app.showWelcome();
        } else if (app && typeof app.openModal === 'function') {
          app.openModal(
            tr(app, 'Быстрый старт — Sello', 'Оғози зуд — Sello'),
            '<div style="line-height:1.6;font-size:14px;color:var(--color-text,#0F172A);">' +
              '<p><strong>1.</strong> ' + escapeHtml(tr(app, 'Откройте смену в разделе «Смена».', 'Дар бахши «Баст» бастро кушоед.')) + '</p>' +
              '<p><strong>2.</strong> ' + escapeHtml(tr(app, 'Продавайте товары в разделе «Касса» — кликом или USB-сканером.', 'Молҳоро дар бахши «Хазина» фурӯшед — бо пахш ё USB-сканер.')) + '</p>' +
              '<p><strong>3.</strong> ' + escapeHtml(tr(app, 'Следите за выручкой и печатайте Z-отчёт в разделе «Отчёты».', 'Даромадро назорат кунед ва Z-ҳисоботро дар бахши «Ҳисоботҳо» чоп намоед.')) + '</p>' +
            '</div>'
          );
        }
      });
    }

    // Backup buttons
    var expJsonBtn = container.querySelector('#yk-set-exp-json');
    if (expJsonBtn) expJsonBtn.addEventListener('click', function () { exportJsonBackup(app); });

    var impBtn = container.querySelector('#yk-set-imp-json-btn');
    var impInput = container.querySelector('#yk-set-imp-json');
    if (impBtn && impInput) {
      impBtn.addEventListener('click', function () { impInput.click(); });
      impInput.addEventListener('change', function () {
        var file = impInput.files && impInput.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var data = JSON.parse(String(reader.result || '{}'));
            var store = window.YK_STORE;
            if (store && typeof store.importBackup === 'function') store.importBackup(data);
            else if (store && typeof store.importJSON === 'function') store.importJSON(data);
            else if (store && typeof store.replaceState === 'function') store.replaceState(data);
            toast(app, tr(app, 'Данные успешно восстановлены из JSON', 'Маълумот аз JSON барқарор карда шуд'), 'success');
            if (app && typeof app.render === 'function') app.render();
            else render(container, app);
          } catch (err) {
            toast(app, tr(app, 'Ошибка чтения файла JSON', 'Хатогии хондани файли JSON'), 'error');
          }
          impInput.value = '';
        };
        reader.readAsText(file, 'utf-8');
      });
    }

    var expCsvBtn = container.querySelector('#yk-set-exp-csv');
    if (expCsvBtn) expCsvBtn.addEventListener('click', function () { exportProductsCsv(app); });

    var resetBtn = container.querySelector('#yk-set-reset-demo');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        var msg = tr(
          app,
          'Сбросить все текущие данные и загрузить демонстрационные товары и продажи?',
          'Ҳамаи маълумоти ҷориро тоза карда, молҳо ва фурӯшҳои намунавиро бор кунем?'
        );
        var doReset = function () {
          var store = window.YK_STORE;
          if (store && typeof store.resetDemo === 'function') store.resetDemo();
          else if (store && typeof store.reset === 'function') store.reset();
          else if (store && typeof store.seedDemo === 'function') store.seedDemo();
          toast(app, tr(app, 'Все данные очищены', 'Маълумоти демо барқарор шуд'), 'success');
          if (app && typeof app.render === 'function') app.render();
          else render(container, app);
        };

        if (app && typeof app.openModal === 'function') {
          app.openModal(
            tr(app, 'Очистка всех данных', 'Тоза кардани ҳамаи маълумот'),
            '<p style="margin:0 0 18px;font-size:14px;color:var(--color-text-secondary,#475569);">' + escapeHtml(msg) + '</p>' +
            '<div style="display:flex;justify-content:flex-end;gap:10px;">' +
              '<button type="button" class="yk-set-btn yk-set-btn-secondary" data-reset-cancel>' + escapeHtml(tr(app, 'Отмена', 'Бекор кардан')) + '</button>' +
              '<button type="button" class="yk-set-btn yk-set-btn-danger" data-reset-confirm>' + escapeHtml(tr(app, 'Сбросить', 'Тоза кардан')) + '</button>' +
            '</div>'
          );
          setTimeout(function () {
            var cBtn = document.querySelector('[data-reset-cancel]');
            var okBtn = document.querySelector('[data-reset-confirm]');
            if (cBtn) cBtn.addEventListener('click', function () { app.closeModal(); });
            if (okBtn) okBtn.addEventListener('click', function () { app.closeModal(); doReset(); });
          }, 0);
        } else if (window.confirm(msg)) {
          doReset();
        }
      });
    }
  }

  window.YK_VIEWS.settings = {
    render: render
  };
})();
