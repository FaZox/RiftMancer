/**
 * Screen tests (lot 11.3): npm run test:e2e
 * Runs tests/e2e/parcours.cjs in Electron on the built app (dist/, made by
 * `npm run build`; `--build` builds it first). The test photo — a catalogue
 * card laid slightly askew on a table — is made here, nothing is downloaded.
 * Screenshots of a failed journey: test-results/e2e/.
 */
import { spawnSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';

const root = resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
const CARD_ID = 'ogn-066-298';

if (process.argv.includes('--build')) {
  const r = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', shell: true });
  if (r.status) process.exit(r.status);
}
if (!existsSync(join(root, 'dist/index.html')) || !existsSync(join(root, 'dist/models'))) {
  console.error('Appli non construite : lancez « npm run build » (ou npm run test:e2e -- --build).');
  process.exit(1);
}

// The test photo: the card, 30 % of the width, turned by 4°, on a dark table
const card = JSON.parse(readFileSync(join(root, 'public/card-hashes.json'), 'utf8')).cards.find(c => c.id === CARD_ID);
const dir = join(tmpdir(), 'riftbound-e2e');
mkdirSync(dir, { recursive: true });
const image = join(dir, 'photo-test.jpg');
const art = await sharp(join(root, 'public/cards', `${CARD_ID}.webp`)).resize({ width: 380 })
  .rotate(4, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
await sharp({ create: { width: 1280, height: 960, channels: 3, background: '#2b2620' } })
  .composite([{ input: art, gravity: 'center' }]).jpeg({ quality: 90 }).toFile(image);

const batchImage=join(dir,'photo-lot-dix.jpg');
const batchIds=Array.from({length:10},(_,i)=>i<8?CARD_ID:'ogn-066a-298');
const batchArt=await Promise.all(batchIds.map(async (id,i)=>({input:await sharp(join(root,'public/cards',id+'.webp')).resize({width:250,height:350,fit:'fill'}).png().toBuffer(),left:30+(i%5)*290,top:30+Math.floor(i/5)*400})));
await sharp({create:{width:1480,height:800,channels:3,background:'#2b2620'}}).composite(batchArt).jpeg({quality:95}).toFile(batchImage);

// A separate build exercises the real boundary with a deferred export adapter.
// This harness is never included in the shipped app.
if (!process.argv.some(arg => arg.startsWith('--only=') && !decodeURIComponent(arg).includes('Secours'))) {
  const { build } = await import('vite');
  await build({ configFile: false, root: join(root,'tests/e2e/rescue'), base: './', logLevel: 'error',
    plugins: [{ name:'rescue-deferred-export', enforce:'pre',
      resolveId(source, importer) { if (importer?.endsWith('/RescueScreen.jsx') && source.endsWith('/localBackup.js')) return '\0deferred-backup'; },
      load(id) { if(id==='\0deferred-backup') return 'export const exportBackup = () => new Promise((resolve,reject) => { window.uxResolveExport=()=>resolve({copies:1,where:"test"});window.uxRejectExport=()=>reject(new Error("UX export failure")); });'; }
    }], build: {outDir:join(root,'test-results/ux-plan/rescue-app'), emptyOutDir:true} });
}

const electron = createRequire(import.meta.url)('electron');
const onlyArg = process.argv.find(arg => arg.startsWith('--only='))?.slice('--only='.length);
const env = { ...process.env, DIST: join(root, 'dist'), IMAGE: image, BATCH_IMAGE:batchImage, CARD: card.nameFr || card.name, OUT: join(root, 'test-results/e2e'), ...(onlyArg ? { ONLY: decodeURIComponent(onlyArg) } : {}) };
delete env.ELECTRON_RUN_AS_NODE; // set by some tools: Electron would start as plain Node
const child = spawn(electron, [join(root, 'tests/e2e/parcours.cjs')], {
  cwd: root,
  stdio: 'inherit',
  env,
});
child.on('exit', (code) => process.exit(code ?? 1));
