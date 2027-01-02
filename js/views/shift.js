/* ==========================================================================
   Sello / Sello — Shift Management View
   Open/close shift, cash in/out drawer operations, expected vs actual
   discrepancy calculation, cash movements log, and past shifts history.
   ========================================================================== */
(function () {
  'use strict';

  window.YK_VIEWS = window.YK_VIEWS || {};

  function injectStyles() {
    if (document.getElementById('yk-shift-styles')) return;
    var style = document.createElement('style');
    style.id = 'yk-shift-styles';
    style.textContent = [
      '.yk-sh-wrap { display: flex; flex-direction: column; gap: 20px; max-width: var(--content-max-width, 1440px); margin: 0 auto; }',
      '.yk-sh-header h1 { margin: 0; font-size: var(--text-xl, 22px); font-weight: 700; color: var(--color-text, #0F172A); }',
      '.yk-sh-header p { margin: 4px 0 0; font-size: var(--text-sm, 14px); color: var(--color-text-muted, #64748B); }',

      '.yk-sh-hero { border-radius: var(--radius-lg, 12px); padding: 24px; border: 1px solid var(--color-border, #E2E8F0); background: var(--color-surface, #fff); display: flex; flex-direction: column; gap: 20px; }',
      '.yk-sh-hero.is-open { background: linear-gradient(135deg, #F0FDF4 0%, #FFFFFF 65%); border-color: #86EFAC; }',
      '.yk-sh-hero.is-closed { background: linear-gradient(135deg, #F1F5F9 0%, #FFFFFF 65%); border-color: #CBD5E1; }',

      '.yk-sh-hero-top { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 16px; }',
      '.yk-sh-badge { display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px; font-size: var(--text-sm, 14px); font-weight: 700; letter-spacing: 0.02em; }',
      '.yk-sh-badge.is-open { background: #DCFCE7; color: #166534; }',
      '.yk-sh-badge.is-closed { background: #E2E8F0; color: #334155; }',
      '.yk-sh-dot { width: 9px; height: 9px; border-radius: 999px; }',
      '.yk-sh-badge.is-open .yk-sh-dot { background: #16A34A; }',
      '.yk-sh-badge.is-closed .yk-sh-dot { background: #64748B; }',
      '.yk-sh-meta { margin-top: 8px; font-size: var(--text-sm, 14px); color: var(--color-text-secondary, #475569); }',

      '.yk-sh-expected { text-align: right; }',
      '@media (max-width: 640px) { .yk-sh-expected { text-align: left; } }',
      '.yk-sh-expected-label { font-size: var(--text-xs, 12px); text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-muted, #64748B); font-weight: 600; }',
      '.yk-sh-expected-val { font-size: var(--text-3xl, 36px); font-weight: 700; color: var(--color-text, #0F172A); line-height: 1.15; font-variant-numeric: tabular-nums lining-nums; }',
      '.yk-sh-expected-sec { font-size: var(--text-sm, 14px); color: var(--color-text-muted, #64748B); font-variant-numeric: tabular-nums lining-nums; }',

      '.yk-sh-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }',
      '@media (max-width: 900px) { .yk-sh-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }',
      '@media (max-width: 480px) { .yk-sh-stats { grid-template-columns: 1fr; } }',
      '.yk-sh-stat { background: var(--color-surface, #fff); border: 1px solid var(--color-border, #E2E8F0); border-radius: var(--radius-md, 8px); padding: 14px 16px; }',
      '.yk-sh-stat-lbl { font-size: var(--text-xs, 12px); color: var(--color-text-muted, #64748B); font-weight: 500; }',
      '.yk-sh-stat-val { margin-top: 4px; font-size: var(--text-lg, 18px); font-weight: 700; color: var(--color-text, #0F172A); font-variant-numeric: tabular-nums lining-nums; }',
      '.yk-sh-stat-val.is-in { color: var(--color-success-text, #166534); }',
      '.yk-sh-stat-val.is-out { color: var(--color-danger-text, #991B1B); }',

      '.yk-sh-actions { display: flex; flex-wrap: wrap; gap: 10px; }',
      '.yk-sh-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 44px; padding: 0 20px; border-radius: var(--radius-md, 8px); font-family: inherit; font-size: var(--text-sm, 14px); font-weight: 600; cursor: pointer; border: 1px solid transparent; transition: background 120ms ease; }',
      '.yk-sh-btn-primary { background: var(--color-brand, #0F766E); color: #FFFFFF; }',
      '.yk-sh-btn-primary:hover { background: var(--color-brand-hover, #0D645D); }',
      '.yk-sh-btn-success { background: var(--color-success, #16A34A); color: #FFFFFF; }',
      '.yk-sh-btn-success:hover { background: var(--color-success-hover, #15803D); }',
      '.yk-sh-btn-warning { background: #FFFFFF; color: var(--color-warning-text, #92400E); border-color: #FCD34D; }',
      '.yk-sh-btn-warning:hover { background: var(--color-warning-soft, #FFFBEB); }',
      '.yk-sh-btn-danger { background: var(--color-danger, #DC2626); color: #FFFFFF; }',
      '.yk-sh-btn-danger:hover { background: var(--color-danger-hover, #B91C1C); }',
      '.yk-sh-btn-secondary { background: #FFFFFF; color: var(--color-text, #0F172A); border-color: var(--color-border-strong, #CBD5E1); }',
      '.yk-sh-btn-secondary:hover { background: var(--color-surface-hover, #F1F5F9); }',

      '.yk-sh-card { background: var(--color-surface, #fff); border: 1px solid var(--color-border, #E2E8F0); border-radius: var(--radius-lg, 12px); padding: 20px; }',
      '.yk-sh-card-title { margin: 0 0 14px; font-size: var(--text-md, 16px); font-weight: 700; color: var(--color-text, #0F172A); }',

      '.yk-sh-mov-list { display: flex; flex-direction: column; }',
      '.yk-sh-mov-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--color-border-subtle, #F1F5F9); }',
      '.yk-sh-mov-item:last-child { border-bottom: none; }',
      '.yk-sh-mov-left { display: flex; align-items: center; gap: 12px; }',
      '.yk-sh-mov-icon { width: 34px; height: 34px; border-radius: 999px; display: flex; align-items: center; justify-content: center; font-weight: 700; flex-shrink: 0; }',
      '.yk-sh-mov-icon.in { background: var(--color-success-soft, #F0FDF4); color: var(--color-success, #16A34A); }',
      '.yk-sh-mov-icon.out { background: var(--color-danger-soft, #FEF2F2); color: var(--color-danger, #DC2626); }',
      '.yk-sh-mov-note { font-size: var(--text-sm, 14px); font-weight: 600; color: var(--color-text, #0F172A); }',
      '.yk-sh-mov-time { font-size: var(--text-xs, 12px); color: var(--color-text-muted, #64748B); }',
      '.yk-sh-mov-amt { font-size: var(--text-sm, 14px); font-weight: 700; font-variant-numeric: tabular-nums lining-nums; }',
      '.yk-sh-mov-amt.in { color: var(--color-success-text, #166534); }',
      '.yk-sh-mov-amt.out { color: var(--color-danger-text, #991B1B); }',

      '.yk-sh-table-wrap { width: 100%; overflow-x: auto; }',
      '.yk-sh-table { width: 100%; border-collapse: collapse; font-size: var(--text-sm, 14px); }',
      '.yk-sh-table th { text-align: left; padding: 10px 12px; font-size: var(--text-xs, 12px); font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; color: var(--color-text-muted, #64748B); border-bottom: 1px solid var(--color-border, #E2E8F0); white-space: nowrap; }',
      '.yk-sh-table th.num, .yk-sh-table td.num { text-align: right; font-variant-numeric: tabular-nums lining-nums; }',
      '.yk-sh-table td { padding: 11px 12px; border-bottom: 1px solid var(--color-border-subtle, #F1F5F9); white-space: nowrap; }',
      '.yk-sh-table tr:last-child td { border-bottom: none; }',
      '.yk-sh-diff-pos { color: var(--color-success-text, #166534); font-weight: 700; }',
      '.yk-sh-diff-neg { color: var(--color-danger-text, #991B1B); font-weight: 700; }',
      '.yk-sh-diff-zero { color: var(--color-text-muted, #64748B); font-weight: 600; }',
      '.yk-sh-empty { text-align: center; padding: 28px 16px; color: var(--color-text-muted, #64748B); font-size: var(--text-sm, 14px); }',

      '.yk-sh-form { display: flex; flex-direction: column; gap: 14px; }',
      '.yk-sh-field label { display: block; font-size: var(--text-sm, 14px); font-weight: 600; color: var(--color-text, #0F172A); margin-bottom: 6px; }',
      '.yk-sh-input { width: 100%; box-sizing: border-box; height: 46px; padding: 0 14px; border: 1px solid var(--color-border-strong, #CBD5E1); border-radius: var(--radius-md, 8px); font-family: inherit; font-size: var(--text-lg, 18px); font-weight: 600; color: var(--color-text, #0F172A); background: #FFFFFF; font-variant-numeric: tabular-nums; }',
      '.yk-sh-input.is-text { font-size: var(--text-sm, 14px); font-weight: 400; height: 42px; }',
      '.yk-sh-input:focus { outline: none; border-color: var(--color-brand, #0F766E); box-shadow: 0 0 0 3px rgba(15, 118, 110, 0.14); }',
      '.yk-sh-presets { display: flex; flex-wrap: wrap; gap: 8px; }',
      '.yk-sh-preset { border: 1px solid var(--color-border, #E2E8F0); background: var(--color-surface-alt, #F8FAFC); color: var(--color-text, #0F172A); border-radius: var(--radius-sm, 6px); padding: 6px 12px; font-family: inherit; font-size: var(--text-xs, 12px); font-weight: 600; cursor: pointer; }',
      '.yk-sh-preset:hover { background: var(--color-surface-hover, #F1F5F9); border-color: var(--color-border-strong, #CBD5E1); }',
      '.yk-sh-diff-box { padding: 12px 14px; border-radius: var(--radius-md, 8px); font-size: var(--text-sm, 14px); font-weight: 600; display: flex; justify-content: space-between; align-items: center; }',
      '.yk-sh-diff-box.ok { background: var(--color-success-soft, #F0FDF4); color: var(--color-success-text, #166534); border: 1px solid #BBF7D0; }',
      '.yk-sh-diff-box.short { background: var(--color-danger-soft, #FEF2F2); color: var(--color-danger-text, #991B1B); border: 1px solid #FECACA; }',
      '.yk-sh-diff-box.over { background: var(--color-info-soft, #EFF6FF); color: var(--color-info-text, #1E40AF); border: 1px solid #BFDBFE; }',
      '.yk-sh-modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 6px; }'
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

  function toast(app, msg, type) {
    if (app && typeof app.toast === 'function') app.toast(msg, type || 'success');
  }

  function getShiftData() {
    var store = window.YK_STORE;
    var current = null;
    var history = [];
    var sales = [];

    if (store) {
      if (typeof store.getCurrentShift === 'function') current = store.getCurrentShift();
      if (typeof store.getShifts === 'function') history = store.getShifts() || [];
      if (typeof store.getSales === 'function') sales = store.getSales() || [];
      if (typeof store.getState === 'function') {
        var st = store.getState() || {};
        if (!current) current = st.currentShift || null;
        if (!history.length) history = st.shifts || [];
        if (!sales.length) sales = st.sales || [];
      }
    }

    return { current: current, history: history, sales: sales };
  }

  function calcShiftSummary(shift, allSales) {
    if (!shift) {
      return { openingCash: 0, cashSales: 0, cardSales: 0, transferSales: 0, cashIn: 0, cashOut: 0, expected: 0, movements: [] };
    }
    var openingCash = Number(shift.openingCash != null ? shift.openingCash : shift.openingCashBase) || 0;
    var openTs = shift.openedAt ? (typeof shift.openedAt === 'number' ? shift.openedAt : (Date.parse(shift.openedAt) || 0)) : 0;

    var cashSales = 0;
    var cardSales = 0;
    var transferSales = 0;
    (allSales || []).forEach(function (s) {
      if (s.refunded || s.voided || s.status === 'refunded') return;
      var match = false;
      if (shift.id && s.shiftId && s.shiftId === shift.id) {
        match = true;
      } else {
        var st = s.createdAt || s.timestamp || s.date;
        var stTs = typeof st === 'number' ? st : (Date.parse(st) || 0);
        if (openTs > 0 && stTs >= openTs) match = true;
      }
      if (!match) return;
      var total = Number(s.total != null ? s.total : (s.totalBase != null ? s.totalBase : s.amount)) || 0;
      var method = String(s.paymentMethod || s.payment || s.method || 'cash').toLowerCase();
      if (method === 'card' || method === 'карта' || method === 'корт') cardSales += total;
      else if (method === 'transfer' || method === 'перевод' || method === 'интиқол') transferSales += total;
      else cashSales += total;
    });

    var movements = Array.isArray(shift.cashMovements) ? shift.cashMovements : [];
    var cashIn = 0;
    var cashOut = 0;
    movements.forEach(function (mv) {
      var amt = Number(mv.amount) || 0;
      if (mv.type === 'in') cashIn += amt;
      else if (mv.type === 'out') cashOut += amt;
    });

    var expected = openingCash + cashSales + cashIn - cashOut;
    return {
      openingCash: openingCash,
      cashSales: cashSales,
      cardSales: cardSales,
      transferSales: transferSales,
      cashIn: cashIn,
      cashOut: cashOut,
      expected: expected,
      movements: movements
    };
  }

  function persistShiftFallback(fn) {
    var store = window.YK_STORE;
    if (!store) return;
    if (typeof store.save === 'function') store.save();
    else if (typeof fn === 'function') fn();
  }

  function openOpenShiftModal(container, app) {
    var presets = [0, 500, 1000, 2000, 5000];
    var html = [
      '<form class="yk-sh-form" id="yk-sh-open-form">',
      '  <div class="yk-sh-field">',
      '    <label for="yk-sh-open-cash">' + escapeHtml(tr(app, 'Наличные в кассе на начало смены', 'Нақдӣ дар хазина дар оғози баст')) + '</label>',
      '    <input id="yk-sh-open-cash" class="yk-sh-input" type="number" step="0.01" min="0" value="1000" required autofocus />',
      '  </div>',
      '  <div class="yk-sh-presets">',
      presets.map(function (p) {
        return '<button type="button" class="yk-sh-preset" data-preset="' + p + '">' + p + '</button>';
      }).join(''),
      '  </div>',
      '  <div class="yk-sh-modal-actions">',
      '    <button type="button" class="yk-sh-btn yk-sh-btn-secondary" data-modal-cancel>' + escapeHtml(tr(app, 'Отмена', 'Бекор кардан')) + '</button>',
      '    <button type="submit" class="yk-sh-btn yk-sh-btn-success">' + escapeHtml(tr(app, 'Открыть смену', 'Кушодани баст')) + '</button>',
      '  </div>',
      '</form>'
    ].join('\n');

    app.openModal(tr(app, 'Открытие смены', 'Кушодани баст'), html);
    setTimeout(function () {
      var form = document.getElementById('yk-sh-open-form');
      var input = document.getElementById('yk-sh-open-cash');
      if (!form || !input) return;
      input.select();
      form.querySelectorAll('[data-preset]').forEach(function (b) {
        b.addEventListener('click', function () {
          input.value = b.getAttribute('data-preset');
          input.focus();
        });
      });
      var cancel = form.querySelector('[data-modal-cancel]');
      if (cancel) cancel.addEventListener('click', function () { app.closeModal(); });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var amt = Math.max(0, Number(input.value) || 0);
        var store = window.YK_STORE;
        if (store && typeof store.openShift === 'function') {
          store.openShift(amt);
        } else if (store && typeof store.getState === 'function') {
          var st = store.getState();
          var nextNum = ((st.shifts && st.shifts.length) || 0) + 1;
          st.currentShift = {
            id: 'shift-' + Date.now(),
            number: nextNum,
            status: 'open',
            openedAt: new Date().toISOString(),
            openingCash: amt,
            cashMovements: []
          };
          persistShiftFallback();
        }
        app.closeModal();
        toast(app, tr(app, 'Смена успешно открыта', 'Баст бо муваффақият кушода шуд'), 'success');
        render(container, app);
      });
    }, 0);
  }

  function openCashMovementModal(type, container, app) {
    var isIn = type === 'in';
    var title = isIn
      ? tr(app, 'Внесение наличных', 'Ворид кардани нақдӣ')
      : tr(app, 'Изъятие наличных', 'Гирифтани нақдӣ');
    var presets = [100, 500, 1000, 2000, 5000];
    var html = [
      '<form class="yk-sh-form" id="yk-sh-mov-form">',
      '  <div class="yk-sh-field">',
      '    <label for="yk-sh-mov-amt">' + escapeHtml(tr(app, 'Сумма', 'Маблағ')) + '</label>',
      '    <input id="yk-sh-mov-amt" class="yk-sh-input" type="number" step="0.01" min="0.01" placeholder="0" required autofocus />',
      '  </div>',
      '  <div class="yk-sh-presets">',
      presets.map(function (p) {
        return '<button type="button" class="yk-sh-preset" data-preset="' + p + '">' + p + '</button>';
      }).join(''),
      '  </div>',
      '  <div class="yk-sh-field">',
      '    <label for="yk-sh-mov-note">' + escapeHtml(tr(app, 'Комментарий', 'Эзоҳ')) + '</label>',
      '    <input id="yk-sh-mov-note" class="yk-sh-input is-text" type="text" placeholder="' + escapeHtml(isIn ? tr(app, 'Например: размен', 'Масалан: пули майда') : tr(app, 'Например: инкассация / закупка', 'Масалан: инкассатсия / харид')) + '" />',
      '  </div>',
      '  <div class="yk-sh-modal-actions">',
      '    <button type="button" class="yk-sh-btn yk-sh-btn-secondary" data-modal-cancel>' + escapeHtml(tr(app, 'Отмена', 'Бекор кардан')) + '</button>',
      '    <button type="submit" class="yk-sh-btn ' + (isIn ? 'yk-sh-btn-success' : 'yk-sh-btn-danger') + '">' + escapeHtml(isIn ? tr(app, 'Внести', 'Ворид кардан') : tr(app, 'Изъять', 'Гирифтан')) + '</button>',
      '  </div>',
      '</form>'
    ].join('\n');

    app.openModal(title, html);
    setTimeout(function () {
      var form = document.getElementById('yk-sh-mov-form');
      var amtInput = document.getElementById('yk-sh-mov-amt');
      var noteInput = document.getElementById('yk-sh-mov-note');
      if (!form || !amtInput) return;

      form.querySelectorAll('[data-preset]').forEach(function (b) {
        b.addEventListener('click', function () {
          amtInput.value = b.getAttribute('data-preset');
          amtInput.focus();
        });
      });
      var cancel = form.querySelector('[data-modal-cancel]');
      if (cancel) cancel.addEventListener('click', function () { app.closeModal(); });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var amt = Number(amtInput.value) || 0;
        if (amt <= 0) return;
        var note = (noteInput.value || '').trim() || (isIn ? tr(app, 'Внесение в кассу', 'Ворид ба хазина') : tr(app, 'Изъятие из кассы', 'Гирифтан аз хазина'));

        var store = window.YK_STORE;
        if (store && typeof store.addCashMovement === 'function') {
          store.addCashMovement(type, amt, note);
        } else if (store && typeof store.cashMovement === 'function') {
          store.cashMovement(type, amt, note);
        } else if (store && typeof store.getState === 'function') {
          var st = store.getState();
          if (st && st.currentShift) {
            st.currentShift.cashMovements = st.currentShift.cashMovements || [];
            st.currentShift.cashMovements.unshift({
              id: 'mv-' + Date.now(),
              type: type,
              amount: amt,
              note: note,
              createdAt: new Date().toISOString()
            });
            persistShiftFallback();
          }
        }
        app.closeModal();
        toast(app, isIn ? tr(app, 'Наличные внесены', 'Нақдӣ ворид шуд') : tr(app, 'Наличные изъяты', 'Нақдӣ гирифта шуд'), 'success');
        render(container, app);
      });
    }, 0);
  }

  function openCloseShiftModal(expected, container, app) {
    var html = [
      '<form class="yk-sh-form" id="yk-sh-close-form">',
      '  <div style="display:flex;justify-content:space-between;padding:12px 14px;background:var(--color-surface-alt,#F8FAFC);border:1px solid var(--color-border,#E2E8F0);border-radius:8px;font-size:14px;">',
      '    <span style="color:var(--color-text-secondary,#475569);">' + escapeHtml(tr(app, 'Ожидаемо в кассе:', 'Дар хазина бояд бошад:')) + '</span>',
      '    <strong class="tabular-nums">' + escapeHtml(formatMoney(app, expected)) + '</strong>',
      '  </div>',
      '  <div class="yk-sh-field">',
      '    <label for="yk-sh-actual">' + escapeHtml(tr(app, 'Фактически наличных в кассе', 'Нақдии воқеӣ дар хазина')) + '</label>',
      '    <input id="yk-sh-actual" class="yk-sh-input" type="number" step="0.01" min="0" value="' + expected.toFixed(2) + '" required autofocus />',
      '  </div>',
      '  <div class="yk-sh-diff-box ok" id="yk-sh-diff-preview">',
      '    <span>' + escapeHtml(tr(app, 'Расхождение:', 'Фарқият:')) + '</span>',
      '    <span id="yk-sh-diff-val">' + escapeHtml(tr(app, 'Сошлось (0,00)', 'Мувофиқ (0,00)')) + '</span>',
      '  </div>',
      '  <div class="yk-sh-modal-actions">',
      '    <button type="button" class="yk-sh-btn yk-sh-btn-secondary" data-modal-cancel>' + escapeHtml(tr(app, 'Отмена', 'Бекор кардан')) + '</button>',
      '    <button type="submit" class="yk-sh-btn yk-sh-btn-danger">' + escapeHtml(tr(app, 'Закрыть смену', 'Пӯшидани баст')) + '</button>',
      '  </div>',
      '</form>'
    ].join('\n');

    app.openModal(tr(app, 'Закрытие смены', 'Пӯшидани баст'), html);
    setTimeout(function () {
      var form = document.getElementById('yk-sh-close-form');
      var input = document.getElementById('yk-sh-actual');
      var preview = document.getElementById('yk-sh-diff-preview');
      var diffVal = document.getElementById('yk-sh-diff-val');
      if (!form || !input) return;
      input.select();

      function updateDiff() {
        var actual = Number(input.value) || 0;
        var diff = Math.round((actual - expected) * 100) / 100;
        preview.classList.remove('ok', 'short', 'over');
        if (Math.abs(diff) < 0.01) {
          preview.classList.add('ok');
          diffVal.textContent = tr(app, 'Сошлось (0)', 'Мувофиқ (0)');
        } else if (diff < 0) {
          preview.classList.add('short');
          diffVal.textContent = tr(app, 'Недостача: ', 'Камомад: ') + formatMoney(app, diff);
        } else {
          preview.classList.add('over');
          diffVal.textContent = tr(app, 'Излишек: +', 'Барзиёдӣ: +') + formatMoney(app, diff);
        }
      }
      input.addEventListener('input', updateDiff);
      updateDiff();

      var cancel = form.querySelector('[data-modal-cancel]');
      if (cancel) cancel.addEventListener('click', function () { app.closeModal(); });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var actual = Math.max(0, Number(input.value) || 0);
        var store = window.YK_STORE;
        if (store && typeof store.closeShift === 'function') {
          store.closeShift(actual);
        } else if (store && typeof store.getState === 'function') {
          var st = store.getState();
          if (st && st.currentShift) {
            var closed = Object.assign({}, st.currentShift, {
              status: 'closed',
              closedAt: new Date().toISOString(),
              expectedCash: expected,
              actualCash: actual,
              difference: Math.round((actual - expected) * 100) / 100
            });
            st.shifts = st.shifts || [];
            st.shifts.unshift(closed);
            st.currentShift = null;
            persistShiftFallback();
          }
        }
        app.closeModal();
        toast(app, tr(app, 'Смена закрыта', 'Баст пӯшида шуд'), 'success');
        render(container, app);
      });
    }, 0);
  }

  function render(container, appArg) {
    injectStyles();
    var app = getApp(appArg);
    var data = getShiftData();
    var current = data.current;
    var isOpen = Boolean(current && current.status !== 'closed');
    var summary = calcShiftSummary(isOpen ? current : null, data.sales);
    var expSec = formatSecondary(app, summary.expected);

    var history = (data.history || []).filter(function (s) {
      return !s || s.status === 'closed' || s.closedAt;
    });

    var heroHtml = '';
    if (isOpen) {
      heroHtml = [
        '<div class="yk-sh-hero is-open">',
        '  <div class="yk-sh-hero-top">',
        '    <div>',
        '      <span class="yk-sh-badge is-open"><span class="yk-sh-dot"></span>' + escapeHtml(tr(app, 'СМЕНА ОТКРЫТА', 'БАСТ КУШОДА АСТ')) + (current.number ? ' · #' + current.number : '') + '</span>',
        '      <div class="yk-sh-meta">' + escapeHtml(tr(app, 'Открыта: ', 'Кушода шуд: ') + formatDateTime(current.openedAt)) + '</div>',
        '    </div>',
        '    <div class="yk-sh-expected">',
        '      <div class="yk-sh-expected-label">' + escapeHtml(tr(app, 'Ожидаемо наличных в кассе', 'Нақдии интизорӣ дар хазина')) + '</div>',
        '      <div class="yk-sh-expected-val">' + escapeHtml(formatMoney(app, summary.expected)) + '</div>',
        expSec ? '      <div class="yk-sh-expected-sec">≈ ' + escapeHtml(expSec) + '</div>' : '',
        '    </div>',
        '  </div>',
        '  <div class="yk-sh-stats">',
        '    <div class="yk-sh-stat"><div class="yk-sh-stat-lbl">' + escapeHtml(tr(app, 'На начало смены', 'Дар оғози баст')) + '</div><div class="yk-sh-stat-val">' + escapeHtml(formatMoney(app, summary.openingCash)) + '</div></div>',
        '    <div class="yk-sh-stat"><div class="yk-sh-stat-lbl">' + escapeHtml(tr(app, 'Продажи (наличные)', 'Фурӯш (нақдӣ)')) + '</div><div class="yk-sh-stat-val">' + escapeHtml(formatMoney(app, summary.cashSales)) + '</div></div>',
        '    <div class="yk-sh-stat"><div class="yk-sh-stat-lbl">' + escapeHtml(tr(app, 'Внесено (+)', 'Ворид (+)')) + '</div><div class="yk-sh-stat-val is-in">+' + escapeHtml(formatMoney(app, summary.cashIn)) + '</div></div>',
        '    <div class="yk-sh-stat"><div class="yk-sh-stat-lbl">' + escapeHtml(tr(app, 'Изъято (-)', 'Гирифта (-)')) + '</div><div class="yk-sh-stat-val is-out">-' + escapeHtml(formatMoney(app, summary.cashOut)) + '</div></div>',
        '  </div>',
        '  <div class="yk-sh-actions">',
        '    <button type="button" class="yk-sh-btn yk-sh-btn-success" id="yk-sh-btn-in">+ ' + escapeHtml(tr(app, 'Внести наличные', 'Ворид кардани нақдӣ')) + '</button>',
        '    <button type="button" class="yk-sh-btn yk-sh-btn-warning" id="yk-sh-btn-out">− ' + escapeHtml(tr(app, 'Изъять наличные', 'Гирифтани нақдӣ')) + '</button>',
        '    <button type="button" class="yk-sh-btn yk-sh-btn-danger" id="yk-sh-btn-close">' + escapeHtml(tr(app, 'Закрыть смену', 'Пӯшидани баст')) + '</button>',
        '  </div>',
        '</div>'
      ].join('\n');
    } else {
      heroHtml = [
        '<div class="yk-sh-hero is-closed">',
        '  <div class="yk-sh-hero-top">',
        '    <div>',
        '      <span class="yk-sh-badge is-closed"><span class="yk-sh-dot"></span>' + escapeHtml(tr(app, 'СМЕНА ЗАКРЫТА', 'БАСТ ПӮШИДА АСТ')) + '</span>',
        '      <div class="yk-sh-meta">' + escapeHtml(tr(app, 'Откройте смену, чтобы начать учёт наличных и продаж за день.', 'Бастро кушоед, то баҳисобгирии нақдӣ ва фурӯши рӯзро оғоз кунед.')) + '</div>',
        '    </div>',
        '    <div>',
        '      <button type="button" class="yk-sh-btn yk-sh-btn-primary" id="yk-sh-btn-open">' + escapeHtml(tr(app, 'Открыть смену', 'Кушодани баст')) + '</button>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('\n');
    }

    // --- «Сегодня в плюсе» (итог смены: закупка → продажа → чистая прибыль) ---
    var profitSummaryHtml = '';
    (function () {
      var st = window.YK_STORE;
      var prodsMap = {};
      if (st && typeof st.getProducts === 'function') {
        (st.getProducts() || []).forEach(function (pr) { prodsMap[pr.id] = pr; });
      }
      var shiftSales = [];
      var allR = (st && typeof st.getReceipts === 'function') ? (st.getReceipts() || []) : [];
      allR.forEach(function (r) {
        if (r.refunded || r.voided || r.status === 'refunded') return;
        if (current && current.id && r.shiftId === current.id) {
          shiftSales.push(r);
        } else if (!current && r.createdAt) {
          // If shift closed, show latest shift or today's receipts
          var d = new Date(r.createdAt);
          var now = new Date();
          if (d.toDateString() === now.toDateString()) shiftSales.push(r);
        }
      });
      var revSum = 0;
      var costSum = 0;
      var discSum = 0;
      var rowsMap = {};
      shiftSales.forEach(function (r) {
        revSum += Number(r.totalBase != null ? r.totalBase : (r.total || 0)) || 0;
        discSum += Number(r.discountBase != null ? r.discountBase : (r.discount || 0)) || 0;
        (r.items || []).forEach(function (it) {
          var q = Number(it.qty != null ? it.qty : 1) || 1;
          var pr = prodsMap[it.productId];
          var sell = Number(it.priceBase != null ? it.priceBase : (it.sellPriceBase != null ? it.sellPriceBase : (it.price != null ? it.price : (pr ? pr.sellPrice : 0)))) || 0;
          var buy = Number(it.buyPriceBase != null ? it.buyPriceBase : (it.buyPrice != null ? it.buyPrice : (pr ? pr.buyPrice : 0))) || 0;
          costSum += buy * q;
          var key = String(it.productId || it.name || 'item');
          if (!rowsMap[key]) {
            rowsMap[key] = {
              name: (pr && typeof app.getProductName === 'function') ? app.getProductName(pr) : (it.name || ''),
              qty: 0,
              buyUnit: buy,
              sellUnit: sell,
              costTotal: 0,
              sellTotal: 0
            };
          }
          rowsMap[key].qty += q;
          rowsMap[key].costTotal += buy * q;
          rowsMap[key].sellTotal += sell * q;
        });
      });
      var netProfit = revSum - costSum;
      var marginPct = revSum > 0 ? Math.round((netProfit / revSum) * 100) : 0;
      var rowsArr = Object.keys(rowsMap).map(function (k) { return rowsMap[k]; });
      rowsArr.sort(function (a, b) { return (b.sellTotal - b.costTotal) - (a.sellTotal - a.costTotal); });

      var rowsHtml = '';
      if (rowsArr.length === 0) {
        rowsHtml = '<div class="yk-sh-empty">' + escapeHtml(tr(app, 'В этой смене продаж пока нет — как только пробьёте чек, здесь появится чистый плюс.', 'Дар ин баст ҳанӯз фурӯш нест — пас аз чеки аввал фоида дар ин ҷо намоён мешавад.')) + '</div>';
      } else {
        rowsHtml =
          '<div class="yk-sh-table-wrap"><table class="yk-sh-table">' +
          '<thead><tr>' +
            '<th>' + escapeHtml(tr(app, 'Товар', 'Мол')) + '</th>' +
            '<th class="num">' + escapeHtml(tr(app, 'Кол-во', 'Миқдор')) + '</th>' +
            '<th class="num">' + escapeHtml(tr(app, 'Пришёл (закуп)', 'Омад (харид)')) + '</th>' +
            '<th class="num">' + escapeHtml(tr(app, 'Продан', 'Фурӯхта шуд')) + '</th>' +
            '<th class="num">' + escapeHtml(tr(app, 'В плюсе', 'Фойда')) + '</th>' +
          '</tr></thead><tbody>' +
          rowsArr.map(function (rw) {
            var pDiff = rw.sellTotal - rw.costTotal;
            var pCls = pDiff >= 0 ? 'color:#059669;font-weight:700;' : 'color:#dc2626;font-weight:700;';
            return '<tr>' +
              '<td><strong>' + escapeHtml(rw.name) + '</strong></td>' +
              '<td class="num">' + rw.qty + '</td>' +
              '<td class="num">' + escapeHtml(formatMoney(app, rw.buyUnit)) + '</td>' +
              '<td class="num">' + escapeHtml(formatMoney(app, rw.sellUnit)) + '</td>' +
              '<td class="num" style="' + pCls + '">' + (pDiff >= 0 ? '+' : '') + escapeHtml(formatMoney(app, pDiff)) + '</td>' +
            '</tr>';
          }).join('') +
          '</tbody></table></div>';
      }

      var profitColor = netProfit >= 0 ? '#059669' : '#dc2626';
      var profitBg = netProfit >= 0 ? '#ECFDF5' : '#FEF2F2';
      var profitBorder = netProfit >= 0 ? '#A7F3D0' : '#FECACA';
      profitSummaryHtml =
        '<div class="yk-sh-card" style="border:1.5px solid ' + profitBorder + ';background:linear-gradient(180deg,' + profitBg + ' 0%,#FFFFFF 62%);">' +
          '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;margin-bottom:16px;">' +
            '<div>' +
              '<div style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:' + profitColor + ';">' +
                escapeHtml(tr(app, 'ИТОГ СМЕНЫ · НА СКОЛЬКО МЫ В ПЛЮСЕ', 'ҶАМЪБАСТИ БАСТ · ЧАНД ҚАДАР ДАР ФОИДА')) +
              '</div>' +
              '<h3 style="margin:4px 0 0;font-size:18px;font-weight:700;color:#0F172A;">' +
                escapeHtml(tr(app, 'Продано: ' + shiftSales.length + ' чек.', 'Фурӯхта шуд: ' + shiftSales.length + ' чек')) +
              '</h3>' +
            '</div>' +
            '<div style="text-align:right;">' +
              '<div style="font-size:12px;color:#475569;font-weight:600;">' + escapeHtml(tr(app, 'Чистая прибыль за смену', 'Фоидаи соф дар баст')) + '</div>' +
              '<div style="font-size:32px;font-weight:800;line-height:1.1;color:' + profitColor + ';font-variant-numeric:tabular-nums;">' +
                (netProfit >= 0 ? '+' : '') + escapeHtml(formatMoney(app, netProfit)) +
              '</div>' +
              '<div style="font-size:12.5px;color:#475569;font-weight:600;margin-top:2px;">' + escapeHtml(tr(app, 'Маржа ', 'Марҷа ')) + marginPct + '%</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:16px;">' +
            '<div class="yk-sh-stat" style="background:#FFFFFF;"><div class="yk-sh-stat-lbl">' + escapeHtml(tr(app, 'Продали на (выручка)', 'Маблағи фурӯш')) + '</div><div class="yk-sh-stat-val">' + escapeHtml(formatMoney(app, revSum)) + '</div></div>' +
            '<div class="yk-sh-stat" style="background:#FFFFFF;"><div class="yk-sh-stat-lbl">' + escapeHtml(tr(app, 'Закупка проданного', 'Харҷи хариди мол')) + '</div><div class="yk-sh-stat-val">' + escapeHtml(formatMoney(app, costSum)) + '</div></div>' +
            '<div class="yk-sh-stat" style="background:#FFFFFF;"><div class="yk-sh-stat-lbl">' + escapeHtml(tr(app, 'Скидки', 'Тахфифҳо')) + '</div><div class="yk-sh-stat-val">' + escapeHtml(formatMoney(app, discSum)) + '</div></div>' +
          '</div>' +
          rowsHtml +
        '</div>';
    })();

    var movHtml = '';
    if (isOpen && summary.movements.length > 0) {
      movHtml = '<div class="yk-sh-mov-list">' + summary.movements.map(function (mv) {
        var isIn = mv.type === 'in';
        return (
          '<div class="yk-sh-mov-item">' +
            '<div class="yk-sh-mov-left">' +
              '<span class="yk-sh-mov-icon ' + (isIn ? 'in' : 'out') + '">' + (isIn ? '+' : '−') + '</span>' +
              '<div>' +
                '<div class="yk-sh-mov-note">' + escapeHtml(mv.note || (isIn ? tr(app, 'Внесение', 'Воридкунӣ') : tr(app, 'Изъятие', 'Гирифтан'))) + '</div>' +
                '<div class="yk-sh-mov-time">' + escapeHtml(formatDateTime(mv.createdAt || mv.timestamp)) + '</div>' +
              '</div>' +
            '</div>' +
            '<span class="yk-sh-mov-amt ' + (isIn ? 'in' : 'out') + '">' + (isIn ? '+' : '−') + escapeHtml(formatMoney(app, mv.amount)) + '</span>' +
          '</div>'
        );
      }).join('') + '</div>';
    } else {
      movHtml = '<div class="yk-sh-empty">' + escapeHtml(isOpen ? tr(app, 'В текущей смене пока не было внесений или изъятий', 'Дар басти ҷорӣ ҳанӯз ворид ё гирифтан нашудааст') : tr(app, 'Смена закрыта — движений наличных нет', 'Баст пӯшида аст — ҳаракати нақдӣ нест')) + '</div>';
    }

    var histHtml = '';
    if (history.length === 0) {
      histHtml = '<div class="yk-sh-empty">' + escapeHtml(tr(app, 'История закрытых смен пока пуста', 'Таърихи бастҳои пӯшида ҳоло холӣ аст')) + '</div>';
    } else {
      histHtml =
        '<div class="yk-sh-table-wrap">' +
          '<table class="yk-sh-table">' +
            '<thead><tr>' +
              '<th>' + escapeHtml(tr(app, 'Смена', 'Баст')) + '</th>' +
              '<th>' + escapeHtml(tr(app, 'Открыта', 'Кушода')) + '</th>' +
              '<th>' + escapeHtml(tr(app, 'Закрыта', 'Пӯшида')) + '</th>' +
              '<th class="num">' + escapeHtml(tr(app, 'Начало', 'Оғоз')) + '</th>' +
              '<th class="num">' + escapeHtml(tr(app, 'Продажи', 'Фурӯш')) + '</th>' +
              '<th class="num">' + escapeHtml(tr(app, 'Ожидаемо', 'Интизорӣ')) + '</th>' +
              '<th class="num">' + escapeHtml(tr(app, 'Факт', 'Воқеӣ')) + '</th>' +
              '<th class="num">' + escapeHtml(tr(app, 'Разница', 'Фарқ')) + '</th>' +
            '</tr></thead>' +
            '<tbody>' +
              history.map(function (sh, idx) {
                var openAmt = Number(sh.openingCash != null ? sh.openingCash : sh.openingCashBase) || 0;
                var salesAmt = Number(sh.cashSales != null ? sh.cashSales : (sh.cashSalesBase != null ? sh.cashSalesBase : sh.totalSales)) || 0;
                var expAmt = Number(sh.expectedCash != null ? sh.expectedCash : (sh.closingCashExpectedBase != null ? sh.closingCashExpectedBase : (openAmt + salesAmt))) || 0;
                var actAmt = Number(sh.actualCash != null ? sh.actualCash : (sh.closingCashActualBase != null ? sh.closingCashActualBase : expAmt)) || 0;
                var diff = sh.difference != null ? Number(sh.difference) : (sh.cashDifferenceBase != null ? Number(sh.cashDifferenceBase) : (actAmt - expAmt));
                var diffCls = Math.abs(diff) < 0.01 ? 'yk-sh-diff-zero' : (diff > 0 ? 'yk-sh-diff-pos' : 'yk-sh-diff-neg');
                var diffText = Math.abs(diff) < 0.01 ? '0' : ((diff > 0 ? '+' : '') + formatMoney(app, diff));
                return (
                  '<tr>' +
                    '<td style="font-weight:700;">#' + escapeHtml(sh.number != null ? sh.number : (history.length - idx)) + '</td>' +
                    '<td>' + escapeHtml(formatDateTime(sh.openedAt)) + '</td>' +
                    '<td>' + escapeHtml(formatDateTime(sh.closedAt)) + '</td>' +
                    '<td class="num">' + escapeHtml(formatMoney(app, openAmt)) + '</td>' +
                    '<td class="num">' + escapeHtml(formatMoney(app, salesAmt)) + '</td>' +
                    '<td class="num">' + escapeHtml(formatMoney(app, expAmt)) + '</td>' +
                    '<td class="num" style="font-weight:600;">' + escapeHtml(formatMoney(app, actAmt)) + '</td>' +
                    '<td class="num ' + diffCls + '">' + escapeHtml(diffText) + '</td>' +
                  '</tr>'
                );
              }).join('') +
            '</tbody>' +
          '</table>' +
        '</div>';
    }

    container.innerHTML = [
      '<div class="yk-sh-wrap">',
      '  <div class="yk-sh-header">',
      '    <h1>' + escapeHtml(tr(app, 'Кассовая смена', 'Басти хазина')) + '</h1>',
      '    <p>' + escapeHtml(tr(app, 'Открытие и закрытие смены, внесение, изъятие и сверка наличных', 'Кушодан ва пӯшидани баст, ворид, гирифтан ва санҷиши нақдӣ')) + '</p>',
      '  </div>',
      heroHtml,
      profitSummaryHtml,
      '  <div class="yk-sh-card">',
      '    <h2 class="yk-sh-card-title">' + escapeHtml(tr(app, 'Движения наличных в текущей смене', 'Ҳаракати нақдӣ дар басти ҷорӣ')) + '</h2>',
      movHtml,
      '  </div>',
      '  <div class="yk-sh-card">',
      '    <h2 class="yk-sh-card-title">' + escapeHtml(tr(app, 'История смен', 'Таърихи бастҳо')) + '</h2>',
      histHtml,
      '  </div>',
      '</div>'
    ].join('\n');

    var btnOpen = container.querySelector('#yk-sh-btn-open');
    if (btnOpen) btnOpen.addEventListener('click', function () { openOpenShiftModal(container, app); });

    var btnIn = container.querySelector('#yk-sh-btn-in');
    if (btnIn) btnIn.addEventListener('click', function () { openCashMovementModal('in', container, app); });

    var btnOut = container.querySelector('#yk-sh-btn-out');
    if (btnOut) btnOut.addEventListener('click', function () { openCashMovementModal('out', container, app); });

    var btnClose = container.querySelector('#yk-sh-btn-close');
    if (btnClose) btnClose.addEventListener('click', function () { openCloseShiftModal(summary.expected, container, app); });
  }

  window.YK_VIEWS.shift = {
    render: render
  };
})();
