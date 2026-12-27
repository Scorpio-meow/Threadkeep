const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'src/background/background.js'), 'utf8').replace(/\r\n/g, '\n');
const start = source.indexOf('async function readPostFromPage(');
const WAIT_LIMIT_MS = 3000;
const TWO_ITEMS = { caption: null, media_type: 8, carousel_media: { __refs: ['1', '2'] } };

function openPage({ record, caption, linked = {}, media, boxes = () => [], onWait = () => {}, dataReadyAt = 0, cardShownAt = 0, serverData = [] }) {
  const records = { other: { code: 'OTHER', caption: null }, partial: { code: 'ID' }, media: record && { code: 'ID', ...record }, caption, ...linked };
  const environment = { getStore: () => ({ getSource: () => ({ getRecordIDs: () => Object.keys(records), get: id => records[id] }) }) };
  const time = { closest: () => ({ getAttribute: () => '/@a/post/ID' }) };
  const post = {
    isConnected: true,
    querySelector: () => time,
    querySelectorAll: selector => (selector.includes('--x-aspectRatio') ? boxes(post) : media(post)),
    ...(record && { __reactFiber$x: { return: { dependencies: { firstContext: { memoizedValue: 1, next: { memoizedValue: { environment } } } } } } })
  };
  const clock = { now: 0 };
  const serverCard = { isConnected: false, querySelector: () => time, querySelectorAll: () => [] };
  const shownPost = () => (clock.now >= dataReadyAt ? post : serverCard);
  const track = (url, width, height, bandwidth) => ({
    querySelector: () => ({ textContent: url }), getAttribute: name => ({ width, height, bandwidth })[name] ?? null
  });
  const context = vm.createContext({
    Date: { now: () => clock.now },
    setTimeout: (callback, ms) => { clock.now += ms; onWait(clock.now, post); callback(); },
    document: {
      querySelector: shownPost,
      querySelectorAll: selector => (selector.startsWith('script') ? serverData.map(data => ({ textContent: JSON.stringify(data) })) : clock.now >= cardShownAt ? [shownPost()] : [])
    },
    location: { host: 'www.threads.com' },
    DOMParser: class {
      parseFromString() { return { querySelectorAll: () => [track('low', 480, 852, 9), track('high', 1080, 1920, 5), track('sound', undefined, undefined, 1)] }; }
    }
  });
  vm.runInContext(source.slice(start, source.indexOf('\n}\n', start) + 2), context);
  return {
    clock,
    read: async (storedMediaCount = 0) => JSON.parse(JSON.stringify(await vm.runInContext('readPostFromPage', context)('ID', WAIT_LIMIT_MS, storedMediaCount)))
  };
}

const element = (card, fields) => ({ closest: selector => (selector === 'a[href]' ? null : card), ...fields });
const image = card => element(card, { tagName: 'IMG', srcset: 'https://cdn/s.jpg 320w, https://cdn/l.jpg 1440w' });
const video = card => element(card, { tagName: 'VIDEO', __reactFiber$x: { memoizedProps: { manifest: '<MPD' } } });
const IMAGE = { type: 'image', url: 'https://cdn/l.jpg' };
const VIDEO = { type: 'video', videoUrl: 'high', audioUrl: 'sound' };

test('takes the largest image and the best video track, and skips quoted posts', async () => {
  const quoted = { querySelector: () => ({}) };
  const page = openPage({ record: TWO_ITEMS, media: post => [image(post), image(quoted), video(post)] });
  assert.deepEqual(await page.read(), { items: [IMAGE, VIDEO], expectedCount: 2 });
  assert.equal(page.clock.now, 0);
});

test('waits for a video that appears after the images', async () => {
  for (const [record, early, late] of [
    [TWO_ITEMS, [image], [image, video]],
    [{ caption: null, media_type: 2, carousel_media: null }, [], [video]]
  ]) {
    let shown = early;
    const page = openPage({ record, media: post => shown.map(create => create(post)), onWait: (now) => { if (now >= 1200) shown = late; } });
    assert.deepEqual(await page.read(), { items: late.map(create => (create === video ? VIDEO : IMAGE)), expectedCount: late.length });
    assert.equal(page.clock.now, 1200);
  }
});

test('numbers the media by their place in the post when an earlier one never appears', async () => {
  let shown;
  const page = openPage({
    record: { caption: null, media_type: 8, carousel_media: { __refs: ['1', '2', '3'] } },
    media: (post) => { shown = [image(post), video(post)]; return shown; },
    boxes: post => [-1, 0, 1].map(index => element(post, { querySelector: () => null, contains: item => item === shown[index] }))
  });
  const { items } = await page.read();
  assert.deepEqual(items, [{ ...IMAGE, slot: 1 }, { ...VIDEO, slot: 2 }]);
});

test('stops waiting at the limit, and keeps what it saw when the post leaves the page', async () => {
  const stuck = openPage({ record: TWO_ITEMS, media: post => [image(post)] });
  assert.deepEqual(await stuck.read(), { items: [IMAGE], expectedCount: 2 });
  assert.equal(stuck.clock.now, WAIT_LIMIT_MS);
  let isGone = false;
  const removed = openPage({ record: TWO_ITEMS, media: post => (isGone ? [] : [image(post)]), onWait: (now, post) => { isGone = true; post.isConnected = false; } });
  assert.deepEqual(await removed.read(), { items: [IMAGE], expectedCount: 2 });
});

