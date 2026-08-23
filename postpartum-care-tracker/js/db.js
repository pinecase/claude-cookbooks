/* IndexedDB 数据层：所有数据仅保存在本机设备上 */
(function () {
  'use strict';

  const DB_NAME = 'yuezi-tracker';
  const DB_VERSION = 1;
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('mothers')) {
          db.createObjectStore('mothers', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('babies')) {
          const s = db.createObjectStore('babies', { keyPath: 'id' });
          s.createIndex('byMother', 'motherId');
        }
        if (!db.objectStoreNames.contains('records')) {
          const s = db.createObjectStore('records', { keyPath: 'id' });
          s.createIndex('bySubject', 'subjectId');
          s.createIndex('byTime', 'time');
        }
        if (!db.objectStoreNames.contains('staff')) {
          db.createObjectStore('staff', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('handovers')) {
          db.createObjectStore('handovers', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function tx(store, mode, fn) {
    return openDB().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      const out = fn(s);
      t.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    }));
  }

  function reqToPromise(storeName, mode, fn) {
    return openDB().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(storeName, mode);
      const req = fn(t.objectStore(storeName));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  }

  const DB = {
    put: (store, obj) => tx(store, 'readwrite', (s) => s.put(obj)).then(() => obj),
    get: (store, id) => reqToPromise(store, 'readonly', (s) => s.get(id)),
    del: (store, id) => tx(store, 'readwrite', (s) => s.delete(id)),
    all: (store) => reqToPromise(store, 'readonly', (s) => s.getAll()),
    byIndex: (store, index, value) =>
      reqToPromise(store, 'readonly', (s) => s.index(index).getAll(value)),
    clearAll: async function () {
      const stores = ['mothers', 'babies', 'records', 'staff', 'handovers'];
      for (const st of stores) await tx(st, 'readwrite', (s) => s.clear());
    },
    exportAll: async function () {
      const [mothers, babies, records, staff, handovers] = await Promise.all([
        DB.all('mothers'), DB.all('babies'), DB.all('records'), DB.all('staff'), DB.all('handovers'),
      ]);
      return { version: 1, exportedAt: new Date().toISOString(), mothers, babies, records, staff, handovers };
    },
    importAll: async function (data) {
      const map = { mothers: 'mothers', babies: 'babies', records: 'records', staff: 'staff', handovers: 'handovers' };
      for (const key of Object.keys(map)) {
        const rows = Array.isArray(data[key]) ? data[key] : [];
        for (const row of rows) {
          if (row && row.id) await DB.put(map[key], row);
        }
      }
    },
  };

  window.DB = DB;
})();
