const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const post = (code, fields = {}) => ({ id: code, postLink: `https://www.threads.com/@a/post/${code}`, author: 'a', tags: [], content: code, savedAt: '2026-01-01T00:00:00.000Z', ...fields });
const savedAgain = (code, fields = {}) => post(code, { id: `${code}-new`, content: 'saved again', tags: ['new'], embeddable: true, ...fields });

function createStore(...posts) {
  const stored = Object.fromEntries(posts.map(item => [`post:${item.postLink.split('/').pop()}`, structuredClone(item)]));
  const listeners = [];
  const store = { stored, failing: null };
  const notify = (changes) => {
    if (Object.keys(changes).length > 0) listeners.forEach(listener => listener(structuredClone(changes), 'local'));
  };
  const failIf = (operation) => {
    if (store.failing === operation) throw new Error('disk full');
  };
  store.onChanged = { addListener: listener => listeners.push(listener) };
  store.local = {
    get: async (keys) => {
      failIf('get');
      return structuredClone(Object.fromEntries((keys ?? Object.keys(stored)).filter(key => key in stored).map(key => [key, stored[key]])));
    },
    set: async (items) => {
      failIf('set');
      const changes = Object.fromEntries(Object.entries(items).map(([key, newValue]) => [key, { oldValue: stored[key], newValue }]));
      Object.assign(stored, structuredClone(items));
      notify(changes);
    },
    remove: async (keys) => {
      failIf('remove');
      const present = [keys].flat().filter(key => key in stored);
      const changes = Object.fromEntries(present.map(key => [key, { oldValue: stored[key] }]));
      present.forEach(key => delete stored[key]);
      notify(changes);
    }
  };
  return store;
}

function createFakeElement() {
  return {
    dataset: {},
    style: { setProperty() {} },
    value: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {},
    replaceChildren() {},
    appendChild() {},
    append() {}
  };
}

async function openPage(name, store) {
  const elements = new Map();
  const page = { toasts: [], elements, undo: null };
  const getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, createFakeElement());
    return elements.get(id);
  };
  const context = vm.createContext({
    URL, Intl, console: { ...console, log() {}, warn() {}, error() {} }, structuredClone, setTimeout, clearTimeout,
    window: { addEventListener() {}, removeEventListener() {} },
    document: { addEventListener() {}, getElementById, createElement: createFakeElement },
    ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
    chrome: {
      storage: { local: store.local, onChanged: store.onChanged },
      tabs: { create: async () => ({ id: 1 }), get: async () => ({ id: 1 }), remove: async () => {} }
    }
  });
  for (const file of ['src/shared/article-store.js', 'src/shared/media-store.js', 'src/shared/article-list.js', `src/${name}/${name}.js`]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
  }
  page.context = context;
  page.run = code => vm.runInContext(code, context);
  page.stub = (stubs) => {
    context.stubs = stubs;
    page.run('Object.assign(globalThis, stubs);');
  };
  page.stub({
    playSound() {},
    announce() {},
    focusRestoredArticle() {},
    isFocusLost: () => false,
    renderArticles() {},
    calculateStatistics() {},
    refreshRenderedCard() {},
    renderFilterNav() {},
    showConfirm: async () => true,
    showToast: (message, options) => page.toasts.push({ message, type: options?.type }),
    showUndoToast: (message, handlers) => {
      page.toasts.push({ message });
      page.undo = handlers;
    },
    createProgressToast: () => ({ update() {}, setPaused() {}, dismiss() {}, finish: message => page.toasts.push({ message }) })
  });
  await page.run('loadArticles()');
  page.run('setupStorageSync();');
  page.list = () => [...page.run('allArticles')].map(a => a.id).sort();
  page.messages = () => page.toasts.map(toast => toast.message);
  return page;
}

async function openUpdatingDashboard(store, fetchPost) {
  const page = await openPage('dashboard', store);
  page.embedChecks = [];
  page.context.fetchPost = fetchPost;
  page.context.embedChecks = page.embedChecks;
  page.run(`
    fetchPostInfoWithReusableTab = async (tabId, postLink) => fetchPost(postLink.split('/').pop());
    checkEmbeddableInTab = async (tabId, postLink) => { embedChecks.push(postLink.split('/').pop()); return null; };
    backfillPostMedia = async () => true;
  `);
  return page;
}

const activePost = content => ({ status: 'active', datetime: '2026-01-02T00:00:00.000Z', title: '', content, isOriginalText: !!content, tags: [] });

test('post codes that differ only after - or _ keep separate keys', async () => {
  const key = (await openPage('popup', createStore())).run('getArticleStorageKey');
  assert.equal(key(post('C1-abc_x')), 'post:C1-abc_x');
  assert.equal(key({ postLink: 'https://www.threads.net/t/C1-abc_x/?xmt=1#r' }), 'post:C1-abc_x');
});

test('a batch update only changes update fields and never brings back a deleted post', async () => {
  const store = createStore(post('KEEP', { id: 'new', author: 'new' }));
  const { run } = await openPage('dashboard', store);
  await run('mergeArticleUpdates')([post('KEEP', { id: 'old', author: 'old', content: 'fresh', status: 'active' }), post('GONE')]);
  assert.deepEqual(Object.keys(store.stored), ['post:KEEP']);
  assert.equal(store.stored['post:KEEP'].author, 'new');
  assert.equal(store.stored['post:KEEP'].content, 'fresh');
});

