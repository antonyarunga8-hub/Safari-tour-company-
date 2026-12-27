/**
 * Copies scripts/layout/*.html into every public page, between
 *   <!-- layout:NAME --> and <!-- /layout:NAME -->
 *
 *   node scripts/sync-layout.js           update pages
 *   node scripts/sync-layout.js --check   fail if a page is out of date (used by CI)
 */
const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', 'public');
const LAYOUT = path.join(__dirname, 'layout');
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const parts = fs.readdirSync(LAYOUT).map((f) => [path.basename(f, '.html'), read(path.join(LAYOUT, f)).trim()]);
const check = process.argv.includes('--check');
let stale = 0;

for (const file of fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.html'))) {
  const target = path.join(PUBLIC, file);
  const before = read(target);
  let after = before;
  for (const [name, html] of parts) {
    const block = new RegExp(`<!-- layout:${name} -->[\\s\\S]*?<!-- /layout:${name} -->`);
    if (!block.test(after)) {
      console.error(`${file}: missing the "${name}" layout markers`);
      process.exitCode = 1;
      continue;
    }
    after = after.replace(block, () => `<!-- layout:${name} -->\n${html}\n<!-- /layout:${name} -->`);
  }
  if (after === before) continue;
  stale++;
  if (check) console.error(`${file}: navigation or footer is out of date. Run: npm run layout`);
  else fs.writeFileSync(target, after);
}
if (check && stale) process.exitCode = 1;
if (!process.exitCode) console.log(check ? 'Layout is in sync.' : `${stale} page(s) updated.`);
