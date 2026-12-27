if (typeof window !== 'undefined') init();
function isExtensionAlive() {
  try {
    return typeof chrome !== 'undefined' && !!chrome.runtime && !!chrome.runtime.id;
  } catch (_) {
    return false;
  }
}
async function safeStorageGet(keys) {
  if (!isExtensionAlive()) return {};
  try {
    return await chrome.storage.local.get(keys);
  } catch (err) {
    if (String(err).includes('Extension context invalidated')) {
      console.warn('[Threadkeep] 擴充功能內容被重新載入，忽略本次讀取');
      return {};
    }
    throw err;
  }
}
async function safeStorageSet(obj) {
  if (!isExtensionAlive()) return;
  try {
    await chrome.storage.local.set(obj);
  } catch (err) {
    if (String(err).includes('Extension context invalidated')) {
      console.warn('[Threadkeep] 擴充功能內容被重新載入，忽略本次寫入');
      return;
    }
    throw err;
  }
}
function getExtensionParentOrigin() {
  if (!isExtensionAlive()) return '';
  try {
    const parentOrigin = location.ancestorOrigins && location.ancestorOrigins[0];
    if (parentOrigin && new URL(parentOrigin).host === chrome.runtime.id) {
      return parentOrigin;
    }
  } catch (_) { }
  return '';
}
function handleEmbedFrameResize() {
  const parentOrigin = getExtensionParentOrigin();
  if (!parentOrigin) return;
  if (location.pathname.includes('/embed') && !document.querySelector('.Embed, [class*="EmbedContainer"]')) {
    window.parent.postMessage({ type: 'THREADS_EMBED_ERROR', path: location.pathname }, parentOrigin);
    return;
  }
  const findEmbedElement = () => document.querySelector('.Embed') ||
    document.querySelector('div[class*="Embed"]') ||
    document.querySelector('div[id^="u_0_0_"] > div') ||
    document.querySelector('div[id^="u_"] > div') ||
    document.querySelector('div[id^="u_0_0_"]');
  const getCardHeight = () => {
    const embedEl = findEmbedElement();
    if (embedEl) {
      const rect = embedEl.getBoundingClientRect();
      const h = Math.ceil(rect.height || embedEl.offsetHeight || 0);
      if (h > 50) {
        return h;
      }
    }
    const firstChild = document.body ? document.body.firstElementChild : null;
    if (firstChild) {
      const rect = firstChild.getBoundingClientRect();
      const h = Math.ceil(rect.height || firstChild.offsetHeight || 0);
      if (h > 50) {
        return h;
      }
    }
    return 0;
  };
  let lastReportedHeight = 0;
  let notifyScheduled = false;
  const observedElements = new WeakSet();
  const ro = new ResizeObserver(() => {
    scheduleNotify();
  });
  const observeCardElements = () => {
    [findEmbedElement(), document.body ? document.body.firstElementChild : null].forEach((el) => {
      if (el && !observedElements.has(el)) {
        observedElements.add(el);
        ro.observe(el);
      }
    });
  };
  const notify = () => {
    notifyScheduled = false;
    observeCardElements();
    const h = getCardHeight();
    if (h > 50 && h !== lastReportedHeight) {
      lastReportedHeight = h;
      window.parent.postMessage({
        type: 'THREADS_EMBED_RESIZE',
        height: h
      }, parentOrigin);
    }
  };
  const scheduleNotify = () => {
    if (notifyScheduled) {
      return;
    }
    notifyScheduled = true;
    requestAnimationFrame(notify);
  };
  scheduleNotify();
  if (document.body) {
    const mo = new MutationObserver(scheduleNotify);
    mo.observe(document.body, { childList: true, subtree: true });
  }
}
function init() {
  if (location.pathname.includes('/embed') || window.self !== window.top) {
    handleEmbedFrameResize();
    return;
  }
  document.addEventListener('click', handleEmbedTriggerClick, true);
  const observer = new MutationObserver(schedulePageCheck);
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
  schedulePageCheck();
  trackSavedState();
  void trackThemePreference();
}
async function trackThemePreference() {
  const result = await safeStorageGet([THEME_PREFERENCE_KEY]);
  window.__threadsSaverThemePreference = result[THEME_PREFERENCE_KEY];
  if (!isExtensionAlive()) return;
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && THEME_PREFERENCE_KEY in changes) {
      window.__threadsSaverThemePreference = changes[THEME_PREFERENCE_KEY].newValue;
    }
  });
}
function isInQuotedPost(element, postElement) {
  const card = element.closest('[data-pressable-container]:has(time[datetime])');
  return !!card && card !== postElement && postElement.matches('[data-pressable-container]') && postElement.contains(card);
}
function getFullLinkUrl(link) {
  const { hostname, searchParams } = new URL(link.href);
  return (hostname === 'l.threads.com' && searchParams.get('u')) || link.href;
}
function extractPostContent(container) {
  const postLink = getPostLinkFromPostElement(container);
  const pagelet0 = container.querySelector('[data-pagelet="threads_post_page_0"]');
  const postPage0 = pagelet0 && pagelet0.textContent.trim() ? pagelet0 : null;
  const searchRoot = postPage0 || container;
  let rawContainers = Array.from(
    searchRoot.querySelectorAll(
      'span[class*="xo1l8bm"][dir="auto"], ' +
      'span[class*="xi7mnp6"][dir="auto"], ' +
      'div[class*="x1iorvi4"][dir="auto"]'
    )
  );
  if (rawContainers.length === 0) {
    rawContainers = Array.from(
      searchRoot.querySelectorAll(
        'div[data-pagelet="threads_post_page_0"] div[dir="auto"], ' +
        'div[dir="auto"]'
      )
    );
  }
  const candidateContainers = rawContainers.filter(el => {
    if (el.closest('h1') || el.closest('h2') || el.closest('h3') || el.closest('[aria-label="直欄標題"]')) return false;
    if (el.closest('button') || el.closest('[role="button"]')) return false;
    if (el.closest('[contenteditable="true"]')) return false;
    if (el.closest('time') || el.querySelector('time')) return false;
    if (isInQuotedPost(el, container)) return false;
    const isInOwnLink = !!postLink && el.closest('a[href]')?.href.split(/[?#]/)[0] === postLink;
    if (!isInOwnLink && el.closest('a[href]')) return false;
    if (el.closest('picture') || el.closest('video') || el.closest('canvas') || el.closest('[aria-roledescription="slide"]') || el.querySelector('img:not([aria-hidden="true"]), video, picture, canvas')) return false;
    if (el.closest('.x6s0dn4.xmixu3c.x78zum5.xsag5q8.x1y1aw1k')) return false;
    if (!postPage0 && !el.closest('[data-pressable-container]')) return false;
    let parent = el.parentElement;
    while (parent && parent !== searchRoot) {
      const text = parent.textContent;
      if (text.includes('在貼文中提及') && text.includes('@meta.ai') && text.includes('即可在這裡獲得解答')) {
        return false;
      }
      parent = parent.parentElement;
    }
    return true;
  });
  const isAuthorParagraph = el => candidateContainers.some(other =>
    other.parentElement !== el.parentElement && other.parentElement.parentElement === el.parentElement.parentElement
  ) && !ORIGINAL_LANGUAGE_PATTERN.test(el.textContent.trim());
  const replyBoundary = !postPage0
    ? candidateContainers.find(el => !isAuthorParagraph(el) && /^回覆\s*@?[\w.]+[…\.]{1,3}$/.test(el.textContent.trim()))
    : null;
  const beforeReply = replyBoundary
    ? candidateContainers.filter(el =>
      el.compareDocumentPosition(replyBoundary) & Node.DOCUMENT_POSITION_FOLLOWING
    )
    : candidateContainers;
  const topContainers = beforeReply.filter(el =>
    !beforeReply.some(other => other !== el && other.contains(el))
  );
  const candidates = topContainers
    .map(el => {
      const clone = el.cloneNode(true);
      const childButtons = clone.querySelectorAll('button, [role="button"]');
      for (const btn of childButtons) {
        const btnText = (btn.innerText || btn.textContent || '').trim();
        if (
          isLikelyThreadsFallbackDescription(btnText) ||
          /^(?:查看|隱藏)?翻譯$/i.test(btnText) ||
          /^(?:See|Hide)?\s*translation$/i.test(btnText) ||
          /^查看原文$/i.test(btnText)
        ) {
          btn.remove();
        }
      }
      for (const link of clone.querySelectorAll('a[href]')) {
        if (link.textContent.trim().endsWith('…')) link.textContent = getFullLinkUrl(link);
      }
      const text = cleanExtractedPostContent((clone.innerText || clone.textContent || '').trim());
      return isAuthorParagraph(el) || !isLikelyThreadsFallbackDescription(text) ? text : '';
    })
    .filter(Boolean);
  return candidates.join('\n\n');
}
function cleanExtractedPostContent(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  const lines = rawText.replace(/[\u00a0\u2000-\u200b\u2028\u2029]/g, ' ').trim().split(/\r?\n/);
  const filteredLines = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      if (filteredLines.length > 0 && filteredLines[filteredLines.length - 1] !== '') {
        filteredLines.push('');
      }
      continue;
    }
    if (matchesThreadsText(line, THREADS_LINE_PATTERNS)) {
      continue;
    }
    filteredLines.push(lines[i]);
  }
  while (filteredLines.length > 0 && filteredLines[filteredLines.length - 1] === '') {
    filteredLines.pop();
  }
  while (filteredLines.length > 0 && filteredLines[0] === '') {
    filteredLines.shift();
  }
  return filteredLines.join('\n');
}
const ORIGINAL_LANGUAGE_PATTERN = /^(?:原文[：:]\s*[\u4e00-\u9fa5]+[文語]|[·•])$/;
const THREADS_LINE_PATTERNS = [
  /^\d[\d,.]*\s*(?:萬|千)?\s*次瀏覽$/i,
  /^(?:查看翻譯|隱藏翻譯|查看原文)$/,
  /^(?:See|Hide)\s*translation$/i,
  /^\d[\d,.]*\s*位粉絲\s*•\s*\d[\d,.]*\s*則串文$/i,
  /^\d[\d,.]*\s*followers\s*•\s*\d[\d,.]*\s*threads$/i,
  /^查看\s*@[\w.]+\s*參與的最新對話[。.]?$/i,
  /^See\s*what\s*@[\w.]+\s*is\s*saying\s*on\s*Threads\.?$/i,
  /^在貼文中提及\s*@meta\.ai\s*，即可在這裡獲得解答[。.]?$/i
];
function matchesThreadsText(text, patterns) {
  const normalizedText = String(text).replace(/\s+/g, ' ').trim();
  return patterns.some(pattern => pattern.test(normalizedText));
}
function isLikelyThreadsFallbackDescription(text) {
  return matchesThreadsText(text, [
    ...THREADS_LINE_PATTERNS,
    ORIGINAL_LANGUAGE_PATTERN,
    /^回覆\s*@?[\w.]+[…\.]{1,3}$/i,
    /^尚無回覆$/i,
    /^查看動態$/i,
    /^更多$/i,
    /^返回$/i,
    /^直欄標題$/i,
    /^附加影音內容$/i,
    /^新增 GIF$/i,
    /^展開撰寫工具$/i,
    /^分享$/i,
    /^轉發$/i,
    /^讚$/i,
    /^為你推薦$/,
    /^新串文$/,
    /^搜尋$/,
    /^動態$/,
    /^個人檔案$/,
    /^聯邦宇宙$/,
    /^洞察報告$/,
    /^已儲存$/,
    /^追蹤中$/,
    /^追蹤$/,
    /^已追蹤$/,
    /^(?:已釘選|Pinned)$/i,
    /^(?:作者|Author)$/i,
    /^(?:翻譯|translation)$/i,
    /^附帶原始貼文的回覆內容$/,
    /^\d+\s*(?:秒|分|分鐘|小時|天|週|年|s|m|h|d|w|y)(?:前)?$/i,
    /^\d{1,2}\s*月\s*\d{1,2}\s*日$/i,
    /^\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日$/i,
    /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}(?:,\s*\d{4})?$/i,
    /^(?:剛剛|昨天|前天|yesterday|just now)$/i,
    /^\d+\s*[\/／]\s*\d+(?:\s*[•·]\s*(?:作者|Author))?$/i,
    /^\d+\s*(?:of|之)\s*\d+$/i,
    /^(?:圖片|相片|photo|image)\s*\d+\s*[\/／,，共of\s]+\d+(?:\s*張)?$/i
  ]);
}
const EMBED_TRIGGER_SELECTORS = [
  'button',
  '[role="button"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="option"]',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');
const EMBED_TRIGGER_PATTERNS = [
  /取得.*內嵌/i,
  /取得.*嵌入/i,
  /內嵌程式碼/i,
  /嵌入程式碼/i,
  /Get\s+embed\s+code/i,
  /Embed\s+code/i,
  /^Embed$/i
];
function getElementLabelText(element) {
  if (!element) {
    return '';
  }
  const pieces = [];
  const ariaLabel = element.getAttribute('aria-label');
  const title = element.getAttribute('title');
  const value = typeof element.value === 'string' ? element.value : '';
  const text = element.innerText || element.textContent || '';
  [ariaLabel, title, value, text].forEach((piece) => {
    if (piece && String(piece).trim()) {
      pieces.push(String(piece).trim());
    }
  });
  return pieces.join(' ').replace(/\s+/g, ' ').trim();
}
function isEmbedTriggerElement(element) {
  if (element.closest('[contenteditable="true"], input, textarea')) return false;
  const cardSelector = '[data-pressable-container]';
  if (element.matches(`${cardSelector}, ${cardSelector} a[href]`) || element.querySelector(cardSelector)) return false;
  const labelText = getElementLabelText(element);
  if (!labelText) {
    return false;
  }
  return EMBED_TRIGGER_PATTERNS.some((pattern) => pattern.test(labelText));
}
function findPostElementFromPostLink(postLink) {
  if (!postLink || typeof postLink !== 'string') return null;
  const cleanLink = postLink.split(/[?#]/)[0].replace(/\/+$/, '');
  const match = cleanLink.match(/(?:\/|^)(?:post|t)\/([a-zA-Z0-9_-]+)/i);
  if (!match) return null;
  const postId = match[1];
  const links = Array.from(
    document.querySelectorAll(`a[href*="/post/${postId}"], a[href*="/t/${postId}"]`)
  ).filter(link => link.querySelector('time[datetime]'));
  for (const link of links) {
    const pressable = link.closest('[data-pressable-container]') ||
      link.closest('article') ||
      link.closest('div[data-pagelet]') ||
      link.closest('div[tabindex="-1"]');
    if (pressable) return pressable;
  }
  return null;
}
function extractPostLinkFromEmbedCode(embedCode) {
  if (!embedCode) {
    return '';
  }
  const permalinkMatch = embedCode.match(/data-text-post-permalink="([^"]+)"/i);
  if (permalinkMatch) {
    return unescapeHtml(permalinkMatch[1]);
  }
  const urlMatch = embedCode.match(/https?:\/\/(?:www\.)?threads\.com\/@[^"'\s<]+\/post\/[^"'\s<]+/i);
  return urlMatch ? unescapeHtml(urlMatch[0]) : '';
}
function extractAuthorNameFromPostLink(postLink) {
  if (!postLink) {
    return '';
  }
  const authorMatch = postLink.match(/^https?:\/\/(?:www\.)?threads\.com\/@([^\/?#]+)\/post\//i);
  return authorMatch ? authorMatch[1] : '';
}
function findAuthorLinkInPost(postElement) {
  if (!postElement) {
    return null;
  }
  const candidates = Array.from(postElement.querySelectorAll('a[href*="/@"], [role="link"][href*="/@"]'))
    .filter((link) => {
      const href = (link.getAttribute('href') || link.href || '').split('?')[0];
      return href.includes('/@') && !href.includes('/post/');
    });
  if (candidates.length === 0) {
    return null;
  }
  const labelCandidates = candidates.filter((link) => {
    const labelText = getElementLabelText(link);
    return labelText && !/串文|瀏覽|view|views?/i.test(labelText);
  });
  const preferredCandidates = labelCandidates.length > 0 ? labelCandidates : candidates;
  return preferredCandidates.find((link) => getElementLabelText(link)) || preferredCandidates[0] || null;
}
function extractAuthorFromPost(postElement) {
  const authorLink = findAuthorLinkInPost(postElement);
  return authorLink ? getElementLabelText(authorLink) : '';
}
function extractPostTimestampFromElement(postElement) {
  const timeElement = postElement?.querySelector('time[datetime]');
  if (!timeElement) {
    return {
      timestamp: '',
      timestampTitle: ''
    };
  }
  return {
    timestamp: timeElement.getAttribute('datetime') || '',
    timestampTitle: timeElement.getAttribute('title') || ''
  };
}
function extractEmbedCodeFromDialog(dialog) {
  if (!dialog) {
    return '';
  }
  const inputs = Array.from(dialog.querySelectorAll('input[readonly], textarea[readonly]'));
  let bestValue = '';
  let bestScore = -1;
  for (const input of inputs) {
    const rawValue = typeof input.value === 'string' ? input.value : (input.getAttribute('value') || input.textContent || '');
    const value = rawValue.trim();
    if (!value) {
      continue;
    }
    let score = value.length;
    if (/data-text-post-permalink=/i.test(value)) {
      score += 1000;
    }
    if (/<blockquote/i.test(value)) {
      score += 500;
    }
    if (/threads\.com/i.test(value)) {
      score += 100;
    }
    if (score > bestScore) {
      bestScore = score;
      bestValue = value;
    }
  }
  return bestValue;
}
async function readOriginalText(postLink) {
  try {
    const { text } = await chrome.runtime.sendMessage({ type: READ_ORIGINAL_TEXT_MESSAGE, postLink });
    return typeof text === 'string' ? text.trim() : null;
  } catch (error) {
    console.warn('[Threadkeep] 讀不到貼文原文，改用畫面上的文字:', error);
    return null;
  }
}
async function saveArticleFromEmbedDialog(dialog, context = {}) {
  const embedCode = extractEmbedCodeFromDialog(dialog);
  if (!embedCode) {
    console.warn('[Threadkeep] 對話框中沒有可讀取的內嵌程式碼');
    showNotification('找不到可儲存的內嵌程式碼', { type: 'error' });
    return;
  }
  const postLink = extractPostLinkFromEmbedCode(embedCode) || context.postLink || context.postElement?.querySelector('a[href*="/post/"], a[href*="/t/"]')?.href || '';
  if (!postLink) {
    console.error('[Threadkeep] 無法從內嵌程式碼提取貼文連結');
    showNotification('無法取得貼文連結', { type: 'error' });
    return;
  }
  const postElement = context.postElement || findPostElementFromPostLink(postLink);
  const author = extractAuthorNameFromPostLink(postLink) || extractAuthorFromPost(postElement);
  const shownText = postElement ? extractPostContent(postElement).trim() : '';
  const originalText = await readOriginalText(postLink);
  await saveArticle(
    buildArticleData({ postLink, embedCode: buildThreadsEmbedCode(postLink), content: originalText ?? shownText, author, postElement }),
    { saved: '內嵌程式碼已儲存', updated: '內嵌程式碼已更新' },
    originalText !== null
  );
}
function buildArticleData({ postLink, embedCode, content, author, postElement }) {
  const timestampData = extractPostTimestampFromElement(postElement);
  return {
    id: `embed_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    postLink,
    embedCode,
    timestamp: timestampData.timestamp || new Date().toISOString(),
    timestampTitle: timestampData.timestampTitle || '',
    savedAt: new Date().toISOString(),
    content,
    author: author || '未知作者',
    tags: extractTags(content, postElement)
  };
}
const SAVE_BUTTON_CLASS = 'threads-save-button';
const ACTION_ROW_MIN_BUTTONS = 3;
const SAVE_BUTTON_ICON = `
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3.5 4h17v4.5h-17z"/>
    <path d="M5 8.5V18a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5"/>
    <path class="threads-save-button__handle" d="M10 12.5h4"/>
    <path class="threads-save-button__check" d="m8.8 14.2 2.3 2.3 4.2-4.6"/>
  </svg>
`;
function getPostLinkFromPostElement(postElement) {
  const permalink = postElement.querySelector('time[datetime]')?.closest('a[href*="/post/"], a[href*="/t/"]');
  return permalink ? permalink.href.split(/[?#]/)[0] : '';
}
function findActionRow(postElement) {
  const buttonCounts = new Map();
  for (const button of postElement.querySelectorAll('[role="button"]:has(svg)')) {
    if (isInQuotedPost(button, postElement)) continue;
    const row = button.parentElement?.parentElement;
    const count = (buttonCounts.get(row) || 0) + 1;
    if (row && count >= ACTION_ROW_MIN_BUTTONS) {
      return row;
    }
    buttonCounts.set(row, count);
  }
  return null;
}
function setSaveButtonState(button, isSaved) {
  const action = isSaved ? '已存進 Threadkeep，再點一次會更新' : '存進 Threadkeep';
  button.classList.toggle('is-saved', isSaved);
  button.title = action;
  button.setAttribute('aria-label', `${action}：${button.dataset.author} 的貼文`);
}
function createSaveButton(postLink) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = SAVE_BUTTON_CLASS;
  button.dataset.storageKey = getArticleStorageKey({ postLink });
  button.dataset.author = extractAuthorNameFromPostLink(postLink);
  button.innerHTML = SAVE_BUTTON_ICON;
  setSaveButtonState(button, false);
  button.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    void savePost(button.closest('[data-pressable-container]'));
  });
  button.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation();
    }
  });
  return button;
}
async function addSaveButtons() {
  const addedButtons = [];
  for (const postElement of document.querySelectorAll('[data-pressable-container]')) {
    const hasOwnButton = [...postElement.querySelectorAll(`.${SAVE_BUTTON_CLASS}`)].some(button => !isInQuotedPost(button, postElement));
    if (hasOwnButton) continue;
    const postLink = getPostLinkFromPostElement(postElement);
    const actionRow = isThreadsPostLink(postLink) ? findActionRow(postElement) : null;
    if (actionRow) {
      const button = createSaveButton(postLink);
      actionRow.append(button);
      addedButtons.push(button);
    }
  }
  if (addedButtons.length === 0) {
    return;
  }
  const stored = await safeStorageGet(addedButtons.map(button => button.dataset.storageKey));
  addedButtons
    .filter(button => button.dataset.storageKey in stored)
    .forEach(button => setSaveButtonState(button, true));
}
function trackSavedState() {
  if (!isExtensionAlive()) return;
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    document.querySelectorAll(`.${SAVE_BUTTON_CLASS}`).forEach((button) => {
      const change = changes[button.dataset.storageKey];
      if (change) setSaveButtonState(button, change.newValue !== undefined);
    });
  });
}
async function savePost(postElement) {
  const postLink = getPostLinkFromPostElement(postElement);
  const embedCode = buildThreadsEmbedCode(postLink);
  if (!embedCode) {
    console.error('[Threadkeep] 無法從貼文取得連結');
    showNotification('無法取得貼文連結', { type: 'error' });
    return;
  }
  const shownText = extractPostContent(postElement).trim();
  const originalText = await readOriginalText(postLink);
  await saveArticle(
    buildArticleData({
      postLink,
      embedCode,
      content: originalText ?? shownText,
      author: extractAuthorNameFromPostLink(postLink) || extractAuthorFromPost(postElement),
      postElement
    }),
    { saved: '貼文已存進 Threadkeep', updated: 'Threadkeep 裡的貼文已更新' },
    originalText !== null
  );
}
async function processOpenEmbedDialogs() {
  const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
  if (dialogs.length === 0) {
    return;
  }
  for (const dialog of dialogs) {
    if (dialog.dataset.threadsSaverSaved === 'true' || dialog.dataset.threadsSaverSaving === 'true') {
      continue;
    }
    const embedCode = extractEmbedCodeFromDialog(dialog);
    if (!embedCode) {
      continue;
    }
    dialog.dataset.threadsSaverSaving = 'true';
    const postLink = extractPostLinkFromEmbedCode(embedCode);
    const postElement = postLink
      ? findPostElementFromPostLink(postLink)
      : dialog.closest('[data-pressable-container]') ||
      dialog.closest('article') ||
      dialog.closest('[role="article"]');
    try {
      await saveArticleFromEmbedDialog(dialog, { postElement, postLink });
      dialog.dataset.threadsSaverSaved = 'true';
    } finally {
      delete dialog.dataset.threadsSaverSaving;
    }
  }
}
function schedulePageCheck() {
  if (window.__threadsSaverPageCheckScheduled) {
    return;
  }
  window.__threadsSaverPageCheckScheduled = true;
  requestAnimationFrame(() => {
    window.__threadsSaverPageCheckScheduled = false;
    void processOpenEmbedDialogs();
    void addSaveButtons();
  });
}
const EMBED_DIALOG_POLL_MS = 250;
const EMBED_DIALOG_TIMEOUT_MS = 8000;
const THREADS_ERROR_TEXT_MAX_LENGTH = 300;
const THREADS_ERROR_PATTERNS = [
  /發生錯誤.*技術錯誤/,
  /Something went wrong/i
];
function isThreadsErrorNode(node) {
  const element = node instanceof Element ? node : node.parentElement;
  if (!element || element.closest('.threads-save-notification, [data-pressable-container]') || element.querySelector('[data-pressable-container]')) {
    return false;
  }
  const text = (node.textContent || '').trim();
  return text.length > 0 &&
    text.length <= THREADS_ERROR_TEXT_MAX_LENGTH &&
    THREADS_ERROR_PATTERNS.some(pattern => pattern.test(text));
}
function handleEmbedTriggerClick(e) {
  const embedButton = e.target instanceof Element ? e.target.closest(EMBED_TRIGGER_SELECTORS) : null;
  if (!embedButton || !isEmbedTriggerElement(embedButton)) {
    return;
  }
  const postElement =
    embedButton.closest('[data-pressable-container]') ||
    embedButton.closest('[data-pagelet="threads_post_page_0"]') ||
    embedButton.closest('article') ||
    embedButton.closest('[role="article"]');
  const existingDialogs = new Set(document.querySelectorAll('[role="dialog"]'));
  const startedAt = Date.now();
  let sawDialog = false;
  let threadsErrorShown = false;
  const errorObserver = new MutationObserver((records) => {
    if (threadsErrorShown) return;
    threadsErrorShown = records.some(record => Array.from(record.addedNodes).some(isThreadsErrorNode));
  });
  errorObserver.observe(document.body, { childList: true, subtree: true });
  let poll = null;
  const stopWaiting = () => {
    clearInterval(poll);
    errorObserver.disconnect();
  };
  poll = setInterval(async () => {
    const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')).filter(d => !existingDialogs.has(d));
    if (dialogs.length > 0) {
      sawDialog = true;
    }
    if (dialogs.some(d => d.dataset.threadsSaverSaved === 'true' || d.dataset.threadsSaverSaving === 'true')) {
      stopWaiting();
      return;
    }
    const dialog = [...dialogs].reverse().find(d => extractEmbedCodeFromDialog(d));
    if (dialog) {
      stopWaiting();
      dialog.dataset.threadsSaverSaving = 'true';
      try {
        await saveArticleFromEmbedDialog(dialog, { postElement });
        dialog.dataset.threadsSaverSaved = 'true';
      } finally {
        delete dialog.dataset.threadsSaverSaving;
      }
      return;
    }
    if (threadsErrorShown) {
      stopWaiting();
      console.warn('[Threadkeep] Threads 顯示錯誤訊息，沒有產生內嵌程式碼');
      showNotification('Threads 回報錯誤，請稍後再試', { type: 'error' });
      return;
    }
    if (Date.now() - startedAt < EMBED_DIALOG_TIMEOUT_MS) {
      return;
    }
    stopWaiting();
    if (dialogs.length > 0) {
      console.warn('[Threadkeep] 對話框中沒有可讀取的內嵌程式碼');
      showNotification('找不到可儲存的內嵌程式碼', { type: 'error' });
    } else if (!sawDialog) {
      console.error('[Threadkeep] 找不到對話框');
      showNotification('找不到內嵌程式碼對話框', { type: 'error' });
    }
  }, EMBED_DIALOG_POLL_MS);
}
function extractTags(text, container = null) {
  const tags = [];
  if (container) {
    try {
      const tagElements = container.querySelectorAll('a[href*="serp_type=tags"], a[href*="tag_id="]');
      tagElements.forEach(el => {
        if (isInQuotedPost(el, container)) return;
        let tagVal = '';
        const href = el.getAttribute('href');
        if (href) {
          try {
            const url = new URL(href, 'https://www.threads.net');
            const q = url.searchParams.get('q');
            if (q) {
              tagVal = q.trim();
            }
          } catch (e) { }
        }
        if (!tagVal) {
          tagVal = el.textContent.trim();
        }
        if (tagVal) {
          const cleanTag = tagVal.replace(/^#/, '').trim();
          if (cleanTag) {
            tags.push(cleanTag);
          }
        }
      });
    } catch (err) {
      console.warn('[Threadkeep] 從 DOM 抓取 tags 失敗:', err);
    }
  }
  const textWithoutUrls = String(text || '').replace(/(?:https?:\/\/|www\.)[^\s\u3000-\u303f\uff00-\uffef]+/gi, ' ');
  const hashtagRegex = /(?<![\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{M}_&\/])[#\uff03](?![\ufe0f\u20e3])([\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)/gu;
  let match;
  while ((match = hashtagRegex.exec(textWithoutUrls)) !== null) {
    tags.push(match[1]);
  }
  const seenTags = new Set();
  return tags
    .map(t => t.normalize('NFC'))
    .filter(t => {
      const key = t.toLowerCase();
      if (seenTags.has(key)) return false;
      seenTags.add(key);
      return true;
    });
}
async function recordEmbeddable(storageKey, postLink) {
  const embedPath = getThreadsEmbedPath(postLink);
  if (!embedPath) return;
  const result = await checkEmbeddable(location.origin + embedPath);
  try {
    const stored = await safeStorageGet([storageKey]);
    const article = stored[storageKey];
    if (article && applyEmbeddableResult(article, result)) {
      await safeStorageSet({ [storageKey]: article });
    }
  } catch (error) {
    console.warn('[Threadkeep] 記錄內嵌檢查結果失敗:', error);
  }
}
async function savePostMedia(postLink) {
  try {
    const { failed, error } = await chrome.runtime.sendMessage({ type: SAVE_MEDIA_MESSAGE, postLink });
    if (error) throw new Error(error);
    if (failed > 0) {
      showNotification(`有 ${failed} 個圖片或影片沒有存到，再存一次可以重試`, { type: 'error' });
    }
  } catch (error) {
    console.error('[Threadkeep] 儲存圖片和影片失敗:', error);
    showNotification('文字已存好，但圖片和影片沒有存到，再存一次可以重試', { type: 'error' });
  }
}
async function saveArticle(articleData, messages, isOriginalText) {
  try {
    if (!isExtensionAlive()) {
      throw new Error('Extension context invalidated');
    }
    try {
      await migrateLegacyArticles();
    } catch (migrateError) {
      console.warn('[Threadkeep] 舊資料搬移失敗，本篇仍會單獨儲存:', migrateError);
    }
    const storageKey = getArticleStorageKey(articleData);
    const result = await safeStorageGet([storageKey]);
    const previous = result[storageKey];
    if (previous) {
      const keptText = !isOriginalText && previous.content ? { content: previous.content, tags: previous.tags || articleData.tags } : {};
      await safeStorageSet({ [storageKey]: { ...pickEmbeddableFields(previous), ...articleData, ...keptText } });
      console.info('[Threadkeep] 已更新', storageKey);
      showNotification(messages.updated);
    } else {
      await safeStorageSet({ [storageKey]: articleData });
      console.info('[Threadkeep] 已儲存', storageKey);
      showNotification(messages.saved);
    }
    void recordEmbeddable(storageKey, articleData.postLink);
    void savePostMedia(articleData.postLink);
  } catch (error) {
    console.error('[Threadkeep] 儲存失敗:', error);
    if (error.message && (error.message.includes('QUOTA') || error.message.includes('quota'))) {
      showNotification('儲存空間已滿，請開啟擴充功能清理舊貼文', { type: 'error' });
    } else if (error.message && error.message.includes('Extension context invalidated')) {
      showNotification('擴充功能已失效，請重新載入頁面', { type: 'error' });
    } else {
      showNotification('儲存失敗: ' + (error.message || '請稍後再試'), { type: 'error' });
    }
  }
}
const NOTIFICATION_DURATION_MS = 4000;
const NOTIFICATION_ERROR_DURATION_MS = 6000;
const NOTIFICATION_MS_PER_CHAR = 120;
const notificationSegmenter = new Intl.Segmenter('zh-TW', { granularity: 'grapheme' });
function appendStreamedNotificationText(target, text) {
  const spoken = document.createElement('span');
  spoken.className = 'threads-save-notification__sr';
  spoken.textContent = text;
  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  let index = 0;
  for (const { segment } of notificationSegmenter.segment(text)) {
    const char = document.createElement('span');
    char.className = 'threads-save-notification__char';
    char.style.setProperty('--char-index', index++);
    char.textContent = segment;
    visual.appendChild(char);
  }
  target.append(spoken, visual);
}
function showNotification(message, options = {}) {
  const isError = options.type === 'error';
  const notification = document.createElement('div');
  notification.className = isError
    ? 'threads-save-notification threads-save-notification--error'
    : 'threads-save-notification';
  notification.setAttribute('role', isError ? 'alert' : 'status');
  notification.setAttribute('aria-live', isError ? 'assertive' : 'polite');
  const themePreference = window.__threadsSaverThemePreference;
  if (themePreference === 'light' || themePreference === 'dark') {
    notification.dataset.theme = themePreference;
  }
  appendStreamedNotificationText(notification, message);
  document.querySelectorAll('.threads-save-notification').forEach((previous) => previous.remove());
  document.body.appendChild(notification);
  if (isExtensionAlive()) void playSound(isError ? 'error' : 'save');
  const baseDuration = isError ? NOTIFICATION_ERROR_DURATION_MS : NOTIFICATION_DURATION_MS;
  let remaining = options.duration || Math.max(baseDuration, message.length * NOTIFICATION_MS_PER_CHAR);
  let startedAt = 0;
  let timer = null;
  let leaving = false;
  const leave = () => {
    leaving = true;
    notification.classList.add('is-leaving');
    setTimeout(() => notification.remove(), 300);
  };
  const resume = () => {
    if (leaving || timer) return;
    startedAt = Date.now();
    timer = setTimeout(leave, remaining);
  };
  notification.addEventListener('mouseenter', () => {
    if (leaving || !timer) return;
    clearTimeout(timer);
    timer = null;
    remaining = Math.max(0, remaining - (Date.now() - startedAt));
  });
  notification.addEventListener('mouseleave', resume);
  resume();
}