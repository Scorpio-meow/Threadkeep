const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');
const THREADS = 'https://www.threads.com';
const MARKUP = '<img src=x onerror=alert(1)>"\'';
const post = (code, fields = {}) => ({ id: code, postLink: `${THREADS}/@a/post/${code}`, author: 'a', tags: [], content: code, savedAt: '2026-01-01T00:00:00.000Z', ...fields });

function openDashboard() {
  const elements = new Map();
  const timers = [];
  const page = { elements, copied: [], html: [], onMessage: null };
  const createElement = () => {
    const listeners = {};
    return {
      dataset: {},
      style: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      addEventListener: (type, listener) => { listeners[type] = listener; },
      click: () => listeners.click(),
      appendChild() {},
      set innerHTML(value) { page.html.push(value); }
    };
  };
  const getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, createElement());
    return elements.get(id);
  };
  const context = vm.createContext({
    URL, Intl, console,
    setTimeout: callback => timers.push(callback),
    clearTimeout: (id) => { timers[id - 1] = null; },
    window: { addEventListener: (type, listener) => { if (type === 'message') page.onMessage = listener; } },
    document: { addEventListener() {}, getElementById, createElement, querySelectorAll: () => [] },
    navigator: { clipboard: { writeText: async (text) => { page.copied.push(text); } } },
    ResizeObserver: class {}
  });
  for (const file of ['src/shared/article-store.js', 'src/shared/article-list.js', 'src/dashboard/dashboard.js']) {
    vm.runInContext(read(file), context, { filename: file });
  }
  page.run = code => vm.runInContext(code, context);
  page.context = context;
  page.iframe = getElementById('previewIframe');
  page.iframe.contentWindow = { name: 'preview' };
  page.runTimers = () => timers.splice(0).forEach(callback => callback?.());
  page.state = () => getElementById('previewIframeWrapper').dataset.state;
  page.preview = (article) => {
    context.article = article;
    page.run('currentPreviewArticle = article; renderEmbedPane(article);');
  };
  page.receive = (data, fields = {}) => page.onMessage({ source: page.iframe.contentWindow, origin: THREADS, data, ...fields });
  page.run('showCopyFeedback = () => {}; announce = () => {}; playSound = () => {}; setupPreviewModalListeners();');
  return page;
}

const embedError = code => ({ type: 'THREADS_EMBED_ERROR', path: `/@a/post/${code}/embed` });

test('the raw pane never turns saved text into HTML', () => {
  const page = openDashboard();
  page.context.article = Object.fromEntries(['id', 'author', 'content', 'postLink', 'embedCode', 'timestamp', 'timestampTitle', 'savedAt', 'status', 'expiredReason'].map(field => [field, MARKUP]));
  page.context.article.tags = [MARKUP];
  page.run('renderRawPane(article)');
  const html = page.html.join('');
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;&quot;&#039;'));
  assert.equal(html.includes('<img'), false);
  page.html.length = 0;
  page.context.article = post('A', { postLink: `${THREADS}/@a/post/A"onmouseover="alert(1)` });
  page.run('renderRawPane(article)');
  assert.equal(page.html.join('').includes('"onmouseover'), false);
});

test('links only keep http and https', () => {
  const sanitizeUrl = openDashboard().run('sanitizeUrl');
  for (const link of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', '', null, 5]) assert.equal(sanitizeUrl(link), '#');
  assert.equal(sanitizeUrl(`${THREADS}/@a/post/A`), `${THREADS}/@a/post/A`);
});

test('only Threads itself counts as an embed origin', () => {
  const isAllowed = openDashboard().run('isAllowedEmbedOrigin');
  for (const origin of [THREADS, 'https://threads.com', 'https://www.threads.net']) assert.equal(isAllowed(origin), true);
  for (const origin of ['https://threads.com.evil.example', 'https://evilthreads.com', 'https://evil.example/threads.com', 'null', '']) assert.equal(isAllowed(origin), false);
});

test('the preview ignores messages from another window or another origin', () => {
  const page = openDashboard();
  page.preview(post('A'));
  page.receive(embedError('A'), { source: { name: 'other' } });
  page.receive({ type: 'THREADS_EMBED_RESIZE', height: 900 }, { source: { name: 'other' } });
  page.receive(embedError('A'), { origin: 'https://evilthreads.com' });
  assert.equal(page.state(), 'loading');
  assert.equal(page.iframe.style.height, '360px');
  page.receive({ type: 'THREADS_EMBED_RESIZE', height: 900 });
  assert.equal(page.iframe.style.height, '900px');
  page.receive(embedError('A'));
  assert.equal(page.state(), 'error');
});

test('an embed error counts only for the post on screen, before or after loading', () => {
  const page = openDashboard();
  page.preview(post('A'));
  page.preview(post('B', { postLink: `${THREADS}/t/B` }));
  page.receive(embedError('A'));
  page.receive({ type: 'THREADS_EMBED_ERROR' });
  assert.equal(page.state(), 'loading');
  page.iframe.onload();
  assert.equal(page.state(), 'ready');
  page.receive(embedError('B'));
  assert.equal(page.state(), 'error');
  page.preview(post('B'));
  const { onload } = page.iframe;
  page.receive(embedError('B'));
  assert.notEqual(page.iframe.onload, onload);
  page.iframe.onload?.();
  assert.equal(page.state(), 'error');
});

test('a card that loads after the time limit becomes visible', () => {
  const page = openDashboard();
  page.preview(post('A'));
  page.runTimers();
  assert.equal(page.state(), 'error');
  page.iframe.onload();
  assert.equal(page.state(), 'ready');
});

test('the preview and the batch bar copy the same code as the card', async () => {
  const page = openDashboard();
  const embedCode = code => page.run('buildThreadsEmbedCode')(post(code).postLink);
  assert.match(embedCode('A'), /<script async src="https:\/\/www\.threads\.com\/embed\.js"><\/script>$/);
  page.context.saved = [post('A', { embedCode: embedCode('A') }), post('B', { embedCode: embedCode('B') })];
  page.run('allArticles = saved; currentPreviewArticle = saved[0]; selectedArticleIds = new Set(["A", "B"]);');
  page.elements.get('previewCopyEmbedBtn').click();
  await page.run('batchCopyEmbedCodes()');
  assert.deepEqual(page.copied, [embedCode('A'), `${embedCode('A')}\n\n${embedCode('B')}`]);
});

test('the content script reports embed results only to this extension', () => {
  const source = read('src/content/content.js');
  const start = source.indexOf('function getExtensionParentOrigin(');
  const getOrigin = (ancestor) => {
    const context = vm.createContext({ URL, location: { ancestorOrigins: ancestor ? [ancestor] : [] }, chrome: { runtime: { id: 'abcdef' } }, isExtensionAlive: () => true });
    vm.runInContext(source.slice(start, source.indexOf('\n}\n', start) + 2), context);
    return vm.runInContext('getExtensionParentOrigin()', context);
  };
  assert.equal(getOrigin('chrome-extension://abcdef'), 'chrome-extension://abcdef');
  for (const ancestor of ['https://evil.example', 'chrome-extension://other', 'https://abcdef.evil.example', '']) assert.equal(getOrigin(ancestor), '');
});