test('overwrite keeps exactly the imported posts, merge adds only new ones', async () => {
  const current = [post('A'), post('B')];
  const imported = [post('B', { content: 'imported' }), post('C')];
  const store = createStore(...current);
  const { run } = await openPage('dashboard', store);
  assert.deepEqual([...run('getNewImportedArticles')(current, imported)].map(a => a.id), ['C']);
  await run('replaceAllArticleRecords')(current, imported);
  assert.deepEqual(Object.keys(store.stored).sort(), ['post:B', 'post:C']);
  assert.equal(store.stored['post:B'].content, 'imported');
});

test('orphan cleanup deletes only files of posts that are gone', async () => {
  const { context, run } = await openPage('dashboard', createStore(post('KEEP')));
  const ranges = [];
  context.IDBKeyRange = { bound: (...range) => range };
  context.fakeStore = { delete: range => ranges.push(range) };
  run('runMediaTransaction = (mode, work) => work(fakeStore); waitForRequest = async value => value; getMediaPostKeys = async () => ["post:KEEP", "post:OLD"];');
  await run('discardOrphanMedia')(['post:KEEP', 'post:GONE']);
  assert.deepEqual(structuredClone(ranges.splice(0)), [[['post:GONE', 0], ['post:GONE', Infinity]]]);
  await run('discardOrphanMedia')();
  assert.deepEqual(structuredClone(ranges), [[['post:OLD', 0], ['post:OLD', Infinity]]]);
});

test('migration moves every old post and keeps a newer copy that is already stored', async () => {
  const store = createStore(post('A', { content: 'newer' }));
  store.stored.savedArticles = [post('A', { content: 'older' }), post('B')];
  const page = await openPage('popup', store);
  assert.deepEqual(Object.keys(store.stored).sort(), ['post:A', 'post:B']);
  assert.equal(store.stored['post:A'].content, 'newer');
  assert.deepEqual(page.list(), ['A', 'B']);
});

test('migration keeps the old data when writing fails', async () => {
  const store = createStore();
  store.stored.savedArticles = [post('A')];
  store.failing = 'set';
  await openPage('popup', store);
  assert.deepEqual(Object.keys(store.stored), ['savedArticles']);
});

test('the popup deletes after the undo window, but not a post that came back', async () => {
  const store = createStore(post('A'), post('B'));
  const { run, undo } = await openPage('popup', store).then(async (page) => {
    page.run('discardOrphanMedia = async () => {};');
    await page.run('clearAllArticles()');
    return page;
  });
  assert.deepEqual(Object.keys(store.stored), ['post:A', 'post:B']);
  await store.local.set({ 'post:B': savedAgain('B') });
  await undo.onExpire();
  assert.deepEqual(Object.keys(store.stored), ['post:B']);
  assert.equal(run('allArticles')[0].id, 'B-new');
});

test('a background write to the same post does not cancel a popup delete', async () => {
  const store = createStore(post('A'), post('B'));
  const popup = await openPage('popup', store);
  const cleaned = [];
  popup.context.cleaned = cleaned;
  popup.run('discardOrphanMedia = async (keys) => { cleaned.push(...keys); };');
  popup.run('deleteArticle("A");');
  await store.local.set({ 'post:A': post('A', { content: 'updated' }), 'post:B': post('B', { content: 'updated' }) });
  assert.deepEqual(popup.list(), ['B']);
  assert.equal(popup.run('allArticles')[0].content, 'updated');
  await popup.undo.onExpire();
  assert.deepEqual(Object.keys(store.stored), ['post:B']);
  assert.deepEqual(cleaned, ['post:A']);
});

test('undo in the popup shows what is stored now, including a write made meanwhile', async () => {
  const store = createStore(post('A'), post('B'));
  const popup = await openPage('popup', store);
  popup.run('deleteArticle("A");');
  await store.local.set({ 'post:A': post('A', { content: 'updated' }) });
  await popup.undo.onUndo();
  assert.deepEqual(popup.list(), ['A', 'B']);
  assert.equal(popup.run('allArticles').find(a => a.id === 'A').content, 'updated');
  await store.local.set({ 'post:A': post('A', { content: 'updated twice' }) });
  assert.equal(popup.run('allArticles').find(a => a.id === 'A').content, 'updated twice');
});

test('a second popup delete of the same post can still be undone when the first one expires', async () => {
  const store = createStore(post('A'), post('B'));
  const popup = await openPage('popup', store);
  popup.run('discardOrphanMedia = async () => {};');
  popup.run('deleteArticle("A");');
  const first = popup.undo;
  await store.local.set({ 'post:A': savedAgain('A') });
  popup.run('deleteArticle("A-new");');
  await first.onExpire();
  assert.deepEqual(popup.list(), ['B']);
  assert.deepEqual(store.stored['post:A'], savedAgain('A'));
  await popup.undo.onUndo();
  assert.deepEqual(popup.list(), ['A-new', 'B']);
  popup.run('deleteArticle("A-new");');
  await popup.undo.onExpire();
  assert.deepEqual(Object.keys(store.stored), ['post:B']);
});

test('a popup delete does not remove a post that another page deleted and restored', async () => {
  const store = createStore(post('A'), post('B'));
  const popup = await openPage('popup', store);
  popup.run('deleteArticle("A");');
  await store.local.remove(['post:A']);
  await store.local.set({ 'post:A': post('A') });
  await store.local.set({ 'post:A': post('A', { content: 'updated' }) });
  assert.equal(popup.run('allArticles').find(a => a.id === 'A').content, 'updated');
  await popup.undo.onExpire();
  assert.deepEqual(Object.keys(store.stored).sort(), ['post:A', 'post:B']);
});

test('a popup delete that fails puts the posts back and reports the error', async () => {
  const store = createStore(post('A'), post('B'));
  const popup = await openPage('popup', store);
  popup.run('deleteArticle("A");');
  store.failing = 'remove';
  await assert.rejects(popup.undo.onExpire(), /disk full/);
  assert.deepEqual(popup.list(), ['A', 'B']);
});

