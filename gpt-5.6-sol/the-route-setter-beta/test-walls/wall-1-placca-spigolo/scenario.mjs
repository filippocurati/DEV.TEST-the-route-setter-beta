// Parete 1: PLACCA APPOGGIATA + VERTICALE CON SPIGOLO, alta 15 m (sopra 3.9 m leggero strapiombo), 3 volumi grandi, 20 prese (seed 101).
// Uso:  $env:TRS_API_DIR = '...\api-publish' ; node scenario.mjs      (porte 5191/5091)
//       TRS_DRY=1 node scenario.mjs   -> genera solo parete e prese e stampa la geometria.
import { appendFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWall } from '../kit/wall-builder.mjs';
import { generateHolds } from '../kit/hold-generator.mjs';
import { withStack } from '../kit/stack.mjs';
import { openApp } from '../kit/user-sim.mjs';
import { createReport } from '../kit/report.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const shotsDir = join(root, 'screenshots');
const FRONTEND_PORT = 5191;
const BACKEND_PORT = 5091;
rmSync(shotsDir, { recursive: true, force: true });

// ---------------------------------------------------------------------------------------------
// 1. PARETE. Pannelli espliciti (`panels`) perche lo spigolo fra una placca inclinata e un pannello
//    verticale ruotato in pianta e una retta obliqua: con `columns` i bordi non combacerebbero.
// ---------------------------------------------------------------------------------------------
const rad = (deg) => (deg * Math.PI) / 180;
const add = (a, b) => a.map((value, i) => value + b[i]);
const mul = (a, k) => a.map((value) => value * k);
const norm = (a) => mul(a, 1 / Math.hypot(...a));

const SLAB_WIDTH = 2.2;        // larghezza al piede della placca
const VERT_WIDTH = 1.9;        // larghezza al piede del pannello verticale
const TURN = -50;              // gradi in pianta: spigolo convesso (il pannello destro scappa indietro)
const Y1 = 2.3;                // quota del cambio di pendenza
const Y2 = 3.9;                // quota del bordo alto della placca (sopra prosegue fino a 15 m)
const Y3 = 15;                 // sommita della parete
const SLAB_TILT = [-10, -4, 6.5]; // placca: appoggio 10 gradi sotto, 4 gradi sopra; oltre Y2 strapiombo 6.5 gradi
const VERT_TILT = [0, 5, 10];     // destra: verticale sotto, 5 gradi sopra; oltre Y2 strapiombo 10 gradi
// Oltre Y2 le pendenze sono scelte perche lo spigolo resti quasi verticale in pianta (tan 6.5 ~ cos 50 * tan 10):
// la larghezza delle due facce resta circa quella che hanno a Y2.

const heading = [Math.cos(rad(TURN)), 0, Math.sin(rad(TURN))];
const outward = [-Math.sin(rad(TURN)), 0, Math.cos(rad(TURN))];
const z1 = -Math.tan(rad(-SLAB_TILT[0])) * Y1;
const z2 = z1 - Math.tan(rad(-SLAB_TILT[1])) * (Y2 - Y1);
const A0 = [SLAB_WIDTH, 0, 0];
const R0 = add(A0, mul(heading, VERT_WIDTH));
// Spigolo: intersezione piano placca / piano destro alla quota Y1 e Y2.
const s1 = z1 / heading[2];
const A1 = add(add(A0, mul(heading, s1)), [0, Y1, 0]);
const R1 = add(R0, [0, Y1, 0]);
const upRight = add(mul([0, 1, 0], Math.cos(rad(VERT_TILT[1]))), mul(outward, Math.sin(rad(VERT_TILT[1]))));
const t2 = (Y2 - Y1) / Math.cos(rad(VERT_TILT[1]));
const s2 = ((z2 - z1) - t2 * upRight[2]) / heading[2];
const A2 = add(add(A1, mul(heading, s2)), mul(upRight, t2));
const R2 = add(R1, mul(upRight, t2));
const z3 = z2 + Math.tan(rad(SLAB_TILT[2])) * (Y3 - Y2);
const upRight3 = add(mul([0, 1, 0], Math.cos(rad(VERT_TILT[2]))), mul(outward, Math.sin(rad(VERT_TILT[2]))));
const t3 = (Y3 - Y2) / Math.cos(rad(VERT_TILT[2]));
const s3 = ((z3 - z2) - t3 * upRight3[2]) / heading[2];
const A3 = add(add(A2, mul(heading, s3)), mul(upRight3, t3));
const R3 = add(R2, mul(upRight3, t3));

