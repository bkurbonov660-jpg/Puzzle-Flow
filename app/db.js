// Solin POS — Local Database & Seed Data (100% Offline, Safe localStorage + Memory Fallback)

(function () {
  const STORAGE_KEY = 'solin_pos_state_v1';
  const SNAPSHOTS_KEY = 'solin_pos_snapshots_v1';
  const memoryFallback = {};

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return memoryFallback[key] || null;
    }
  }

  function safeSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_) {
      memoryFallback[key] = val;
    }
  }

  function roundMoney(v) {
    return Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function createDemoState() {
    const now = new Date();
    const hoursAgo = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
    const shiftId = 'shift_today_01';

    const products = [
      { id: 'p1', barcode: '4870001000012', name: 'Чай зелёный Premium 100г', category: 'Напитки', costPrice: 20, salePrice: 30, stock: 28, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p2', barcode: '4870001000029', name: 'Кофе молотый Arabica 250г', category: 'Напитки', costPrice: 45, salePrice: 65, stock: 14, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p3', barcode: '4870001000036', name: 'Вода минеральная 1.5л', category: 'Напитки', costPrice: 3.5, salePrice: 6, stock: 64, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p4', barcode: '4870001000043', name: 'Сок яблочный натуральный 1л', category: 'Напитки', costPrice: 11, salePrice: 16, stock: 22, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p5', barcode: '4870001000050', name: 'Молоко фермерское 1л', category: 'Молочное', costPrice: 8, salePrice: 12, stock: 19, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p6', barcode: '4870001000067', name: 'Сыр сливочный 200г', category: 'Молочное', costPrice: 18, salePrice: 26, stock: 4, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p7', barcode: '4870001000074', name: 'Масло подсолнечное 1л', category: 'Бакалея', costPrice: 17, salePrice: 23, stock: 31, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p8', barcode: '4870001000081', name: 'Сахар-песок 1кг', category: 'Бакалея', costPrice: 10, salePrice: 13.5, stock: 45, unit: 'kg', updatedAt: hoursAgo(24) },
      { id: 'p9', barcode: '4870001000098', name: 'Рис Девзира 1кг', category: 'Бакалея', costPrice: 19, salePrice: 27, stock: 18, unit: 'kg', updatedAt: hoursAgo(24) },
      { id: 'p10', barcode: '4870001000104', name: 'Хлеб домашний (лепёшка)', category: 'Выпечка', costPrice: 3, salePrice: 5, stock: 35, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p11', barcode: '4870001000111', name: 'Шоколад тёмный 90г', category: 'Сладости', costPrice: 12, salePrice: 19, stock: 3, unit: 'pcs', updatedAt: hoursAgo(24) },
      { id: 'p12', barcode: '4870001000128', name: 'Печенье овсяное 300г', category: 'Сладости', costPrice: 14, salePrice: 21, stock: 16, unit: 'pcs', updatedAt: hoursAgo(24) }
    ];

    const makeSale = (id, receiptNo, hrsAgo, shift, method, lines) => {
      const items = lines.map(([p, qty]) => {
        const lineRevenue = roundMoney(p.salePrice * qty);
        const lineCost = roundMoney(p.costPrice * qty);
        return {
          productId: p.id,
          name: p.name,
          qty: qty,
          unitCost: p.costPrice,
          unitPrice: p.salePrice,
          lineRevenue: lineRevenue,
          lineCost: lineCost,
          lineProfit: roundMoney(lineRevenue - lineCost)
        };
      });
      const totalRevenue = roundMoney(items.reduce((s, i) => s + i.lineRevenue, 0));
      const totalCost = roundMoney(items.reduce((s, i) => s + i.lineCost, 0));
      const totalProfit = roundMoney(totalRevenue - totalCost);
      const cashReceived = method === 'cash' ? Math.ceil(totalRevenue / 10) * 10 : totalRevenue;
      return {
        id: id,
        receiptNo: receiptNo,
        timestamp: hoursAgo(hrsAgo),
        shiftId: shift,
        items: items,
        totalRevenue: totalRevenue,
        totalCost: totalCost,
        totalProfit: totalProfit,
        paymentMethod: method,
        cashReceived: cashReceived,
        change: roundMoney(cashReceived - totalRevenue),
        refunded: false
      };
    };

    const sales = [
      makeSale('s1', '000101', 4.5, shiftId, 'cash', [[products[0], 2], [products[9], 3]]),
      makeSale('s2', '000102', 3.2, shiftId, 'card', [[products[1], 1], [products[10], 2]]),
      makeSale('s3', '000103', 2.4, shiftId, 'cash', [[products[6], 2], [products[7], 3], [products[2], 4]]),
      makeSale('s4', '000104', 1.1, shiftId, 'cash', [[products[8], 2], [products[4], 2], [products[5], 1]]),
      makeSale('s5', '000105', 0.4, shiftId, 'card', [[products[0], 3], [products[3], 2], [products[11], 1]]),
      // Past shift sale
      makeSale('s_old1', '000098', 29, 'shift_prev_01', 'cash', [[products[0], 5], [products[1], 2], [products[8], 3]])
    ];

    const pastShiftSales = sales.filter((s) => s.shiftId === 'shift_prev_01');
    const pastRev = roundMoney(pastShiftSales.reduce((s, r) => s + r.totalRevenue, 0));
    const pastCost = roundMoney(pastShiftSales.reduce((s, r) => s + r.totalCost, 0));

    return {
      products: products,
      sales: sales,
      shifts: [
        {
          id: 'shift_prev_01',
          openedAt: hoursAgo(34),
          closedAt: hoursAgo(24),
          openingCash: 200,
          status: 'closed',
          salesCount: pastShiftSales.length,
          revenue: pastRev,
          costOfGoods: pastCost,
          netProfit: roundMoney(pastRev - pastCost),
          cashTotal: pastRev,
          cardTotal: 0
        }
      ],
      currentShift: {
        id: shiftId,
        openedAt: hoursAgo(6),
        closedAt: null,
        openingCash: 200,
        status: 'open'
      },
      nextReceiptNum: 106,
      lastBackupAt: null,
      settings: {
        lang: 'ru',
        currency: 'TJS',
        shopName: 'Solin Market',
        shopAddress: 'ул. Рудаки, 45',
        shopPhone: '+992 90 000 00 00',
        scannerSound: true
      }
    };
  }

  function loadState() {
    const raw = safeGet(STORAGE_KEY);
    if (!raw) {
      const demo = createDemoState();
      saveState(demo);
      return demo;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.products)) {
        throw new Error('corrupt');
      }
      if (!parsed.settings) parsed.settings = createDemoState().settings;
      if (!Array.isArray(parsed.sales)) parsed.sales = [];
      if (!Array.isArray(parsed.shifts)) parsed.shifts = [];
      if (!parsed.nextReceiptNum) parsed.nextReceiptNum = parsed.sales.length + 101;
      return parsed;
    } catch (_) {
      const demo = createDemoState();
      saveState(demo);
      return demo;
    }
  }

  function saveState(state) {
    safeSet(STORAGE_KEY, JSON.stringify(state));
  }

  function loadSnapshots() {
    try {
      const raw = safeGet(SNAPSHOTS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveSnapshot(state) {
    const list = loadSnapshots();
    const snap = {
      id: uid('snap'),
      createdAt: new Date().toISOString(),
      productsCount: state.products.length,
      salesCount: state.sales.length,
      data: JSON.parse(JSON.stringify(state))
    };
    list.unshift(snap);
    const trimmed = list.slice(0, 5);
    safeSet(SNAPSHOTS_KEY, JSON.stringify(trimmed));
    return trimmed;
  }

  window.SolinDB = {
    loadState,
    saveState,
    createDemoState,
    loadSnapshots,
    saveSnapshot,
    roundMoney,
    uid
  };
})();
