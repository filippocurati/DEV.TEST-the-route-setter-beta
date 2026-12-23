// Parete 2: strapiombo tipo training board (kicker + 40 gradi + fascia 15 gradi + 3 volumi, poi parete da via fino a 15 m).
// Uso:  $env:TRS_API_DIR = '...'; node scenario.mjs      (porte 5192/5092)
//       TRS_DRY=1 node scenario.mjs   -> genera solo parete e prese e stampa la geometria.
import { appendFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWall } from '../kit/wall-builder.mjs';
import { generateHolds } from '../kit/hold-generator.mjs';
import { withStack } from '../kit/stack.mjs';
import { openApp } from '../kit/user-sim.mjs';
import { createReport } from '../kit/report.mjs';
import { add, scale, cross, normalize, length, dot, sub, rotateByQuaternion, round, roundVec, angleDeg } from '../kit/util.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const shotsDir = join(root, 'screenshots');
rmSync(shotsDir, { recursive: true, force: true });
const FRONTEND = 5192;
const BACKEND = 5092;

// ---------- 1. Parete ----------
// Proporzioni (ricerca web 2026-12-09):
//  - MoonBoard standard 40 gradi: largo 2440 mm, alto 3174 mm, profondo 2353 mm, kickboard 370 mm
//    (moonclimbing.com "How to build a MoonBoard v2.2"; eu.moonclimbing.com/choose-your-moonboard).
//  - Kilter Board 12x12: pannello 12 x 12 ft (3.66 x 3.66 m) + kickboard esposto 1.5-3 ft (0.46-0.91 m),
//    telaio regolabile 0-70 gradi (settercloset.com/pages/kb-board-sizes; kiltergrips.com/pages/the-kilter-board).
// Qui: largo 3.6 m (Kilter), kicker verticale 0.40 m (MoonBoard), board 3.4 m a 40 gradi, fascia 0.5 m a 15 gradi;
// sopra, fino a 15 m, una parete da via: 10 gradi di strapiombo fino a 9 m, poi verticale.
const WALL_TOP = 15;
const BAND_TILT = (deg) => Math.cos((deg * Math.PI) / 180);
const BOARD_TOP = 0.4 + 3.4 * BAND_TILT(40) + 0.5 * BAND_TILT(15); // quota della fascia B/2
const wall = writeWall(root, {
  name: 'wall-2-strapiombo-board',
  columns: [{
    id: 'B', width: 3.6, bands: [
      { height: 0.4, tilt: 0, color: '#6f7780' },   // B/0 kicker
      { height: 3.4, tilt: 40, color: '#a3927c' },  // B/1 board 40 gradi
      { height: 0.5, tilt: 15, color: '#7f9c8a' },  // B/2 fascia sopra la board
      { height: (9 - BOARD_TOP) / BAND_TILT(10), tilt: 10, color: '#8d99a6' }, // B/3 strapiombo 10 gradi fino a 9 m
      { height: WALL_TOP - 9, tilt: 0, color: '#9a86a8' },                      // B/4 verticale fino alla sommita
    ],
  }],
  volumes: [
    // W: cuneo, la faccia grande guarda in basso (tilt ~64), in alto una mensola.
    { id: 'W', type: 'wedge', on: 'B/1', u: 0.22, v: 0.30, size: [0.9, 0.8, 0.35] },
    // P: piramide 1x1 m, la faccia bassa e quasi un tetto (tilt ~79).
    { id: 'P', type: 'pyramid', on: 'B/1', u: 0.68, v: 0.50, size: [1.0, 1.0, 0.4] },
    // R: prisma con colmo orizzontale; la faccia bassa supera l'orizzontale (tilt ~96).
    { id: 'R', type: 'prism', on: 'B/1', u: 0.30, v: 0.78, size: [0.6, 1.1, 0.45], rotation: 90 },
  ],
});

// ---------- 2. Prese (20, seed 202) ----------
const holds = generateHolds(root, {
  seed: 202,
  types: ['foot', 'foot', 'foot', 'foot', 'jug', 'jug', 'crimp', 'crimp', 'sloper', 'pinch',
    'pocket', 'macro', 'blob', 'rail', 'flat', 'horn', 'dual', 'duotex', 'sloper', 'pinch'],
});
if (process.env.TRS_DRY) { // solo parete e prese: stampa la geometria ed esce senza avviare lo stack
  console.log('bounds', wall.bounds, 'warnings', wall.warnings);
  for (const face of wall.faces) console.log(face.id.padEnd(14), face.kind.padEnd(12), 'tilt', String(face.tiltDeg).padStart(7), 'area', face.area.toFixed(2));
  process.exit(0);
}
const report = createReport({ root, scenario: 'wall-2-strapiombo-board', wall, holds });
report.note('Fonti proporzioni: MoonBoard 40° = 2440 × 3174 mm, kickboard 370 mm (https://moonclimbing.com/media/moonboard-pdf/How-to-build-a-MoonBoard_v2.2.pdf, https://eu.moonclimbing.com/choose-your-moonboard); Kilter Board 12x12 = 3,66 × 3,66 m + kickboard 0,46–0,91 m, 0–70° (https://settercloset.com/pages/kb-board-sizes, https://kiltergrips.com/pages/the-kilter-board). Parete di test: 3,6 m di larghezza, kicker 0,40 m verticale, pannello 3,4 m a 40°, fascia 0,5 m a 15°, 3 volumi (cuneo 0,9×0,8×0,35; piramide 1,0×1,0×0,4; prisma 1,1×0,6×0,45).');
report.note(`Facce parete: ${wall.faces.map((face) => `${face.id} (${face.kind}, tilt ${face.tiltDeg}°, ${face.area.toFixed(2)} m²)`).join('; ')}`);
if (wall.warnings.length) report.note(`Avvisi parete: ${wall.warnings.join(' | ')}`);

