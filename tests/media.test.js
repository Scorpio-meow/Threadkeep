const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const POST_LINK = 'https://www.threads.com/@someone/post/DYgZWESkWSX';
const POST_KEY = 'post:DYgZWESkWSX';
const CDN = 'https://scontent-tpe1-1.cdninstagram.com';

const u32 = (...values) => {
  const buffer = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => buffer.writeUInt32BE(value, index * 4));
  return buffer;
};
const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]);
};

function createTrackFile({ movieTimescale, timescale, elstDuration, fragments, flags = 0x020000 }) {
  const moov = box('moov',
    box('mvhd', u32(0, 0, 0, movieTimescale, 0), Buffer.alloc(76), u32(2)),
    box('trak',
      box('tkhd', u32(0, 0, 0, 1, 0, 0), Buffer.alloc(60)),
      box('edts', box('elst', u32(0, 1, elstDuration, 7, 0x10000))),
      box('mdia', box('mdhd', u32(0, 0, 0, timescale, 0, 0)))),
    box('mvex', box('mehd', u32(0, 500)), box('trex', u32(0, 1, 1, 0, 0, 0))));
  return Buffer.concat([
    box('ftyp', Buffer.from('isom')),
    moov,
    box('sidx', u32(0)),
    ...fragments.flatMap(({ decodeTime, payload }) => [
      box('moof', box('mfhd', u32(0, 9)), box('traf', box('tfhd', u32(flags, 1)), box('tfdt', u32(0, decodeTime)))),
      box('mdat', Buffer.from(payload))
    ])
  ]);
}

const toArrayBuffer = buffer => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length);

function listBoxes(buffer, start = 0, end = buffer.length) {
  const boxes = [];
  for (let offset = start; offset < end; offset += buffer.readUInt32BE(offset)) {
    boxes.push({ type: buffer.toString('latin1', offset + 4, offset + 8), start: offset + 8, end: offset + buffer.readUInt32BE(offset) });
  }
  return boxes;
}
const findBox = (buffer, parent, ...types) => types.reduce(
  (current, type) => listBoxes(buffer, current.start, current.end).find(child => child.type === type), parent
);

function createBackground({ stored = { [POST_KEY]: {} }, items = [], expectedCount = items.length, savedFiles = [], responses = {} } = {}) {
  const files = [];
  const library = new Map(savedFiles.map(file => [file.position, file]));
  const deletions = [];
  const requests = [];
  const waits = [];
  const page = { items, expectedCount };
  const context = vm.createContext({
    URL, Blob, AbortSignal, DataView, Uint8Array, ArrayBuffer, setTimeout: callback => callback(),
    console: { log() {}, info() {}, warn() {}, error() {} },
    importScripts: (...names) => names.forEach(name => vm.runInContext(source(name), context)),
    createImageBitmap: async () => ({ width: 2316, height: 3072, close() {} }),
    fetch: async (url) => {
      const key = String(url).split('?')[0];
      requests.push(key);
      if (!(key in responses)) return { ok: false, status: 404 };
      const { type, body, wait } = responses[key];
      await wait;
      const blob = new Blob([body], { type });
      return { ok: true, status: 200, blob: async () => blob, text: async () => body };
    },
    chrome: {
      runtime: { onMessage: { addListener: (listener) => { context.listener = listener; } }, onStartup: { addListener() {} } },
      scripting: {
        executeScript: async ({ target: { tabId }, args: [, waitLimitMs, storedMediaCount] }) => {
          waits.push([tabId, waitLimitMs]);
          return [{ result: storedMediaCount === null ? { text: '原文' } : { ...page } }];
        }
      },
      storage: { local: { get: async keys => Object.fromEntries(keys.filter(key => key in stored).map(key => [key, stored[key]])) } }
    }
  });
  vm.runInContext(source('src/background/background.js'), context);
  context.recordFile = (file) => {
    files.push(file);
    library.set(file.position, file);
  };
  context.listFiles = () => [...library.values()].sort((a, b) => a.position - b.position);
  context.recordDeletion = postKey => deletions.push(postKey);
  vm.runInContext(`
    putMediaFile = async file => recordFile(file);
    deletePostMedia = async postKey => recordDeletion(postKey);
    getPostMedia = async () => listFiles();
  `, context);
  return {
    page,
    files,
    deletions,
    requests,
    waits,
    listFiles: () => context.listFiles(),
    listStored: () => context.listFiles().map(({ position, type, name, blob }) => ({ position, type, content: name ?? blob.size })),
    capture: async (options = {}) => ({ ...await vm.runInContext('capturePostMedia', context)({ tabId: 1, postLink: POST_LINK, ...options }) }),
    send: message => new Promise((resolve) => {
      if (!context.listener(message, { tab: { id: 1 } }, resolve)) resolve('ignored');
    }),
    call: name => vm.runInContext(name, context)
  };
}

