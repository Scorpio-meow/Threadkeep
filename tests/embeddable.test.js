const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const EMBED_URL = 'https://www.threads.com/@someone/post/DYgZWESkWSX/embed';
const POST_URL = 'https://www.threads.com/@someone/post/DYgZWESkWSX';
const CARD = { status: 200, html: '<div class="Embed">' };
const REFUSED = { status: 200, html: '<div class="EmbedError"><span class="ErrorText">' };
const GEO_BLOCKED = { status: 200, html: '{"tracePolicy":"barcelona.geoBlockPage"}' };
const NORMAL_POST = { status: 200, html: '{"tracePolicy":"barcelona.postPage"} geoBlockPage' };

function createContext(pages = {}) {
  const requests = [];
  const context = vm.createContext({
    AbortController,
    setTimeout,
    clearTimeout,
    fetch: async (url, options) => {
      requests.push({ url, credentials: options.credentials });
      const page = pages[url];
      if (!page) throw new Error('network');
      return { ok: page.status >= 200 && page.status < 300, status: page.status, text: async () => page.html };
    }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/shared/article-store.js'), 'utf8'), context);
  const call = (name, ...args) => vm.runInContext(name, context)(...args);
  return { requests, call };
}

async function check(pages) {
  const { call, requests } = createContext(pages);
  const result = await call('checkEmbeddable', EMBED_URL);
  return { result: result && { ...result }, requests };
}

test('a post with an embed card is embeddable and needs one request', async () => {
  const { result, requests } = await check({ [EMBED_URL]: CARD });
  assert.deepEqual(result, { embeddable: true, reason: '' });
  assert.deepEqual(requests, [{ url: EMBED_URL, credentials: 'omit' }]);
});

test('an embed error page answered with 200 or 500 is not embeddable', async () => {
  for (const embed of [REFUSED, { status: 500, html: '' }]) {
    const { result } = await check({ [EMBED_URL]: embed, [POST_URL]: NORMAL_POST });
    assert.deepEqual(result, { embeddable: false, reason: '' });
  }
});

test('a post hidden from visitors who are not logged in gets a reason', async () => {
  const { result, requests } = await check({ [EMBED_URL]: REFUSED, [POST_URL]: GEO_BLOCKED });
  assert.deepEqual(result, { embeddable: false, reason: 'geo-blocked' });
  assert.ok(requests.every(request => request.credentials === 'omit'));
});

test('rate limits, unknown pages and network errors give no conclusion', async () => {
  for (const embed of [{ status: 429, html: '' }, { status: 200, html: '<html>' }, undefined]) {
    assert.equal((await check({ [EMBED_URL]: embed })).result, null);
  }
});

test('the reason follows the latest conclusive check', () => {
  const { call } = createContext();
  const article = {};
  assert.equal(call('applyEmbeddableResult', article, null), false);
  assert.deepEqual(article, {});
  call('applyEmbeddableResult', article, { embeddable: false, reason: 'geo-blocked' });
  assert.equal(call('isHiddenFromVisitors', article), true);
  call('applyEmbeddableResult', article, { embeddable: false });
  assert.equal(article.embeddableReason, 'geo-blocked');
  call('applyEmbeddableResult', article, { embeddable: true, reason: '' });
  assert.equal(article.embeddable, true);
  assert.equal('embeddableReason' in article, false);
  assert.equal(call('isHiddenFromVisitors', article), false);
});
