const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({ URL, Intl, console });
for (const file of ['src/shared/article-store.js', 'src/shared/article-list.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
}
const buildThreadsEmbedCode = vm.runInContext('buildThreadsEmbedCode', context);
const readImportFile = vm.runInContext('readImportFile', context);
const parseJsEmbedFile = vm.runInContext('parseJsEmbedFile', context);

const postLink = 'https://www.threads.com/@someone/post/ABC123';
const embedCode = `<blockquote class="text-post-media" data-text-post-permalink="${postLink}" data-text-post-version="0"><a href="${postLink}">在 Threads 查看</a></blockquote>\n<script async src="https://www.threads.com/embed.js"></script>`;
const jsonFile = (data) => ({ name: 'backup.json', text: async () => JSON.stringify(data) });

test('imports a well-formed JSON backup', async () => {
  const articles = await readImportFile(jsonFile([{ id: 7, postLink, embedCode, tags: ['a'], embeddable: true }]));
  assert.equal(articles.length, 1);
  assert.match(articles[0].id, /^imported_/);
});

test('posts from different files never share an id, and importing the same file twice adds nothing', async () => {
  const getNewImportedArticles = vm.runInContext('getNewImportedArticles', context);
  const stored = [];
  const merge = async records => stored.push(...getNewImportedArticles(stored, await readImportFile(jsonFile(records))));
  const files = [
    [{ id: 1, postLink: 'https://www.threads.com/@a/post/AAA' }],
    [{ id: 1, postLink: 'https://www.threads.com/@b/post/BBB' }],
    [{ id: 2, postLink: 'https://www.threads.com/@a' }, { id: 3, content: '沒有連結' }]
  ];
  for (const records of [...files, ...files]) await merge(records);
  assert.equal(stored.length, 4);
  assert.equal(new Set(stored.map(article => article.id)).size, 4);
  assert.deepEqual(stored.slice(2).map(article => article.id), ['2', '3']);
});

test('reads the format from the content, whatever the file is called', async () => {
  const records = JSON.stringify([{ postLink }]);
  for (const name of ['a.json', 'BACKUP.JSON', 'a.js', 'a.txt']) {
    for (const text of [records, `const posts = ${records};`, `const posts = [\n'${embedCode}'\n];`]) {
      assert.equal((await readImportFile({ name, text: async () => text })).length, 1);
    }
  }
});

test('keeps only known fields, the same ones from .json and .js', async () => {
  const known = { postLink, author: 'someone', content: '內文', tags: ['a'], timestampUpdatedAt: '2026-01-01T00:00:00.000Z', embeddable: false, embeddableReason: 'geo-blocked' };
  const records = JSON.stringify([{ ...known, codeBlocks: ['x'], codeCount: 1, media: ['media/a.jpg'], constructor: 'x' }]);
  const [fromJson] = await readImportFile({ name: 'a.json', text: async () => records });
  const [fromJs] = parseJsEmbedFile(`const posts = ${records};`);
  for (const article of [fromJson, fromJs]) {
    assert.deepEqual(Object.keys(article).sort(), [...Object.keys(known), 'embedCode', 'id', 'savedAt', 'timestamp'].sort());
    for (const field of Object.keys(known)) assert.deepEqual(structuredClone(article[field]), known[field]);
  }
});

test('keeps the full official Threads embed code, with or without the script tag', async () => {
  const official = buildThreadsEmbedCode(postLink);
  assert.match(official, /<svg/);
  assert.match(official, /<script/);
  const withoutScript = official.slice(0, official.indexOf('<script')).trim();
  const articles = await readImportFile(jsonFile([{ id: 'a', postLink, embedCode: official }, { id: 'b', postLink, embedCode: withoutScript }]));
  assert.deepEqual([...articles].map(article => article.embedCode), [official, official]);
});

test('fills a missing id', async () => {
  const [article] = await readImportFile(jsonFile({ savedArticles: [{ postLink }] }));
  assert.match(article.id, /^imported_/);
});

test('turns empty and null fields into the same defaults as a .js import', async () => {
  const [empty, nulls] = await readImportFile(jsonFile([{}, { postLink, tags: null, author: null, content: null, savedAt: null, embedCode: null }]));
  for (const article of [empty, nulls]) {
    assert.deepEqual([...article.tags], []);
    assert.equal(article.author, '');
    assert.equal(article.content, '');
    assert.equal(article.embedCode, '');
    assert.ok(!Number.isNaN(new Date(article.savedAt).getTime()));
    assert.match(article.id, /^imported_/);
  }
  assert.equal(nulls.postLink, postLink);
});

test('rejects the whole file when one record has the wrong field type', async () => {
  await assert.rejects(
    readImportFile(jsonFile([{ id: '1', postLink }, { id: '2', postLink, tags: 'oops' }])),
    /第 2 筆資料的 tags 必須是文字陣列/
  );
});

test('rejects a post link outside Threads', async () => {
  await assert.rejects(readImportFile(jsonFile([{ id: '1', postLink: 'https://evil.example/post/ABC' }])), /postLink/);
  await assert.rejects(readImportFile({ name: 'a.json', text: async () => '{"broken":' }), /JSON 內容不完整或格式錯誤/);
  await assert.rejects(readImportFile(jsonFile([{ id: '1', postLink: 'javascript:alert(1)' }])), /postLink/);
});

test('replaces imported embed code with the official code built from postLink', async () => {
  const cases = [
    '<div>hello</div>',
    embedCode.replace('<a href', '<a onclick="steal()" href'),
    embedCode.replace('https://www.threads.com/embed.js', 'https://evil.example/x.js'),
    embedCode.replace('></script>', ' onload="steal()"></script>'),
    `${embedCode}\n<script>steal()</script>`,
    embedCode.replace('</blockquote>', '<img src=x onerror=alert(1)></blockquote>'),
    embedCode.replace('</blockquote>', '<img/onerror=alert(1) src=x></blockquote>'),
    embedCode.replace('</blockquote>', '<img src="x"onerror=alert(1)></blockquote>'),
    embedCode.replace(`href="${postLink}"`, 'href="javascript:alert(1)"'),
    embedCode.replace(`href="${postLink}"`, 'href="javascript&colon;alert(1)"'),
    embedCode.replace(`href="${postLink}"`, 'href="java&#9;script:alert(1)"'),
    embedCode.replace(`href="${postLink}"`, 'href="java\tscript:alert(1)"'),
    embedCode.replace(`href="${postLink}"`, 'href="java\nscript:alert(1)"'),
    embedCode.replace(`href="${postLink}"`, 'href=javascript&colon;alert(1)'),
    embedCode.replace(`href="${postLink}"`, 'href="https://evil.example/"'),
    embedCode.replace('</blockquote>', '<svg><a><animate attributeName="href" values="javascript&colon;alert(1)"/><text>x</text></a></svg></blockquote>'),
    embedCode.replace('</blockquote>', '<svg><a><set attributeName="href" to="java&#9;script:alert(1)"/><text>x</text></a></svg></blockquote>'),
    embedCode.replace('</blockquote>', '<svg><a xlink:href="java&#9;script:alert(1)"><path d="M0"/></a></svg></blockquote>'),
    embedCode.replace('<a href', `<a title=' href="${postLink}' href`).replace(`href="${postLink}">`, 'href="javascript&colon;alert(1)">'),
    embedCode.replace(`data-text-post-permalink="${postLink}"`, 'data-text-post-permalink="javascript:alert(1)"'),
    embedCode.replace('<a href', '<a ping="https://evil.example/track" href'),
    embedCode.replace('</blockquote>', '<div style="background:url(https://evil.example/t.gif)">x</div></blockquote>')
  ];
  const official = buildThreadsEmbedCode(postLink);
  const articles = await readImportFile(jsonFile(cases.map((code, index) => ({ id: String(index), postLink, embedCode: code }))));
  assert.equal(articles.length, cases.length);
  for (const article of articles) {
    assert.equal(article.embedCode, official);
  }
});

test('rejects embed code without a post link', async () => {
  await assert.rejects(readImportFile(jsonFile([{ id: '1', embedCode }])), /embedCode 缺少對應的 postLink/);
});

test('escapes quotes in the post link when building the embed code', async () => {
  const craftedLink = 'https://www.threads.com/@x/post/A"onmouseover="alert(1)';
  const [article] = await readImportFile(jsonFile([{ id: '1', postLink: craftedLink, embedCode }]));
  for (const code of [article.embedCode, buildThreadsEmbedCode(craftedLink)]) {
    assert.doesNotMatch(code, /"onmouseover/);
    assert.match(code, /&quot;onmouseover=&quot;/);
  }
});

test('validates the exported posts format and the pasted text path', () => {
  const exported = `const posts = ${JSON.stringify([{ postLink, embedCode: embedCode.split('\n')[0], tags: [] }])};`;
  const [article] = parseJsEmbedFile(exported);
  assert.equal(article.embedCode, buildThreadsEmbedCode(postLink));
  assert.throws(() => parseJsEmbedFile(`const posts = ${JSON.stringify([{ postLink, content: 5 }])};`), /content 必須是文字/);
});

test('validates the simple embed code list and stores the author without @', () => {
  const blockquote = embedCode.split('\n')[0];
  const [{ author }] = parseJsEmbedFile(`const posts = [\n'${blockquote}'\n];`);
  assert.equal(author, 'someone');
  const bad = blockquote.replace('<a href', '<a onmouseover="x()" href');
  const [article] = parseJsEmbedFile(`const posts = [\n'${bad}'\n];`);
  assert.equal(article.embedCode, buildThreadsEmbedCode(postLink));
  const linkWithQuery = `${postLink}?xmt=1&slof=1&x='&lt;`;
  const officialCode = buildThreadsEmbedCode(linkWithQuery);
  const [withQuery] = parseJsEmbedFile(`const posts = [\n'${officialCode.split('\n')[0]}'\n];`);
  assert.equal(withQuery.postLink, linkWithQuery);
  assert.equal(withQuery.embedCode, officialCode);
});