const F = (id) => wall.face(id);
const typeOf = (id) => holds.find((hold) => hold.id === id)?.type;
const stackStart = Date.now();

await withStack({ root, frontendPort: FRONTEND, backendPort: BACKEND }, async (stack) => {
  report.note(`Avvio stack (backend + collider + Vite): ${Date.now() - stackStart} ms`);
  report.note(`Collider: ${stack.holds.map((hold) => `${hold.id}=${hold.colliderStatus}`).join(', ')}`);
  const manifest = await (await fetch(`${stack.backendUrl}/api/holds`)).json().catch(() => []);
  for (const item of manifest) if (item.colliderStatus !== 'Ready') report.note(`Collider NON pronto: ${item.id} ${item.colliderStatus} — ${item.colliderFailureReason ?? 'motivo non indicato'}`);

  const openStart = Date.now();
  const sim = await openApp({ url: stack.frontendUrl, shotsDir, wallTriangles: wall.triangles });
  report.note(`Apertura pagina fino a "Parete pronta": ${Date.now() - openStart} ms`);
  const shot = async (name, caption) => report.shot(await sim.screenshot(name), caption);
  const orientations = [];
  const freePos = {};
  const offscreen = [];
  /** Una presa libera (appena presa dal catalogo o sganciata) e in vista col popup? Altrimenti la cerca come farebbe l'utente. */
  const bringFree = async (id, why) => {
    const p = freePos[id];
    if (!p) return;
    const scene = await sim.state();
    const projected = await sim.project(p);
    const menuVisible = await sim.page.locator('[data-context-menu] [data-action="attach"]').isVisible().catch(() => false);
    if (projected.inView && (scene.selectedHoldId !== id || menuVisible)) return;
    offscreen.push(`${id} (${why}): presa in ${JSON.stringify(roundVec(p, 2))}, camera in ${JSON.stringify(roundVec(scene.cameraPosition, 2))}, davanti alla camera=${projected.depth > 0}, selezionata=${scene.selectedHoldId === id}, popup visibile=${menuVisible}`);
    report.add(await sim.aimAt({ point: p, normal: [0, 0, 1] }, { distance: 3, attempts: 1 }), { label: `ricerca di ${id} libera fuori vista (${why})` });
  };
  /** Misura in pixel la sovrapposizione fra le maniglie (frecce) e i pulsanti del popup. */
  const overlayProbe = async (id, selector = '[data-move]') => {
    const data = await sim.page.evaluate((sel) => {
      const rect = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
      const menu = document.querySelector('[data-context-menu]');
      if (!menu || menu.hidden) return null;
      const buttons = [...menu.querySelectorAll('button')].map((b) => ({ name: b.dataset.action, ...rect(b) }));
      const handles = [...document.querySelectorAll(sel)].map((h) => ({ name: h.dataset.move ?? h.dataset.rotate, ...rect(h) })).filter((h) => h.w > 0);
      const out = [];
      for (const h of handles) for (const b of buttons) {
        const w = Math.min(h.r, b.r) - Math.max(h.l, b.l); const hh = Math.min(h.b, b.b) - Math.max(h.t, b.t);
        if (w > 0 && hh > 0) out.push(`${h.name}∩${b.name}=${Math.round(w)}×${Math.round(hh)}px (${Math.round((100 * w * hh) / (b.w * b.h))}% del pulsante)`);
      }
      const centre = handles.map((h) => { const el = document.elementFromPoint((h.l + h.r) / 2, (h.t + h.b) / 2); return `${h.name}→${el?.dataset?.move ?? el?.dataset?.rotate ?? el?.dataset?.action ?? el?.tagName}`; });
      return { overlaps: out, top: centre, menu: rect(menu), handleSize: handles[0] ? Math.round(handles[0].w) : null };
    }, selector);
    report.note(`Sovrapposizione maniglie/popup per ${id} (${typeOf(id)}): ${data ? `${data.overlaps.length ? data.overlaps.join('; ') : 'nessuna'}; elemento in primo piano al centro delle maniglie: ${data.top.join(', ')}; maniglia ${data.handleSize}px, popup ${Math.round(data.menu.w)}×${Math.round(data.menu.h)}px` : 'popup non visibile'}`);
  };

  /** Vista libera: inquadra `point` guardandolo dalla direzione `dir` (verso la camera). */
  const view = async (point, dir, distance, label) => report.add(await sim.aimAt({ point, normal: normalize(dir) }, { distance, attempts: 1 }), { label });
  /** Orientamento reale della presa selezionata: dove punta il suo "alto" (+Y locale) e quanto e rollata. */
  const recordOrientation = async (id, faceId) => {
    const scene = await sim.state();
    if (scene.selectedHoldId !== id || !scene.selectedHoldRotation) return;
    const q = scene.selectedHoldRotation;
    const up = rotateByQuaternion([0, 1, 0], q);
    const side = rotateByQuaternion([1, 0, 0], q);
    const normal = scene.holdStates[id].attachmentNormal;
    const idealRaw = sub([0, 1, 0], scale(normal, normal[1]));
    const upErr = length(idealRaw) > 0.05 ? round(angleDeg(up, normalize(idealRaw)), 1) : null;
    orientations.push({ id, type: typeOf(id), faceId, normal: roundVec(normal, 3), up: roundVec(up, 3), rollDeg: round((Math.asin(Math.max(-1, Math.min(1, side[1]))) * 180) / Math.PI, 1), upErrDeg: upErr });
  };
  /** Utilizza + Aggancia con eventuale ripiego, screenshot e nota sull'esito. */
  const place = async (id, target, { distance = 1.8, fallback = null, label = null } = {}) => {
    const used = report.add(await sim.useHold(id));
    if (used.ok && used.detail.position) freePos[id] = used.detail.position;
    await bringFree(id, 'dopo Utilizza');
    let result = report.add(await sim.attachAt(id, target, { distance }), { label });
    await shot(`aggancio-${id}-${target.faceId.replace('/', '_')}${result.ok ? '' : '-RIFIUTO'}`, `${id} (${typeOf(id)}) su ${target.faceId}: ${result.ok ? 'agganciata' : `RIFIUTO ${result.reason}`}`);
    if (result.ok) await recordOrientation(id, target.faceId);
    else {
      report.note(`Aggancio rifiutato: ${id} (${typeOf(id)}) su ${target.faceId} @${JSON.stringify(roundVec(target.point, 3))} → ${result.reason} ${JSON.stringify(result.detail.poseDiagnostic ?? result.detail)}`);
      if (fallback) {
        await bringFree(id, 'dopo aggancio rifiutato');
        result = report.add(await sim.attachAt(id, fallback, { distance }), { label: 'ripiego' });
        if (result.ok) await recordOrientation(id, fallback.faceId);
      }
    }
    return result;
  };
  /** Vista di profilo ravvicinata di una presa agganciata (camera quasi radente alla superficie). */
  const profile = async (id, distance = 0.7) => {
    const hold = (await sim.state()).holdStates[id];
    if (!hold?.contactPoint) return;
    const n = hold.attachmentNormal;
    let side = cross([0, 1, 0], n);
    if (length(side) < 0.2) side = [1, 0, 0];
    side = normalize(side);
    for (const sign of [1, -1]) {
      const result = await sim.aimAt({ point: add(hold.contactPoint, scale(n, 0.02)), normal: normalize(add(scale(side, sign), scale(n, 0.22))) }, { distance, attempts: 1 });
      if (result.ok || sign === -1) { report.add(result, { label: `profilo ${id}` }); break; }
    }
    await shot(`profilo-${id}`, `${id} (${typeOf(id)}) di profilo, normale ${JSON.stringify(roundVec(n, 2))}`);
  };
  const stateOf = async (id) => (await sim.state()).holdStates[id];

  try {
    report.add(sim.ready);
    await shot('parete-caricata', 'Parete appena caricata (inquadratura iniziale dell\'app)');
    if (!sim.ready.ok) return;
    const boardCenter = F('B/1').center;
    const nBoard = F('B/1').normal;
    await view(add(boardCenter, scale(nBoard, 0.9)), [1, 0.05, 0.12], 6, 'profilo parete');
    await shot('parete-profilo', 'Parete di profilo: kicker, 40°, fascia a 15°, volumi');
    await view(boardCenter, nBoard, 5, 'vista dal basso');
    await shot('parete-dal-basso', 'Parete vista dal basso, perpendicolare alla board');

    // ---------- Problema A (sinistra): kicker → jug → cuneo W → pinza → prisma R → listello in cima ----------
    await place('Hold1', F('B/0').at(0.20, 0.5), { distance: 1.2 });
    await place('Hold2', F('B/0').at(0.35, 0.6), { distance: 1.2 });
    await place('Hold5', F('B/1').at(0.42, 0.12));
    await place('Hold9', F('W/0').at(0.5, 0.5), { fallback: F('B/1').at(0.45, 0.45) });
    await place('Hold7', F('W/3').at(), { distance: 1.4, fallback: F('B/1').at(0.45, 0.3) });
    await place('Hold10', F('B/1').at(0.07, 0.55));                      // vicino al bordo sinistro della parete
    await place('Hold16', F('R/1').at(0.5, 0.5), { fallback: F('B/1').at(0.5, 0.7) });   // faccia oltre l'orizzontale
    await place('Hold11', F('R/0').at(0.4, 0.5), { fallback: F('B/1').at(0.06, 0.8) });
    await place('Hold14', F('B/2').at(0.3, 0.5), { distance: 2 });
    await view(F('B/1').at(0.25, 0.5).point, add(nBoard, [0.25, 0, 0]), 4, 'insieme problema A');
    await shot('problema-A', 'Problema A (metà sinistra) completo');

    // ---------- Problema B (destra): kicker → raccordo → jug → macro → piramide P → piatta → pinza → blob in cima ----------
    await place('Hold3', F('B/0').at(0.70, 0.4), { distance: 1.2 });
    await place('Hold4', F('B/1').at(0.80, 0.03), { distance: 1.2 });     // 10 cm sopra il raccordo kicker/board
    await place('Hold6', F('B/1').at(0.60, 0.15));
    await place('Hold12', F('B/1').at(0.86, 0.24), { distance: 2.2 });    // macro
    await place('Hold17', F('P/3').at(), { fallback: F('B/1').at(0.95, 0.6) });
    await place('Hold19', F('P/0').at(), { fallback: F('B/1').at(0.5, 0.33) });          // faccia quasi a tetto
    await place('Hold8', F('P/2').at(), { fallback: F('B/1').at(0.95, 0.45) });
    await place('Hold18', F('P/1').at(), { fallback: F('B/1').at(0.95, 0.75) });
    await place('Hold15', F('B/1').at(0.50, 0.62));                       // piatta 4-6 mm
    await place('Hold20', F('B/1').at(0.75, 0.90));
    await place('Hold13', F('B/2').at(0.70, 0.90), { distance: 2 });      // a 5 cm dal bordo superiore della fascia B/2
    await view(add(F('B/1').at(0.72, 0.5).point, scale(nBoard, 0.5)), add(nBoard, [-0.25, 0, 0]), 4, 'insieme problema B');
    await shot('problema-B', 'Problema B (metà destra) completo');
    await view(boardCenter, nBoard, 5.5, 'insieme dal basso');
    await shot('tracciatura-dal-basso', 'Le due tracciature viste perpendicolarmente alla board');

    // ---------- Profili ravvicinati: appoggio e orientamento ----------
    for (const id of ['Hold1', 'Hold5', 'Hold9', 'Hold16', 'Hold19', 'Hold15', 'Hold12', 'Hold17']) await profile(id, id === 'Hold12' ? 1.1 : 0.7);

    // ---------- 3. Messa a punto ----------
    // 3a. Sposta su strapiombo: click, drag freccia, drag libero.
    report.add(await sim.focusHold('Hold5', { distance: 1.5 }));
    report.add(await sim.moveStep('Hold5', 'right', 5));
    report.add(await sim.moveStep('Hold5', 'up', 3));
    await overlayProbe('Hold5');
    await shot('sposta-frecce-jug', 'Hold5 (jug) in modalità Sposta sullo strapiombo: frecce e popup');
    report.add(await sim.moveDragArrow('Hold5', 'left', 90));
    report.add(await sim.moveDragFree('Hold5', { dx: 110, dy: -70 }));
    // 3b. Piede piccolo: frecce attorno a una presa di 3 cm, click fino al raccordo kicker/board.
    report.add(await sim.focusHold('Hold1', { distance: 1.0 }));
    report.add(await sim.moveStep('Hold1', 'right', 2));
    await overlayProbe('Hold1');
    await shot('sposta-frecce-piede', 'Hold1 (piede) in modalità Sposta sul kicker');
    const climb = report.add(await sim.moveStep('Hold1', 'up', 25), { faceId: 'B/0', label: 'click fino al raccordo kicker→board' });
    report.note(`Click "su" del piede dal kicker verso lo strapiombo: applicati ${climb.detail.applied}/25, esito ${climb.reason ?? 'ok'} (${climb.detail.message ?? ''}) ${JSON.stringify(climb.detail.poseDiagnostic ?? {})}; contatto finale ${JSON.stringify(roundVec((await stateOf('Hold1')).contactPoint, 3))}`);
    await shot('piede-al-raccordo', 'Hold1 dopo i click verso l\'alto: fermo al raccordo kicker/board');
    await profile('Hold1', 0.5);
    // 3c. Drag libero dal kicker allo strapiombo.
    await view(F('B/1').at(0.7, 0.02).point, [0, -0.3, 1], 2.2, 'vista raccordo');
    report.add(await sim.moveDragFree('Hold3', F('B/1').at(0.70, 0.07)), { faceId: 'B/1', label: 'drag kicker→strapiombo' });
    await shot('drag-kicker-strapiombo', 'Hold3 (piede) trascinato dal kicker allo strapiombo');
    // 3d. Drag da volume a pannello e da pannello a volume.
    const w3 = F('W/3');
    await view(w3.center, add(w3.normal, scale(nBoard, 0.9)), 2.6, 'vista cuneo di tre quarti');
    const h7 = await stateOf('Hold7');
    report.add(await sim.moveDragFree('Hold7', F('B/1').at(0.46, 0.36)), { faceId: 'B/1', label: 'drag volume→pannello' });
    await shot('drag-volume-pannello', 'Hold7 (crimp) trascinato dal fianco del cuneo al pannello');
    if (h7?.contactPoint) {
      const back = report.add(await sim.moveDragFree('Hold5', { point: w3.center, normal: w3.normal, faceId: 'W/3' }), { faceId: 'W/3', label: 'drag pannello→volume' });
      if (!back.ok) report.note(`Drag pannello→volume Hold5 su W/3: ${back.reason} ${JSON.stringify(back.detail)}`);
      await shot('drag-pannello-volume', `Hold5 (jug) trascinato dal pannello al fianco del cuneo: ${back.ok ? 'ok' : back.reason}`);
    }
    // 3e. Click su faccia di volume fino al bordo.
    report.add(await sim.focusHold('Hold8', { distance: 1.3 }));
    const edge = report.add(await sim.moveStep('Hold8', 'up', 30), { faceId: 'P/2', label: 'click fino al bordo della faccia del volume' });
    report.note(`Click "su" di Hold8 sulla faccia P/2: applicati ${edge.detail.applied}/30, esito ${edge.reason ?? 'ok'} (${edge.detail.message ?? ''}) ${JSON.stringify(edge.detail.poseDiagnostic ?? {})}`);
    await shot('volume-bordo', 'Hold8 (crimp) spinto a click verso il bordo della faccia alta della piramide');
    // 3f. Listello: dalla fascia B/2 al labbro convesso 40°/15°.
    report.add(await sim.focusHold('Hold14', { distance: 2 }));
    const lip = report.add(await sim.moveDragFree('Hold14', F('B/1').at(0.3, 0.995)), { faceId: 'B/1', label: 'drag sul labbro convesso' });
    report.note(`Listello sul labbro convesso 40°/15°: ${lip.ok ? 'accettato' : lip.reason} ${JSON.stringify(lip.detail)}`);
    await profile('Hold14', 0.9);
    // 3g. Ruota: click e drag, su pinza, sloper sotto il cuneo, macro.
    report.add(await sim.focusHold('Hold10', { distance: 1.4 }));
    report.add(await sim.rotateStep('Hold10', 'clockwise', 10));
    report.add(await sim.rotateDrag('Hold10', 80));
    await overlayProbe('Hold10', '[data-rotate]');
    await shot('ruota-pinza', 'Hold10 (pinza) ruotata: maniglie di rotazione');
    report.add(await sim.focusHold('Hold9', { distance: 1.4 }));
    report.add(await sim.rotateStep('Hold9', 'counterclockwise', 5));
    report.add(await sim.rotateDrag('Hold9', -60));
    await shot('ruota-sotto-cuneo', 'Hold9 (sloper) ruotata sulla faccia del cuneo rivolta in basso');
    report.add(await sim.focusHold('Hold12', { distance: 2.2 }));
    report.add(await sim.rotateDrag('Hold12', 45));
    report.add(await sim.moveStep('Hold12', 'left', 3));
    await overlayProbe('Hold12');
    {
      // 2026-12-09: distanza delle frecce dal macro ruotato (limite 6): centro freccia ↔ proiezione del contatto, confrontata col raggio a schermo del macro.
      const st = await sim.state();
      const h = st.holdStates.Hold12;
      const macro = holds.find((hold) => hold.id === 'Hold12');
      const c = await sim.project(h.contactPoint);
      const side = rotateByQuaternion([1, 0, 0], st.selectedHoldRotation ?? [0, 0, 0, 1]);
      const up = rotateByQuaternion([0, 1, 0], st.selectedHoldRotation ?? [0, 0, 0, 1]);
      const pW = await sim.project(add(h.contactPoint, scale(side, macro.max[0])));
      const pH = await sim.project(add(h.contactPoint, scale(up, macro.max[1])));
      const arrows = await sim.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-move]')].map((el) => { const r = el.getBoundingClientRect(); return [el.dataset.move, r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null]; })));
      const dist = Object.entries(arrows).filter(([, p]) => p).map(([k, p]) => `${k} ${Math.round(Math.hypot(p[0] - c.x, p[1] - c.y))} px`);
      report.note(`Frecce del macro Hold12 ruotato (modalita ${st.interactionMode}): distanza dal contatto ${dist.join(', ') || 'frecce assenti'}; semiassi del macro a schermo ${Math.round(Math.hypot(pW.x - c.x, pW.y - c.y))} px (larghezza) / ${Math.round(Math.hypot(pH.x - c.x, pH.y - c.y))} px (altezza).`);
    }
    await shot('macro-maniglie', 'Hold12 (macro): popup e frecce con una presa grande');
    report.add(await sim.rotateStep('Hold16', 'clockwise', 3), { faceId: 'R/1' });
    await shot('ruota-oltre-tetto', 'Hold16 (horn) in rotazione sulla faccia oltre l\'orizzontale');
    // 3h. Prese vicine / sovrapposte.
    report.add(await sim.focusHold('Hold2', { distance: 1.2 }));
    const h1 = await stateOf('Hold1');
    const h2Before = await stateOf('Hold2');
    const overlap = report.add(await sim.moveDragFree('Hold2', { point: h1.contactPoint, normal: h1.attachmentNormal }), { label: 'drag SOPRA Hold1 (atteso rifiuto)' });
    const h2After = await stateOf('Hold2');
    report.note(`Sovrapposizione Hold2→Hold1 con drag: ${overlap.ok ? 'ACCETTATA (inatteso)' : overlap.reason} ${JSON.stringify(overlap.detail.poseDiagnostic ?? {})}; posa ripristinata: ${JSON.stringify(h2Before.contactPoint) === JSON.stringify(h2After.contactPoint)}`);
    await shot('sovrapposizione-rifiutata', 'Dopo il tentativo di trascinare Hold2 sopra Hold1');
    report.add(await sim.moveDragFree('Hold2', { point: add(h1.contactPoint, [0.08, -0.015, 0]), normal: h1.attachmentNormal }), { label: 'drag a 8 cm da Hold1' });
    const squeeze = report.add(await sim.moveStep('Hold2', 'left', 8), { label: 'click verso Hold1 (atteso arresto)' });
    { const hs = (await sim.state()).holdStates; report.note(`Click di Hold2 verso Hold1 (partenza a 8 cm): applicati ${squeeze.detail.applied}/8, esito ${squeeze.reason ?? 'ok'} (${squeeze.detail.message ?? ''}); distanza finale fra i punti di contatto ${round(length(sub(hs.Hold2.contactPoint, hs.Hold1.contactPoint)) * 1000, 1)} mm; lastPoseDiagnostic ${JSON.stringify(squeeze.detail.poseDiagnostic ?? {})}`); }
    await shot('prese-a-contatto', 'Hold2 portata a click contro Hold1');
    report.add(await sim.moveStep('Hold2', 'right', 6), { label: 'separazione' });
    // 3i. Escape a metà operazione.
    report.add(await escapeMidDrag(sim, 'Hold2'));
    report.add(await sim.selectHold('Hold6'));
    report.add(await sim.menu('rotate'));
    report.add(await sim.escape());
    // 3j. Sgancia sotto lo strapiombo / sotto i volumi: dove finisce la presa?
    for (const [id, next] of [['Hold19', F('B/1').at(0.5, 0.86)], ['Hold16', F('B/2').at(0.5, 0.5)], ['Hold5', F('B/1').at(0.42, 0.12)]]) {
      const before = await stateOf(id);
      if (!before?.contactPoint) { report.note(`${id} non agganciata: sgancio saltato`); continue; }
      report.add(await sim.focusHold(id, { distance: 2 }));
      const detached = report.add(await sim.detach(id));
      const scene = await sim.state();
      const position = scene.selectedHoldId === id ? scene.selectedHoldPosition : null;
      if (detached.ok && position) freePos[id] = position;
      const seen = position ? await sim.visibility(position, null) : null;
      report.note(`Sgancio ${id} (${typeOf(id)}) da ${JSON.stringify(roundVec(before.contactPoint, 2))} normale ${JSON.stringify(roundVec(before.attachmentNormal, 2))}: ${detached.ok ? `libera in ${JSON.stringify(position && roundVec(position, 2))}, spostata di ${position ? round(length(sub(position, before.contactPoint)), 2) : '?'} m, in vista=${seen?.inView}, coperta dalla parete=${seen?.occluded}` : detached.reason}`);
      await shot(`sgancio-${id}`, `${id} appena sganciata (stessa inquadratura)`);
      if (id === 'Hold16') {
        report.add(await sim.menu('attach'));
        report.add(await sim.escape(), { label: 'Escape durante il targeting' });
      }
      await bringFree(id, 'dopo Sgancia');
      const again = report.add(await sim.attachAt(id, next, { distance: 1.8 }), { label: 'riaggancio altrove' });
      if (again.ok) await recordOrientation(id, next.faceId);
      else report.note(`Riaggancio ${id} su ${next.faceId}: ${again.reason} ${JSON.stringify(again.detail.poseDiagnostic ?? again.detail)}`);
    }
    await shot('dopo-riagganci', 'Dopo sgancia/riaggancia');
    // 3k. Rimuovi e riusa; riuso dello stesso modello; aggancio sopra un'altra presa; raccordo concavo; mensola.
    report.add(await sim.useHold('Hold6'), { label: 'secondo esemplare di una presa già in scena (atteso: non possibile)' });
    report.add(await sim.remove('Hold13'));
    const reused = report.add(await sim.useHold('Hold13'), { label: 'riuso dopo Rimuovi' });
    if (reused.ok && reused.detail.position) freePos.Hold13 = reused.detail.position;
    await bringFree('Hold13', 'dopo Utilizza');
    const h20 = await stateOf('Hold20');
    if (h20?.contactPoint) {
      const onTop = report.add(await sim.attachAt('Hold13', { point: h20.contactPoint, normal: h20.attachmentNormal, faceId: 'B/1' }, { distance: 1.8 }), { label: 'aggancio SOPRA Hold20 (atteso rifiuto)' });
      report.note(`Aggancio di Hold13 (blob) sopra Hold20: ${onTop.ok ? 'ACCETTATO (inatteso)' : onTop.reason} ${JSON.stringify(onTop.detail.poseDiagnostic ?? {})}`);
      await shot('aggancio-su-presa', 'Tentativo di agganciare il blob sopra la pinza');
    }
    await bringFree('Hold13', 'dopo aggancio rifiutato');
    const crease = report.add(await sim.attachAt('Hold13', F('B/1').at(0.5, 0.0), { distance: 1.5 }), { label: 'aggancio sul raccordo concavo kicker/board' });
    report.note(`Blob sul raccordo concavo kicker/board: ${crease.ok ? 'accettato' : crease.reason} ${JSON.stringify(crease.detail.poseDiagnostic ?? crease.detail)}`);
    await shot('raccordo-concavo', `Blob sul raccordo kicker/board: ${crease.ok ? 'accettato' : crease.reason}`);
    if (crease.ok) { await profile('Hold13', 0.7); report.add(await sim.detach('Hold13')); const sc = await sim.state(); if (sc.selectedHoldPosition) freePos.Hold13 = sc.selectedHoldPosition; }
    await bringFree('Hold13', 'prima della mensola');
    const shelf = report.add(await sim.attachAt('Hold13', F('W/1').at(0.5, 0.5), { distance: 1.5 }), { label: 'mensola del cuneo' });
    if (shelf.ok) { await recordOrientation('Hold13', 'W/1'); await profile('Hold13', 0.7); } else {
      report.note(`Blob sulla mensola W/1: ${shelf.reason} ${JSON.stringify(shelf.detail.poseDiagnostic ?? shelf.detail)}`);
      await bringFree('Hold13', 'dopo aggancio rifiutato');
      report.add(await sim.attachAt('Hold13', F('B/2').at(0.70, 0.5), { distance: 2 }), { label: 'ripiego' });
    }
    // Rimuovi una presa agganciata e riusala sul fianco verticale del prisma (faccia piccola, 0.13 m²).
    report.add(await sim.remove('Hold2'), { label: 'Rimuovi presa agganciata' });
    await place('Hold2', F('R/2').at(), { distance: 1.4, fallback: F('B/0').at(0.35, 0.6), label: 'riuso sul fianco del prisma' });
    // 3l. Dettagli.
    report.add(await sim.details('Hold12', 'dettagli-macro'));
    report.add(await sim.details('Hold1', 'dettagli-piede'));
    report.add(await sim.focusHold('Hold17', { distance: 1.5 }));
    {
      // Presa "dual" (due corpi separati): il punto di contatto cade nel vuoto fra i due corpi, dove il click non seleziona nulla.
      // Il select() del kit clicca li: qui si clicca su uno dei due corpi, come farebbe l'utente.
      const st = await sim.state();
      const h = st.holdStates.Hold17;
      const lateral = normalize(cross([0, 1, 0], h.attachmentNormal));
      for (const off of [-0.05, 0.05, -0.07, 0.07]) {
        const p = await sim.project(add(add(h.contactPoint, scale(lateral, off)), scale(h.attachmentNormal, 0.01)));
        await sim.page.mouse.click(p.x, p.y);
        await sim.page.waitForTimeout(150);
        if ((await sim.state()).selectedHoldId === 'Hold17') break;
      }
    }
    report.add(await sim.details('Hold17', 'dettagli-dual'));
    report.add(await sim.escape());
    // 3m. Camera: sotto lo strapiombo, di profilo, zoom.
    await view(F('B/1').at(0.5, 0.35).point, [0, -1, 0.25], 3, 'camera sotto lo strapiombo');
    await shot('camera-da-sotto', 'Camera sotto lo strapiombo che guarda verso l\'alto');
    report.add(await sim.zoom(-600));
    await shot('camera-zoom-avanti', 'Zoom in avanti da sotto');
    report.add(await sim.zoom(900));
    report.add(await sim.orbit(60, 0));
    report.add(await sim.pan(80, -40));
    await view(add(boardCenter, scale(nBoard, 0.9)), [1, 0.05, 0.12], 6, 'profilo finale');
    await shot('profilo-finale', 'Tracciatura di profilo');

    // ---------- 4. Export ----------
    await view([0, wall.bounds.center[1], wall.bounds.center[2]], [0, 0, 1], 6.5, 'inquadratura frontale');
    await shot('export-frontale-schermo', 'Schermo al momento dell\'export frontale');
    report.add(await sim.generateImage(join(shotsDir, 'guida-frontale.jpg')), { label: 'frontale' });
    report.shot(join(shotsDir, 'guida-frontale.jpg'), 'JPG Genera immagine — frontale');
    await view(boardCenter, nBoard, 5.5, 'inquadratura dal basso');
    report.add(await sim.generateImage(join(shotsDir, 'guida-dal-basso.jpg')), { label: 'dal basso' });
    report.shot(join(shotsDir, 'guida-dal-basso.jpg'), 'JPG Genera immagine — dal basso, perpendicolare alla board');
    await shot('finale', 'Stato finale');

    const scene = await sim.state();
    report.note(`Stato finale: ${Object.entries(scene.holdStates).map(([id, hold]) => `${id}=${hold.physicalState}`).join(', ')}`);
    report.note(`Prese libere fuori vista dopo Utilizza/Sgancia/rifiuto (${offscreen.length}): ${offscreen.join(' | ') || 'nessuna'}`);
    report.note(`Tolleranze attive (mm): ${JSON.stringify(scene.collisionTolerancesMm)}`);
    report.note(`Orientamento delle prese agganciate (rollDeg = inclinazione dell'asse laterale della presa rispetto all'orizzontale; upErrDeg = angolo fra "alto" della presa e direzione di salita sulla superficie): ${orientations.map((o) => `${o.id} ${o.type} su ${o.faceId} n=${JSON.stringify(o.normal)} roll=${o.rollDeg}° upErr=${o.upErrDeg ?? 'n/d'}°`).join('; ')}`);
  } finally {
    report.finish({ errors: sim.errors });
    await sim.close();
  }
});

