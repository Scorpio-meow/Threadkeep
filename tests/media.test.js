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

function createBackground({ stored = { [POST_KEY]: {} }, items = [], savedCount = 0, responses = {} } = {}) {
  const files = [];
  const deletions = [];
  const requests = [];
  const context = vm.createContext({
    URL, Blob, AbortSignal, DataView, Uint8Array, ArrayBuffer, setTimeout: callback => callback(),
    console: { log() {}, info() {}, warn() {}, error() {} },
    importScripts: (...names) => names.forEach(name => vm.runInContext(source(name), context)),
    createImageBitmap: async () => ({ width: 2316, height: 3072, close() {} }),
    fetch: async (url) => {
      const key = String(url).split('?')[0];
      requests.push(key);
      if (!(key in responses)) return { ok: false, status: 404 };
      const { type, body } = responses[key];
      const blob = new Blob([body], { type });
      return { ok: true, status: 200, blob: async () => blob, text: async () => body };
    },
    chrome: {
      runtime: { onMessage: { addListener() {} }, onStartup: { addListener() {} } },
      scripting: { executeScript: async () => [{ result: items }] },
      storage: { local: { get: async keys => Object.fromEntries(keys.filter(key => key in stored).map(key => [key, stored[key]])) } }
    }
  });
  vm.runInContext(source('src/background/background.js'), context);
  context.recordFile = file => files.push(file);
  context.recordDeletion = (postKey, position) => deletions.push([postKey, position]);
  vm.runInContext(`
    putMediaFile = async file => recordFile(file);
    deletePostMediaFrom = async (postKey, position) => recordDeletion(postKey, position);
    countPostMedia = async () => ${savedCount};
  `, context);
  return {
    files,
    deletions,
    requests,
    capture: async (options = {}) => ({ ...await vm.runInContext('capturePostMedia', context)({ tabId: 1, postLink: POST_LINK, ...options }) }),
    call: name => vm.runInContext(name, context)
  };
}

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
  assert.deepEqual(page.deletions, [[POST_KEY, 2]]);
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

test('skips posts that are already complete when updating', async () => {
  const page = createBackground({ items: [{ type: 'image', url: `${CDN}/1.jpg` }], savedCount: 1 });
  assert.deepEqual(await page.capture({ onlyMissing: true }), { total: 1, failed: 0 });
  assert.deepEqual(page.requests, []);
});
