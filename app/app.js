// Solin POS — Main Application Controller (Vanilla ES6, Zero Dependencies, 2013-PC Fast)

(function () {
  const { loadState, saveState, createDemoState, loadSnapshots, saveSnapshot, roundMoney, uid } = window.SolinDB;
  const I18N = window.SOLIN_I18N;

  let state = loadState();
  let currentView = 'pos';
  let activeCategory = 'ALL';
  let cart = [];
  let payMethod = 'cash';
  let tipDismissed = false;
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  function t() {
    return I18N[state.settings.lang] || I18N.ru;
  }

  function fmtMoney(amount) {
    const val = roundMoney(amount);
    const numStr = val.toLocaleString('ru-RU', {
      minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
      maximumFractionDigits: 2
    });
    const cur = state.settings.currency === 'RUB' ? '₽' : t().currency.TJS.symbol;
    return numStr + ' ' + cur;
  }

  function fmtDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg, kind) {
    const el = $('toast');
    el.textContent = msg;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.className = 'toast';
    }, 2600);
  }

  function persist() {
    saveState(state);
    $('status-saved').textContent = '● ' + t().status.saved;
  }

  // Modal Helpers
  function openModal(title, bodyHtml, footerButtons) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = bodyHtml;
    const foot = $('modal-footer');
    foot.innerHTML = '';
    (footerButtons || []).forEach((b) => {
      const btn = document.createElement('button');
      btn.className = 'btn ' + (b.cls || '');
      btn.textContent = b.label;
      btn.onclick = b.onClick || closeModal;
      foot.appendChild(btn);
    });
    $('modal-backdrop').classList.add('open');
  }

  function closeModal() {
    $('modal-backdrop').classList.remove('open');
  }

  // Barcode Scanner
  const scanner = new window.SolinScanner({
    soundEnabled: state.settings.scannerSound !== false,
    onScan: (code) => {
      handleBarcodeScan(code);
    },
    onStatusChange: (connected) => {
      updateStatusBar(connected);
    }
  });

  function handleBarcodeScan(code) {
    const clean = String(code || '').trim();
    if (!clean) return;
    const prod = state.products.find((p) => p.barcode === clean || p.name.toLowerCase() === clean.toLowerCase());
    if (prod) {
      if (currentView !== 'pos') switchView('pos');
      addToCart(prod.id);
      scanner.playBeep(true);
      showToast('+ ' + prod.name, 'ok');
    } else {
      scanner.playBeep(false);
      showToast(t().pos.notFound + ': ' + clean, 'err');
    }
  }

  function updateStatusBar(scannerConnected) {
    const pill = $('status-scanner-pill');
    const txt = $('status-scanner-text');
    const isConn = typeof scannerConnected === 'boolean' ? scannerConnected : scanner.connected;
    pill.className = 'status-pill ' + (isConn ? 'ok' : 'err');
    pill.title = t().status.scannerHint;
    txt.textContent = isConn ? t().status.scannerConnected : t().status.scannerDisconnected;

    const shiftPill = $('status-shift-pill');
    const shiftTxt = $('status-shift-text');
    const open = state.currentShift && state.currentShift.status === 'open';
    shiftPill.className = 'status-pill ' + (open ? 'ok' : 'err');
    shiftTxt.textContent = open ? t().status.shiftOpen : t().status.shiftClosed;
  }

  // Navigation & Translations
  function applyI18n() {
    const dict = t();
    document.title = 'Solin — ' + dict.appSubtitle;
    $('ui-app-subtitle').textContent = dict.appSubtitle;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const path = el.getAttribute('data-i18n').split('.');
      let val = dict;
      for (const k of path) val = val && val[k];
      if (typeof val === 'string') el.textContent = val;
    });

    // Switch pill states
    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-lang') === state.settings.lang);
    });
    document.querySelectorAll('[data-currency]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-currency') === state.settings.currency);
    });

    // POS labels
    $('pos-scan-input').placeholder = dict.pos.scanPlaceholder;
    $('pos-scan-btn').textContent = dict.pos.scanBtn;
    $('cart-title').textContent = dict.pos.cartTitle;
    $('btn-clear-cart').textContent = dict.pos.clearCart;
    $('lbl-subtotal').textContent = dict.pos.subtotal;
    $('lbl-cart-profit').textContent = dict.pos.profitEstimate;
    $('pay-cash-btn').textContent = dict.pos.cash;
    $('pay-card-btn').textContent = dict.pos.card;
    $('cash-received').placeholder = dict.pos.received;
    $('btn-exact-cash').textContent = dict.pos.exact;
    $('lbl-change').textContent = dict.pos.change;
    $('btn-complete-sale').textContent = dict.pos.payBtn;

    // Products labels
    $('prod-search').placeholder = dict.products.searchPlaceholder;
    $('btn-add-product').textContent = '+ ' + dict.products.addProduct;
    $('th-p-name').textContent = dict.products.colName;
    $('th-p-barcode').textContent = dict.products.colBarcode;
    $('th-p-cat').textContent = dict.products.colCategory;
    $('th-p-cost').textContent = dict.products.colCost;
    $('th-p-price').textContent = dict.products.colPrice;
    $('th-p-profit').textContent = dict.products.colProfit;
    $('th-p-stock').textContent = dict.products.colStock;
    $('th-p-actions').textContent = dict.products.colActions;

    // Shift labels
    $('shift-top-title').textContent = dict.shift.topProducts;
    $('shift-archive-title').textContent = dict.shift.pastShifts;

    // History labels
    $('hist-search').placeholder = dict.history.searchPlaceholder;
    $('th-h-no').textContent = dict.history.colReceipt;
    $('th-h-date').textContent = dict.history.colDate;
    $('th-h-items').textContent = dict.history.colItems;
    $('th-h-pay').textContent = dict.history.colPayment;
    $('th-h-total').textContent = dict.history.colTotal;
    $('th-h-profit').textContent = dict.history.colProfit;
    $('th-h-actions').textContent = dict.history.colActions;

    // Backup labels
    $('bk-export-title').textContent = dict.backup.exportCardTitle;
    $('bk-export-desc').textContent = dict.backup.exportCardDesc;
    $('btn-export-backup').textContent = dict.backup.exportBtn;
    $('bk-import-title').textContent = dict.backup.importCardTitle;
    $('bk-import-desc').textContent = dict.backup.importCardDesc;
    $('btn-import-backup').textContent = dict.backup.importBtn;
    $('bk-snaps-title').textContent = dict.backup.snapshotsTitle;
    $('bk-snaps-desc').textContent = dict.backup.snapshotsDesc;
    $('btn-save-snapshot').textContent = dict.backup.saveSnapshot;

    // Settings labels
    $('set-lang-title').textContent = dict.settings.langTitle;
    $('set-curr-title').textContent = dict.settings.currencyTitle;
    $('set-curr-hint').textContent = dict.settings.currencyHint;
    $('set-shop-title').textContent = dict.settings.shopTitle;
    $('lbl-shop-name').textContent = dict.settings.shopName;
    $('lbl-shop-addr').textContent = dict.settings.shopAddress;
    $('lbl-shop-phone').textContent = dict.settings.shopPhone;
    $('btn-save-shop').textContent = dict.common.save;
    $('set-scan-title').textContent = dict.settings.scannerTitle;
    $('set-scan-desc').textContent = dict.settings.scannerDesc;
    $('lbl-scan-sound').textContent = dict.settings.scannerSound;
    $('btn-test-scan').textContent = dict.settings.scannerTestBtn;
    $('btn-mark-connected').textContent = dict.settings.scannerMarkConnected;
    $('btn-mark-disconnected').textContent = dict.settings.scannerMarkDisconnected;
    $('set-keys-title').textContent = dict.settings.shortcutsTitle;
    $('set-reset-title').textContent = dict.settings.resetDemoTitle;
    $('set-reset-desc').textContent = dict.settings.resetDemoDesc;
    $('btn-reset-demo').textContent = dict.settings.resetDemoBtn;
    $('set-about-title').textContent = dict.settings.aboutTitle;
    $('set-about-desc').textContent = dict.settings.aboutDesc;

    $('set-shop-name').value = state.settings.shopName || '';
    $('set-shop-addr').value = state.settings.shopAddress || '';
    $('set-shop-phone').value = state.settings.shopPhone || '';
    $('set-scan-sound').checked = state.settings.scannerSound !== false;

    updateHeaderAndTip();
    updateStatusBar();
  }

  function updateHeaderAndTip() {
    const dict = t();
    $('page-title').textContent = dict.nav[currentView] || 'Solin';
    $('page-sub').textContent = state.settings.shopName || 'Solin';

    const tipMap = {
      pos: scanner.connected ? dict.tips.singleCurrency : dict.tips.noScanner,
      products: dict.tips.costPrice,
      shift: dict.help.shift.tip,
      history: dict.help.history.tip,
      backup: dict.tips.backupReminder,
      settings: dict.tips.singleCurrency
    };
    $('tip-banner-text').textContent = tipMap[currentView] || '';
    $('tip-banner').classList.toggle('hidden', tipDismissed);
    const contentEl = document.querySelector('.content');
    if (contentEl) contentEl.classList.toggle('tip-hidden', tipDismissed);
  }

  function switchView(view) {
    currentView = view;
    document.querySelectorAll('.nav-btn, .mob-tab').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-view') === view);
    });
    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('active', v.id === 'view-' + view);
    });
    updateHeaderAndTip();
    renderCurrentView();
  }

  function renderCurrentView() {
    if (currentView === 'pos') renderPOS();
    else if (currentView === 'products') renderProducts();
    else if (currentView === 'shift') renderShift();
    else if (currentView === 'history') renderHistory();
    else if (currentView === 'backup') renderBackup();
  }

  // ================= POS VIEW =================
  function renderPOS() {
    const dict = t();
    const cats = ['ALL', ...Array.from(new Set(state.products.map((p) => p.category)))];
    $('pos-cats').innerHTML = cats.map((c) => `
      <button class="chip ${activeCategory === c ? 'active' : ''}" data-cat="${escapeHtml(c)}">
        ${c === 'ALL' ? dict.common.all : escapeHtml(c)}
      </button>
    `).join('');

    const q = $('pos-scan-input').value.trim().toLowerCase();
    const filtered = state.products.filter((p) => {
      if (activeCategory !== 'ALL' && p.category !== activeCategory) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.barcode.includes(q) || p.category.toLowerCase().includes(q);
    });

    const catColors = {
      'Напитки': '#0F766E',
      'Молочное': '#2563EB',
      'Бакалея': '#D97706',
      'Выпечка': '#E11D48',
      'Сладости': '#7C3AED'
    };

    $('pos-grid').innerHTML = filtered.map((p) => {
      const stockCls = p.stock <= 0 ? 'out' : (p.stock <= 5 ? 'low' : '');
      const stockLabel = p.stock <= 0 ? dict.pos.outOfStock : `${p.stock} ${dict.common[p.unit] || p.unit}`;
      const inCart = cart.find((c) => c.productId === p.id);
      const dotColor = catColors[p.category] || '#0F766E';
      return `
        <button class="prod-tile ${inCart ? 'in-cart' : ''}" data-add-id="${p.id}">
          <div class="prod-tile-cat">
            <span class="cat-dot-wrap"><span class="cat-dot" style="background:${dotColor};"></span>${escapeHtml(p.category)}</span>
            <span class="stock-pill ${stockCls}">${stockLabel}</span>
          </div>
          <div class="prod-tile-name">${escapeHtml(p.name)}</div>
          <div class="prod-tile-bottom">
            <span class="prod-tile-price tabular">${fmtMoney(p.salePrice)}</span>
            ${inCart ? `<span class="cart-badge tabular">×${inCart.qty}</span>` : ''}
          </div>
        </button>
      `;
    }).join('');

    renderCart();
  }

  function addToCart(productId) {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    const existing = cart.find((c) => c.productId === productId);
    if (existing) existing.qty += 1;
    else cart.push({ productId: prod.id, name: prod.name, unitPrice: prod.salePrice, unitCost: prod.costPrice, qty: 1 });
    renderPOS();
  }

  function renderCart() {
    const dict = t();
    const box = $('cart-items');
    if (!cart.length) {
      box.innerHTML = `<div class="cart-empty"><strong>${dict.pos.emptyCart}</strong><br/>${dict.pos.emptyCartHint}</div>`;
    } else {
      box.innerHTML = cart.map((c) => {
        const line = roundMoney(c.unitPrice * c.qty);
        return `
          <div class="cart-row">
            <div class="cart-row-top">
              <span class="cart-row-name">${escapeHtml(c.name)}</span>
              <span class="tabular" style="font-weight:700;white-space:nowrap;">${fmtMoney(line)}</span>
            </div>
            <div class="cart-row-bottom">
              <span style="font-size:12px;color:var(--ink-muted);" class="tabular">${fmtMoney(c.unitPrice)} × ${c.qty}</span>
              <div class="qty-ctrl">
                <button class="qty-btn" data-qty-id="${c.productId}" data-delta="-1">−</button>
                <span class="qty-val tabular">${c.qty}</span>
                <button class="qty-btn" data-qty-id="${c.productId}" data-delta="1">+</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    const total = roundMoney(cart.reduce((s, c) => s + roundMoney(c.unitPrice * c.qty), 0));
    const cost = roundMoney(cart.reduce((s, c) => s + roundMoney(c.unitCost * c.qty), 0));
    const profit = roundMoney(total - cost);

    $('cart-total').textContent = fmtMoney(total);
    $('cart-profit').textContent = (profit >= 0 ? '+' : '') + fmtMoney(profit);
    $('pay-cash-btn').classList.toggle('active', payMethod === 'cash');
    $('pay-card-btn').classList.toggle('active', payMethod === 'card');
    $('cash-area').style.display = payMethod === 'cash' ? 'block' : 'none';

    const rec = parseFloat($('cash-received').value);
    const change = !isNaN(rec) && rec >= total ? roundMoney(rec - total) : 0;
    $('cash-change').textContent = fmtMoney(change);
    $('btn-complete-sale').disabled = cart.length === 0;
  }

  function completeSale() {
    const dict = t();
    if (!cart.length) return;
    if (!state.currentShift || state.currentShift.status !== 'open') {
      openModal(dict.pos.shiftClosedWarn, `<p>${dict.pos.shiftClosedWarn}</p>`, [
        { label: dict.common.cancel },
        { label: dict.pos.openShiftNow, cls: 'btn-primary', onClick: () => { openNewShift(200); closeModal(); } }
      ]);
      return;
    }

    const items = cart.map((c) => {
      const rev = roundMoney(c.unitPrice * c.qty);
      const cst = roundMoney(c.unitCost * c.qty);
      return {
        productId: c.productId,
        name: c.name,
        qty: c.qty,
        unitCost: c.unitCost,
        unitPrice: c.unitPrice,
        lineRevenue: rev,
        lineCost: cst,
        lineProfit: roundMoney(rev - cst)
      };
    });

    const totalRevenue = roundMoney(items.reduce((s, i) => s + i.lineRevenue, 0));
    const totalCost = roundMoney(items.reduce((s, i) => s + i.lineCost, 0));
    const totalProfit = roundMoney(totalRevenue - totalCost);

    let cashReceived = totalRevenue;
    if (payMethod === 'cash') {
      const raw = parseFloat($('cash-received').value);
      cashReceived = !isNaN(raw) && raw >= totalRevenue ? roundMoney(raw) : totalRevenue;
    }

    const sale = {
      id: uid('sale'),
      receiptNo: String(state.nextReceiptNum++).padStart(6, '0'),
      timestamp: new Date().toISOString(),
      shiftId: state.currentShift.id,
      items: items,
      totalRevenue: totalRevenue,
      totalCost: totalCost,
      totalProfit: totalProfit,
      paymentMethod: payMethod,
      cashReceived: cashReceived,
      change: roundMoney(cashReceived - totalRevenue),
      refunded: false
    };

    // Deduct stock
    items.forEach((it) => {
      const p = state.products.find((pr) => pr.id === it.productId);
      if (p) p.stock = Math.round((p.stock - it.qty) * 1000) / 1000;
    });

    state.sales.unshift(sale);
    cart = [];
    $('cash-received').value = '';
    persist();
    renderPOS();
    showToast(dict.pos.saleSuccess + ' ' + fmtMoney(totalRevenue), 'ok');
    showReceiptModal(sale);
  }

  function showReceiptModal(sale) {
    const dict = t();
    const linesHtml = sale.items.map((i) => `
      <div class="receipt-line">
        <span>${escapeHtml(i.name)} × ${i.qty}</span>
        <span class="tabular">${fmtMoney(i.lineRevenue)}</span>
      </div>
    `).join('');

    const html = `
      <div class="receipt-paper">
        <div class="receipt-center">
          <strong style="font-size:15px;">${escapeHtml(state.settings.shopName || 'Solin')}</strong><br/>
          <span>${escapeHtml(state.settings.shopAddress || '')}</span><br/>
          <span>${escapeHtml(state.settings.shopPhone || '')}</span>
        </div>
        <div class="receipt-hr"></div>
        <div class="receipt-line"><span>${dict.pos.receiptNo}</span><span>#${sale.receiptNo}</span></div>
        <div class="receipt-line"><span>${dict.history.colDate}</span><span>${fmtDateTime(sale.timestamp)}</span></div>
        <div class="receipt-line"><span>${dict.pos.paymentMethod}</span><span>${sale.paymentMethod === 'cash' ? dict.pos.cash : dict.pos.card}</span></div>
        <div class="receipt-hr"></div>
        ${linesHtml}
        <div class="receipt-hr"></div>
        <div class="receipt-line" style="font-weight:700;font-size:14px;">
          <span>${dict.pos.subtotal}</span>
          <span class="tabular">${fmtMoney(sale.totalRevenue)}</span>
        </div>
        ${sale.paymentMethod === 'cash' ? `
          <div class="receipt-line"><span>${dict.pos.received}</span><span class="tabular">${fmtMoney(sale.cashReceived)}</span></div>
          <div class="receipt-line"><span>${dict.pos.change}</span><span class="tabular">${fmtMoney(sale.change)}</span></div>
        ` : ''}
        <div class="receipt-hr"></div>
        <div class="receipt-line" style="color:var(--green);font-weight:700;">
          <span>${dict.pos.profitEstimate}</span>
          <span class="tabular">+${fmtMoney(sale.totalProfit)}</span>
        </div>
      </div>
    `;
    openModal(dict.pos.receiptNo + ' #' + sale.receiptNo, html, [
      { label: dict.common.print, onClick: () => window.print() },
      { label: dict.common.close, cls: 'btn-primary' }
    ]);
  }

  // ================= PRODUCTS VIEW =================
  function renderProducts() {
    const dict = t();
    const totalValue = roundMoney(state.products.reduce((s, p) => s + Math.max(0, p.stock) * p.salePrice, 0));
    const lowCount = state.products.filter((p) => p.stock <= 5).length;

    $('prod-kpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">${dict.products.totalItems}</div>
        <div class="kpi-value tabular">${state.products.length}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${dict.products.totalStockValue}</div>
        <div class="kpi-value tabular">${fmtMoney(totalValue)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${dict.products.lowStockCount}</div>
        <div class="kpi-value tabular ${lowCount ? 'red' : 'green'}">${lowCount}</div>
      </div>
    `;

    const q = $('prod-search').value.trim().toLowerCase();
    const list = state.products.filter((p) =>
      !q || p.name.toLowerCase().includes(q) || p.barcode.includes(q) || p.category.toLowerCase().includes(q)
    );

    $('prod-tbody').innerHTML = list.map((p) => {
      const profit = roundMoney(p.salePrice - p.costPrice);
      const pct = p.costPrice > 0 ? Math.round((profit / p.costPrice) * 100) : 0;
      const pCls = profit >= 0 ? 'badge-green' : 'badge-red';
      const sCls = p.stock <= 0 ? 'badge-red' : (p.stock <= 5 ? 'badge-amber' : 'badge-slate');
      return `
        <tr>
          <td style="font-weight:600;">${escapeHtml(p.name)}</td>
          <td class="tabular" style="color:var(--ink-muted);">${escapeHtml(p.barcode)}</td>
          <td>${escapeHtml(p.category)}</td>
          <td class="tabular">${fmtMoney(p.costPrice)}</td>
          <td class="tabular" style="font-weight:700;">${fmtMoney(p.salePrice)}</td>
          <td><span class="badge ${pCls} tabular">${profit >= 0 ? '+' : ''}${fmtMoney(profit)} (${pct}%)</span></td>
          <td><span class="badge ${sCls} tabular">${p.stock} ${dict.common[p.unit] || p.unit}</span></td>
          <td style="white-space:nowrap;">
            <button class="btn btn-sm" data-edit-prod="${p.id}">${dict.common.edit}</button>
            <button class="btn btn-danger btn-sm" data-del-prod="${p.id}">✕</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function openProductModal(prod) {
    const dict = t();
    const isEdit = !!prod;
    const p = prod || {
      name: '',
      barcode: '487000' + Math.floor(1000000 + Math.random() * 8999999),
      category: 'Напитки',
      unit: 'pcs',
      costPrice: 20,
      salePrice: 30,
      stock: 10
    };

    const html = `
      <div class="form-grid">
        <div class="form-group full">
          <label class="form-label">${dict.products.fieldName}</label>
          <input class="input" id="mp-name" value="${escapeHtml(p.name)}" />
        </div>
        <div class="form-group">
          <label class="form-label">${dict.products.fieldBarcode}</label>
          <input class="input tabular" id="mp-barcode" value="${escapeHtml(p.barcode)}" />
        </div>
        <div class="form-group">
          <label class="form-label">${dict.products.fieldCategory}</label>
          <input class="input" id="mp-cat" value="${escapeHtml(p.category)}" />
        </div>
        <div class="form-group">
          <label class="form-label">${dict.products.fieldCost}</label>
          <input class="input tabular" type="number" step="0.5" min="0" id="mp-cost" value="${p.costPrice}" />
        </div>
        <div class="form-group">
          <label class="form-label">${dict.products.fieldPrice}</label>
          <input class="input tabular" type="number" step="0.5" min="0" id="mp-price" value="${p.salePrice}" />
        </div>
        <div class="form-group full">
          <div class="profit-preview-box" id="mp-profit-box">
            <span id="mp-profit-lbl">${dict.products.profitPreview}</span>
            <span class="tabular" id="mp-profit-val">+10</span>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">${dict.products.fieldStock}</label>
          <input class="input tabular" type="number" step="1" id="mp-stock" value="${p.stock}" />
        </div>
        <div class="form-group">
          <label class="form-label">${dict.products.fieldUnit}</label>
          <select class="select" id="mp-unit">
            <option value="pcs" ${p.unit === 'pcs' ? 'selected' : ''}>${dict.common.pcs}</option>
            <option value="kg" ${p.unit === 'kg' ? 'selected' : ''}>${dict.common.kg}</option>
            <option value="l" ${p.unit === 'l' ? 'selected' : ''}>${dict.common.l}</option>
          </select>
        </div>
      </div>
    `;

    openModal(isEdit ? dict.products.editProduct : dict.products.addProduct, html, [
      { label: dict.common.cancel },
      {
        label: dict.common.save,
        cls: 'btn-primary',
        onClick: () => {
          const name = $('mp-name').value.trim();
          if (!name) return;
          const obj = {
            id: isEdit ? p.id : uid('p'),
            name: name,
            barcode: $('mp-barcode').value.trim() || ('487' + Date.now().toString().slice(-10)),
            category: $('mp-cat').value.trim() || 'Разное',
            costPrice: roundMoney($('mp-cost').value),
            salePrice: roundMoney($('mp-price').value),
            stock: Number($('mp-stock').value) || 0,
            unit: $('mp-unit').value,
            updatedAt: new Date().toISOString()
          };
          if (isEdit) {
            const idx = state.products.findIndex((x) => x.id === p.id);
            if (idx >= 0) state.products[idx] = obj;
          } else {
            state.products.unshift(obj);
          }
          persist();
          closeModal();
          renderProducts();
          showToast(dict.status.saved, 'ok');
        }
      }
    ]);

    const updateProfitPreview = () => {
      const cost = roundMoney($('mp-cost').value);
      const price = roundMoney($('mp-price').value);
      const diff = roundMoney(price - cost);
      const pct = cost > 0 ? Math.round((diff / cost) * 100) : 0;
      const box = $('mp-profit-box');
      box.classList.toggle('loss', diff < 0);
      $('mp-profit-lbl').textContent = diff < 0 ? dict.products.lossWarn : dict.products.profitPreview;
      $('mp-profit-val').textContent = (diff >= 0 ? '+' : '') + fmtMoney(diff) + ` (${pct}%)`;
    };
    $('mp-cost').addEventListener('input', updateProfitPreview);
    $('mp-price').addEventListener('input', updateProfitPreview);
    updateProfitPreview();
  }

  // ================= SHIFT & PROFIT VIEW =================
  function computeShiftStats(shiftId) {
    const sales = state.sales.filter((s) => s.shiftId === shiftId && !s.refunded);
    const revenue = roundMoney(sales.reduce((s, r) => s + r.totalRevenue, 0));
    const cost = roundMoney(sales.reduce((s, r) => s + r.totalCost, 0));
    const netProfit = roundMoney(revenue - cost);
    const cashTotal = roundMoney(sales.filter((s) => s.paymentMethod === 'cash').reduce((s, r) => s + r.totalRevenue, 0));
    const cardTotal = roundMoney(sales.filter((s) => s.paymentMethod === 'card').reduce((s, r) => s + r.totalRevenue, 0));
    const margin = revenue > 0 ? Math.round((netProfit / revenue) * 100) : 0;
    const avgCheck = sales.length ? roundMoney(revenue / sales.length) : 0;

    // Top products by profit
    const byProd = new Map();
    sales.forEach((s) => {
      s.items.forEach((it) => {
        const cur = byProd.get(it.name) || { name: it.name, qty: 0, revenue: 0, profit: 0 };
        cur.qty += it.qty;
        cur.revenue = roundMoney(cur.revenue + it.lineRevenue);
        cur.profit = roundMoney(cur.profit + it.lineProfit);
        byProd.set(it.name, cur);
      });
    });
    const top = Array.from(byProd.values()).sort((a, b) => b.profit - a.profit).slice(0, 6);

    return { salesCount: sales.length, revenue, cost, netProfit, cashTotal, cardTotal, margin, avgCheck, top };
  }

  function openNewShift(openingCash) {
    state.currentShift = {
      id: uid('shift'),
      openedAt: new Date().toISOString(),
      closedAt: null,
      openingCash: roundMoney(openingCash),
      status: 'open'
    };
    persist();
    updateStatusBar();
    showToast(t().shift.shiftOpenedToast, 'ok');
    renderShift();
  }

  function renderShift() {
    const dict = t();
    const open = state.currentShift && state.currentShift.status === 'open';
    const shift = state.currentShift;

    if (!open) {
      $('shift-hero-wrap').innerHTML = `
        <div class="profit-hero" style="background:var(--sidebar);border-color:#0F1316;">
          <div>
            <div class="profit-hero-label">${dict.status.shiftClosed}</div>
            <div class="profit-hero-value">${dict.shift.openShift}</div>
          </div>
          <button class="btn btn-success btn-lg" id="btn-open-shift-now">${dict.shift.openShift}</button>
        </div>
      `;
      $('btn-open-shift-now').onclick = () => openNewShift(200);
      $('shift-kpis').innerHTML = '';
      $('shift-top-list').innerHTML = `<div style="color:var(--ink-muted);font-size:13px;">${dict.shift.noSalesYet}</div>`;
    } else {
      const st = computeShiftStats(shift.id);
      const isProfit = st.netProfit >= 0;
      const pctBar = Math.max(0, Math.min(100, st.margin));
      $('shift-hero-wrap').innerHTML = `
        <div class="profit-hero ${isProfit ? '' : 'loss'}">
          <div class="profit-hero-top">
            <div>
              <div class="profit-hero-label">${isProfit ? dict.shift.netProfitHero : dict.shift.netLossHero} · ${dict.shift.openedAt} ${fmtDateTime(shift.openedAt)}</div>
              <div class="profit-hero-value tabular">${isProfit ? '+' : ''}${fmtMoney(st.netProfit)}</div>
            </div>
            <div class="profit-hero-meta">
              <div class="hero-chip">${dict.shift.marginLabel}: ${st.margin}%</div>
              <div class="hero-chip">${dict.shift.expectedCash}: ${fmtMoney(shift.openingCash + st.cashTotal)}</div>
              <button class="btn btn-lg" style="background:#FFFFFF;color:var(--brand-dark);border:0;" id="btn-close-shift-z">${dict.shift.closeShift}</button>
            </div>
          </div>
          <div class="margin-bar-wrap">
            <div class="margin-bar-track"><div class="margin-bar-fill" style="width:${pctBar}%;"></div></div>
            <div class="margin-bar-labels">
              <span>${dict.shift.costOfGoods}: ${fmtMoney(st.cost)}</span>
              <span>${dict.shift.revenue}: ${fmtMoney(st.revenue)}</span>
            </div>
          </div>
        </div>
      `;
      $('btn-close-shift-z').onclick = () => openCloseShiftModal(shift, st);

      $('shift-kpis').innerHTML = `
        <div class="kpi-card">
          <div class="kpi-label">${dict.shift.revenue}</div>
          <div class="kpi-value tabular">${fmtMoney(st.revenue)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${dict.shift.costOfGoods}</div>
          <div class="kpi-value tabular">${fmtMoney(st.cost)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${dict.shift.receiptsCount}</div>
          <div class="kpi-value tabular">${st.salesCount}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${dict.shift.cashSales} / ${dict.shift.cardSales}</div>
          <div class="kpi-value tabular" style="font-size:16px;">${fmtMoney(st.cashTotal)} / ${fmtMoney(st.cardTotal)}</div>
        </div>
      `;

      $('shift-top-list').innerHTML = st.top.length ? `
        <table>
          <thead><tr><th>${dict.products.colName}</th><th>${dict.shift.qtySold}</th><th>${dict.products.colProfit}</th></tr></thead>
          <tbody>
            ${st.top.map((r) => `
              <tr>
                <td style="font-weight:600;">${escapeHtml(r.name)}</td>
                <td class="tabular">${r.qty}</td>
                <td><span class="badge badge-green tabular">+${fmtMoney(r.profit)}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : `<div style="color:var(--ink-muted);font-size:13px;">${dict.shift.noSalesYet}</div>`;
    }

    $('shift-archive-list').innerHTML = state.shifts.length ? `
      <table>
        <thead><tr><th>${dict.shift.closedAt}</th><th>${dict.shift.revenue}</th><th>${dict.products.colProfit}</th></tr></thead>
        <tbody>
          ${state.shifts.map((sh) => `
            <tr>
              <td class="tabular" style="font-size:12px;">${fmtDateTime(sh.closedAt)}</td>
              <td class="tabular">${fmtMoney(sh.revenue)}</td>
              <td><span class="badge badge-green tabular">+${fmtMoney(sh.netProfit)}</span></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    ` : `<div style="color:var(--ink-muted);font-size:13px;">${dict.shift.noPastShifts}</div>`;
  }

  function openCloseShiftModal(shift, st) {
    const dict = t();
    const html = `
      <p style="margin:0 0 12px;color:var(--ink-muted);font-size:13px;">${dict.shift.zReportSubtitle}</p>
      <div class="receipt-paper">
        <div class="receipt-center"><strong>${dict.shift.zReportTitle}</strong></div>
        <div class="receipt-hr"></div>
        <div class="receipt-line"><span>${dict.shift.openedAt}</span><span>${fmtDateTime(shift.openedAt)}</span></div>
        <div class="receipt-line"><span>${dict.shift.receiptsCount}</span><span>${st.salesCount}</span></div>
        <div class="receipt-line"><span>${dict.shift.revenue}</span><span class="tabular">${fmtMoney(st.revenue)}</span></div>
        <div class="receipt-line"><span>${dict.shift.costOfGoods}</span><span class="tabular">${fmtMoney(st.cost)}</span></div>
        <div class="receipt-hr"></div>
        <div class="receipt-line" style="font-size:15px;font-weight:800;color:var(--green);">
          <span>${dict.shift.netProfitHero}</span>
          <span class="tabular">+${fmtMoney(st.netProfit)}</span>
        </div>
        <div class="receipt-hr"></div>
        <div class="receipt-line"><span>${dict.shift.cashSales}</span><span class="tabular">${fmtMoney(st.cashTotal)}</span></div>
        <div class="receipt-line"><span>${dict.shift.cardSales}</span><span class="tabular">${fmtMoney(st.cardTotal)}</span></div>
        <div class="receipt-line"><span>${dict.shift.expectedCash}</span><span class="tabular">${fmtMoney(shift.openingCash + st.cashTotal)}</span></div>
      </div>
    `;
    openModal(dict.shift.zReportTitle, html, [
      { label: dict.common.cancel },
      {
        label: dict.shift.confirmClose,
        cls: 'btn-success',
        onClick: () => {
          state.shifts.unshift({
            id: shift.id,
            openedAt: shift.openedAt,
            closedAt: new Date().toISOString(),
            openingCash: shift.openingCash,
            status: 'closed',
            salesCount: st.salesCount,
            revenue: st.revenue,
            costOfGoods: st.cost,
            netProfit: st.netProfit,
            cashTotal: st.cashTotal,
            cardTotal: st.cardTotal
          });
          state.currentShift = null;
          persist();
          closeModal();
          updateStatusBar();
          renderShift();
          showToast(dict.shift.shiftClosedToast, 'ok');
        }
      }
    ]);
  }

  // ================= HISTORY VIEW =================
  function renderHistory() {
    const dict = t();
    const q = $('hist-search').value.trim().toLowerCase();
    const list = state.sales.filter((s) => {
      if (!q) return true;
      return s.receiptNo.includes(q) || s.items.some((i) => i.name.toLowerCase().includes(q));
    });

    const sum = roundMoney(list.filter((s) => !s.refunded).reduce((a, b) => a + b.totalRevenue, 0));
    const prof = roundMoney(list.filter((s) => !s.refunded).reduce((a, b) => a + b.totalProfit, 0));
    $('hist-summary').textContent = `${dict.history.totalShown}: ${list.length} · ${dict.history.sumShown}: ${fmtMoney(sum)} · ${dict.history.profitShown}: +${fmtMoney(prof)}`;

    $('hist-tbody').innerHTML = list.length ? list.map((s) => `
      <tr style="${s.refunded ? 'opacity:0.55;' : ''}">
        <td style="font-weight:700;" class="tabular">#${s.receiptNo}</td>
        <td class="tabular" style="font-size:12px;">${fmtDateTime(s.timestamp)}</td>
        <td style="max-width:240px;">${escapeHtml(s.items.map((i) => i.name + ' ×' + i.qty).join(', '))}</td>
        <td><span class="badge badge-slate">${s.paymentMethod === 'cash' ? dict.pos.cash : dict.pos.card}</span></td>
        <td class="tabular" style="font-weight:700;">${fmtMoney(s.totalRevenue)}</td>
        <td><span class="badge ${s.refunded ? 'badge-red' : 'badge-green'} tabular">${s.refunded ? dict.history.refunded : '+' + fmtMoney(s.totalProfit)}</span></td>
        <td style="white-space:nowrap;">
          <button class="btn btn-sm" data-view-sale="${s.id}">${dict.history.viewReceipt}</button>
          ${!s.refunded ? `<button class="btn btn-danger btn-sm" data-refund-sale="${s.id}">${dict.history.refund}</button>` : ''}
        </td>
      </tr>
    `).join('') : `<tr><td colspan="7" style="text-align:center;color:var(--ink-muted);padding:24px;">${dict.history.noReceipts}</td></tr>`;
  }

  // ================= BACKUP VIEW =================
  function renderBackup() {
    const dict = t();
    $('bk-last-info').textContent = dict.backup.lastBackup + ': ' + (state.lastBackupAt ? fmtDateTime(state.lastBackupAt) : dict.backup.never);
    const snaps = loadSnapshots();
    $('bk-snaps-list').innerHTML = snaps.length ? `
      <table>
        <thead><tr><th>${dict.backup.exportedAt}</th><th>${dict.backup.productsCount}</th><th>${dict.backup.salesCount}</th><th></th></tr></thead>
        <tbody>
          ${snaps.map((sn) => `
            <tr>
              <td class="tabular">${fmtDateTime(sn.createdAt)}</td>
              <td class="tabular">${sn.productsCount}</td>
              <td class="tabular">${sn.salesCount}</td>
              <td style="text-align:right;"><button class="btn btn-sm" data-restore-snap="${sn.id}">${dict.backup.restoreBtn}</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    ` : `<div style="color:var(--ink-muted);font-size:13px;">${dict.backup.noSnapshots}</div>`;
  }

  function handleBackupFile(file) {
    const dict = t();
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const check = window.SolinBackup.validateEnvelope(parsed);
        if (!check.valid) {
          showToast(dict.backup.invalidFile, 'err');
          return;
        }
        const env = check.envelope;
        const html = `
          <div class="profit-preview-box ${check.checksumOk ? '' : 'loss'}" style="margin-bottom:12px;">
            <span>${check.checksumOk ? dict.backup.checksumOk : dict.backup.checksumFail}</span>
          </div>
          <div class="receipt-paper">
            <div class="receipt-line"><span>${dict.backup.exportedAt}</span><span>${fmtDateTime(env.exportedAt)}</span></div>
            <div class="receipt-line"><span>${dict.backup.productsCount}</span><span>${check.counts.products}</span></div>
            <div class="receipt-line"><span>${dict.backup.salesCount}</span><span>${check.counts.sales}</span></div>
            <div class="receipt-line"><span>${dict.backup.shiftsCount}</span><span>${check.counts.shifts}</span></div>
          </div>
        `;
        openModal(dict.backup.previewTitle, html, [
          { label: dict.common.cancel },
          {
            label: dict.backup.modeMerge,
            onClick: () => {
              state.products = window.SolinBackup.mergeRecords(state.products, env.data.products, 'id');
              state.sales = window.SolinBackup.mergeRecords(state.sales, env.data.sales, 'id');
              state.shifts = window.SolinBackup.mergeRecords(state.shifts, env.data.shifts, 'id');
              persist();
              closeModal();
              applyI18n();
              renderCurrentView();
              showToast(dict.backup.restoreDone, 'ok');
            }
          },
          {
            label: dict.backup.modeReplace,
            cls: 'btn-primary',
            onClick: () => {
              state.products = env.data.products || [];
              state.sales = env.data.sales || [];
              state.shifts = env.data.shifts || [];
              state.currentShift = env.data.currentShift || null;
              if (env.data.settings) state.settings = Object.assign({}, state.settings, env.data.settings);
              persist();
              closeModal();
              applyI18n();
              renderCurrentView();
              showToast(dict.backup.restoreDone, 'ok');
            }
          }
        ]);
      } catch (_) {
        showToast(dict.backup.invalidFile, 'err');
      }
    };
    reader.readAsText(file);
  }

  // Help (?) Modal
  function openHelpModal() {
    const dict = t();
    const h = dict.help[currentView] || dict.help.pos;
    const html = `
      <ol style="margin:0 0 12px;padding-left:20px;display:flex;flex-direction:column;gap:8px;font-size:14px;">
        ${h.items.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}
      </ol>
      <div class="tip-banner" style="margin:0;">
        <div class="tip-banner-left"><span class="tip-badge">!</span><span>${escapeHtml(h.tip)}</span></div>
      </div>
    `;
    openModal(h.title, html, [{ label: dict.common.gotIt, cls: 'btn-primary' }]);
  }

  // Event Wiring
  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-view]');
    if (navBtn) return switchView(navBtn.getAttribute('data-view'));

    const langBtn = e.target.closest('[data-lang]');
    if (langBtn) {
      state.settings.lang = langBtn.getAttribute('data-lang');
      persist();
      applyI18n();
      renderCurrentView();
      return;
    }

    const curBtn = e.target.closest('[data-currency]');
    if (curBtn) {
      state.settings.currency = curBtn.getAttribute('data-currency');
      persist();
      applyI18n();
      renderCurrentView();
      return;
    }

    const catBtn = e.target.closest('[data-cat]');
    if (catBtn) {
      activeCategory = catBtn.getAttribute('data-cat');
      renderPOS();
      return;
    }

    const addBtn = e.target.closest('[data-add-id]');
    if (addBtn) {
      addToCart(addBtn.getAttribute('data-add-id'));
      return;
    }

    const qtyBtn = e.target.closest('[data-qty-id]');
    if (qtyBtn) {
      const id = qtyBtn.getAttribute('data-qty-id');
      const delta = Number(qtyBtn.getAttribute('data-delta'));
      const item = cart.find((c) => c.productId === id);
      if (item) {
        item.qty += delta;
        if (item.qty <= 0) cart = cart.filter((c) => c.productId !== id);
        renderPOS();
      }
      return;
    }

    const editProd = e.target.closest('[data-edit-prod]');
    if (editProd) {
      const p = state.products.find((x) => x.id === editProd.getAttribute('data-edit-prod'));
      if (p) openProductModal(p);
      return;
    }

    const delProd = e.target.closest('[data-del-prod]');
    if (delProd) {
      const id = delProd.getAttribute('data-del-prod');
      openModal(t().common.delete, `<p>${t().products.deleteConfirm}</p>`, [
        { label: t().common.cancel },
        {
          label: t().common.delete,
          cls: 'btn-danger',
          onClick: () => {
            state.products = state.products.filter((x) => x.id !== id);
            persist();
            closeModal();
            renderProducts();
          }
        }
      ]);
      return;
    }

    const viewSale = e.target.closest('[data-view-sale]');
    if (viewSale) {
      const s = state.sales.find((x) => x.id === viewSale.getAttribute('data-view-sale'));
      if (s) showReceiptModal(s);
      return;
    }

    const refundSale = e.target.closest('[data-refund-sale]');
    if (refundSale) {
      const id = refundSale.getAttribute('data-refund-sale');
      openModal(t().history.refund, `<p>${t().history.refundConfirm}</p>`, [
        { label: t().common.cancel },
        {
          label: t().history.refund,
          cls: 'btn-danger',
          onClick: () => {
            const s = state.sales.find((x) => x.id === id);
            if (s && !s.refunded) {
              s.refunded = true;
              s.items.forEach((it) => {
                const p = state.products.find((pr) => pr.id === it.productId);
                if (p) p.stock += it.qty;
              });
              persist();
            }
            closeModal();
            renderHistory();
          }
        }
      ]);
      return;
    }

    const restoreSnap = e.target.closest('[data-restore-snap]');
    if (restoreSnap) {
      const sn = loadSnapshots().find((x) => x.id === restoreSnap.getAttribute('data-restore-snap'));
      if (sn && sn.data) {
        state = JSON.parse(JSON.stringify(sn.data));
        persist();
        applyI18n();
        renderBackup();
        showToast(t().backup.restoreDone, 'ok');
      }
      return;
    }
  });

  $('pos-scan-input').addEventListener('input', () => renderPOS());
  $('pos-scan-btn').addEventListener('click', () => {
    const val = $('pos-scan-input').value.trim();
    if (val) handleBarcodeScan(val);
    $('pos-scan-input').value = '';
    renderPOS();
  });
  $('btn-clear-cart').addEventListener('click', () => { cart = []; renderCart(); });
  $('pay-cash-btn').addEventListener('click', () => { payMethod = 'cash'; renderCart(); });
  $('pay-card-btn').addEventListener('click', () => { payMethod = 'card'; renderCart(); });
  $('cash-received').addEventListener('input', () => renderCart());
  $('btn-exact-cash').addEventListener('click', () => {
    const total = roundMoney(cart.reduce((s, c) => s + roundMoney(c.unitPrice * c.qty), 0));
    $('cash-received').value = total;
    renderCart();
  });
  $('btn-complete-sale').addEventListener('click', completeSale);

  $('prod-search').addEventListener('input', () => renderProducts());
  $('btn-add-product').addEventListener('click', () => openProductModal(null));
  $('hist-search').addEventListener('input', () => renderHistory());

  $('btn-export-backup').addEventListener('click', () => {
    const res = window.SolinBackup.exportToFile(state);
    state.lastBackupAt = res.exportedAt;
    persist();
    renderBackup();
    showToast(res.filename, 'ok');
  });
  $('btn-import-backup').addEventListener('click', () => $('backup-file-input').click());
  $('backup-file-input').addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleBackupFile(e.target.files[0]);
      e.target.value = '';
    }
  });
  $('btn-save-snapshot').addEventListener('click', () => {
    saveSnapshot(state);
    renderBackup();
    showToast(t().backup.snapshotSaved, 'ok');
  });

  $('btn-save-shop').addEventListener('click', () => {
    state.settings.shopName = $('set-shop-name').value.trim() || 'Solin Market';
    state.settings.shopAddress = $('set-shop-addr').value.trim();
    state.settings.shopPhone = $('set-shop-phone').value.trim();
    persist();
    updateHeaderAndTip();
    showToast(t().status.saved, 'ok');
  });
  $('set-scan-sound').addEventListener('change', (e) => {
    state.settings.scannerSound = e.target.checked;
    scanner.setSound(e.target.checked);
    persist();
  });
  $('btn-test-scan').addEventListener('click', () => scanner.simulateScan('4870001000012'));
  $('btn-mark-connected').addEventListener('click', () => {
    scanner.setConnected(true, { source: 'manual' });
    updateHeaderAndTip();
    showToast(t().status.scannerConnected, 'ok');
  });
  $('btn-mark-disconnected').addEventListener('click', () => {
    scanner.setConnected(false, { source: 'manual' });
    updateHeaderAndTip();
    showToast(t().status.scannerDisconnected, 'err');
  });
  $('btn-reset-demo').addEventListener('click', () => {
    openModal(t().settings.resetDemoTitle, `<p>${t().settings.resetConfirm}</p>`, [
      { label: t().common.cancel },
      {
        label: t().settings.resetDemoBtn,
        cls: 'btn-danger',
        onClick: () => {
          state = createDemoState();
          cart = [];
          persist();
          closeModal();
          applyI18n();
          renderCurrentView();
          showToast(t().status.saved, 'ok');
        }
      }
    ]);
  });

  // Status bar scanner quick toggle/test
  $('status-scanner-pill').addEventListener('click', () => {
    if (!scanner.connected) {
      scanner.setConnected(true, { source: 'manual' });
      scanner.playBeep(true);
      showToast(t().status.scannerConnected, 'ok');
    } else {
      scanner.setConnected(false, { source: 'manual' });
      showToast(t().status.scannerDisconnected, 'err');
    }
    updateHeaderAndTip();
  });

  // Help & Tip controls
  $('btn-open-help').addEventListener('click', openHelpModal);
  $('footer-help-btn').addEventListener('click', openHelpModal);
  $('btn-toggle-tip').addEventListener('click', () => {
    tipDismissed = !tipDismissed;
    updateHeaderAndTip();
  });
  $('footer-tip-btn').addEventListener('click', () => {
    tipDismissed = false;
    updateHeaderAndTip();
  });
  $('btn-hide-tip').addEventListener('click', () => {
    tipDismissed = true;
    updateHeaderAndTip();
  });

  $('modal-close-x').addEventListener('click', closeModal);
  $('modal-backdrop').addEventListener('click', (e) => {
    if (e.target === $('modal-backdrop')) closeModal();
  });

  // Global cashier hotkeys: F2 search/scan, F9 pay, Esc close modal
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
      e.preventDefault();
      if (currentView !== 'pos') switchView('pos');
      $('pos-scan-input').focus();
    } else if (e.key === 'F9') {
      e.preventDefault();
      if (currentView === 'pos' && cart.length > 0) completeSale();
    } else if (e.key === 'Escape') {
      closeModal();
    }
  });

  // Boot
  applyI18n();
  renderPOS();
})();