// Sezione di analisi manuale (ANALISI.md) accodata al report generato.
const analysis = join(root, 'ANALISI.md');
if (existsSync(analysis)) appendFileSync(join(root, 'REPORT.md'), `\n${readFileSync(analysis, 'utf8')}`);
console.log(`Report: ${join(root, 'REPORT.md')}`);

/** Escape durante un drag di freccia: la presa deve restare dov'era e la modalità deve chiudersi. */
async function escapeMidDrag(sim, id) {
  const startedAt = Date.now();
  const entry = (ok, reason, detail) => ({ action: 'escape-mid-drag', holdId: id, ok, reason, detail, ms: Date.now() - startedAt, newErrors: [] });
  try {
    const mode = await sim.moveStep(id, 'up', 0); // entra in modalità Sposta senza click
    if (!mode.ok) return entry(false, mode.reason, mode.detail);
    const before = (await sim.state()).holdStates[id];
    const box = await sim.page.locator('[data-move="right"]').boundingBox();
    if (!box) return entry(false, 'handle-not-clickable', {});
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await sim.page.mouse.move(x, y);
    await sim.page.mouse.down();
    for (let i = 1; i <= 6; i += 1) { await sim.page.mouse.move(x + i * 12, y); await sim.page.waitForTimeout(25); }
    const during = await sim.state();
    await sim.page.keyboard.press('Escape');
    await sim.page.waitForTimeout(120);
    const afterEscape = await sim.state();
    await sim.page.mouse.up();
    await sim.page.waitForTimeout(150);
    const after = await sim.state();
    const unchanged = JSON.stringify(after.holdStates[id].contactPoint) === JSON.stringify(before.contactPoint);
    const detail = { previewDuringDrag: Boolean(during.dragPreview), modeAfterEscape: afterEscape.interactionMode, modeAfterRelease: after.interactionMode, selectedAfter: after.selectedHoldId, previewAfter: Boolean(after.dragPreview), poseUnchanged: unchanged, orbitEnabled: after.orbitControlsEnabled };
    const good = unchanged && after.interactionMode === 'idle' && after.selectedHoldId === null && !after.dragPreview && after.orbitControlsEnabled;
    return entry(good, good ? null : 'escape-mid-drag-inconsistent', detail);
  } catch (error) {
    return entry(false, 'exception', { message: String(error?.message ?? error).split('\n')[0] });
  }
}
