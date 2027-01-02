// Solin POS — Portable JSON Backup & Restore with FNV-1a Integrity Checksum
// Works identically on PC and Android WebView

(function () {
  function canonicalStringify(value) {
    if (value === null || typeof value !== 'object') {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return '[' + value.map(canonicalStringify).join(',') + ']';
    }
    const keys = Object.keys(value).sort();
    return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}';
  }

  function fnv1a(str) {
    let h = 0x811c9dc5;
    let bytes;
    if (typeof TextEncoder !== 'undefined') {
      bytes = new TextEncoder().encode(str);
    } else {
      bytes = [];
      for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        if (c < 128) bytes.push(c);
        else bytes.push(c & 0xff);
      }
    }
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193);
    }
    return 'fnv1a-' + (h >>> 0).toString(16).padStart(8, '0');
  }

  function buildEnvelope(state) {
    const data = {
      products: state.products || [],
      sales: state.sales || [],
      shifts: state.shifts || [],
      currentShift: state.currentShift || null,
      settings: state.settings || {}
    };
    const checksum = fnv1a(canonicalStringify(data));
    return {
      app: 'Solin',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      currency: (state.settings && state.settings.currency) || 'TJS',
      lang: (state.settings && state.settings.lang) || 'ru',
      checksum: checksum,
      data: data
    };
  }

  function validateEnvelope(obj) {
    if (!obj || typeof obj !== 'object') {
      return { valid: false, error: 'not_object' };
    }
    if (obj.app !== 'Solin') {
      return { valid: false, error: 'wrong_app' };
    }
    if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
      return { valid: false, error: 'bad_version' };
    }
    if (!obj.data || typeof obj.data !== 'object') {
      return { valid: false, error: 'missing_data' };
    }
    if (!Array.isArray(obj.data.products) || !Array.isArray(obj.data.sales) || !Array.isArray(obj.data.shifts)) {
      return { valid: false, error: 'bad_arrays' };
    }
    const expected = fnv1a(canonicalStringify(obj.data));
    const checksumOk = typeof obj.checksum === 'string' && obj.checksum.length > 0 && obj.checksum === expected;
    return {
      valid: true,
      checksumOk: checksumOk,
      envelope: obj,
      counts: {
        products: obj.data.products.length,
        sales: obj.data.sales.length,
        shifts: obj.data.shifts.length + (obj.data.currentShift ? 1 : 0)
      }
    };
  }

  function exportToFile(state) {
    const env = buildEnvelope(state);
    const json = JSON.stringify(env, null, 2);
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const filename =
      'solin-backup-' +
      d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
      pad(d.getHours()) + pad(d.getMinutes()) + '.json';

    // Android WebView native bridge support if available
    if (window.SolinAndroid && typeof window.SolinAndroid.saveBackup === 'function') {
      window.SolinAndroid.saveBackup(filename, json);
      return { filename, exportedAt: env.exportedAt };
    }

    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
    return { filename, exportedAt: env.exportedAt };
  }

  function mergeRecords(existing, incoming, key) {
    const map = new Map();
    (existing || []).forEach((item) => map.set(item[key], item));
    (incoming || []).forEach((item) => {
      if (!map.has(item[key])) {
        map.set(item[key], item);
      } else {
        const cur = map.get(item[key]);
        if ((item.updatedAt || '') > (cur.updatedAt || '')) {
          map.set(item[key], item);
        }
      }
    });
    return Array.from(map.values());
  }

  window.SolinBackup = {
    buildEnvelope,
    validateEnvelope,
    exportToFile,
    mergeRecords,
    fnv1a
  };
})();