const savedFile = (position, type, name) => ({ postKey: POST_KEY, position, type, name });
const imageItem = name => ({ type: 'image', url: `${CDN}/${name}.jpg` });
const imageResponse = (name, size) => ({ [`${CDN}/${name}.jpg`]: { type: 'image/jpeg', body: 'x'.repeat(size) } });
const embedVideo = size => ({
  [`${POST_LINK}/embed`]: { type: 'text/html', body: `<video><source src="${CDN}/720.mp4" type="video/mp4"></video>` },
  [`${CDN}/720.mp4`]: { type: 'video/mp4', body: 'x'.repeat(size) }
});

const VIDEO_FILE = createTrackFile({
  movieTimescale: 1000, timescale: 1000, elstDuration: 0,
  fragments: [{ decodeTime: 0, payload: 'video-1' }, { decodeTime: 5000, payload: 'video-2' }]
});
const AUDIO_FILE = createTrackFile({
  movieTimescale: 500, timescale: 100, elstDuration: 250,
  fragments: [{ decodeTime: 200, payload: 'audio-1' }]
});

test('merges picture and sound into one file without touching the media data', () => {
  const mergeMp4Tracks = createBackground().call('mergeMp4Tracks');
  const merged = Buffer.from(mergeMp4Tracks(toArrayBuffer(VIDEO_FILE), toArrayBuffer(AUDIO_FILE)));
  const top = listBoxes(merged);
  assert.deepEqual(top.map(({ type }) => type), ['ftyp', 'moov', 'moof', 'mdat', 'moof', 'mdat', 'moof', 'mdat']);
  assert.deepEqual(top.filter(({ type }) => type === 'mdat').map(({ start, end }) => merged.toString('latin1', start, end)), ['video-1', 'audio-1', 'video-2']);
  const moofs = top.filter(({ type }) => type === 'moof');
  assert.deepEqual(moofs.map(moof => merged.readUInt32BE(findBox(merged, moof, 'traf', 'tfhd').start + 4)), [1, 2, 1]);
  assert.deepEqual(moofs.map(moof => merged.readUInt32BE(findBox(merged, moof, 'mfhd').start + 4)), [1, 2, 3]);
  const moov = top[1];
  const tracks = listBoxes(merged, moov.start, moov.end).filter(({ type }) => type === 'trak');
  assert.deepEqual(tracks.map(track => merged.readUInt32BE(findBox(merged, track, 'tkhd').start + 12)), [1, 2]);
  assert.equal(merged.readUInt32BE(findBox(merged, tracks[1], 'edts', 'elst').start + 8), 500);
  const extensions = findBox(merged, moov, 'mvex');
  assert.deepEqual(listBoxes(merged, extensions.start, extensions.end).map(({ type }) => type), ['mehd', 'trex', 'trex']);
});

