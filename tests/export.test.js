const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const downloads = [];
const toasts = [];
const context = vm.createContext({
  URL: Object.assign(function (...args) { return new URL(...args); }, { createObjectURL: blob => blob, revokeObjectURL() {} }),
  Intl,
  console,
  Blob: class { constructor(parts, options) { this.text = parts.join(''); this.type = options.type; } },
  document: { createElement: () => ({ click() { downloads.push({ name: this.download, text: this.href.text, type: this.href.type }); } }) },
  showToast: message => toasts.push(message),
  playSound() {}
});
for (const file of ['src/shared/article-store.js', 'src/shared/article-list.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
}
const run = name => vm.runInContext(name, context);

const postLink = 'https://www.threads.com/@someone/post/ABC123';
const article = (fields = {}) => ({
  id: '1',
  author: '@someone',
  content: '第一行\n第二行',
  postLink,
  embedCode: run('buildThreadsEmbedCode')(postLink),
  timestamp: '2026-05-29T02:00:00.000Z',
  savedAt: '2026-05-29T02:10:00.000Z',
  tags: ['JavaScript'],
  ...fields
});
const exportOne = (name, ...articles) => {
  downloads.length = 0;
  run(name)(articles, false);
  return downloads[0];
};

test('JSON export is plain JSON and imports back, by file and by paste', async () => {
  const file = exportOne('exportJson', article({ embeddable: true, embeddableCheckedAt: '2026-05-29T03:00:00.000Z' }));
  assert.match(file.name, /^threads-full-data-\d{4}-\d{2}-\d{2}\.json$/);
  assert.match(file.type, /^application\/json/);
  assert.equal(JSON.parse(file.text)[0].embedCode.includes('<script'), false);
  const [fromFile] = await run('readImportFile')({ name: file.name, text: async () => file.text });
  const [fromPaste] = run('parsePastedText')(file.text);
  for (const imported of [fromFile, fromPaste]) {
    assert.equal(imported.content, '第一行\n第二行');
    assert.equal(imported.embedCode, article().embedCode);
    assert.equal(imported.embeddable, true);
  }
});

test('the reason a post cannot be embedded is exported and imported back', async () => {
  const restricted = article({ embeddable: false, embeddableReason: 'geo-blocked', embeddableCheckedAt: '2026-05-29T03:00:00.000Z' });
  for (const name of ['exportFeaturedData', 'exportFullData', 'exportJson']) {
    const [imported] = run('parsePastedText')(exportOne(name, restricted).text);
    assert.equal(imported.embeddable, false);
    assert.equal(imported.embeddableReason, 'geo-blocked');
    assert.notEqual(imported.status, 'expired');
  }
  assert.equal(exportOne('exportFeaturedData', article({ embeddable: true })).text.includes('embeddableReason'), false);
});

test('pasting a .js export still works', () => {
  const full = exportOne('exportFullData', article());
  assert.match(full.name, /\.js$/);
  assert.equal(run('parsePastedText')(full.text).length, 1);
  assert.equal(run('parsePastedText')(exportOne('exportEmbedCodes', article()).text).length, 1);
});

test('the media list of a folder export is not stored on import', () => {
  const [imported] = run('parsePastedText')(JSON.stringify([{ postLink, media: ['media/a.jpg'] }]));
  assert.equal('media' in imported, false);
});

test('Markdown keeps line breaks and links, and neutralises markup in the post', () => {
  const file = exportOne('exportMarkdown', article({
    content: '# 標題\n*星號* 和 [連結](x)\nhttps://example.com/a_b_c',
    tags: ['兩個 字']
  }), article({ content: '', tags: [], timestamp: '' }));
  const escaped = content => exportOne('exportMarkdown', article({ content })).text;
  assert.ok(escaped('開箱心得\n~~~~~~~~~~\n很好用').includes(`開箱心得  \n${'\\~'.repeat(10)}  \n很好用`));
  assert.ok(escaped('好吃~推推~').includes('好吃\\~推推\\~'));
  assert.ok(escaped('https://example.com/a，*注意*看').includes('<https://example.com/a>，\\*注意\\*看'));
  assert.ok(escaped('https://a.com/![x](https://evil.example/t.png?u=1)').includes('<https://a.com/![x](https://evil.example/t.png?u=1)>'));
  assert.ok(escaped('**連結：https://example.com/a** [https://example.com/b]').includes('\\*\\*連結：<https://example.com/a>\\*\\* \\[<https://example.com/b>\\]'));
  assert.ok(escaped('說明 (https://example.com/a) 見 https://example.com/b.').includes('說明 (<https://example.com/a>) 見 <https://example.com/b>.'));
  assert.ok(escaped('【https://example.com/a】《https://example.com/b》很好').includes('【<https://example.com/a>】《<https://example.com/b>》很好'));
  assert.ok(escaped('https://zh.wikipedia.org/wiki/A_(B)').includes('<https://zh.wikipedia.org/wiki/A_(B)>'));
  assert.ok(escaped('3. 台中\n\n2. 台南').includes('3\\. 台中\n\n2\\. 台南'));
  assert.ok(escaped('https://example.com/~me/a_b_c').includes('<https://example.com/~me/a_b_c>'));
  assert.match(file.name, /^threads-posts-.*\.md$/);
  assert.match(file.text, /^# Threads 收藏\n\n## @someone · 2026-05-\d{2} \d{2}:\d{2}\n/);
  assert.ok(file.text.includes('\\# 標題  \n\\*星號\\* 和 \\[連結\\](x)  \n<https://example.com/a_b_c>'));
  assert.ok(file.text.includes('#兩個\\_字'));
  assert.ok(file.text.includes(`[在 Threads 查看](<${postLink}>)`));
  assert.ok(file.text.includes('\n\n---\n\n## @someone\n\n（無內文）\n\n[在 Threads'));
});

test('CSV opens in Excel: BOM, quoting, and no formula execution', () => {
  const file = exportOne('exportCsv', article({ content: '他說 "嗨",\n換行', tags: ['a', 'b'] }), article({ content: '=1+1', status: 'expired' }));
  assert.match(file.name, /^threads-posts-.*\.csv$/);
  assert.ok(file.text.startsWith('\uFEFF"作者","內文","發文時間","儲存時間","標籤","狀態","貼文網址"\r\n'));
  assert.ok(file.text.includes('"someone","他說 ""嗨"",\n換行","2026-05-'));
  assert.ok(file.text.includes('"a、b","正常"'));
  assert.ok(file.text.includes(`"'=1+1"`));
  assert.ok(file.text.includes('"已失效"'));
});

test('exporting nothing downloads nothing', () => {
  for (const name of ['exportJson', 'exportMarkdown', 'exportCsv']) assert.equal(exportOne(name), undefined);
  assert.equal(toasts.at(-1), '沒有資料可以匯出');
});
