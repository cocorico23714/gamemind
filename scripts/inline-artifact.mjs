// Turns dist/ (built with ARTIFACT=1) into one self-contained page body for artifact hosting.
import fs from 'node:fs';
import path from 'node:path';
const dist = path.resolve('dist');
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const assets = fs.readdirSync(path.join(dist, 'assets'));
const js = assets.filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(dist, 'assets', f), 'utf8'));
const css = assets.filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(dist, 'assets', f), 'utf8')).join('\n');
if (js.length !== 1) throw new Error(`expected one JS bundle, found ${js.length}`);
const links = [...html.matchAll(/<link [^>]*fonts\.(googleapis|gstatic)[^>]*>/g)].map((m) => m[0]).join('\n');
const out = [
  '<title>GameMind</title>',
  '<meta name="claude:viewport-fit-sides" content="cover">',
  '<meta name="description" content="GameMind — basketball intelligence. Read the court, make the decision, understand why.">',
  links,
  `<style>${css}</style>`,
  '<div id="root"></div>',
  `<script type="module">${js[0].replace(/<\/script/gi, '<\\/script')}</script>`,
].join('\n');
fs.mkdirSync('artifact', { recursive: true });
fs.writeFileSync('artifact/gamemind.html', out);
console.log('artifact/gamemind.html', (out.length / 1024 / 1024).toFixed(2), 'MB');