test('waits for the page data that arrives after the first cards of a freshly loaded page', async () => {
  const open = () => openPage({ record: TWO_ITEMS, media: post => [image(post), video(post)], dataReadyAt: 700 });
  const page = open();
  assert.deepEqual(await page.read(null), { text: '' });
  assert.equal(page.clock.now, 700);
  assert.deepEqual(await open().read(), { items: [IMAGE, VIDEO], expectedCount: 2 });
});

test('reads the text and the media count from the page source before Threads has started', async () => {
  const nest = post => [{ caption: null, code: 'OTHER' }, { a: [null, { post: { code: 'ID', ...post } }] }];
  const read = async (post, storedMediaCount) => {
    const page = openPage({ media: post => [image(post), video(post)], dataReadyAt: 5000, serverData: nest(post) });
    const result = await page.read(storedMediaCount);
    return { ...result, waited: page.clock.now };
  };
  assert.deepEqual(await read({ caption: { text: 'Hello', text_translation: '你好' } }, null), { text: 'Hello', waited: 0 });
  assert.deepEqual(await read({ caption: null }, null), { text: '', waited: 0 });
  assert.deepEqual(await read({ caption: { text: '好▓' }, text_post_app_info: { text_fragments: { fragments: [{ fragment_type: 'inline_sticker' }] } } }, null), { text: '好', waited: 0 });
  assert.equal((await read({ caption: null, media_type: 8, carousel_media: [{}, {}] }, 0)).expectedCount, 2);
  assert.equal((await read({ caption: null, media_type: 2, carousel_media: null }, 0)).expectedCount, 1);
});

test('prefers the data Threads has loaded over the page source', async () => {
  const page = openPage({ record: { caption: { __ref: 'caption' } }, caption: { text: '改過的內文' }, media: () => [], serverData: [{ code: 'ID', caption: { text: '原本的內文' } }] });
  assert.deepEqual(await page.read(null), { text: '改過的內文' });
});

test('waits for a post card that is briefly missing, and reports a post that never shows up', async () => {
  const late = openPage({ record: TWO_ITEMS, media: post => [image(post), video(post)], cardShownAt: 800 });
  assert.deepEqual(await late.read(), { items: [IMAGE, VIDEO], expectedCount: 2 });
  assert.equal(late.clock.now, 800);
  assert.equal((await openPage({ record: TWO_ITEMS, media: () => [], cardShownAt: Infinity }).read()).items, null);
});

test('takes a video that the page does not draw, such as a podcast clip shown as a transcript, from the page data', async () => {
  const read = async record => (await openPage({ record: { caption: null, ...record }, media: () => [] }).read()).items;
  assert.deepEqual(await read({ media_type: 2, video_dash_manifest: '<MPD' }), [{ ...VIDEO, slot: 0 }]);
  assert.deepEqual(await read({ media_type: 2 }), [{ type: 'video', videoUrl: '', audioUrl: '', slot: 0 }]);
  assert.deepEqual(await read({ media_type: 1 }), []);
});

test('does not wait for media that are not shown when all of them are already stored', async () => {
  const open = () => openPage({ record: TWO_ITEMS, media: post => [image(post)] });
  const complete = open();
  assert.deepEqual(await complete.read(2), { items: [IMAGE], expectedCount: 2 });
  assert.equal(complete.clock.now, 0);
  const partial = open();
  await partial.read(1);
  assert.equal(partial.clock.now, WAIT_LIMIT_MS);
});

test('leaves out the marks that stand for inline stickers, but keeps the same marks typed by the author', async () => {
  const read = async (text, ...types) => (await openPage({
    record: { caption: { __ref: 'caption' }, text_post_app_info: { __ref: 'info' } },
    caption: { text },
    linked: { info: { text_fragments: { __ref: 'list' } }, list: { fragments: { __refs: ['words', ...types] } }, words: { fragment_type: 'plaintext' }, inline_sticker: { fragment_type: 'inline_sticker' }, mention: { fragment_type: 'mention' } },
    media: () => []
  }).read(null)).text;
  assert.equal(await read('I LOVE it!▓\nincredible□', 'inline_sticker', 'inline_sticker'), 'I LOVE it!\nincredible');
  assert.equal(await read('▓', 'inline_sticker'), '');
  assert.equal(await read('進度 ▓▓□□', 'mention'), '進度 ▓▓□□');
  assert.equal(await read('□ 帳篷\n□ 睡袋 出發▓', 'inline_sticker'), '□ 帳篷\n□ 睡袋 出發▓');
});

test('still reads the media when the page data never arrives', async () => {
  assert.deepEqual(await openPage({ media: post => [image(post)] }).read(), { items: [IMAGE], expectedCount: 0 });
});

test('reads the original text from the page data and tells an empty text from an unknown one', async () => {
  const read = async (record, caption) => (await openPage({ record, caption, media: () => [] }).read(null)).text;
  assert.equal(await read({ caption: { __ref: 'caption' } }, { text: 'Quick mythbust', text_translation: '快速澄清' }), 'Quick mythbust');
  assert.equal(await read({ caption: null }), '');
  assert.equal(await read({ caption: { __ref: 'gone' } }), null);
  assert.equal(await read({}), null);
  assert.equal(await read(null), null);
});
