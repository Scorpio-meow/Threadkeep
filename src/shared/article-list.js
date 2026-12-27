const RELATIVE_TIME_PATTERN = /前$|^剛剛$/;
const sortCollator = new Intl.Collator('zh-TW');
const searchTextCache = new WeakMap();
function sanitizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '#';
  try {
    const url = new URL(rawUrl, 'https://www.threads.com');
    if (!['http:', 'https:'].includes(url.protocol)) return '#';
    return url.href;
  } catch (err) {
    return '#';
  }
}
function isExpiredArticle(article) {
  return article?.status === 'expired' || !!article?.expiredAt || !!article?.expiredReason;
}
function formatTime(isoString) {
  if (!isoString) return '未知';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return '未知';
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffMins < 1) return '剛剛';
  if (diffMins < 60) return `${diffMins} 分鐘前`;
  if (diffHours < 24) return `${diffHours} 小時前`;
  if (diffDays < 7) return `${diffDays} 天前`;
  return date.toLocaleDateString('zh-TW', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}
function formatFullTime(isoString) {
  const date = new Date(isoString);
  if (!isoString || isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-TW', { dateStyle: 'long', timeStyle: 'short' });
}
function getArticleLabel(article) {
  const author = article.author || '未填寫作者';
  const postedAt = article.timestampTitle || (article.timestamp ? formatTime(article.timestamp) : '');
  return postedAt ? `${author} 於 ${postedAt}發布的貼文` : `${author} 的貼文`;
}
function getArticleSearchText(article) {
  let text = searchTextCache.get(article);
  if (text === undefined) {
    const postPath = (article.postLink || '').replace(/^https?:\/\/[^/]+/i, '');
    text = [article.content, article.author, ...(article.tags || []), postPath]
      .map(value => value || '')
      .join('\n')
      .toLowerCase();
    searchTextCache.set(article, text);
  }
  return text;
}
function articleMatchesFilter(article, filter, value) {
  switch (filter) {
    case 'all':
      return true;
    case 'author':
      if (!value) return true;
      return (article.author || '').toLowerCase() === value.toLowerCase();
    case 'tag':
      if (!value) return true;
      return (article.tags || []).some(tag =>
        (tag || '').toLowerCase() === value.toLowerCase()
      );
    case 'noContent':
      return !article.content || !article.content.trim();
    case 'noTimestamp':
      if (!article.timestamp) return true;
      if (!article.timestampTitle) {
        const timestamp = new Date(article.timestamp).getTime();
        const savedAt = new Date(article.savedAt).getTime();
        if (Math.abs(timestamp - savedAt) < 60000) return true;
      }
      return false;
    case 'expired':
      return isExpiredArticle(article);
    default:
      return true;
  }
}
function filterArticles(articles, filter, value, searchInput) {
  const searchTerm = searchInput.trim().toLowerCase();
  return articles.filter(article =>
    articleMatchesFilter(article, filter, value) &&
    (!searchTerm || getArticleSearchText(article).includes(searchTerm))
  );
}
function getArticleSortKey(article, field) {
  const parseDate = (dateStr) => {
    if (!dateStr) return 0;
    const parsed = new Date(dateStr).getTime();
    return isNaN(parsed) ? 0 : parsed;
  };
  switch (field) {
    case 'timestamp':
      return parseDate(article.timestamp);
    case 'author':
      return (article.author || '').toLowerCase();
    default:
      return parseDate(article.savedAt);
  }
}
function sortArticleList(articles, sort) {
  const [field, order] = sort.split('-');
  const direction = order === 'asc' ? 1 : -1;
  const keyed = articles.map(article => ({ article, key: getArticleSortKey(article, field) }));
  keyed.sort((a, b) => {
    const comparison = typeof a.key === 'string' ? sortCollator.compare(a.key, b.key) : a.key - b.key;
    return direction * comparison;
  });
  return keyed.map(entry => entry.article);
}
function stripScriptTags(embedCode) {
  let stripped = embedCode;
  let previous;
  do {
    previous = stripped;
    stripped = stripped.replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, '');
  } while (stripped !== previous);
  return stripped.trim();
}
function getExportTargets(allArticles, filteredArticles, selectedIds) {
  if (selectedIds.size > 0) {
    const selectedList = filteredArticles.filter(a => selectedIds.has(a.id));
    return selectedList.length === selectedIds.size
      ? selectedList
      : allArticles.filter(a => selectedIds.has(a.id));
  }
  return filteredArticles;
}
const EXPORT_MIME_TYPES = { js: 'text/javascript', json: 'application/json', md: 'text/markdown', csv: 'text/csv' };
function downloadExportFile(content, baseName, extension = 'js') {
  const blob = new Blob([content], { type: `${EXPORT_MIME_TYPES[extension]};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${baseName}-${formatExportTime(new Date()).slice(0, 10)}.${extension}`;
  link.click();
  URL.revokeObjectURL(url);
}
function exportEmbedCodes(targetArticles, isSelection) {
  const articlesWithEmbed = targetArticles.filter(a => a.embedCode);
  if (articlesWithEmbed.length === 0) {
    showToast('沒有內嵌程式碼可以匯出');
    return;
  }
  const postsArray = articlesWithEmbed.map((article) => {
    const escapedCode = stripScriptTags(article.embedCode)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'");
    return `    '${escapedCode}'`;
  }).join(',\n');
  downloadExportFile(`const posts = [\n${postsArray}\n];`, 'threads-embed-codes');
  showToast(`已匯出 ${isSelection ? '已選取的 ' : ''}${articlesWithEmbed.length} 個內嵌程式碼`);
  void playSound('complete');
}
function exportFeaturedData(targetArticles, isSelection) {
  if (targetArticles.length === 0) {
    showToast('沒有資料可以匯出');
    return;
  }
  const exportData = targetArticles.map((article) => ({
    embedCode: stripScriptTags(article.embedCode || ''),
    postLink: article.postLink || '',
    author: (article.author || '').replace(/^@/, ''),
    content: article.content || '',
    tags: article.tags || [],
    ...pickEmbeddableFields(article)
  }));
  downloadExportFile(`const posts = ${JSON.stringify(exportData, null, 4)};`, 'threads-featured-data');
  showToast(`已匯出 ${isSelection ? '已選取的 ' : ''}${exportData.length} 筆精選格式資料`);
  void playSound('complete');
}
function getFullExportData(articles) {
  return articles.map((article) => ({
    embedCode: stripScriptTags(article.embedCode || ''),
    postLink: article.postLink || '',
    author: article.author || '',
    content: article.content || '',
    timestamp: article.timestamp || '',
    timestampTitle: article.timestampTitle || '',
    savedAt: article.savedAt || '',
    tags: article.tags || [],
    status: article.status || '',
    expiredAt: article.expiredAt || '',
    expiredReason: article.expiredReason || '',
    expiredCheckedAt: article.expiredCheckedAt || '',
    ...pickEmbeddableFields(article)
  }));
}
function exportPosts(targetArticles, isSelection, { build, baseName, extension, label }) {
  if (targetArticles.length === 0) {
    showToast('沒有資料可以匯出');
    return;
  }
  downloadExportFile(build(targetArticles), baseName, extension);
  showToast(`已匯出 ${isSelection ? '已選取的 ' : ''}${targetArticles.length} 筆${label}`);
  void playSound('complete');
}
function exportFullData(targetArticles, isSelection) {
  exportPosts(targetArticles, isSelection, {
    build: articles => `const posts = ${JSON.stringify(getFullExportData(articles), null, 4)};`,
    baseName: 'threads-full-data',
    extension: 'js',
    label: '完整資料'
  });
}
function exportJson(targetArticles, isSelection) {
  exportPosts(targetArticles, isSelection, {
    build: articles => JSON.stringify(getFullExportData(articles), null, 4),
    baseName: 'threads-full-data',
    extension: 'json',
    label: ' JSON 資料'
  });
}
function exportMarkdown(targetArticles, isSelection) {
  exportPosts(targetArticles, isSelection, { build: buildMarkdown, baseName: 'threads-posts', extension: 'md', label: ' Markdown 筆記' });
}
function exportCsv(targetArticles, isSelection) {
  exportPosts(targetArticles, isSelection, { build: buildCsv, baseName: 'threads-posts', extension: 'csv', label: ' CSV 資料' });
}
function formatExportTime(value) {
  const date = new Date(value || '');
  return isNaN(date.getTime()) ? '' : date.toLocaleString('sv-SE');
}
function escapeMarkdown(text) {
  return text
    .replace(/https?:\/\/(?:\([^\s<>()，。、！？；：（）「」『』【】《》〈〉]*\)|[^\s<>()，。、！？；：（）「」『』【】《》〈〉])+(?<![[\]\\`*.,;:!?'"])|[\\`*_~|[\]<>]/g, match => (match.length > 1 ? `<${match}>` : `\\${match}`))
    .replace(/^(\s*)(#{1,6}\s|[-=]+\s*$)/gm, '$1\\$2')
    .replace(/^(\s*\d+)(?=[.)](?:\s|$))/gm, '$1\\')
    .replace(/([^\n])\n(?=[^\n])/g, '$1  \n');
}
function buildMarkdown(articles) {
  const posts = articles.map((article) => {
    const heading = [article.author || '未知作者', formatExportTime(article.timestamp).slice(0, 16)].filter(Boolean).join(' · ');
    const link = sanitizeUrl(article.postLink);
    return [
      `## ${escapeMarkdown(heading)}`,
      escapeMarkdown(article.content || '（無內文）'),
      (article.tags || []).map(tag => `#${escapeMarkdown(tag.replace(/\s+/g, '_'))}`).join(' '),
      link === '#' ? '' : `[在 Threads 查看](<${link}>)`
    ].filter(Boolean).join('\n\n');
  });
  return `# Threads 收藏\n\n${posts.join('\n\n---\n\n')}\n`;
}
function escapeCsvCell(value) {
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${text.replace(/"/g, '""')}"`;
}
function buildCsv(articles) {
  const rows = articles.map(article => [
    (article.author || '').replace(/^@/, ''),
    article.content || '',
    formatExportTime(article.timestamp),
    formatExportTime(article.savedAt),
    (article.tags || []).join('、'),
    isExpiredArticle(article) ? '已失效' : '正常',
    article.postLink || ''
  ]);
  return `\uFEFF${[['作者', '內文', '發文時間', '儲存時間', '標籤', '狀態', '貼文網址'], ...rows]
    .map(row => row.map(escapeCsvCell).join(','))
    .join('\r\n')}\r\n`;
}
function createImportId() {
  return `imported_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}
function readJsonPosts(content) {
  const jsonArrayMatch = content.match(/(?:const\s+)?posts\s*=\s*(\[[\s\S]*\])/);
  if (!jsonArrayMatch) return null;
  try {
    const jsonData = JSON.parse(jsonArrayMatch[1].trim());
    if (Array.isArray(jsonData) && jsonData.length > 0 && (jsonData[0].timestamp !== undefined || jsonData[0].postLink !== undefined)) return jsonData;
  } catch (e) {
    console.log('[Threadkeep] JSON 格式解析失敗，嘗試解析簡易格式', e);
  }
  return null;
}
function parseJsEmbedFile(content) {
  const jsonPosts = readJsonPosts(content);
  if (jsonPosts) return validateImportedArticles(jsonPosts);
  const articles = [];
  const arrayMatch = content.match(/(?:const\s+)?posts\s*=\s*\[([\s\S]*?)\];/);
  if (arrayMatch) {
    const arrayContent = arrayMatch[1];
    const embedCodeRegex = /'((?:[^'\\]|\\.)*)'/g;
    let match;
    while ((match = embedCodeRegex.exec(arrayContent)) !== null) {
      const embedCode = match[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
      const linkMatch = embedCode.match(/data-text-post-permalink="([^"]+)"/);
      const postLink = linkMatch ? unescapeHtml(linkMatch[1]) : '';
      if (postLink) {
        const usernameMatch = postLink.match(/threads\.(?:com|net)\/@([^\/]+)/);
        const username = usernameMatch ? usernameMatch[1] : '匯入的貼文';
        articles.push({
          id: createImportId(),
          content: '',
          author: username,
          postLink: postLink,
          embedCode: embedCode,
          timestamp: new Date().toISOString(),
          tags: [],
          savedAt: new Date().toISOString()
        });
      }
    }
  }
  return validateImportedArticles(articles);
}
const IMPORT_TEXT_FIELDS = ['content', 'author', 'postLink', 'embedCode', 'timestamp', 'timestampTitle', 'savedAt', 'status', 'expiredAt', 'expiredReason', 'expiredCheckedAt', 'timestampUpdatedAt', 'embeddableReason', 'embeddableCheckedAt'];
function getImportProblem(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return '不是貼文資料';
  if (item.id != null && typeof item.id !== 'string' && typeof item.id !== 'number') return 'id 必須是文字';
  const wrongField = IMPORT_TEXT_FIELDS.find(field => item[field] != null && typeof item[field] !== 'string');
  if (wrongField) return `${wrongField} 必須是文字`;
  if (item.tags != null && !(Array.isArray(item.tags) && item.tags.every(tag => typeof tag === 'string'))) return 'tags 必須是文字陣列';
  if (item.embeddable != null && typeof item.embeddable !== 'boolean') return 'embeddable 必須是 true 或 false';
  if (item.postLink && !isThreadsPostLink(item.postLink)) return 'postLink 不是 Threads 貼文網址';
  if (item.embedCode && !item.postLink) return 'embedCode 缺少對應的 postLink';
  return '';
}
function validateImportedArticles(items) {
  items.forEach((item, index) => {
    const problem = getImportProblem(item);
    if (problem) throw new Error(`第 ${index + 1} 筆資料的 ${problem}，整份檔案都沒有匯入`);
  });
  return items.map(normalizeImportedArticle);
}
function normalizeImportedArticle(item) {
  const article = Object.fromEntries(['id', 'tags', 'embeddable', ...IMPORT_TEXT_FIELDS].filter(field => item[field] != null).map(field => [field, item[field]]));
  const hasPostCode = getArticleStorageKey({ postLink: article.postLink, id: '' }) !== `${ARTICLE_KEY_PREFIX}id:`;
  return {
    content: '',
    author: '',
    postLink: '',
    timestamp: '',
    tags: [],
    savedAt: new Date().toISOString(),
    ...article,
    embedCode: article.embedCode ? buildThreadsEmbedCode(article.postLink) : '',
    id: hasPostCode || article.id === undefined || article.id === '' ? createImportId() : String(article.id)
  };
}
function parseJsonBackup(content) {
  let jsonData;
  try {
    jsonData = JSON.parse(content);
  } catch (cause) {
    throw new Error('JSON 內容不完整或格式錯誤', { cause });
  }
  if (Array.isArray(jsonData)) return validateImportedArticles(jsonData);
  if (jsonData && Array.isArray(jsonData.savedArticles)) return validateImportedArticles(jsonData.savedArticles);
  throw new Error('無效的 JSON 格式');
}
function parsePastedText(text) {
  return /^\s*[[{]/.test(text) ? parseJsonBackup(text) : parseJsEmbedFile(text);
}
async function readImportFile(file) {
  return parsePastedText(await file.text());
}
function getNewImportedArticles(currentArticles, importedArticles) {
  const existingKeys = new Set(currentArticles.map(getArticleStorageKey));
  return Object.values(toArticleRecords(importedArticles)).filter(a => !existingKeys.has(getArticleStorageKey(a)));
}
const cardIconCache = new Map();
function cloneCardIcon(name) {
  let icon = cardIconCache.get(name);
  if (!icon) {
    const template = document.createElement('template');
    template.innerHTML = CARD_ICON_MARKUP[name];
    icon = template.content.firstElementChild;
    cardIconCache.set(name, icon);
  }
  return icon.cloneNode(true);
}
function pruneSelection() {
  const ids = new Set(allArticles.map(a => a.id));
  selectedArticleIds.forEach(id => {
    if (!ids.has(id)) selectedArticleIds.delete(id);
  });
}
function announceSelection() {
  announce(selectedArticleIds.size > 0 ? `已選取 ${selectedArticleIds.size} 篇` : '已取消全部選取');
}
function sortArticles() {
  filteredArticles = sortArticleList(filteredArticles, currentSort);
}
function renderMoreArticles() {
  const container = document.getElementById('articlesContainer');
  if (!container) return null;
  return appendArticleCards(container, RENDER_BATCH_SIZE);
}
function handleLoadMoreClick(e) {
  if (!e.target.closest('[data-action="load-more"]')) return;
  const firstNewCard = renderMoreArticles();
  const firstFocusable = firstNewCard ? firstNewCard.querySelector('input, button, a') : null;
  if (firstFocusable) firstFocusable.focus();
}
function toggleSelectAll(checked) {
  if (checked) {
    filteredArticles.forEach(a => selectedArticleIds.add(a.id));
  } else {
    filteredArticles.forEach(a => selectedArticleIds.delete(a.id));
  }
  syncRenderedSelection();
  updateSelectionUI();
  announceSelection();
}
function clearSelection() {
  selectedArticleIds.clear();
  syncRenderedSelection();
  updateSelectionUI();
  announceSelection();
  document.getElementById('selectAllCheckbox').focus();
}
function getExportTargetArticles() {
  return getExportTargets(allArticles, filteredArticles, selectedArticleIds);
}
function setupExportButtons() {
  const exporters = {
    exportBtn: exportEmbedCodes,
    exportFeaturedBtn: exportFeaturedData,
    exportFullBtn: exportFullData,
    exportJsonBtn: exportJson,
    exportMarkdownBtn: exportMarkdown,
    exportCsvBtn: exportCsv
  };
  Object.entries(exporters).forEach(([buttonId, exportArticles]) => {
    document.getElementById(buttonId).addEventListener('click', () => {
      exportArticles(getExportTargetArticles(), selectedArticleIds.size > 0);
    });
  });
}
