const ARTICLE_KEY_PREFIX = 'post:';
const LEGACY_ARTICLES_KEY = 'savedArticles';
const ARTICLE_UPDATE_FIELDS = ['timestamp', 'timestampTitle', 'content', 'tags', 'status', 'expiredAt', 'expiredReason', 'expiredCheckedAt', 'timestampUpdatedAt', 'embeddable', 'embeddableReason', 'embeddableCheckedAt'];
const THEME_PREFERENCE_KEY = 'themePreference';
const SOUND_EFFECTS_KEY = 'soundEffects';
const BACKGROUND_MUSIC_KEY = 'backgroundMusic';
const EMBED_CHECK_TIMEOUT_MS = 10000;
const GEO_BLOCKED_REASON = 'geo-blocked';
const GEO_BLOCK_PAGE_MARKER = '"tracePolicy":"barcelona.geoBlockPage"';
const SAVE_MEDIA_MESSAGE = 'save-media';
const READ_ORIGINAL_TEXT_MESSAGE = 'read-original-text';
const THREADS_EMBED_SCRIPT_TAG = '<script async src="https://www.threads.com/embed.js"></script>';
const THREADS_HOST_PATTERN = /^(?:www\.)?threads\.(?:com|net)$/i;
function isThreadsPostLink(postLink) {
  try {
    const url = new URL(postLink);
    return !/\s/.test(postLink) && url.protocol === 'https:' && THREADS_HOST_PATTERN.test(url.hostname);
  } catch (err) {
    return false;
  }
}
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
const HTML_ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#039;': "'" };
function unescapeHtml(text) {
  return text.replace(/&(?:amp|lt|gt|quot|#039);/g, entity => HTML_ENTITIES[entity]);
}
function buildThreadsEmbedCode(postLink) {
  if (!isThreadsPostLink(postLink)) return '';
  const match = postLink.match(/\/(post|t)\/([^\/\?]+)/);
  const postId = match ? match[2] : '';
  return `<blockquote data-theme="auto" class="text-post-media" data-text-post-permalink="${escapeHtml(postLink)}" data-text-post-version="0" id="ig-tp-${escapeHtml(postId)}" style=" background:#FFF; border-width: 1px; border-style: solid; border-color: #00000026; border-radius: 16px; max-width:650px; margin: 1px; min-width:270px; padding:0; width:99.375%; width:-webkit-calc(100% - 2px); width:calc(100% - 2px);"> <a href="${escapeHtml(postLink)}" style=" background:#FFFFFF; line-height:0; padding:0 0; text-align:center; text-decoration:none; width:100%; font-family: -apple-system, BlinkMacSystemFont, sans-serif;" target="_blank"> <div style=" padding: 40px; display: flex; flex-direction: column; align-items: center;"><div style=" display:block; height:32px; width:32px; padding-bottom:20px;"> <svg aria-label="Threads" height="32px" role="img" viewBox="0 0 192 192" width="32px" xmlns="http://www.w3.org/2000/svg"> <path d="M141.537 88.9883C140.71 88.5919 139.87 88.2104 139.019 87.8451C137.537 60.5382 122.616 44.905 97.5619 44.745C97.4484 44.7443 97.3355 44.7443 97.222 44.7443C82.2364 44.7443 69.7731 51.1409 62.102 62.7807L75.881 72.2328C81.6116 63.5383 90.6052 61.6848 97.2286 61.6848C97.3051 61.6848 97.3819 61.6848 97.4576 61.6855C105.707 61.7381 111.932 64.1366 115.961 68.814C118.893 72.2193 120.854 76.925 121.825 82.8638C114.511 81.6207 106.601 81.2385 98.145 81.7233C74.3247 83.0954 59.0111 96.9879 60.0396 116.292C60.5615 126.084 65.4397 134.508 73.775 140.011C80.8224 144.663 89.899 146.938 99.3323 146.423C111.79 145.74 121.563 140.987 128.381 132.296C133.559 125.696 136.834 117.143 138.28 106.366C144.217 109.949 148.617 114.664 151.047 120.332C155.179 129.967 155.42 145.8 142.501 158.708C131.182 170.016 117.576 174.908 97.0135 175.059C74.2042 174.89 56.9538 167.575 45.7381 153.317C35.2355 139.966 29.8077 120.682 29.6052 96C29.8077 71.3178 35.2355 52.0336 45.7381 38.6827C56.9538 24.4249 74.2039 17.11 97.0132 16.9405C119.988 17.1113 137.539 24.4614 149.184 38.788C154.894 45.8136 159.199 54.6488 162.037 64.9503L178.184 60.6422C174.744 47.9622 169.331 37.0357 161.965 27.974C147.036 9.60668 125.202 0.195148 97.0695 0H96.9569C68.8816 0.19447 47.2921 9.6418 32.7883 28.0793C19.8819 44.4864 13.2244 67.3157 13.0007 95.9325L13 96L13.0007 96.0675C13.2244 124.684 19.8819 147.514 32.7883 163.921C47.2921 182.358 68.8816 191.806 96.9569 192H97.0695C122.03 191.827 139.624 185.292 154.118 170.811C173.081 151.866 172.51 128.119 166.26 113.541C161.776 103.087 153.227 94.5962 141.537 88.9883ZM98.4405 129.507C88.0005 130.095 77.1544 125.409 76.6196 115.372C76.2232 107.93 81.9158 99.626 99.0812 98.6368C101.047 98.5234 102.976 98.468 104.871 98.468C111.106 98.468 116.939 99.0737 122.242 100.233C120.264 124.935 108.662 128.946 98.4405 129.507Z" /></svg></div><div style=" font-size: 15px; line-height: 21px; color: #000000; font-weight: 600; "> 在 Threads 查看</div></div></a></blockquote>\n${THREADS_EMBED_SCRIPT_TAG}`;
}
function getThreadsEmbedPath(postLink) {
  if (!postLink || typeof postLink !== 'string') return '';
  const cleanLink = postLink.split('?')[0].replace(/\/+$/, '');
  const userPostMatch = cleanLink.match(/(?:threads\.net|threads\.com)\/@([^\/]+)\/post\/([^\/\?]+)/i);
  if (userPostMatch) {
    return `/@${encodeURIComponent(userPostMatch[1])}/post/${encodeURIComponent(userPostMatch[2])}/embed`;
  }
  const tMatch = cleanLink.match(/(?:threads\.net|threads\.com)\/t\/([^\/\?]+)/i);
  if (tMatch) {
    return `/t/${encodeURIComponent(tMatch[1])}/embed`;
  }
  return '';
}
async function fetchAsVisitor(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EMBED_CHECK_TIMEOUT_MS);
  try {
    const response = await fetch(url, { credentials: 'omit', cache: 'no-store', signal: controller.signal });
    return { ok: response.ok, status: response.status, html: response.ok ? await response.text() : '' };
  } catch (_) {
    return { ok: false, status: 0, html: '' };
  } finally {
    clearTimeout(timer);
  }
}
async function checkEmbeddable(embedUrl) {
  const embed = await fetchAsVisitor(embedUrl);
  if (embed.html.includes('class="Embed"')) return { embeddable: true, reason: '' };
  if (embed.status !== 500 && !embed.html.includes('class="EmbedError"')) return null;
  const post = await fetchAsVisitor(embedUrl.replace(/\/embed$/, ''));
  if (!post.ok) return { embeddable: false };
  return { embeddable: false, reason: post.html.includes(GEO_BLOCK_PAGE_MARKER) ? GEO_BLOCKED_REASON : '' };
}
function applyEmbeddableResult(article, result) {
  if (typeof result?.embeddable !== 'boolean') return false;
  article.embeddable = result.embeddable;
  article.embeddableCheckedAt = new Date().toISOString();
  if (result.reason) {
    article.embeddableReason = result.reason;
  } else if (result.reason === '') {
    delete article.embeddableReason;
  }
  return true;
}
function pickEmbeddableFields(article) {
  if (typeof article.embeddable !== 'boolean') return {};
  return {
    embeddable: article.embeddable,
    ...(!article.embeddable && article.embeddableReason ? { embeddableReason: article.embeddableReason } : {}),
    embeddableCheckedAt: article.embeddableCheckedAt || ''
  };
}
function isHiddenFromVisitors(article) {
  return article?.embeddable === false && article.embeddableReason === GEO_BLOCKED_REASON;
}
function getTagGroups(articles) {
  const groups = new Map();
  articles.forEach((article) => {
    const seenKeys = new Set();
    (article.tags || []).forEach((tag) => {
      if (!tag) return;
      const key = String(tag).toLowerCase();
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      if (!groups.has(key)) {
        groups.set(key, { key, count: 0, spellings: new Map() });
      }
      const group = groups.get(key);
      group.count++;
      group.spellings.set(tag, (group.spellings.get(tag) || 0) + 1);
    });
  });
  return [...groups.values()].map((group) => {
    let label = '';
    let labelCount = 0;
    group.spellings.forEach((count, spelling) => {
      if (count > labelCount) {
        label = spelling;
        labelCount = count;
      }
    });
    return { key: group.key, label, count: group.count };
  });
}
function getArticleStorageKey(article) {
  const cleanLink = typeof article.postLink === 'string' ? article.postLink.split(/[?#]/)[0].replace(/\/+$/, '') : '';
  const match = cleanLink.match(/(?:\/|^)(?:post|t)\/([a-zA-Z0-9_-]+)/i);
  return ARTICLE_KEY_PREFIX + (match ? match[1] : `id:${article.id}`);
}
function isArticleStorageKey(key) {
  return key.startsWith(ARTICLE_KEY_PREFIX);
}
function toArticleRecords(articles) {
  const records = {};
  articles.forEach((article) => {
    const key = getArticleStorageKey(article);
    if (!(key in records)) {
      records[key] = article;
    }
  });
  return records;
}
function sortArticlesBySavedAt(articles) {
  const savedTime = (article) => {
    const parsed = new Date(article.savedAt || '').getTime();
    return isNaN(parsed) ? 0 : parsed;
  };
  return articles
    .map((article) => ({ article, time: savedTime(article) }))
    .sort((a, b) => b.time - a.time)
    .map((entry) => entry.article);
}
async function migrateLegacyArticles() {
  const result = await chrome.storage.local.get([LEGACY_ARTICLES_KEY]);
  const legacyArticles = result[LEGACY_ARTICLES_KEY];
  if (!Array.isArray(legacyArticles)) return;
  const records = toArticleRecords(legacyArticles);
  const keys = Object.keys(records);
  if (keys.length > 0) {
    const existing = await chrome.storage.local.get(keys);
    const missing = {};
    keys.forEach((key) => {
      if (!(key in existing)) {
        missing[key] = records[key];
      }
    });
    if (Object.keys(missing).length > 0) {
      await chrome.storage.local.set(missing);
    }
    const written = await chrome.storage.local.get(keys);
    const absentCount = keys.filter((key) => !(key in written)).length;
    if (absentCount > 0) {
      throw new Error(`搬移後仍缺少 ${absentCount} 篇貼文，已保留舊資料`);
    }
  }
  await chrome.storage.local.remove(LEGACY_ARTICLES_KEY);
  console.log(`[Threadkeep] 已將 ${legacyArticles.length} 筆舊資料搬移為 ${keys.length} 篇（合併 ${legacyArticles.length - keys.length} 筆重複）`);
}
async function rebuildStoredEmbedCodes(records) {
  const updates = {};
  const isIdKey = key => key === `${ARTICLE_KEY_PREFIX}id:${records[key].id}`;
  const usedIds = new Set(Object.keys(records).filter(isIdKey).map(key => records[key].id));
  Object.keys(records).forEach((key) => {
    const article = records[key];
    const repaired = { ...article };
    if (!isIdKey(key) && (!article.id || usedIds.has(article.id))) repaired.id = key;
    usedIds.add(repaired.id);
    if (typeof article.postLink === 'string') repaired.postLink = article.postLink.replace(/&(?:amp;)+/g, '&');
    if (article.embedCode) repaired.embedCode = buildThreadsEmbedCode(repaired.postLink);
    if (repaired.id !== article.id || repaired.postLink !== article.postLink || repaired.embedCode !== article.embedCode) updates[key] = repaired;
  });
  const count = Object.keys(updates).length;
  if (count === 0) return records;
  try {
    await chrome.storage.local.set(updates);
    console.log(`[Threadkeep] 已修正 ${count} 篇貼文的網址或內嵌程式碼`);
  } catch (error) {
    console.warn('[Threadkeep] 網址或內嵌程式碼修正後寫入失敗，下次開啟會再試:', error);
  }
  return { ...records, ...updates };
}
async function loadArticleRecords() {
  await migrateLegacyArticles();
  const items = await chrome.storage.local.get(null);
  const records = Object.fromEntries(Object.entries(items).filter(([key]) => isArticleStorageKey(key)));
  return sortArticlesBySavedAt(Object.values(await rebuildStoredEmbedCodes(records)));
}
async function saveArticleRecords(articles) {
  if (articles.length === 0) return;
  await chrome.storage.local.set(toArticleRecords(articles));
}
async function removeArticleRecords(articles) {
  const keys = [...new Set(articles.map(getArticleStorageKey))];
  if (keys.length === 0) return;
  await chrome.storage.local.remove(keys);
}
async function replaceAllArticleRecords(currentArticles, nextArticles) {
  const records = toArticleRecords(nextArticles);
  if (Object.keys(records).length > 0) {
    await chrome.storage.local.set(records);
  }
  const staleKeys = [...new Set(currentArticles.map(getArticleStorageKey))].filter((key) => !(key in records));
  if (staleKeys.length > 0) {
    await chrome.storage.local.remove(staleKeys);
  }
  return sortArticlesBySavedAt(Object.values(records));
}
async function mergeArticleUpdates(articles) {
  const records = toArticleRecords(articles);
  const keys = Object.keys(records);
  if (keys.length === 0) return;
  const stored = await chrome.storage.local.get(keys);
  const updates = {};
  keys.forEach((key) => {
    if (!(key in stored)) return;
    const merged = { ...stored[key] };
    ARTICLE_UPDATE_FIELDS.forEach((field) => {
      if (field in records[key]) {
        merged[field] = records[key][field];
      } else {
        delete merged[field];
      }
    });
    updates[key] = merged;
  });
  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }
}
function isSameArticle(a, b) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));
}
function applyStoredArticleChanges(currentArticles, changes) {
  const changedKeys = Object.keys(changes).filter(isArticleStorageKey);
  if (changedKeys.length === 0) {
    return { articles: currentArticles, changed: false };
  }
  const byKey = new Map(currentArticles.map((article) => [getArticleStorageKey(article), article]));
  let changed = false;
  changedKeys.forEach((key) => {
    const { newValue } = changes[key];
    const current = byKey.get(key);
    if (newValue === undefined) {
      if (current) {
        byKey.delete(key);
        changed = true;
      }
    } else if (!current || !isSameArticle(current, newValue)) {
      byKey.set(key, newValue);
      changed = true;
    }
  });
  return { articles: changed ? sortArticlesBySavedAt([...byKey.values()]) : currentArticles, changed };
}