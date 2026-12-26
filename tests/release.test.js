const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const sourceFiles = (extension) => fs.readdirSync(path.join(root, 'src'), { recursive: true })
  .map((file) => path.posix.join('src', file.replaceAll('\\', '/')))
  .filter((file) => file.endsWith(extension));
const manifest = JSON.parse(read('manifest.json'));

test('every document states the version in manifest.json', () => {
  const { version } = manifest;
  const [, latest, date] = read('CHANGELOG.md').match(/^## \[(\d+\.\d+\.\d+)\] - (\d{4}-\d{2}-\d{2})$/m);
  assert.equal(latest, version, 'CHANGELOG.md');

  const expected = {
    'README.md': [
      `badge/version-${version}-blue`,
      `目前版本是 **${version}**`,
      `CHANGELOG.md#${version.replaceAll('.', '')}---${date}`,
    ],
    'llms.txt': [`- Current Version: ${version} `],
    '.github/SECURITY.md': [`| ${version.split('.').slice(0, 2).join('.')}.x（\`main\` 最新版） |`],
    'ACCESSIBILITY.md': [`本聲明適用於 ${version} 版`],
  };
  for (const [file, texts] of Object.entries(expected)) {
    const content = read(file);
    for (const text of texts) assert.ok(content.includes(text), `${file} should contain: ${text}`);
  }
});

test('every script in the extension parses', () => {
  for (const file of sourceFiles('.js')) {
    assert.doesNotThrow(() => new vm.Script(read(file), { filename: file }), file);
  }
});

test('every file the extension loads exists with the same letter case', () => {
  const loaded = new Set([
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.options_page,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon ?? {}),
    ...manifest.content_scripts.flatMap(({ js = [], css = [] }) => [...js, ...css]),
    ...manifest.web_accessible_resources.flatMap(({ resources }) => resources),
  ]);
  const resolve = (url, from) => (url.startsWith('/') ? url.slice(1) : path.posix.join(path.posix.dirname(from), url));
  for (const file of sourceFiles('.html')) {
    for (const [, url] of read(file).matchAll(/\b(?:src|href)="([^"#:]+)"/g)) loaded.add(resolve(url, file));
  }
  for (const file of sourceFiles('.js')) {
    for (const [, url] of read(file).matchAll(/["']\/?((?:icons|images|sounds|src)\/[\w./-]+\.\w+)["']/g)) loaded.add(url);
    for (const [, args] of read(file).matchAll(/importScripts\(([^)]*)\)/g)) {
      for (const [, url] of args.matchAll(/["']([^"']+)["']/g)) loaded.add(resolve(url, file));
    }
  }
  assert.ok(loaded.size > 20, `only ${loaded.size} files found`);
  for (const file of loaded) {
    const folder = path.join(root, path.dirname(file));
    assert.ok(fs.existsSync(folder) && fs.readdirSync(folder).includes(path.basename(file)), file);
  }
});
