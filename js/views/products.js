/* Sello — Inventory / Products View
 * Exposes window.YK_VIEWS.products
 */
(function () {
  'use strict';

  window.YK_VIEWS = window.YK_VIEWS || {};

  var state = {
    search: '',
    category: 'all',
    lowStockOnly: false
  };

  var UNIT_OPTIONS = [
    { value: 'pcs', ru: 'шт', tj: 'дона' },
    { value: 'kg', ru: 'кг', tj: 'кг' },
    { value: 'l', ru: 'л', tj: 'л' },
    { value: 'pack', ru: 'уп', tj: 'баста' }
  ];

  var DEFAULT_CATEGORIES = [
    'Напитки',
    'Хлеб и выпечка',
    'Молочные продукты',
    'Бакалея',
    'Сладости',
    'Хозтовары'
  ];

  function app() {
    return window.YK_APP || {};
  }

  function store() {
    return window.YK_STORE || {};
  }

  function getLang() {
    var a = app();
    if (typeof a.lang === 'function') return a.lang();
    if (typeof a.lang === 'string') return a.lang;
    return 'ru';
  }

  function getCurrency() {
    var a = app();
    if (typeof a.currency === 'function') return a.currency();
    if (typeof a.currency === 'string') return a.currency;
    var s = store();
    if (typeof s.getCurrency === 'function') return s.getCurrency();
    return 'TJS';
  }

  function t(key, ruFallback, tjFallback) {
    var a = app();
    if (typeof a.t === 'function') {
      var res = a.t(key);
      if (res && res !== key) return res;
    }
    var i18n = window.YK_I18N;
    if (i18n && typeof i18n.t === 'function') {
      var res2 = i18n.t(key, getLang());
      if (res2 && res2 !== key) return res2;
    }
    return getLang() === 'tj' && tjFallback ? tjFallback : ruFallback;
  }

  function toast(msg, type) {
    var a = app();
    if (typeof a.toast === 'function') {
      a.toast(msg, type || 'info');
    } else {
      console.log('[YK toast]', type || 'info', msg);
    }
  }

  function openModal(opts) {
    var a = app();
    if (typeof a.openModal === 'function') {
      a.openModal(opts);
    }
  }

  function closeModal() {
    var a = app();
    if (typeof a.closeModal === 'function') {
      a.closeModal();
    }
  }

  function rerender() {
    var a = app();
    if (typeof a.render === 'function') {
      a.render();
    }
  }

  function getProducts() {
    var s = store();
    if (typeof s.getProducts === 'function') return s.getProducts() || [];
    if (s.state && Array.isArray(s.state.products)) return s.state.products;
    if (Array.isArray(s.products)) return s.products;
    return [];
  }

  function getCategories(products) {
    var s = store();
    var set = {};
    if (typeof s.getCategories === 'function') {
      (s.getCategories() || []).forEach(function (c) {
        c = (c && typeof c === 'object') ? (c.key || c.id || c.nameRu || c.name) : c;
        if (c) set[String(c).trim()] = true;
      });
    }
    products.forEach(function (p) {
      if (p && p.category) set[String(p.category).trim()] = true;
    });
    if (Object.keys(set).length === 0) {
      DEFAULT_CATEGORIES.forEach(function (c) {
        set[c] = true;
      });
    }
    return Object.keys(set).sort(function (a, b) {
      return a.localeCompare(b, 'ru');
    });
  }

  function getProductName(product) {
    var a = app();
    if (typeof a.getProductName === 'function') {
      return a.getProductName(product);
    }
    if (!product) return '';
    if (getLang() === 'tj' && product.nameTj) return product.nameTj;
    return product.nameRu || product.name || product.title || '';
  }

  function getProductSubtitle(product) {
    if (!product) return '';
    var lang = getLang();
    var primary = getProductName(product);
    var alt = lang === 'tj' ? (product.nameRu || product.name || '') : (product.nameTj || product.name_tj || '');
    if (alt && alt.trim() && alt.trim() !== String(primary).trim()) {
      return alt.trim();
    }
    return '';
  }

  function getBuyPriceBase(p) {
    return Number(p.buyPrice != null ? p.buyPrice : (p.buy_price != null ? p.buy_price : (p.cost || 0))) || 0;
  }

  function getSellPriceBase(p) {
    return Number(p.sellPrice != null ? p.sellPrice : (p.sell_price != null ? p.sell_price : (p.price || 0))) || 0;
  }

  function getStock(p) {
    return Number(p.stock != null ? p.stock : (p.qty != null ? p.qty : 0)) || 0;
  }

  function getMinStock(p) {
    return Number(p.minStock != null ? p.minStock : (p.min_stock != null ? p.min_stock : 5)) || 0;
  }

  function getUnitLabel(unit) {
    var u = unit || 'pcs';
    var found = UNIT_OPTIONS.filter(function (o) { return o.value === u; })[0];
    if (!found) return u;
    return getLang() === 'tj' ? found.tj : found.ru;
  }

  function toActive(baseAmount) {
    var s = store();
    var cur = getCurrency();
    var n = Number(baseAmount) || 0;
    if (typeof s.fromBase === 'function') return Number(s.fromBase(n, cur));
    if (typeof s.convertFromBase === 'function') return Number(s.convertFromBase(n, cur));
    return n;
  }

  function toBase(activeAmount) {
    var s = store();
    var cur = getCurrency();
    var n = Number(activeAmount) || 0;
    if (typeof s.toBase === 'function') return Number(s.toBase(n, cur));
    if (typeof s.convertToBase === 'function') return Number(s.convertToBase(n, cur));
    return n;
  }

  function formatMoney(baseAmount) {
    var a = app();
    if (typeof a.formatMoney === 'function') return a.formatMoney(baseAmount);
    var cur = getCurrency();
    return toActive(baseAmount).toFixed(2) + ' ' + cur;
  }

  function formatSecondary(baseAmount) {
    var a = app();
    if (typeof a.formatSecondary === 'function') return a.formatSecondary(baseAmount);
    return '';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumberInput(val) {
    var n = Number(val);
    if (!isFinite(n)) return '0';
    return String(Math.round(n * 100) / 100);
  }

  function generateEAN13() {
    // Internal store EAN-13 prefix 200
    var digits = '200';
    for (var i = 0; i < 9; i++) {
      digits += String(Math.floor(Math.random() * 10));
    }
    var sum = 0;
    for (var j = 0; j < 12; j++) {
      var d = parseInt(digits.charAt(j), 10);
      sum += j % 2 === 0 ? d : d * 3;
    }
    var check = (10 - (sum % 10)) % 10;
    return digits + String(check);
  }

  function csvCell(val) {
    var s = String(val == null ? '' : val);
    if (s.indexOf('"') !== -1 || s.indexOf(',') !== -1 || s.indexOf(';') !== -1 || s.indexOf('\n') !== -1) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportProductsCSV(products) {
    var cur = getCurrency();
    var headers = [
      t('products.barcode', 'Штрихкод', 'Штрихкод'),
      t('products.nameRu', 'Название (RU)', 'Ном (RU)'),
      t('products.nameTj', 'Название (TJ)', 'Ном (TJ)'),
      t('products.category', 'Категория', 'Категория'),
      t('products.unit', 'Ед. изм.', 'Воҳид'),
      t('products.buyPrice', 'Закупка', 'Харид') + ' (' + cur + ')',
      t('products.sellPrice', 'Продажа', 'Фурӯш') + ' (' + cur + ')',
      t('products.stock', 'Остаток', 'Боқимонда'),
      t('products.minStock', 'Мин. остаток', 'Ҳадди ақал')
    ];

    var rows = [headers.map(csvCell).join(';')];
    products.forEach(function (p) {
      rows.push([
        p.barcode || '',
        p.nameRu || p.name || '',
        p.nameTj || p.name_tj || '',
        p.category || '',
        p.unit || 'pcs',
        toActive(getBuyPriceBase(p)).toFixed(2),
        toActive(getSellPriceBase(p)).toFixed(2),
        getStock(p),
        getMinStock(p)
      ].map(csvCell).join(';'));
    });

    var csvContent = '\uFEFF' + rows.join('\r\n');
    var blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    var dateStr = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = 'yasnaya-kassa-products-' + dateStr + '.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast(t('products.exportDone', 'CSV файл выгружен', 'Файли CSV содир шуд'), 'success');
  }

  function ensureStyles() {
    if (document.getElementById('yk-prod-styles')) return;
    var style = document.createElement('style');
    style.id = 'yk-prod-styles';
    style.textContent = [
      '.yk-prod-wrap { display: flex; flex-direction: column; gap: 16px; }',
      '.yk-prod-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }',
      '@media (max-width: 760px) { .yk-prod-summary { grid-template-columns: 1fr; } }',
      '.yk-prod-stat { background: var(--bg-surface, #fff); border: 1px solid var(--border, #e2e8f0); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; transition: border-color .15s, box-shadow .15s; }',
      '.yk-prod-stat.is-clickable { cursor: pointer; }',
      '.yk-prod-stat.is-clickable:hover { border-color: var(--warning, #d97706); }',
      '.yk-prod-stat.is-active { border-color: var(--warning, #d97706); box-shadow: 0 0 0 2px rgba(217, 119, 6, 0.16); }',
      '.yk-prod-stat-label { font-size: 12px; font-weight: 600; color: var(--text-muted, #64748b); text-transform: uppercase; letter-spacing: .03em; }',
      '.yk-prod-stat-value { font-size: 24px; font-weight: 700; color: var(--text-primary, #0f172a); line-height: 1.2; font-variant-numeric: tabular-nums; }',
      '.yk-prod-stat-value.is-warn { color: #b45309; }',
      '.yk-prod-stat-sub { font-size: 12px; color: var(--text-muted, #64748b); }',
      '.yk-prod-card { background: var(--bg-surface, #fff); border: 1px solid var(--border, #e2e8f0); border-radius: 12px; overflow: hidden; }',
      '.yk-prod-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--border, #e2e8f0); }',
      '.yk-prod-search-wrap { position: relative; flex: 1 1 240px; min-width: 180px; }',
      '.yk-prod-search-wrap input { width: 100%; padding: 9px 32px 9px 12px; border: 1px solid var(--border, #cbd5e1); border-radius: 8px; font-size: 14px; background: var(--bg-surface, #fff); color: var(--text-primary, #0f172a); box-sizing: border-box; }',
      '.yk-prod-search-wrap input:focus { outline: none; border-color: var(--primary, #2563eb); box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12); }',
      '.yk-prod-clear-btn { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: none; background: transparent; color: var(--text-muted, #64748b); cursor: pointer; font-size: 16px; padding: 2px 6px; border-radius: 4px; }',
      '.yk-prod-clear-btn:hover { background: var(--bg-muted, #f1f5f9); color: var(--text-primary, #0f172a); }',
      '.yk-prod-select { padding: 9px 12px; border: 1px solid var(--border, #cbd5e1); border-radius: 8px; font-size: 14px; background: var(--bg-surface, #fff); color: var(--text-primary, #0f172a); }',
      '.yk-prod-toggle { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border: 1px solid var(--border, #cbd5e1); border-radius: 8px; font-size: 13px; font-weight: 500; cursor: pointer; background: var(--bg-surface, #fff); color: var(--text-primary, #334155); user-select: none; }',
      '.yk-prod-toggle.is-on { border-color: #d97706; background: #fffbeb; color: #92400e; }',
      '.yk-prod-toggle input { accent-color: #d97706; margin: 0; }',
      '.yk-prod-actions-right { display: flex; align-items: center; gap: 8px; margin-left: auto; flex-wrap: wrap; }',
      '.yk-prod-pills { display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 16px; border-bottom: 1px solid var(--border, #e2e8f0); background: var(--bg-subtle, #f8fafc); }',
      '.yk-prod-pill { border: 1px solid var(--border, #cbd5e1); background: var(--bg-surface, #fff); color: var(--text-secondary, #475569); border-radius: 999px; padding: 4px 12px; font-size: 12px; font-weight: 500; cursor: pointer; transition: all .12s; }',
      '.yk-prod-pill:hover { border-color: var(--primary, #2563eb); color: var(--primary, #2563eb); }',
      '.yk-prod-pill.is-active { background: var(--primary, #2563eb); border-color: var(--primary, #2563eb); color: #fff; }',
      '.yk-prod-table-wrap { width: 100%; overflow-x: auto; }',
      '.yk-prod-table { width: 100%; border-collapse: collapse; font-size: 14px; }',
      '.yk-prod-table th { text-align: left; padding: 11px 14px; font-size: 12px; font-weight: 600; color: var(--text-muted, #64748b); text-transform: uppercase; letter-spacing: .03em; background: var(--bg-subtle, #f8fafc); border-bottom: 1px solid var(--border, #e2e8f0); white-space: nowrap; }',
      '.yk-prod-table td { padding: 12px 14px; border-bottom: 1px solid var(--border-light, #f1f5f9); vertical-align: middle; color: var(--text-primary, #0f172a); }',
      '.yk-prod-table tr:last-child td { border-bottom: none; }',
      '.yk-prod-table tbody tr:hover { background: var(--bg-hover, #f8fafc); }',
      '.yk-prod-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }',
      '.yk-prod-name { font-weight: 600; color: var(--text-primary, #0f172a); }',
      '.yk-prod-sub { font-size: 12px; color: var(--text-muted, #64748b); margin-top: 2px; }',
      '.yk-prod-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13px; color: var(--text-secondary, #334155); }',
      '.yk-prod-cat { display: inline-block; padding: 3px 9px; border-radius: 6px; font-size: 12px; background: var(--bg-muted, #f1f5f9); color: var(--text-secondary, #334155); white-space: nowrap; }',
      '.yk-prod-sec-price { font-size: 11px; color: var(--text-muted, #64748b); margin-top: 2px; }',
      '.yk-stock-badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }',
      '.yk-stock-ok { background: #dcfce7; color: #166534; }',
      '.yk-stock-low { background: #fef3c7; color: #92400e; }',
      '.yk-stock-out { background: #fee2e2; color: #991b1b; }',
      '.yk-prod-row-actions { display: inline-flex; gap: 6px; }',
      '.yk-prod-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--border, #cbd5e1); background: var(--bg-surface, #fff); color: var(--text-primary, #0f172a); border-radius: 8px; padding: 8px 13px; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; transition: all .12s; }',
      '.yk-prod-btn:hover { background: var(--bg-muted, #f1f5f9); }',
      '.yk-prod-btn-primary { background: var(--primary, #2563eb); border-color: var(--primary, #2563eb); color: #fff; }',
      '.yk-prod-btn-primary:hover { filter: brightness(0.95); background: var(--primary, #2563eb); }',
      '.yk-prod-btn-danger { background: #dc2626; border-color: #dc2626; color: #fff; }',
      '.yk-prod-btn-danger:hover { background: #b91c1c; }',
      '.yk-prod-btn-danger-ghost { color: #b91c1c; border-color: #fecaca; background: #fff; }',
      '.yk-prod-btn-danger-ghost:hover { background: #fef2f2; }',
      '.yk-prod-btn-sm { padding: 5px 9px; font-size: 12px; border-radius: 6px; }',
      '.yk-prod-empty { padding: 48px 20px; text-align: center; color: var(--text-muted, #64748b); }',
      '.yk-prod-empty-title { font-size: 16px; font-weight: 600; color: var(--text-primary, #334155); margin-bottom: 6px; }',
      '.yk-prod-form { display: flex; flex-direction: column; gap: 12px; }',
      '.yk-prod-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }',
      '@media (max-width: 520px) { .yk-prod-grid-2 { grid-template-columns: 1fr; } }',
      '.yk-prod-field { display: flex; flex-direction: column; gap: 5px; }',
      '.yk-prod-field label { font-size: 12px; font-weight: 600; color: var(--text-secondary, #475569); }',
      '.yk-prod-field input, .yk-prod-field select { padding: 9px 11px; border: 1px solid var(--border, #cbd5e1); border-radius: 8px; font-size: 14px; background: var(--bg-surface, #fff); color: var(--text-primary, #0f172a); box-sizing: border-box; }',
      '.yk-prod-field input:focus, .yk-prod-field select:focus { outline: none; border-color: var(--primary, #2563eb); box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12); }',
      '.yk-prod-barcode-row { display: flex; gap: 8px; }',
      '.yk-prod-barcode-row input { flex: 1; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }',
      '.yk-prod-hint { font-size: 11px; color: var(--text-muted, #64748b); }',
      '.yk-prod-modal-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; padding-top: 12px; border-top: 1px solid var(--border, #e2e8f0); }',
      '.yk-prod-err { color: #b91c1c; font-size: 12px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 8px 10px; display: none; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function saveProductToStore(isEdit, id, payload) {
    var s = store();
    if (isEdit) {
      if (typeof s.updateProduct === 'function') {
        s.updateProduct(id, payload);
        return true;
      }
      if (typeof s.saveProduct === 'function') {
        s.saveProduct(Object.assign({ id: id }, payload));
        return true;
      }
    } else {
      if (typeof s.addProduct === 'function') {
        s.addProduct(payload);
        return true;
      }
      if (typeof s.saveProduct === 'function') {
        s.saveProduct(payload);
        return true;
      }
    }
    // Fallback direct mutation if store only exposes products array
    var list = getProducts();
    if (isEdit) {
      for (var i = 0; i < list.length; i++) {
        if (String(list[i].id) === String(id)) {
          list[i] = Object.assign({}, list[i], payload);
          break;
        }
      }
    } else {
      list.unshift(Object.assign({ id: 'p_' + Date.now() }, payload));
    }
    if (typeof s.save === 'function') s.save();
    return true;
  }

  function deleteProductFromStore(id) {
    var s = store();
    if (typeof s.deleteProduct === 'function') {
      s.deleteProduct(id);
      return true;
    }
    var list = getProducts();
    var idx = -1;
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) {
        idx = i;
        break;
      }
    }
    if (idx !== -1) list.splice(idx, 1);
    if (typeof s.save === 'function') s.save();
    return true;
  }

  function openProductModal(product) {
    var isEdit = !!product;
    var products = getProducts();
    var categories = getCategories(products);
    var cur = getCurrency();

    var barcodeVal = isEdit ? (product.barcode || '') : '';
    var nameRuVal = isEdit ? (product.nameRu || product.name || '') : '';
    var nameTjVal = isEdit ? (product.nameTj || product.name_tj || '') : '';
    var categoryVal = isEdit ? (product.category || categories[0] || '') : (state.category !== 'all' ? state.category : (categories[0] || ''));
    var unitVal = isEdit ? (product.unit || 'pcs') : 'pcs';
    var buyVal = isEdit ? formatNumberInput(toActive(getBuyPriceBase(product))) : '';
    var sellVal = isEdit ? formatNumberInput(toActive(getSellPriceBase(product))) : '';
    var stockVal = isEdit ? formatNumberInput(getStock(product)) : '0';
    var minStockVal = isEdit ? formatNumberInput(getMinStock(product)) : '5';

    var datalistId = 'yk-prod-cat-list-' + Date.now();
    var unitOptionsHtml = UNIT_OPTIONS.map(function (u) {
      var label = getLang() === 'tj' ? u.tj : u.ru;
      return '<option value="' + u.value + '"' + (unitVal === u.value ? ' selected' : '') + '>' + escapeHtml(label) + '</option>';
    }).join('');

    var catOptionsHtml = categories.map(function (c) {
      return '<option value="' + escapeHtml(c) + '"></option>';
    }).join('');

    var html = [
      '<form class="yk-prod-form" id="yk-prod-form" novalidate>',
      '  <div class="yk-prod-err" id="yk-prod-err"></div>',
      '  <div class="yk-prod-field">',
      '    <label for="yk-f-barcode">' + escapeHtml(t('products.barcode', 'Штрихкод (EAN-13)', 'Штрихкод (EAN-13)')) + '</label>',
      '    <div class="yk-prod-barcode-row">',
      '      <input id="yk-f-barcode" name="barcode" type="text" autocomplete="off" value="' + escapeHtml(barcodeVal) + '" placeholder="4870000000000">',
      '      <button type="button" class="yk-prod-btn" id="yk-f-gen-barcode">' + escapeHtml(t('products.generate', 'Сгенерировать', 'Сохтан')) + '</button>',
      '    </div>',
      '    <div class="yk-prod-hint">' + escapeHtml(t('products.scanHint', 'Можно отсканировать USB-сканером прямо в это поле', 'Бо сканери USB метавонед мустақиман ба ин майдон ворид кунед')) + '</div>',
      '  </div>',
      '  <div class="yk-prod-grid-2">',
      '    <div class="yk-prod-field">',
      '      <label for="yk-f-nameRu">' + escapeHtml(t('products.nameRu', 'Название (RU)', 'Ном (RU)')) + ' *</label>',
      '      <input id="yk-f-nameRu" name="nameRu" type="text" required value="' + escapeHtml(nameRuVal) + '" placeholder="Например: Вода 1.5 л">',
      '    </div>',
      '    <div class="yk-prod-field">',
      '      <label for="yk-f-nameTj">' + escapeHtml(t('products.nameTj', 'Название (TJ, необяз.)', 'Ном (TJ, ихтиёрӣ)')) + '</label>',
      '      <input id="yk-f-nameTj" name="nameTj" type="text" value="' + escapeHtml(nameTjVal) + '" placeholder="Масалан: Об 1.5 л">',
      '    </div>',
      '  </div>',
      '  <div class="yk-prod-grid-2">',
      '    <div class="yk-prod-field">',
      '      <label for="yk-f-category">' + escapeHtml(t('products.category', 'Категория', 'Категория')) + '</label>',
      '      <input id="yk-f-category" name="category" type="text" list="' + datalistId + '" value="' + escapeHtml(categoryVal) + '" placeholder="' + escapeHtml(t('products.categoryPlaceholder', 'Выберите или введите', 'Интихоб ё ворид кунед')) + '">',
      '      <datalist id="' + datalistId + '">' + catOptionsHtml + '</datalist>',
      '    </div>',
      '    <div class="yk-prod-field">',
      '      <label for="yk-f-unit">' + escapeHtml(t('products.unit', 'Единица измерения', 'Воҳиди ченак')) + '</label>',
      '      <select id="yk-f-unit" name="unit">' + unitOptionsHtml + '</select>',
      '    </div>',
      '  </div>',
      '  <div class="yk-prod-grid-2">',
      '    <div class="yk-prod-field">',
      '      <label for="yk-f-buy">' + escapeHtml(t('products.buyPrice', 'Цена закупки', 'Нархи харид')) + ' (' + escapeHtml(cur) + ')</label>',
      '      <input id="yk-f-buy" name="buyPrice" type="number" step="0.01" min="0" value="' + escapeHtml(buyVal) + '" placeholder="0.00">',
      '    </div>',
      '    <div class="yk-prod-field">',
      '      <label for="yk-f-sell">' + escapeHtml(t('products.sellPrice', 'Цена продажи', 'Нархи фурӯш')) + ' (' + escapeHtml(cur) + ') *</label>',
      '      <input id="yk-f-sell" name="sellPrice" type="number" step="0.01" min="0" required value="' + escapeHtml(sellVal) + '" placeholder="0.00">',
      '      <div class="yk-prod-hint" id="yk-f-margin"></div>',
      '    </div>',
      '  </div>',
      '  <div class="yk-prod-grid-2">',
      '    <div class="yk-prod-field">',
      '      <label for="yk-f-stock">' + escapeHtml(t('products.stock', 'Остаток на складе', 'Боқимонда')) + '</label>',
      '      <input id="yk-f-stock" name="stock" type="number" step="any" min="0" value="' + escapeHtml(stockVal) + '">',
      '    </div>',
      '    <div class="yk-prod-field">',
      '      <label for="yk-f-minStock">' + escapeHtml(t('products.minStock', 'Мин. остаток (порог)', 'Ҳадди ақали боқимонда')) + '</label>',
      '      <input id="yk-f-minStock" name="minStock" type="number" step="any" min="0" value="' + escapeHtml(minStockVal) + '">',
      '    </div>',
      '  </div>',
      '  <div class="yk-prod-modal-footer">',
      '    <button type="button" class="yk-prod-btn" id="yk-f-cancel">' + escapeHtml(t('common.cancel', 'Отмена', 'Бекор кардан')) + '</button>',
      '    <button type="submit" class="yk-prod-btn yk-prod-btn-primary">' + escapeHtml(isEdit ? t('common.save', 'Сохранить', 'Захира кардан') : t('products.add', 'Добавить товар', 'Илова кардан')) + '</button>',
      '  </div>',
      '</form>'
    ].join('\n');

    var title = isEdit
      ? t('products.editTitle', 'Редактировать товар', 'Таҳрири мол')
      : t('products.addTitle', 'Добавить товар', 'Моли нав');

    openModal({
      title: title,
      content: html,
      body: html,
      html: html,
      size: 'md',
      onOpen: bindForm
    });

    // If openModal does not invoke onOpen synchronously, bind immediately on next tick
    setTimeout(bindForm, 0);

    var bound = false;
    function bindForm() {
      if (bound) return;
      var form = document.getElementById('yk-prod-form');
      if (!form) return;
      bound = true;

      var barcodeInput = document.getElementById('yk-f-barcode');
      var nameRuInput = document.getElementById('yk-f-nameRu');
      var nameTjInput = document.getElementById('yk-f-nameTj');
      var categoryInput = document.getElementById('yk-f-category');
      var unitInput = document.getElementById('yk-f-unit');
      var buyInput = document.getElementById('yk-f-buy');
      var sellInput = document.getElementById('yk-f-sell');
      var stockInput = document.getElementById('yk-f-stock');
      var minStockInput = document.getElementById('yk-f-minStock');
      var marginEl = document.getElementById('yk-f-margin');
      var errEl = document.getElementById('yk-prod-err');
      var genBtn = document.getElementById('yk-f-gen-barcode');
      var cancelBtn = document.getElementById('yk-f-cancel');

      function updateMargin() {
        var b = parseFloat(buyInput.value) || 0;
        var s = parseFloat(sellInput.value) || 0;
        if (s <= 0) {
          marginEl.textContent = '';
          return;
        }
        var diff = s - b;
        var pct = b > 0 ? Math.round((diff / b) * 100) : 100;
        marginEl.textContent = t('products.margin', 'Наценка', 'Иловапулӣ') + ': ' + diff.toFixed(2) + ' ' + cur + ' (' + pct + '%)';
      }

      updateMargin();
      buyInput.addEventListener('input', updateMargin);
      sellInput.addEventListener('input', updateMargin);

      // Generate unique random EAN-13
      genBtn.addEventListener('click', function () {
        var existing = {};
        getProducts().forEach(function (p) { if (p.barcode) existing[p.barcode] = true; });
        var code = generateEAN13();
        for (var tries = 0; tries < 20 && existing[code]; tries++) {
          code = generateEAN13();
        }
        barcodeInput.value = code;
        barcodeInput.focus();
      });

      // Prevent USB scanner trailing Enter inside barcode field from submitting incomplete form
      barcodeInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          if (!nameRuInput.value.trim()) {
            nameRuInput.focus();
          }
        }
      });

      cancelBtn.addEventListener('click', closeModal);

      // Focus barcode field for quick scan on new product, or nameRu on edit
      if (!isEdit && barcodeInput) {
        barcodeInput.focus();
      } else if (nameRuInput) {
        nameRuInput.focus();
      }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        errEl.style.display = 'none';

        var barcode = barcodeInput.value.trim();
        var nameRu = nameRuInput.value.trim();
        var nameTj = nameTjInput.value.trim();
        var category = categoryInput.value.trim() || t('products.uncategorized', 'Без категории', 'Бе категория');
        var unit = unitInput.value || 'pcs';
        var buyActive = parseFloat(buyInput.value);
        var sellActive = parseFloat(sellInput.value);
        var stock = parseFloat(stockInput.value);
        var minStock = parseFloat(minStockInput.value);

        if (!nameRu) {
          errEl.textContent = t('products.errNameRequired', 'Введите название товара (RU)', 'Номи молро (RU) ворид кунед');
          errEl.style.display = 'block';
          nameRuInput.focus();
          return;
        }
        if (isNaN(sellActive) || sellActive < 0) {
          errEl.textContent = t('products.errPrice', 'Введите корректную цену продажи', 'Нархи фурӯши дуруст ворид кунед');
          errEl.style.display = 'block';
          sellInput.focus();
          return;
        }
        if (isNaN(buyActive) || buyActive < 0) buyActive = 0;
        if (isNaN(stock) || stock < 0) stock = 0;
        if (isNaN(minStock) || minStock < 0) minStock = 0;

        // Duplicate barcode check
        if (barcode) {
          var dup = getProducts().filter(function (p) {
            return String(p.barcode || '') === barcode && (!isEdit || String(p.id) !== String(product.id));
          })[0];
          if (dup) {
            errEl.textContent = t('products.errDuplicateBarcode', 'Товар с таким штрихкодом уже существует: ', 'Мол бо чунин штрихкод аллакай ҳаст: ') + getProductName(dup);
            errEl.style.display = 'block';
            barcodeInput.focus();
            return;
          }
        }

        var payload = {
          barcode: barcode,
          nameRu: nameRu,
          nameTj: nameTj,
          category: category,
          unit: unit,
          buyPrice: toBase(buyActive),
          sellPrice: toBase(sellActive),
          stock: stock,
          minStock: minStock
        };

        saveProductToStore(isEdit, isEdit ? product.id : null, payload);
        closeModal();
        toast(
          isEdit
            ? t('products.updated', 'Товар обновлён', 'Мол нав карда шуд')
            : t('products.created', 'Товар добавлен', 'Мол илова шуд'),
          'success'
        );
        rerender();
      });
    }
  }

  function openDeleteModal(product) {
    var name = getProductName(product);
    var html = [
      '<div class="yk-prod-form">',
      '  <p style="margin:0;line-height:1.5;color:var(--text-primary,#0f172a);">',
      escapeHtml(t('products.deleteConfirmText', 'Вы уверены, что хотите удалить товар', 'Шумо мутмаин ҳастед, ки мехоҳед молро нест кунед')),
      ' <strong>«' + escapeHtml(name) + '»</strong>?',
      '  </p>',
      product.barcode
        ? '  <div class="yk-prod-mono">' + escapeHtml(t('products.barcode', 'Штрихкод', 'Штрихкод')) + ': ' + escapeHtml(product.barcode) + '</div>'
        : '',
      '  <div class="yk-prod-hint">' + escapeHtml(t('products.deleteWarning', 'Это действие нельзя отменить. История прошлых чеков сохранится.', 'Ин амалро бекор кардан намешавад. Таърихи чекҳои қаблӣ нигоҳ дошта мешавад.')) + '</div>',
      '  <div class="yk-prod-modal-footer">',
      '    <button type="button" class="yk-prod-btn" id="yk-del-cancel">' + escapeHtml(t('common.cancel', 'Отмена', 'Бекор кардан')) + '</button>',
      '    <button type="button" class="yk-prod-btn yk-prod-btn-danger" id="yk-del-confirm">' + escapeHtml(t('common.delete', 'Удалить', 'Нест кардан')) + '</button>',
      '  </div>',
      '</div>'
    ].join('\n');

    openModal({
      title: t('products.deleteTitle', 'Удалить товар', 'Нест кардани мол'),
      content: html,
      body: html,
      html: html,
      size: 'sm',
      onOpen: bindDelete
    });
    setTimeout(bindDelete, 0);

    var bound = false;
    function bindDelete() {
      if (bound) return;
      var confirmBtn = document.getElementById('yk-del-confirm');
      var cancelBtn = document.getElementById('yk-del-cancel');
      if (!confirmBtn) return;
      bound = true;

      cancelBtn.addEventListener('click', closeModal);
      confirmBtn.addEventListener('click', function () {
        deleteProductFromStore(product.id);
        closeModal();
        toast(t('products.deleted', 'Товар удалён', 'Мол нест карда шуд'), 'success');
        rerender();
      });
    }
  }

  function renderProductsView(container) {
    ensureStyles();

    var allProducts = getProducts();
    var categories = getCategories(allProducts);

    // Ensure selected category still exists
    if (state.category !== 'all' && categories.indexOf(state.category) === -1) {
      state.category = 'all';
    }

    // Compute summary metrics across all products
    var totalItems = allProducts.length;
    var totalUnits = 0;
    var lowStockCount = 0;
    var inventoryValueBase = 0;

    allProducts.forEach(function (p) {
      var stock = getStock(p);
      var minStock = getMinStock(p);
      totalUnits += stock;
      if (stock <= minStock) lowStockCount += 1;
      if (stock > 0) {
        inventoryValueBase += stock * getBuyPriceBase(p);
      }
    });

    // Apply filters
    var query = state.search.trim().toLowerCase();
    var filtered = allProducts.filter(function (p) {
      if (state.category !== 'all' && String(p.category || '') !== state.category) {
        return false;
      }
      if (state.lowStockOnly && getStock(p) > getMinStock(p)) {
        return false;
      }
      if (query) {
        var nameRu = String(p.nameRu || p.name || '').toLowerCase();
        var nameTj = String(p.nameTj || p.name_tj || '').toLowerCase();
        var barcode = String(p.barcode || '').toLowerCase();
        var cat = String(p.category || '').toLowerCase();
        if (
          nameRu.indexOf(query) === -1 &&
          nameTj.indexOf(query) === -1 &&
          barcode.indexOf(query) === -1 &&
          cat.indexOf(query) === -1
        ) {
          return false;
        }
      }
      return true;
    });

    var secInvVal = formatSecondary(inventoryValueBase);

    var catSelectOptions = [
      '<option value="all"' + (state.category === 'all' ? ' selected' : '') + '>' + escapeHtml(t('products.allCategories', 'Все категории', 'Ҳамаи категорияҳо')) + '</option>'
    ].concat(categories.map(function (c) {
      return '<option value="' + escapeHtml(c) + '"' + (state.category === c ? ' selected' : '') + '>' + escapeHtml(c) + '</option>';
    })).join('');

    var catPillsHtml = [
      '<button type="button" class="yk-prod-pill' + (state.category === 'all' ? ' is-active' : '') + '" data-cat="all">' + escapeHtml(t('common.all', 'Все', 'Ҳама')) + ' (' + totalItems + ')</button>'
    ].concat(categories.map(function (c) {
      var count = allProducts.filter(function (p) { return String(p.category || '') === c; }).length;
      return '<button type="button" class="yk-prod-pill' + (state.category === c ? ' is-active' : '') + '" data-cat="' + escapeHtml(c) + '">' + escapeHtml(c) + ' (' + count + ')</button>';
    })).join('');

    var tableRowsHtml = '';
    if (filtered.length === 0) {
      tableRowsHtml = [
        '<tr><td colspan="7">',
        '  <div class="yk-prod-empty">',
        '    <div class="yk-prod-empty-title">' + escapeHtml(allProducts.length === 0 ? t('products.emptyTitle', 'Склад пока пуст', 'Анбор ҳоло холӣ аст') : t('products.noResults', 'Товары не найдены', 'Молҳо ёфт нашуданд')) + '</div>',
        '    <div>' + escapeHtml(allProducts.length === 0 ? t('products.emptyHint', 'Добавьте первый товар вручную или отсканируйте штрихкод', 'Моли аввалро илова кунед ё штрихкодро скан кунед') : t('products.noResultsHint', 'Попробуйте изменить поиск или сбросить фильтры', 'Филтрҳо ё ҷустуҷӯро тағйир диҳед')) + '</div>',
        '  </div>',
        '</td></tr>'
      ].join('\n');
    } else {
      tableRowsHtml = filtered.map(function (p) {
        var name = getProductName(p);
        var sub = getProductSubtitle(p);
        var buyBase = getBuyPriceBase(p);
        var sellBase = getSellPriceBase(p);
        var secSell = formatSecondary(sellBase);
        var stock = getStock(p);
        var minStock = getMinStock(p);
        var unitLbl = getUnitLabel(p.unit);
        var stockClass = stock <= 0 ? 'yk-stock-out' : (stock <= minStock ? 'yk-stock-low' : 'yk-stock-ok');
        var stockText = formatNumberInput(stock) + ' ' + unitLbl;

        return [
          '<tr data-id="' + escapeHtml(p.id) + '">',
          '  <td>',
          '    <div class="yk-prod-name">' + escapeHtml(name) + '</div>',
          sub ? '    <div class="yk-prod-sub">' + escapeHtml(sub) + '</div>' : '',
          '  </td>',
          '  <td><span class="yk-prod-mono">' + escapeHtml(p.barcode || '—') + '</span></td>',
          '  <td><span class="yk-prod-cat">' + escapeHtml(p.category || '—') + '</span></td>',
          '  <td class="yk-prod-num">' + escapeHtml(formatMoney(buyBase)) + '</td>',
          '  <td class="yk-prod-num">',
          '    <div style="font-weight:600;">' + escapeHtml(formatMoney(sellBase)) + '</div>',
          secSell ? '    <div class="yk-prod-sec-price">≈ ' + escapeHtml(secSell) + '</div>' : '',
          '  </td>',
          '  <td class="yk-prod-num">',
          (function () {
            var prof = sellBase - buyBase;
            var pct = buyBase > 0 ? Math.round((prof / buyBase) * 100) : 0;
            var style = prof >= 0 ? 'color:#059669;font-weight:700;' : 'color:#dc2626;font-weight:700;';
            return '    <div style="' + style + '">' + (prof >= 0 ? '+' : '') + escapeHtml(formatMoney(prof)) + '</div><div class="yk-prod-sec-price">' + (prof >= 0 ? '+' : '') + pct + '%</div>';
          })(),
          '  </td>',
          '  <td style="text-align:center;">',
          '    <span class="yk-stock-badge ' + stockClass + '">' + escapeHtml(stockText) + '</span>',
          '  </td>',
          '  <td style="text-align:right;">',
          '    <div class="yk-prod-row-actions">',
          '      <button type="button" class="yk-prod-btn yk-prod-btn-sm" data-action="edit" data-id="' + escapeHtml(p.id) + '" title="' + escapeHtml(t('common.edit', 'Изменить', 'Таҳрир')) + '">' + escapeHtml(t('common.edit', 'Изм.', 'Таҳр.')) + '</button>',
          '      <button type="button" class="yk-prod-btn yk-prod-btn-sm yk-prod-btn-danger-ghost" data-action="delete" data-id="' + escapeHtml(p.id) + '" title="' + escapeHtml(t('common.delete', 'Удалить', 'Нест кардан')) + '">' + escapeHtml(t('common.delete', 'Уд.', 'Нест')) + '</button>',
          '    </div>',
          '  </td>',
          '</tr>'
        ].join('\n');
      }).join('\n');
    }

    container.innerHTML = [
      '<div class="yk-prod-wrap">',
      '  <div class="yk-prod-summary">',
      '    <div class="yk-prod-stat">',
      '      <div class="yk-prod-stat-label">' + escapeHtml(t('products.totalItems', 'Всего товаров', 'Ҳамаи молҳо')) + '</div>',
      '      <div class="yk-prod-stat-value">' + totalItems + '</div>',
      '      <div class="yk-prod-stat-sub">' + escapeHtml(t('products.totalUnits', 'Единиц на складе', 'Воҳид дар анбор')) + ': ' + formatNumberInput(totalUnits) + '</div>',
      '    </div>',
      '    <div class="yk-prod-stat is-clickable' + (state.lowStockOnly ? ' is-active' : '') + '" id="yk-prod-low-card" title="' + escapeHtml(t('products.lowStockToggle', 'Только заканчивающиеся', 'Танҳо камшудаҳо')) + '">',
      '      <div class="yk-prod-stat-label">' + escapeHtml(t('products.lowStock', 'Заканчиваются', 'Кам шуда истодаанд')) + '</div>',
      '      <div class="yk-prod-stat-value' + (lowStockCount > 0 ? ' is-warn' : '') + '">' + lowStockCount + '</div>',
      '      <div class="yk-prod-stat-sub">' + escapeHtml(t('products.lowStockHint', 'Нажмите для фильтрации', 'Барои филтр пахш кунед')) + '</div>',
      '    </div>',
      '    <div class="yk-prod-stat">',
      '      <div class="yk-prod-stat-label">' + escapeHtml(t('products.inventoryValue', 'Стоимость остатков', 'Арзиши анбор')) + '</div>',
      '      <div class="yk-prod-stat-value">' + escapeHtml(formatMoney(inventoryValueBase)) + '</div>',
      '      <div class="yk-prod-stat-sub">' + (secInvVal ? '≈ ' + escapeHtml(secInvVal) : escapeHtml(t('products.byBuyPrice', 'по закупочной цене', 'аз рӯи нархи харид'))) + '</div>',
      '    </div>',
      '  </div>',
      '  <div class="yk-prod-card">',
      '    <div class="yk-prod-toolbar">',
      '      <div class="yk-prod-search-wrap">',
      '        <input type="search" id="yk-prod-search" value="' + escapeHtml(state.search) + '" placeholder="' + escapeHtml(t('products.searchPlaceholder', 'Поиск по названию или штрихкоду...', 'Ҷустуҷӯ аз рӯи ном ё штрихкод...')) + '">',
      state.search ? '        <button type="button" class="yk-prod-clear-btn" id="yk-prod-clear" title="' + escapeHtml(t('common.clear', 'Очистить', 'Тоза кардан')) + '">×</button>' : '',
      '      </div>',
      '      <select class="yk-prod-select" id="yk-prod-cat-select">' + catSelectOptions + '</select>',
      '      <label class="yk-prod-toggle' + (state.lowStockOnly ? ' is-on' : '') + '">',
      '        <input type="checkbox" id="yk-prod-low-toggle"' + (state.lowStockOnly ? ' checked' : '') + '>',
      '        <span>' + escapeHtml(t('products.lowStockToggle', 'Только заканчивающиеся', 'Танҳо камшудаҳо')) + '</span>',
      '      </label>',
      '      <div class="yk-prod-actions-right">',
      '        <button type="button" class="yk-prod-btn" id="yk-prod-export">' + escapeHtml(t('products.exportCsv', 'Экспорт CSV', 'Содирот CSV')) + '</button>',
      '        <button type="button" class="yk-prod-btn yk-prod-btn-primary" id="yk-prod-add">+ ' + escapeHtml(t('products.add', 'Добавить товар', 'Илова кардан')) + '</button>',
      '      </div>',
      '    </div>',
      '    <div class="yk-prod-pills" id="yk-prod-pills">' + catPillsHtml + '</div>',
      '    <div class="yk-prod-table-wrap">',
      '      <table class="yk-prod-table">',
      '        <thead>',
      '          <tr>',
      '            <th>' + escapeHtml(t('products.colName', 'Название', 'Ном')) + '</th>',
      '            <th>' + escapeHtml(t('products.barcode', 'Штрихкод', 'Штрихкод')) + '</th>',
      '            <th>' + escapeHtml(t('products.category', 'Категория', 'Категория')) + '</th>',
      '            <th class="yk-prod-num">' + escapeHtml(t('products.buyPrice', 'Закупка', 'Харид')) + '</th>',
      '            <th class="yk-prod-num">' + escapeHtml(t('products.sellPrice', 'Продажа', 'Фурӯш')) + '</th>',
      '            <th class="yk-prod-num">' + escapeHtml(t('products.profit', 'Плюс', 'Фойда')) + '</th>',
      '            <th style="text-align:center;">' + escapeHtml(t('products.stock', 'Остаток', 'Боқимонда')) + '</th>',
      '            <th style="text-align:right;">' + escapeHtml(t('common.actions', 'Действия', 'Амалҳо')) + '</th>',
      '          </tr>',
      '        </thead>',
      '        <tbody>' + tableRowsHtml + '</tbody>',
      '      </table>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    // Bind events
    var searchInput = container.querySelector('#yk-prod-search');
    var clearBtn = container.querySelector('#yk-prod-clear');
    var catSelect = container.querySelector('#yk-prod-cat-select');
    var lowToggle = container.querySelector('#yk-prod-low-toggle');
    var lowCard = container.querySelector('#yk-prod-low-card');
    var exportBtn = container.querySelector('#yk-prod-export');
    var addBtn = container.querySelector('#yk-prod-add');
    var pillsWrap = container.querySelector('#yk-prod-pills');

    if (searchInput) {
      var searchTimer;
      searchInput.addEventListener('input', function () {
        state.search = searchInput.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          var caret = searchInput.selectionStart;
          renderProductsView(container);
          var nextInput = container.querySelector('#yk-prod-search');
          if (nextInput) {
            nextInput.focus();
            try { nextInput.setSelectionRange(caret, caret); } catch (_) {}
          }
        }, 120);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        state.search = '';
        renderProductsView(container);
      });
    }

    if (catSelect) {
      catSelect.addEventListener('change', function () {
        state.category = catSelect.value;
        renderProductsView(container);
      });
    }

    if (pillsWrap) {
      pillsWrap.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-cat]');
        if (!btn) return;
        state.category = btn.getAttribute('data-cat');
        renderProductsView(container);
      });
    }

    if (lowToggle) {
      lowToggle.addEventListener('change', function () {
        state.lowStockOnly = !!lowToggle.checked;
        renderProductsView(container);
      });
    }

    if (lowCard) {
      lowCard.addEventListener('click', function () {
        state.lowStockOnly = !state.lowStockOnly;
        renderProductsView(container);
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        exportProductsCSV(filtered.length > 0 ? filtered : allProducts);
      });
    }

    if (addBtn) {
      addBtn.addEventListener('click', function () {
        openProductModal(null);
      });
    }

    container.querySelectorAll('[data-action="edit"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id');
        var prod = allProducts.filter(function (p) { return String(p.id) === String(id); })[0];
        if (prod) openProductModal(prod);
      });
    });

    container.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id');
        var prod = allProducts.filter(function (p) { return String(p.id) === String(id); })[0];
        if (prod) openDeleteModal(prod);
      });
    });
  }

  // Expose both as a callable function and as an object with .render()
  renderProductsView.render = renderProductsView;
  window.YK_VIEWS.products = renderProductsView;
})();