test('refuses to merge files it cannot merge safely', () => {
  const mergeMp4Tracks = createBackground().call('mergeMp4Tracks');
  const unsupported = createTrackFile({ movieTimescale: 1000, timescale: 1000, elstDuration: 0, flags: 1, fragments: [{ decodeTime: 0, payload: 'x' }] });
  assert.throws(() => mergeMp4Tracks(toArrayBuffer(unsupported), toArrayBuffer(AUDIO_FILE)), /不支援/);
  assert.throws(() => mergeMp4Tracks(toArrayBuffer(VIDEO_FILE.subarray(0, VIDEO_FILE.length - 3)), toArrayBuffer(AUDIO_FILE)), /不完整/);
  const openEnded = Buffer.from(VIDEO_FILE);
  openEnded.writeUInt32BE(0, listBoxes(VIDEO_FILE).at(-1).start - 8);
  assert.throws(() => mergeMp4Tracks(toArrayBuffer(openEnded), toArrayBuffer(AUDIO_FILE)), /不完整/);
});

test('stores every image and video of a post in order', async () => {
  const page = createBackground({
    items: [
      { type: 'image', url: `${CDN}/1.jpg?sig=a` },
      { type: 'video', videoUrl: `${CDN}/v.mp4`, audioUrl: `${CDN}/a.mp4` }
    ],
    responses: {
      [`${CDN}/1.jpg`]: { type: 'image/jpeg', body: 'original' },
      [`${CDN}/v.mp4`]: { type: 'video/mp4', body: VIDEO_FILE },
      [`${CDN}/a.mp4`]: { type: 'video/mp4', body: AUDIO_FILE }
    }
  });
  assert.deepEqual(await page.capture(), { total: 2, failed: 0 });
  assert.deepEqual(page.files.map(({ postKey, position, type, width, height }) => ({ postKey, position, type, width, height })), [
    { postKey: POST_KEY, position: 0, type: 'image', width: 2316, height: 3072 },
    { postKey: POST_KEY, position: 1, type: 'video', width: undefined, height: undefined }
  ]);
  assert.equal(await page.files[0].blob.text(), 'original');
  assert.equal(page.files[0].size, 8);
  assert.deepEqual(page.requests, [`${CDN}/1.jpg`, `${CDN}/v.mp4`, `${CDN}/a.mp4`]);
  assert.ok(page.files[1].size > VIDEO_FILE.length);
  assert.deepEqual(page.deletions, []);
});

test('falls back to the embed page when the best video is unavailable', async () => {
  const page = createBackground({
    items: [{ type: 'video' }],
    responses: {
      [`${POST_LINK}/embed`]: { type: 'text/html', body: `<video class="x" controls><source src="${CDN}/720.mp4?a=1&amp;b=2" type="video/mp4"></video>` },
      [`${CDN}/720.mp4`]: { type: 'video/mp4', body: '720p' }
    }
  });
  assert.deepEqual(await page.capture(), { total: 1, failed: 0 });
  assert.equal(await page.files[0].blob.text(), '720p');
});

test('keeps older files when some downloads fail', async () => {
  const page = createBackground({
    items: [{ type: 'image', url: `${CDN}/1.jpg` }, { type: 'image', url: `${CDN}/missing.jpg` }, { type: 'image', url: 'https://example.com/x.jpg' }],
    responses: {
      [`${CDN}/1.jpg`]: { type: 'image/jpeg', body: 'original' },
      'https://example.com/x.jpg': { type: 'image/jpeg', body: 'other site' }
    }
  });
  assert.deepEqual(await page.capture(), { total: 3, failed: 2 });
  assert.deepEqual(page.files.map(({ position }) => position), [0]);
  assert.deepEqual(page.deletions, []);
  assert.ok(!page.requests.includes('https://example.com/x.jpg'));
});

