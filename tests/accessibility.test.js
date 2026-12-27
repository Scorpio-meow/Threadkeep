const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');
const post = (code, fields = {}) => ({ id: code, postLink: `https://www.threads.com/@a/post/${code}`, author: 'amy', tags: [], content: code, timestamp: '2026-09-01T04:00:00.000Z', timestampTitle: '2026年9月1日', savedAt: '2026-01-01T00:00:00.000Z', ...fields });
const LONG_TEXT = '很長的內文。'.repeat(40);

function openPage(name) {
  const elements = new Map();
  const document = { activeElement: null, addEventListener() {}, querySelectorAll: () => [] };
  document.createElement = (tagName) => {
    const classes = new Set();
    const attributes = {};
    const listeners = {};
    let ownText = '';
    const element = {
      tagName, parent: null, children: [], dataset: {}, style: { setProperty() {} }, isConnected: true, disabled: false, listeners,
      classList: { add: item => classes.add(item), remove: item => classes.delete(item), contains: item => classes.has(item), toggle: (item, on) => (on ? classes.add(item) : classes.delete(item)) },
      get className() { return [...classes].join(' '); },
      set className(value) { classes.clear(); value.split(' ').filter(Boolean).forEach(item => classes.add(item)); },
      get textContent() { return ownText + element.children.map(child => child.textContent).join(''); },
      set textContent(value) { ownText = String(value); element.children = []; },
      get previousElementSibling() { return element.parent.children[element.parent.children.indexOf(element) - 1]; },
      setAttribute: (key, value) => { attributes[key] = value; },
      getAttribute: key => attributes[key] ?? null,
      addEventListener: (type, listener) => { listeners[type] = listener; },
      removeEventListener() {},
      append: (...items) => items.forEach((item) => { item.parent = element; element.children.push(item); }),
      appendChild: item => element.append(item),
      contains: item => item === element || element.children.some(child => child.contains(item)),
      closest: selector => (`#${element.id}` === selector || classes.has(selector.slice(1)) || (selector === '[data-action]' && element.dataset.action) ? element : element.parent?.closest(selector) ?? null),
      checkVisibility: () => !classes.has('is-hidden') && (element.parent?.checkVisibility() ?? true),
      focus: () => { if (!element.disabled && element.checkVisibility()) document.activeElement = element; },
      find: matches => (matches(element) ? element : element.children.map(child => child.find(matches)).find(Boolean))
    };
    return element;
  };
  document.body = document.createElement('body');
  document.getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, Object.assign(document.createElement('div'), { id }));
    return elements.get(id);
  };
  const context = vm.createContext({
    URL, Intl, console: { ...console, log() {} }, setTimeout, clearTimeout, document,
    window: { addEventListener() {}, removeEventListener() {} },
    ResizeObserver: class {},
    chrome: { tabs: { create: async () => ({ id: 1 }), get: async () => ({ id: 1 }), remove: async () => {} } }
  });
  for (const file of ['src/shared/article-store.js', 'src/shared/article-list.js', 'src/shared/ui.js', `src/${name}/${name}.js`]) {
    vm.runInContext(read(file), context, { filename: file });
  }
  const page = { document, context, byId: document.getElementById, run: code => vm.runInContext(code, context) };
  page.run('cloneCardIcon = () => document.createElement("svg"); playSound = () => {}; showToast = () => {};');
  page.card = (article) => {
    context.article = article;
    return page.run('allArticles = [article]; createArticleCard(article)');
  };
  return page;
}

const css = { ui: read('src/shared/ui.css'), dashboard: read('src/dashboard/dashboard.css') };

function getDeclarations(source, selector) {
  const block = source.split('}').find(part => part.split('{')[0].split(',').some(item => item.trim() === selector));
  assert.ok(block, `no rule for ${selector}`);
  return Object.fromEntries(block.split('{').at(-1).split(';').map(line => line.split(':').map(part => part.trim())).filter(pair => pair.length === 2));
}

function getColor(value, theme) {
  const token = value.match(/^var\((--[\w-]+)\)$/)[1];
  const colors = css.ui.match(new RegExp(`${token}: light-dark\\((#\\w{6}), (#\\w{6})\\)`));
  return colors[theme === 'light' ? 1 : 2].match(/\w\w/g).map(part => parseInt(part, 16));
}

