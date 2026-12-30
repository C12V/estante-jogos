(function (global) {
  'use strict';

  const STORAGE_KEY = 'estante_jogos_state_v1';
  const IDB_NAME = 'estante_jogos_db';
  const IDB_STORE = 'snapshots';
  const KEY_SLOT = 'estante_jogos_byok_gemini';
  const KEY_MODEL_SLOT = 'estante_jogos_byok_model';
  const MAX_IMPORT_BYTES = 512 * 1024;
  const ALLOWED_COVER_HOSTS = new Set([
    'shared.fastly.steamstatic.com',
    'shared.akamai.steamstatic.com',
    'images.gog-statics.com'
  ]);

  let memoryState = null;

  function safeStr(v, maxLen, fallback) {
    if (typeof v !== 'string') return fallback || '';
    return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLen || 120);
  }

  function safeNum(v, lo, hi, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return n < lo ? lo : n > hi ? hi : n;
  }

  function validateCoverUrl(raw) {
    const s = safeStr(raw, 300, '');
    if (!s) return '';
    try {
      const u = new URL(s);
      if (u.protocol !== 'https:') return '';
      if (!ALLOWED_COVER_HOSTS.has(u.hostname)) return '';
      return u.toString();
    } catch (_err) {
      return '';
    }
  }

  function sanitizeGame(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const catIds = new Set(['curto', 'acao', 'indie', 'historia', 'rpg', 'estrategia']);
    const storeIds = new Set(['steam', 'epic', 'gog']);
    const statusIds = new Set(['playing', 'backlog', 'paused', 'completed', 'dropped']);
    const linuxIds = new Set(['native', 'platinum', 'gold', 'silver']);
    const moodIds = new Set(['relaxar', 'adrenalina', 'imersao', 'pensar', 'curto']);

    const title = safeStr(raw.title, 90, '');
    if (!title) return null;

    const moods = Array.isArray(raw.moods)
      ? raw.moods.filter(function (m) { return moodIds.has(m); }).slice(0, 5)
      : [];
    const shelves = Array.isArray(raw.shelves)
      ? raw.shelves.map(function (s) { return safeStr(s, 48, ''); }).filter(Boolean).slice(0, 20)
      : [];

    const appIdRaw = safeStr(String(raw.steamAppId || ''), 12, '');
    const steamAppId = /^\d+$/.test(appIdRaw) ? appIdRaw : '';

    return {
      id: safeStr(raw.id, 48, 'game-' + Date.now().toString(36) + '-' + idx),
      title,
      subtitle: safeStr(raw.subtitle, 80, ''),
      store: storeIds.has(raw.store) ? raw.store : 'steam',
      category: catIds.has(raw.category) ? raw.category : 'indie',
      status: statusIds.has(raw.status) ? raw.status : 'backlog',
      hours: Math.round(safeNum(raw.hours, 0, 2000, 10)),
      rating: Math.round(safeNum(raw.rating, 0, 5, 0)),
      year: Math.round(safeNum(raw.year, 1970, 2035, 2020)),
      saga: safeStr(raw.saga, 60, ''),
      sagaOrder: Math.round(safeNum(raw.sagaOrder, 0, 30, 0)),
      linux: linuxIds.has(raw.linux) ? raw.linux : 'platinum',
      moods,
      queue: Boolean(raw.queue),
      shelves,
      steamAppId,
      coverUrl: validateCoverUrl(raw.coverUrl),
      tone: Math.floor(safeNum(raw.tone, 0, 9, idx % 10)),
      notes: safeStr(raw.notes, 600, '')
    };
  }

  function sanitizeWishlistItem(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const title = safeStr(raw.title, 90, '');
    if (!title) return null;
    const storeIds = new Set(['steam', 'epic', 'gog']);
    const catIds = new Set(['curto', 'acao', 'indie', 'historia', 'rpg', 'estrategia']);
    return {
      id: safeStr(raw.id, 48, 'wish-' + Date.now().toString(36) + '-' + idx),
      title,
      store: storeIds.has(raw.store) ? raw.store : 'steam',
      category: catIds.has(raw.category) ? raw.category : 'indie',
      window: safeStr(raw.window, 40, 'A definir'),
      saga: safeStr(raw.saga, 60, ''),
      notes: safeStr(raw.notes, 300, '')
    };
  }

  function sanitizeShelf(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;
    const name = safeStr(raw.name, 50, '');
    if (!name) return null;
    return {
      id: safeStr(raw.id, 48, 'shelf-' + Date.now().toString(36) + '-' + idx),
      name,
      description: safeStr(raw.description, 160, '')
    };
  }

  function normalizeState(raw) {
    const base = global.EstanteJogos.Catalog.createDemoSnapshot();
    if (!raw || typeof raw !== 'object') return base;
    const games = Array.isArray(raw.games)
      ? raw.games.slice(0, 500).map(sanitizeGame).filter(Boolean)
      : [];
    const wishlist = Array.isArray(raw.wishlist)
      ? raw.wishlist.slice(0, 200).map(sanitizeWishlistItem).filter(Boolean)
      : [];
    const shelves = Array.isArray(raw.shelves)
      ? raw.shelves.slice(0, 40).map(sanitizeShelf).filter(Boolean)
      : [];
    const settingsIn = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    return {
      schemaVersion: 1,
      games,
      wishlist,
      shelves,
      settings: {
        theme: settingsIn.theme === 'light' ? 'light' : 'dark',
        sound: settingsIn.sound !== false,
        externalCovers: Boolean(settingsIn.externalCovers)
      }
    };
  }

  function mirrorToIndexedDB(snapshot) {
    if (typeof indexedDB === 'undefined') return;
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = function () {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(snapshot, 'latest');
          tx.oncomplete = function () { db.close(); };
        } catch (_err) {
          return;
        }
      };
    } catch (_err) {
      return;
    }
  }

  function saveState(nextState) {
    memoryState = nextState;
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
    } catch (_err) {
      // Private browsing may reject localStorage writes; memory state remains active.
    }
    mirrorToIndexedDB(nextState);
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        memoryState = normalizeState(parsed);
        return memoryState;
      }
    } catch (_err) {
      // Fall back to starter demo snapshot below.
    }
    memoryState = global.EstanteJogos.Catalog.createDemoSnapshot();
    saveState(memoryState);
    return memoryState;
  }

  function exportJSON(state) {
    return JSON.stringify(state, null, 2);
  }

  function importJSON(rawText) {
    if (typeof rawText !== 'string') {
      return { ok: false, error: 'Conteúdo inválido.' };
    }
    const bytes = new TextEncoder().encode(rawText).length;
    if (bytes > MAX_IMPORT_BYTES) {
      return { ok: false, error: 'Arquivo acima do limite de 512 KB.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_err) {
      return { ok: false, error: 'JSON malformado.' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'O JSON precisa ser um objeto.' };
    }
    return { ok: true, state: normalizeState(parsed) };
  }

  function escapeCSV(val) {
    let s = String(val === undefined || val === null ? '' : val);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    if (/[",\n\r]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function exportCSV(state) {
    const header = ['Titulo', 'Loja', 'Categoria', 'Status', 'Horas', 'Nota', 'Ano', 'Saga', 'Linux', 'Fila', 'Notas'];
    const lines = [header.join(',')];
    for (let i = 0; i < state.games.length; i++) {
      const g = state.games[i];
      lines.push([
        escapeCSV(g.title),
        escapeCSV(g.store),
        escapeCSV(g.category),
        escapeCSV(g.status),
        escapeCSV(g.hours),
        escapeCSV(g.rating),
        escapeCSV(g.year),
        escapeCSV(g.saga),
        escapeCSV(g.linux),
        escapeCSV(g.queue ? 'sim' : 'nao'),
        escapeCSV(g.notes)
      ].join(','));
    }
    return lines.join('\r\n');
  }

  function getStoredApiKey() {
    try {
      const sKey = global.sessionStorage.getItem(KEY_SLOT);
      if (sKey) return { key: sKey, scope: 'session' };
    } catch (_err) {
      // Ignore restricted sessionStorage.
    }
    try {
      const lKey = global.localStorage.getItem(KEY_SLOT);
      if (lKey) return { key: lKey, scope: 'local' };
    } catch (_err) {
      // Ignore restricted localStorage.
    }
    return { key: '', scope: 'session' };
  }

  function saveApiKey(key, scope) {
    clearApiKey();
    const cleaned = String(key || '').trim();
    if (!cleaned) return;
    try {
      if (scope === 'local') {
        global.localStorage.setItem(KEY_SLOT, cleaned);
      } else {
        global.sessionStorage.setItem(KEY_SLOT, cleaned);
      }
    } catch (_err) {
      // Storage unavailable.
    }
  }

  function clearApiKey() {
    try { global.sessionStorage.removeItem(KEY_SLOT); } catch (_err) { void 0; }
    try { global.localStorage.removeItem(KEY_SLOT); } catch (_err) { void 0; }
  }

  function getStoredModel() {
    try {
      const m = global.localStorage.getItem(KEY_MODEL_SLOT);
      if (m === 'gemini-2.5-flash-lite' || m === 'gemini-2.5-flash') return m;
    } catch (_err) {
      void 0;
    }
    return 'gemini-2.5-flash-lite';
  }

  function saveStoredModel(model) {
    const valid = model === 'gemini-2.5-flash' ? 'gemini-2.5-flash' : 'gemini-2.5-flash-lite';
    try { global.localStorage.setItem(KEY_MODEL_SLOT, valid); } catch (_err) { void 0; }
  }

  global.EstanteJogos = global.EstanteJogos || {};
  global.EstanteJogos.Storage = {
    STORAGE_KEY,
    MAX_IMPORT_BYTES,
    ALLOWED_COVER_HOSTS,
    validateCoverUrl,
    sanitizeGame,
    sanitizeWishlistItem,
    sanitizeShelf,
    normalizeState,
    loadState,
    saveState,
    exportJSON,
    importJSON,
    escapeCSV,
    exportCSV,
    getStoredApiKey,
    saveApiKey,
    clearApiKey,
    getStoredModel,
    saveStoredModel
  };
})(window);
