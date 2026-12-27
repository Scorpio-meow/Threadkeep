function setupAmbientLight() {
  const root = document.documentElement;
  const glow = document.createElement('div');
  glow.className = 'pointer-glow';
  glow.setAttribute('aria-hidden', 'true');
  document.body.append(glow);
  let frame = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerTarget = null;
  const update = () => {
    frame = 0;
    glow.style.setProperty('--pointer-x', `${pointerX}px`);
    glow.style.setProperty('--pointer-y', `${pointerY}px`);
    if (root.dataset.pointer !== 'active') root.dataset.pointer = 'active';
    const card = pointerTarget instanceof Element ? pointerTarget.closest('.article-card') : null;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--spot-x', `${pointerX - rect.left}px`);
    card.style.setProperty('--spot-y', `${pointerY - rect.top}px`);
  };
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    pointerTarget = event.target;
    if (!frame) frame = requestAnimationFrame(update);
  }, { passive: true });
  root.addEventListener('mouseleave', () => {
    delete root.dataset.pointer;
  });
}
const MENU_GAP_PX = 6;
const MENU_VIEWPORT_MARGIN_PX = 8;
function placeMenu(menu, trigger) {
  const rect = trigger.getBoundingClientRect();
  const width = menu.offsetWidth;
  const height = menu.offsetHeight;
  const maxLeft = window.innerWidth - width - MENU_VIEWPORT_MARGIN_PX;
  const preferredLeft = menu.dataset.align === 'start' ? rect.left : rect.right - width;
  const left = Math.max(MENU_VIEWPORT_MARGIN_PX, Math.min(preferredLeft, maxLeft));
  const below = rect.bottom + MENU_GAP_PX;
  const above = rect.top - MENU_GAP_PX - height;
  const fitsBelow = below + height <= window.innerHeight - MENU_VIEWPORT_MARGIN_PX;
  const lowestTop = window.innerHeight - height - MENU_VIEWPORT_MARGIN_PX;
  const top = fitsBelow ? below : Math.max(MENU_VIEWPORT_MARGIN_PX, above < MENU_VIEWPORT_MARGIN_PX ? lowestTop : above);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}
