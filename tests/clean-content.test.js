const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src/content/content.js'), 'utf8'), context);
const clean = vm.runInContext('cleanExtractedPostContent', context);
const isThreadsText = vm.runInContext('isLikelyThreadsFallbackDescription', context);

test('keeps a post line that mentions a view count', () => {
  const text = '感謝大家支持\n這篇已經有 3 萬次瀏覽了\n明天見';
  assert.equal(clean(text), text);
});

test('drops a line that is only the Threads view counter', () => {
  assert.equal(clean('今天的心得\n1.2萬次瀏覽'), '今天的心得');
  assert.equal(clean('今天的心得\n1,234 次瀏覽'), '今天的心得');
});

test('leaves ordinary posts exactly as they were written', () => {
  for (const text of [
    '活動日期：2026/12/25',
    '2026/12/25 聖誕節快樂',
    '這間拉麵我給 9/10',
    '3/4 的人都不知道這件事',
    '客服 24/7',
    '徵求日文翻譯',
    '今天看了 Lost in Translation',
    '早安 #日文翻譯',
    '大阪行程\n10月3日\n去了大阪城\n10月4日\n去了京都',
    '減脂紀錄\n3天\n瘦一公斤\n2週\n瘦兩公斤',
    '決賽比分\n3\n/\n2\n恭喜',
    '整體評分\n9/10',
    '12/25\n聖誕節快樂',
    '可約時段\n12/25\n12/26',
    'Trip notes\nMay 5\nArrived in Kyoto\n2d\nLeft again',
    '原文\nけもの\n翻譯\n野獸\n更多\n分享\n昨天\n作者',
    '1. 瀏覽\n2. 下單\n3. 付款',
    '我有 100 位粉絲 • 20 則串文，謝謝大家',
    'I hit 100 followers • 20 threads today',
    '搜尋「查看 @someone 參與的最新對話」就找得到',
    '回覆大家的問題：\n1. 店在台南\n2. 平日也要排隊…',
    '回覆一下昨天的留言，店在台南中西區...'
  ]) {
    assert.equal(clean(text), text);
  }
});

test('still removes translation labels and profile summaries that Threads adds', () => {
  for (const text of [
    '內文\n查看翻譯',
    '內文\nSee translation',
    '內文\n查看原文',
    '內文\n1,234 位粉絲 • 56 則串文',
    '內文\n12 followers • 3 threads',
    '內文\n查看 @someone 參與的最新對話',
    '內文\n在貼文中提及 @meta.ai，即可在這裡獲得解答'
  ]) {
    assert.equal(clean(text), '內文');
  }
});

test('treats only a reply box label as Threads text, not a post that starts with 回覆', () => {
  for (const label of ['回覆 pinyu.daily……', '回覆someone_1...', '回覆 @a.b…']) {
    assert.equal(isThreadsText(label), true);
  }
  for (const text of ['原文：https://example.com/a', '回覆一下昨天的留言，店在台南中西區...', '回覆大家的問題：\n1. 店在台南\n2. 平日也要排隊…', '回覆率超過九成.', 'Day 1', 'Top 10', '5/1 • 台北']) {
    assert.equal(isThreadsText(text), false);
  }
});

test('still recognises a whole block of Threads interface text', () => {
  for (const text of ['2天', '10月3日', 'Sep 22', 'May 5, 2026', '昨天', '更多', '翻譯', 'See translation', 'Translation', '1/3', '1 / 3 • 作者', '3 of 5', '圖片 1 / 4', '作者', '·', '原文：英文', '原文：西班牙文']) {
    assert.equal(isThreadsText(text), true);
  }
});
