/* store.js — 端末内(localStorage)のみのデータ層。外部送信は一切しない。 */
(function (HD) {
  'use strict';

  var KEY = 'hd.v1';
  var SCHEMA = 1;
  var COLLECTIONS = ['reframes', 'lensRuns', 'deepDives', 'beliefs', 'expansions'];

  function blank() {
    return {
      version: SCHEMA,
      settings: { theme: 'dark', timerSeconds: 180 },
      reframes: [],
      lensRuns: [],
      deepDives: [],
      beliefs: [],
      expansions: []
    };
  }

  var memoryFallback = null;   // localStorage が使えない環境（プライベートモード等）用
  var cache = null;

  function readRaw() {
    try {
      return window.localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }

  function writeRaw(str) {
    try {
      window.localStorage.setItem(KEY, str);
      return true;
    } catch (e) {
      memoryFallback = str;
      return false;
    }
  }

  /** 保存形式の欠損を埋める（将来のスキーマ変更もここで吸収する） */
  function normalize(obj) {
    var base = blank();
    if (!obj || typeof obj !== 'object') return base;
    base.version = SCHEMA;
    if (obj.settings && typeof obj.settings === 'object') {
      if (obj.settings.theme === 'light' || obj.settings.theme === 'dark') {
        base.settings.theme = obj.settings.theme;
      }
      var t = parseInt(obj.settings.timerSeconds, 10);
      if (!isNaN(t) && t >= 30 && t <= 1800) base.settings.timerSeconds = t;
    }
    COLLECTIONS.forEach(function (k) {
      if (Array.isArray(obj[k])) base[k] = obj[k].filter(function (r) {
        return r && typeof r === 'object' && typeof r.id === 'string';
      });
    });
    return base;
  }

  function load() {
    if (cache) return cache;
    var raw = readRaw();
    if (raw === null) raw = memoryFallback;
    if (!raw) { cache = blank(); return cache; }
    try {
      cache = normalize(JSON.parse(raw));
    } catch (e) {
      cache = blank();
    }
    return cache;
  }

  function persist() {
    var ok = writeRaw(JSON.stringify(cache));
    HD.bus && HD.bus.emit('store:changed');
    return ok;
  }

  var Store = {
    /** 現在のデータ全体（読み取り用。変更は update 経由で） */
    get data() { return load(); },

    /** fn(data) の中で書き換えて保存 */
    update: function (fn) {
      var d = load();
      fn(d);
      return persist();
    },

    setting: function (key, value) {
      if (arguments.length === 1) return load().settings[key];
      Store.update(function (d) { d.settings[key] = value; });
      return value;
    },

    add: function (collection, record) {
      record.id = record.id || Store.newId();
      record.ts = record.ts || Date.now();
      Store.update(function (d) { d[collection].unshift(record); });
      return record;
    },

    replace: function (collection, id, patch) {
      Store.update(function (d) {
        for (var i = 0; i < d[collection].length; i++) {
          if (d[collection][i].id === id) {
            Object.keys(patch).forEach(function (k) { d[collection][i][k] = patch[k]; });
            return;
          }
        }
      });
    },

    remove: function (collection, id) {
      Store.update(function (d) {
        d[collection] = d[collection].filter(function (r) { return r.id !== id; });
      });
    },

    find: function (collection, id) {
      return load()[collection].filter(function (r) { return r.id === id; })[0] || null;
    },

    newId: function () {
      if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
      return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    },

    /** すべての記録を時系列でまとめた配列（ダッシュボード用） */
    timeline: function () {
      var d = load();
      var out = [];
      d.reframes.forEach(function (r) { out.push({ kind: 'reframe', ts: r.ts, rec: r }); });
      d.lensRuns.forEach(function (r) { out.push({ kind: 'lens', ts: r.ts, rec: r }); });
      d.deepDives.forEach(function (r) { out.push({ kind: 'deep', ts: r.ts, rec: r }); });
      d.expansions.forEach(function (r) { out.push({ kind: 'expand', ts: r.ts, rec: r }); });
      return out.sort(function (a, b) { return b.ts - a.ts; });
    },

    exportJSON: function () {
      return JSON.stringify(load(), null, 2);
    },

    /** import。mode='merge' は id 重複を除いて追記、'replace' は総入れ替え */
    importJSON: function (text, mode) {
      var incoming = normalize(JSON.parse(text));
      if (mode === 'replace') {
        cache = incoming;
        persist();
        return { added: countRecords(incoming), mode: 'replace' };
      }
      var added = 0;
      Store.update(function (d) {
        COLLECTIONS.forEach(function (k) {
          var seen = {};
          d[k].forEach(function (r) { seen[r.id] = true; });
          incoming[k].forEach(function (r) {
            if (!seen[r.id]) { d[k].push(r); seen[r.id] = true; added++; }
          });
          d[k].sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
        });
      });
      return { added: added, mode: 'merge' };
    },

    clearAll: function () {
      cache = blank();
      persist();
    },

    /** localStorage が実際に書けているか */
    persistent: function () {
      try {
        window.localStorage.setItem(KEY + '.probe', '1');
        window.localStorage.removeItem(KEY + '.probe');
        return true;
      } catch (e) {
        return false;
      }
    }
  };

  function countRecords(d) {
    return COLLECTIONS.reduce(function (n, k) { return n + d[k].length; }, 0);
  }
  Store.countRecords = function () { return countRecords(load()); };

  HD.Store = Store;

})(window.HD = window.HD || {});