test('the popup filter follows the dropdown when the chosen author is gone', async () => {
  const store = createStore(post('A', { author: 'foo' }), post('B', { author: 'bar' }));
  const popup = await openPage('popup', store);
  popup.elements.set('filterValueSelect', {
    options: [],
    set innerHTML(_) { this.options = [{ value: '' }]; },
    appendChild(option) { this.options.push(option); },
    get value() { return (this.options.find(option => option.selected) ?? this.options[0]).value; }
  });
  popup.run('currentFilter = "author"; currentFilterValue = "foo"; updateFilterValueOptions(); applyFilters();');
  assert.equal(popup.run('filteredArticles').length, 1);
  await store.local.remove(['post:A']);
  assert.equal(popup.run('currentFilterValue'), '');
  assert.deepEqual([...popup.run('filteredArticles')].map(a => a.id), ['B']);
});

test('export and batch delete use exactly the selected posts, also those hidden by the filter', async () => {
  const store = createStore(post('A'), post('B'), post('C'));
  const page = await openPage('dashboard', store);
  page.run('discardOrphanMedia = async () => {};');
  const targets = () => [...page.run('getExportTargetArticles()')].map(a => a.id).sort();
  page.run('filteredArticles = allArticles.filter(a => a.id !== "C");');
  assert.deepEqual(targets(), ['A', 'B']);
  page.run('selectedArticleIds = new Set(["A", "C"]);');
  assert.deepEqual(targets(), ['A', 'C']);
  await page.run('batchDeleteArticles()');
  assert.deepEqual(Object.keys(store.stored), ['post:B']);
  await page.undo.onUndo();
  assert.deepEqual(Object.keys(store.stored).sort(), ['post:A', 'post:B', 'post:C']);
});

test('a dashboard delete that fails puts the posts back and shows only the error, every time', async () => {
  for (const [action, expected] of [['deleteArticle("A")', ['A']], ['batchDeleteArticles()', ['A', 'B']], ['clearAllArticles()', ['A', 'B']]]) {
    const store = createStore(post('A'), post('B'));
    const page = await openPage('dashboard', store);
    page.run('selectedArticleIds = new Set(["A", "B"]);');
    store.failing = 'remove';
    for (let attempt = 0; attempt < 2; attempt++) await page.run(action);
    assert.deepEqual(page.list(), ['A', 'B']);
    assert.equal(page.run('selectedArticleIds').size, 2);
    assert.deepEqual(page.toasts.map(toast => toast.type), ['error', 'error']);
    assert.match(page.toasts[0].message, /刪除失敗，貼文仍保留/);
    store.failing = null;
    await page.run(action);
    assert.equal(Object.keys(store.stored).length, 2 - expected.length);
  }
});

test('opening a page repairs links stored with &amp; once and leaves every other post alone', async () => {
  const link = 'https://www.threads.com/@a/post/A?xmt=1&slof=1&x=2';
  for (const name of ['popup', 'dashboard']) {
    for (const canWrite of [true, false]) {
      const store = createStore();
      Object.assign(store.stored, {
        'post:A': post('A', { postLink: link.replaceAll('&', '&amp;'), embedCode: 'old', extra: 'kept' }),
        'post:B': post('B', { postLink: 'https://www.threads.com/@a/post/B?xmt=1&amp;amp;slof=1' }),
        'post:C': post('C', { postLink: "https://www.threads.com/@a/post/C?xmt=1&slof=1&x='&lt;" }),
        'post:id:none': { id: 'none', content: 'no link' }
      });
      const before = structuredClone(store.stored);
      const writes = [];
      const { set } = store.local;
      store.local.set = async (items) => {
        writes.push(Object.keys(items).sort());
        await set(items);
      };
      if (!canWrite) store.failing = 'set';
      const page = await openPage(name, store);
      const shown = Object.fromEntries([...page.run('allArticles')].map(a => [a.id, a]));
      const expected = {
        'post:A': { ...before['post:A'], postLink: link, embedCode: page.run('buildThreadsEmbedCode')(link) },
        'post:B': { ...before['post:B'], postLink: 'https://www.threads.com/@a/post/B?xmt=1&slof=1' },
        'post:C': before['post:C'],
        'post:id:none': before['post:id:none']
      };
      assert.deepEqual(structuredClone(shown), Object.fromEntries(Object.values(expected).map(item => [item.id, item])));
      assert.deepEqual(store.stored, canWrite ? expected : before);
      assert.deepEqual(writes, [['post:A', 'post:B']]);
      store.failing = null;
      await openPage(name, store);
      await openPage(name, store);
      assert.deepEqual(store.stored, expected);
      assert.equal(writes.length, canWrite ? 1 : 2);
    }
  }
});

