// Smoke end-to-end del kit: genera parete e prese, avvia lo stack, simula l'utente, scrive il report.
// Uso:  node scenario.mjs            (porte 5190/5090, TRS_API_DIR obbligatoria)
//       TRS_DRY=1 node scenario.mjs   -> genera solo parete e prese e stampa la geometria.
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWall } from '../kit/wall-builder.mjs';
import { generateHolds } from '../kit/hold-generator.mjs';
import { withStack } from '../kit/stack.mjs';
import { openApp } from '../kit/user-sim.mjs';
import { createReport } from '../kit/report.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const shotsDir = join(root, 'screenshots');
rmSync(shotsDir, { recursive: true, force: true });

// 1. Parete alta 15 m: in basso pannello verticale 3x3 m + pannello strapiombante 20 gradi + volume piramidale;
//    sopra, fino a 15 m, la colonna V resta verticale e la colonna S prosegue strapiombante a 10 gradi.
const WALL_TOP = 15;
const S_LOW_TOP = 3 * Math.cos((20 * Math.PI) / 180); // quota raggiunta dal pannello S/0
const wall = writeWall(root, {
  name: 'wall-0-smoke',
  columns: [
    { id: 'V', width: 3, bands: [{ height: 3, tilt: 0 }, { height: WALL_TOP - 3, tilt: 0 }] },
    { id: 'S', width: 3, bands: [{ height: 3, tilt: 20 }, { height: (WALL_TOP - S_LOW_TOP) / Math.cos((10 * Math.PI) / 180), tilt: 10 }] },
  ],
  volumes: [{ id: 'PIR', type: 'pyramid', on: 'V/0', u: 0.5, v: 0.6, size: [1.0, 1.0, 0.4] }],
});
// 2. Prese: 5 tipi diversi, seed fisso.
const holds = generateHolds(root, { seed: 42, types: ['jug', 'crimp', 'sloper', 'foot', 'pinch'] });
if (process.env.TRS_DRY) { // solo parete e prese: stampa la geometria ed esce senza avviare lo stack
  console.log('bounds', wall.bounds, 'warnings', wall.warnings);
  for (const face of wall.faces) console.log(face.id.padEnd(14), face.kind.padEnd(12), 'tilt', String(face.tiltDeg).padStart(7), 'area', face.area.toFixed(2));
  process.exit(0);
}
const report = createReport({ root, scenario: 'smoke', wall, holds });

await withStack({ root, frontendPort: Number(process.env.TRS_FRONTEND_PORT ?? 5190), backendPort: Number(process.env.TRS_BACKEND_PORT ?? 5090) }, async (stack) => {
  report.note(`Collider: ${stack.holds.map((hold) => `${hold.id}=${hold.colliderStatus}`).join(', ')}`);
  const sim = await openApp({ url: stack.frontendUrl, shotsDir, wallTriangles: wall.triangles });
  const shot = async (name, caption) => report.shot(await sim.screenshot(name), caption);
  try {
    report.add(sim.ready);
    await shot('parete-caricata', 'Parete appena caricata');
    if (!sim.ready.ok) return;

    // 3. Utilizza + Aggancia su pannello verticale, strapiombo e faccia del volume.
    const targets = [
      ['Hold1', wall.face('V/0').at(0.2, 0.3)],
      ['Hold2', wall.face('S/0').at(0.5, 0.5)],
      ['Hold3', wall.face('PIR/1').at(0.3, 0.3)],
      ['Hold4', wall.face('V/0').at(0.8, 0.25)],
      ['Hold5', wall.face('S/0').at(0.3, 0.75)],
    ];
    for (const [id, target] of targets) {
      report.add(await sim.useHold(id));
      report.add(await sim.attachAt(id, target, { distance: 2.5 }));
      await shot(`aggancio-${id}`, `${id} agganciata su ${target.faceId}`);
    }
    // Viste di profilo: le prese devono poggiare col retro sulla superficie, senza affondare ne capovolgersi.
    for (const [id, azimuth] of [['Hold1', 80], ['Hold2', 80], ['Hold3', -70], ['Hold5', -80]]) {
      report.add(await sim.focusHold(id, { distance: 0.8 }));
      await shot(`fronte-${id}`, `${id} vista di fronte da 0.8 m`);
      report.add(await sim.orbit(azimuth, 0));
      await shot(`profilo-${id}`, `${id} vista di profilo`);
    }

    // 4. Sposta: click freccia, drag freccia, drag libero (anche fra pannelli).
    report.add(await sim.focusHold('Hold1', { distance: 1.5 }));
    report.add(await sim.moveStep('Hold1', 'right', 5));
    report.add(await sim.moveStep('Hold1', 'up', 3));
    report.add(await sim.moveDragArrow('Hold1', 'left', 90));
    report.add(await sim.moveDragFree('Hold1', { dx: 120, dy: -60 }));
    await shot('dopo-sposta', 'Hold1 dopo click, drag freccia e drag libero');
    report.add(await sim.aimAt(wall.face('V/0').at(0.9, 0.5), { distance: 4 }));
    report.add(await sim.moveDragFree('Hold4', wall.face('S/0').at(0.15, 0.3)), { faceId: 'S/0', label: 'cambio pannello V→S' });
    await shot('drag-fra-pannelli', 'Hold4 trascinata dal verticale allo strapiombo');

    // 5. Ruota: click e drag.
    report.add(await sim.focusHold('Hold5', { distance: 1.5 }));
    report.add(await sim.rotateStep('Hold5', 'clockwise', 10));
    report.add(await sim.rotateDrag('Hold5', 60));
    await shot('dopo-ruota', 'Hold5 ruotata');
    report.add(await sim.details('Hold5', 'dettagli-hold5'));

    // 6. Sgancia, Rimuovi, Escape, Genera immagine.
    report.add(await sim.detach('Hold2'));
    await shot('dopo-sgancia', 'Hold2 sganciata');
    report.add(await sim.remove('Hold2'));
    report.add(await sim.escape());
    report.add(await sim.aimAt(wall.face('V/0').at(0.75, 0.5), { distance: 8 }));
    report.add(await sim.generateImage(join(shotsDir, 'guida.jpg')));
    report.shot(join(shotsDir, 'guida.jpg'), 'JPG prodotto da Genera immagine');
    await shot('finale', 'Stato finale');
  } finally {
    report.finish({ errors: sim.errors });
    await sim.close();
  }
});
console.log(`Report: ${join(root, 'REPORT.md')}`);
