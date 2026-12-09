// Sonda: un diedro perfettamente SIMMETRICO ha lo spigolo interno esattamente sul centro (x) del bounding box.
// L'app cerca il "punto frontale" con un raggio lungo -Z dal centro: qui cade sullo spigolo condiviso da due pannelli.
// Uso: node probe-simmetrico.mjs   (porte 5193/5093; scrive in ./probe-simmetrico/)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWall } from '../kit/wall-builder.mjs';
import { withStack } from '../kit/stack.mjs';
import { openApp } from '../kit/user-sim.mjs';
import { diedroTettoSpec } from './wall-def.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, 'probe-simmetrico');
const { spec } = diedroTettoSpec({ leftAngle: 50, rightAngle: 50, leftWidth: 2.1, rightWidth: 2.1, volumes: false });
const wall = writeWall(root, { ...spec, name: 'probe-simmetrico' });
console.log('warnings kit:', wall.warnings, 'centro bbox:', wall.bounds.center);
await withStack({ root, frontendPort: 5193, backendPort: 5093 }, async (stack) => {
  const sim = await openApp({ url: stack.frontendUrl, shotsDir: join(root, 'screenshots'), wallTriangles: wall.triangles, readyTimeoutMs: 40_000 });
  try {
    console.log('ready:', JSON.stringify(sim.ready));
    const scene = await sim.state();
    console.log('wallFrontReference:', scene?.wallFrontReference, 'errors:', JSON.stringify(sim.errors));
    await sim.screenshot('probe');
  } finally { await sim.close(); }
});