test('does not store files for a post that was deleted meanwhile', async () => {
  const page = createBackground({
    stored: {},
    items: [{ type: 'image', url: `${CDN}/1.jpg` }],
    responses: { [`${CDN}/1.jpg`]: { type: 'image/jpeg', body: 'original' } }
  });
  await page.capture();
  assert.deepEqual(page.files, []);
});

test('downloads nothing when the page shows no more than what is already stored', async () => {
  for (const [items, savedFiles] of [
    [[imageItem('1')], [savedFile(0, 'image', 'saved')]],
    [[{ type: 'video' }], [savedFile(0, 'video', '1080p')]],
    [[imageItem('1')], [savedFile(0, 'video', '1080p'), savedFile(1, 'image', 'saved')]],
    [[], [savedFile(0, 'video', '1080p')]]
  ]) {
    const page = createBackground({ items, savedFiles, responses: { ...imageResponse('1', 1), ...embedVideo(720) } });
    assert.deepEqual(await page.capture(), { total: items.length, failed: 0 });
    assert.deepEqual(page.requests, []);
    assert.deepEqual(page.listStored(), savedFiles.map(({ position, type, name }) => ({ position, type, content: name })));
  }
});

test('completes a partly stored post without touching the stored files', async () => {
  const page = createBackground({
    items: [{ type: 'video', slot: 0 }, { ...imageItem('1'), slot: 1 }, { ...imageItem('2'), slot: 2 }],
    savedFiles: [{ ...savedFile(0, 'video', '1080p'), slot: 0 }, { ...savedFile(2, 'image', 'second'), slot: 2 }],
    responses: { ...imageResponse('1', 1), ...embedVideo(720) }
  });
  assert.deepEqual(await page.capture(), { total: 3, failed: 0 });
  assert.deepEqual(page.requests, [`${CDN}/1.jpg`]);
  assert.deepEqual(page.listStored(), [
    { position: 0, type: 'video', content: '1080p' }, { position: 1, type: 'image', content: 1 }, { position: 2, type: 'image', content: 'second' }
  ]);
});

test('adds a video that was not on the page the first time after the stored images', async () => {
  const savedFiles = [savedFile(0, 'image', 'first'), savedFile(1, 'image', 'second')];
  const items = [imageItem('1'), { type: 'video' }, imageItem('2')];
  const failing = createBackground({ items, savedFiles, responses: { ...imageResponse('1', 1), ...imageResponse('2', 2) } });
  assert.deepEqual(await failing.capture(), { total: 3, failed: 1 });
  assert.equal(failing.listStored().length, 2);
  const page = createBackground({ items, savedFiles, responses: embedVideo(720) });
  assert.deepEqual(await page.capture(), { total: 3, failed: 0 });
  assert.deepEqual(page.listStored(), [
    { position: 0, type: 'image', content: 'first' }, { position: 1, type: 'image', content: 'second' }, { position: 2, type: 'video', content: 720 }
  ]);
});

test('stores the item that failed, even when the page shows other items the next time', async () => {
  const images = { ...imageResponse('1', 1), ...imageResponse('2', 2) };
  const mixed = [{ type: 'video' }, imageItem('1'), imageItem('2')];
  for (const visits of [
    [[mixed.slice(1), imageResponse('2', 2)], [mixed, { ...images, ...embedVideo(720) }]],
    [[mixed, { ...imageResponse('2', 2), ...embedVideo(720) }], [mixed.slice(1), images], [mixed, { ...images, ...embedVideo(720) }]]
  ]) {
    let savedFiles = [];
    let result;
    for (const [items, responses] of visits) {
      const page = createBackground({ items, savedFiles, responses });
      result = await page.capture();
      savedFiles = page.listFiles();
    }
    assert.deepEqual(result, { total: 3, failed: 0 });
    assert.deepEqual(savedFiles.map(({ type, size }) => `${type} ${size}`).sort(), ['image 1', 'image 2', 'video 720']);
  }
});

