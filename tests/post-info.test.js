const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const dashboardSource = fs.readFileSync(path.join(__dirname, '..', 'src/dashboard/dashboard.js'), 'utf8').replace(/\r\n/g, '\n');
const functionSource = (header) => {
  const start = dashboardSource.indexOf(header);
  return dashboardSource.slice(start, dashboardSource.indexOf('\n}\n', start) + 2);
};
const extractPostInfoSource = functionSource('async function extractPostInfoFromPage(');
const writeBackContext = vm.createContext({});
vm.runInContext(functionSource('function clearArticleExpiredStatus(') + functionSource('function applyActivePostInfo('), writeBackContext);
const applyActivePostInfo = vm.runInContext('applyActivePostInfo', writeBackContext);

const POST_LINK = 'https://www.threads.com/@someone/post/DYgZWESkWSX';
const POST_ID = 'DYgZWESkWSX';
const POST_TIME = '2026-05-19T04:05:19.000Z';
const GEO_BLOCK_PAGE_MARKER = '"tracePolicy":"barcelona.geoBlockPage"';

function startExtraction({ domContent, summary, timeShown, originalText = null, scripts = [] }) {
  const page = { timeShown, onMutation: null };
  const timeElement = { getAttribute: name => (name === 'datetime' ? POST_TIME : '') };
  const shownTime = () => (page.timeShown ? timeElement : null);
  const postElement = { querySelector: selector => (selector === 'time[datetime]' ? shownTime() : null) };
  const document = {
    title: '',
    body: { innerText: '' },
    documentElement: {},
    querySelector: (selector) => {
      if (selector.includes(`/post/${POST_ID}`)) return {};
      if (selector === 'time[datetime]') return shownTime();
      if (selector === 'meta[property="og:description"]') return { getAttribute: () => summary };
      return null;
    },
    querySelectorAll: selector => (selector === 'script' ? scripts.map(textContent => ({ textContent })) : [])
  };
  const context = vm.createContext({
    document,
    performance: { now: () => 1000 },
    setTimeout,
    clearTimeout,
    MutationObserver: class {
      constructor(callback) { page.onMutation = callback; }
      observe() {}
      disconnect() {}
    },
    findPostElementFromPostLink: () => (page.timeShown ? postElement : null),
    extractPostContent: () => domContent,
    readOriginalText: async () => originalText,
    extractTags: text => [...String(text).matchAll(/#(\S+)/g)].map(match => match[1])
  });
  vm.runInContext(extractPostInfoSource, context);
  page.result = vm.runInContext('extractPostInfoFromPage', context)(POST_LINK, POST_ID, 80, GEO_BLOCK_PAGE_MARKER);
  return page;
}

function runExtraction({ domContent, summary, originalText }) {
  return startExtraction({ domContent, summary, originalText, timeShown: true }).result;
}

test('uses the page summary when the post text is missing from the page', async () => {
  for (const text of ['155/58', '22 Y', '用貓貓造型提前過聖誕了 \n請勿拍打🉑餵食（？）']) {
    const result = await runExtraction({ domContent: '', summary: text });
    assert.equal(result.status, 'active');
    assert.equal(result.datetime, POST_TIME);
    assert.equal(result.content, text);
  }
});

test('turns the mention mark in the page summary back into @', async () => {
  const summary = `最後要多謝老婆 ${String.fromCharCode(0xF000)}kammyyy_wu \n因為家人`;
  const result = await runExtraction({ domContent: '', summary });
  assert.equal(result.content, '最後要多謝老婆 @kammyyy_wu \n因為家人');
});

test('waits for the post time before using the page summary', async () => {
  const page = startExtraction({ domContent: '', summary: '155/58', timeShown: false });
  const pending = Symbol('pending');
  const early = await Promise.race([page.result, new Promise(resolve => setTimeout(() => resolve(pending), 150))]);
  assert.equal(early, pending);
  page.timeShown = true;
  page.onMutation();
  const result = await page.result;
  assert.equal(result.datetime, POST_TIME);
  assert.equal(result.content, '155/58');
});

test('keeps the text read from the page when there is one', async () => {
  const result = await runExtraction({ domContent: '今天的心得 #日常', summary: '今天的心得 #日常 ' });
  assert.equal(result.content, '今天的心得 #日常');
  assert.deepEqual([...result.tags], ['日常']);
});

test('leaves a photo or video post without text empty', async () => {
  for (const summary of ['', '▓▓', '▓▓▓▓▓▓', '加入 Threads 即可分享意見']) {
    const result = await runExtraction({ domContent: '', summary });
    assert.equal(result.status, 'active');
    assert.equal(result.content, '');
  }
});

test('prefers the original text over the translation and the page summary', async () => {
  const translated = await runExtraction({ domContent: '快速澄清', summary: '快速澄清', originalText: 'Quick mythbust #myth' });
  assert.equal(translated.content, 'Quick mythbust #myth');
  assert.deepEqual([...translated.tags], ['myth']);
  assert.equal(translated.isOriginalText, true);
  const photoOnly = await runExtraction({ domContent: '', summary: 'Photo by Someone on May 19.', originalText: '' });
  assert.equal(photoOnly.content, '');
  assert.equal(photoOnly.isOriginalText, true);
  assert.equal((await runExtraction({ domContent: '', summary: '155/58' })).isOriginalText, false);
});

test('clears wrong saved text when an update confirms that the post has no text', () => {
  const article = { content: '上一頁別篇貼文 #台南', tags: ['台南'] };
  const postInfo = { status: 'active', datetime: POST_TIME, title: '', content: '', isOriginalText: true, tags: [] };
  for (let round = 0; round < 2; round++) applyActivePostInfo(article, postInfo);
  assert.equal(article.content, '');
  assert.deepEqual(article.tags, []);
});

test('reports a page hidden from logged-out visitors at once instead of as expired', async () => {
  const page = startExtraction({ domContent: '', summary: '', timeShown: false, scripts: [`{${GEO_BLOCK_PAGE_MARKER}}`] });
  assert.equal((await page.result).status, 'login-needed');
});

test('keeps the saved text and tags when an update reads no text', () => {
  const article = { content: '原本的內文 #日常', tags: ['日常'], status: 'expired', expiredReason: 'post-not-found' };
  applyActivePostInfo(article, { status: 'active', datetime: POST_TIME, title: '2026年5月19日', content: '', tags: [] });
  assert.equal(article.content, '原本的內文 #日常');
  assert.deepEqual(article.tags, ['日常']);
  assert.equal(article.timestamp, POST_TIME);
  assert.equal(article.status, 'active');
  assert.equal(article.expiredReason, undefined);
});

test('keeps the saved original text when an update can only read the text on the screen', () => {
  const article = { content: 'Quick mythbust #myth', tags: ['myth'] };
  applyActivePostInfo(article, { status: 'active', datetime: POST_TIME, title: '', content: '快速澄清', isOriginalText: false, tags: [] });
  assert.equal(article.content, 'Quick mythbust #myth');
  assert.deepEqual(article.tags, ['myth']);
});

test('replaces the saved text and tags when an update reads text', () => {
  const article = { content: '舊內文', tags: ['舊'] };
  applyActivePostInfo(article, { status: 'active', datetime: POST_TIME, title: '', content: '新內文 #新', isOriginalText: true, tags: ['新'] });
  assert.equal(article.content, '新內文 #新');
  assert.deepEqual(article.tags, ['新']);
});