function setupMenus() {
  const menus = Array.from(document.querySelectorAll('.menu[popover]'));
  menus.forEach((menu) => {
    menu.addEventListener('toggle', (event) => {
      if (event.newState !== 'open') return;
      const trigger = document.querySelector(`[popovertarget="${CSS.escape(menu.id)}"]`);
      if (trigger) placeMenu(menu, trigger);
    });
    menu.addEventListener('click', (event) => {
      if (event.target.closest('button.menu-item')) menu.hidePopover();
    });
  });
  window.addEventListener('resize', () => {
    menus.forEach((menu) => {
      if (menu.matches(':popover-open')) menu.hidePopover();
    });
  });
}
const TOAST_DURATION_MS = 4000;
const TOAST_ERROR_DURATION_MS = 6000;
const TOAST_MS_PER_CHAR = 120;
const UNDO_TOAST_DURATION_MS = 8000;
const COPY_FEEDBACK_MS = 2500;
const ANNOUNCE_DELAY_MS = 100;
const textSegmenter = new Intl.Segmenter('zh-TW', { granularity: 'grapheme' });
const copyFeedbackTimers = new WeakMap();
let announceTimer = null;
let expireActiveUndoToast = null;
function announce(message) {
  const region = document.getElementById('liveStatus');
  if (!region) return;
  clearTimeout(announceTimer);
  region.textContent = '';
  announceTimer = setTimeout(() => {
    region.textContent = message;
  }, ANNOUNCE_DELAY_MS);
}
function showCopyFeedback(button) {
  clearTimeout(copyFeedbackTimers.get(button));
  button.dataset.feedback = 'copied';
  copyFeedbackTimers.set(button, setTimeout(() => {
    delete button.dataset.feedback;
  }, COPY_FEEDBACK_MS));
}
function isFocusLost() {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected || active.disabled || !active.checkVisibility();
}
function getCardFocusSelector(el) {
  if (el.classList.contains('article-checkbox')) return '.article-checkbox';
  if (el.dataset.action === 'filter-tag') return `[data-action="filter-tag"][data-tag="${CSS.escape(el.dataset.tag)}"]`;
  if (el.dataset.action) return `[data-action="${el.dataset.action}"]`;
  return el.tagName.toLowerCase();
}
function captureCardFocus(container) {
  const active = document.activeElement;
  const card = active && container.contains(active) ? active.closest('.article-card') : null;
  if (!card) return null;
  const cards = Array.from(container.querySelectorAll('.article-card'));
  return { id: card.dataset.id, index: cards.indexOf(card), selector: getCardFocusSelector(active) };
}
function restoreCardFocus(container, focus) {
  if (!focus) return;
  const card = container.querySelector(`.article-card[data-id="${CSS.escape(focus.id)}"]`);
  const target = card ? card.querySelector(focus.selector) : null;
  if (target) {
    target.focus();
    return;
  }
  focusArticleCardAt(focus.index);
}
function focusArticleCardAt(index) {
  const cards = document.querySelectorAll('#articlesContainer .article-card');
  const card = cards.length > 0 ? cards[Math.min(Math.max(index, 0), cards.length - 1)] : null;
  const target = card ? card.querySelector('.article-checkbox') : document.getElementById('articleListHeading');
  if (target) target.focus();
}
function focusArticleCard(articleId) {
  const card = document.querySelector(`#articlesContainer .article-card[data-id="${CSS.escape(articleId)}"]`);
  const target = card ? card.querySelector('.article-checkbox') : document.getElementById('articleListHeading');
  if (target) target.focus();
}
function focusRestoredArticle(articleId) {
  if (isFocusLost() || document.activeElement.closest('#toastContainer')) {
    focusArticleCard(articleId);
  }
}
function setArticleListSemantics(container, hasCards) {
  if (hasCards) {
    container.setAttribute('role', 'list');
    container.setAttribute('aria-labelledby', 'articleListHeading');
  } else {
    container.removeAttribute('role');
    container.removeAttribute('aria-labelledby');
  }
}
function getToastDuration(message, isError) {
  const baseDuration = isError ? TOAST_ERROR_DURATION_MS : TOAST_DURATION_MS;
  return Math.max(baseDuration, String(message).length * TOAST_MS_PER_CHAR);
}
function fadeOutToast(toast) {
  toast.classList.add('fade-out');
  toast.addEventListener('animationend', (e) => {
    if (e.target === toast) toast.remove();
  });
}
function appendStreamedText(target, text) {
  const spoken = document.createElement('span');
  spoken.className = 'sr-only';
  spoken.textContent = text;
  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  let index = 0;
  for (const { segment } of textSegmenter.segment(text)) {
    const char = document.createElement('span');
    char.className = 'stream-char';
    char.style.setProperty('--char-index', index++);
    char.textContent = segment;
    visual.appendChild(char);
  }
  target.append(spoken, visual);
}
function startToastTimer(toast, duration, onExpire) {
  let remaining = duration;
  let startedAt = 0;
  let timer = null;
  let stopped = false;
  const isHeld = () => toast.matches(':hover') || toast.contains(document.activeElement);
  const resume = () => {
    if (stopped || timer || isHeld()) return;
    startedAt = Date.now();
    timer = setTimeout(() => {
      timer = null;
      stopped = true;
      onExpire();
    }, remaining);
  };
  const pause = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    remaining = Math.max(0, remaining - (Date.now() - startedAt));
  };
  toast.addEventListener('mouseenter', pause);
  toast.addEventListener('focusin', pause);
  toast.addEventListener('mouseleave', resume);
  toast.addEventListener('focusout', () => setTimeout(resume));
  resume();
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      timer = null;
    }
  };
}
function showToast(message, options = {}) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const isError = options.type === 'error';
  const toast = document.createElement('div');
  toast.className = isError ? 'toast toast-error' : 'toast';
  appendStreamedText(toast, String(message));
  container.appendChild(toast);
  if (isError) void playSound('error');
  const duration = options.duration || getToastDuration(message, isError);
  startToastTimer(toast, duration, () => fadeOutToast(toast));
}
async function runUndoStep(step, failureMessage) {
  try {
    await step();
  } catch (err) {
    console.error(`[Threadkeep] ${failureMessage}:`, err);
    showToast(`${failureMessage}：${err.message}`, { type: 'error' });
  }
}
function showUndoToast(message, { onUndo, onExpire }) {
  if (expireActiveUndoToast) expireActiveUndoToast();
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast toast-undo';
  const text = document.createElement('span');
  appendStreamedText(text, message);
  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'toast-undo-btn';
  undoBtn.textContent = '復原';
  let settled = false;
  let toastTimer = null;
  const settle = () => {
    if (settled) return false;
    settled = true;
    if (expireActiveUndoToast === expire) expireActiveUndoToast = null;
    toastTimer.stop();
    fadeOutToast(toast);
    return true;
  };
  const expire = () => {
    if (settle() && onExpire) void runUndoStep(onExpire, '刪除沒有完成，貼文仍保留');
  };
  undoBtn.addEventListener('click', async () => {
    if (settle()) await runUndoStep(onUndo, '復原失敗');
  });
  toast.append(text, undoBtn);
  container.appendChild(toast);
  expireActiveUndoToast = expire;
  toastTimer = startToastTimer(toast, UNDO_TOAST_DURATION_MS, expire);
}
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');
let activeModal = null;
let modalReturnFocus = null;
let modalDismiss = null;
function getFocusableElements(modal) {
  return Array.from(modal.querySelectorAll(FOCUSABLE_SELECTOR))
    .filter(el => el.offsetParent !== null || el === document.activeElement);
}
function handleModalKeydown(e) {
  if (!activeModal) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (modalDismiss) modalDismiss();
    return;
  }
  if (e.key !== 'Tab') return;
  const focusable = getFocusableElements(activeModal);
  if (focusable.length === 0) {
    e.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}