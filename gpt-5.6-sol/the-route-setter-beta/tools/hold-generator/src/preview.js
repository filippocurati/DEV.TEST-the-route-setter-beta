// Anteprime PNG 1280x720 con sfondo trasparente, renderizzate con three.js in Chromium headless.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const threeRoot = path.resolve(here, '../node_modules/three');

function startServer(models) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let file = null, type = 'application/octet-stream';
    if (url === '/render.html') { file = path.join(here, 'render.html'); type = 'text/html'; }
    else if (url.startsWith('/three/')) { file = path.join(threeRoot, url.slice(7)); if (!file.startsWith(threeRoot)) file = null; type = 'text/javascript'; }
    else if (url.startsWith('/model/')) { file = models[Number(url.slice(7))]; type = 'model/gltf-binary'; }
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': type });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** jobs: [{ glb, outputs: [{ file, view }] }] */
export async function renderPreviews(jobs) {
  if (!jobs.length) return;
  const models = jobs.map((j) => j.glb);
  const server = await startServer(models);
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const logs = [];
    page.on('pageerror', (e) => logs.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/render.html`);
    await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 }).catch(() => { throw new Error(`pagina di rendering non pronta: ${logs.join('; ')}`); });
    for (let i = 0; i < jobs.length; i++) {
      await page.evaluate((u) => window.loadModel(u), `/model/${i}`);
      for (const out of jobs[i].outputs) {
        const dataUrl = await page.evaluate((v) => window.renderView(v), out.view);
        fs.writeFileSync(out.file, Buffer.from(dataUrl.split(',')[1], 'base64'));
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
}
