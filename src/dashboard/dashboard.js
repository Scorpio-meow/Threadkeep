let allArticles = [];
let filteredArticles = [];
let currentSort = 'savedAt-desc';
let selectedArticleIds = new Set();
let currentFilter = 'all';
let currentFilterValue = '';
let isUpdatingTimestamps = false;
let isUpdatePaused = false;
let cancelUpdateRequested = false;
let activeProgressToast = null;
const CLOUD_VISIBLE_LIMIT = 15;
const SEARCH_DEBOUNCE_MS = 180;
const RENDER_BATCH_SIZE = 60;
const LOAD_MORE_ROOT_MARGIN = '600px';
const CARD_PREVIEW_LENGTH = 150;
const UPDATE_PERSIST_BATCH_SIZE = 20;
const POST_INFO_CHECK_INTERVAL_MS = 80;
const POST_FETCH_TIMEOUT_MS = 60000;
let searchDebounceTimer = null;
let confirmModalResolve = null;
let importModalResolve = null;
let currentPreviewIndex = -1;
let currentPreviewArticle = null;
let currentPreviewTab = 'embed';
let renderedCount = 0;
let loadMoreObserver = null;
const expandedNavGroups = new Set();
const WEEK_MS = 7 * 86400000;
const ENTER_STAGGER_LIMIT = 12;
const GREETINGS = [
  { until: 5, text: '夜深了' },
  { until: 11, text: '早安' },
  { until: 18, text: '午安' },
  { until: 24, text: '晚安' }
];
document.addEventListener('DOMContentLoaded', async () => {
  void setupThemePreference(document.getElementById('themeSelect'));
  void setupSoundSwitches({
    effectsSwitch: document.getElementById('soundEffectsSwitch'),
    musicSwitch: document.getElementById('backgroundMusicSwitch')
  });
  setupBackgroundMusic();
  setupMenus();
  setupMediaUsage();
  setupAmbientLight();
  renderGreeting();
  await loadArticles();
  setupEventListeners();
  setupModalListeners();
  setupStorageSync();
});
function setupStorageSync() {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    const result = applyStoredArticleChanges(allArticles, changes);
    if (!result.changed) return;
    allArticles = result.articles;
    pruneSelection();
    calculateStatistics();
    applyFilters({ keepRendered: true });
  });
}
async function loadArticles() {
  try {
    allArticles = await loadArticleRecords();
  } catch (err) {
    console.error('[Dashboard] 讀取資料失敗:', err);
    showToast('讀取資料失敗：' + (err.message || '請重新整理頁面'), { type: 'error' });
  }
  filteredArticles = [...allArticles];
  calculateStatistics();
  sortArticles();
  renderArticles();
  renderFilterNav();
}
function calculateStatistics() {
  const countOf = (filter) => allArticles.filter(article => articleMatchesFilter(article, filter, '')).length;
  const expired = countOf('expired');
  const expiredCount = document.getElementById('countExpired');
  document.getElementById('countAll').textContent = allArticles.length;
  expiredCount.textContent = expired;
  expiredCount.classList.toggle('is-alert', expired > 0);
  document.getElementById('countNoContent').textContent = countOf('noContent');
  document.getElementById('countNoTimestamp').textContent = countOf('noTimestamp');
  document.getElementById('uniqueAuthorsCount').textContent = getAuthorEntries().length;
  document.getElementById('uniqueTagsCount').textContent = getTagGroups(allArticles).length;
  const weekStart = Date.now() - WEEK_MS;
  document.getElementById('welcomeTotal').textContent = allArticles.length;
  document.getElementById('welcomeWeek').textContent = allArticles
    .filter(article => new Date(article.savedAt).getTime() >= weekStart).length;
}
function renderGreeting() {
  const hour = new Date().getHours();
  const greeting = GREETINGS.find(({ until }) => hour < until);
  document.getElementById('welcomeTitle').textContent = greeting.text;
}
function setFilter(filter, value = '') {
  currentFilter = filter;
  currentFilterValue = value;
  applyFilters({ announceResults: true });
}
function isActiveFilter(filter, value) {
  return currentFilter === filter && currentFilterValue.toLowerCase() === String(value).toLowerCase();
}
function toggleFilter(filter, value) {
  if (isActiveFilter(filter, value)) {
    setFilter('all');
  } else {
    setFilter(filter, value);
  }
}
function getFilterTitle() {
  if (currentFilter === 'tag') return `#${currentFilterValue}`;
  if (currentFilter === 'author') return currentFilterValue;
  return document.querySelector(`#viewNav [data-filter="${currentFilter}"]`).dataset.title;
}
function getTagEntries() {
  return getTagGroups(allArticles)
    .sort((a, b) => b.count - a.count)
    .map(({ key, label, count }) => ({ key, value: label, display: `#${label}`, count }));
}
function getAuthorEntries() {
  const authorCounts = new Map();
  allArticles.map(a => a.author).filter(Boolean).forEach(author => {
    authorCounts.set(author, (authorCounts.get(author) || 0) + 1);
  });
  return [...authorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([author, count]) => ({ key: author.toLowerCase(), value: author, display: author, count }));
}
function getFocusedBadgeKey(container) {
  const active = document.activeElement;
  return active && container.contains(active) ? active.dataset.filterKey : null;
}
function restoreBadgeFocus(container, filterKey) {
  if (filterKey === null) return;
  const item = Array.from(container.querySelectorAll('[data-filter-key]'))
    .find(el => el.dataset.filterKey === filterKey);
  if (item) item.focus();
}
function getCloudWeight(count, maxCount) {
  const ratio = count / maxCount;
  if (ratio >= 0.6) return 'strong';
  if (ratio >= 0.3) return 'medium';
  return 'light';
}
function renderFilterNav() {
  document.querySelectorAll('#viewNav [data-filter]').forEach(item => {
    item.setAttribute('aria-pressed', String(item.dataset.filter === currentFilter));
  });
  renderNavGroup(document.getElementById('tagsCloud'), getTagEntries(), 'tag', '個標籤', '暫無標籤');
  renderNavGroup(document.getElementById('authorsCloud'), getAuthorEntries(), 'author', '位作者', '暫無作者');
}
function renderNavGroup(container, entries, filterType, unit, emptyText) {
  const focusedKey = getFocusedBadgeKey(container);
  container.replaceChildren();
  if (entries.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'cloud-empty';
    empty.textContent = emptyText;
    container.appendChild(empty);
    return;
  }
  const expanded = expandedNavGroups.has(filterType);
  const maxCount = entries[0].count;
  const visible = expanded
    ? entries
    : entries.filter((entry, index) => index < CLOUD_VISIBLE_LIMIT || isActiveFilter(filterType, entry.value));
  visible.forEach(entry => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = filterType === 'tag' ? 'cloud-chip tag-chip' : 'cloud-chip';
    button.dataset.filterKey = entry.key;
    button.dataset.weight = getCloudWeight(entry.count, maxCount);
    button.setAttribute('aria-pressed', String(isActiveFilter(filterType, entry.value)));
    button.title = `${entry.display}，${entry.count} 篇`;
    const label = document.createElement('span');
    label.className = 'cloud-label';
    label.textContent = entry.display;
    const count = document.createElement('span');
    count.className = 'cloud-count num';
    count.textContent = entry.count;
    button.append(label, count);
    button.addEventListener('click', () => toggleFilter(filterType, entry.value));
    container.appendChild(button);
  });
  if (entries.length > CLOUD_VISIBLE_LIMIT) {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'cloud-more';
    more.dataset.filterKey = `more-${filterType}`;
    more.setAttribute('aria-expanded', String(expanded));
    more.textContent = expanded ? '收合' : `全部 ${entries.length} ${unit}`;
    more.addEventListener('click', () => {
      if (expanded) {
        expandedNavGroups.delete(filterType);
      } else {
        expandedNavGroups.add(filterType);
      }
      renderFilterNav();
    });
    container.appendChild(more);
  }
  restoreBadgeFocus(container, focusedKey);
}
function setupEventListeners() {
  document.getElementById('searchInput').addEventListener('input', () => {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      applyFilters({ announceResults: true });
    }, SEARCH_DEBOUNCE_MS);
  });
  document.getElementById('sortSelect').addEventListener('change', (e) => {
    currentSort = e.target.value;
    sortArticles();
    renderArticles();
  });
  document.getElementById('viewNav').addEventListener('click', (e) => {
    const item = e.target.closest('[data-filter]');
    if (item) setFilter(item.dataset.filter);
  });
  const selectAllCheckbox = document.getElementById('selectAllCheckbox');
  selectAllCheckbox.addEventListener('change', (e) => {
    toggleSelectAll(e.target.checked);
  });
  document.getElementById('clearSelectionBtn').addEventListener('click', clearSelection);
  document.getElementById('exportMenu').addEventListener('beforetoggle', (e) => {
    if (e.newState === 'open') updateExportScopeLabel();
  });
  const articlesContainer = document.getElementById('articlesContainer');
  articlesContainer.addEventListener('click', handleArticleListClick);
  articlesContainer.addEventListener('change', handleArticleListChange);
  document.getElementById('loadMoreContainer').addEventListener('click', handleLoadMoreClick);
  setupExportButtons();
  document.getElementById('exportMediaBtn').addEventListener('click', () => {
    void exportMediaFolder([...getExportTargetArticles()]);
  });
  document.getElementById('importBtn').addEventListener('click', () => {
    document.getElementById('importFileInput').click();
  });
  document.getElementById('importFileInput').addEventListener('change', handleImportFile);
  document.getElementById('updateTimestampsBtn').addEventListener('click', updateAllTimestamps);
  document.getElementById('pauseUpdateBtn')?.addEventListener('click', () => {
    if (!isUpdatingTimestamps) return;
    isUpdatePaused = !isUpdatePaused;
    const pauseBtn = document.getElementById('pauseUpdateBtn');
    const updateStatusBadge = document.getElementById('updateStatusBadge');
    const updateControlsContainer = document.getElementById('updateControlsContainer');
    if (isUpdatePaused) {
      pauseBtn.textContent = '繼續';
      updateControlsContainer.dataset.paused = 'true';
      updateStatusBadge.textContent = '已暫停';
      if (activeProgressToast) {
        activeProgressToast.setPaused(true);
      }
      showToast('貼文更新已暫停');
    } else {
      pauseBtn.textContent = '暫停';
      delete updateControlsContainer.dataset.paused;
      updateStatusBadge.textContent = '執行中';
      if (activeProgressToast) {
        activeProgressToast.setPaused(false);
      }
      showToast('繼續執行更新');
    }
  });
  document.getElementById('cancelUpdateBtn')?.addEventListener('click', () => {
    if (!isUpdatingTimestamps) return;
    cancelUpdateRequested = true;
    isUpdatePaused = false;
    const cancelBtn = document.getElementById('cancelUpdateBtn');
    if (cancelBtn) cancelBtn.disabled = true;
    const updateStatusBadge = document.getElementById('updateStatusBadge');
    if (updateStatusBadge) updateStatusBadge.textContent = '停止中...';
    showToast('正在停止更新作業...');
  });
  document.getElementById('clearBtn').addEventListener('click', clearAllArticles);
  document.getElementById('batchUpdateBtn')?.addEventListener('click', updateAllTimestamps);
  document.getElementById('batchCopyEmbedBtn').addEventListener('click', batchCopyEmbedCodes);
  document.getElementById('batchDeleteBtn').addEventListener('click', batchDeleteArticles);
}
function setupModalListeners() {
  setupPreviewModalListeners();
  document.getElementById('modalCloseBtn').addEventListener('click', () => {
    closeConfirmModal(false);
  });
  document.getElementById('modalCancelBtn').addEventListener('click', () => {
    closeConfirmModal(false);
  });
  document.getElementById('modalConfirmBtn').addEventListener('click', () => {
    closeConfirmModal(true);
  });
  document.getElementById('importModalCloseBtn').addEventListener('click', () => {
    closeImportModal(null);
  });
  document.getElementById('importModalCancelBtn').addEventListener('click', () => {
    closeImportModal(null);
  });
  document.getElementById('importModeMerge').addEventListener('click', () => {
    closeImportModal('merge');
  });
  document.getElementById('importModeOverwrite').addEventListener('click', async () => {
    const pendingResolve = importModalResolve;
    importModalResolve = null;
    deactivateModal('importModal');
    const confirmed = await showConfirm(
      '確認完全覆寫',
      `這會刪除目前已儲存的 ${allArticles.length} 篇貼文，改以匯入的檔案內容取代。檔案裡沒有的貼文，圖片和影片也會一起刪除。此動作無法復原。`,
      { confirmText: '覆寫全部資料' }
    );
    if (pendingResolve) pendingResolve(confirmed ? 'overwrite' : null);
  });
}
function activateModal(modalId, { initialFocusId, onDismiss } = {}) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modalReturnFocus = document.activeElement;
  activeModal = modal;
  modalDismiss = onDismiss || null;
  modal.classList.add('active');
  document.addEventListener('keydown', handleModalKeydown, true);
  requestAnimationFrame(() => {
    if (activeModal !== modal) return;
    const initial = initialFocusId ? document.getElementById(initialFocusId) : null;
    const target = initial || getFocusableElements(modal)[0];
    if (target) target.focus();
  });
}
function deactivateModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.remove('active');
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
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalMessage').textContent = message;
  const confirmBtn = document.getElementById('modalConfirmBtn');
  confirmBtn.textContent = confirmText;
  confirmBtn.className = danger ? 'btn btn-danger-solid' : 'btn btn-primary';
  activateModal('confirmModal', {
    initialFocusId: 'modalCancelBtn',
    onDismiss: () => closeConfirmModal(false)
  });
  return new Promise((resolve) => {
    confirmModalResolve = resolve;
  });
}
function closeConfirmModal(result) {
  deactivateModal('confirmModal');
  if (confirmModalResolve) {
    confirmModalResolve(result);
    confirmModalResolve = null;
  }
}
function showImportModal(count) {
  document.getElementById('importModalMessage').textContent = `偵測到檔案中含有 ${count} 筆貼文資料。請選擇匯入模式：`;
  activateModal('importModal', {
    initialFocusId: 'importModeMerge',
    onDismiss: () => closeImportModal(null)
  });
  return new Promise((resolve) => {
    importModalResolve = resolve;
  });
}
function closeImportModal(mode) {
  deactivateModal('importModal');
  if (importModalResolve) {
    importModalResolve(mode);
    importModalResolve = null;
  }
}
function updateExportScopeLabel() {
  const count = getExportTargetArticles().length;
  document.getElementById('exportScopeLabel').textContent = selectedArticleIds.size > 0
    ? `匯出已選取的 ${count} 篇`
    : `匯出目前列表的 ${count} 篇`;
}
function applyFilters({ keepRendered = false, announceResults = false } = {}) {
  filteredArticles = filterArticles(allArticles, currentFilter, currentFilterValue, document.getElementById('searchInput').value);
  sortArticles();
  if (currentPreviewArticle) {
    currentPreviewIndex = filteredArticles.findIndex(a => a.id === currentPreviewArticle.id);
    if (currentPreviewIndex >= 0) currentPreviewArticle = filteredArticles[currentPreviewIndex];
    renderPreviewNav();
  }
  renderArticles({ keepRendered });
  renderFilterNav();
  if (announceResults) {
    announce(filteredArticles.length === 0 ? '找不到符合的貼文' : `找到 ${filteredArticles.length} 篇貼文`);
  }
}
function renderArticles({ keepRendered = false } = {}) {
  const container = document.getElementById('articlesContainer');
  if (!container) return;
  if (loadMoreObserver) loadMoreObserver.disconnect();
  masonryObserver.disconnect();
  pendingScrollTop = keepRendered ? document.getElementById('articlesList').scrollTop : null;
  const focus = captureCardFocus(container);
  container.innerHTML = '';
  container.classList.toggle('is-entering', !keepRendered);
  document.getElementById('loadMoreContainer').replaceChildren();
  const targetCount = keepRendered ? Math.max(renderedCount, RENDER_BATCH_SIZE) : RENDER_BATCH_SIZE;
  renderedCount = 0;
  document.getElementById('articleListHeading').textContent = getFilterTitle();
  document.getElementById('resultCount').textContent = `${filteredArticles.length} 篇`;
  setArticleListSemantics(container, filteredArticles.length > 0);
  if (filteredArticles.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      <img class="empty-mascot" src="/images/mascot-320.webp" alt="" width="320" height="334">
      <p class="empty-title">${allArticles.length === 0 ? '尚未儲存任何貼文' : '找不到符合的貼文'}</p>
      <p class="empty-description">${allArticles.length === 0 ? '在 Threads 貼文下方，點書籤旁的收納盒按鈕，就會存到這裡。' : '換個分類或搜尋關鍵字試試。'}</p>
    `;
    container.appendChild(empty);
    updateSelectionUI();
    restoreCardFocus(container, focus);
    return;
  }
  appendArticleCards(container, targetCount);
  updateSelectionUI();
  markCurrentRow();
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
    card.style.setProperty('--i', Math.min(i - renderedCount, ENTER_STAGGER_LIMIT));
    if (!firstNewCard) firstNewCard = card;
    fragment.appendChild(card);
    masonryObserver.observe(card);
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
      }, { rootMargin: LOAD_MORE_ROOT_MARGIN, scrollMargin: LOAD_MORE_ROOT_MARGIN });
    }
    loadMoreObserver.observe(loadMoreBtn);
  }
  return firstNewCard;
}
function refreshRenderedCard(article) {
  const container = document.getElementById('articlesContainer');
  const card = container ? container.querySelector(`.article-card[data-id="${CSS.escape(article.id)}"]`) : null;
  if (!card) return;
  const focus = captureCardFocus(container);
  const nextCard = createArticleCard(article);
  masonryObserver.unobserve(card);
  card.replaceWith(nextCard);
  masonryObserver.observe(nextCard);
  if (focus && focus.id === article.id) restoreCardFocus(container, focus);
}
let pendingScrollTop = null;
const masonryObserver = new ResizeObserver((entries) => {
  const container = document.getElementById('articlesContainer');
  const style = getComputedStyle(container);
  const rowHeight = parseFloat(style.gridAutoRows);
  const gap = parseFloat(style.columnGap);
  entries.forEach(({ target, borderBoxSize }) => {
    const height = borderBoxSize[0].blockSize;
    target.style.gridRowEnd = `span ${Math.ceil((height + gap) / rowHeight)}`;
  });
  if (pendingScrollTop !== null) {
    document.getElementById('articlesList').scrollTop = pendingScrollTop;
    pendingScrollTop = null;
  }
});
function findArticleById(articleId) {
  return allArticles.find(a => a.id === articleId) || null;
}
const CARD_ICON_MARKUP = {
  view: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>',
  copy: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>',
  delete: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 7 20 7"/><path d="M18 7v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7"/><path d="M9 7V4h6v3"/></svg>',
  check: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>'
};
function createRowTime(article) {
  const useSavedTime = currentSort.startsWith('savedAt');
  const isoString = useSavedTime ? article.savedAt : article.timestamp;
  const displayText = formatTime(isoString);
  const line = document.createElement('span');
  line.className = 'time-info';
  line.textContent = `${useSavedTime ? '儲存' : '發文'} ${displayText}`;
  const fullTime = formatFullTime(isoString);
  line.title = fullTime || displayText;
  if (fullTime && RELATIVE_TIME_PATTERN.test(displayText)) {
    const srText = document.createElement('span');
    srText.className = 'sr-only';
    srText.textContent = `（${fullTime}）`;
    line.appendChild(srText);
  }
  return line;
}
function createCardIconButton(tagName, className, icon, label, title) {
  const button = document.createElement(tagName);
  button.className = `btn btn-icon btn-sm ${className}`.trim();
  if (tagName === 'button') button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = title;
  button.appendChild(cloneCardIcon(icon));
  return button;
}
function setExpandButtonState(button, article, isExpanded) {
  const text = isExpanded ? '收起全文' : '展開全文';
  button.textContent = text;
  button.setAttribute('aria-expanded', String(isExpanded));
  button.setAttribute('aria-label', `${text}：${getArticleLabel(article)}`);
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
  const chkInput = document.createElement('input');
  chkInput.type = 'checkbox';
  chkInput.className = 'check article-checkbox';
  chkInput.checked = selectedArticleIds.has(article.id);
  chkInput.dataset.articleId = article.id;
  chkInput.setAttribute('aria-label', `選取：${articleLabel}`);
  card.appendChild(chkInput);
  const wrapper = document.createElement('div');
  wrapper.className = 'card-content-wrapper';
  const header = document.createElement('div');
  header.className = 'card-header';
  const authorEl = document.createElement('h3');
  authorEl.className = 'author';
  const authorBtn = document.createElement('button');
  authorBtn.type = 'button';
  authorBtn.className = 'author-btn';
  authorBtn.dataset.action = 'preview';
  const authorName = article.author || '未填寫作者';
  const authorText = document.createElement('span');
  authorText.className = 'author-name';
  authorText.textContent = authorName;
  authorBtn.appendChild(authorText);
  authorBtn.setAttribute('aria-label', `預覽：${articleLabel}`);
  authorEl.appendChild(authorBtn);
  header.append(authorEl, createRowTime(article));
  wrapper.appendChild(header);
  const bodyEl = document.createElement('div');
  bodyEl.className = 'card-body';
  const rawContent = article.content || '';
  if (rawContent.length > CARD_PREVIEW_LENGTH) {
    const collapse = document.createElement('div');
    collapse.className = 'card-body-collapse';
    collapse.dataset.expanded = 'false';
    const textEl = document.createElement('div');
    textEl.className = 'card-body-text';
    textEl.textContent = rawContent;
    collapse.appendChild(textEl);
    bodyEl.appendChild(collapse);
    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'expand-text-btn';
    expandBtn.dataset.action = 'toggle-expand';
    setExpandButtonState(expandBtn, article, false);
    bodyEl.appendChild(expandBtn);
  } else if (rawContent) {
    bodyEl.textContent = rawContent;
  } else {
    bodyEl.classList.add('is-empty');
    bodyEl.textContent = '無內文';
  }
  wrapper.appendChild(bodyEl);
  const foot = document.createElement('div');
  foot.className = 'card-foot';
  const tagsContainer = document.createElement('div');
  tagsContainer.className = 'card-tags';
  if (isExpiredArticle(article)) {
    const badge = document.createElement('span');
    badge.className = 'badge badge-danger';
    badge.textContent = `已失效：${article.expiredReason || '無法解析'}`;
    tagsContainer.appendChild(badge);
  } else if (isHiddenFromVisitors(article)) {
    const badge = document.createElement('span');
    badge.className = 'badge badge-amber';
    badge.textContent = '未登入看不到';
    badge.title = '沒有登入 Threads 的人看不到這篇貼文，內嵌到網站上也無法顯示';
    tagsContainer.appendChild(badge);
  }
  (article.tags || []).forEach(tag => {
    const tagEl = document.createElement('button');
    tagEl.type = 'button';
    tagEl.className = 'tag-chip';
    tagEl.dataset.action = 'filter-tag';
    tagEl.dataset.tag = tag;
    tagEl.textContent = '#' + tag;
    tagEl.setAttribute('aria-pressed', String(isActiveFilter('tag', tag)));
    tagEl.setAttribute('aria-label', `依標籤「${tag}」篩選`);
    tagsContainer.appendChild(tagEl);
  });
  foot.appendChild(tagsContainer);
  const actions = document.createElement('div');
  actions.className = 'card-actions';
  const viewBtn = createCardIconButton('a', '', 'view', `在 Threads 查看原文：${articleLabel}`, '在 Threads 查看原文');
  viewBtn.href = sanitizeUrl(article.postLink || '#');
  viewBtn.target = '_blank';
  viewBtn.rel = 'noopener noreferrer';
  actions.appendChild(viewBtn);
  if (article.embedCode) {
    const copyEmbedBtn = createCardIconButton('button', 'copy-btn', 'copy', `複製內嵌碼：${articleLabel}`, '複製內嵌碼');
    copyEmbedBtn.dataset.action = 'copy-embed';
    const copyLabel = document.createElement('span');
    copyLabel.className = 'copy-label';
    copyLabel.appendChild(copyEmbedBtn.firstElementChild);
    const copyFeedback = document.createElement('span');
    copyFeedback.className = 'copy-feedback';
    copyFeedback.setAttribute('aria-hidden', 'true');
    copyFeedback.appendChild(cloneCardIcon('check'));
    copyEmbedBtn.append(copyLabel, copyFeedback);
    actions.appendChild(copyEmbedBtn);
  }
  const deleteBtn = createCardIconButton('button', 'btn-danger', 'delete', `刪除：${articleLabel}`, '刪除');
  deleteBtn.dataset.action = 'delete';
  actions.appendChild(deleteBtn);
  foot.appendChild(actions);
  wrapper.appendChild(foot);
  card.appendChild(wrapper);
  return card;
}
function handleArticleListClick(e) {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl || !e.currentTarget.contains(actionEl)) {
    openPreviewFromRowClick(e);
    return;
  }
  const card = actionEl.closest('.article-card');
  const articleId = card ? card.dataset.id : '';
  switch (actionEl.dataset.action) {
    case 'toggle-expand': {
      const collapse = actionEl.previousElementSibling;
      const article = findArticleById(articleId);
      if (!collapse || !article) return;
      const isExpanded = collapse.dataset.expanded !== 'true';
      collapse.dataset.expanded = String(isExpanded);
      setExpandButtonState(actionEl, article, isExpanded);
      break;
    }
    case 'filter-tag':
      toggleFilter('tag', actionEl.dataset.tag);
      break;
    case 'preview':
      openPreviewModal(articleId);
      break;
    case 'copy-embed': {
      const article = findArticleById(articleId);
      if (article && article.embedCode) {
        copyTextToClipboard(article.embedCode, '內嵌代碼已複製', actionEl);
      }
      break;
    }
    case 'delete':
      deleteArticle(articleId);
      break;
  }
}
function openPreviewFromRowClick(e) {
  const card = e.target.closest('.article-card');
  if (!card || e.target.closest('a, button, input, label')) return;
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && card.contains(selection.anchorNode)) return;
  openPreviewModal(card.dataset.id);
}
function handleArticleListChange(e) {
  const chk = e.target;
  if (!chk.classList.contains('article-checkbox')) return;
  const id = chk.dataset.articleId;
  const card = chk.closest('.article-card');
  if (chk.checked) {
    selectedArticleIds.add(id);
    card.classList.add('selected');
  } else {
    selectedArticleIds.delete(id);
    card.classList.remove('selected');
  }
  updateSelectionUI();
  announceSelection();
}
function syncRenderedSelection() {
  document.querySelectorAll('#articlesContainer .article-card').forEach(card => {
    const isSelected = selectedArticleIds.has(card.dataset.id);
    card.classList.toggle('selected', isSelected);
    const chk = card.querySelector('.article-checkbox');
    if (chk) chk.checked = isSelected;
  });
}
function updateSelectionUI() {
  const selectAll = document.getElementById('selectAllCheckbox');
  const batchActions = document.getElementById('batchActionsContainer');
  const selInfo = document.getElementById('selectionInfo');
  const hasSelection = selectedArticleIds.size > 0;
  if (hasSelection) {
    selInfo.textContent = `已選取 ${selectedArticleIds.size} 篇`;
  }
  batchActions.classList.toggle('is-hidden', !hasSelection);
  document.getElementById('listHeaderMain').classList.toggle('is-hidden', hasSelection);
  const hasArticles = filteredArticles.length > 0;
  const allChecked = hasArticles && filteredArticles.every(a => selectedArticleIds.has(a.id));
  const someChecked = filteredArticles.some(a => selectedArticleIds.has(a.id));
  selectAll.disabled = !hasArticles;
  selectAll.checked = allChecked;
  selectAll.indeterminate = someChecked && !allChecked;
}
async function copyTextToClipboard(text, successMessage, button) {
  try {
    await navigator.clipboard.writeText(text);
    showCopyFeedback(button);
    announce(successMessage);
    void playSound('copy');
  } catch (err) {
    console.error('複製失敗:', err);
    showToast('複製失敗，瀏覽器權限受限', { type: 'error' });
  }
}
function showDeletedToast(message, deletedArticles, restoredMessage) {
  showUndoToast(message, {
    onUndo: () => restoreArticles(deletedArticles, restoredMessage),
    onExpire: () => discardOrphanMedia(deletedArticles.map(getArticleStorageKey))
  });
}
async function restoreArticles(deletedArticles, message) {
  const presentKeys = new Set(allArticles.map(getArticleStorageKey));
  const restorable = Object.values(toArticleRecords(deletedArticles.filter(a => !presentKeys.has(getArticleStorageKey(a)))));
  try {
    await addArticlesBeforeSaving(restorable);
  } catch (err) {
    console.error('[Dashboard] 復原貼文失敗:', err);
    void playSound('error');
    showDeletedToast(`復原失敗，請再按一次復原：${err.message}`, deletedArticles, message);
    return;
  }
  applyFilters({ keepRendered: true });
  calculateStatistics();
  focusRestoredArticle(deletedArticles[0].id);
  showToast(message);
  void playSound('undo');
}
async function addArticlesBeforeSaving(articles) {
  allArticles = sortArticlesBySavedAt([...allArticles, ...articles]);
  try {
    await saveArticleRecords(articles);
  } catch (err) {
    const addedKeys = new Set(articles.map(getArticleStorageKey));
    allArticles = allArticles.filter(a => !addedKeys.has(getArticleStorageKey(a)));
    throw err;
  }
}
function createProgressToast(initialMessage) {
  const container = document.getElementById('toastContainer');
  if (!container) return null;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = initialMessage;
  container.appendChild(toast);
  let currentMsg = initialMessage;
  let isPausedState = false;
  return {
    update(message) {
      currentMsg = message;
      if (toast && toast.parentElement) {
        toast.textContent = isPausedState ? `${currentMsg} (已暫停)` : currentMsg;
      }
    },
    setPaused(paused) {
      isPausedState = paused;
      if (toast && toast.parentElement) {
        toast.textContent = isPausedState ? `${currentMsg} (已暫停)` : currentMsg;
      }
    },
    finish(finalMessage) {
      if (!toast || !toast.parentElement) {
        showToast(finalMessage);
        return;
      }
      toast.textContent = finalMessage;
      startToastTimer(toast, getToastDuration(finalMessage, false), () => fadeOutToast(toast));
    },
    dismiss() {
      if (toast && toast.parentElement) {
        toast.remove();
      }
    }
  };
}
async function batchCopyEmbedCodes() {
  const targets = allArticles.filter(a => selectedArticleIds.has(a.id) && a.embedCode);
  if (targets.length === 0) {
    showToast('選取的貼文中不包含任何內嵌程式碼');
    return;
  }
  const codes = targets.map(article => article.embedCode).join('\n\n');
  await copyTextToClipboard(codes, `已批次複製 ${targets.length} 篇內嵌程式碼`, document.getElementById('batchCopyEmbedBtn'));
}
async function removeStoredArticles(articles) {
  if (articles.length === 0) {
    showToast('要刪除的貼文剛在別處刪除或重新儲存，這次沒有刪除任何貼文');
    return false;
  }
  const removed = new Set(articles);
  allArticles = allArticles.filter(a => !removed.has(a));
  try {
    await removeArticleRecords(articles);
    return true;
  } catch (err) {
    const presentKeys = new Set(allArticles.map(getArticleStorageKey));
    allArticles = sortArticlesBySavedAt([...allArticles, ...articles.filter(a => !presentKeys.has(getArticleStorageKey(a)))]);
    calculateStatistics();
    applyFilters({ keepRendered: true });
    console.error('[Dashboard] 刪除貼文失敗:', err);
    showToast('刪除失敗，貼文仍保留：' + (err.message || '請稍後再試'), { type: 'error' });
    return false;
  }
}
async function deleteArticle(articleId) {
  const article = allArticles.find(a => a.id === articleId);
  const authorName = article ? article.author : '此貼文';
  const confirmed = await showConfirm(
    '刪除貼文確認',
    `您確定要刪除由 ${authorName} 發布的貼文嗎？刪除後可在短時間內使用「復原」還原。`,
    { confirmText: '刪除' }
  );
  if (!confirmed) return;
  const deleted = allArticles.filter(a => a.id === articleId);
  if (!await removeStoredArticles(deleted)) return;
  selectedArticleIds.delete(articleId);
  if (currentPreviewArticle && currentPreviewArticle.id === articleId) closePreviewModal();
  applyFilters({ keepRendered: true });
  calculateStatistics();
  void playSound('delete');
  showDeletedToast('已刪除 1 篇貼文', deleted, '已復原貼文');
}
async function batchDeleteArticles() {
  if (selectedArticleIds.size === 0) return;
  const count = selectedArticleIds.size;
  const confirmed = await showConfirm(
    '批次刪除確認',
    `您確定要刪除已選取的 ${count} 篇貼文嗎？刪除後可在短時間內使用「復原」還原。`,
    { confirmText: `刪除 ${count} 篇` }
  );
  if (!confirmed) return;
  const firstDeletedIndex = filteredArticles.findIndex(a => selectedArticleIds.has(a.id));
  const deleted = allArticles.filter(a => selectedArticleIds.has(a.id));
  if (!await removeStoredArticles(deleted)) return;
  if (currentPreviewArticle && deleted.some(a => a.id === currentPreviewArticle.id)) closePreviewModal();
  selectedArticleIds.clear();
  applyFilters({ keepRendered: true });
  calculateStatistics();
  if (isFocusLost()) focusArticleCardAt(firstDeletedIndex);
  void playSound('delete');
  showDeletedToast(`已批次刪除 ${deleted.length} 篇貼文`, deleted, `已復原 ${deleted.length} 篇貼文`);
}
async function clearAllArticles() {
  if (allArticles.length === 0) {
    showToast('目前沒有任何貼文資料');
    return;
  }
  const confirmed = await showConfirm(
    '清除全部資料',
    `您確定要清除目前儲存的所有 ${allArticles.length} 篇資料嗎？圖片和影片也會一起刪除。清除後可在短時間內使用「復原」還原，但建議先匯出「完整備份」，或用「含圖片和影片」存成資料夾。`,
    { confirmText: '清除全部' }
  );
  if (!confirmed) return;
  const snapshot = [...allArticles];
  if (!await removeStoredArticles(snapshot)) return;
  cancelUpdateRequested = true;
  selectedArticleIds.clear();
  if (currentPreviewArticle) closePreviewModal();
  applyFilters();
  calculateStatistics();
  void playSound('delete');
  showDeletedToast(`已清除 ${snapshot.length} 篇貼文`, snapshot, '已復原全部貼文');
}
async function updateAllTimestamps() {
  const updateBtn = document.getElementById('updateTimestampsBtn');
  const updateControlsContainer = document.getElementById('updateControlsContainer');
  const updateProgressText = document.getElementById('updateProgressText');
  const updateProgressFill = document.getElementById('updateProgressFill');
  const updateStatusBadge = document.getElementById('updateStatusBadge');
  const pauseUpdateBtn = document.getElementById('pauseUpdateBtn');
  const cancelUpdateBtn = document.getElementById('cancelUpdateBtn');
  const updatingStatItem = document.getElementById('updatingStatItem');
  const updatingProgressCount = document.getElementById('updatingProgressCount');
  if (isUpdatingTimestamps) {
    showToast('更新作業已在進行中');
    return;
  }
  const baseArticles = selectedArticleIds.size > 0
    ? filteredArticles.filter(a => selectedArticleIds.has(a.id))
    : filteredArticles;
  if (baseArticles.length === 0) {
    showToast('沒有貼文可以更新');
    return;
  }
  const articlesNeedingUpdate = baseArticles.filter(a => a.postLink);
  if (articlesNeedingUpdate.length === 0) {
    showToast('沒有有效的貼文連結');
    return;
  }
  const isBatch = selectedArticleIds.size > 0;
  const confirmed = await showConfirm(
    '更新貼文資料',
    `確定要更新${isBatch ? '已選取的' : '全部'} ${articlesNeedingUpdate.length} 篇貼文的精確發文時間和內文，並補抓還沒存下的圖片和影片嗎？\n\n系統將重用單一背景分頁依序快速抓取 Threads 貼文，可能需要一些時間。抓取完畢後分頁將自動關閉。`,
    { confirmText: '開始更新', danger: false }
  );
  if (!confirmed) return;
  isUpdatingTimestamps = true;
  isUpdatePaused = false;
  cancelUpdateRequested = false;
  if (updateBtn) updateBtn.classList.add('is-hidden');
  if (updateControlsContainer) updateControlsContainer.classList.remove('is-hidden');
  pauseUpdateBtn.textContent = '暫停';
  pauseUpdateBtn.disabled = false;
  cancelUpdateBtn.disabled = false;
  delete updateControlsContainer.dataset.paused;
  updateStatusBadge.textContent = '執行中';
  if (isFocusLost()) pauseUpdateBtn.focus();
  if (updateProgressText) updateProgressText.textContent = `更新中 (0/${articlesNeedingUpdate.length})`;
  if (updateProgressFill) updateProgressFill.style.width = '0%';
  if (updatingStatItem) updatingStatItem.classList.remove('is-hidden');
  if (updatingProgressCount) updatingProgressCount.textContent = `0/${articlesNeedingUpdate.length}`;
  activeProgressToast = createProgressToast(`正在背景更新資料... (0/${articlesNeedingUpdate.length})`);
  let successCount = 0;
  let failCount = 0;
  let mediaFailCount = 0;
  let loginNeededCount = 0;
  let currentIndex = 0;
  let workerTab = null;
  async function getOrCreateWorkerTab() {
    if (workerTab && workerTab.id) {
      try {
        const tab = await chrome.tabs.get(workerTab.id);
        if (tab) return workerTab.id;
      } catch (e) {
        workerTab = null;
      }
    }
    try {
      workerTab = await chrome.tabs.create({
        url: 'about:blank',
        active: false
      });
      return workerTab.id;
    } catch (e) {
      console.error('[Dashboard] 建立背景分頁失敗:', e);
      return null;
    }
  }
  async function closeWorkerTab() {
    if (workerTab && workerTab.id) {
      try {
        await chrome.tabs.remove(workerTab.id);
      } catch (e) { }
      workerTab = null;
    }
  }
  const closeWorkerTabOnExit = async () => {
    if (!workerTab) return;
    try {
      await chrome.tabs.remove(workerTab.id);
    } catch (err) {
      console.warn('[Dashboard] 無法關閉暫時分頁:', err);
    }
  };
  window.addEventListener('pagehide', closeWorkerTabOnExit);
  const pendingResults = new Map();
  let persistFailed = false;
  async function flushPendingUpdates() {
    if (pendingResults.size === 0 || persistFailed) return;
    try {
      const updated = allArticles.filter(a => pendingResults.has(a.id));
      updated.forEach(a => pendingResults.get(a.id)(a));
      await mergeArticleUpdates(updated);
      pendingResults.clear();
    } catch (err) {
      persistFailed = true;
      cancelUpdateRequested = true;
      console.error('[Dashboard] 寫入更新結果失敗:', err);
      showToast('寫入更新結果失敗：' + (err.message || '請稍後再試'), { type: 'error' });
      allArticles = await loadArticleRecords().catch(() => allArticles);
    }
  }
  let wasCancelled = false;
  try {
    const queuedIds = new Set(articlesNeedingUpdate.map(a => a.id));
    for (const article of articlesNeedingUpdate) {
      if (cancelUpdateRequested) {
        console.log('[Dashboard] 使用者取消批次更新');
        break;
      }
      if (isUpdatePaused) {
        await flushPendingUpdates();
      }
      while (isUpdatePaused && !cancelUpdateRequested) {
        await new Promise(resolve => setTimeout(resolve, 150));
      }
      if (!allArticles.some(a => queuedIds.has(a.id))) cancelUpdateRequested = true;
      if (cancelUpdateRequested) {
        console.log('[Dashboard] 使用者取消批次更新');
        break;
      }
      currentIndex++;
      const progressPct = Math.round((currentIndex / articlesNeedingUpdate.length) * 100);
      if (updateProgressText) {
        updateProgressText.textContent = `更新中 (${currentIndex}/${articlesNeedingUpdate.length})`;
      }
      if (updateProgressFill) {
        updateProgressFill.style.width = `${progressPct}%`;
      }
      if (updatingProgressCount) {
        updatingProgressCount.textContent = `${currentIndex}/${articlesNeedingUpdate.length}`;
      }
      try {
        const tabId = await getOrCreateWorkerTab();
        if (!tabId) {
          failCount++;
          continue;
        }
        const postInfo = await fetchPostInfoWithReusableTab(tabId, article.postLink);
        if (postInfo) {
          const embedCheck = await checkEmbeddableInTab(tabId, article.postLink);
          const applyResult = (target) => {
            applyEmbeddableResult(target, embedCheck);
            if (postInfo.status === 'expired') {
              markArticleAsExpired(target, postInfo.reason);
            } else if (postInfo.status === 'login-needed') {
              clearArticleExpiredStatus(target);
            } else {
              applyActivePostInfo(target, postInfo);
            }
            searchTextCache.delete(target);
          };
          pendingResults.set(article.id, applyResult);
          applyResult(allArticles.find(a => a.id === article.id) ?? article);
          if (postInfo.status === 'expired') {
            failCount++;
          } else if (postInfo.status === 'login-needed') {
            loginNeededCount++;
            failCount++;
          } else {
            successCount++;
            if (!await backfillPostMedia(tabId, article.postLink)) mediaFailCount++;
          }
        } else {
          await closeWorkerTab();
          failCount++;
        }
      } catch (err) {
        console.error('[Dashboard] 擷取錯誤:', err);
        await closeWorkerTab();
        failCount++;
      }
      if (pendingResults.size >= UPDATE_PERSIST_BATCH_SIZE) {
        await flushPendingUpdates();
      }
      calculateStatistics();
      allArticles.filter(a => a.id === article.id).forEach(refreshRenderedCard);
      if (activeProgressToast) {
        activeProgressToast.update(`更新進度: ${currentIndex}/${articlesNeedingUpdate.length} (成功: ${successCount}, 失敗: ${failCount})`);
      }
    }
  } finally {
    window.removeEventListener('pagehide', closeWorkerTabOnExit);
    await closeWorkerTab();
    await flushPendingUpdates();
    wasCancelled = cancelUpdateRequested;
    isUpdatingTimestamps = false;
    isUpdatePaused = false;
    cancelUpdateRequested = false;
    const hadFocus = cancelUpdateBtn.disabled || !isFocusLost();
    const wasInBatchBar = document.activeElement?.closest('#batchActionsContainer');
    if (updateControlsContainer) updateControlsContainer.classList.add('is-hidden');
    if (updateBtn) updateBtn.classList.remove('is-hidden');
    if (updatingStatItem) updatingStatItem.classList.add('is-hidden');
    if (isBatch) articlesNeedingUpdate.forEach(a => selectedArticleIds.delete(a.id));
    calculateStatistics();
    applyFilters({ keepRendered: true });
    if (hadFocus && isFocusLost()) (wasInBatchBar ? document.getElementById('selectAllCheckbox') : updateBtn).focus();
    if (!persistFailed && !wasCancelled) void playSound('complete');
    const resultNote = (mediaFailCount > 0 ? `，${mediaFailCount} 篇的圖片或影片沒有抓完整` : '') +
      (loginNeededCount > 0 ? `。其中 ${loginNeededCount} 篇要在這個瀏覽器登入 Threads 才能更新` : '');
    if (persistFailed) {
      activeProgressToast?.dismiss();
    } else if (currentIndex < articlesNeedingUpdate.length && wasCancelled) {
      const msg = `更新已中途停止！已處理: ${currentIndex}/${articlesNeedingUpdate.length} (成功: ${successCount}, 失敗/失效: ${failCount})${resultNote}`;
      if (activeProgressToast) {
        activeProgressToast.finish(msg);
      } else {
        showToast(msg);
      }
    } else {
      const msg = `資料更新完成！成功: ${successCount}, 失敗/失效: ${failCount}${resultNote}`;
      if (activeProgressToast) {
        activeProgressToast.finish(msg);
      } else {
        showToast(msg);
      }
    }
    activeProgressToast = null;
  }
}
async function fetchPostInfoWithReusableTab(tabId, postLink) {
  let timeoutId = null;
  const timeout = new Promise((resolve) => {
    timeoutId = setTimeout(() => {
      console.warn('[Dashboard] 擷取超過安全上限，本篇記為失敗:', postLink);
      resolve(null);
    }, POST_FETCH_TIMEOUT_MS);
  });
  try {
    return await Promise.race([fetchPostInfoFromTab(tabId, postLink), timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
}
async function backfillPostMedia(tabId, postLink) {
  try {
    const { failed, error } = await chrome.runtime.sendMessage({ type: SAVE_MEDIA_MESSAGE, tabId, postLink });
    if (error) throw new Error(error);
    return failed === 0;
  } catch (err) {
    console.warn('[Dashboard] 補抓圖片和影片失敗:', postLink, err);
    return false;
  }
}
async function checkEmbeddableInTab(tabId, postLink) {
  const embedPath = getThreadsEmbedPath(postLink);
  if (!embedPath) return null;
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (path) => (typeof checkEmbeddable === 'function' ? checkEmbeddable(location.origin + path) : null),
      args: [embedPath]
    });
    return injection ? injection.result : null;
  } catch (err) {
    console.warn('[Dashboard] 內嵌檢查失敗:', err);
    return null;
  }
}
async function fetchPostInfoFromTab(tabId, postLink) {
  try {
    const safeUrl = sanitizeUrl(postLink);
    if (safeUrl === '#') return null;
    const navPromise = waitForTabNavigation(tabId);
    await chrome.tabs.update(tabId, { url: safeUrl });
    const isComplete = await navPromise;
    if (!isComplete) {
      console.warn('[Dashboard] 分頁載入失敗或分頁已關閉:', safeUrl);
      return null;
    }
    const loadedTab = await chrome.tabs.get(tabId);
    const currentUrl = loadedTab?.url || '';
    if (!currentUrl || currentUrl === 'about:blank' || currentUrl.startsWith('chrome-error://') || !currentUrl.startsWith('http')) {
      console.warn('[Dashboard] 分頁網址異常或無法載入:', currentUrl);
      return null;
    }
    if (!isSameThreadsPostLink(safeUrl, currentUrl)) {
      return {
        status: 'expired',
        reason: 'redirected'
      };
    }
    const results = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: extractPostInfoFromPage,
      args: [safeUrl, extractThreadsPostIdFromLink(safeUrl), POST_INFO_CHECK_INTERVAL_MS, GEO_BLOCK_PAGE_MARKER]
    });
    if (results && results[0] && results[0].result) {
      return results[0].result;
    }
    return null;
  } catch (err) {
    console.error('[Dashboard] fetchPostInfoWithReusableTab 錯誤:', err);
    return null;
  }
}
function waitForTabNavigation(tabId) {
  return new Promise((resolve) => {
    let resolved = false;
    const cleanup = () => {
      chrome.tabs.onUpdated.removeListener(listener);
      chrome.tabs.onRemoved.removeListener(removeListener);
    };
    const removeListener = (removedTabId) => {
      if (removedTabId === tabId && !resolved) {
        resolved = true;
        cleanup();
        resolve(false);
      }
    };
    const listener = (updatedTabId, changeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === 'complete') {
        if (!resolved) {
          resolved = true;
          cleanup();
          resolve(true);
        }
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.onRemoved.addListener(removeListener);
  });
}
async function extractPostInfoFromPage(requestedPostLink, requestedPostId, checkIntervalMs, geoBlockPageMarker) {
  if ([...document.querySelectorAll('script')].some(script => script.textContent.includes(geoBlockPageMarker))) {
    return { status: 'login-needed' };
  }
  const createExpiredPostResult = (reason) => ({
    status: 'expired',
    reason,
    datetime: '',
    title: '',
    content: ''
  });
  const isPlatformPlaceholderSummary = (text) => {
    const normalizedText = String(text).replace(/\s+/g, ' ').trim();
    return [
      /^加入\s*Threads\s*即可分享意見/i,
      /在貼文中提及\s*@meta\.ai\s*，即可在這裡獲得解答/i,
      /查看\s*@.+\s*參與的最新對話/i,
      /See\s*what\s*@.+\s*is\s*saying\s*on\s*Threads/i
    ].some(pattern => pattern.test(normalizedText));
  };
  const isMediaPlaceholderSummary = (text) => /^[▓\s]+$/.test(text);
  const isContentScriptReady = () => typeof findPostElementFromPostLink === 'function' &&
    typeof extractPostContent === 'function' &&
    typeof readOriginalText === 'function' &&
    typeof extractTags === 'function';
  return new Promise((resolve) => {
    const check = () => {
      const isRequestedPostShown = !!requestedPostId && !!document.querySelector(`a[href*="/post/${requestedPostId}"], a[href*="/t/${requestedPostId}"]`);
      if (!isRequestedPostShown) {
        const bodyText = document.body ? (document.body.innerText || document.body.textContent || '') : '';
        const isExplicitlyNotFound = /此頁面無法使用|此串文已被移除|This page isn't available|Page Not Found|Sorry, this page isn't available/i.test(bodyText) ||
          /Page Not Found/i.test(document.title || '');
        if (isExplicitlyNotFound) {
          resolve(createExpiredPostResult('post-not-found'));
          return true;
        }
      }
      if (!isContentScriptReady()) {
        return false;
      }
      const requestedPostElement = findPostElementFromPostLink(requestedPostLink);
      if (!requestedPostElement) {
        return false;
      }
      const timeElement = requestedPostElement.querySelector('time[datetime]');
      const datetime = timeElement.getAttribute('datetime');
      const title = timeElement.getAttribute('title') || '';
      const metaDescription = document.querySelector('meta[property="og:description"]')?.getAttribute('content') || '';
      const summaryContent = isPlatformPlaceholderSummary(metaDescription) || isMediaPlaceholderSummary(metaDescription) ? '' : metaDescription.replaceAll(String.fromCharCode(0xF000), '@').trim();
      const content = extractPostContent(requestedPostElement) || summaryContent;
      void readOriginalText(requestedPostLink).then((originalText) => {
        const text = originalText ?? content;
        resolve({
          status: 'active',
          datetime,
          title,
          content: text,
          isOriginalText: originalText !== null,
          tags: extractTags(text, requestedPostElement)
        });
      });
      return true;
    };
    let lastCheckAt = 0;
    let trailingTimer = null;
    let done = false;
    const observer = new MutationObserver(() => {
      const elapsed = performance.now() - lastCheckAt;
      if (elapsed >= checkIntervalMs) {
        runCheck();
      } else if (!trailingTimer) {
        trailingTimer = setTimeout(runCheck, checkIntervalMs - elapsed);
      }
    });
    const runCheck = () => {
      clearTimeout(trailingTimer);
      trailingTimer = null;
      lastCheckAt = performance.now();
      if (check()) {
        done = true;
        observer.disconnect();
      } else if (!isContentScriptReady()) {
        trailingTimer = setTimeout(runCheck, checkIntervalMs);
      }
    };
    runCheck();
    if (!done) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['datetime', 'content']
      });
    }
  });
}
function extractThreadsPostIdFromLink(link) {
  if (!link || typeof link !== 'string') return '';
  const cleanLink = link.split(/[?#]/)[0].replace(/\/+$/, '');
  const match = cleanLink.match(/(?:\/|^)(?:post|t)\/([a-zA-Z0-9_-]+)/i);
  return match ? match[1] : '';
}
function isSameThreadsPostLink(expectedLink, actualLink) {
  const expectedPostId = extractThreadsPostIdFromLink(expectedLink);
  const actualPostId = extractThreadsPostIdFromLink(actualLink);
  return !!expectedPostId && !!actualPostId && expectedPostId === actualPostId;
}
function markArticleAsExpired(article, reason) {
  article.status = 'expired';
  article.expiredAt = article.expiredAt || new Date().toISOString();
  article.expiredReason = reason || article.expiredReason || 'unknown';
  article.expiredCheckedAt = new Date().toISOString();
}
function describeEmbeddable(article) {
  if (typeof article.embeddable !== 'boolean') return '尚未檢查';
  if (article.embeddable) return '可以';
  return isHiddenFromVisitors(article) ? '不可以（未登入看不到）' : '不可以';
}
function clearArticleExpiredStatus(article) {
  article.status = 'active';
  delete article.expiredAt;
  delete article.expiredReason;
  delete article.expiredCheckedAt;
}
function applyActivePostInfo(article, postInfo) {
  clearArticleExpiredStatus(article);
  if (postInfo.datetime) {
    article.timestamp = postInfo.datetime;
    article.timestampTitle = postInfo.title || '';
  }
  const keepsSavedText = !postInfo.isOriginalText && !!article.content;
  if (!keepsSavedText && typeof postInfo.content === 'string' && !postInfo.content.includes('加入 Threads 即可分享意見')) {
    article.content = postInfo.content;
  }
  if (!keepsSavedText && Array.isArray(postInfo.tags)) {
    article.tags = postInfo.tags;
  }
  article.timestampUpdatedAt = new Date().toISOString();
}
async function handleImportFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';
  try {
    const importedArticles = await readImportFile(file);
    if (importedArticles.length === 0) {
      showToast('檔案中沒有可匯入的資料', { type: 'error' });
      return;
    }
    const mode = await showImportModal(importedArticles.length);
    if (!mode) {
      showToast('已取消匯入');
      return;
    }
    allArticles = await loadArticleRecords();
    applyFilters({ keepRendered: true });
    calculateStatistics();
    if (mode === 'merge') {
      const newArticles = getNewImportedArticles(allArticles, importedArticles);
      if (newArticles.length === 0) {
        showToast('所有項目都已存在，無需匯入');
        return;
      }
      await addArticlesBeforeSaving(newArticles);
      showToast(`已匯入 ${newArticles.length} 筆新資料（跳過 ${importedArticles.length - newArticles.length} 筆重複）`);
    } else if (mode === 'overwrite') {
      const previousKeys = allArticles.map(getArticleStorageKey);
      allArticles = await replaceAllArticleRecords(allArticles, importedArticles);
      cancelUpdateRequested = true;
      void discardOrphanMedia(previousKeys);
      showToast(`已匯入 ${allArticles.length} 筆資料（取代原有資料）`);
    }
    applyFilters();
    calculateStatistics();
    void playSound('complete');
  } catch (err) {
    console.error('[Dashboard] 匯入失敗:', err);
    showToast('匯入失敗：' + (err.message || '檔案格式錯誤'), { type: 'error' });
  }
}
function isAllowedEmbedOrigin(origin) {
  if (!origin) return false;
  try {
    const url = new URL(origin);
    const hostname = url.hostname.toLowerCase();
    const allowedDomains = ['threads.net', 'threads.com'];
    return allowedDomains.some(domain => hostname === domain || hostname.endsWith('.' + domain));
  } catch (_) {
    return false;
  }
}
function setupPreviewModalListeners() {
  document.getElementById('previewRetryBtn').addEventListener('click', retryPreviewEmbed);
  document.getElementById('previewCloseBtn').addEventListener('click', closePreviewModal);
  document.getElementById('previewPrevBtn').addEventListener('click', () => navigatePreview(-1));
  document.getElementById('previewNextBtn').addEventListener('click', () => navigatePreview(1));
  document.getElementById('inspectorScrim').addEventListener('click', closePreviewModal);
  const previewCopyEmbedBtn = document.getElementById('previewCopyEmbedBtn');
  previewCopyEmbedBtn.addEventListener('click', () => {
    if (!currentPreviewArticle) return;
    const embedCode = currentPreviewArticle.embedCode || buildThreadsEmbedCode(currentPreviewArticle.postLink);
    if (embedCode) {
      copyTextToClipboard(embedCode, '內嵌代碼已複製', previewCopyEmbedBtn);
    } else {
      showToast('無內嵌代碼可複製');
    }
  });
  document.querySelectorAll('.preview-tab').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => switchPreviewTab(tabBtn.dataset.tab));
  });
  window.addEventListener('message', (event) => {
    const iframe = document.getElementById('previewIframe');
    if (!iframe || event.source !== iframe.contentWindow || !isAllowedEmbedOrigin(event.origin)) return;
    try {
      let data = event.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch (_) { }
      }
      if (data && data.type === 'THREADS_EMBED_ERROR') {
        if (!currentPreviewArticle || !isSameThreadsPostLink(currentPreviewArticle.postLink, data.path)) return;
        clearTimeout(previewLoadTimer);
        iframe.onload = null;
        setPreviewState('error', 'Threads 不提供這篇貼文的內嵌卡片，可能是貼文已刪除、不公開，或只開放登入的使用者觀看（例如被列為敏感內容）。若是後者，在這個瀏覽器登入 Threads 後重新載入即可預覽；內嵌碼放到網站上時，未登入 Threads 或封鎖第三方 Cookie 的訪客也會看到錯誤。也可以切換到「媒體」或「原始碼與中繼資料」查看已儲存的內容，或按下方「在 Threads 開啟」。');
        return;
      }
      if (data && typeof data === 'object') {
        let targetHeight = 0;
        let details = data.details;
        if (typeof details === 'string') {
          try {
            details = JSON.parse(details);
          } catch (_) { }
        }
        if (data.type === 'THREADS_EMBED_RESIZE' && data.height) {
          targetHeight = Number(data.height);
        } else if (data.type === 'MEASURE' && details && details.height) {
          targetHeight = Number(details.height);
        } else if (details && details.height) {
          targetHeight = Number(details.height);
        } else if (data.height) {
          targetHeight = Number(data.height);
        } else if (data.scrollHeight) {
          targetHeight = Number(data.scrollHeight);
        }
        if (targetHeight > 100 && targetHeight < 5000) {
          iframe.style.height = `${targetHeight}px`;
        }
      }
    } catch (e) { }
  });
  document.addEventListener('keydown', handleInspectorKeydown);
}
function handleInspectorKeydown(e) {
  if (!isInspectorShowing() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (activeModal && activeModal.id !== 'inspector') return;
  const target = e.target;
  if (target.getAttribute('role') === 'tab' || target.tagName === 'VIDEO' || target.isContentEditable) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    navigatePreview(e.key === 'ArrowLeft' ? -1 : 1);
  }
}
function isInspectorShowing() {
  return document.getElementById('inspector').classList.contains('active');
}
function markCurrentRow() {
  document.querySelectorAll('#articlesContainer .article-card.is-current').forEach(card => {
    card.classList.remove('is-current');
  });
  if (!currentPreviewArticle || !isInspectorShowing()) return null;
  const card = document.querySelector(`#articlesContainer .article-card[data-id="${CSS.escape(currentPreviewArticle.id)}"]`);
  if (card) card.classList.add('is-current');
  return card;
}
function openPreviewModal(articleId) {
  const index = filteredArticles.findIndex(a => a.id === articleId);
  if (index === -1) {
    const fallbackArticle = allArticles.find(a => a.id === articleId);
    if (!fallbackArticle) return;
    currentPreviewArticle = fallbackArticle;
    currentPreviewIndex = 0;
  } else {
    currentPreviewIndex = index;
    currentPreviewArticle = filteredArticles[index];
  }
  document.getElementById('inspectorScrim').classList.add('active');
  activateModal('inspector', {
    initialFocusId: 'previewCloseBtn',
    onDismiss: closePreviewModal
  });
  renderPreviewModalContent();
  markCurrentRow();
}
function closePreviewModal() {
  if (!isInspectorShowing()) return;
  const closingId = currentPreviewArticle ? currentPreviewArticle.id : null;
  document.getElementById('inspectorScrim').classList.remove('active');
  deactivateModal('inspector');
  clearTimeout(previewLoadTimer);
  document.getElementById('previewIframe').src = 'about:blank';
  clearMediaPane();
  currentPreviewArticle = null;
  currentPreviewIndex = -1;
  markCurrentRow();
  const card = closingId
    ? document.querySelector(`#articlesContainer .article-card[data-id="${CSS.escape(closingId)}"] .author-btn`)
    : null;
  if (card) card.focus();
}
function navigatePreview(direction) {
  if (filteredArticles.length === 0) return;
  let nextIndex = currentPreviewIndex + direction;
  if (nextIndex < 0) nextIndex = 0;
  if (nextIndex >= filteredArticles.length) nextIndex = filteredArticles.length - 1;
  if (nextIndex === currentPreviewIndex) return;
  currentPreviewIndex = nextIndex;
  currentPreviewArticle = filteredArticles[currentPreviewIndex];
  renderPreviewModalContent();
  const card = markCurrentRow();
  if (card) card.scrollIntoView({ block: 'nearest' });
}
function switchPreviewTab(tabName) {
  currentPreviewTab = tabName;
  document.querySelectorAll('.preview-tab').forEach(t => {
    const isActive = t.dataset.tab === tabName;
    t.classList.toggle('active', isActive);
    t.setAttribute('aria-selected', String(isActive));
  });
  document.querySelectorAll('.preview-pane').forEach(p => {
    p.classList.remove('active');
    p.hidden = true;
  });
  const activeTab = document.querySelector(`.preview-tab[data-tab="${tabName}"]`);
  const activePane = document.getElementById(activeTab.getAttribute('aria-controls'));
  activePane.classList.add('active');
  activePane.hidden = false;
  renderPreviewModalContent();
}
function renderPreviewTimes(article) {
  const times = document.getElementById('previewPostTime');
  const postTimeStr = article.timestampTitle || (article.timestamp ? formatTime(article.timestamp) : '未知');
  const savedTimeStr = article.savedAt ? formatTime(article.savedAt) : '未知';
  times.replaceChildren();
  [['發文', postTimeStr, article.timestamp], ['儲存', savedTimeStr, article.savedAt]].forEach(([term, value, isoString]) => {
    const dt = document.createElement('dt');
    dt.textContent = term;
    const dd = document.createElement('dd');
    dd.textContent = value;
    dd.title = formatFullTime(isoString) || value;
    times.append(dt, dd);
  });
}
function renderPreviewNav() {
  const totalCount = filteredArticles.length || 1;
  const displayIndex = currentPreviewIndex >= 0 ? currentPreviewIndex + 1 : 1;
  document.getElementById('previewIndexCounter').textContent = `第 ${displayIndex} / ${totalCount} 篇`;
  document.getElementById('previewPrevBtn').disabled = currentPreviewIndex <= 0;
  document.getElementById('previewNextBtn').disabled = currentPreviewIndex >= totalCount - 1;
}
function renderPreviewModalContent() {
  if (!currentPreviewArticle) return;
  const article = currentPreviewArticle;
  const authorName = article.author || '未填寫作者';
  document.getElementById('previewAuthorTitle').textContent = authorName;
  renderPreviewNav();
  document.getElementById('previewOpenThreadsLink').href = sanitizeUrl(article.postLink || '#');
  renderPreviewTimes(article);
  clearMediaPane();
  if (currentPreviewTab === 'embed') {
    renderEmbedPane(article);
  } else if (currentPreviewTab === 'media') {
    void renderMediaPane(article);
  } else if (currentPreviewTab === 'raw') {
    renderRawPane(article);
  }
}
function getThreadsEmbedUrl(postLink) {
  const embedPath = getThreadsEmbedPath(postLink);
  return embedPath ? `https://www.threads.com${embedPath}` : '';
}
let previewLoadTimer = null;
function setPreviewState(state, message, { retryable = true } = {}) {
  const wrapper = document.getElementById('previewIframeWrapper');
  const spinner = document.getElementById('previewLoadingSpinner');
  const errorEl = document.getElementById('previewErrorState');
  const errorMsg = document.getElementById('previewErrorMessage');
  const retryBtn = document.getElementById('previewRetryBtn');
  if (wrapper) wrapper.dataset.state = state;
  if (spinner) spinner.classList.toggle('is-hidden', state !== 'loading');
  if (errorEl) errorEl.classList.toggle('is-hidden', state !== 'error');
  if (errorMsg && message) errorMsg.textContent = message;
  if (retryBtn) retryBtn.classList.toggle('is-hidden', !retryable);
}
function renderEmbedPane(article) {
  const iframe = document.getElementById('previewIframe');
  if (!iframe) return;
  clearTimeout(previewLoadTimer);
  iframe.onload = null;
  iframe.onerror = null;
  iframe.style.height = '360px';
  const embedUrl = getThreadsEmbedUrl(article.postLink);
  if (!embedUrl) {
    iframe.src = 'about:blank';
    setPreviewState(
      'error',
      '這篇貼文沒有可用的連結，無法載入 Threads 原生內嵌預覽。請切換到上方「媒體」或「原始碼與中繼資料」分頁，查看已儲存的內容。',
      { retryable: false }
    );
    return;
  }
  setPreviewState('loading');
  iframe.src = sanitizeUrl(embedUrl);
  iframe.onload = () => {
    clearTimeout(previewLoadTimer);
    setPreviewState('ready');
  };
  iframe.onerror = () => {
    clearTimeout(previewLoadTimer);
    setPreviewState('error', '無法載入 Threads 原生內嵌預覽。可能是網路連線問題，或這篇貼文已被刪除。');
  };
  previewLoadTimer = setTimeout(() => {
    setPreviewState('error', '載入 Threads 原生內嵌預覽逾時。請確認網路連線後重試，或切換到「媒體」、「原始碼與中繼資料」分頁。');
  }, 10000);
}
let mediaObjectUrls = [];
let mediaRenderId = 0;
function clearMediaPane() {
  mediaRenderId++;
  document.getElementById('previewMediaView').replaceChildren();
  mediaObjectUrls.forEach(url => URL.revokeObjectURL(url));
  mediaObjectUrls = [];
}
function formatFileSize(bytes) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}
function getMediaFileName(article, file, number) {
  const author = (article.author || '').replace(/^@/, '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^(con|prn|aux|nul|com\d|lpt\d)\./i, '$1_');
  const extension = file.blob.type.split('/')[1].replace('jpeg', 'jpg');
  return `${author}_${extractThreadsPostIdFromLink(article.postLink)}_${number}.${extension}`;
}
function createMediaItem(article, file, number, total) {
  const typeName = file.type === 'video' ? '影片' : '圖片';
  const label = `${typeName} ${number} / ${total}`;
  const url = URL.createObjectURL(file.blob);
  mediaObjectUrls.push(url);
  const media = document.createElement(file.type === 'video' ? 'video' : 'img');
  const info = document.createElement('span');
  const describe = (width, height) => {
    info.textContent = [label, width && height ? `${width} x ${height}` : '', formatFileSize(file.size)].filter(Boolean).join(' · ');
  };
  if (file.type === 'video') {
    media.controls = true;
    media.preload = 'metadata';
    media.setAttribute('aria-label', `${article.author} 的貼文${label}`);
    media.addEventListener('loadedmetadata', () => describe(media.videoWidth, media.videoHeight));
  } else {
    media.width = file.width;
    media.height = file.height;
    media.alt = `${article.author} 的貼文${label}`;
  }
  media.src = url;
  describe(file.width, file.height);
  const download = document.createElement('a');
  download.className = 'btn btn-sm';
  download.href = url;
  download.download = getMediaFileName(article, file, file.position + 1);
  download.textContent = '下載';
  download.setAttribute('aria-label', `下載${label}`);
  const caption = document.createElement('figcaption');
  caption.append(info, download);
  const figure = document.createElement('figure');
  figure.className = 'preview-media-item';
  figure.append(media, caption);
  return figure;
}
function createMediaNote(text) {
  const note = document.createElement('p');
  note.className = 'preview-media-note';
  note.textContent = text;
  return note;
}
async function renderMediaPane(article) {
  const container = document.getElementById('previewMediaView');
  const renderId = mediaRenderId;
  try {
    const files = await getPostMedia(getArticleStorageKey(article));
    if (renderId !== mediaRenderId) return;
    container.append(...(files.length > 0
      ? files.map((file, index) => createMediaItem(article, file, index + 1, files.length))
      : [createMediaNote('這篇沒有存下圖片或影片。如果原貼文有，在 Threads 再存一次，或執行「更新貼文資料」就會補抓。')]));
  } catch (err) {
    console.error('[Dashboard] 讀取圖片和影片失敗:', err);
    if (renderId === mediaRenderId) container.append(createMediaNote('讀取圖片和影片失敗，請重新整理頁面後再試一次。'));
  }
}
let isExportingMedia = false;
async function writeExportFile(folder, name, content) {
  const handle = await folder.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
}
const EXPORT_FOLDER_PATTERN = /^Threadkeep-\d{8}-\d{6}$/;
async function findExportedFile(folder, name) {
  try {
    return await (await folder.getFileHandle(name)).getFile();
  } catch (err) {
    if (err.name === 'NotFoundError') return null;
    throw err;
  }
}
async function readExportedRecords(folder) {
  const file = await findExportedFile(folder, 'posts.json');
  if (!file || file.size === 0) return [];
  let records = null;
  try {
    records = JSON.parse(await file.text());
  } catch (err) {
    console.error('[Dashboard] 讀不到資料夾裡的 posts.json:', err);
  }
  if (!Array.isArray(records) || !records.every(record => record && typeof record === 'object')) {
    throw new Error('資料夾裡的 posts.json 讀不出貼文，所以沒有寫入任何檔案。請先移走這個檔案，或選別的資料夾');
  }
  return records;
}
function getExportRecordKey({ postLink, author, content, savedAt }) {
  return getArticleStorageKey({ postLink, id: JSON.stringify([postLink, author, content, savedAt]) });
}
function mergeMediaNames(names, previousNames) {
  const getEnding = name => String(name).split('_').pop();
  const covered = new Set(names.map(getEnding));
  return [...names, ...[previousNames ?? []].flat().filter(name => !covered.has(getEnding(name)))]
    .sort((a, b) => parseInt(getEnding(a), 10) - parseInt(getEnding(b), 10));
}
async function exportMediaFolder(articles) {
  if (isExportingMedia) {
    showToast('正在匯出圖片和影片，請等這次完成');
    return;
  }
  if (!('showDirectoryPicker' in window)) {
    showToast('這個瀏覽器不支援寫入資料夾，請到預覽抽屜的「媒體」分頁逐一下載', { type: 'error' });
    return;
  }
  isExportingMedia = true;
  let progress = null;
  try {
    const mediaKeys = new Set(await getMediaPostKeys());
    if (!articles.some(article => mediaKeys.has(getArticleStorageKey(article)))) {
      showToast('這次匯出的貼文沒有存下圖片或影片');
      return;
    }
    const picked = await window.showDirectoryPicker({ id: 'threadkeep-export', mode: 'readwrite', startIn: 'documents' });
    const isUpdate = EXPORT_FOLDER_PATTERN.test(picked.name);
    const previousRecords = isUpdate ? await readExportedRecords(picked) : [];
    const previousMedia = new Map(previousRecords.map(record => [getExportRecordKey(record), record.media]));
    const folderName = isUpdate ? picked.name : `Threadkeep-${formatExportTime(new Date()).replace(/[-:]/g, '').replace(' ', '-')}`;
    const folder = isUpdate ? picked : await picked.getDirectoryHandle(folderName, { create: true });
    const mediaFolder = await folder.getDirectoryHandle('media', { create: true });
    const records = getFullExportData(articles);
    let writtenCount = 0;
    let unchangedCount = 0;
    let failedCount = 0;
    progress = createProgressToast('正在匯出圖片和影片，請不要關閉這個分頁…');
    for (const [index, article] of articles.entries()) {
      progress.update(`正在匯出圖片和影片，請不要關閉這個分頁… (${index + 1}/${articles.length} 篇)`);
      const names = [];
      const files = await getPostMedia(getArticleStorageKey(article)).catch((err) => {
        failedCount++;
        console.error('[Dashboard] 讀不到這篇貼文的圖片和影片:', article.postLink, err);
        return [];
      });
      for (const file of files) {
        let name = getMediaFileName(article, file, file.position + 1);
        let isNewFile = false;
        try {
          let existing = await findExportedFile(mediaFolder, name);
          if (existing?.size > 0 && existing.size !== file.blob.size) {
            name = name.replace(/\.\w+$/, extension => `-${file.blob.size}${extension}`);
            existing = await findExportedFile(mediaFolder, name);
          }
          isNewFile = !existing;
          if (existing?.size === file.blob.size) {
            unchangedCount++;
          } else {
            await writeExportFile(mediaFolder, name, file.blob);
            writtenCount++;
          }
          names.push(`media/${name}`);
        } catch (err) {
          failedCount++;
          console.error('[Dashboard] 這個檔案沒有匯出:', name, err);
          if (isNewFile) await mediaFolder.removeEntry(name).catch(() => {});
        }
      }
      records[index].media = mergeMediaNames(names, previousMedia.get(getExportRecordKey(records[index])));
    }
    const exportedKeys = new Set(records.map(getExportRecordKey));
    records.push(...previousRecords.filter(record => !exportedKeys.has(getExportRecordKey(record))));
    await writeExportFile(folder, 'posts.json', JSON.stringify(records, null, 4));
    const result = isUpdate
      ? `已更新「${folderName}」：共 ${records.length} 篇貼文，新寫入 ${writtenCount} 個圖片和影片，${unchangedCount} 個沒有變動`
      : `已匯出 ${articles.length} 篇貼文、${writtenCount} 個圖片和影片到「${folderName}」資料夾`;
    const message = result + (failedCount > 0 ? `，另有 ${failedCount} 個檔案讀取或寫入失敗，沒有匯出` : '');
    if (writtenCount + unchangedCount === 0) {
      progress.dismiss();
      showToast(message, { type: 'error' });
      return;
    }
    progress.finish(message);
    void playSound('complete');
  } catch (err) {
    progress?.dismiss();
    if (err.name === 'AbortError') {
      showToast('已取消匯出');
      return;
    }
    console.error('[Dashboard] 匯出圖片和影片失敗:', err);
    showToast(`匯出失敗：${err.message}`, { type: 'error' });
  } finally {
    isExportingMedia = false;
  }
}
const MEDIA_USAGE_CONTROLS = [
  { type: 'image', name: '圖片', unit: '張', usageId: 'imageUsage', buttonId: 'deleteImagesBtn' },
  { type: 'video', name: '影片', unit: '支', usageId: 'videoUsage', buttonId: 'deleteVideosBtn' }
];
function setupMediaUsage() {
  const menu = document.getElementById('settingsMenu');
  menu.addEventListener('beforetoggle', (event) => {
    if (event.newState === 'open') void renderMediaUsage();
  });
  MEDIA_USAGE_CONTROLS.forEach((control) => {
    document.getElementById(control.buttonId).addEventListener('click', () => {
      menu.hidePopover();
      void deleteAllMediaOfType(control);
    });
  });
}
async function renderMediaUsage() {
  try {
    const usage = await getMediaUsage();
    MEDIA_USAGE_CONTROLS.forEach(({ type, unit, usageId, buttonId }) => {
      const { count, size } = usage[type];
      document.getElementById(usageId).textContent = count > 0 ? `${count} ${unit}，${formatFileSize(size)}` : `0 ${unit}`;
      document.getElementById(buttonId).disabled = count === 0;
    });
  } catch (err) {
    console.error('[Dashboard] 讀取圖片和影片用量失敗:', err);
    MEDIA_USAGE_CONTROLS.forEach(({ usageId, buttonId }) => {
      document.getElementById(usageId).textContent = '讀取失敗';
      document.getElementById(buttonId).disabled = true;
    });
  }
}
async function deleteAllMediaOfType({ type, name, unit }) {
  try {
    const { count, size } = (await getMediaUsage())[type];
    const confirmed = await showConfirm(
      `刪除所有${name}`,
      `這會刪除已儲存的 ${count} ${unit}${name}（${formatFileSize(size)}），貼文文字會保留。此動作無法復原。之後再存同一篇，或執行「更新貼文資料」，會重新下載還在 Threads 上的${name}。`,
      { confirmText: `刪除${name}` }
    );
    if (!confirmed) return;
    await deleteMediaByType(type);
    void playSound('delete');
    showToast(`已刪除 ${count} ${unit}${name}，釋出 ${formatFileSize(size)}`);
  } catch (err) {
    console.error(`[Dashboard] 刪除${name}失敗:`, err);
    showToast(`刪除${name}失敗：${err.message}`, { type: 'error' });
  }
}
function retryPreviewEmbed() {
  if (currentPreviewArticle) renderEmbedPane(currentPreviewArticle);
}
function renderRawPane(article) {
  const container = document.getElementById('previewRawView');
  if (!container) return;
  container.innerHTML = '';
  const textCard = document.createElement('section');
  textCard.className = 'preview-raw-card';
  textCard.innerHTML = `
    <h3>內文</h3>
    <p class="preview-raw-text">${escapeHtml(article.content || '無內文')}</p>
  `;
  container.appendChild(textCard);
  const embedCard = document.createElement('section');
  embedCard.className = 'preview-raw-card';
  embedCard.innerHTML = `
    <h3 id="previewRawEmbedTitle">內嵌程式碼</h3>
    <div class="preview-raw-content" role="group" aria-labelledby="previewRawEmbedTitle" tabindex="0"><code>${escapeHtml(article.embedCode || buildThreadsEmbedCode(article.postLink))}</code></div>
  `;
  container.appendChild(embedCard);
  const metaCard = document.createElement('section');
  metaCard.className = 'preview-raw-card';
  const tagsStr = (article.tags || []).map(t => escapeHtml(t)).join('、') || '無';
  const safePostLink = sanitizeUrl(article.postLink || '#');
  const postTimeStr = article.timestampTitle || article.timestamp || 'N/A';
  metaCard.innerHTML = `
    <h3>中繼資料</h3>
    <table class="preview-meta-table">
      <tbody>
        <tr><th scope="row">貼文識別碼 (ID)</th><td><code>${escapeHtml(article.id || 'N/A')}</code></td></tr>
        <tr><th scope="row">作者帳號</th><td>${escapeHtml(article.author || 'N/A')}</td></tr>
        <tr><th scope="row">貼文連結</th><td><a href="${safePostLink}" target="_blank" rel="noopener noreferrer">${escapeHtml(article.postLink || 'N/A')}</a></td></tr>
        <tr><th scope="row">發文時間</th><td>${escapeHtml(postTimeStr)}</td></tr>
        <tr><th scope="row">儲存時間</th><td>${escapeHtml(article.savedAt || 'N/A')}</td></tr>
        <tr><th scope="row">標籤清單</th><td>${tagsStr}</td></tr>
        <tr><th scope="row">貼文狀態</th><td>${escapeHtml(article.status || 'active')}${article.expiredReason ? ` (${escapeHtml(article.expiredReason)})` : ''}</td></tr>
        <tr><th scope="row">公開內嵌</th><td>${describeEmbeddable(article)}</td></tr>
      </tbody>
    </table>
  `;
  container.appendChild(metaCard);
}