test('confirming a delete after the posts were removed or saved again elsewhere deletes and claims nothing extra', async () => {
  for (const action of ['deleteArticle("A")', 'batchDeleteArticles()', 'clearAllArticles()']) {
    for (const elsewhere of ['remove', 'save again']) {
      if (elsewhere === 'save again' && action === 'clearAllArticles()') continue;
      const store = createStore(post('A'));
      const page = await openPage('dashboard', store);
      page.run('selectedArticleIds = new Set(["A"]);');
      page.stub({ showConfirm: async () => {
        await (elsewhere === 'remove' ? store.local.remove(['post:A']) : store.local.set({ 'post:A': savedAgain('A') }));
        return true;
      } });
      await page.run(action);
      assert.deepEqual(page.messages(), ['要刪除的貼文剛在別處刪除或重新儲存，這次沒有刪除任何貼文']);
      assert.equal(page.undo, null);
      assert.deepEqual(Object.values(store.stored).map(item => item.id), elsewhere === 'remove' ? [] : ['A-new']);
    }
  }
  const store = createStore(post('A'), post('B'), post('C'));
  const page = await openPage('dashboard', store);
  page.run('selectedArticleIds = new Set(["A", "B"]);');
  page.stub({ showConfirm: async () => {
    await store.local.remove(['post:A']);
    return true;
  } });
  await page.run('batchDeleteArticles()');
  assert.equal(page.messages().at(-1), '已批次刪除 1 篇貼文');
  await page.undo.onUndo();
  assert.equal(page.messages().at(-1), '已復原 1 篇貼文');
  assert.deepEqual(page.list(), ['B', 'C']);
  const popup = await openPage('popup', createStore(post('A')));
  popup.stub({ showConfirm: async () => {
    popup.run('allArticles = [];');
    return true;
  } });
  await popup.run('clearAllArticles()');
  assert.deepEqual([popup.messages(), popup.undo], [['目前沒有貼文可以清除'], null]);
});

test('an import compares with what is stored, even when the page could not read it at first', async () => {
  const backup = [post('A', { content: 'old backup' }), post('C', { content: 'only in backup' })];
  const file = { name: 'posts.json', text: async () => JSON.stringify(backup) };
  for (const name of ['popup', 'dashboard']) {
    for (const mode of ['merge', 'overwrite']) {
      const store = createStore();
      store.failing = 'get';
      const page = await openPage(name, store);
      Object.assign(store.stored, { 'post:A': post('A', { content: 'newer' }), 'post:B': post('B') });
      page.run('discardOrphanMedia = async () => {};');
      page.stub({ showImportModeChoice: async () => mode, showImportModal: async () => mode });
      page.context.file = file;
      const importFile = () => page.run('handleImportFile({ target: { files: [file] } })');
      await importFile();
      assert.match(page.messages().at(-1), /匯入失敗：disk full/);
      assert.deepEqual(Object.keys(store.stored), ['post:A', 'post:B']);
      store.failing = null;
      await importFile();
      const contents = Object.fromEntries(Object.entries(store.stored).map(([key, item]) => [key, item.content]));
      assert.deepEqual(contents, mode === 'merge' ? { 'post:A': 'newer', 'post:B': 'B', 'post:C': 'only in backup' } : { 'post:A': 'old backup', 'post:C': 'only in backup' });
      assert.equal(page.list().length, Object.keys(store.stored).length);
      assert.equal(page.run('filteredArticles').length, page.list().length);
    }
  }
});

test('an import that adds nothing still shows the stored posts, and brings back a post waiting to be deleted', async () => {
  for (const name of ['popup', 'dashboard']) {
    const store = createStore();
    store.failing = 'get';
    const page = await openPage(name, store);
    store.failing = null;
    store.stored['post:A'] = post('A');
    page.stub({ showImportModeChoice: async () => 'merge', showImportModal: async () => 'merge' });
    page.context.file = { name: 'posts.json', text: async () => JSON.stringify([post('A')]) };
    await page.run('handleImportFile({ target: { files: [file] } })');
    assert.equal(page.messages().at(-1), '所有項目都已存在，無需匯入');
    assert.deepEqual([...page.run('filteredArticles')].map(a => a.id), ['A']);
    if (name === 'dashboard') continue;
    page.run('discardOrphanMedia = async () => {}; deleteArticle("A");');
    page.context.file = { name: 'posts.json', text: async () => JSON.stringify([post('C')]) };
    await page.run('handleImportFile({ target: { files: [file] } })');
    assert.deepEqual([...page.run('allArticles')].map(a => a.content), ['C']);
    await page.undo.onExpire();
    assert.deepEqual(Object.keys(store.stored), ['post:C']);
    await store.local.set({ 'post:A': post('A') });
    await store.local.remove(['post:C']);
    page.run('deleteArticle("A");');
    page.context.file = { name: 'posts.json', text: async () => JSON.stringify([post('A')]) };
    await page.run('handleImportFile({ target: { files: [file] } })');
    await page.undo.onExpire();
    assert.deepEqual(Object.keys(store.stored), ['post:A']);
    assert.equal(page.list().length, 1);
  }
});

test('a dashboard undo that cannot be written can be tried again until it works or runs out', async () => {
  for (const remove of ['deleteArticle("A")', 'selectedArticleIds = new Set(["A"]); batchDeleteArticles()', 'clearAllArticles()']) {
    const store = createStore(post('A'), post('B'));
    const page = await openPage('dashboard', store);
    const cleaned = [];
    page.context.cleaned = cleaned;
    page.run('discardOrphanMedia = async (keys) => { cleaned.push(...keys); };');
    await page.run(remove);
    const left = page.list();
    store.failing = 'set';
    for (let attempt = 0; attempt < 2; attempt++) {
      const previous = page.undo;
      await previous.onUndo();
      assert.notEqual(page.undo, previous);
      assert.equal(page.messages().at(-1), '復原失敗，請再按一次復原：disk full');
      assert.deepEqual(page.list(), left);
    }
    store.failing = null;
    await page.undo.onUndo();
    assert.deepEqual(page.list(), ['A', 'B']);
    assert.deepEqual(Object.keys(store.stored).sort(), ['post:A', 'post:B']);
    assert.match(page.messages().at(-1), /^已復原/);
    assert.deepEqual(cleaned, []);
    await page.run('deleteArticle("A")');
    store.failing = 'set';
    await page.undo.onUndo();
    await page.undo.onExpire();
    assert.deepEqual(cleaned, ['post:A']);
  }
});

