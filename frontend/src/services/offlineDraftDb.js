// Armazenamento leve em IndexedDB para manter fotos e áudio de ultrassom em andamento
// (evita perder capturas ou gravações se o celular recarregar a aba ou oscilar o 4G/Wi-Fi).

const DB_NAME = 'vetaro_offline_drafts';
const DB_VERSION = 3;
const STORE_NAME = 'ultrasound_files';
const AUDIO_STORE_NAME = 'ultrasound_audio';
const MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48 horas

function openDraftDb() {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        const tx = ev.target.transaction;

        // Garante migração segura da v1 (onde ultrasound_files não possuía keyPath)
        // para o esquema unificado com keyPath: 'tabKey' sem falhas silenciosas de DataError.
        if (db.objectStoreNames.contains(STORE_NAME)) {
          try {
            const existing = tx.objectStore(STORE_NAME);
            if (existing.keyPath !== 'tabKey') {
              db.deleteObjectStore(STORE_NAME);
              db.createObjectStore(STORE_NAME, { keyPath: 'tabKey' });
            }
          } catch (_) {
            try { db.deleteObjectStore(STORE_NAME); } catch (__) {}
            db.createObjectStore(STORE_NAME, { keyPath: 'tabKey' });
          }
        } else {
          db.createObjectStore(STORE_NAME, { keyPath: 'tabKey' });
        }

        if (db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
          try {
            const existingAudio = tx.objectStore(AUDIO_STORE_NAME);
            if (existingAudio.keyPath !== 'tabKey') {
              db.deleteObjectStore(AUDIO_STORE_NAME);
              db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'tabKey' });
            }
          } catch (_) {
            try { db.deleteObjectStore(AUDIO_STORE_NAME); } catch (__) {}
            db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'tabKey' });
          }
        } else {
          db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'tabKey' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          try { db.close(); } catch (_) {}
        };
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

function closeQuietly(db) {
  if (!db) return;
  try {
    db.close();
  } catch (_) {}
}

export async function salvarFotosRascunho(tabKey, rawFiles = [], metaList = []) {
  if (!tabKey) return false;
  if (!rawFiles || rawFiles.length === 0) {
    await limparFotosRascunho(tabKey);
    return true;
  }
  const db = await openDraftDb();
  if (!db) return false;
  try {
    const items = rawFiles.map((file, idx) => ({
      name: file.name || `captura_${idx + 1}.jpg`,
      type: file.type || 'image/jpeg',
      lastModified: file.lastModified || Date.now(),
      blob: file,
      meta: Array.isArray(metaList) && metaList[idx] ? metaList[idx] : null
    }));
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (store.keyPath === 'tabKey') {
        store.put({ tabKey, updatedAt: Date.now(), items });
      } else {
        store.put({ updatedAt: Date.now(), items }, tabKey);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch (_) {
    // Falha silenciosa se quota do navegador estiver cheia
    return false;
  } finally {
    closeQuietly(db);
  }
}

export async function carregarFotosRascunho(tabKey) {
  if (!tabKey) return [];
  const db = await openDraftDb();
  if (!db) return [];
  let expirado = false;
  try {
    const record = await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(tabKey);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    const lista = Array.isArray(record?.items)
      ? record.items
      : Array.isArray(record?.files)
      ? record.files
      : null;
    if (!record || !lista) return [];
    if (record.updatedAt && Date.now() - record.updatedAt > MAX_AGE_MS) {
      expirado = true;
      return [];
    }
    return lista
      .filter((it) => it && it.blob)
      .map((it) => {
        const f = new File([it.blob], it.name || 'captura.jpg', {
          type: it.type || it.blob.type || 'image/jpeg',
          lastModified: it.lastModified || Date.now()
        });
        f._vetaroDraftMeta = it.meta || null;
        return f;
      });
  } catch (_) {
    return [];
  } finally {
    closeQuietly(db);
    if (expirado) {
      await limparFotosRascunho(tabKey);
    }
  }
}

export async function limparFotosRascunho(tabKey) {
  if (!tabKey) return;
  const db = await openDraftDb();
  if (!db) return;
  try {
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(tabKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch (_) {
    // noop
  } finally {
    closeQuietly(db);
  }
}

export async function salvarAudioRascunho(tabKey, audioFile, meta = {}) {
  if (!tabKey) return false;
  if (!audioFile) {
    await limparAudioRascunho(tabKey);
    return true;
  }
  const db = await openDraftDb();
  if (!db) return false;
  try {
    return await new Promise((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUDIO_STORE_NAME);
      const payload = {
        tabKey,
        updatedAt: Date.now(),
        name: audioFile.name || 'audio_clinico.webm',
        type: audioFile.type || 'audio/webm',
        lastModified: audioFile.lastModified || Date.now(),
        blob: audioFile,
        meta: meta || {}
      };
      if (store.keyPath === 'tabKey') {
        store.put(payload);
      } else {
        store.put(payload, tabKey);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch (_) {
    // Falha silenciosa se quota do navegador estiver cheia
    return false;
  } finally {
    closeQuietly(db);
  }
}

export async function carregarAudioRascunho(tabKey) {
  if (!tabKey) return null;
  const db = await openDraftDb();
  if (!db) return null;
  let expirado = false;
  try {
    const record = await new Promise((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const req = tx.objectStore(AUDIO_STORE_NAME).get(tabKey);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    if (!record || !record.blob) return null;
    if (record.updatedAt && Date.now() - record.updatedAt > MAX_AGE_MS) {
      expirado = true;
      return null;
    }
    const file = new File([record.blob], record.name || 'audio_clinico.webm', {
      type: record.type || record.blob.type || 'audio/webm',
      lastModified: record.lastModified || Date.now()
    });
    return {
      file,
      meta: { ...(record.meta || {}), savedOffline: true }
    };
  } catch (_) {
    return null;
  } finally {
    closeQuietly(db);
    if (expirado) {
      await limparAudioRascunho(tabKey);
    }
  }
}

export async function limparAudioRascunho(tabKey) {
  if (!tabKey) return;
  const db = await openDraftDb();
  if (!db) return;
  try {
    await new Promise((resolve) => {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      tx.objectStore(AUDIO_STORE_NAME).delete(tabKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch (_) {
    // noop
  } finally {
    closeQuietly(db);
  }
}
