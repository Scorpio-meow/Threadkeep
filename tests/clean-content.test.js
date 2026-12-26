const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/content/content.js'), 'utf8'), context);
const clean = vm.runInContext('cleanExtractedPostContent', context);

test('keeps a post line that mentions a view count', () => {
  const text = '感謝大家支持\n這篇已經有 3 萬次瀏覽了\n明天見';
  assert.equal(clean(text), text);
});

test('drops a line that is only the Threads view counter', () => {
  assert.equal(clean('今天的心得\n1.2萬次瀏覽'), '今天的心得');
  assert.equal(clean('今天的心得\n1,234 次瀏覽'), '今天的心得');
});