test('an update run keeps a post that is saved again before its turn', async () => {
  for (const laterResult of [null, { status: 'login-needed' }, activePost('')]) {
    const store = createStore(post('A', { savedAt: '2026-01-02T00:00:00.000Z' }), post('B', { content: 'old', tags: ['old'] }));
    const page = await openUpdatingDashboard(store, async (code) => {
      if (code === 'B') return laterResult;
      await store.local.set({ 'post:B': savedAgain('B') });
      return activePost('fresh');
    });
    await page.run('updateAllTimestamps()');
    assert.equal(store.stored['post:A'].content, 'fresh');
    assert.deepEqual(store.stored['post:B'], savedAgain('B'));
  }
});

test('an update run keeps a post that is saved again after its turn but before the write', async () => {
  const store = createStore(post('A', { savedAt: '2026-01-02T00:00:00.000Z', content: 'old', tags: ['old'] }), post('B'));
  const page = await openUpdatingDashboard(store, async (code) => {
    if (code === 'A') return { status: 'login-needed' };
    await store.local.set({ 'post:A': savedAgain('A') });
    return activePost('fresh');
  });
  await page.run('updateAllTimestamps()');
  assert.deepEqual(store.stored['post:A'], savedAgain('A'));
  assert.equal(store.stored['post:B'].content, 'fresh');
});

test('an update run keeps its result, or the newer text, when the same post is written elsewhere meanwhile', async () => {
  const written = post('A', { savedAt: '2026-01-02T00:00:00.000Z', content: 'from elsewhere', embeddable: true });
  for (const writeDuring of ['A', 'B']) {
    for (const [result, content] of [[activePost('fresh'), 'fresh'], [{ status: 'login-needed' }, 'from elsewhere'], [activePost(''), 'from elsewhere'], [null, 'from elsewhere']]) {
      const store = createStore(post('A', { savedAt: written.savedAt }), post('B'));
      const shown = {};
      const page = await openUpdatingDashboard(store, async (code) => {
        shown[code] = page.run('allArticles').find(a => a.id === 'A').content;
        if (code === writeDuring) await store.local.set({ 'post:A': written });
        page.run('allArticles.forEach(getArticleSearchText);');
        return code === 'A' ? result : activePost('fresh');
      });
      await page.run('updateAllTimestamps()');
      if (writeDuring === 'A') assert.equal(shown.B, content);
      assert.equal(store.stored['post:A'].content, content);
      assert.equal(store.stored['post:A'].embeddable, true);
      assert.equal(page.run('allArticles').find(a => a.id === 'A').content, content);
      assert.ok(page.run('getArticleSearchText(allArticles.find(a => a.id === "A"))').includes(content));
    }
  }
});

test('undo after an update run brings back a post deleted during the run with its fresh text', async () => {
  const store = createStore(post('A', { savedAt: '2026-01-02T00:00:00.000Z' }), post('B'));
  const page = await openUpdatingDashboard(store, async (code) => {
    if (code === 'A') await page.run('deleteArticle("B")');
    return activePost(`fresh ${code}`);
  });
  await page.run('updateAllTimestamps()');
  assert.deepEqual(Object.keys(store.stored), ['post:A']);
  await page.undo.onUndo();
  assert.equal(store.stored['post:B'].content, 'fresh B');
});

test('an update run stores whether a post is gone, hidden from visitors, or back', async () => {
  const store = createStore(post('A'), post('B', { status: 'expired', expiredAt: '2026-01-01T00:00:00.000Z' }), post('C', { status: 'expired', expiredAt: '2026-01-01T00:00:00.000Z' }));
  const results = { A: { status: 'expired', reason: 'deleted' }, B: { status: 'login-needed' }, C: activePost('fresh') };
  const page = await openUpdatingDashboard(store, async code => results[code]);
  await page.run('updateAllTimestamps()');
  assert.deepEqual(['A', 'B', 'C'].map(code => store.stored['post:' + code]).map(item => [item.status, item.expiredReason, !!item.expiredAt, !!item.timestampUpdatedAt]), [['expired', 'deleted', true, false], ['active', undefined, false, false], ['active', undefined, false, true]]);
  assert.match(page.messages().at(-1), /成功: 1, 失敗.失效: 2。其中 1 篇要在這個瀏覽器登入/);
});

test('an update run writes every post, does not bring back deleted ones, and skips the embed check when nothing was read', async () => {
  const codes = Array.from({ length: 45 }, (_, index) => `P${index}`);
  const store = createStore(...codes.map(code => post(code)));
  let shownFresh = 0;
  const page = await openUpdatingDashboard(store, async (code) => {
    if (code === 'P7') await store.local.remove(['post:P7', 'post:P30']);
    if (code === 'P25') await store.local.set({ 'post:P0': post('P0', { content: 'fresh elsewhere' }) });
    shownFresh = page.run('allArticles').filter(item => item.content.startsWith('fresh')).length;
    return code === 'P3' ? null : activePost(`fresh ${code}`);
  });
  await page.run('updateAllTimestamps()');
  assert.equal(Object.keys(store.stored).length, 43);
  assert.equal(Object.values(store.stored).filter(item => item.content.startsWith('fresh')).length, 42);
  assert.equal(shownFresh, 41);
  assert.equal(store.stored['post:P0'].content, 'fresh elsewhere');
  assert.equal(store.stored['post:P3'].content, 'P3');
  assert.equal(store.stored['post:P3'].status, undefined);
  assert.equal(page.embedChecks.includes('P3'), false);
  assert.equal(page.embedChecks.length, 44);
  assert.match(page.messages().at(-1), /資料更新完成！成功: 44, 失敗\/失效: 1/);
});

