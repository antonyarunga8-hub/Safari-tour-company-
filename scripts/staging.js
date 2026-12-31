/**
 * Makes a copy of the website and functions that belongs to the staging project, in .staging/.
 * The production files are read, never changed.
 *
 *   npm run staging:prepare   make and check the copy
 *   npm run staging:deploy    the same, then deploy it to the staging project
 *
 * The project comes from staging.config.json (not in Git). See docs/STAGING.md.
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '.staging');
const PRODUCTION = 'safari-tour-701eb';
const KEYS = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
const TEXT = /\.(html|js|css|json|txt|xml|svg|webmanifest)$/;
const BADGE = '<div style="position:fixed;left:8px;bottom:8px;z-index:9999;padding:4px 10px;border-radius:8px;background:#7f1d1d;color:#fff;font:700 13px sans-serif;pointer-events:none" role="note">Test site: requests here are not real</div>';

const stop = (message) => { throw new Error(message); };

/** What identifies production in the browser code, read from the file itself so it cannot go out of date. */
const productionConfig = (root) => {
  const source = fs.readFileSync(path.join(root, 'public/assets/js/firebase-config.js'), 'utf8');
  return Object.fromEntries([...KEYS, 'measurementId'].map((key) => {
    const found = source.match(new RegExp(`${key}: '([^']+)'`));
    return [key, found ? found[1] : stop(`${key} was not found in firebase-config.js.`)];
  }));
};

const checkConfig = (config, production) => {
  for (const key of KEYS) if (typeof config[key] !== 'string' || !/^[A-Za-z0-9:._-]{3,200}$/.test(config[key])) stop(`staging.config.json: "${key}" is missing or not valid.`);
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(config.projectId)) stop('staging.config.json: "projectId" is not a Firebase project ID.');
  for (const key of KEYS) if (config[key] === production[key] || config[key].includes(PRODUCTION)) stop(`staging.config.json: "${key}" belongs to the live project. Use the values of the staging project.`);
  if (config.projectId.startsWith('demo-')) stop('staging.config.json: names starting with "demo-" are for the emulators.');
  if (!config.authDomain.startsWith(`${config.projectId}.`) || !config.storageBucket.startsWith(`${config.projectId}.`)) stop('staging.config.json: the values belong to different projects.');
};

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  if (entry.name === 'node_modules') return [];
  return entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)];
});

const prepare = ({ config, root = ROOT, out = OUT }) => {
  const production = productionConfig(root);
  checkConfig(config, production);
  // The link goes first, so that deleting the copy can never reach the real packages.
  const link = path.join(out, 'functions/node_modules');
  if (fs.lstatSync(link, { throwIfNoEntry: false })) fs.unlinkSync(link);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  for (const name of ['public', 'functions']) {
    fs.cpSync(path.join(root, name), path.join(out, name), {
      recursive: true,
      // Settings of any project stay out. The staging ones are added below.
      filter: (from) => { const base = path.basename(from); return base !== 'node_modules' && !base.startsWith('.env') && !base.endsWith('.log'); },
    });
  }
  for (const name of ['firestore.rules', 'firestore.indexes.json', 'storage.rules']) fs.copyFileSync(path.join(root, name), path.join(out, name));
  fs.symlinkSync(path.join(root, 'functions/node_modules'), link, 'junction');
  const settings = path.join(root, 'functions', `.env.${config.projectId}`);
  if (fs.existsSync(settings)) fs.copyFileSync(settings, path.join(out, 'functions', `.env.${config.projectId}`));

  // Longer values first: the project ID is part of other ones.
  const swaps = [...KEYS, 'measurementId'].map((key) => [production[key], config[key] || '']).sort((a, b) => b[0].length - a[0].length);
  const files = walk(out).filter((file) => TEXT.test(file));
  for (const file of files) {
    const before = fs.readFileSync(file, 'utf8');
    let after = swaps.reduce((text, [from, to]) => text.replaceAll(from, to), before);
    if (file.endsWith('.html')) after = after.replace(/<\/body>/, () => `${BADGE}\n</body>`);
    if (after !== before) fs.writeFileSync(file, after);
  }

  const firebase = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));
  delete firebase.emulators;
  firebase.hosting.headers[0].headers.push({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
  fs.writeFileSync(path.join(out, 'firebase.json'), `${JSON.stringify(firebase, null, 2)}\n`);
  fs.writeFileSync(path.join(out, '.firebaserc'), `${JSON.stringify({ projects: { default: config.projectId } }, null, 2)}\n`);
  fs.writeFileSync(path.join(out, 'public/robots.txt'), 'User-agent: *\nDisallow: /\n');

  const left = [];
  for (const file of walk(out).filter((f) => TEXT.test(f) || f.endsWith('.rules') || f.endsWith('.firebaserc'))) {
    const text = fs.readFileSync(file, 'utf8');
    if (Object.values(production).some((value) => text.includes(value))) left.push(path.relative(out, file));
  }
  if (left.length) stop(`The copy still names the live project in: ${left.join(', ')}. Nothing was deployed.`);
  if (!fs.readFileSync(path.join(out, 'public/assets/js/firebase-config.js'), 'utf8').includes(config.apiKey)) stop('The website copy does not name the staging project. Nothing was deployed.');
  const portal = walk(path.join(out, 'public/admin')).filter((f) => f.endsWith('.js'));
  if (!portal.some((f) => fs.readFileSync(f, 'utf8').includes(config.apiKey))) stop('The staff portal copy does not name the staging project. Run "npm run build" first.');
  return { projectId: config.projectId, email: fs.existsSync(settings) };
};

const deploy = (projectId) => {
  const tool = path.join(ROOT, 'node_modules/firebase-tools/lib/bin/firebase.js');
  // The website comes last: it needs the functions and rules.
  for (const part of ['firestore,storage', 'functions', 'hosting']) {
    console.log(`\nDeploying ${part} to ${projectId}`);
    const { status } = spawnSync(process.execPath, [tool, 'deploy', '--only', part, '--project', projectId, '--config', path.join(OUT, 'firebase.json')], { cwd: OUT, stdio: 'inherit' });
    if (status !== 0) stop(`Deploying ${part} did not finish. What came before it is on the staging project. Production was not touched.`);
  }
};

const main = () => {
  const file = path.join(ROOT, 'staging.config.json');
  if (!fs.existsSync(file)) stop('staging.config.json is missing. Copy staging.config.example.json and fill in the values of the staging project. See docs/STAGING.md.');
  const { projectId, email } = prepare({ config: JSON.parse(fs.readFileSync(file, 'utf8')) });
  console.log(`The copy for ${projectId} is ready in .staging/ and does not name the live project.`);
  console.log(email ? `It uses functions/.env.${projectId}, so connected services can send real messages.` : 'It has no service settings, so it sends no email or WhatsApp message.');
  if (process.argv.includes('--deploy')) {
    deploy(projectId);
    console.log(`\nStaging is online: https://${projectId}.web.app`);
  }
};

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message); process.exit(1); }
}
module.exports = { prepare, productionConfig };