test('completes a post saved by an older version without guessing which files it has', async () => {
  const page = createBackground({
    items: [{ type: 'video' }, imageItem('1'), imageItem('2')].map((item, slot) => ({ ...item, slot })),
    savedFiles: [{ ...savedFile(1, 'image', 'second'), size: 2 }],
    responses: { ...imageResponse('1', 1), ...imageResponse('2', 2), ...embedVideo(720) }
  });
  assert.deepEqual(await page.capture(), { total: 3, failed: 0 });
  assert.deepEqual(page.listStored(), [
    { position: 0, type: 'video', content: 720 }, { position: 1, type: 'image', content: 'second' }, { position: 2, type: 'image', content: 1 }
  ]);
});

test('a post stored partly by an older version gets the slides that show up later, and compares each stored file only once', async () => {
  const slides = Array.from({ length: 12 }, (_, slot) => ({ ...imageItem(String(slot)), slot }));
  const responses = Object.assign({}, ...slides.map(({ slot }) => imageResponse(String(slot), slot + 1)));
  let savedFiles = [0, 1, 2].map(slot => ({ ...savedFile(slot, 'image'), blob: { size: slot + 1 }, size: slot + 1 }));
  const visit = async (items) => {
    const page = createBackground({ items, expectedCount: 12, savedFiles, responses });
    const { failed } = await page.capture();
    savedFiles = page.listFiles();
    return [failed, page.requests.length];
  };
  assert.deepEqual(await visit(slides.slice(9)), [6, 3]);
  assert.deepEqual(await visit(slides.slice(0, 9)), [0, 9]);
  assert.deepEqual(await visit(slides), [0, 0]);
  assert.deepEqual(savedFiles.map(({ position, slot, size }) => [position, slot, size]), slides.map(({ slot }) => [slot, slot, slot + 1]));
});

test('counts only files that are really missing when a stored file cannot be compared', async () => {
  const items = [imageItem('1'), imageItem('2')].map((item, slot) => ({ ...item, slot }));
  const savedFiles = [{ ...savedFile(0, 'image', 'first'), size: 1 }];
  assert.deepEqual(await createBackground({ items, savedFiles, responses: imageResponse('2', 2) }).capture(), { total: 2, failed: 0 });
  assert.deepEqual(await createBackground({ items, savedFiles }).capture(), { total: 2, failed: 1 });
  const unknownPost = { items: [imageItem('2'), imageItem('3'), imageItem('missing')], expectedCount: 0, savedFiles: [savedFiles[0], { ...savedFile(1, 'image', 'second'), size: 2 }] };
  assert.deepEqual(await createBackground({ ...unknownPost, responses: { ...imageResponse('2', 2), ...imageResponse('3', 3) } }).capture(), { total: 3, failed: 1 });
});

test('does not add a low-quality copy of a video that an older version may have stored', async () => {
  const items = [{ type: 'video', slot: 0 }, { type: 'video', videoUrl: `${CDN}/b.mp4`, audioUrl: '', slot: 1 }];
  const savedFiles = [{ ...savedFile(0, 'video', '1080p'), size: 5000 }];
  const embedPage = `<video><source src="${CDN}/low.mp4"></video><video><source src="${CDN}/low.mp4"></video>`;
  const responses = { [`${POST_LINK}/embed`]: { type: 'text/html', body: embedPage }, [`${CDN}/low.mp4`]: { type: 'video/mp4', body: 'low' }, [`${CDN}/b.mp4`]: { type: 'video/mp4', body: 'best b' } };
  const page = createBackground({ items, savedFiles, responses });
  assert.deepEqual(await page.capture(), { total: 2, failed: 0 });
  assert.deepEqual(page.listStored(), [{ position: 0, type: 'video', content: '1080p' }, { position: 1, type: 'video', content: 6 }]);
  const onlyEmbed = createBackground({ items: [{ type: 'video', slot: 0 }, { type: 'video', slot: 1 }], savedFiles: [{ ...savedFile(0, 'video', 'embed a'), size: 3 }], responses: {
    [`${POST_LINK}/embed`]: { type: 'text/html', body: embedPage.replace('low.mp4', 'a.mp4') }, [`${CDN}/a.mp4`]: { type: 'video/mp4', body: 'aaa' }, [`${CDN}/low.mp4`]: { type: 'video/mp4', body: 'low b' }
  } });
  assert.deepEqual(await onlyEmbed.capture(), { total: 2, failed: 0 });
  assert.deepEqual(onlyEmbed.listStored(), [{ position: 0, type: 'video', content: 'embed a' }, { position: 1, type: 'video', content: 5 }]);
});