test('a failed write at the end of an update is not followed by a success message', async () => {
  const store = createStore(post('A'), post('B'));
  const page = await openUpdatingDashboard(store, async () => activePost('fresh'));
  store.failing = 'set';
  await page.run('updateAllTimestamps()');
  assert.deepEqual(page.toasts.map(toast => toast.type), ['error']);
  assert.match(page.toasts[0].message, /寫入更新結果失敗/);
  assert.equal(store.stored['post:A'].content, 'A');
  assert.deepEqual([...page.run('allArticles')].map(a => a.content).sort(), ['A', 'B']);
});

test('posts stored with a repeated or missing id are repaired, and each keeps its own update and delete', async () => {
  const store = createStore();
  Object.assign(store.stored, {
    'post:A': post('A', { id: '1' }), 'post:B': post('B', { id: '1' }), 'post:C': post('C', { id: undefined }), 'post:D': post('D', { id: undefined }),
    'post:id:x': { id: 'x', content: 'no link', tags: [], savedAt: '2026-01-01T00:00:00.000Z' },
    'post:id:1': { id: '1', content: 'note', tags: [], savedAt: '2026-01-01T00:00:00.000Z' }
  });
  const page = await openUpdatingDashboard(store, async code => activePost(`fresh ${code}`));
  assert.equal(new Set(page.list()).size, 6);
  assert.equal(store.stored['post:id:x'].id, 'x');
  await page.run('updateAllTimestamps()');
  for (const code of ['A', 'B', 'C', 'D']) assert.equal(store.stored[`post:${code}`].content, `fresh ${code}`);
  assert.equal(store.stored['post:id:1'].content, 'note');
  await page.run('deleteArticle(allArticles.find(a => a.postLink?.endsWith("/B")).id)');
  assert.deepEqual(Object.keys(store.stored).sort(), ['post:A', 'post:C', 'post:D', 'post:id:1', 'post:id:x']);
});

test('clearing or overwriting the list stops a running update', async () => {
  const backup = { files: [{ name: 'a.json', text: async () => JSON.stringify([post('A', { content: 'backup' })]) }], value: '' };
  for (const [action, left] of [['clearAllArticles()', []], ['handleImportFile({ target: backup })', ['backup']]]) {
    const visited = [];
    const store = createStore(post('A'), post('B'), post('C'));
    const page = await openUpdatingDashboard(store, async (code) => {
      visited.push(code);
      if (visited.length === 1) await page.run(action);
      return activePost(`fresh ${code}`);
    });
    page.stub({ showImportModal: async () => 'overwrite' });
    page.context.backup = backup;
    await page.run('updateAllTimestamps()');
    assert.equal(visited.length, 1);
    assert.match(page.messages().at(-1), /更新已中途停止/);
    assert.deepEqual(Object.values(store.stored).map(a => a.content), left);
  }
});

test('clearing the list in the popup stops a running update', async () => {
  const visited = [];
  const store = createStore(post('A'), post('B'), post('C'));
  const popup = await openPage('popup', store);
  popup.stub({ discardOrphanMedia: async () => {} });
  const page = await openUpdatingDashboard(store, async (code) => {
    visited.push(code);
    await popup.run('clearAllArticles()');
    await popup.undo.onExpire();
    return activePost(`fresh ${code}`);
  });
  await page.run('updateAllTimestamps()');
  assert.equal(visited.length, 1);
  assert.match(page.messages().at(-1), /更新已中途停止/);
});

test('an update keeps what was ticked while it ran, and unticks only a batch it was started with', async () => {
  const store = createStore(post('A'), post('B'), post('C'));
  const page = await openUpdatingDashboard(store, async () => {
    page.run('selectedArticleIds.add("C");');
    return activePost('fresh');
  });
  await page.run('updateAllTimestamps()');
  assert.deepEqual([...page.run('selectedArticleIds')], ['C']);
  page.run('selectedArticleIds = new Set(["A", "B"]);');
  await page.run('updateAllTimestamps()');
  assert.deepEqual([...page.run('selectedArticleIds')], ['C']);
});

function createFakeFolder(name, disk, prefix = '') {
  return {
    name,
    getDirectoryHandle: async (child) => {
      disk.folders.push(prefix + child);
      return createFakeFolder(child, disk, `${prefix}${child}/`);
    },
    getFileHandle: async (file, { create = false } = {}) => {
      const key = prefix + file;
      if (!(key in disk.files)) {
        if (!create) throw Object.assign(new Error('not found'), { name: 'NotFoundError' });
        disk.files[key] = '';
      }
      let pending = null;
      return {
        getFile: async () => ({ size: disk.files[key].size ?? disk.files[key].length, text: async () => disk.files[key] }),
        createWritable: async () => ({
          write: async (content) => {
            if (content.unreadable) throw new Error('could not be read');
            pending = content;
          },
          close: async () => {
            disk.files[key] = pending;
            disk.written.push(key);
          }
        })
      };
    },
    removeEntry: async (file) => { delete disk.files[prefix + file]; }
  };
}

const EXPORT_FOLDER = 'Threadkeep-20261227-154617';
const mediaFile = (position, fields = {}, type = 'image/jpeg') => ({ position, type: type.split('/')[0], blob: { type, size: 100 + position, ...fields } });

