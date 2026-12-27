const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

function splitSelector(selector, separator) {
  const parts = [''];
  let depth = 0;
  for (const char of selector) {
    if ('(['.includes(char)) depth++;
    if (')]'.includes(char)) depth--;
    if (char === separator && depth === 0) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts.map(part => part.trim()).filter(Boolean);
}

function matchesCompound(element, compound) {
  let rest = compound;
  while (rest) {
    const part = rest.match(/^(?:[a-z][\w-]*|\.[\w-]+|\[([\w-]+)(?:(\*?)="([^"]*)")?\]|:(has|not)\(((?:\[[^\]]*\]|[^()])*)\))/i);
    if (!part) throw new Error(`測試用的 DOM 不支援選擇器：${compound}`);
    const [token, name, partial, value, pseudo, inner] = part;
    const actual = name === undefined ? null : element.getAttribute(name);
    const isMatch = name !== undefined
      ? actual !== null && (value === undefined || (partial ? actual.includes(value) : actual === value))
      : pseudo === 'has' ? element.querySelectorAll(inner).length > 0
        : pseudo === 'not' ? !element.matches(inner)
          : token[0] === '.' ? (element.getAttribute('class') || '').split(' ').includes(token.slice(1))
            : element.tag === token;
    if (!isMatch) return false;
    rest = rest.slice(token.length);
  }
  return true;
}

class FakeElement {
  constructor(tag, attributes, children) {
    Object.assign(this, { tag, attributes, children, parentElement: null, dataset: {}, value: attributes.value });
    children.filter(child => child instanceof FakeElement).forEach((child) => { child.parentElement = this; });
  }
  get textContent() { return this.children.map(child => (typeof child === 'string' ? child : child.textContent)).join(''); }
  set textContent(value) { this.children = [value]; }
  get href() { return new URL(this.getAttribute('href'), 'https://www.threads.com').href; }
  getAttribute(name) { return this.attributes[name] ?? null; }
  matches(selector) {
    return splitSelector(selector, ',').some((option) => {
      const compounds = splitSelector(option, ' ');
      if (!matchesCompound(this, compounds.pop())) return false;
      let ancestor = this.parentElement;
      while (compounds.length > 0 && ancestor) {
        if (matchesCompound(ancestor, compounds.at(-1))) compounds.pop();
        ancestor = ancestor.parentElement;
      }
      return compounds.length === 0;
    });
  }
  closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; }
  descendants() { return this.children.flatMap(child => (typeof child === 'string' ? [] : [child, ...child.descendants()])); }
  querySelectorAll(selector) { return this.descendants().filter(element => element.matches(selector)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  contains(other) { return other === this || this.descendants().includes(other); }
  compareDocumentPosition(other) {
    let root = this;
    while (root.parentElement) root = root.parentElement;
    const order = root.descendants();
    return order.indexOf(other) > order.indexOf(this) ? 4 : 2;
  }
  cloneNode() {
    return new FakeElement(this.tag, this.attributes, this.children.map(child => (typeof child === 'string' ? child : child.cloneNode())));
  }
  append(child) {
    child.parentElement = this;
    this.children.push(child);
  }
  remove() { this.parentElement.children.splice(this.parentElement.children.indexOf(this), 1); }
}

const el = (tag, attributes = {}, ...children) => new FakeElement(tag, attributes, children);
const text = (...children) => el('span', { class: 'x1lliihq xo1l8bm', dir: 'auto' }, ...children);
const paragraphs = content => el('div', { class: 'x1a6qonq' }, ...content.split('\n\n').map(part => el('div', { class: 'xat24cr' }, text(part))));
const mention = account => el('a', { href: `/@${account}`, role: 'link' }, `@${account}`);
const tagLink = tag => el('a', { href: `/search?q=${encodeURIComponent(tag)}&serp_type=tags` }, `#${tag}`);
const photo = () => el('picture', {}, el('img', { src: 'https://cdninstagram.com/1.jpg' }));
const POST_TIME = '2026-05-19T04:05:19.000Z';
const post = (account, id, ...children) => el('div', { 'data-pressable-container': 'true' },
  el('a', { href: `/@${account}`, role: 'link' }, el('span', { dir: 'auto', class: 'xo1l8bm' }, account)),
  el('a', { href: `/@${account}/post/${id}`, role: 'link' }, el('time', { datetime: POST_TIME, title: '2026年5月19日' }, '2天')),
  ...children);
const actionRow = () => el('div', {}, ...Array.from({ length: 5 }, () => el('div', {}, el('div', { role: 'button' }, el('svg')))));
const quotedPost = () => post('other', 'QQQ',
  el('a', { href: '/@other/post/QQQ', role: 'link' }, text('我覺得貓比狗好 ', tagLink('貓派'))), actionRow());
const embedDialog = (account, id) => el('div', { role: 'dialog' }, el('textarea', {
  readonly: '',
  value: `<blockquote class="text-post-media" data-text-post-permalink="https://www.threads.com/@${account}/post/${id}"></blockquote>`
}));

function openPage({ summary = '', stored = {}, pathname = '/', originalText } = {}, ...children) {
  const messages = [];
  const document = el('html', {}, el('meta', { property: 'og:description', content: summary }), ...children);
  const window = { location: { pathname } };
  const context = vm.createContext({
    URL, document, location: window.location, Node: { DOCUMENT_POSITION_FOLLOWING: 4 },
    console: { log() {}, info() {}, warn() {}, error() {} },
    notify: message => messages.push(message),
    chrome: {
      runtime: { id: 'threadkeep', sendMessage: async ({ type }) => (type === 'read-original-text' ? { text: originalText } : { total: 0, failed: 0 }) },
      storage: {
        local: {
          get: async keys => Object.fromEntries(keys.filter(key => key in stored).map(key => [key, stored[key]])),
          set: async (items) => { Object.assign(stored, JSON.parse(JSON.stringify(items))); }
        }
      }
    }
  });
  vm.runInContext(source('src/shared/article-store.js'), context);
  vm.runInContext(source('src/content/content.js'), context);
  context.window = window;
  vm.runInContext(`
    migrateLegacyArticles = async () => {};
    recordEmbeddable = async () => {};
    showNotification = message => notify(message);
  `, context);
  const useButtonStubs = () => {
    context.stubButton = (postLink) => {
      const button = el('button', { class: 'threads-save-button' });
      Object.assign(button.dataset, { postLink, storageKey: postLink });
      return button;
    };
    vm.runInContext('createSaveButton = stubButton;', context);
  };
  return { stored, messages, useButtonStubs, call: (name, ...args) => vm.runInContext(name, context)(...args) };
}

const read = (...children) => {
  const element = post('me', 'ID1', ...children);
  const page = openPage({}, element);
  const content = page.call('extractPostContent', element);
  return { content, tags: [...page.call('extractTags', content, element)] };
};

test('saves a photo-only post from the embed dialog without the page summary', async () => {
  const page = openPage(
    { summary: '台南牛肉湯推薦 #台南', pathname: '/@alice/post/AAA' },
    post('alice', 'AAA', text('台南牛肉湯推薦 ', tagLink('台南'))),
    post('bob', 'BBB', photo()),
    embedDialog('bob', 'BBB')
  );
  await page.call('processOpenEmbedDialogs');
  const article = page.stored['post:BBB'];
  assert.equal(article.content, '');
  assert.deepEqual(article.tags, []);
  assert.equal(article.author, 'bob');
  assert.equal(article.timestamp, POST_TIME);
  assert.equal(article.embedCode, page.call('buildThreadsEmbedCode', 'https://www.threads.com/@bob/post/BBB'));
  assert.deepEqual(page.messages, ['內嵌程式碼已儲存']);
});

test('saves the real link when the embed code escapes it', async () => {
  const link = "https://www.threads.com/@bob/post/BBB?xmt=1&slof=1&x='&lt;";
  const escaped = "https://www.threads.com/@bob/post/BBB?xmt=1&amp;slof=1&amp;x=&#039;&amp;lt;";
  for (const value of [`<blockquote data-text-post-permalink="${escaped}"></blockquote>`, `<blockquote><a href="${escaped}">Threads</a></blockquote>`]) {
    const dialog = el('div', { role: 'dialog' }, el('textarea', { readonly: '', value }));
    const page = openPage({}, post('bob', 'BBB', text('台南牛肉湯')), dialog);
    await page.call('processOpenEmbedDialogs');
    const article = page.stored['post:BBB'];
    assert.equal(article.postLink, link);
    assert.equal(article.embedCode, page.call('buildThreadsEmbedCode', link));
    assert.equal(article.content, '台南牛肉湯');
  }
});

test('reads the requested post, not another post that links to it', async () => {
  const link = () => el('a', { href: '/@bob/post/BBB' }, 'threads.com/@bob/post/BBB');
  const linking = () => post('carol', 'CCC', text('推薦這篇 ', link(), ' ', tagLink('轉貼')));
  for (const [posts, content, tags] of [
    [[linking(), post('bob', 'BBB', text('台南牛肉湯 ', tagLink('台南')))], '台南牛肉湯 #台南', ['台南']],
    [[linking()], '', []]
  ]) {
    const page = openPage({}, ...posts, embedDialog('bob', 'BBB'));
    await page.call('processOpenEmbedDialogs');
    assert.equal(page.stored['post:BBB'].content, content);
    assert.deepEqual(page.stored['post:BBB'].tags, tags);
  }
});

test('takes the author from the link when the embed dialog is used', async () => {
  const page = openPage(
    {},
    post('tainan_review', 'CCC', text('跟 ', mention('chef_wang'), ' 聊了一小時')),
    embedDialog('tainan_review', 'CCC')
  );
  await page.call('processOpenEmbedDialogs');
  assert.equal(page.stored['post:CCC'].author, 'tainan_review');
  assert.equal(page.stored['post:CCC'].content, '跟 @chef_wang 聊了一小時');
});

test('keeps the saved text and tags when saving again reads no text', async () => {
  const saved = { postLink: 'https://www.threads.com/@bob/post/BBB', content: '155/58 #日常', tags: ['日常'] };
  for (const save of [(page, element) => page.call('savePost', element), page => page.call('processOpenEmbedDialogs')]) {
    const element = post('bob', 'BBB', text('155/58'));
    const page = openPage({ stored: { 'post:BBB': saved } }, element, embedDialog('bob', 'BBB'));
    await save(page, element);
    assert.equal(page.stored['post:BBB'].content, '155/58 #日常');
    assert.deepEqual(page.stored['post:BBB'].tags, ['日常']);
    assert.equal(page.stored['post:BBB'].timestamp, POST_TIME);
  }
});

test('saves the original text instead of the translation on the page', async () => {
  const translated = () => post('mosseri', 'BBB', text('快速澄清：沒有黑名單 ', el('div', { role: 'button' }, '查看原文')));
  const original = 'Quick mythbust: no secret list https://example.com/full #myth';
  const element = translated();
  const page = openPage({ originalText: `${original}\n` }, element);
  await page.call('savePost', element);
  assert.equal(page.stored['post:BBB'].content, original);
  assert.deepEqual(page.stored['post:BBB'].tags, ['myth']);
  const dialogPage = openPage({ originalText: original }, translated(), embedDialog('mosseri', 'BBB'));
  await dialogPage.call('processOpenEmbedDialogs');
  assert.equal(dialogPage.stored['post:BBB'].content, original);
});

test('clears wrong saved text only when the page data confirms that the post has no text', async () => {
  for (const [originalText, content, tags] of [['', '', []], [null, '上一頁別篇貼文 #台南', ['台南']]]) {
    const saved = { postLink: 'https://www.threads.com/@bob/post/BBB', content: '上一頁別篇貼文 #台南', tags: ['台南'] };
    const element = post('bob', 'BBB', photo());
    const page = openPage({ stored: { 'post:BBB': saved }, originalText }, element);
    await page.call('savePost', element);
    assert.equal(page.stored['post:BBB'].content, content);
    assert.deepEqual(page.stored['post:BBB'].tags, tags);
  }
});

test('takes a click for the embed menu item only outside posts and links to posts', () => {
  const isTrigger = element => openPage().call('isEmbedTriggerElement', element);
  const label = '取得內嵌程式碼';
  assert.equal(isTrigger(el('div', { role: 'menuitem' }, label)), true);
  assert.equal(isTrigger(el('div', { role: 'region', tabindex: '0' }, post('bob', 'BBB', text(`教你${label}`)))), false);
  const link = el('a', { href: '/@bob/post/BBB', tabindex: '0' }, text('How to get embed code'));
  post('me', 'ID1', link);
  assert.equal(isTrigger(link), false);
  assert.equal(isTrigger(el('div', { contenteditable: 'true', tabindex: '0' }, label)), false);
});

test('adds the topic tag of a saved post that has text but no tags', async () => {
  const saved = { postLink: 'https://www.threads.com/@bob/post/BBB', content: '舊內文' };
  const element = post('bob', 'BBB', tagLink('貓派'), photo());
  const page = openPage({ stored: { 'post:BBB': saved } }, element);
  await page.call('savePost', element);
  assert.equal(page.stored['post:BBB'].content, '舊內文');
  assert.deepEqual(page.stored['post:BBB'].tags, ['貓派']);
});

test('keeps the saved original text when a later save can only read the translation', async () => {
  const saved = { postLink: 'https://www.threads.com/@bob/post/BBB', content: 'Quick mythbust #myth', tags: ['myth'] };
  const element = post('bob', 'BBB', text('快速澄清'));
  const page = openPage({ stored: { 'post:BBB': saved } }, element);
  await page.call('savePost', element);
  assert.equal(page.stored['post:BBB'].content, saved.content);
  assert.deepEqual(page.stored['post:BBB'].tags, saved.tags);
});

test('replaces the saved text and tags when saving again reads text', async () => {
  const saved = { postLink: 'https://www.threads.com/@bob/post/BBB', content: '舊內文 #舊', tags: ['舊'] };
  const element = post('bob', 'BBB', text('新內文 ', tagLink('新')));
  const page = openPage({ stored: { 'post:BBB': saved }, originalText: '新內文 #新' }, element);
  await page.call('savePost', element);
  assert.equal(page.stored['post:BBB'].content, '新內文 #新');
  assert.deepEqual(page.stored['post:BBB'].tags, ['新']);
});

test('leaves the text and tags of a quoted post out', () => {
  const unlinked = () => post('other', 'QQQ', text('我覺得貓比狗好 ', tagLink('貓派')));
  for (const quoted of [quotedPost, unlinked]) {
    assert.deepEqual(read(text('完全不同意這種說法 ', tagLink('我的')), quoted()), { content: '完全不同意這種說法 #我的', tags: ['我的'] });
    assert.deepEqual(read(quoted()), { content: '', tags: [] });
  }
});

test('reads the text of a quoted post when that post itself is saved', () => {
  const quoted = quotedPost();
  const page = openPage({}, post('me', 'ID1', text('引用'), quoted, actionRow()));
  assert.equal(page.call('extractPostContent', quoted), '我覺得貓比狗好 #貓派');
});

test('puts one save button on the post and one on the post it quotes', async () => {
  const quoted = quotedPost();
  const outerRow = actionRow();
  const outer = post('me', 'ID1', text('引用'), quoted, outerRow);
  const page = openPage({}, outer);
  page.useButtonStubs();
  for (let scan = 0; scan < 2; scan++) await page.call('addSaveButtons');
  const buttons = outer.querySelectorAll('.threads-save-button');
  assert.deepEqual(buttons.map(button => button.dataset.postLink), ['https://www.threads.com/@other/post/QQQ', 'https://www.threads.com/@me/post/ID1']);
  assert.equal(buttons[1].parentElement, outerRow);
  outerRow.children.pop();
  await page.call('addSaveButtons');
  assert.equal(outerRow.querySelectorAll('.threads-save-button').length, 1);
});

test('keeps text that links to another Threads post', () => {
  const link = el('a', { href: 'https://www.threads.com/@me/post/PREV' }, el('span', { dir: 'auto', class: 'xo1l8bm' }, 'threads.com/@me/post/PREV'));
  assert.deepEqual(read(text('上集在這裡 ', link, ' 這次講第二家店 #台南')), {
    content: '上集在這裡 threads.com/@me/post/PREV 這次講第二家店 #台南', tags: ['台南']
  });
});

test('leaves the text of a link preview card out', () => {
  const outgoing = 'https://l.threads.com/?u=https%3A%2F%2Fmrf.lu%2FGtH61&e=AT0x';
  const card = el('a', { href: outgoing }, el('div', {}, text('engadget.com')), el('div', {}, text('Wrong PC upgrades - Engadget')));
  assert.equal(read(text('升級電腦前先看 ', el('a', { href: outgoing }, 'mrf.lu/GtH61')), card).content, '升級電腦前先看 mrf.lu/GtH61');
  assert.equal(read(card).content, '');
});

test('saves the full address of a link that the page shows shortened', () => {
  const link = (href, label) => el('a', { href }, el('span', { dir: 'auto' }, label));
  const full = 'https://archive.org/details/culhebrewmss?tab=collection&sort=-#top';
  for (const [href, label, saved] of [
    [`https://l.threads.com/?u=${encodeURIComponent(full)}&e=AT0x`, 'archive.org/detai…', full],
    ['https://www.instagram.com/p/Dg8iFVLGEyq/?u=1', 'instagram.com/p/Dg8…', 'https://www.instagram.com/p/Dg8iFVLGEyq/?u=1'],
    ['/@me/post/PREV', 'threads.com/@me/post…', 'https://www.threads.com/@me/post/PREV'],
    ['https://l.threads.com/?u=https%3A%2F%2Fw.wiki%2FCrvG&e=AT0x', 'w.wiki/CrvG', 'w.wiki/CrvG']
  ]) {
    assert.deepEqual(read(text('資料在 ', link(href, label), ' 可以看… ', tagLink('台南'))), { content: `資料在 ${saved} 可以看… #台南`, tags: ['台南'] });
  }
});

test('keeps posts that start with 回覆 and still stops at the reply box', () => {
  const reply = '回覆一下昨天的留言，店在台南中西區...';
  assert.equal(read(text(reply)).content, reply);
  assert.equal(read(text('第一段'), text('回覆昨天的留言...'), text('第三段')).content, '第一段\n\n回覆昨天的留言...\n\n第三段');
  assert.equal(read(text('主文'), text('回覆 pinyu.daily……'), text('別人的回覆')).content, '主文');
});

test('keeps every paragraph the author wrote, even when it looks like interface text', () => {
  for (const content of [
    '京都四天三夜\n\nDay 1\n\n伏見稻荷、清水寺\n\nDay 2\n\n嵐山、金閣寺',
    '大阪行程\n\n10月3日\n\n去了大阪城\n\n10月4日\n\n去了環球影城',
    '巡演場次\n\n5/1 • 台北\n\n5/2 • 台中',
    '沙丘\n\n9/10\n\n配樂太強了',
    '12/25\n\n聖誕節快樂，今天公休',
    '斷食紀錄\n\n3天\n\n頭很暈\n\n2週\n\n習慣了',
    '第一件事\n\n-\n\n第二件事\n\n-\n\n第三件事',
    '快跑\n\n快跑\n\n真的快跑',
    '作者\n\n村上春樹',
    '回覆 @alice...\n\n你說的店我去了，在中西區\n\n真的好吃 #台南'
  ]) {
    assert.equal(read(text('已釘選'), paragraphs(content), text('回覆 me……'), text('別人的回覆')).content, content);
  }
});

test('skips the interface text around a post', () => {
  const translate = el('div', { role: 'button' }, '翻譯');
  const own = '第一行\n10月3日\n9/10';
  assert.equal(read(text('原文：英文'), text('·'), text('作者'), text(own, translate), text('1/3'), text('查看翻譯')).content, own);
});

test('returns no post when the page only shows another one', () => {
  const page = openPage({}, post('alice', 'PPP', text('上層貼文')));
  assert.equal(page.call('findPostElementFromPostLink', 'https://www.threads.com/@bob/post/REPLY'), null);
  assert.equal(page.call('findPostElementFromPostLink', 'https://www.threads.com/@alice/post/PPP?x=1').querySelector('time').tag, 'time');
});

test('finds tags right after a link that ends with full-width punctuation', () => {
  const tags = content => [...openPage().call('extractTags', content)];
  assert.deepEqual(tags('菜單在 https://example.com/menu，#台南美食'), ['台南美食']);
  assert.deepEqual(tags('看 www.example.com/menu。#台南美食 #甜點'), ['台南美食', '甜點']);
  assert.deepEqual(tags('https://zh.wikipedia.org/wiki/台南市#歷史'), []);
  assert.deepEqual(tags('https://example.com/docs#install'), []);
});

test('names its own page when the preview frame shows an error', () => {
  const sent = [];
  const location = { pathname: '/@a/post/ID1/embed', ancestorOrigins: ['chrome-extension://threadkeep'] };
  const window = { self: 'frame', top: 'page', parent: { postMessage: (message, origin) => sent.push([{ ...message }, origin]) } };
  const context = vm.createContext({
    URL: class { host = 'threadkeep'; }, window, location, document: { querySelector: () => null }, chrome: { runtime: { id: 'threadkeep' } }
  });
  vm.runInContext(source('src/content/content.js'), context);
  assert.deepEqual(sent, [[{ type: 'THREADS_EMBED_ERROR', path: '/@a/post/ID1/embed' }, 'chrome-extension://threadkeep']]);
});
