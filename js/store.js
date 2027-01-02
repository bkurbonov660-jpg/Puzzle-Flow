/**
 * «Sello» — Data & Dual-Currency Store (window.YK_STORE)
 * Classic global script (works on both HTTP and file:// without CORS/modules).
 * Internal canonical base currency: RUB (₽).
 * Display currency switches dynamically between RUB (₽) and TJS (смн)
 * using settings.exchangeRate (default 9.0, i.e. 1 смн = 9.0 ₽).
 */
(function (window) {
  'use strict';

  var STORAGE_KEY = 'sello_clean_v1';
  var SCHEMA_VERSION = 1;

  var CURRENCIES = {
    RUB: {
      code: 'RUB',
      symbol: '₽',
      nameRu: 'Российский рубль',
      nameTg: 'Рубли русӣ',
      decimals: 2
    },
    TJS: {
      code: 'TJS',
      symbol: 'смн',
      nameRu: 'Таджикский сомони',
      nameTg: 'Сомонии тоҷикӣ',
      decimals: 2
    }
  };

  var CATEGORIES = [
    { key: 'drinks', nameRu: 'Напитки', nameTg: 'Нӯшокиҳо' },
    { key: 'bakery', nameRu: 'Выпечка и хлеб', nameTg: 'Нон ва маҳсулоти нонӣ' },
    { key: 'dairy', nameRu: 'Молочные продукты', nameTg: 'Маҳсулоти ширӣ' },
    { key: 'grocery', nameRu: 'Бакалея', nameTg: 'Баққолӣ' },
    { key: 'sweets', nameRu: 'Сладости', nameTg: 'Шириниҳо' },
    { key: 'household', nameRu: 'Хозтовары', nameTg: 'Молҳои рӯзгор' }
  ];

  var UNITS = [
    { key: 'pcs', nameRu: 'шт', nameTg: 'дона' },
    { key: 'kg', nameRu: 'кг', nameTg: 'кг' },
    { key: 'l', nameRu: 'л', nameTg: 'л' },
    { key: 'pack', nameRu: 'уп', nameTg: 'қуттӣ' }
  ];

  var DEFAULT_SETTINGS = {
    storeName: 'Sello',
    storeAddress: 'ул. Примерная, 12',
    storePhone: '+7 (900) 000-00-00',
    inn: '',
    receiptHeader: 'Добро пожаловать!',
    receiptFooter: 'Спасибо за покупку! Ждём вас снова.',
    language: 'ru',
    currency: 'RUB',
    exchangeRate: 9.0, // 1 TJS (смн) = 9.0 RUB (₽)
    baseCurrency: 'RUB',
    showDualCurrency: false,
    soundEnabled: true,
    autoPrintReceipt: false,
    taxPercent: 0,
    cashierName: 'Кассир',
    nextReceiptNumber: 1
  };

  var listeners = [];
  var memoryFallback = null;
  var state = null;

  // --- Utility Helpers ---

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function round2(num) {
    var n = Number(num);
    if (!isFinite(n)) return 0;
    return Math.round((n + 1e-12) * 100) / 100;
  }

  function toNumber(val, fallback) {
    if (typeof val === 'string') {
      val = val.replace(/\s+/g, '').replace(',', '.');
    }
    var n = Number(val);
    return isFinite(n) ? n : (fallback || 0);
  }

  function generateId(prefix) {
    var rand = Math.floor(Math.random() * 0xffffff).toString(16);
    while (rand.length < 6) rand = '0' + rand;
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + rand;
  }

  function isoOffset(daysOffset, hour, minute) {
    var d = new Date();
    d.setDate(d.getDate() + (daysOffset || 0));
    if (typeof hour === 'number') d.setHours(hour);
    if (typeof minute === 'number') d.setMinutes(minute);
    d.setSeconds(0, 0);
    return d.toISOString();
  }

  function calcEAN13Check(first12) {
    var sum = 0;
    for (var i = 0; i < 12; i++) {
      var digit = parseInt(first12.charAt(i), 10);
      sum += (i % 2 === 0) ? digit : digit * 3;
    }
    return String((10 - (sum % 10)) % 10);
  }

  function makeEAN13(first12) {
    return first12 + calcEAN13Check(first12);
  }

  // --- Demo Seed Data ---

  function createDemoProducts() {
    var now = new Date().toISOString();
    var items = [
      // Drinks (3)
      {
        id: 'prod_01',
        barcode: makeEAN13('460000000001'),
        sku: 'DRK-001',
        name: 'Вода минеральная 1,5 л',
        nameTg: 'Оби маъданӣ 1,5 л',
        category: 'drinks',
        buyPrice: 28,
        sellPrice: 45,
        stock: 48,
        minStock: 12,
        unit: 'pcs',
        quick: true
      },
      {
        id: 'prod_02',
        barcode: makeEAN13('460000000002'),
        sku: 'DRK-002',
        name: 'Чай чёрный листовой 100 г',
        nameTg: 'Чойи сиёҳи баргӣ 100 г',
        category: 'drinks',
        buyPrice: 120,
        sellPrice: 180,
        stock: 22,
        minStock: 6,
        unit: 'pack',
        quick: true
      },
      {
        id: 'prod_03',
        barcode: makeEAN13('460000000003'),
        sku: 'DRK-003',
        name: 'Сок яблочный 1 л',
        nameTg: 'Шарбати себ 1 л',
        category: 'drinks',
        buyPrice: 72,
        sellPrice: 115,
        stock: 19,
        minStock: 6,
        unit: 'l',
        quick: false
      },
      // Bakery (3)
      {
        id: 'prod_04',
        barcode: makeEAN13('460000000004'),
        sku: 'BAK-001',
        name: 'Хлеб белый нарезной',
        nameTg: 'Нони сафеди бурида',
        category: 'bakery',
        buyPrice: 27,
        sellPrice: 45,
        stock: 30,
        minStock: 8,
        unit: 'pcs',
        quick: true
      },
      {
        id: 'prod_05',
        barcode: makeEAN13('460000000005'),
        sku: 'BAK-002',
        name: 'Лепёшка тандырная',
        nameTg: 'Нони танӯрӣ',
        category: 'bakery',
        buyPrice: 22,
        sellPrice: 36,
        stock: 26,
        minStock: 10,
        unit: 'pcs',
        quick: true
      },
      {
        id: 'prod_06',
        barcode: makeEAN13('460000000006'),
        sku: 'BAK-003',
        name: 'Батон городской 400 г',
        nameTg: 'Батони шаҳрӣ 400 г',
        category: 'bakery',
        buyPrice: 34,
        sellPrice: 54,
        stock: 14,
        minStock: 5,
        unit: 'pcs',
        quick: false
      },
      // Dairy (3)
      {
        id: 'prod_07',
        barcode: makeEAN13('460000000007'),
        sku: 'DAI-001',
        name: 'Молоко 3,2% 1 л',
        nameTg: 'Шир 3,2% 1 л',
        category: 'dairy',
        buyPrice: 64,
        sellPrice: 95,
        stock: 28,
        minStock: 8,
        unit: 'l',
        quick: true
      },
      {
        id: 'prod_08',
        barcode: makeEAN13('460000000008'),
        sku: 'DAI-002',
        name: 'Кефир 2,5% 900 мл',
        nameTg: 'Кефир 2,5% 900 мл',
        category: 'dairy',
        buyPrice: 58,
        sellPrice: 89,
        stock: 16,
        minStock: 6,
        unit: 'pcs',
        quick: false
      },
      {
        id: 'prod_09',
        barcode: makeEAN13('460000000009'),
        sku: 'DAI-003',
        name: 'Масло сливочное 180 г',
        nameTg: 'Равғани маска 180 г',
        category: 'dairy',
        buyPrice: 125,
        sellPrice: 189,
        stock: 5,
        minStock: 6,
        unit: 'pack',
        quick: false
      },
      // Grocery (3)
      {
        id: 'prod_10',
        barcode: makeEAN13('460000000010'),
        sku: 'GRC-001',
        name: 'Сахар-песок 1 кг',
        nameTg: 'Шакар 1 кг',
        category: 'grocery',
        buyPrice: 56,
        sellPrice: 81,
        stock: 40,
        minStock: 10,
        unit: 'kg',
        quick: true
      },
      {
        id: 'prod_11',
        barcode: makeEAN13('460000000011'),
        sku: 'GRC-002',
        name: 'Рис круглозёрный 900 г',
        nameTg: 'Биринҷ 900 г',
        category: 'grocery',
        buyPrice: 88,
        sellPrice: 135,
        stock: 24,
        minStock: 8,
        unit: 'pack',
        quick: false
      },
      {
        id: 'prod_12',
        barcode: makeEAN13('460000000012'),
        sku: 'GRC-003',
        name: 'Масло подсолнечное 1 л',
        nameTg: 'Равғани офтобпараст 1 л',
        category: 'grocery',
        buyPrice: 180,
        sellPrice: 270,
        stock: 18,
        minStock: 6,
        unit: 'l',
        quick: true
      },
      // Sweets (3)
      {
        id: 'prod_13',
        barcode: makeEAN13('487000100013'),
        sku: 'SWT-001',
        name: 'Шоколад молочный 90 г',
        nameTg: 'Шоколади ширӣ 90 г',
        category: 'sweets',
        buyPrice: 54,
        sellPrice: 90,
        stock: 32,
        minStock: 8,
        unit: 'pcs',
        quick: true
      },
      {
        id: 'prod_14',
        barcode: makeEAN13('487000100014'),
        sku: 'SWT-002',
        name: 'Печенье овсяное 300 г',
        nameTg: 'Печенеи ҷавӣ 300 г',
        category: 'sweets',
        buyPrice: 65,
        sellPrice: 99,
        stock: 15,
        minStock: 5,
        unit: 'pack',
        quick: false
      },
      {
        id: 'prod_15',
        barcode: makeEAN13('487000100015'),
        sku: 'SWT-003',
        name: 'Халва подсолнечная 250 г',
        nameTg: 'Ҳалвои офтобпараст 250 г',
        category: 'sweets',
        buyPrice: 48,
        sellPrice: 76,
        stock: 4,
        minStock: 5,
        unit: 'pack',
        quick: false
      },
      // Household (3)
      {
        id: 'prod_16',
        barcode: makeEAN13('460700123456'),
        sku: 'HSH-001',
        name: 'Мыло туалетное 90 г',
        nameTg: 'Собуни дастшӯӣ 90 г',
        category: 'household',
        buyPrice: 28,
        sellPrice: 49,
        stock: 35,
        minStock: 10,
        unit: 'pcs',
        quick: false
      },
      {
        id: 'prod_17',
        barcode: makeEAN13('460700123457'),
        sku: 'HSH-002',
        name: 'Салфетки бумажные 100 шт',
        nameTg: 'Салфеткаи коғазӣ 100 дона',
        category: 'household',
        buyPrice: 36,
        sellPrice: 63,
        stock: 27,
        minStock: 8,
        unit: 'pack',
        quick: false
      },
      {
        id: 'prod_18',
        barcode: makeEAN13('460700123458'),
        sku: 'HSH-003',
        name: 'Средство для посуды 500 мл',
        nameTg: 'Моеъи зарфшӯӣ 500 мл',
        category: 'household',
        buyPrice: 78,
        sellPrice: 126,
        stock: 11,
        minStock: 4,
        unit: 'pcs',
        quick: false
      }
    ];

    for (var i = 0; i < items.length; i++) {
      items[i].updatedAt = now;
    }
    return items;
  }

  function buildReceiptItem(productMap, productId, qty) {
    var p = productMap[productId];
    var price = p ? round2(p.sellPrice) : 0;
    return {
      productId: productId,
      barcode: p ? p.barcode : '',
      name: p ? p.name : 'Товар',
      nameTg: p ? p.nameTg : 'Мол',
      unit: p ? p.unit : 'pcs',
      qty: round2(qty),
      priceBase: price,
      buyPriceBase: p ? round2(p.buyPrice) : 0,
      totalBase: round2(price * qty)
    };
  }

  function createDemoReceipts(products) {
    var pMap = {};
    for (var i = 0; i < products.length; i++) {
      pMap[products[i].id] = products[i];
    }

    function makeDemo(num, createdAt, shiftId, lines, method, receivedBase, discountBase, note) {
      var subtotal = 0;
      var items = [];
      for (var j = 0; j < lines.length; j++) {
        var item = buildReceiptItem(pMap, lines[j][0], lines[j][1]);
        subtotal += item.totalBase;
        items.push(item);
      }
      subtotal = round2(subtotal);
      var disc = round2(discountBase || 0);
      if (disc > subtotal) disc = subtotal;
      var total = round2(subtotal - disc);
      var rec = method === 'cash' ? round2(receivedBase || total) : total;
      return {
        id: 'rcpt_demo_' + num,
        number: num,
        createdAt: createdAt,
        shiftId: shiftId,
        items: items,
        subtotalBase: subtotal,
        discountBase: disc,
        totalBase: total,
        paymentMethod: method,
        receivedBase: rec,
        changeBase: method === 'cash' ? round2(Math.max(0, rec - total)) : 0,
        currencyAtSale: 'RUB',
        rateAtSale: DEFAULT_SETTINGS.exchangeRate,
        status: 'completed',
        note: note || '',
        cashier: DEFAULT_SETTINGS.cashierName
      };
    }

    return [
      // Yesterday's closed shift (shift_demo_prev)
      makeDemo(
        1,
        isoOffset(-1, 9, 42),
        'shift_demo_prev',
        [['prod_04', 2], ['prod_07', 1], ['prod_10', 1]],
        'cash',
        500,
        0,
        ''
      ),
      makeDemo(
        2,
        isoOffset(-1, 14, 15),
        'shift_demo_prev',
        [['prod_02', 1], ['prod_13', 2], ['prod_01', 2]],
        'card',
        0,
        0,
        ''
      ),
      makeDemo(
        3,
        isoOffset(-1, 18, 30),
        'shift_demo_prev',
        [['prod_12', 1], ['prod_11', 2], ['prod_05', 3]],
        'transfer',
        0,
        0,
        'Перевод на карту'
      ),
      // Today's active open shift (shift_demo_open)
      makeDemo(
        4,
        isoOffset(0, 9, 12),
        'shift_demo_open',
        [['prod_04', 1], ['prod_05', 2], ['prod_07', 1]],
        'cash',
        300,
        0,
        ''
      ),
      makeDemo(
        5,
        isoOffset(0, 11, 48),
        'shift_demo_open',
        [['prod_03', 2], ['prod_08', 1], ['prod_14', 1]],
        'card',
        0,
        0,
        ''
      ),
      makeDemo(
        6,
        isoOffset(0, 13, 25),
        'shift_demo_open',
        [['prod_02', 1], ['prod_13', 1], ['prod_17', 1], ['prod_01', 1]],
        'cash',
        500,
        18,
        'Скидка постоянному покупателю'
      )
    ];
  }

  function createDemoShifts(receipts) {
    // Compute exact totals from demo receipts
    function sumShift(shiftId) {
      var res = {
        cashSales: 0,
        cardSales: 0,
        transferSales: 0,
        salesCount: 0,
        refunds: 0,
        refundsCount: 0
      };
      for (var i = 0; i < receipts.length; i++) {
        var r = receipts[i];
        if (r.shiftId !== shiftId) continue;
        if (r.status === 'refunded') {
          res.refunds += r.totalBase;
          res.refundsCount += 1;
        } else {
          res.salesCount += 1;
          if (r.paymentMethod === 'cash') res.cashSales += r.totalBase;
          else if (r.paymentMethod === 'card') res.cardSales += r.totalBase;
          else res.transferSales += r.totalBase;
        }
      }
      res.cashSales = round2(res.cashSales);
      res.cardSales = round2(res.cardSales);
      res.transferSales = round2(res.transferSales);
      res.refunds = round2(res.refunds);
      return res;
    }

    var prevSum = sumShift('shift_demo_prev');
    var prevOpen = 4000;
    var prevExpected = round2(prevOpen + prevSum.cashSales);

    var openSum = sumShift('shift_demo_open');
    var openCash = 5000;

    return {
      shifts: [
        {
          id: 'shift_demo_prev',
          openedAt: isoOffset(-1, 8, 30),
          closedAt: isoOffset(-1, 20, 15),
          status: 'closed',
          cashier: DEFAULT_SETTINGS.cashierName,
          openingCashBase: prevOpen,
          closingCashExpectedBase: prevExpected,
          closingCashActualBase: prevExpected,
          cashDifferenceBase: 0,
          cashSalesBase: prevSum.cashSales,
          cardSalesBase: prevSum.cardSales,
          transferSalesBase: prevSum.transferSales,
          refundsBase: prevSum.refunds,
          salesCount: prevSum.salesCount,
          refundsCount: prevSum.refundsCount,
          cashMovements: [],
          note: 'Смена закрыта без расхождений'
        }
      ],
      currentShift: {
        id: 'shift_demo_open',
        openedAt: isoOffset(0, 8, 30),
        closedAt: null,
        status: 'open',
        cashier: DEFAULT_SETTINGS.cashierName,
        openingCashBase: openCash,
        closingCashExpectedBase: round2(openCash + openSum.cashSales),
        closingCashActualBase: null,
        cashDifferenceBase: null,
        cashSalesBase: openSum.cashSales,
        cardSalesBase: openSum.cardSales,
        transferSalesBase: openSum.transferSales,
        refundsBase: openSum.refunds,
        salesCount: openSum.salesCount,
        refundsCount: openSum.refundsCount,
        cashMovements: [],
        note: ''
      }
    };
  }

  function createInitialState() {
    var settings = clone(DEFAULT_SETTINGS);
    settings.nextReceiptNumber = 1;
    return {
      schemaVersion: SCHEMA_VERSION,
      settings: settings,
      products: [],
      receipts: [],
      shifts: [],
      currentShift: null
    };
  }

  // --- Persistence ---

  function loadState() {
    try {
      var raw = window.localStorage ? window.localStorage.getItem(STORAGE_KEY) : null;
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.products)) {
          parsed.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {});
          if (!CURRENCIES[parsed.settings.currency]) {
            parsed.settings.currency = 'RUB';
          }
          parsed.settings.exchangeRate = Math.max(0.01, toNumber(parsed.settings.exchangeRate, 9.0));
          parsed.settings.baseCurrency = 'RUB';
          if (!Array.isArray(parsed.receipts)) parsed.receipts = [];
          if (!Array.isArray(parsed.shifts)) parsed.shifts = [];
          if (parsed.currentShift === undefined) parsed.currentShift = null;
          return parsed;
        }
      }
    } catch (e) {
      // Fallback to demo state if localStorage is unavailable or corrupted
    }
    var initial = createInitialState();
    saveState(initial);
    return initial;
  }

  function saveState(nextState) {
    var target = nextState || state;
    memoryFallback = target;
    try {
      if (window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
      }
    } catch (e) {
      // Ignore quota / security errors on restricted environments
    }
  }

  function notify(eventType, detail) {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](eventType || 'change', detail || null);
      } catch (e) {
        // Don't let one subscriber break others
      }
    }
  }

  function ensureShiftStats(shift) {
    if (!shift) return null;
    var cashSales = 0;
    var cardSales = 0;
    var transferSales = 0;
    var refunds = 0;
    var cashRefunds = 0;
    var salesCount = 0;
    var refundsCount = 0;

    for (var i = 0; i < state.receipts.length; i++) {
      var r = state.receipts[i];
      if (r.shiftId !== shift.id) continue;
      if (r.status === 'refunded') {
        refunds += r.totalBase;
        refundsCount += 1;
        if (r.paymentMethod === 'cash') cashRefunds += r.totalBase;
      } else {
        salesCount += 1;
        if (r.paymentMethod === 'cash') cashSales += r.totalBase;
        else if (r.paymentMethod === 'card') cardSales += r.totalBase;
        else transferSales += r.totalBase;
      }
    }

    var cashIn = 0;
    var cashOut = 0;
    var moves = Array.isArray(shift.cashMovements) ? shift.cashMovements : [];
    for (var j = 0; j < moves.length; j++) {
      if (moves[j].type === 'in') cashIn += toNumber(moves[j].amountBase, 0);
      else cashOut += toNumber(moves[j].amountBase, 0);
    }

    shift.cashSalesBase = round2(cashSales);
    shift.cardSalesBase = round2(cardSales);
    shift.transferSalesBase = round2(transferSales);
    shift.refundsBase = round2(refunds);
    shift.salesCount = salesCount;
    shift.refundsCount = refundsCount;
    shift.cashInBase = round2(cashIn);
    shift.cashOutBase = round2(cashOut);
    shift.closingCashExpectedBase = round2(
      toNumber(shift.openingCashBase, 0) + cashSales - cashRefunds + cashIn - cashOut
    );
    return shift;
  }

  // Initialize state immediately
  state = loadState();
  if (state.currentShift) {
    ensureShiftStats(state.currentShift);
  }

  // --- Currency Engine ---

  function getExchangeRate() {
    var r = toNumber(state.settings.exchangeRate, 9.0);
    return r > 0 ? r : 9.0;
  }

  function getCurrencyInfo(code) {
    var key = code || state.settings.currency || 'RUB';
    return CURRENCIES[key] || CURRENCIES.RUB;
  }

  function convert(amountInBase, toCurrency) {
    var amount = toNumber(amountInBase, 0);
    var target = toCurrency || state.settings.currency || 'RUB';
    if (target === 'TJS') {
      return round2(amount / getExchangeRate());
    }
    return round2(amount);
  }

  function toBase(amountInCurrency, fromCurrency) {
    var amount = toNumber(amountInCurrency, 0);
    var source = fromCurrency || state.settings.currency || 'RUB';
    if (source === 'TJS') {
      return round2(amount * getExchangeRate());
    }
    return round2(amount);
  }

  function formatNumber(value, decimals) {
    var n = Number(value);
    if (!isFinite(n)) n = 0;
    var dec = typeof decimals === 'number' ? decimals : 2;
    var fixed = Math.abs(n).toFixed(dec);
    var parts = fixed.split('.');
    var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    var sign = n < 0 ? '−' : '';
    return dec > 0 ? (sign + intPart + ',' + parts[1]) : (sign + intPart);
  }

  function formatMoney(amountInBase, currencyOverride) {
    var info = getCurrencyInfo(currencyOverride);
    var converted = convert(amountInBase, info.code);
    return formatNumber(converted, info.decimals) + ' ' + info.symbol;
  }

  function getDualParts(amountInBase) {
    var primaryCode = state.settings.currency || 'RUB';
    var secondaryCode = primaryCode === 'RUB' ? 'TJS' : 'RUB';
    return {
      primary: formatMoney(amountInBase, primaryCode),
      secondary: formatMoney(amountInBase, secondaryCode),
      primaryCode: primaryCode,
      secondaryCode: secondaryCode
    };
  }

  function formatDual(amountInBase) {
    var parts = getDualParts(amountInBase);
    return parts.primary + ' (' + parts.secondary + ')';
  }

  // --- CSV Helper ---

  function csvEscape(val) {
    var s = val === null || val === undefined ? '' : String(val);
    if (/[;"\n\r,]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  // --- Public API ---

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    CURRENCIES: CURRENCIES,

    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var idx = listeners.indexOf(fn);
        if (idx !== -1) listeners.splice(idx, 1);
      };
    },

    // Reference lists
    getCurrencies: function () {
      return [clone(CURRENCIES.RUB), clone(CURRENCIES.TJS)];
    },
    getCurrencyInfo: getCurrencyInfo,
    getCategories: function () {
      return clone(CATEGORIES);
    },
    getUnits: function () {
      return clone(UNITS);
    },

    // Currency methods
    getExchangeRate: getExchangeRate,
    convert: convert,
    toBase: toBase,
    formatNumber: formatNumber,
    formatMoney: formatMoney,
    formatDual: formatDual,
    getDualParts: getDualParts,

    // Settings
    getSettings: function () {
      return clone(state.settings);
    },
    updateSettings: function (patch) {
      if (!patch || typeof patch !== 'object') return clone(state.settings);
      var next = Object.assign({}, state.settings, patch);
      if (!CURRENCIES[next.currency]) next.currency = 'RUB';
      var rate = toNumber(next.exchangeRate, state.settings.exchangeRate);
      next.exchangeRate = rate > 0 ? Math.round(rate * 10000) / 10000 : 9.0;
      next.baseCurrency = 'RUB';
      if (next.language !== 'ru' && next.language !== 'tg') next.language = 'ru';
      state.settings = next;
      saveState();
      notify('settings', clone(state.settings));
      return clone(state.settings);
    },

    // Products
    getProducts: function () {
      return clone(state.products);
    },
    getProductById: function (id) {
      for (var i = 0; i < state.products.length; i++) {
        if (state.products[i].id === id) return clone(state.products[i]);
      }
      return null;
    },
    findByBarcode: function (code) {
      if (!code) return null;
      var target = String(code).trim();
      if (!target) return null;
      for (var i = 0; i < state.products.length; i++) {
        if (String(state.products[i].barcode || '').trim() === target) {
          return clone(state.products[i]);
        }
      }
      // Fallback: match by SKU (case-insensitive)
      var lower = target.toLowerCase();
      for (var j = 0; j < state.products.length; j++) {
        if (String(state.products[j].sku || '').trim().toLowerCase() === lower) {
          return clone(state.products[j]);
        }
      }
      return null;
    },
    saveProduct: function (p) {
      if (!p || typeof p !== 'object') return null;
      var now = new Date().toISOString();
      var id = p.id || '';
      var existingIdx = -1;
      if (id) {
        for (var i = 0; i < state.products.length; i++) {
          if (state.products[i].id === id) {
            existingIdx = i;
            break;
          }
        }
      }

      var normalized = {
        id: existingIdx >= 0 ? state.products[existingIdx].id : generateId('prod'),
        barcode: String(p.barcode || '').trim(),
        sku: String(p.sku || '').trim(),
        name: String(p.name || '').trim() || 'Без названия',
        nameTg: String(p.nameTg || p.name || '').trim(),
        category: String(p.category || 'grocery'),
        buyPrice: round2(Math.max(0, toNumber(p.buyPrice, 0))),
        sellPrice: round2(Math.max(0, toNumber(p.sellPrice, 0))),
        stock: round2(toNumber(p.stock, 0)),
        minStock: round2(Math.max(0, toNumber(p.minStock, 0))),
        unit: String(p.unit || 'pcs'),
        quick: Boolean(p.quick),
        updatedAt: now
      };

      if (existingIdx >= 0) {
        state.products[existingIdx] = normalized;
      } else {
        state.products.unshift(normalized);
      }

      saveState();
      notify('products', clone(normalized));
      return clone(normalized);
    },
    deleteProduct: function (id) {
      for (var i = 0; i < state.products.length; i++) {
        if (state.products[i].id === id) {
          state.products.splice(i, 1);
          saveState();
          notify('products', { deletedId: id });
          return true;
        }
      }
      return false;
    },
    adjustStock: function (id, delta) {
      var d = toNumber(delta, 0);
      for (var i = 0; i < state.products.length; i++) {
        if (state.products[i].id === id) {
          state.products[i].stock = round2(Math.max(0, state.products[i].stock + d));
          state.products[i].updatedAt = new Date().toISOString();
          saveState();
          notify('products', clone(state.products[i]));
          return clone(state.products[i]);
        }
      }
      return null;
    },

    // Receipts
    getReceipts: function () {
      var list = clone(state.receipts);
      list.sort(function (a, b) {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      return list;
    },
    getReceiptById: function (id) {
      for (var i = 0; i < state.receipts.length; i++) {
        if (state.receipts[i].id === id) return clone(state.receipts[i]);
      }
      return null;
    },
    createReceipt: function (payload) {
      payload = payload || {};
      var rawItems = Array.isArray(payload.items) ? payload.items : [];
      if (rawItems.length === 0) return null;

      var items = [];
      var subtotal = 0;

      for (var i = 0; i < rawItems.length; i++) {
        var ri = rawItems[i];
        var qty = round2(Math.max(0.001, toNumber(ri.qty, 1)));
        var priceBase = round2(Math.max(0, toNumber(ri.priceBase !== undefined ? ri.priceBase : ri.price, 0)));
        var buyPriceBase = round2(Math.max(0, toNumber(ri.buyPriceBase, 0)));
        var product = null;

        if (ri.productId) {
          for (var pIdx = 0; pIdx < state.products.length; pIdx++) {
            if (state.products[pIdx].id === ri.productId) {
              product = state.products[pIdx];
              break;
            }
          }
        }

        if (product) {
          if (ri.priceBase === undefined && ri.price === undefined) {
            priceBase = round2(product.sellPrice);
          }
          buyPriceBase = round2(product.buyPrice);
          // Deduct stock
          product.stock = round2(Math.max(0, product.stock - qty));
          product.updatedAt = new Date().toISOString();
        }

        var lineTotal = round2(priceBase * qty);
        subtotal += lineTotal;

        items.push({
          productId: product ? product.id : (ri.productId || null),
          barcode: product ? product.barcode : (ri.barcode || ''),
          name: product ? product.name : (ri.name || 'Товар'),
          nameTg: product ? product.nameTg : (ri.nameTg || ri.name || 'Мол'),
          unit: product ? product.unit : (ri.unit || 'pcs'),
          qty: qty,
          priceBase: priceBase,
          buyPriceBase: buyPriceBase,
          totalBase: lineTotal
        });
      }

      subtotal = round2(subtotal);
      var discountBase = round2(Math.max(0, Math.min(subtotal, toNumber(payload.discountBase, 0))));
      var totalBase = round2(subtotal - discountBase);
      var method = payload.paymentMethod || 'cash';
      if (method !== 'cash' && method !== 'card' && method !== 'transfer') {
        method = 'cash';
      }
      var receivedBase = method === 'cash'
        ? round2(Math.max(0, toNumber(payload.receivedBase, totalBase)))
        : totalBase;
      var changeBase = method === 'cash' ? round2(Math.max(0, receivedBase - totalBase)) : 0;

      var receiptNumber = Math.max(1, parseInt(state.settings.nextReceiptNumber, 10) || (state.receipts.length + 1));
      state.settings.nextReceiptNumber = receiptNumber + 1;

      var receipt = {
        id: generateId('rcpt'),
        number: receiptNumber,
        createdAt: new Date().toISOString(),
        shiftId: state.currentShift ? state.currentShift.id : null,
        items: items,
        subtotalBase: subtotal,
        discountBase: discountBase,
        totalBase: totalBase,
        paymentMethod: method,
        receivedBase: receivedBase,
        changeBase: changeBase,
        currencyAtSale: state.settings.currency || 'RUB',
        rateAtSale: getExchangeRate(),
        status: 'completed',
        note: String(payload.note || '').trim(),
        cashier: state.settings.cashierName || 'Кассир'
      };

      state.receipts.unshift(receipt);
      if (state.currentShift) {
        ensureShiftStats(state.currentShift);
      }

      saveState();
      notify('receipts', clone(receipt));
      notify('products', { batch: true });
      if (state.currentShift) notify('shifts', clone(state.currentShift));
      return clone(receipt);
    },
    refundReceipt: function (id) {
      var target = null;
      for (var i = 0; i < state.receipts.length; i++) {
        if (state.receipts[i].id === id) {
          target = state.receipts[i];
          break;
        }
      }
      if (!target || target.status === 'refunded') return null;

      target.status = 'refunded';
      target.refundedAt = new Date().toISOString();

      // Return items back to inventory
      for (var j = 0; j < target.items.length; j++) {
        var item = target.items[j];
        if (!item.productId) continue;
        for (var pIdx = 0; pIdx < state.products.length; pIdx++) {
          if (state.products[pIdx].id === item.productId) {
            state.products[pIdx].stock = round2(state.products[pIdx].stock + toNumber(item.qty, 0));
            state.products[pIdx].updatedAt = new Date().toISOString();
            break;
          }
        }
      }

      // Recalculate owning shift stats if it's currently open
      if (state.currentShift && target.shiftId === state.currentShift.id) {
        ensureShiftStats(state.currentShift);
      } else {
        for (var sIdx = 0; sIdx < state.shifts.length; sIdx++) {
          if (state.shifts[sIdx].id === target.shiftId) {
            ensureShiftStats(state.shifts[sIdx]);
            break;
          }
        }
      }

      saveState();
      notify('receipts', clone(target));
      notify('products', { batch: true });
      notify('shifts', state.currentShift ? clone(state.currentShift) : null);
      return clone(target);
    },

    // Shifts
    getCurrentShift: function () {
      if (!state.currentShift) return null;
      ensureShiftStats(state.currentShift);
      return clone(state.currentShift);
    },
    getShifts: function () {
      var list = clone(state.shifts);
      list.sort(function (a, b) {
        return new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime();
      });
      return list;
    },
    openShift: function (openingCashBase) {
      if (state.currentShift) {
        ensureShiftStats(state.currentShift);
        return clone(state.currentShift);
      }
      var opening = round2(Math.max(0, toNumber(openingCashBase, 0)));
      var shift = {
        id: generateId('shift'),
        openedAt: new Date().toISOString(),
        closedAt: null,
        status: 'open',
        cashier: state.settings.cashierName || 'Кассир',
        openingCashBase: opening,
        closingCashExpectedBase: opening,
        closingCashActualBase: null,
        cashDifferenceBase: null,
        cashSalesBase: 0,
        cardSalesBase: 0,
        transferSalesBase: 0,
        refundsBase: 0,
        salesCount: 0,
        refundsCount: 0,
        cashMovements: [],
        note: ''
      };
      state.currentShift = shift;
      saveState();
      notify('shifts', clone(shift));
      return clone(shift);
    },
    closeShift: function (actualCashBase, note) {
      if (!state.currentShift) return null;
      var shift = state.currentShift;
      ensureShiftStats(shift);
      var actual = round2(Math.max(0, toNumber(actualCashBase, shift.closingCashExpectedBase)));
      shift.status = 'closed';
      shift.closedAt = new Date().toISOString();
      shift.closingCashActualBase = actual;
      shift.cashDifferenceBase = round2(actual - shift.closingCashExpectedBase);
      shift.note = String(note || '').trim();

      state.shifts.unshift(shift);
      state.currentShift = null;
      saveState();
      notify('shifts', clone(shift));
      return clone(shift);
    },
    addCashMovement: function (type, amountBase, reason) {
      if (!state.currentShift) return null;
      var moveType = type === 'out' ? 'out' : 'in';
      var amount = round2(Math.max(0, toNumber(amountBase, 0)));
      if (amount <= 0) return null;
      if (!Array.isArray(state.currentShift.cashMovements)) {
        state.currentShift.cashMovements = [];
      }
      var movement = {
        id: generateId('cm'),
        type: moveType,
        amountBase: amount,
        reason: String(reason || '').trim() || (moveType === 'in' ? 'Внесение наличных' : 'Инкассация'),
        createdAt: new Date().toISOString()
      };
      state.currentShift.cashMovements.push(movement);
      ensureShiftStats(state.currentShift);
      saveState();
      notify('shifts', clone(state.currentShift));
      return clone(movement);
    },

    // Quick Dashboard / Report Summary
    getTodayStats: function () {
      var now = new Date();
      var startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      var revenue = 0;
      var profit = 0;
      var count = 0;
      var refunds = 0;
      var cash = 0;
      var card = 0;
      var transfer = 0;

      for (var i = 0; i < state.receipts.length; i++) {
        var r = state.receipts[i];
        var ts = new Date(r.createdAt).getTime();
        if (ts < startOfDay) continue;
        if (r.status === 'refunded') {
          refunds += r.totalBase;
          continue;
        }
        revenue += r.totalBase;
        count += 1;
        if (r.paymentMethod === 'cash') cash += r.totalBase;
        else if (r.paymentMethod === 'card') card += r.totalBase;
        else transfer += r.totalBase;

        var cost = 0;
        for (var j = 0; j < r.items.length; j++) {
          cost += toNumber(r.items[j].buyPriceBase, 0) * toNumber(r.items[j].qty, 0);
        }
        profit += (r.totalBase - cost);
      }

      return {
        revenueBase: round2(revenue),
        profitBase: round2(profit),
        receiptsCount: count,
        avgReceiptBase: count > 0 ? round2(revenue / count) : 0,
        refundsBase: round2(refunds),
        cashBase: round2(cash),
        cardBase: round2(card),
        transferBase: round2(transfer)
      };
    },

    // Export / Import / Reset
    exportBackupJSON: function () {
      var payload = {
        app: 'Sello',
        version: SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        data: clone(state)
      };
      return JSON.stringify(payload, null, 2);
    },
    importBackupJSON: function (jsonStr) {
      try {
        var parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        var next = (parsed && parsed.data && typeof parsed.data === 'object') ? parsed.data : parsed;
        if (!next || !Array.isArray(next.products) || !Array.isArray(next.receipts)) {
          return { ok: false, error: 'Invalid backup format' };
        }
        next.version = SCHEMA_VERSION;
        next.settings = Object.assign({}, DEFAULT_SETTINGS, next.settings || {});
        if (!CURRENCIES[next.settings.currency]) next.settings.currency = 'RUB';
        next.settings.exchangeRate = Math.max(0.01, toNumber(next.settings.exchangeRate, 9.0));
        next.settings.baseCurrency = 'RUB';
        if (!Array.isArray(next.shifts)) next.shifts = [];
        if (next.currentShift === undefined) next.currentShift = null;
        state = next;
        if (state.currentShift) ensureShiftStats(state.currentShift);
        saveState();
        notify('reset', null);
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e && e.message ? e.message : 'Parse error' };
      }
    },
    exportProductsCSV: function () {
      var header = [
        'ID',
        'Штрихкод',
        'Артикул',
        'Название (RU)',
        'Ном (TG)',
        'Категория',
        'Ед. изм.',
        'Закуп (RUB)',
        'Продажа (RUB)',
        'Продажа (TJS)',
        'Остаток',
        'Мин. остаток'
      ];
      var lines = [header.join(';')];
      for (var i = 0; i < state.products.length; i++) {
        var p = state.products[i];
        var row = [
          p.id,
          p.barcode,
          p.sku,
          p.name,
          p.nameTg,
          p.category,
          p.unit,
          String(p.buyPrice).replace('.', ','),
          String(p.sellPrice).replace('.', ','),
          String(convert(p.sellPrice, 'TJS')).replace('.', ','),
          String(p.stock).replace('.', ','),
          String(p.minStock).replace('.', ',')
        ];
        var escaped = [];
        for (var j = 0; j < row.length; j++) {
          escaped.push(csvEscape(row[j]));
        }
        lines.push(escaped.join(';'));
      }
      // UTF-8 BOM for proper Cyrillic rendering in Excel
      return '\uFEFF' + lines.join('\r\n');
    },
    resetDemoData: function () {
      state = createInitialState();
      saveState();
      notify('reset', null);
      return clone(state);
    }
  };

  window.YK_STORE = api;
})(window);