async function openExportingDashboard(media, ...posts) {
  const page = await openPage('dashboard', createStore(...posts));
  const disk = { files: {}, folders: [], written: [] };
  page.context.media = media;
  page.run('getMediaPostKeys = async () => Object.keys(media); getPostMedia = async key => media[key] ?? [];');
  page.exportTo = async (name, ids) => {
    disk.written = [];
    disk.folders = [];
    page.context.window.showDirectoryPicker = async () => createFakeFolder(name, disk);
    page.context.ids = ids;
    await page.run('exportMediaFolder(allArticles.filter(a => !ids || ids.includes(a.id)).sort((a, b) => a.id.localeCompare(b.id)))');
    return page.messages().at(-1);
  };
  page.disk = disk;
  page.exported = () => Object.fromEntries(JSON.parse(disk.files['posts.json']).map(item => [item.postLink.split('/').pop(), item.media]));
  return page;
}

test('a folder export makes a new dated folder, skips an unreadable file, keeps the numbering, and reports it', async () => {
  const page = await openExportingDashboard({ 'post:X1': [mediaFile(0), mediaFile(1, { unreadable: true }), mediaFile(2)], 'post:X2': [mediaFile(0)] }, post('X1'), post('X2'));
  for (const name of ['文件', 'Threadkeep', `${EXPORT_FOLDER}-copy`]) {
    page.disk.files = {};
    const message = await page.exportTo(name);
    const [folder] = page.disk.folders;
    assert.match(folder, /^Threadkeep-\d{8}-\d{6}$/);
    assert.deepEqual(Object.keys(page.disk.files), ['media/a_X1_1.jpg', 'media/a_X1_3.jpg', 'media/a_X2_1.jpg', 'posts.json'].map(file => `${folder}/${file}`));
    assert.deepEqual(JSON.parse(page.disk.files[`${folder}/posts.json`]).map(item => item.media), [['media/a_X1_1.jpg', 'media/a_X1_3.jpg'], ['media/a_X2_1.jpg']]);
    assert.equal(message, `已匯出 2 篇貼文、3 個圖片和影片到「${folder}」資料夾，另有 1 個檔案讀取或寫入失敗，沒有匯出`);
  }
});

test('choosing an earlier export folder writes only what is missing or different', async () => {
  const media = { 'post:X1': [mediaFile(0), mediaFile(1)] };
  const page = await openExportingDashboard(media, post('X1'));
  assert.equal(await page.exportTo(EXPORT_FOLDER), `已更新「${EXPORT_FOLDER}」：共 1 篇貼文，新寫入 2 個圖片和影片，0 個沒有變動`);
  assert.deepEqual(page.disk.folders, ['media']);
  assert.equal(await page.exportTo(EXPORT_FOLDER), `已更新「${EXPORT_FOLDER}」：共 1 篇貼文，新寫入 0 個圖片和影片，2 個沒有變動`);
  assert.deepEqual(page.disk.written, ['posts.json']);
  media['post:X2'] = [mediaFile(0)];
  media['post:X1'][1] = mediaFile(1, { size: 999 });
  page.context.added = post('X2');
  page.run('allArticles = [...allArticles, added];');
  assert.equal(await page.exportTo(EXPORT_FOLDER), `已更新「${EXPORT_FOLDER}」：共 2 篇貼文，新寫入 2 個圖片和影片，1 個沒有變動`);
  assert.deepEqual(page.disk.written, ['media/a_X1_2-999.jpg', 'media/a_X2_1.jpg', 'posts.json']);
});

test('updating an export folder replaces the exported posts, keeps the others, and can still be imported', async () => {
  const noCode = [post('N1', { postLink: '', content: '沒有連結 1' }), post('N2', { postLink: '', content: '沒有連結 2' })];
  const page = await openExportingDashboard({ 'post:X1': [mediaFile(0)], 'post:X2': [mediaFile(0)] }, post('X1'), post('X2'));
  page.context.noCode = noCode;
  page.run('allArticles = [...allArticles, ...noCode];');
  await page.exportTo(EXPORT_FOLDER);
  page.run('allArticles = allArticles.filter(a => a.id !== "X2").map(a => a.id === "X1" ? { ...a, content: "新內文" } : a);');
  await page.exportTo(EXPORT_FOLDER, ['N1', 'X1']);
  assert.equal(JSON.parse(page.disk.files['posts.json']).length, 4);
  await page.exportTo(EXPORT_FOLDER);
  const records = JSON.parse(page.disk.files['posts.json']);
  assert.deepEqual(records.map(item => item.content).sort(), ['X2', '新內文', '沒有連結 1', '沒有連結 2'].sort());
  assert.deepEqual(page.exported().X2, ['media/a_X2_1.jpg']);
  assert.ok('media/a_X2_1.jpg' in page.disk.files);
  const imported = await page.run('readImportFile')({ name: 'posts.json', text: async () => page.disk.files['posts.json'] });
  assert.equal(imported.length, 4);
});

test('a different file with the same number is written next to the exported one, and both stay listed', async () => {
  const media = { 'post:X1': [mediaFile(0, { size: 9000 }, 'video/mp4'), mediaFile(1)] };
  const page = await openExportingDashboard(media, post('X1'));
  await page.exportTo(EXPORT_FOLDER);
  media['post:X1'] = [mediaFile(0, { size: 3000 }, 'video/mp4')];
  await page.exportTo(EXPORT_FOLDER);
  assert.equal(page.disk.files['media/a_X1_1.mp4'].size, 9000);
  assert.deepEqual(page.exported().X1, ['media/a_X1_1-3000.mp4', 'media/a_X1_1.mp4', 'media/a_X1_2.jpg']);
  await page.exportTo(EXPORT_FOLDER);
  assert.deepEqual(page.disk.written, ['posts.json']);
  media['post:X1'] = [mediaFile(0)];
  await page.exportTo(EXPORT_FOLDER);
  assert.ok(page.exported().X1.includes('media/a_X1_1.mp4') && page.exported().X1.includes('media/a_X1_1.jpg'));
});