const wall = writeWall(root, {
  name: 'wall-1-placca-spigolo',
  panels: [
    { id: 'PLACCA-BASSA', vertices: [[0, 0, 0], A0, A1, [0, Y1, z1]], color: '#9aa7b2' },
    { id: 'PLACCA-ALTA', vertices: [[0, Y1, z1], A1, A2, [0, Y2, z2]], color: '#b3a58c' },
    { id: 'VERT-BASSO', vertices: [A0, R0, R1, A1], color: '#86a394' },
    { id: 'VERT-ALTO', vertices: [A1, R1, R2, A2], color: '#a590b3' },
    { id: 'PLACCA-SOMMITA', vertices: [[0, Y2, z2], A2, A3, [0, Y3, z3]], color: '#8d99a6' },
    { id: 'VERT-SOMMITA', vertices: [A2, R2, R3, A3], color: '#a3927c' },
  ],
  volumes: [
    // Piramide grande (rif. Nicros "Large Pyramid" 36x36x12 in = 0.91x0.91x0.30 m) sulla placca bassa.
    { id: 'PIR', type: 'pyramid', on: 'PLACCA-BASSA', u: 0.42, v: 0.56, size: [0.9, 0.9, 0.3], rotation: 15 },
    // Prisma asimmetrico alto 1.1 m sul verticale basso.
    { id: 'PRI', type: 'prism', on: 'VERT-BASSO', u: 0.55, v: 0.5, size: [0.7, 1.1, 0.3], ridge: 0.1 },
    // Piramide triangolare da 1 m sulla placca alta, vicino allo spigolo.
    { id: 'TRI', type: 'pyramid', sides: 3, on: 'PLACCA-ALTA', u: 0.62, v: 0.48, size: [1.0, 1.0, 0.3] },
  ],
});
const HOLD_TYPES = [
  'jug', 'crimp', 'sloper', 'pinch', 'pocket', 'foot', 'macro', 'blob', 'rail', 'flat',
  'horn', 'dual', 'duotex', 'foot', 'foot', 'crimp', 'jug', 'foot', 'pinch', 'sloper',
];
const holds = generateHolds(root, { seed: 101, types: HOLD_TYPES });
const typeOf = (id) => holds.find((hold) => hold.id === id)?.type;

if (process.env.TRS_DRY) {
  console.log('bounds', wall.bounds, 'warnings', wall.warnings);
  for (const face of wall.faces) console.log(face.id.padEnd(14), face.kind.padEnd(12), 'tilt', String(face.tiltDeg).padStart(7), 'area', face.area.toFixed(2), 'n', face.normal.map((v) => v.toFixed(2)).join(','), 'c', face.center.map((v) => v.toFixed(2)).join(','));
  for (const hold of holds) console.log(hold.id, hold.type, hold.size.join(' x '));
  process.exit(0);
}

const report = createReport({ root, scenario: 'wall-1-placca-spigolo: due vie su placca, spigolo e volumi', wall, holds });
const F = (id) => wall.face(id);
const diagLog = join(root, 'diagnostics.jsonl');
writeFileSync(diagLog, '');

// La parete viene centrata in X dal kit: i punti calcolati a mano (spigolo) vanno traslati dello stesso valore.
const SHIFT = [wall.face('PLACCA-BASSA').vertices[0][0], 0, 0];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const areteAt = (k) => add(SHIFT, add(A0, mul(add(A1, mul(A0, -1)), k)));   // punto sullo spigolo basso, k in [0,1]
const areteNormal = norm(add(F('PLACCA-BASSA').normal, F('VERT-BASSO').normal));

