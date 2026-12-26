const MEDIA_DB_NAME = 'threadkeep-media';
const MEDIA_DB_VERSION = 1;
const MEDIA_STORE_NAME = 'files';
let mediaDbPromise = null;
function waitForRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function waitForTransaction(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}
function openMediaDb() {
  if (!mediaDbPromise) {
    const request = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(MEDIA_STORE_NAME, { keyPath: ['postKey', 'position'] });
      store.createIndex('postKey', 'postKey');
      store.createIndex('typeSize', ['type', 'size']);
    };
    mediaDbPromise = waitForRequest(request).then((db) => {
      db.onversionchange = () => {
        db.close();
        mediaDbPromise = null;
      };
      return db;
    }, (error) => {
      mediaDbPromise = null;
      throw error;
    });
  }
  return mediaDbPromise;
}
async function runMediaTransaction(mode, work) {
  const db = await openMediaDb();
  const transaction = db.transaction(MEDIA_STORE_NAME, mode);
  const completed = waitForTransaction(transaction);
  const [result] = await Promise.all([work(transaction.objectStore(MEDIA_STORE_NAME)), completed]);
  return result;
}
function eachCursorEntry(request, visit) {
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve();
        return;
      }
      visit(cursor);
      cursor.continue();
    };
  });
}
function getPostMedia(postKey) {
  return runMediaTransaction('readonly', async (store) => {
    const files = await waitForRequest(store.index('postKey').getAll(postKey));
    return files.sort((a, b) => a.position - b.position);
  });
}
function countPostMedia(postKey) {
  return runMediaTransaction('readonly', store => waitForRequest(store.index('postKey').count(postKey)));
}
function putMediaFile(file) {
  return runMediaTransaction('readwrite', store => waitForRequest(store.put(file)));
}
function deletePostMediaFrom(postKey, firstPosition) {
  return runMediaTransaction('readwrite', store => waitForRequest(
    store.delete(IDBKeyRange.bound([postKey, firstPosition], [postKey, Infinity]))
  ));
}
function deleteMediaByType(type) {
  return runMediaTransaction('readwrite', store => eachCursorEntry(
    store.index('typeSize').openKeyCursor(IDBKeyRange.bound([type, 0], [type, Infinity])),
    cursor => store.delete(cursor.primaryKey)
  ));
}
async function getMediaUsage() {
  const usage = { image: { count: 0, size: 0 }, video: { count: 0, size: 0 } };
  await runMediaTransaction('readonly', store => eachCursorEntry(store.index('typeSize').openKeyCursor(), ({ key: [type, size] }) => {
    usage[type].count++;
    usage[type].size += size;
  }));
  return usage;
}
async function getMediaPostKeys() {
  const postKeys = [];
  await runMediaTransaction('readonly', store => eachCursorEntry(
    store.index('postKey').openKeyCursor(null, 'nextunique'),
    cursor => postKeys.push(cursor.key)
  ));
  return postKeys;
}
async function discardOrphanMedia(postKeys) {
  try {
    const candidates = postKeys || await getMediaPostKeys();
    if (candidates.length === 0) return;
    const stored = await chrome.storage.local.get(candidates);
    for (const postKey of candidates) {
      if (!(postKey in stored)) await deletePostMediaFrom(postKey, 0);
    }
  } catch (error) {
    console.warn('[Threadkeep] 清理圖片和影片失敗，下次啟動瀏覽器時會再試:', error);
  }
}
