/* Sello — Sales History / Receipts View
 * Exposes window.YK_VIEWS.receipts
 */
(function () {
  'use strict';

  window.YK_VIEWS = window.YK_VIEWS || {};

  var state = {
    search: '',
    period: 'all',     // all | today | 7d | 30d
    payment: 'all',    // all | cash | card | transfer
    status: 'all'      // all | completed | refunded
  };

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

  function getReceipts() {
    var s = store();
    var list = [];
    if (typeof s.getReceipts === 'function') {
      list = s.getReceipts() || [];
    } else if (s.state && Array.isArray(s.state.receipts)) {
      list = s.state.receipts;
    } else if (Array.isArray(s.receipts)) {
      list = s.receipts;
    }
    // Sort newest first without mutating store array
    return list.slice().sort(function (a, b) {
      return getReceiptTimestamp(b) - getReceiptTimestamp(a);
    });
  }

  function getReceiptTimestamp(r) {
    var raw = r.createdAt || r.date || r.timestamp || r.time;
    if (!raw) return 0;
    if (typeof raw === 'number') return raw;
    var parsed = Date.parse(raw);
    return isNaN(parsed) ? 0 : parsed;
  }

  function getReceiptNumber(r) {
    return r.number || r.receiptNumber || r.no || r.code || (r.id != null ? String(r.id) : '—');
  }

  function getReceiptStatus(r) {
    if (r.refunded === true || r.status === 'refunded' || r.isRefunded === true) {
      return 'refunded';
    }
    return 'completed';
  }

  function getReceiptPayment(r) {
    var p = String(r.paymentMethod || r.payment || r.method || 'cash').toLowerCase();
    if (p === 'card' || p === 'карта' || p === 'корт') return 'card';
    if (p === 'transfer' || p === 'перевод' || p === 'интиқол' || p === 'qr') return 'transfer';
    return 'cash';
  }

  function getReceiptTotalBase(r) {
    return Number(r.total != null ? r.total : (r.totalBase != null ? r.totalBase : (r.amount || 0))) || 0;
  }

  function getReceiptItems(r) {
    return Array.isArray(r.items) ? r.items : [];
  }

  function getItemName(item) {
    var a = app();
    if (typeof a.getProductName === 'function') {
      var n = a.getProductName(item);
      if (n) return n;
    }
    if (getLang() === 'tj' && item.nameTj) return item.nameTj;
    return item.nameRu || item.name || item.title || t('receipts.unnamedItem', 'Товар', 'Мол');
  }

  function formatMoney(baseAmount) {
    var a = app();
    if (typeof a.formatMoney === 'function') return a.formatMoney(baseAmount);
    return (Number(baseAmount) || 0).toFixed(2);
  }

  function formatSecondary(baseAmount) {
    var a = app();
    if (typeof a.formatSecondary === 'function') return a.formatSecondary(baseAmount);
    return '';
  }

  function formatDateTime(ts) {
    if (!ts) return '—';
    try {
      var d = new Date(ts);
      var locale = getLang() === 'tj' ? 'tg-TJ' : 'ru-RU';
      return d.toLocaleString(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getPaymentLabel(method) {
    if (method === 'card') return t('payment.card', 'Карта', 'Корт');
    if (method === 'transfer') return t('payment.transfer', 'Перевод', 'Интиқол');
    return t('payment.cash', 'Наличные', 'Нақд');
  }

  function getStatusLabel(status) {
    if (status === 'refunded') return t('receipts.statusRefunded', 'Возврат', 'Бозгашт');
    return t('receipts.statusCompleted', 'Оплачен', 'Пардохт шуд');
  }

  function matchesPeriod(ts, period) {
    if (period === 'all') return true;
    if (!ts) return false;
    var now = new Date();
    if (period === 'today') {
      var startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      return ts >= startToday;
    }
    var days = period === '7d' ? 7 : 30;
    var cutoff = now.getTime() - days * 24 * 60 * 60 * 1000;
    return ts >= cutoff;
  }

  function getItemsSummary(receipt) {
    var items = getReceiptItems(receipt);
    if (items.length === 0) return '—';
    var totalQty = 0;
    var names = [];
    items.forEach(function (it) {
      totalQty += Number(it.qty != null ? it.qty : (it.quantity != null ? it.quantity : 1)) || 1;
      if (names.length < 2) names.push(getItemName(it));
    });
    var more = items.length > 2 ? ' +' + (items.length - 2) : '';
    var qtyLabel = Math.round(totalQty * 100) / 100;
    return {
      title: names.join(', ') + more,
      meta: items.length + ' ' + t('receipts.positions', 'поз.', 'номгӯй') + ' · ' + qtyLabel + ' ' + t('receipts.units', 'ед.', 'воҳ.')
    };
  }

  function fallbackRenderReceiptHTML(receipt) {
    var num = getReceiptNumber(receipt);
    var ts = getReceiptTimestamp(receipt);
    var items = getReceiptItems(receipt);
    var total = getReceiptTotalBase(receipt);
    var pay = getPaymentLabel(getReceiptPayment(receipt));
    var status = getReceiptStatus(receipt);

    var rows = items.map(function (it) {
      var qty = Number(it.qty != null ? it.qty : (it.quantity != null ? it.quantity : 1)) || 1;
      var price = Number(it.price != null ? it.price : (it.sellPrice != null ? it.sellPrice : 0)) || 0;
      var lineTotal = Number(it.total != null ? it.total : price * qty) || 0;
      return (
        '<tr>' +
        '<td>' + escapeHtml(getItemName(it)) + '</td>' +
        '<td style="text-align:right;white-space:nowrap;">' + qty + ' × ' + escapeHtml(formatMoney(price)) + '</td>' +
        '<td style="text-align:right;font-weight:600;white-space:nowrap;">' + escapeHtml(formatMoney(lineTotal)) + '</td>' +
        '</tr>'
      );
    }).join('');

    return [
      '<div style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;color:#0f172a;">',
      '  <div style="text-align:center;margin-bottom:12px;">',
      '    <div style="font-size:16px;font-weight:700;">Sello</div>',
      '    <div style="color:#64748b;font-size:12px;">Чек № ' + escapeHtml(num) + '</div>',
      '    <div style="color:#64748b;font-size:12px;">' + escapeHtml(formatDateTime(ts)) + '</div>',
      status === 'refunded' ? '    <div style="margin-top:6px;display:inline-block;padding:2px 8px;border-radius:4px;background:#fee2e2;color:#991b1b;font-weight:700;">ВОЗВРАТ</div>' : '',
      '  </div>',
      '  <table style="width:100%;border-collapse:collapse;margin:10px 0;font-size:12px;">',
      '    <tbody>' + rows + '</tbody>',
      '  </table>',
      '  <div style="border-top:1px dashed #cbd5e1;padding-top:10px;display:flex;justify-content:space-between;font-weight:700;font-size:15px;">',
      '    <span>' + escapeHtml(t('receipts.total', 'ИТОГО', 'ҲАМАГӢ')) + '</span>',
      '    <span>' + escapeHtml(formatMoney(total)) + '</span>',
      '  </div>',
      '  <div style="margin-top:6px;display:flex;justify-content:space-between;font-size:12px;color:#475569;">',
      '    <span>' + escapeHtml(t('receipts.payment', 'Оплата', 'Пардохт')) + '</span>',
      '    <span>' + escapeHtml(pay) + '</span>',
      '  </div>',
      '</div>'
    ].join('\n');
  }

  function buildReceiptPreviewHTML(receipt) {
    if (window.YK_VIEWS && typeof window.YK_VIEWS.renderReceiptHTML === 'function') {
      try {
        return window.YK_VIEWS.renderReceiptHTML(receipt);
      } catch (err) {
        console.warn('YK_VIEWS.renderReceiptHTML failed, using fallback:', err);
      }
    }
    return fallbackRenderReceiptHTML(receipt);
  }

  function printReceipt(receipt) {
    var a = app();
    if (typeof a.printReceipt === 'function') {
      a.printReceipt(receipt);
      return;
    }
    var html = buildReceiptPreviewHTML(receipt);
    var win = window.open('', '_blank', 'width=380,height=600');
    if (!win) {
      toast(t('receipts.printBlocked', 'Разрешите всплывающие окна для печати', 'Барои чоп тирезаҳои кушодашавандаро иҷозат диҳед'), 'warning');
      return;
    }
    win.document.write(
      '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Чек № ' +
      escapeHtml(getReceiptNumber(receipt)) +
      '</title></head><body style="margin:12px;">' +
      html +
      '<script>window.onload=function(){window.print();};</script></body></html>'
    );
    win.document.close();
  }

  function performRefund(receipt) {
    var s = store();
    if (typeof s.refundReceipt === 'function') {
      s.refundReceipt(receipt.id);
    } else {
      receipt.status = 'refunded';
      receipt.refunded = true;
      receipt.refundedAt = new Date().toISOString();
      if (typeof s.save === 'function') s.save();
    }
    toast(
      t('receipts.refundedToast', 'Оформлен возврат по чеку №', 'Бозгашт барои чеки № анҷом ёфт ') + getReceiptNumber(receipt),
      'success'
    );
    closeModal();
    rerender();
  }

  function openRefundConfirmModal(receipt) {
    var num = getReceiptNumber(receipt);
    var total = getReceiptTotalBase(receipt);
    var html = [
      '<div class="yk-rec-modal-body">',
      '  <p style="margin:0 0 8px;line-height:1.5;color:var(--text-primary,#0f172a);">',
      escapeHtml(t('receipts.refundConfirmText', 'Оформить возврат по чеку', 'Бозгаштро барои чеки')),
      ' <strong>№ ' + escapeHtml(num) + '</strong> ',
      escapeHtml(t('receipts.refundConfirmSum', 'на сумму', 'ба маблағи')),
      ' <strong>' + escapeHtml(formatMoney(total)) + '</strong>?',
      '  </p>',
      '  <div class="yk-rec-hint">' + escapeHtml(t('receipts.refundHint', 'Товары из чека будут автоматически возвращены на склад.', 'Молҳои чек ба таври худкор ба анбор баргардонида мешаванд.')) + '</div>',
      '  <div class="yk-rec-modal-footer">',
      '    <button type="button" class="yk-rec-btn" id="yk-ref-cancel">' + escapeHtml(t('common.cancel', 'Отмена', 'Бекор кардан')) + '</button>',
      '    <button type="button" class="yk-rec-btn yk-rec-btn-danger" id="yk-ref-confirm">' + escapeHtml(t('receipts.confirmRefund', 'Подтвердить возврат', 'Тасдиқи бозгашт')) + '</button>',
      '  </div>',
      '</div>'
    ].join('\n');

    openModal({
      title: t('receipts.refundTitle', 'Возврат чека', 'Бозгашти чек'),
      content: html,
      body: html,
      html: html,
      size: 'sm',
      onOpen: bindConfirm
    });
    setTimeout(bindConfirm, 0);

    var bound = false;
    function bindConfirm() {
      if (bound) return;
      var confirmBtn = document.getElementById('yk-ref-confirm');
      var cancelBtn = document.getElementById('yk-ref-cancel');
      if (!confirmBtn) return;
      bound = true;

      cancelBtn.addEventListener('click', closeModal);
      confirmBtn.addEventListener('click', function () {
        performRefund(receipt);
      });
    }
  }

  function openReceiptDetailModal(receipt) {
    var status = getReceiptStatus(receipt);
    var isRefunded = status === 'refunded';
    var num = getReceiptNumber(receipt);
    var previewHtml = buildReceiptPreviewHTML(receipt);

    var html = [
      '<div class="yk-rec-modal-body">',
      '  <div class="yk-rec-preview-wrap">' + previewHtml + '</div>',
      '  <div class="yk-rec-modal-footer">',
      '    <button type="button" class="yk-rec-btn yk-rec-btn-primary" id="yk-rd-print">' + escapeHtml(t('receipts.print', 'Печать', 'Чоп')) + '</button>',
      !isRefunded
        ? '    <button type="button" class="yk-rec-btn yk-rec-btn-danger-ghost" id="yk-rd-refund">' + escapeHtml(t('receipts.refund', 'Возврат', 'Бозгашт')) + '</button>'
        : '',
      '    <button type="button" class="yk-rec-btn" id="yk-rd-close" style="margin-left:auto;">' + escapeHtml(t('common.close', 'Закрыть', 'Пӯшидан')) + '</button>',
      '  </div>',
      '</div>'
    ].join('\n');

    openModal({
      title: t('receipts.detailTitle', 'Чек №', 'Чеки №') + ' ' + num,
      content: html,
      body: html,
      html: html,
      size: 'md',
      onOpen: bindDetail
    });
    setTimeout(bindDetail, 0);

    var bound = false;
    function bindDetail() {
      if (bound) return;
      var printBtn = document.getElementById('yk-rd-print');
      var refundBtn = document.getElementById('yk-rd-refund');
      var closeBtn = document.getElementById('yk-rd-close');
      if (!printBtn) return;
      bound = true;

      printBtn.addEventListener('click', function () {
        printReceipt(receipt);
      });

      if (refundBtn) {
        refundBtn.addEventListener('click', function () {
          openRefundConfirmModal(receipt);
        });
      }

      if (closeBtn) {
        closeBtn.addEventListener('click', closeModal);
      }
    }
  }

  function ensureStyles() {
    if (document.getElementById('yk-rec-styles')) return;
    var style = document.createElement('style');
    style.id = 'yk-rec-styles';
    style.textContent = [
      '.yk-rec-wrap { display: flex; flex-direction: column; gap: 16px; }',
      '.yk-rec-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }',
      '@media (max-width: 760px) { .yk-rec-summary { grid-template-columns: 1fr; } }',
      '.yk-rec-stat { background: var(--bg-surface, #fff); border: 1px solid var(--border, #e2e8f0); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 4px; }',
      '.yk-rec-stat-label { font-size: 12px; font-weight: 600; color: var(--text-muted, #64748b); text-transform: uppercase; letter-spacing: .03em; }',
      '.yk-rec-stat-value { font-size: 24px; font-weight: 700; color: var(--text-primary, #0f172a); line-height: 1.2; font-variant-numeric: tabular-nums; }',
      '.yk-rec-stat-value.is-danger { color: #b91c1c; }',
      '.yk-rec-stat-sub { font-size: 12px; color: var(--text-muted, #64748b); }',
      '.yk-rec-card { background: var(--bg-surface, #fff); border: 1px solid var(--border, #e2e8f0); border-radius: 12px; overflow: hidden; }',
      '.yk-rec-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--border, #e2e8f0); }',
      '.yk-rec-search-wrap { position: relative; flex: 1 1 220px; min-width: 180px; }',
      '.yk-rec-search-wrap input { width: 100%; padding: 9px 32px 9px 12px; border: 1px solid var(--border, #cbd5e1); border-radius: 8px; font-size: 14px; background: var(--bg-surface, #fff); color: var(--text-primary, #0f172a); box-sizing: border-box; }',
      '.yk-rec-search-wrap input:focus { outline: none; border-color: var(--primary, #2563eb); box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12); }',
      '.yk-rec-clear-btn { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); border: none; background: transparent; color: var(--text-muted, #64748b); cursor: pointer; font-size: 16px; padding: 2px 6px; border-radius: 4px; }',
      '.yk-rec-clear-btn:hover { background: var(--bg-muted, #f1f5f9); color: var(--text-primary, #0f172a); }',
      '.yk-rec-select { padding: 9px 12px; border: 1px solid var(--border, #cbd5e1); border-radius: 8px; font-size: 14px; background: var(--bg-surface, #fff); color: var(--text-primary, #0f172a); }',
      '.yk-rec-table-wrap { width: 100%; overflow-x: auto; }',
      '.yk-rec-table { width: 100%; border-collapse: collapse; font-size: 14px; }',
      '.yk-rec-table th { text-align: left; padding: 11px 14px; font-size: 12px; font-weight: 600; color: var(--text-muted, #64748b); text-transform: uppercase; letter-spacing: .03em; background: var(--bg-subtle, #f8fafc); border-bottom: 1px solid var(--border, #e2e8f0); white-space: nowrap; }',
      '.yk-rec-table td { padding: 12px 14px; border-bottom: 1px solid var(--border-light, #f1f5f9); vertical-align: middle; color: var(--text-primary, #0f172a); }',
      '.yk-rec-table tr:last-child td { border-bottom: none; }',
      '.yk-rec-table tbody tr:hover { background: var(--bg-hover, #f8fafc); }',
      '.yk-rec-table tbody tr.is-refunded td { opacity: 0.78; }',
      '.yk-rec-num-link { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13px; font-weight: 700; color: var(--primary, #2563eb); background: transparent; border: none; padding: 0; cursor: pointer; text-align: left; }',
      '.yk-rec-num-link:hover { text-decoration: underline; }',
      '.yk-rec-date { font-size: 13px; color: var(--text-secondary, #334155); white-space: nowrap; font-variant-numeric: tabular-nums; }',
      '.yk-rec-items-title { font-weight: 500; color: var(--text-primary, #0f172a); max-width: 260px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.yk-rec-items-meta { font-size: 12px; color: var(--text-muted, #64748b); margin-top: 2px; }',
      '.yk-rec-total { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }',
      '.yk-rec-total-main { font-weight: 700; color: var(--text-primary, #0f172a); }',
      '.yk-rec-total-main.is-refunded { text-decoration: line-through; color: var(--text-muted, #64748b); }',
      '.yk-rec-total-sec { font-size: 11px; color: var(--text-muted, #64748b); margin-top: 2px; }',
      '.yk-rec-badge { display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; }',
      '.yk-rec-pay-cash { background: #ecfdf5; color: #065f46; }',
      '.yk-rec-pay-card { background: #eff6ff; color: #1d4ed8; }',
      '.yk-rec-pay-transfer { background: #f5f3ff; color: #6d28d9; }',
      '.yk-rec-status-ok { background: #dcfce7; color: #166534; }',
      '.yk-rec-status-ref { background: #fee2e2; color: #991b1b; }',
      '.yk-rec-row-actions { display: inline-flex; gap: 6px; }',
      '.yk-rec-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--border, #cbd5e1); background: var(--bg-surface, #fff); color: var(--text-primary, #0f172a); border-radius: 8px; padding: 8px 13px; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; transition: all .12s; }',
      '.yk-rec-btn:hover { background: var(--bg-muted, #f1f5f9); }',
      '.yk-rec-btn-primary { background: var(--primary, #2563eb); border-color: var(--primary, #2563eb); color: #fff; }',
      '.yk-rec-btn-primary:hover { filter: brightness(0.95); background: var(--primary, #2563eb); }',
      '.yk-rec-btn-danger { background: #dc2626; border-color: #dc2626; color: #fff; }',
      '.yk-rec-btn-danger:hover { background: #b91c1c; }',
      '.yk-rec-btn-danger-ghost { color: #b91c1c; border-color: #fecaca; background: #fff; }',
      '.yk-rec-btn-danger-ghost:hover { background: #fef2f2; }',
      '.yk-rec-btn-sm { padding: 5px 9px; font-size: 12px; border-radius: 6px; }',
      '.yk-rec-empty { padding: 48px 20px; text-align: center; color: var(--text-muted, #64748b); }',
      '.yk-rec-empty-title { font-size: 16px; font-weight: 600; color: var(--text-primary, #334155); margin-bottom: 6px; }',
      '.yk-rec-modal-body { display: flex; flex-direction: column; gap: 12px; }',
      '.yk-rec-preview-wrap { max-height: 62vh; overflow-y: auto; }',
      '.yk-rec-hint { font-size: 12px; color: var(--text-muted, #64748b); }',
      '.yk-rec-modal-footer { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-top: 12px; border-top: 1px solid var(--border, #e2e8f0); }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function renderReceiptsView(container) {
    ensureStyles();

    var allReceipts = getReceipts();
    var query = state.search.trim().toLowerCase();

    var filtered = allReceipts.filter(function (r) {
      var ts = getReceiptTimestamp(r);
      var pay = getReceiptPayment(r);
      var status = getReceiptStatus(r);

      if (!matchesPeriod(ts, state.period)) return false;
      if (state.payment !== 'all' && pay !== state.payment) return false;
      if (state.status !== 'all' && status !== state.status) return false;

      if (query) {
        var num = getReceiptNumber(r).toLowerCase();
        var hit = num.indexOf(query) !== -1;
        if (!hit) {
          var items = getReceiptItems(r);
          for (var i = 0; i < items.length; i++) {
            var it = items[i];
            var n1 = String(it.nameRu || it.name || it.title || '').toLowerCase();
            var n2 = String(it.nameTj || it.name_tj || '').toLowerCase();
            if (n1.indexOf(query) !== -1 || n2.indexOf(query) !== -1) {
              hit = true;
              break;
            }
          }
        }
        if (!hit) return false;
      }

      return true;
    });

    // Summary metrics for the currently filtered receipts
    var count = filtered.length;
    var completedCount = 0;
    var completedTotalBase = 0;
    var refundedCount = 0;
    var refundedTotalBase = 0;

    filtered.forEach(function (r) {
      var total = getReceiptTotalBase(r);
      if (getReceiptStatus(r) === 'refunded') {
        refundedCount += 1;
        refundedTotalBase += total;
      } else {
        completedCount += 1;
        completedTotalBase += total;
      }
    });

    var secTotal = formatSecondary(completedTotalBase);
    var secRefunded = formatSecondary(refundedTotalBase);
    var hasActiveFilter = !!(state.search.trim() || state.period !== 'all' || state.payment !== 'all' || state.status !== 'all');

    var rowsHtml = '';
    if (filtered.length === 0) {
      rowsHtml = [
        '<tr><td colspan="7">',
        '  <div class="yk-rec-empty">',
        '    <div class="yk-rec-empty-title">' + escapeHtml(allReceipts.length === 0 ? t('receipts.emptyTitle', 'Чеков пока нет', 'Чекҳо ҳоло нестанд') : t('receipts.noResults', 'Чеки не найдены', 'Чекҳо ёфт нашуданд')) + '</div>',
        '    <div>' + escapeHtml(allReceipts.length === 0 ? t('receipts.emptyHint', 'Оформите первую продажу на вкладке «Касса»', 'Фурӯши аввалро дар бахши «Касса» анҷом диҳед') : t('receipts.noResultsHint', 'Попробуйте изменить период или сбросить фильтры', 'Давра ё филтрҳоро тағйир диҳед')) + '</div>',
        '  </div>',
        '</td></tr>'
      ].join('\n');
    } else {
      rowsHtml = filtered.map(function (r) {
        var id = r.id;
        var num = getReceiptNumber(r);
        var ts = getReceiptTimestamp(r);
        var summary = getItemsSummary(r);
        var pay = getReceiptPayment(r);
        var status = getReceiptStatus(r);
        var isRefunded = status === 'refunded';
        var totalBase = getReceiptTotalBase(r);
        var sec = formatSecondary(totalBase);

        var payClass = pay === 'card' ? 'yk-rec-pay-card' : (pay === 'transfer' ? 'yk-rec-pay-transfer' : 'yk-rec-pay-cash');
        var statusClass = isRefunded ? 'yk-rec-status-ref' : 'yk-rec-status-ok';

        return [
          '<tr class="' + (isRefunded ? 'is-refunded' : '') + '" data-id="' + escapeHtml(id) + '">',
          '  <td><button type="button" class="yk-rec-num-link" data-action="view" data-id="' + escapeHtml(id) + '">№ ' + escapeHtml(num) + '</button></td>',
          '  <td class="yk-rec-date">' + escapeHtml(formatDateTime(ts)) + '</td>',
          '  <td>',
          typeof summary === 'string'
            ? escapeHtml(summary)
            : ('    <div class="yk-rec-items-title" title="' + escapeHtml(summary.title) + '">' + escapeHtml(summary.title) + '</div><div class="yk-rec-items-meta">' + escapeHtml(summary.meta) + '</div>'),
          '  </td>',
          '  <td><span class="yk-rec-badge ' + payClass + '">' + escapeHtml(getPaymentLabel(pay)) + '</span></td>',
          '  <td class="yk-rec-total">',
          '    <div class="yk-rec-total-main' + (isRefunded ? ' is-refunded' : '') + '">' + escapeHtml(formatMoney(totalBase)) + '</div>',
          sec ? '    <div class="yk-rec-total-sec">≈ ' + escapeHtml(sec) + '</div>' : '',
          '  </td>',
          '  <td style="text-align:center;"><span class="yk-rec-badge ' + statusClass + '">' + escapeHtml(getStatusLabel(status)) + '</span></td>',
          '  <td style="text-align:right;">',
          '    <div class="yk-rec-row-actions">',
          '      <button type="button" class="yk-rec-btn yk-rec-btn-sm" data-action="view" data-id="' + escapeHtml(id) + '">' + escapeHtml(t('receipts.viewPrint', 'Чек / Печать', 'Чек / Чоп')) + '</button>',
          !isRefunded
            ? '      <button type="button" class="yk-rec-btn yk-rec-btn-sm yk-rec-btn-danger-ghost" data-action="refund" data-id="' + escapeHtml(id) + '">' + escapeHtml(t('receipts.refund', 'Возврат', 'Бозгашт')) + '</button>'
            : '',
          '    </div>',
          '  </td>',
          '</tr>'
        ].join('\n');
      }).join('\n');
    }

    container.innerHTML = [
      '<div class="yk-rec-wrap">',
      '  <div class="yk-rec-summary">',
      '    <div class="yk-rec-stat">',
      '      <div class="yk-rec-stat-label">' + escapeHtml(t('receipts.count', 'Чеков', 'Чекҳо')) + '</div>',
      '      <div class="yk-rec-stat-value">' + count + '</div>',
      '      <div class="yk-rec-stat-sub">' + escapeHtml(t('receipts.completedCount', 'Оплачено', 'Пардохт шуда')) + ': ' + completedCount + '</div>',
      '    </div>',
      '    <div class="yk-rec-stat">',
      '      <div class="yk-rec-stat-label">' + escapeHtml(t('receipts.totalAmount', 'Сумма продаж', 'Маблағи фурӯш')) + '</div>',
      '      <div class="yk-rec-stat-value">' + escapeHtml(formatMoney(completedTotalBase)) + '</div>',
      '      <div class="yk-rec-stat-sub">' + (secTotal ? '≈ ' + escapeHtml(secTotal) : escapeHtml(t('receipts.netCompleted', 'без учёта возвратов', 'бе бозгаштҳо'))) + '</div>',
      '    </div>',
      '    <div class="yk-rec-stat">',
      '      <div class="yk-rec-stat-label">' + escapeHtml(t('receipts.refundedAmount', 'Возвраты', 'Бозгаштҳо')) + '</div>',
      '      <div class="yk-rec-stat-value' + (refundedTotalBase > 0 ? ' is-danger' : '') + '">' + escapeHtml(formatMoney(refundedTotalBase)) + '</div>',
      '      <div class="yk-rec-stat-sub">' + (secRefunded ? '≈ ' + escapeHtml(secRefunded) + ' · ' : '') + refundedCount + ' ' + escapeHtml(t('receipts.receiptsShort', 'чек.', 'чек')) + '</div>',
      '    </div>',
      '  </div>',
      '  <div class="yk-rec-card">',
      '    <div class="yk-rec-filters">',
      '      <div class="yk-rec-search-wrap">',
      '        <input type="search" id="yk-rec-search" value="' + escapeHtml(state.search) + '" placeholder="' + escapeHtml(t('receipts.searchPlaceholder', 'Поиск по № чека или товару...', 'Ҷустуҷӯ аз рӯи № чек ё мол...')) + '">',
      state.search ? '        <button type="button" class="yk-rec-clear-btn" id="yk-rec-clear" title="' + escapeHtml(t('common.clear', 'Очистить', 'Тоза кардан')) + '">×</button>' : '',
      '      </div>',
      '      <select class="yk-rec-select" id="yk-rec-period">',
      '        <option value="all"' + (state.period === 'all' ? ' selected' : '') + '>' + escapeHtml(t('receipts.periodAll', 'Весь период', 'Тамоми давра')) + '</option>',
      '        <option value="today"' + (state.period === 'today' ? ' selected' : '') + '>' + escapeHtml(t('receipts.periodToday', 'Сегодня', 'Имрӯз')) + '</option>',
      '        <option value="7d"' + (state.period === '7d' ? ' selected' : '') + '>' + escapeHtml(t('receipts.period7d', 'За 7 дней', '7 рӯзи охир')) + '</option>',
      '        <option value="30d"' + (state.period === '30d' ? ' selected' : '') + '>' + escapeHtml(t('receipts.period30d', 'За 30 дней', '30 рӯзи охир')) + '</option>',
      '      </select>',
      '      <select class="yk-rec-select" id="yk-rec-payment">',
      '        <option value="all"' + (state.payment === 'all' ? ' selected' : '') + '>' + escapeHtml(t('receipts.paymentAll', 'Все оплаты', 'Ҳамаи пардохтҳо')) + '</option>',
      '        <option value="cash"' + (state.payment === 'cash' ? ' selected' : '') + '>' + escapeHtml(t('payment.cash', 'Наличные', 'Нақд')) + '</option>',
      '        <option value="card"' + (state.payment === 'card' ? ' selected' : '') + '>' + escapeHtml(t('payment.card', 'Карта', 'Корт')) + '</option>',
      '        <option value="transfer"' + (state.payment === 'transfer' ? ' selected' : '') + '>' + escapeHtml(t('payment.transfer', 'Перевод', 'Интиқол')) + '</option>',
      '      </select>',
      '      <select class="yk-rec-select" id="yk-rec-status">',
      '        <option value="all"' + (state.status === 'all' ? ' selected' : '') + '>' + escapeHtml(t('receipts.statusAll', 'Все статусы', 'Ҳамаи ҳолатҳо')) + '</option>',
      '        <option value="completed"' + (state.status === 'completed' ? ' selected' : '') + '>' + escapeHtml(t('receipts.statusCompleted', 'Оплачен', 'Пардохт шуд')) + '</option>',
      '        <option value="refunded"' + (state.status === 'refunded' ? ' selected' : '') + '>' + escapeHtml(t('receipts.statusRefunded', 'Возврат', 'Бозгашт')) + '</option>',
      '      </select>',
      hasActiveFilter
        ? '      <button type="button" class="yk-rec-btn" id="yk-rec-reset">' + escapeHtml(t('common.reset', 'Сбросить', 'Тоза')) + '</button>'
        : '',
      '    </div>',
      '    <div class="yk-rec-table-wrap">',
      '      <table class="yk-rec-table">',
      '        <thead>',
      '          <tr>',
      '            <th>' + escapeHtml(t('receipts.colNumber', 'Чек №', 'Чек №')) + '</th>',
      '            <th>' + escapeHtml(t('receipts.colDate', 'Дата и время', 'Сана ва вақт')) + '</th>',
      '            <th>' + escapeHtml(t('receipts.colItems', 'Товары', 'Молҳо')) + '</th>',
      '            <th>' + escapeHtml(t('receipts.colPayment', 'Оплата', 'Пардохт')) + '</th>',
      '            <th style="text-align:right;">' + escapeHtml(t('receipts.colTotal', 'Сумма', 'Маблағ')) + '</th>',
      '            <th style="text-align:center;">' + escapeHtml(t('receipts.colStatus', 'Статус', 'Ҳолат')) + '</th>',
      '            <th style="text-align:right;">' + escapeHtml(t('common.actions', 'Действия', 'Амалҳо')) + '</th>',
      '          </tr>',
      '        </thead>',
      '        <tbody>' + rowsHtml + '</tbody>',
      '      </table>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('\n');

    // Bind events
    var searchInput = container.querySelector('#yk-rec-search');
    var clearBtn = container.querySelector('#yk-rec-clear');
    var periodSelect = container.querySelector('#yk-rec-period');
    var paymentSelect = container.querySelector('#yk-rec-payment');
    var statusSelect = container.querySelector('#yk-rec-status');
    var resetBtn = container.querySelector('#yk-rec-reset');

    if (searchInput) {
      var searchTimer;
      searchInput.addEventListener('input', function () {
        state.search = searchInput.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          var caret = searchInput.selectionStart;
          renderReceiptsView(container);
          var nextInput = container.querySelector('#yk-rec-search');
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
        renderReceiptsView(container);
      });
    }

    if (periodSelect) {
      periodSelect.addEventListener('change', function () {
        state.period = periodSelect.value;
        renderReceiptsView(container);
      });
    }

    if (paymentSelect) {
      paymentSelect.addEventListener('change', function () {
        state.payment = paymentSelect.value;
        renderReceiptsView(container);
      });
    }

    if (statusSelect) {
      statusSelect.addEventListener('change', function () {
        state.status = statusSelect.value;
        renderReceiptsView(container);
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        state.search = '';
        state.period = 'all';
        state.payment = 'all';
        state.status = 'all';
        renderReceiptsView(container);
      });
    }

    container.querySelectorAll('[data-action="view"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id');
        var rec = allReceipts.filter(function (r) { return String(r.id) === String(id); })[0];
        if (rec) openReceiptDetailModal(rec);
      });
    });

    container.querySelectorAll('[data-action="refund"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-id');
        var rec = allReceipts.filter(function (r) { return String(r.id) === String(id); })[0];
        if (rec) openRefundConfirmModal(rec);
      });
    });
  }

  // Expose both as a callable function and as an object with .render()
  renderReceiptsView.render = renderReceiptsView;
  window.YK_VIEWS.receipts = renderReceiptsView;
})();