const startedAt = Date.now();
await withStack({ root, frontendPort: FRONTEND_PORT, backendPort: BACKEND_PORT }, async (stack) => {
  const stackMs = Date.now() - startedAt;
  const manifest = await (await fetch(`${stack.backendUrl}/api/holds`)).json().catch(() => []);
  const failed = stack.holds.filter((hold) => hold.colliderStatus !== 'Ready');
  report.note(`Avvio stack (backend + collider di ${stack.holds.length} prese + Vite): ${stackMs} ms. Collider Ready: ${stack.holds.length - failed.length}/${stack.holds.length}.`);
  for (const hold of failed) report.note(`Collider ${hold.id} (${typeOf(hold.id)}) = ${hold.colliderStatus}: ${manifest.find((item) => item.id === hold.id)?.colliderFailureReason ?? 'motivo non disponibile'}`);

  const sim = await openApp({ url: stack.frontendUrl, shotsDir, wallTriangles: wall.triangles });
  const shot = async (name, caption) => report.shot(await sim.screenshot(name), caption);
  let koIndex = 0;
  let rowCount = 1; // la riga 1 del report e "open"
  /** Registra l'esito; per ogni KO salva screenshot e diagnostica completa dell'app. */
  const rec = async (entry, context = {}) => {
    report.add(entry, context);
    rowCount += 1;
    if (!entry.ok) {
      koIndex += 1;
      const scene = await sim.state().catch(() => null);
      const record = {
        row: rowCount, action: entry.action, holdId: entry.holdId, type: typeOf(entry.holdId), faceId: context.faceId ?? entry.detail?.faceId ?? null,
        label: context.label ?? null, expected: context.expected ?? false, reason: entry.reason, detail: entry.detail,
        lastActionResult: scene?.lastActionResult ?? null, lastPoseDiagnostic: scene?.lastPoseDiagnostic ?? null, feedback: await sim.feedback().catch(() => null),
      };
      appendFileSync(diagLog, `${JSON.stringify(record)}\n`);
      await shot(`ko${koIndex}-${entry.action.replace(/[^a-z-]/gi, '_')}-${entry.holdId ?? 'x'}`, `KO ${entry.action} ${entry.holdId ?? ''} ${context.label ?? ''}: ${entry.reason}${context.expected ? ' (rifiuto atteso)' : ''}`);
    }
    return entry;
  };
  /** Utilizza + Aggancia su face.at(u,v). */
  const place = async (id, faceId, u, v, { distance = 2.2, label } = {}) => {
    const used = await rec(await sim.useHold(id));
    if (!used.ok) return used;
    return rec(await sim.attachAt(id, F(faceId).at(u, v), { distance }), { faceId, label: label ?? `${faceId} (${u},${v})` });
  };
  /** Vista di fronte ravvicinata + vista di profilo (camera quasi radente alla superficie, sempre dal lato libero). */
  const profile = async (id, distance = 0.7) => {
    await rec(await sim.focusHold(id, { distance }));
    await rec(await sim.escape());
    await shot(`fronte-${id}`, `${id} (${typeOf(id)}) di fronte da ${distance} m`);
    const hold = (await sim.state()).holdStates[id];
    const n = hold.attachmentNormal;
    let tangent = cross([0, 1, 0], n);
    tangent = Math.hypot(...tangent) < 0.2 ? [1, 0, 0] : norm(tangent);
    let aimed = null;
    for (const sign of [1, -1]) {
      const direction = norm(add(mul(n, Math.cos(rad(80))), mul(tangent, sign * Math.sin(rad(80)))));
      aimed = await sim.aimAt({ point: add(hold.contactPoint, mul(n, 0.004)), normal: direction }, { distance, attempts: 1 });
      if (aimed.ok) break;
    }
    await rec(aimed, { label: `profilo ${id}` });
    await shot(`profilo-${id}`, `${id} (${typeOf(id)}) di profilo (camera a 80 gradi dalla normale)`);
  };
  const overview = async (name, caption, distance = 6.5) => {
    await rec(await sim.escape());
    { const t = F('PLACCA-BASSA').at(0.8, 0.85); await rec(await sim.aimAt({ point: add(t.point, mul(t.normal, 0.03)), normal: [0, 0, 1] }, { distance }), { label: 'inquadratura complessiva' }); }
    await shot(name, caption);
  };
  /** Misura nel DOM le sovrapposizioni fra popup e maniglie e gli elementi fuori dal canvas. */
  const overlayCheck = async (label) => {
    const data = await sim.page.evaluate(() => {
      const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
      const shown = (el) => !el.closest('[hidden]') && el.getBoundingClientRect().width > 0;
      const canvas = rect(document.querySelector('[data-scene-canvas]'));
      const buttons = [...document.querySelectorAll('[data-context-menu] [data-action]')].filter(shown).map((el) => ({ name: el.dataset.action, ...rect(el) }));
      const handles = [...document.querySelectorAll('[data-move],[data-rotate]')].filter(shown).map((el) => ({ name: el.dataset.move ?? el.dataset.rotate, ...rect(el) }));
      const overlaps = [];
      for (const b of buttons) for (const h of handles) {
        const ox = Math.min(b.x + b.w, h.x + h.w) - Math.max(b.x, h.x);
        const oy = Math.min(b.y + b.h, h.y + h.h) - Math.max(b.y, h.y);
        if (ox > 0 && oy > 0) overlaps.push(`freccia ${h.name} copre il ${Math.round((100 * ox * oy) / (b.w * b.h))}% di "${b.name}"`);
      }
      const centerCovered = buttons.filter((b) => document.elementFromPoint(b.x + b.w / 2, b.y + b.h / 2)?.dataset?.action !== b.name).map((b) => b.name);
      const outside = [...buttons, ...handles].filter((e) => e.x < canvas.x || e.y < canvas.y || e.x + e.w > canvas.x + canvas.w || e.y + e.h > canvas.y + canvas.h).map((e) => e.name);
      return { buttons: buttons.length, handles: handles.map((h) => h.name), overlaps, centerCovered, outside };
    });
    report.note(`Overlay [${label}]: pulsanti ${data.buttons}, maniglie ${data.handles.join('/') || 'nessuna'}; sovrapposizioni: ${data.overlaps.join('; ') || 'nessuna'}; pulsanti col centro coperto: ${data.centerCovered.join(', ') || 'nessuno'}; elementi fuori dal canvas: ${data.outside.join(', ') || 'nessuno'}.`);
    return data;
  };
  /** Annota dove e finita una presa rispetto ai bordi del pannello (sporgenza oltre il bordo). */
  const poseNote = async (id, label) => {
    const hold = (await sim.state()).holdStates[id];
    report.note(`${label}: ${id} (${typeOf(id)}, ${holds.find((item) => item.id === id).size.join('×')} m) ${hold.physicalState}, contatto ${hold.contactPoint ? hold.contactPoint.map((value) => value.toFixed(3)).join(', ') : '-'}, normale ${hold.attachmentNormal ? hold.attachmentNormal.map((value) => value.toFixed(2)).join(', ') : '-'}.`);
  };

  try {
    report.add(sim.ready);
    await shot('parete-caricata', 'Parete appena caricata (vista iniziale)');
    if (!sim.ready.ok) return;
    const scene0 = await sim.state();
    report.note(`Tolleranze attive (mm): ${JSON.stringify(scene0.collisionTolerancesMm)}; parete nel browser: ${scene0.triMeshIndexCount / 3} triangoli; apertura pagina fino a "Parete pronta": ${sim.ready.ms} ms.`);

    // ------------------------------------------------------------------ VIA A: placca
    await place('Hold6', 'PLACCA-BASSA', 0.14, 0.05, { label: 'piede in basso a 12 cm dal pavimento' });
    await place('Hold14', 'PLACCA-BASSA', 0.55, 0.12, { label: 'piede basso' });
    await place('Hold1', 'PLACCA-BASSA', 0.15, 0.42, { label: 'partenza (jug)' });
    await shot('via-a-partenza', 'Via A: partenza e piedi sulla placca bassa');
    await place('Hold10', 'PIR/3', 0.3, 0.3, { label: 'flat sulla faccia sinistra della piramide' });
    await place('Hold3', 'PIR/2', 0.3, 0.3, { label: 'sloper sulla faccia alta della piramide' });
    await place('Hold15', 'PIR/0', 0.3, 0.3, { label: 'piede sulla faccia bassa (strapiombante) della piramide' });
    await shot('via-a-piramide', 'Via A: prese sulla piramide PIR');
    await place('Hold2', 'PLACCA-BASSA', 0.1, 0.9, { label: 'tacca vicino al cambio di pendenza e al bordo sinistro' });
    await place('Hold5', 'PLACCA-ALTA', 0.22, 0.25, { label: 'buco sopra il cambio di pendenza' });
    await place('Hold7', 'PLACCA-ALTA', 0.25, 0.62, { label: 'macro sulla placca alta', distance: 3 });
    await shot('via-a-macro', 'Via A: macro appena agganciato (popup con presa grande)');
    await place('Hold9', 'PLACCA-ALTA', 0.42, 0.93, { label: 'listello di uscita a ~11 cm dal bordo alto' });
    await overview('via-a-insieme', 'Via A completata: vista d\'insieme');

    // ------------------------------------------------------------------ VIA B: spigolo + volumi
    await place('Hold18', 'VERT-BASSO', 0.12, 0.07, { label: 'piede basso sul verticale, vicino allo spigolo' });
    await place('Hold4', 'PLACCA-BASSA', 0.93, 0.4, { label: 'pinza sulla placca a ~16 cm dallo spigolo' });
    await place('Hold19', 'VERT-BASSO', 0.09, 0.6, { label: 'pinza sul verticale a ~12 cm dallo spigolo' });
    await shot('via-b-spigolo', 'Via B: prese ai due lati dello spigolo');
    await place('Hold11', 'PRI/0', 0.4, 0.5, { label: 'horn sulla faccia destra del prisma (faccia laterale, normale quasi a 90 gradi dal fronte)' });
    await place('Hold12', 'PRI/1', 0.5, 0.5, { label: 'dual sulla faccia sinistra del prisma' });
    await shot('via-b-prisma', 'Via B: horn e dual sul prisma PRI');
    await place('Hold8', 'VERT-BASSO', 0.82, 0.86, { label: 'blob in alto a destra del verticale basso' });
    await place('Hold13', 'TRI/1', 0.3, 0.3, { label: 'duotex sulla faccia superiore (molto appoggiata) della piramide triangolare' });
    await place('Hold16', 'TRI/0', 0.3, 0.3, { label: 'tacca sulla faccia inferiore destra (strapiombante) di TRI' });
    await shot('via-b-tri', 'Via B: prese sulla piramide triangolare TRI');
    await place('Hold17', 'VERT-ALTO', 0.45, 0.45, { label: 'jug sul leggero strapiombo' });
    await place('Hold20', 'VERT-ALTO', 0.3, 0.92, { label: 'sloper di uscita a ~13 cm dal bordo alto' });
    await overview('vie-complete', 'Due vie complete: vista frontale d\'insieme');
    await rec(await sim.selectHold('Hold18'), { label: 'selezione di un piede di 3 cm dalla vista d\'insieme (6.5 m)' });
    await shot('selezione-piede-da-lontano', 'Piede piccolo selezionato dalla vista d\'insieme');
    await rec(await sim.escape());
    // Vista laterale destra (orbit) per lavorare su pannello verticale e volumi.
    await rec(await sim.aimAt({ point: F('VERT-BASSO').at(0.5, 0.9).point, normal: outward }, { distance: 5 }));
    await shot('vista-destra', 'Camera in asse col pannello verticale (lato destro dello spigolo)');
    await rec(await sim.orbit(-55, 8));
    await shot('vista-da-destra-radente', 'Orbit di 55 gradi verso destra: faccia laterale del prisma');

    // ------------------------------------------------------------------ Controllo appoggio (profili)
    await profile('Hold6');           // piede sulla placca
    await profile('Hold10');          // flat su faccia di volume
    await profile('Hold7', 1.2);      // macro
    await profile('Hold11', 0.8);     // horn su faccia laterale
    await profile('Hold13', 0.8);     // duotex su faccia molto appoggiata

    // ------------------------------------------------------------------ MESSA A PUNTO
    // Popup/frecce con presa piccola e con macro.
    await rec(await sim.focusHold('Hold14', { distance: 1.0 }));
    await rec(await sim.selectHold('Hold14'));
    await shot('popup-piede', 'Popup su piede piccolo (Hold14) da 1 m');
    await overlayCheck('piede Hold14, popup in idle');
    await rec(await sim.moveStep('Hold14', 'right', 4));
    await shot('frecce-piede', 'Frecce Sposta su piede piccolo');
    await overlayCheck('piede Hold14, modalita Sposta');
    await rec(await sim.moveStep('Hold14', 'down', 3));
    await rec(await sim.moveStep('Hold14', 'down', 30), { label: 'click verso il pavimento fino al bordo inferiore', faceId: 'PLACCA-BASSA', expected: true });
    await poseNote('Hold14', 'Dopo i click verso il pavimento');
    await rec(await sim.moveStep('Hold14', 'up', 12));
    await rec(await sim.rotateStep('Hold14', 'clockwise', 5));
    await shot('ruota-piede', 'Maniglie Ruota su piede piccolo');
    await overlayCheck('piede Hold14, modalita Ruota');

    await rec(await sim.focusHold('Hold1', { distance: 1.5 }));
    await rec(await sim.moveStep('Hold1', 'right', 5));
    await rec(await sim.moveStep('Hold1', 'up', 3));
    await rec(await sim.moveDragArrow('Hold1', 'left', 90));
    await rec(await sim.moveDragFree('Hold1', { dx: 110, dy: -70 }));
    await shot('sposta-jug', 'Hold1 dopo click, drag freccia e drag libero');

    await rec(await sim.focusHold('Hold7', { distance: 2.0 }));
    await rec(await sim.selectHold('Hold7'));
    await shot('popup-macro', 'Popup su macro (Hold7) da 2 m');
    await rec(await sim.rotateStep('Hold7', 'counterclockwise', 8));
    await rec(await sim.rotateDrag('Hold7', 45));
    await shot('ruota-macro', 'Macro ruotato (click + drag)');
    await overlayCheck('macro Hold7, modalita Ruota');
    await rec(await sim.moveStep('Hold7', 'left', 6));
    await shot('frecce-macro', 'Frecce Sposta sul macro');
    await overlayCheck('macro Hold7, modalita Sposta');
    await rec(await sim.focusHold('Hold9', { distance: 1.6 }));
    await rec(await sim.rotateDrag('Hold9', -30));
    await rec(await sim.moveStep('Hold9', 'up', 15), { label: 'listello a click verso il bordo alto della placca', faceId: 'PLACCA-ALTA', expected: true });
    await shot('listello-bordo-alto', 'Listello spinto a click fino al bordo alto: meta presa oltre il bordo');
    await poseNote('Hold9', `Bordo alto della placca a y=${Y2}`);
    await rec(await sim.moveStep('Hold9', 'down', 9));

    // Attraverso lo spigolo: click (arresto atteso) poi drag libero.
    await rec(await sim.aimAt({ point: add(areteAt(0.42), mul(areteNormal, 0.03)), normal: areteNormal }, { distance: 2.6 }), { label: 'inquadratura in asse con lo spigolo' });
    await shot('spigolo-prima', 'Spigolo inquadrato in asse prima degli spostamenti');
    await rec(await sim.moveStep('Hold4', 'right', 25), { label: 'click verso lo spigolo: arresto atteso al cambio di superficie', faceId: 'PLACCA-BASSA', expected: true });
    await shot('spigolo-click', 'Hold4 dopo i click verso lo spigolo: il centro arriva sul filo');
    await poseNote('Hold4', `Dopo i click verso lo spigolo (filo a x=${areteAt(0.4)[0].toFixed(3)} alla stessa quota circa)`);
    await overlayCheck('pinza Hold4, modalita Sposta');
    await rec(await sim.moveDragFree('Hold4', F('VERT-BASSO').at(0.12, 0.33)), { label: 'drag libero attraverso lo spigolo placca→verticale', faceId: 'VERT-BASSO' });
    await shot('spigolo-drag', 'Hold4 trascinata oltre lo spigolo sul pannello verticale');
    await rec(await sim.moveDragFree('Hold4', { point: areteAt(0.2), normal: areteNormal }), { label: 'drag libero con rilascio esattamente SUL filo dello spigolo', faceId: 'VERT-BASSO' });
    await shot('spigolo-rilascio-sul-filo', 'Hold4 rilasciata sul filo dello spigolo');
    await poseNote('Hold4', 'Rilascio sul filo dello spigolo');
    await rec(await sim.rotateDrag('Hold4', 90));
    await rec(await sim.moveDragFree('Hold4', F('VERT-BASSO').at(0.14, 0.3)), { label: 'ritorno sul pannello verticale', faceId: 'VERT-BASSO' });
    // Bordo libero della parete: angolo in basso a destra del pannello verticale.
    await rec(await sim.aimAt({ point: F('VERT-BASSO').at(0.55, 0.12).point, normal: outward }, { distance: 4.2 }));
    await rec(await sim.moveDragFree('Hold19', F('VERT-BASSO').at(0.992, 0.008)), { label: 'drag libero sull\'ANGOLO libero in basso a destra (a ~1.5 cm dai bordi)', faceId: 'VERT-BASSO' });
    await shot('angolo-parete', 'Pinza di 26 cm rilasciata sull\'angolo del pannello: accettata o rifiutata?');
    await poseNote('Hold19', 'Rilascio sull\'angolo libero (pavimento y=0)');
    await rec(await sim.moveDragFree('Hold19', F('VERT-BASSO').at(0.8, 0.2)), { label: 'rientro dall\'angolo', faceId: 'VERT-BASSO' });

    // Da pannello a volume con drag libero.
    await rec(await sim.aimAt(F('PLACCA-BASSA').at(0.12, 0.72), { distance: 2.8 }));
    await rec(await sim.moveDragFree('Hold2', F('PIR/1').at(0.3, 0.3)), { label: 'drag libero pannello→volume (PIR/1)', faceId: 'PIR/1' });
    await shot('drag-pannello-volume', 'Hold2 trascinata dalla placca alla faccia destra della piramide');
    await rec(await sim.moveStep('Hold2', 'up', 45), { label: 'click sul volume fino al bordo della faccia: arresto atteso', faceId: 'PIR/1', expected: true });
    await shot('click-bordo-volume', 'Hold2 dopo i click verso lo spigolo fra due facce del volume');
    await poseNote('Hold2', 'Dopo i click verso il bordo della faccia PIR/1');
    // Da volume a pannello.
    await rec(await sim.aimAt(F('VERT-BASSO').at(0.88, 0.4), { distance: 3 }));
    await rec(await sim.moveDragFree('Hold11', F('VERT-BASSO').at(0.9, 0.3)), { label: 'drag libero volume→pannello', faceId: 'VERT-BASSO' });
    await shot('drag-volume-pannello', 'Horn trascinato dal prisma al pannello verticale');

    // Prese sovrapposte / molto vicine.
    const before = await sim.state();
    const occupied = { point: before.holdStates.Hold1.contactPoint, normal: before.holdStates.Hold1.attachmentNormal, faceId: 'PLACCA-BASSA' };
    await rec(await sim.detach('Hold6'));
    await shot('dopo-sgancia', 'Hold6 sganciata: presa libera davanti alla parete');
    const jugSize = holds.find((hold) => hold.id === 'Hold1').size;
    const shifted = (dx) => ({ point: add(occupied.point, [dx, 0, 0]), normal: occupied.normal, faceId: 'PLACCA-BASSA' });
    await rec(await sim.attachAt('Hold6', shifted(0.015), { distance: 2 }), { label: 'aggancio SOPRA la jug (1.5 cm dal suo centro): rifiuto atteso', expected: true });
    await shot('sovrapposte-aggancio', 'Dopo il tentativo di agganciare Hold6 sopra Hold1 (1.5 cm dal centro)');
    // Stesso identico punto di contatto della jug (stesso pixel, stessa camera): anche qui il rifiuto e atteso.
    const coincident = await rec(await sim.attachAt('Hold6', occupied, { distance: 2 }), { label: 'aggancio con punto di contatto COINCIDENTE con la jug: rifiuto atteso', faceId: 'PLACCA-BASSA', expected: true });
    if (coincident.ok) {
      const scene = await sim.state();
      const a6 = scene.holdStates.Hold6.contactPoint, a1 = scene.holdStates.Hold1.contactPoint;
      report.defect('Sovrapposizione accettata con punti di contatto coincidenti', `Hold6 (foot) agganciata DENTRO Hold1 (jug): contatti Hold6 ${JSON.stringify(a6)} / Hold1 ${JSON.stringify(a1)}; lastActionResult ${JSON.stringify(scene.lastActionResult)}; lastPoseDiagnostic ${JSON.stringify(scene.lastPoseDiagnostic)}`);
      await shot('sovrapposte-coincidenti', 'DIFETTO: piede Hold6 agganciato dentro la jug Hold1 (non visibile)');
      for (const direction of ['left', 'right']) await rec(await sim.moveStep('Hold6', direction, 1), { label: `presa inglobata: click ${direction}`, faceId: 'PLACCA-BASSA' });
      await rec(await sim.detach('Hold6'), { label: 'recupero della presa inglobata con Sgancia (ancora selezionata)' });
    }
    const beside = shifted(jugSize[0] / 2 + 0.06);
    await rec(await sim.attachAt('Hold6', beside, { distance: 2 }), { label: 'riaggancio accanto alla jug (separata)' });
    await rec(await sim.moveDragFree('Hold6', shifted(0.02)), { label: 'drag del piede SOPRA la jug: rifiuto atteso', faceId: 'PLACCA-BASSA', expected: true });
    await shot('sovrapposte-drag', 'Dopo il tentativo di trascinare Hold6 sopra Hold1');
    await rec(await sim.moveStep('Hold6', 'left', 8), { label: 'click verso la jug vicina: arresto atteso al contatto', faceId: 'PLACCA-BASSA', expected: true });
    await shot('vicine-click', 'Hold6 avvicinata a click fino al contatto con Hold1');
    await rec(await sim.moveStep('Hold6', 'right', 6), { label: 'separazione a click' });
    await shot('vicine-separate', 'Hold6 e Hold1 separate');
    // Repro deterministico della sovrapposizione: due drag liberi rilasciati sullo STESSO pixel con la stessa camera.
    // L'esito dell'app con origini coincidenti e instabile (accettata 4 volte su 6 nelle prove): fino a 3 tentativi su punti diversi.
    for (const T of [F('PLACCA-BASSA').at(0.06, 0.62), F('PLACCA-BASSA').at(0.1, 0.75), F('PLACCA-BASSA').at(0.05, 0.4)]) {
    await rec(await sim.moveDragFree('Hold1', T), { label: 'jug trascinata su un punto libero T', faceId: 'PLACCA-BASSA' });
    const same = await rec(await sim.moveDragFree('Hold6', T), { label: 'piede trascinato sullo stesso punto T occupato dalla jug: rifiuto atteso', faceId: 'PLACCA-BASSA', expected: true });
    {
      // 2026-12-09 (dopo DEC-030): col drag a offset conservato il punto richiesto coincide con T entro il sub-pixel; si annota quanto.
      const scene = await sim.state();
      const jugContact = scene.holdStates.Hold1.contactPoint;
      const candidate = same.ok ? scene.holdStates.Hold6.contactPoint : scene.lastPoseDiagnostic?.position;
      report.note(`Drag coincidente su T=${T.point.map((value) => value.toFixed(3)).join(',')}: esito ${same.ok ? 'ACCETTATO' : same.reason}; distanza fra contatto jug e ${same.ok ? 'contatto' : 'posa candidata'} del piede ${candidate ? (Math.hypot(...candidate.map((value, i) => value - jugContact[i])) * 1000).toFixed(3) : '?'} mm; penetrazione misurata ${scene.lastPoseDiagnostic ? (scene.lastPoseDiagnostic.penetrationMeters * 1000).toFixed(2) : '?'} mm.`);
    }
    if (same.ok) {
      const scene = await sim.state();
      report.defect('Sovrapposizione accettata con drag sullo stesso pixel', `Hold6 (foot) trascinata DENTRO Hold1 (jug): contatti Hold6 ${JSON.stringify(scene.holdStates.Hold6.contactPoint)} / Hold1 ${JSON.stringify(scene.holdStates.Hold1.contactPoint)}; lastActionResult ${JSON.stringify(scene.lastActionResult)}; lastPoseDiagnostic ${JSON.stringify(scene.lastPoseDiagnostic)}`);
      await shot('sovrapposte-stesso-pixel', 'DIFETTO: piede Hold6 trascinato dentro la jug Hold1 (non visibile)');
      for (const direction of ['left', 'right']) await rec(await sim.moveStep('Hold6', direction, 1), { label: `presa inglobata: click ${direction}`, faceId: 'PLACCA-BASSA' });
      await rec(await sim.rotateStep('Hold6', 'clockwise', 1), { label: 'presa inglobata: rotazione', faceId: 'PLACCA-BASSA' });
      await rec(await sim.detach('Hold6'), { label: 'recupero della presa inglobata con Sgancia (ancora selezionata)' });
      await rec(await sim.attachAt('Hold6', F('PLACCA-BASSA').at(0.14, 0.05), { distance: 2 }), { label: 'piede riportato alla posizione di partenza', faceId: 'PLACCA-BASSA' });
      break;
    }
    }
    // 2026-12-09 (dopo DEC-030): contatto COINCIDENTE bit per bit. Jug agganciata su T0, poi il piede agganciato
    // sullo stesso pixel con la camera ferma (aim: false): stesso raggio, stesso punto. Ripetuto 5 volte: rifiuto atteso ogni volta.
    {
      const T0 = F('PLACCA-BASSA').at(0.1, 0.72);
      await rec(await sim.detach('Hold1'));
      await rec(await sim.attachAt('Hold1', T0, { distance: 2 }), { label: 'jug agganciata su T0 (poi camera ferma)', faceId: 'PLACCA-BASSA' });
      const camera0 = JSON.stringify((await sim.state()).cameraPosition);
      await rec(await sim.detach('Hold6'));
      const tally = [];
      for (let i = 1; i <= 5; i += 1) {
        const r = await rec(await sim.attachAt('Hold6', T0, { aim: false }), { label: `aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) ${i}/5: rifiuto atteso`, faceId: 'PLACCA-BASSA', expected: true });
        const scene = await sim.state();
        const jug = scene.holdStates.Hold1.contactPoint;
        const cand = r.ok ? scene.holdStates.Hold6.contactPoint : scene.lastPoseDiagnostic?.position;
        tally.push(`${i}: ${r.ok ? 'ACCETTATO' : r.reason}, camera invariata=${JSON.stringify(scene.cameraPosition) === camera0}, distanza contatti ${cand ? (Math.hypot(...cand.map((value, k) => value - jug[k])) * 1e6).toFixed(3) : '?'} µm, penetrazione ${scene.lastPoseDiagnostic ? (scene.lastPoseDiagnostic.penetrationMeters * 1000).toFixed(2) : '?'} mm, motivo app ${scene.lastActionResult?.reason ?? scene.lastActionResult?.status}`);
        if (r.ok) {
          report.defect('Sovrapposizione accettata con contatto coincidente (Aggancia, stesso pixel)', `tentativo ${i}: contatti Hold6 ${JSON.stringify(scene.holdStates.Hold6.contactPoint)} / Hold1 ${JSON.stringify(jug)}; lastActionResult ${JSON.stringify(scene.lastActionResult)}; lastPoseDiagnostic ${JSON.stringify(scene.lastPoseDiagnostic)}`);
          await rec(await sim.detach('Hold6'), { label: 'recupero della presa inglobata' });
        }
      }
      report.note(`Contatto coincidente con Aggancia sullo stesso pixel (5 tentativi): ${tally.join(' | ')}`);
      await shot('coincidente-aggancio-5x', 'Dopo 5 tentativi di agganciare Hold6 sullo stesso punto di Hold1');
      await rec(await sim.attachAt('Hold6', F('PLACCA-BASSA').at(0.14, 0.05), { distance: 2 }), { label: 'piede riportato alla posizione di partenza', faceId: 'PLACCA-BASSA' });
    }

    // Sgancia e riaggancia altrove: bordo libero, facce orizzontali del prisma, TRI/2.
    await rec(await sim.detach('Hold15'));
    await rec(await sim.attachAt('Hold15', F('PLACCA-BASSA').at(0.003, 0.3), { distance: 1.8 }), { label: 'aggancio a ~7 mm dal bordo sinistro libero della placca', faceId: 'PLACCA-BASSA' });
    await shot('aggancio-bordo-sinistro', 'Piede agganciato sul bordo sinistro libero');
    await poseNote('Hold15', `Aggancio sul bordo sinistro (bordo a x=${SHIFT[0].toFixed(3)})`);
    await rec(await sim.detach('Hold15'));
    await rec(await sim.attachAt('Hold15', F('PRI/3').at(0.3, 0.3), { distance: 1.8 }), { label: 'piede sul "tetto" orizzontale del prisma (normale verso l\'alto)' });
    await shot('piede-tetto-prisma', 'Piede sulla faccia superiore orizzontale del prisma');
    await rec(await sim.focusHold('Hold18', { distance: 1.5 }));
    await rec(await sim.detach('Hold18'));
    await rec(await sim.attachAt('Hold18', F('TRI/2').at(0.3, 0.3), { distance: 1.8 }), { label: 'riaggancio su TRI/2 (faccia inferiore sinistra)' });
    // Rimuovi e riusa.
    await rec(await sim.remove('Hold16'));
    await shot('dopo-rimuovi', 'Hold16 rimossa: torna nel catalogo');
    await place('Hold16', 'PRI/2', 0.3, 0.3, { label: 'riuso: tacca sotto il prisma (faccia inferiore, normale verso il basso)', distance: 1.8 });
    await shot('riuso-sotto-prisma', 'Tacca sulla faccia inferiore del prisma (vista dal basso)');
    // Stesso modello due volte.
    await rec(await sim.useHold('Hold1'), { label: 'secondo esemplare dello stesso modello (Hold1 gia in scena)', expected: true });

    // Dettagli e Escape a meta operazione.
    await rec(await sim.details('Hold14', 'dettagli-piede'));
    await rec(await sim.details('Hold7', 'dettagli-macro'));
    await rec(await sim.detach('Hold20'));
    await rec(await sim.selectHold('Hold20'));
    await rec(await sim.menu('attach'));
    await sim.page.mouse.move(1000, 420);
    await sim.page.waitForTimeout(200);
    await shot('aggancio-in-corso', 'Modalita aggancio attiva (shadow gialla sotto il puntatore) prima di Escape');
    await rec(await sim.escape());
    const afterEscape = await sim.state();
    report.note(`Escape durante Aggancia: Hold20 resta ${afterEscape.holdStates.Hold20?.physicalState}, modalita ${afterEscape.interactionMode}, selezione ${afterEscape.selectedHoldId}.`);
    await rec(await sim.attachAt('Hold20', F('VERT-ALTO').at(0.3, 0.9), { distance: 2.2 }), { label: 'riaggancio dopo Escape' });
    const beforeEsc = (await sim.state()).holdStates.Hold17.contactPoint;
    await rec(await sim.focusHold('Hold17', { distance: 1.5 }));
    await rec(await sim.moveStep('Hold17', 'left', 2));
    await rec(await sim.escape());
    const afterEsc = (await sim.state()).holdStates.Hold17.contactPoint;
    report.note(`Escape in modalita Sposta: Hold17 conserva lo spostamento gia applicato (${(Math.hypot(...afterEsc.map((value, i) => value - beforeEsc[i])) * 1000).toFixed(1)} mm).`);

    // Zoom massimo su un piede (limite di avvicinamento camera).
    // 2026-12-09: richiesta 0.05 m (nuovo minimo DEC-030); prima della correzione si chiedeva 0.15 m e il minimo era il 5% della parete.
    await rec(await sim.focusHold('Hold14', { distance: 0.05 }));
    const near = await sim.state();
    report.note(`Zoom massimo richiesto 0.05 m su Hold14: distanza camera-target ottenuta ${Math.hypot(...near.cameraPosition.map((value, i) => value - near.controlsTarget[i])).toFixed(3)} m, camera-contatto ${Math.hypot(...near.cameraPosition.map((value, i) => value - near.holdStates.Hold14.contactPoint[i])).toFixed(3)} m (dimensione massima parete ${near.wallMaxDimension.toFixed(2)} m).`);
    await rec(await sim.selectHold('Hold14'));
    await shot('zoom-massimo-piede', 'Zoom massimo su piede piccolo con popup');
    await rec(await sim.zoom(1500));
    await rec(await sim.pan(120, -60));

    // ------------------------------------------------------------------ EXPORT
    await overview('finale-fronte', 'Stato finale: vista frontale');
    await rec(await sim.generateImage(join(shotsDir, 'guida-fronte.jpg')));
    report.shot(join(shotsDir, 'guida-fronte.jpg'), 'JPG esportato: vista frontale');
    await rec(await sim.aimAt({ point: F('VERT-BASSO').at(0.4, 0.95).point, normal: norm(add(outward, [0.25, 0.1, 0])) }, { distance: 5.5 }));
    await shot('finale-destra', 'Stato finale: vista dal lato destro');
    await rec(await sim.generateImage(join(shotsDir, 'guida-destra.jpg')));
    report.shot(join(shotsDir, 'guida-destra.jpg'), 'JPG esportato: vista lato destro');

    const end = await sim.state();
    const attached = end.holdInstanceIds.filter((id) => end.holdStates[id].physicalState === 'attached');
    report.note(`Stato finale: ${end.holdInstanceIds.length} prese in scena, ${attached.length} agganciate; libere: ${end.holdInstanceIds.filter((id) => !attached.includes(id)).join(', ') || 'nessuna'}.`);
    writeFileSync(join(root, 'final-state.json'), `${JSON.stringify({ holdStates: end.holdStates, camera: end.cameraPosition }, null, 2)}\n`);
  } finally {
    report.note(`Durata totale (stack + scenario): ${Math.round((Date.now() - startedAt) / 1000)} s.`);
    report.finish({ errors: sim.errors });
    await sim.close();
  }
});
// Sezione di analisi manuale (file ANALISI.md nella cartella): viene accodata al REPORT.md generato.
try {
  appendFileSync(join(root, 'REPORT.md'), `\n${readFileSync(join(root, 'ANALISI.md'), 'utf8')}`);
} catch { /* nessuna analisi ancora scritta */ }
console.log(`Report: ${join(root, 'REPORT.md')}`);
