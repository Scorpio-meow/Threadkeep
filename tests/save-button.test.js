const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const POST_LINK = 'https://www.threads.com/@someone/post/DYgZWESkWSX';
const POST_KEY = 'post:DYgZWESkWSX';
const POST_TIME = '2026-05-19T04:05:19.000Z';

function createContentScript({ stored = {}, saveButtons = [], mediaResult = { total: 0, failed: 0 } } = {}) {
  const notifications = [];
  const messages = [];
  const storageListeners = [];
  const context = vm.createContext({
    notify: notification => notifications.push({ ...notification }),
    URL,
    console: { log() {}, info() {}, warn() {}, error() {} },
    chrome: {
      runtime: {
        id: 'threadkeep',
        sendMessage: async (message) => {
          messages.push({ ...message });
          return mediaResult;
        }
      },
      storage: {
        onChanged: { addListener: listener => storageListeners.push(listener) },
        local: {
          get: async keys => Object.fromEntries(keys.filter(key => key in stored).map(key => [key, stored[key]])),
          set: async items => { Object.assign(stored, JSON.parse(JSON.stringify(items))); }
        }
      }
    }
  });
  vm.runInContext(source('src/shared/article-store.js'), context);
  vm.runInContext(source('src/content/content.js'), context);
  vm.runInContext(`
    migrateLegacyArticles = async () => {};
    recordEmbeddable = async () => {};
    extractPostContent = () => ' 今天的心得 #台南 ';
    showNotification = (message, options = {}) => notify({ message, type: options.type });
  `, context);
  context.document = { querySelectorAll: () => saveButtons };
  return {
    context,
    stored,
    notifications,
    messages,
    call: name => vm.runInContext(name, context),
    changeStorage: (changes, areaName = 'local') => storageListeners.forEach(listener => listener(changes, areaName))
  };
}

function createPost({ href = `${POST_LINK}?xmt=abc`, actionRows = [] } = {}) {
  const permalink = href ? { href } : null;
  const time = {
    closest: selector => (selector.includes('/post/') ? permalink : null),
    getAttribute: name => ({ datetime: POST_TIME, title: '2026年5月19日 下午12:05' })[name] ?? null
  };
  return {
    querySelector: selector => (selector === 'time[datetime]' ? time : null),
    querySelectorAll: selector => (selector === '[role="button"]:has(svg)'
      ? actionRows.flatMap(({ row, count }) => Array.from({ length: count }, () => ({ parentElement: { parentElement: row }, closest: () => null })))
      : [])
  };
}

function createSaveButtonStub() {
  const classes = new Set();
  const attributes = {};
  return {
    dataset: { storageKey: POST_KEY, author: 'someone' },
    classList: { toggle: (name, force) => (force ? classes.add(name) : classes.delete(name)) },
    setAttribute: (name, value) => { attributes[name] = value; },
    isSaved: () => classes.has('is-saved'),
    label: () => attributes['aria-label']
  };
}

test('saves the post with an embed code built from its permalink', async () => {
  const page = createContentScript();
  await page.call('savePost')(createPost());
  const article = page.stored[POST_KEY];
  assert.equal(article.postLink, POST_LINK);
  assert.equal(article.author, 'someone');
  assert.equal(article.content, '今天的心得 #台南');
  assert.equal(article.timestamp, POST_TIME);
  assert.deepEqual(article.tags, ['台南']);
  assert.match(article.embedCode, /^<blockquote data-theme="auto"/);
  assert.ok(article.embedCode.includes(`data-text-post-permalink="${POST_LINK}"`));
  assert.deepEqual(page.notifications, [{ message: '貼文已存進 Threadkeep', type: undefined }]);
});

test('keeps the embed check result when the post is saved again', async () => {
  const page = createContentScript({
    stored: { [POST_KEY]: { postLink: POST_LINK, embeddable: false, embeddableCheckedAt: POST_TIME } }
  });
  await page.call('savePost')(createPost());
  assert.equal(page.stored[POST_KEY].embeddable, false);
  assert.deepEqual(page.notifications, [{ message: 'Threadkeep 裡的貼文已更新', type: undefined }]);
});

test('reports an error when the post has no permalink', async () => {
  const page = createContentScript();
  await page.call('savePost')(createPost({ href: '' }));
  assert.deepEqual(page.stored, {});
  assert.deepEqual(page.notifications, [{ message: '無法取得貼文連結', type: 'error' }]);
});

test('reports an error instead of success after the extension was reloaded', async () => {
  const page = createContentScript();
  page.context.chrome.runtime.id = undefined;
  await page.call('savePost')(createPost());
  assert.deepEqual(page.stored, {});
  assert.deepEqual(page.notifications, [{ message: '擴充功能已失效，請重新載入頁面', type: 'error' }]);
});

test('asks the background script to store the images and videos', async () => {
  const page = createContentScript({ mediaResult: { total: 3, failed: 0 } });
  await page.call('savePost')(createPost());
  assert.deepEqual(page.messages, [{ type: 'read-original-text', postLink: POST_LINK }, { type: 'save-media', postLink: POST_LINK }]);
  assert.equal(page.notifications.length, 1);
});

test('reports images and videos that could not be stored', async () => {
  const partial = createContentScript({ mediaResult: { total: 3, failed: 2 } });
  await partial.call('savePostMedia')(POST_LINK);
  assert.deepEqual(partial.notifications, [{ message: '有 2 個圖片或影片沒有存到，再存一次可以重試', type: 'error' }]);
  const broken = createContentScript({ mediaResult: { error: '頁面上找不到這篇貼文' } });
  await broken.call('savePostMedia')(POST_LINK);
  assert.deepEqual(broken.notifications, [{ message: '文字已存好，但圖片和影片沒有存到，再存一次可以重試', type: 'error' }]);
});

test('finds the action row by its button count, without relying on labels', () => {
  const findActionRow = createContentScript().call('findActionRow');
  const header = { name: 'header' };
  const actions = { name: 'actions' };
  assert.equal(findActionRow(createPost({ actionRows: [{ row: header, count: 2 }, { row: actions, count: 5 }] })), actions);
  assert.equal(findActionRow(createPost({ actionRows: [{ row: header, count: 1 }, { row: actions, count: 3 }] })), actions);
  assert.equal(findActionRow(createPost({ actionRows: [{ row: header, count: 2 }] })), null);
});

test('updates the button when the post is saved or deleted elsewhere', () => {
  const button = createSaveButtonStub();
  const page = createContentScript({ saveButtons: [button] });
  page.call('trackSavedState')();
  page.changeStorage({ [POST_KEY]: { newValue: { postLink: POST_LINK } } });
  assert.equal(button.isSaved(), true);
  assert.equal(button.label(), '已存進 Threadkeep，再點一次會更新：someone 的貼文');
  page.changeStorage({ 'post:OTHER': { oldValue: {} } });
  assert.equal(button.isSaved(), true);
  page.changeStorage({ [POST_KEY]: { oldValue: { postLink: POST_LINK } } });
  assert.equal(button.isSaved(), false);
  assert.equal(button.label(), '存進 Threadkeep：someone 的貼文');
});