function getContrast(front, back, opacity = 1) {
  const getLuminance = color => color.map(part => part / 255)
    .map(part => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
    .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
  const [light, dark] = [front.map((part, index) => part * opacity + back[index] * (1 - opacity)), back].map(getLuminance).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

test('the focus outline of the undo button stands out from the toast in both themes', () => {
  const outline = getDeclarations(css.ui, '.toast-undo-btn:focus-visible')['outline-color'];
  const { background } = getDeclarations(css.ui, '.toast');
  for (const theme of ['light', 'dark']) {
    const contrast = getContrast(getColor(outline, theme), getColor(background, theme));
    assert.ok(contrast >= 3, `${theme}: ${contrast}`);
  }
});

test('the post counts on the sidebar tags are readable in both themes and every state', () => {
  const { color } = getDeclarations(css.dashboard, '.cloud-chip');
  const pressed = getDeclarations(css.ui, '.tag-chip[aria-pressed="true"]');
  const count = getDeclarations(css.dashboard, '.cloud-chip.tag-chip .cloud-count');
  assert.equal(count.color, 'inherit');
  const states = {
    normal: [color, getDeclarations(css.ui, '.tag-chip').background],
    hover: [color, getDeclarations(css.ui, 'button.tag-chip:hover').background],
    pressed: [pressed.color, pressed.background],
    'pressed and hover': [pressed.color, getDeclarations(css.ui, 'button.tag-chip[aria-pressed="true"]:hover').background]
  };
  for (const theme of ['light', 'dark']) {
    for (const [state, [front, back]] of Object.entries(states)) {
      const contrast = getContrast(getColor(front, theme), getColor(back, theme), Number(count.opacity ?? 1));
      assert.ok(contrast >= 4.5, `${theme}, ${state}: ${contrast}`);
    }
  }
});

test('the overwrite confirmation says that images and videos are deleted too', async () => {
  for (const name of ['dashboard', 'popup']) {
    const page = openPage(name);
    const messages = [];
    page.context.confirmWith = (title, message) => messages.push(message);
    page.run('allArticles = [1, 2]; showConfirm = async (title, message) => { confirmWith(title, message); return false; };');
    if (name === 'dashboard') {
      page.run('setupModalListeners(); activateModal = () => {}; deactivateModal = () => {}; showImportModal(1);');
      await page.byId('importModeOverwrite').listeners.click();
    } else {
      page.run('openModal = () => {}; closeModal = () => {}; showImportModeChoice(1);');
      await page.byId('importModeOverwriteBtn').listeners.click();
    }
    assert.equal(messages.length, 1);
    assert.match(messages[0], /2 篇貼文.*沒有的貼文，圖片和影片也會一起刪除。此動作無法復原/, name);
  }
});

test('focus moves to the pause button when an update starts, and never disappears when it ends', async () => {
  const runs = [
    { from: 'updateTimestampsBtn', running: 'pauseUpdateBtn', ended: 'updateTimestampsBtn' },
    { from: 'updateTimestampsBtn', running: 'pauseUpdateBtn', during: page => page.byId('cancelUpdateBtn').listeners.click(), ended: 'updateTimestampsBtn' },
    { from: 'updateTimestampsBtn', running: 'pauseUpdateBtn', during: page => page.byId('searchInput').focus(), ended: 'searchInput' },
    { from: 'updateTimestampsBtn', running: 'pauseUpdateBtn', during: (page) => { page.document.activeElement = page.document.body; }, ended: undefined },
    { from: 'batchUpdateBtn', selected: ['A'], running: 'batchUpdateBtn', ended: 'selectAllCheckbox' },
    { from: 'updateTimestampsBtn', selected: ['A'], running: 'pauseUpdateBtn', ended: 'updateTimestampsBtn' }
  ];
  for (const { from, selected = [], running, during, ended } of runs) {
    const page = openPage('dashboard');
    page.byId('updateControlsContainer').append(page.byId('pauseUpdateBtn'), page.byId('cancelUpdateBtn'));
    page.byId('updateControlsContainer').classList.add('is-hidden');
    page.byId('batchActionsContainer').append(page.byId('batchUpdateBtn'));
    Object.assign(page.context, {
      saved: [post('A'), post('B')],
      selected,
      onFetch: () => {
        if (page.started) return;
        page.started = page.document.activeElement.id;
        during?.(page);
      }
    });
    page.run(`
      allArticles = saved; filteredArticles = saved; selectedArticleIds = new Set(selected);
      setupExportButtons = () => {}; setupEventListeners();
      showConfirm = async () => true;
      createProgressToast = () => ({ update() {}, finish() {} });
      calculateStatistics = () => {}; refreshRenderedCard = () => {}; mergeArticleUpdates = async () => {};
      applyFilters = () => document.getElementById('batchActionsContainer').classList.toggle('is-hidden', selectedArticleIds.size === 0);
      applyFilters();
      fetchPostInfoWithReusableTab = async () => { onFetch(); return null; };
    `);
    page.byId(from).focus();
    await page.run('updateAllTimestamps()');
    assert.equal(page.started, running, `running, from ${from}`);
    assert.equal(page.document.activeElement.id, ended, `ended, from ${from}`);
  }
});

test('the button that expands the text says which post it belongs to and whether it is open', () => {
  const page = openPage('dashboard');
  const card = page.card(post('A', { content: LONG_TEXT }));
  const button = card.find(element => element.dataset.action === 'toggle-expand');
  const collapse = card.find(element => element.classList.contains('card-body-collapse'));
  const state = () => [button.textContent, button.getAttribute('aria-label'), button.getAttribute('aria-expanded'), collapse.dataset.expanded];
  const click = () => {
    page.context.event = { target: button, currentTarget: card };
    page.run('handleArticleListClick(event)');
  };
  const collapsed = ['展開全文', '展開全文：amy 於 2026年9月1日發布的貼文', 'false', 'false'];
  assert.deepEqual(state(), collapsed);
  click();
  assert.deepEqual(state(), ['收起全文', '收起全文：amy 於 2026年9月1日發布的貼文', 'true', 'true']);
  click();
  assert.deepEqual(state(), collapsed);
});

test('the popup and the dashboard both write out why a post is gone', () => {
  for (const name of ['popup', 'dashboard']) {
    const page = openPage(name);
    const getBadge = fields => page.card(post('A', { status: 'expired', ...fields })).find(element => element.classList.contains('badge-danger')).textContent;
    assert.equal(getBadge({ expiredReason: 'post-not-found' }), '已失效：post-not-found', name);
    assert.equal(getBadge({}), '已失效：無法解析', name);
  }
});