test('an author name that Windows reserves does not block the export', async () => {
  const page = await openExportingDashboard({ 'post:X1': [mediaFile(0)] }, post('X1', { author: 'con.artist' }));
  await page.exportTo(EXPORT_FOLDER);
  assert.deepEqual(page.exported().X1, ['media/con_artist_X1_1.jpg']);
});

test('files deleted in Threadkeep stay in the export folder and in its list, with stable numbers', async () => {
  const media = { 'post:X1': [mediaFile(0, {}, 'video/mp4'), mediaFile(1), mediaFile(2, {}, 'video/mp4'), mediaFile(3)], 'post:X2': [mediaFile(0, {}, 'video/mp4')] };
  const page = await openExportingDashboard(media, post('X1'), post('X2'));
  await page.exportTo(EXPORT_FOLDER);
  const before = { files: Object.keys(page.disk.files), exported: page.exported() };
  for (const key of Object.keys(media)) media[key] = media[key].filter(file => file.type !== 'video');
  await page.exportTo(EXPORT_FOLDER);
  assert.deepEqual(page.disk.written, ['posts.json']);
  assert.deepEqual({ files: Object.keys(page.disk.files), exported: page.exported() }, before);
  assert.deepEqual(before.exported.X1, ['media/a_X1_1.mp4', 'media/a_X1_2.jpg', 'media/a_X1_3.mp4', 'media/a_X1_4.jpg']);
});

test('a failed write leaves the older file in the export folder and in its list', async () => {
  const media = { 'post:X1': [mediaFile(0), mediaFile(1)] };
  const page = await openExportingDashboard(media, post('X1'));
  await page.exportTo(EXPORT_FOLDER);
  const older = page.disk.files['media/a_X1_1.jpg'];
  media['post:X1'] = [mediaFile(0, { size: 5, unreadable: true }), mediaFile(1), mediaFile(2, { unreadable: true })];
  assert.match(await page.exportTo(EXPORT_FOLDER), /新寫入 0 個圖片和影片，1 個沒有變動，另有 2 個檔案/);
  assert.equal(page.disk.files['media/a_X1_1.jpg'], older);
  assert.equal('media/a_X1_3.jpg' in page.disk.files, false);
  assert.deepEqual(page.exported().X1, ['media/a_X1_1.jpg', 'media/a_X1_2.jpg']);
});

test('a post whose files cannot be read, or without an author, does not stop the export, and an export without any file is an error', async () => {
  const page = await openExportingDashboard({ 'post:X1': [mediaFile(0)], 'post:X2': [mediaFile(0)] }, post('X1'), post('X2', { author: undefined }));
  await page.exportTo(EXPORT_FOLDER);
  page.run('const readMedia = getPostMedia; getPostMedia = async (key) => { if (failingKeys.includes(key)) throw new Error("read failed"); return readMedia(key); };');
  page.context.failingKeys = ['post:X1'];
  assert.match(await page.exportTo(EXPORT_FOLDER), /共 2 篇貼文，新寫入 0 個圖片和影片，1 個沒有變動，另有 1 個檔案/);
  assert.deepEqual(page.exported(), { X1: ['media/a_X1_1.jpg'], X2: ['media/_X2_1.jpg'] });
  assert.equal(page.toasts.at(-1).type, undefined);
  page.context.failingKeys = ['post:X1', 'post:X2'];
  await page.exportTo(EXPORT_FOLDER);
  assert.equal(page.toasts.at(-1).type, 'error');
});

test('an older file that cannot be checked is never removed from the export folder', async () => {
  const page = await openExportingDashboard({ 'post:X1': [mediaFile(0)] }, post('X1'));
  await page.exportTo(EXPORT_FOLDER);
  Object.defineProperty(page.disk.files['media/a_X1_1.jpg'], 'size', { get() { throw new Error('locked'); } });
  const { files } = page.disk;
  await page.exportTo(EXPORT_FOLDER);
  assert.ok('media/a_X1_1.jpg' in files);
});

test('an unreadable posts.json stops an update before anything is written, a missing one does not', async () => {
  const page = await openExportingDashboard({ 'post:X1': [mediaFile(0)] }, post('X1'));
  for (const content of ['[{"postLink":', '{"savedArticles":[]}', 'null', '[null]']) {
    page.disk.files = { 'posts.json': content };
    assert.match(await page.exportTo(EXPORT_FOLDER), /匯出失敗：資料夾裡的 posts\.json 讀不出貼文，所以沒有寫入任何檔案/);
    assert.deepEqual([page.disk.files, page.disk.folders, page.disk.written], [{ 'posts.json': content }, [], []]);
  }
  for (const files of [{ 'media/a_X1_1.jpg': { size: 100 } }, { 'media/a_X1_1.jpg': { size: 100 }, 'posts.json': '' }]) {
    page.disk.files = files;
    assert.match(await page.exportTo(EXPORT_FOLDER), /共 1 篇貼文，新寫入 0 個圖片和影片，1 個沒有變動/);
    assert.deepEqual(page.exported(), { X1: ['media/a_X1_1.jpg'] });
  }
});

test('orphan cleanup keeps the files of a post that is saved again while it runs', async () => {
  const store = createStore();
  const { context, run } = await openPage('dashboard', store);
  const ranges = [];
  context.IDBKeyRange = { bound: (...range) => range };
  context.fakeStore = { delete: (range) => { ranges.push(range[0][0]); store.stored['post:BACK'] = post('BACK'); } };
  run('runMediaTransaction = (mode, work) => work(fakeStore); waitForRequest = async value => value;');
  await run('discardOrphanMedia')(['post:GONE', 'post:BACK']);
  assert.deepEqual(ranges, ['post:GONE']);
});
