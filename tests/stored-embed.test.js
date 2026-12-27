const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const readSource = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const writes = [];
const chrome = { storage: { local: { set: async (updates) => { writes.push(Object.keys(updates)); } } } };
const context = vm.createContext({ URL, Intl, chrome, console: { log() {}, warn() {} } });
vm.runInContext(readSource('src/shared/article-store.js'), context, { filename: 'src/shared/article-store.js' });
const buildThreadsEmbedCode = vm.runInContext('buildThreadsEmbedCode', context);
const rebuildStoredEmbedCodes = vm.runInContext('rebuildStoredEmbedCodes', context);

const postLink = 'https://www.threads.com/@someone/post/ABC123';
const official = buildThreadsEmbedCode(postLink);
const crafted = `<blockquote class="text-post-media" data-text-post-permalink="${postLink}"><a href="javascript&colon;alert(1)">在 Threads 查看</a></blockquote>`;

test('refuses to build embed code from a link outside Threads', () => {
  assert.ok(official.startsWith('<blockquote data-theme="auto" class="text-post-media" '));
  assert.match(official, /data-text-post-permalink="https:\/\/www\.threads\.com\/@someone\/post\/ABC123"/);
  for (const link of ['', 'javascript:alert(1)', 'https://evil.example/@x/post/A', 'http://www.threads.com/@x/post/A', `${postLink}\n`, `\n${postLink}`, `${postLink}\r`, `${postLink} `]) {
    assert.equal(buildThreadsEmbedCode(link), '');
  }
});

test('rebuilds stored embed code from the post link when the page opens', async () => {
  writes.length = 0;
  const records = await rebuildStoredEmbedCodes({
    'post:ABC123': { id: 'a', postLink, embedCode: crafted },
    'post:id:b': { id: 'b', postLink: 'javascript:alert(1)', embedCode: official },
    'post:id:c': { id: 'c', postLink: '', embedCode: crafted },
    'post:id:d': { id: 'd', postLink: 'javascript:alert(1)', embedCode: '' },
    'post:OK1': { id: 'e', postLink: 'https://www.threads.com/@someone/post/OK1', embedCode: buildThreadsEmbedCode('https://www.threads.com/@someone/post/OK1') }
  });
  assert.equal(records['post:ABC123'].embedCode, official);
  assert.equal(records['post:id:b'].embedCode, '');
  assert.equal(records['post:id:c'].embedCode, '');
  assert.equal(records['post:id:d'].embedCode, '');
  assert.deepEqual([...writes[0]].sort(), ['post:ABC123', 'post:id:b', 'post:id:c']);
});

test('writes nothing when every stored embed code is already the official one', async () => {
  writes.length = 0;
  await rebuildStoredEmbedCodes({ 'post:ABC123': { id: 'a', postLink, embedCode: official } });
  assert.equal(writes.length, 0);
});

test('loads the storage helpers, sound and content script in one scope without name clashes', () => {
  const shared = vm.createContext({});
  for (const file of ['src/shared/article-store.js', 'src/shared/sound.js', 'src/content/content.js']) {
    vm.runInContext(readSource(file), shared, { filename: file });
  }
  assert.equal(typeof vm.runInContext('buildThreadsEmbedCode', shared), 'function');
});