test('waits longer for a page that an update opens in the background than for a click', async () => {
  const page = createBackground({ items: [], expectedCount: 0 });
  await page.send({ type: 'save-media', postLink: POST_LINK });
  await page.send({ type: 'save-media', postLink: POST_LINK, tabId: 7 });
  const [[clickTab, clickWait], [updateTab, updateWait]] = page.waits;
  assert.deepEqual([clickTab, updateTab], [1, 7]);
  assert.ok(updateWait > clickWait);
});

test('reports media that never appeared on the page, unless it is already stored', async () => {
  const first = createBackground({ items: [imageItem('1')], expectedCount: 3, responses: imageResponse('1', 1) });
  assert.deepEqual(await first.capture(), { total: 3, failed: 2 });
  assert.deepEqual(await createBackground({ items: [], expectedCount: 1 }).capture(), { total: 1, failed: 1 });
  const complete = createBackground({ items: [imageItem('1')], expectedCount: 2, savedFiles: [savedFile(0, 'image', 'a'), savedFile(1, 'video', 'b')] });
  assert.deepEqual(await complete.capture(), { total: 2, failed: 0 });
});

test('saving again during a download adds what appeared meanwhile, without storing anything twice', async () => {
  let finishDownload;
  const wait = new Promise((resolve) => { finishDownload = resolve; });
  const slowImage = { [`${CDN}/1.jpg`]: { type: 'image/jpeg', body: 'x', wait } };
  const background = createBackground({ items: [imageItem('1')], responses: { ...slowImage, ...embedVideo(720) } });
  const first = background.capture();
  await new Promise(resolve => setTimeout(resolve, 5));
  Object.assign(background.page, { items: [imageItem('1'), { type: 'video' }], expectedCount: 2 });
  const second = background.capture();
  await new Promise(resolve => setTimeout(resolve, 5));
  Object.assign(background.page, { items: null });
  finishDownload();
  assert.deepEqual(await first, { total: 1, failed: 0 });
  assert.deepEqual(await second, { total: 2, failed: 0 });
  assert.deepEqual(background.files.map(({ type, size }) => [type, size]), [['image', 1], ['video', 720]]);
});

test('answers a request for the original text of a Threads post only', async () => {
  const background = createBackground();
  assert.deepEqual({ ...await background.send({ type: 'read-original-text', postLink: POST_LINK }) }, { text: '原文' });
  assert.equal(await background.send({ type: 'read-original-text', postLink: 'https://evil.example/@a/post/X' }), 'ignored');
  assert.equal(await background.send({ type: 'toString', postLink: POST_LINK }), 'ignored');
});

test('keeps a stored video when a retry only sees the images', async () => {
  const page = createBackground({
    items: [imageItem('1'), imageItem('2')],
    savedFiles: [savedFile(0, 'video', '1080p')],
    responses: { ...imageResponse('1', 1), ...imageResponse('2', 2) }
  });
  assert.deepEqual(await page.capture(), { total: 2, failed: 0 });
  assert.deepEqual(page.listStored(), [
    { position: 0, type: 'video', content: '1080p' }, { position: 1, type: 'image', content: 1 }, { position: 2, type: 'image', content: 2 }
  ]);
});
