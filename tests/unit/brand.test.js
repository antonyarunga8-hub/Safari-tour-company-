/** The logo files exist, the website uses the same drawings as the masters, and no picture link is broken. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '../..');
const file = (...name) => path.join(root, ...name);
const pages = fs.readdirSync(file('public')).filter((f) => f.endsWith('.html'));

test('brand: website copies are the same as the masters in assets/brand', () => {
  for (const name of fs.readdirSync(file('public/assets/brand')).filter((f) => f !== 'email-logo.png')) {
    assert.ok(fs.readFileSync(file('public/assets/brand', name)).equals(fs.readFileSync(file('assets/brand', name))), name);
  }
});

test('brand: every page has the icons, the manifest, and pictures that exist', () => {
  for (const page of [...pages, 'admin/index.html']) {
    const html = fs.readFileSync(file('public', page), 'utf8');
    assert.match(html, /href="\/assets\/brand\/favicon\.svg"/, page);
    if (page !== 'admin/index.html') assert.match(html, /href="\/site\.webmanifest"/, page);
    for (const [, link] of html.matchAll(/(?:src|href)="(\/assets\/[^"?#]+)/g)) assert.ok(fs.existsSync(file('public', link)), `${page}: ${link}`);
  }
  for (const { src } of JSON.parse(fs.readFileSync(file('public/site.webmanifest'), 'utf8')).icons) assert.ok(fs.existsSync(file('public', src)), src);
});

test('documents: pictures and links to files in the README and docs exist', () => {
  const documents = ['README.md', ...fs.readdirSync(file('docs'), { recursive: true }).map((f) => path.join('docs', f)), ...fs.readdirSync(file('assets'), { recursive: true }).map((f) => path.join('assets', f))].filter((f) => f.endsWith('.md'));
  for (const name of documents) {
    const text = fs.readFileSync(file(name), 'utf8').replace(/```[\s\S]*?```/g, '');
    for (const [, a, b] of text.matchAll(/\]\(([^)\s]+)\)|(?:src|srcset|href)="([^"]+)"/g)) {
      const link = decodeURI(a || b).split('#')[0];
      if (!link || /^(https?|mailto|tel):/.test(link)) continue;
      assert.ok(fs.existsSync(path.join(path.dirname(file(name)), link)), `${name}: ${link}`);
    }
  }
});
