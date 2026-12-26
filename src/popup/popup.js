const SEARCH_DEBOUNCE_MS = 180;
const RENDER_BATCH_SIZE = 30;
const LOAD_MORE_ROOT_MARGIN = '300px';
let searchDebounceTimer = null;
let allArticles = [];
let filteredArticles = [];
let currentSort = 'savedAt-desc';
let selectedArticleIds = new Set();
let currentFilter = 'all';
let currentFilterValue = '';
let renderedCount = 0;
let loadMoreObserver = null;
const CARD_ICON_MARKUP = {
  view: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><line x1="20" y1="4" x2="11" y2="13"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>',
  copy: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  delete: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  check: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
};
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
function createCopyFeedback() {
  const feedback = document.createElement('span');
  feedback.className = 'copy-feedback';
  feedback.setAttribute('aria-hidden', 'true');
  const inner = document.createElement('span');
  const text = document.createElement('span');
  text.className = 'copy-feedback-text';
  text.textContent = '已複製';
  inner.append(cloneCardIcon('check'), text);
  feedback.appendChild(inner);
  return feedback;
}
function pruneSelection() {
  const ids = new Set(allArticles.map(a => a.id));
  selectedArticleIds.forEach(id => {
    if (!ids.has(id)) selectedArticleIds.delete(id);
  });
}
function removeAfterUndoWindow(removed, message, { restoredMessage, keepRendered }) {
  const getMissingFromList = () => {
    const presentKeys = new Set(allArticles.map(getArticleStorageKey));
    return removed.filter(a => !presentKeys.has(getArticleStorageKey(a)));
  };
  void playSound('delete');
  showUndoToast(message, {
    onUndo: () => {
      allArticles = sortArticlesBySavedAt([...allArticles, ...getMissingFromList()]);
      applyFilters({ keepRendered });
      focusRestoredArticle(removed[0].id);
      showToast(restoredMessage);
      void playSound('undo');
    },
    onExpire: async () => {
      const missing = getMissingFromList();
      await removeArticleRecords(missing);
      await discardOrphanMedia(missing.map(getArticleStorageKey));
    }
  });
}
function setupStorageSync() {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    const result = applyStoredArticleChanges(allArticles, changes);
    if (!result.changed) return;
    allArticles = result.articles;
    pruneSelection();
    updateFilterValueOptions();
    applyFilters({ keepRendered: true });
  });
}
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', async () => {
    void setupThemePreference(null);
    setupMenus();
    setupAmbientLight();
    const articlesContainer = document.getElementById('articlesContainer');
    articlesContainer.classList.add('is-entering');
    await loadArticles();
    void clearEnteringAfterAnimations(articlesContainer);
    setupEventListeners();
    setupStorageSync();
  });
}
async function clearEnteringAfterAnimations(container) {
  await Promise.allSettled(container.getAnimations({ subtree: true }).map(animation => animation.finished));
  container.classList.remove('is-entering');
}
async function loadArticles() {
  try {
    allArticles = await loadArticleRecords();
  } catch (err) {
    console.error('[Popup] 讀取資料失敗:', err);
    showToast('讀取資料失敗：' + (err.message || '請重新開啟'), { type: 'error' });
  }
  filteredArticles = [...allArticles];
  sortArticles();
  renderArticles();
  updateFilterValueOptions();
}
function setupEventListeners() {
  const openDashboardBtn = document.getElementById('openDashboardBtn');
  if (openDashboardBtn) {
    openDashboardBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: '/src/dashboard/dashboard.html' });
    });
  }
  document.getElementById('searchInput').addEventListener('input', () => {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      applyFilters({ announceResults: true });
    }, SEARCH_DEBOUNCE_MS);
  });
  const filterSelect = document.getElementById('filterSelect');
  if (filterSelect) {
    filterSelect.addEventListener('change', (e) => {
      currentFilter = e.target.value;
      currentFilterValue = '';
      updateFilterValueOptions();
      applyFilters({ announceResults: true });
    });
  }
  const filterValueSelect = document.getElementById('filterValueSelect');
  if (filterValueSelect) {
    filterValueSelect.addEventListener('change', (e) => {
      currentFilterValue = e.target.value;
      applyFilters({ announceResults: true });
    });
  }
  document.getElementById('exportBtn').addEventListener('click', () => {
    exportEmbedCodes(getExportTargetArticles(), selectedArticleIds.size > 0);
  });
  document.getElementById('exportFeaturedBtn').addEventListener('click', () => {
    exportFeaturedData(getExportTargetArticles(), selectedArticleIds.size > 0);
  });
  document.getElementById('exportFullBtn').addEventListener('click', () => {
    exportFullData(getExportTargetArticles(), selectedArticleIds.size > 0);
  });
  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    exportJson(getExportTargetArticles(), selectedArticleIds.size > 0);
  });
  document.getElementById('exportMarkdownBtn').addEventListener('click', () => {
    exportMarkdown(getExportTargetArticles(), selectedArticleIds.size > 0);
  });
  document.getElementById('exportCsvBtn').addEventListener('click', () => {
    exportCsv(getExportTargetArticles(), selectedArticleIds.size > 0);
  });
  document.getElementById('importBtn').addEventListener('click', async () => {
    const source = await showImportSourceChoice();
    if (source === 'file') {
      const fileInput = document.getElementById('importFileInput');
      if (fileInput) fileInput.click();
      return;
    }
    if (source !== 'paste') return;
    const text = await showImportPasteDialog();
    if (!text) return;
    try {
      await importArticles(parsePastedText(text), '未辨識到任何匯入項目');
    } catch (err) {
      console.error('[Popup] paste import error', err);
      showToast('貼上匯入失敗: ' + (err.message || '未知錯誤'), { type: 'error' });
    }
  });
  const importFileInput = document.getElementById('importFileInput');
  if (importFileInput) {
    importFileInput.addEventListener('change', handleImportFile);
  }
  document.getElementById('clearBtn').addEventListener('click', clearAllArticles);
  document.getElementById('sortSelect').addEventListener('change', (e) => {
    currentSort = e.target.value;
    sortArticles();
    renderArticles();
  });
  const selectAllCheckbox = document.getElementById('selectAllCheckbox');
  if (selectAllCheckbox) {
    selectAllCheckbox.addEventListener('change', (e) => {
      toggleSelectAll(e.target.checked);
    });
  }
  const clearSelectionBtn = document.getElementById('clearSelectionBtn');
  if (clearSelectionBtn) {
    clearSelectionBtn.addEventListener('click', clearSelection);
  }
  const articlesContainer = document.getElementById('articlesContainer');
  articlesContainer.addEventListener('click', handleArticleListClick);
  articlesContainer.addEventListener('change', handleArticleListChange);
  document.getElementById('loadMoreContainer').addEventListener('click', handleLoadMoreClick);
  updateFilterValueOptions();
}
function applyFilters({ keepRendered = false, announceResults = false } = {}) {
  filteredArticles = filterArticles(allArticles, currentFilter, currentFilterValue, document.getElementById('searchInput').value);
  sortArticles();
  renderArticles({ keepRendered });
  if (announceResults) {
    announce(filteredArticles.length === 0 ? '找不到符合的貼文' : `找到 ${filteredArticles.length} 篇貼文`);
  }
}
function announceSelection() {
  announce(selectedArticleIds.size > 0 ? `已選取 ${selectedArticleIds.size} 篇` : '已取消全部選取');
}
function updateFilterValueOptions() {
  const filterValueContainer = document.getElementById('filterValueContainer');
  const filterValueSelect = document.getElementById('filterValueSelect');
  if (!filterValueContainer || !filterValueSelect) return;
  filterValueSelect.innerHTML = '<option value="">全部</option>';
  let values = [];
  switch (currentFilter) {
    case 'author':
      values = [...new Set(allArticles.map(a => a.author).filter(Boolean))];
      values.sort((a, b) => a.localeCompare(b, 'zh-TW'));
      break;
    case 'tag':
      values = getTagGroups(allArticles).map(group => group.label);
      values.sort((a, b) => a.localeCompare(b, 'zh-TW'));
      break;
    default:
      filterValueContainer.classList.add('is-hidden');
      return;
  }
  if (values.length > 0) {
    filterValueContainer.classList.remove('is-hidden');
    values.forEach(value => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value;
      option.selected = value.toLowerCase() === currentFilterValue.toLowerCase();
      filterValueSelect.appendChild(option);
    });
  } else {
    filterValueContainer.classList.add('is-hidden');
  }
}
function sortArticles() {
  filteredArticles = sortArticleList(filteredArticles, currentSort);
}
function renderArticles({ keepRendered = false } = {}) {
  const container = document.getElementById('articlesContainer');
  document.getElementById('totalCount').textContent = allArticles.length;
  if (loadMoreObserver) loadMoreObserver.disconnect();
  const focus = captureCardFocus(container);
  document.getElementById('loadMoreContainer').replaceChildren();
  const targetCount = keepRendered ? Math.max(renderedCount, RENDER_BATCH_SIZE) : RENDER_BATCH_SIZE;
  renderedCount = 0;
  setArticleListSemantics(container, filteredArticles.length > 0);
  if (filteredArticles.length === 0) {
    container.innerHTML = '';
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    const mascot = document.createElement('img');
    mascot.className = 'empty-mascot';
    mascot.src = '/images/mascot-320.webp';
    mascot.alt = '';
    mascot.width = 320;
    mascot.height = 334;
    empty.appendChild(mascot);
    const msg = document.createElement('p');
    msg.className = 'empty-title';
    msg.textContent = allArticles.length === 0 ? '尚未儲存任何貼文' : '找不到符合的貼文';
    empty.appendChild(msg);
    if (allArticles.length === 0) {
      const help = document.createElement('p');
      help.className = 'empty-description';
      help.textContent = '在 Threads 貼文下方，點書籤旁的收納盒按鈕';
      empty.appendChild(help);
    }
    container.appendChild(empty);
    updateSelectionUI();
    restoreCardFocus(container, focus);
    return;
  }
  container.innerHTML = '';
  appendArticleCards(container, targetCount);
  updateSelectionUI();
  restoreCardFocus(container, focus);
}
function appendArticleCards(container, count) {
  const loadMoreContainer = document.getElementById('loadMoreContainer');
  loadMoreContainer.replaceChildren();
  const fragment = document.createDocumentFragment();
  const end = Math.min(filteredArticles.length, renderedCount + count);
  let firstNewCard = null;
  for (let i = renderedCount; i < end; i++) {
    const card = createArticleCard(filteredArticles[i]);
    card.style.setProperty('--i', i - renderedCount);
    if (!firstNewCard) firstNewCard = card;
    fragment.appendChild(card);
  }
  renderedCount = end;
  let loadMoreBtn = null;
  if (renderedCount < filteredArticles.length) {
    loadMoreBtn = document.createElement('button');
    loadMoreBtn.type = 'button';
    loadMoreBtn.className = 'btn load-more-btn';
    loadMoreBtn.dataset.action = 'load-more';
    loadMoreBtn.textContent = `顯示更多（還有 ${filteredArticles.length - renderedCount} 篇）`;
    loadMoreContainer.appendChild(loadMoreBtn);
  }
  container.appendChild(fragment);
  if (loadMoreObserver) loadMoreObserver.disconnect();
  if (loadMoreBtn) {
    if (!loadMoreObserver) {
      loadMoreObserver = new IntersectionObserver((entries) => {
        if (entries.some(entry => entry.isIntersecting)) renderMoreArticles();
      }, { root: document.getElementById('articlesScroll'), rootMargin: LOAD_MORE_ROOT_MARGIN });
    }
    loadMoreObserver.observe(loadMoreBtn);
  }
  return firstNewCard;
}
function renderMoreArticles() {
  const container = document.getElementById('articlesContainer');
  if (!container) return null;
  return appendArticleCards(container, RENDER_BATCH_SIZE);
}
function describeTime(label, displayText, isoString) {
  const fullTime = formatFullTime(isoString);
  const spoken = fullTime && RELATIVE_TIME_PATTERN.test(displayText) ? `${displayText}（${fullTime}）` : displayText;
  return { title: `${label}：${fullTime || displayText}`, spoken: `${label}：${spoken}` };
}
function createTimeInfo(article) {
  const time = document.createElement('span');
  time.className = 'time num';
  const posted = article.timestamp ? describeTime('發文', article.timestampTitle || formatTime(article.timestamp), article.timestamp) : null;
  const saved = describeTime('儲存', formatTime(article.savedAt), article.savedAt);
  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  visual.textContent = article.timestamp ? formatTime(article.timestamp) : `儲存 ${formatTime(article.savedAt)}`;
  const spoken = document.createElement('span');
  spoken.className = 'sr-only';
  spoken.textContent = [posted?.spoken, saved.spoken].filter(Boolean).join('；');
  time.title = [posted?.title, saved.title].filter(Boolean).join('\n');
  time.append(visual, spoken);
  return time;
}
function createIconButton(tagName, className, icon, label, title) {
  const button = document.createElement(tagName);
  button.className = `btn btn-icon btn-sm ${className}`.trim();
  if (tagName === 'button') button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = title;
  if (icon) button.appendChild(cloneCardIcon(icon));
  return button;
}
function createArticleCard(article) {
  const card = document.createElement('div');
  card.className = 'article-card';
  card.setAttribute('role', 'listitem');
  if (selectedArticleIds.has(article.id)) {
    card.classList.add('selected');
  }
  card.dataset.id = article.id;
  const articleLabel = getArticleLabel(article);
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.className = 'check article-checkbox';
  checkbox.checked = selectedArticleIds.has(article.id);
  checkbox.dataset.articleId = article.id;
  checkbox.setAttribute('aria-label', `選取：${articleLabel}`);
  card.appendChild(checkbox);
  const main = document.createElement('div');
  main.className = 'article-main';
  const header = document.createElement('div');
  header.className = 'article-header';
  const authorEl = document.createElement('h3');
  authorEl.className = 'author';
  const authorName = article.author || '未填寫作者';
  const authorText = document.createElement('span');
  authorText.className = 'author-name';
  authorText.textContent = authorName;
  authorEl.appendChild(authorText);
  header.append(authorEl, createTimeInfo(article));
  main.appendChild(header);
  const rawContent = article.content || '';
  if (rawContent.trim()) {
    const contentEl = document.createElement('p');
    contentEl.className = 'article-content';
    contentEl.textContent = rawContent.substring(0, 200) + (rawContent.length > 200 ? '…' : '');
    main.appendChild(contentEl);
  }
  const footer = document.createElement('div');
  footer.className = 'article-footer';
  const meta = document.createElement('div');
  meta.className = 'article-meta';
  if (isExpiredArticle(article)) {
    const statusBadge = document.createElement('span');
    statusBadge.className = 'badge badge-danger';
    statusBadge.textContent = '已失效';
    statusBadge.title = article.expiredReason ? `原因：${article.expiredReason}` : '已歸類為失效貼文';
    meta.appendChild(statusBadge);
  }
  (article.tags || []).forEach(tag => {
    const tagEl = document.createElement('span');
    tagEl.className = 'tag-chip';
    tagEl.textContent = '#' + (tag || '');
    meta.appendChild(tagEl);
  });
  footer.appendChild(meta);
  const actions = document.createElement('div');
  actions.className = 'article-actions';
  const link = createIconButton('a', '', 'view', `查看原文：${articleLabel}`, '查看原文');
  link.href = sanitizeUrl(article.postLink || '#');
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  actions.appendChild(link);
  if (article.embedCode) {
    const copyEmbedBtn = createIconButton('button', 'copy-btn copy-embed-btn', null, `複製內嵌程式碼：${articleLabel}`, '複製內嵌碼');
    copyEmbedBtn.dataset.articleId = article.id;
    copyEmbedBtn.dataset.action = 'copy-embed';
    const copyLabel = document.createElement('span');
    copyLabel.className = 'copy-label';
    copyLabel.appendChild(cloneCardIcon('copy'));
    copyEmbedBtn.append(copyLabel, createCopyFeedback());
    actions.appendChild(copyEmbedBtn);
  }
  const deleteBtn = createIconButton('button', 'btn-danger delete-article-btn', 'delete', `刪除：${articleLabel}`, '刪除');
  deleteBtn.dataset.articleId = article.id;
  deleteBtn.dataset.action = 'delete';
  actions.appendChild(deleteBtn);
  footer.appendChild(actions);
  main.appendChild(footer);
  card.appendChild(main);
  return card;
}
function handleArticleListClick(e) {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl || !e.currentTarget.contains(actionEl)) return;
  switch (actionEl.dataset.action) {
    case 'copy-embed':
      copyEmbed(actionEl.dataset.articleId, actionEl);
      break;
    case 'delete':
      deleteArticle(actionEl.dataset.articleId);
      break;
  }
}
function handleLoadMoreClick(e) {
  if (!e.target.closest('[data-action="load-more"]')) return;
  const firstNewCard = renderMoreArticles();
  const firstFocusable = firstNewCard ? firstNewCard.querySelector('input, button, a') : null;
  if (firstFocusable) firstFocusable.focus();
}
function handleArticleListChange(e) {
  const checkbox = e.target;
  if (!checkbox.classList.contains('article-checkbox')) return;
  const articleId = checkbox.dataset.articleId;
  const card = checkbox.closest('.article-card');
  if (checkbox.checked) {
    selectedArticleIds.add(articleId);
    card.classList.add('selected');
  } else {
    selectedArticleIds.delete(articleId);
    card.classList.remove('selected');
  }
  updateSelectionUI();
  announceSelection();
}
function syncRenderedSelection() {
  document.querySelectorAll('#articlesContainer .article-card').forEach(card => {
    const isSelected = selectedArticleIds.has(card.dataset.id);
    card.classList.toggle('selected', isSelected);
    const checkbox = card.querySelector('.article-checkbox');
    if (checkbox) checkbox.checked = isSelected;
  });
}
function updateSelectionUI() {
  const countElement = document.getElementById('articleCount');
  const selectAllCheckbox = document.getElementById('selectAllCheckbox');
  const selectionInfo = document.getElementById('selectionInfo');
  const clearSelectionBtn = document.getElementById('clearSelectionBtn');
  const exportMenuLabel = document.getElementById('exportMenuLabel');
  const hasSelection = selectedArticleIds.size > 0;
  countElement.textContent = `${filteredArticles.length} 篇`;
  countElement.classList.toggle('is-hidden', hasSelection);
  if (selectionInfo) {
    selectionInfo.textContent = hasSelection ? `已選取 ${selectedArticleIds.size} 篇` : '';
    selectionInfo.classList.toggle('is-hidden', !hasSelection);
  }
  if (clearSelectionBtn) clearSelectionBtn.classList.toggle('is-hidden', !hasSelection);
  if (exportMenuLabel) {
    exportMenuLabel.textContent = hasSelection ? `匯出已選取的 ${selectedArticleIds.size} 篇` : '匯出';
  }
  if (selectAllCheckbox) {
    const hasResults = filteredArticles.length > 0;
    const allSelected = hasResults && filteredArticles.every(a => selectedArticleIds.has(a.id));
    const someSelected = filteredArticles.some(a => selectedArticleIds.has(a.id));
    selectAllCheckbox.disabled = !hasResults;
    selectAllCheckbox.checked = allSelected;
    selectAllCheckbox.indeterminate = someSelected && !allSelected;
  }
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
function deleteArticle(articleId) {
  const article = allArticles.find(a => a.id === articleId);
  if (!article) return;
  allArticles = allArticles.filter(a => a.id !== articleId);
  filteredArticles = filteredArticles.filter(a => a.id !== articleId);
  selectedArticleIds.delete(articleId);
  renderArticles({ keepRendered: true });
  removeAfterUndoWindow([article], '已刪除 1 篇貼文', { restoredMessage: '已復原', keepRendered: true });
}
async function copyEmbed(articleId, button) {
  const article = allArticles.find(a => a.id === articleId);
  if (!article || !article.embedCode) {
    showToast('找不到內嵌程式碼');
    return;
  }
  try {
    await navigator.clipboard.writeText(article.embedCode);
    showCopyFeedback(button);
    announce('已複製內嵌程式碼');
    void playSound('copy');
  } catch (err) {
    console.error('[Popup] 複製失敗:', err);
    showToast('複製失敗: ' + err.message, { type: 'error' });
  }
}
function getExportTargetArticles() {
  return getExportTargets(allArticles, filteredArticles, selectedArticleIds);
}
async function importArticles(importedArticles, emptyMessage) {
  if (importedArticles.length === 0) {
    showToast(emptyMessage, { type: 'error' });
    return;
  }
  const mode = await showImportModeChoice(importedArticles.length);
  if (!mode) {
    showToast('已取消匯入');
    return;
  }
  if (mode === 'merge') {
    const newArticles = getNewImportedArticles(allArticles, importedArticles);
    if (newArticles.length === 0) {
      showToast('所有項目都已存在，無需匯入');
      return;
    }
    allArticles = sortArticlesBySavedAt([...allArticles, ...newArticles]);
    try {
      await saveArticleRecords(newArticles);
    } catch (err) {
      const addedKeys = new Set(newArticles.map(getArticleStorageKey));
      allArticles = allArticles.filter(a => !addedKeys.has(getArticleStorageKey(a)));
      throw err;
    }
    showToast(`已匯入 ${newArticles.length} 筆新資料（跳過 ${importedArticles.length - newArticles.length} 筆重複）`);
  } else {
    const previousKeys = allArticles.map(getArticleStorageKey);
    allArticles = await replaceAllArticleRecords(allArticles, importedArticles);
    void discardOrphanMedia(previousKeys);
    showToast(`已匯入 ${allArticles.length} 筆資料（取代原有資料）`);
  }
  pruneSelection();
  updateFilterValueOptions();
  applyFilters();
  void playSound('complete');
}
async function handleImportFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  try {
    await importArticles(await readImportFile(file), '檔案中沒有可匯入的資料');
  } catch (err) {
    console.error('[Popup] 匯入失敗:', err);
    showToast('匯入失敗：' + (err.message || '檔案格式錯誤'), { type: 'error' });
  }
}
async function clearAllArticles() {
  if (allArticles.length === 0) {
    showToast('目前沒有貼文可以清除');
    return;
  }
  const confirmed = await showConfirm(
    '清除全部資料',
    `這會刪除已儲存的全部 ${allArticles.length} 篇貼文。「復原」提示消失後才會真的刪除，提示消失前關閉視窗則不會刪除。圖片和影片也會一起刪除。建議先從「更多」選單匯出「完整備份」；圖片和影片要到控制面板匯出。`,
    { confirmText: '清除全部' }
  );
  if (!confirmed) return;
  const snapshot = [...allArticles];
  allArticles = [];
  filteredArticles = [];
  selectedArticleIds.clear();
  renderArticles();
  removeAfterUndoWindow(snapshot, `已清除 ${snapshot.length} 篇貼文`, { restoredMessage: '已復原全部貼文', keepRendered: false });
}
function openModal(modalId, { initialFocusId, onDismiss } = {}) {
  const modal = document.getElementById(modalId);
  if (!modal) return null;
  const active = document.activeElement;
  const openerMenu = active && active.closest ? active.closest('.menu[popover]') : null;
  modalReturnFocus = openerMenu ? document.querySelector(`[popovertarget="${CSS.escape(openerMenu.id)}"]`) : active;
  activeModal = modal;
  modalDismiss = onDismiss || null;
  modal.hidden = false;
  document.addEventListener('keydown', handleModalKeydown, true);
  requestAnimationFrame(() => {
    modal.classList.add('active');
    if (activeModal !== modal) return;
    const initial = initialFocusId ? document.getElementById(initialFocusId) : null;
    const target = initial || getFocusableElements(modal)[0];
    if (target) target.focus();
  });
  return modal;
}
function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.remove('active');
  modal.hidden = true;
  if (activeModal === modal) {
    document.removeEventListener('keydown', handleModalKeydown, true);
    activeModal = null;
    modalDismiss = null;
    if (modalReturnFocus && typeof modalReturnFocus.focus === 'function') {
      modalReturnFocus.focus();
    }
    modalReturnFocus = null;
  }
}
function showConfirm(title, message, { confirmText = '確定', danger = true } = {}) {
  return new Promise(resolve => {
    const titleEl = document.getElementById('confirmModalTitle');
    const messageEl = document.getElementById('confirmModalMessage');
    const confirmBtn = document.getElementById('confirmModalConfirmBtn');
    const cancelBtn = document.getElementById('confirmModalCancelBtn');
    const closeBtn = document.getElementById('confirmModalCloseBtn');
    titleEl.textContent = title;
    messageEl.textContent = message;
    confirmBtn.textContent = confirmText;
    confirmBtn.className = danger ? 'btn btn-danger-solid' : 'btn btn-primary';
    const settle = (result) => {
      confirmBtn.removeEventListener('click', onConfirm);
      cancelBtn.removeEventListener('click', onCancel);
      closeBtn.removeEventListener('click', onCancel);
      closeModal('confirmModal');
      resolve(result);
    };
    const onConfirm = () => settle(true);
    const onCancel = () => settle(false);
    confirmBtn.addEventListener('click', onConfirm);
    cancelBtn.addEventListener('click', onCancel);
    closeBtn.addEventListener('click', onCancel);
    openModal('confirmModal', { initialFocusId: 'confirmModalCancelBtn', onDismiss: onCancel });
  });
}
function showImportSourceChoice() {
  return new Promise(resolve => {
    const fileBtn = document.getElementById('importSourceFileBtn');
    const pasteBtn = document.getElementById('importSourcePasteBtn');
    const cancelBtn = document.getElementById('importSourceCancelBtn');
    const closeBtn = document.getElementById('importSourceCloseBtn');
    const settle = (result) => {
      fileBtn.removeEventListener('click', onFile);
      pasteBtn.removeEventListener('click', onPaste);
      cancelBtn.removeEventListener('click', onCancel);
      closeBtn.removeEventListener('click', onCancel);
      closeModal('importSourceModal');
      resolve(result);
    };
    const onFile = () => settle('file');
    const onPaste = () => settle('paste');
    const onCancel = () => settle(null);
    fileBtn.addEventListener('click', onFile);
    pasteBtn.addEventListener('click', onPaste);
    cancelBtn.addEventListener('click', onCancel);
    closeBtn.addEventListener('click', onCancel);
    openModal('importSourceModal', { initialFocusId: 'importSourceFileBtn', onDismiss: onCancel });
  });
}
function showImportPasteDialog() {
  return new Promise(resolve => {
    const textarea = document.getElementById('importPasteTextarea');
    const errorEl = document.getElementById('importPasteError');
    const nextBtn = document.getElementById('importPasteNextBtn');
    const cancelBtn = document.getElementById('importPasteCancelBtn');
    const closeBtn = document.getElementById('importPasteCloseBtn');
    textarea.value = '';
    errorEl.textContent = '';
    errorEl.classList.add('is-hidden');
    const settle = (result) => {
      nextBtn.removeEventListener('click', onNext);
      cancelBtn.removeEventListener('click', onCancel);
      closeBtn.removeEventListener('click', onCancel);
      closeModal('importPasteModal');
      resolve(result);
    };
    const onNext = () => {
      const text = textarea.value.trim();
      if (!text) {
        errorEl.textContent = '請先貼上匯出檔的內容。';
        errorEl.classList.remove('is-hidden');
        textarea.focus();
        return;
      }
      settle(text);
    };
    const onCancel = () => settle(null);
    nextBtn.addEventListener('click', onNext);
    cancelBtn.addEventListener('click', onCancel);
    closeBtn.addEventListener('click', onCancel);
    openModal('importPasteModal', { initialFocusId: 'importPasteTextarea', onDismiss: onCancel });
  });
}
function showImportModeChoice(count) {
  return new Promise(resolve => {
    const messageEl = document.getElementById('importModeModalMessage');
    const mergeBtn = document.getElementById('importModeMergeBtn');
    const overwriteBtn = document.getElementById('importModeOverwriteBtn');
    const cancelBtn = document.getElementById('importModeCancelBtn');
    const closeBtn = document.getElementById('importModeCloseBtn');
    messageEl.textContent = `檔案中有 ${count} 筆貼文資料。`;
    const teardown = () => {
      mergeBtn.removeEventListener('click', onMerge);
      overwriteBtn.removeEventListener('click', onOverwrite);
      cancelBtn.removeEventListener('click', onCancel);
      closeBtn.removeEventListener('click', onCancel);
      closeModal('importModeModal');
    };
    const settle = (result) => {
      teardown();
      resolve(result);
    };
    const onMerge = () => settle('merge');
    const onOverwrite = async () => {
      teardown();
      const confirmed = await showConfirm(
        '確認完全覆寫',
        `這會刪除目前已儲存的 ${allArticles.length} 篇貼文，改以匯入的 ${count} 筆資料取代。此動作無法復原。`,
        { confirmText: '覆寫全部資料' }
      );
      resolve(confirmed ? 'overwrite' : null);
    };
    const onCancel = () => settle(null);
    mergeBtn.addEventListener('click', onMerge);
    overwriteBtn.addEventListener('click', onOverwrite);
    cancelBtn.addEventListener('click', onCancel);
    closeBtn.addEventListener('click', onCancel);
    openModal('importModeModal', { initialFocusId: 'importModeMergeBtn', onDismiss: onCancel });
  });
}