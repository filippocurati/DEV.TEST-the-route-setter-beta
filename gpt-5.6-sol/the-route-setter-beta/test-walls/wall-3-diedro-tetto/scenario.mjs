// Scenario "diedro con tetto": un tracciatore costruisce due vie su una parete nuova e le mette a punto.
// Uso (da test-walls):  $env:TRS_API_DIR = '<cartella backend pubblicato>';  node .\wall-3-diedro-tetto\scenario.mjs
//       TRS_DRY=1 node scenario.mjs   -> genera solo parete e prese e stampa la geometria.
// Porte: frontend 5193, backend 5093. Rieseguibile da zero, deterministico (seed prese 303).
import { existsSync, readFileSync, rmSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWall } from '../kit/wall-builder.mjs';
import { generateHolds } from '../kit/hold-generator.mjs';
import { withStack } from '../kit/stack.mjs';
import { openApp } from '../kit/user-sim.mjs';
import { createReport } from '../kit/report.mjs';
import { diedroTettoSpec } from './wall-def.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const shotsDir = join(root, 'screenshots');
rmSync(shotsDir, { recursive: true, force: true });
const FRONTEND_PORT = 5193;
const BACKEND_PORT = 5093;

// ---------- piccoli helper vettoriali ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(...a);
const norm = (a) => mul(a, 1 / len(a));
const r3 = (a) => a.map((v) => Math.round(v * 1000) / 1000);
const rotate = (v, q) => { // v ruotato dal quaternione [x,y,z,w]
  const [x, y, z, w] = q; const u = [x, y, z];
  const c1 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const c2 = [u[1] * c1[2] - u[2] * c1[1], u[2] * c1[0] - u[0] * c1[2], u[0] * c1[1] - u[1] * c1[0]];
  return add(v, add(mul(c1, 2 * w), mul(c2, 2)));
};

// ---------- 1. parete e prese ----------
const { spec } = diedroTettoSpec();
const wall = writeWall(root, spec);
const holds = generateHolds(root, {
  seed: 303,
  types: ['jug', 'crimp', 'sloper', 'pinch', 'pocket', 'foot', 'macro', 'blob', 'rail', 'flat', 'horn', 'dual', 'duotex', 'foot', 'foot', 'jug', 'crimp', 'sloper', 'foot', 'jug'],
});
if (process.env.TRS_DRY) { // solo parete e prese: stampa la geometria ed esce senza avviare lo stack
  console.log('bounds', wall.bounds, 'warnings', wall.warnings);
  for (const face of wall.faces) console.log(face.id.padEnd(14), face.kind.padEnd(12), 'tilt', String(face.tiltDeg).padStart(7), 'area', face.area.toFixed(2));
  process.exit(0);
}
const typeOf = (id) => holds.find((hold) => hold.id === id)?.type;
const report = createReport({ root, scenario: 'wall-3-diedro-tetto', wall, holds });
const F = (id) => wall.face(id);
const SX = F('SX'); const DX = F('DX'); const TETTO = F('TETTO'); const LABBRO = F('LABBRO');
// Lo spigolo interno e il lato condiviso da SX (vertici 1,2) e DX (vertici 0,3).
const cornerAt = (t) => add(DX.vertices[0], mul(sub(DX.vertices[3], DX.vertices[0]), t));
const OUT = norm([SX.normal[0] + DX.normal[0], 0, SX.normal[2] + DX.normal[2]]); // bisettrice del diedro, verso l'arrampicatore
report.note(`Parete: ${wall.faces.length} facce; SX tilt ${SX.tiltDeg} gradi (${SX.width.toFixed(2)} m), DX tilt ${DX.tiltDeg} gradi (${DX.width.toFixed(2)} m), TETTO tilt ${TETTO.tiltDeg} gradi, LABBRO tilt ${LABBRO.tiltDeg}; angolo interno ${(180 - (Math.acos(dot(SX.normal, DX.normal)) * 180) / Math.PI).toFixed(1)} gradi; avvisi kit: ${wall.warnings.length ? wall.warnings.join(' | ') : 'nessuno'}`);

const stackStartedAt = Date.now();
await withStack({ root, frontendPort: FRONTEND_PORT, backendPort: BACKEND_PORT }, async (stack) => {
  const stackMs = Date.now() - stackStartedAt;
  const manifest = await (await fetch(`${stack.backendUrl}/api/holds`)).json().catch(() => []);
  const failed = stack.holds.filter((hold) => hold.colliderStatus !== 'Ready');
  report.note(`Avvio stack (backend + Vite + collider): ${stackMs} ms. Collider Ready ${stack.holds.length - failed.length}/${stack.holds.length}.`
    + (failed.length ? ` NON pronti: ${failed.map((hold) => `${hold.id}=${hold.colliderStatus} (${manifest.find((item) => item.id === hold.id)?.colliderFailureReason ?? 'motivo non disponibile'})`).join('; ')}` : ''));

  const sim = await openApp({ url: stack.frontendUrl, shotsDir, wallTriangles: wall.triangles });
  const shot = async (name, caption) => report.shot(await sim.screenshot(name), caption);
  const A = (entry, context) => report.add(entry, context);
  /** Azione fuori dal kit (pilotata con sim.page), registrata con lo stesso formato. */
  const custom = async (action, holdId, body) => {
    const startedAt = Date.now(); const before = sim.errors.length; let outcome;
    try { outcome = await body(); } catch (error) { outcome = { ok: false, reason: 'exception', detail: { message: String(error?.message ?? error).split('\n')[0] } }; }
    return { action, holdId, ok: outcome.ok, reason: outcome.reason ?? null, detail: outcome.detail ?? {}, ms: Date.now() - startedAt, newErrors: sim.errors.slice(before).map((error) => `${error.kind}: ${error.text}`) };
  };
  /** Inquadra `point` guardandolo dalla direzione `dir` (camera = point + dir * distance). */
  const view = (point, dir, distance) => sim.aimAt({ point, normal: norm(dir) }, { distance });
  const orientations = [];
  /** Dopo un aggancio/spostamento: dove punta il "sopra" (+Y locale) della presa selezionata. */
  const noteOrientation = async (id, faceId, how) => {
    const scene = await sim.state();
    const hold = scene.holdStates[id];
    if (scene.selectedHoldId !== id || !hold?.attachmentNormal || !scene.selectedHoldRotation) return null;
    const n = hold.attachmentNormal;
    const up = rotate([0, 1, 0], scene.selectedHoldRotation);
    const zAxis = rotate([0, 0, 1], scene.selectedHoldRotation);
    const roofLike = Math.abs(n[1]) > 0.9;
    const reference = roofLike ? norm(sub(OUT, mul(n, dot(OUT, n)))) : norm(sub([0, 1, 0], mul(n, n[1])));
    const item = {
      id, type: typeOf(id), faceId, how, normal: r3(n), up: r3(up),
      upVsSurfaceUpDeg: Math.round((Math.acos(Math.max(-1, Math.min(1, dot(up, reference)))) * 180) / Math.PI * 10) / 10,
      reference: roofLike ? 'verso il labbro' : 'alto lungo la superficie',
      backToSurfaceDeg: Math.round((Math.acos(Math.max(-1, Math.min(1, dot(zAxis, n)))) * 180) / Math.PI * 100) / 100,
      twistDeg: Math.round(((hold.twistRadians * 180) / Math.PI) * 10) / 10,
      position: r3(scene.selectedHoldPosition), contact: r3(hold.contactPoint),
    };
    orientations.push(item);
    return item;
  };
  /** Utilizza + Aggancia + nota di orientamento. */
  const place = async (id, target, { distance = 2.2, label, shotName } = {}) => {
    const used = A(await sim.useHold(id));
    if (!used.ok) return used;
    const attached = A(await sim.attachAt(id, target, { distance }), { faceId: target.faceId, label });
    if (attached.ok) await noteOrientation(id, target.faceId, 'aggancio');
    else report.note(`Aggancio ${id} (${typeOf(id)}) su ${target.faceId} rifiutato: ${attached.reason} ${JSON.stringify(attached.detail.poseDiagnostic ?? attached.detail.message ?? '')}`);
    if (shotName) await shot(shotName, `${id} (${typeOf(id)}) su ${target.faceId}: ${attached.ok ? 'agganciata' : `RIFIUTATA (${attached.reason})`}`);
    return attached;
  };
  /** 2026-12-09: misura nel DOM sovrapposizioni maniglie/popup ed elementi fuori dal canvas (difetto D3 della prima analisi). */
  const overlayProbe = async (label) => {
    const data = await sim.page.evaluate(() => {
      const shown = (el) => !el.closest('[hidden]') && el.getBoundingClientRect().width > 0;
      const canvas = document.querySelector('[data-scene-canvas]').getBoundingClientRect();
      const buttons = [...document.querySelectorAll('[data-context-menu] [data-action]')].filter(shown).map((el) => ({ name: el.dataset.action, r: el.getBoundingClientRect() }));
      const handles = [...document.querySelectorAll('[data-move],[data-rotate]')].filter(shown).map((el) => ({ name: el.dataset.move ?? el.dataset.rotate, r: el.getBoundingClientRect() }));
      const overlaps = [];
      for (const b of buttons) for (const h of handles) {
        const w = Math.min(b.r.right, h.r.right) - Math.max(b.r.left, h.r.left);
        const t = Math.min(b.r.bottom, h.r.bottom) - Math.max(b.r.top, h.r.top);
        if (w > 0 && t > 0) overlaps.push(`${h.name}∩${b.name}=${Math.round(w)}×${Math.round(t)}px`);
      }
      const outside = [...buttons, ...handles].filter(({ r }) => r.left < canvas.left || r.top < canvas.top || r.right > canvas.right || r.bottom > canvas.bottom).map((e) => e.name);
      return { buttons: buttons.length, handles: handles.map((h) => h.name), overlaps, outside };
    });
    report.note(`Overlay [${label}]: pulsanti ${data.buttons}, maniglie ${data.handles.join('/') || 'nessuna'}; sovrapposizioni ${data.overlaps.join('; ') || 'nessuna'}; fuori dal canvas ${data.outside.join(', ') || 'nessuno'}.`);
  };
  const diag = async () => { const scene = await sim.state(); return { last: scene.lastActionResult, pose: scene.lastPoseDiagnostic && { blocker: scene.lastPoseDiagnostic.blocker, penetrationMm: Math.round(scene.lastPoseDiagnostic.penetrationMeters * 1e5) / 100, toleranceMm: Math.round(scene.lastPoseDiagnostic.toleranceMeters * 1e5) / 100, uncertain: scene.lastPoseDiagnostic.uncertain } }; };

  try {
    A(sim.ready);
    if (!sim.ready.ok) { await shot('avvio-fallito', 'Avvio fallito'); return; }
    const first = await sim.state();
    report.note(`Punto frontale app: ${r3(first.wallFrontReference)}; centro parete ${r3(first.wallCenter)}; tolleranze mm ${JSON.stringify(first.collisionTolerancesMm)}; triangoli TriMesh ${first.triMeshIndexCount / 3}.`);
    await shot('parete-caricata', 'Parete appena caricata (inquadratura iniziale dell\'app)');
    A(await view(cornerAt(0.55), add(OUT, [0.25, 0.1, 0]), 4.2));
    await shot('insieme-vuota', 'Vista d\'insieme del diedro vuoto');

    // ---------- 2a. VIA A: opposizione nel diedro, uscita sotto il tetto ----------
    await place('Hold6', SX.at(0.82, 0.10), { distance: 1.6, label: 'A piede sx basso', shotName: 'A-piede-sx' });
    await place('Hold14', DX.at(0.2, 0.14), { distance: 1.6, label: 'A piede dx basso' });
    await place('Hold1', DX.at(0.3, 0.4), { label: 'A partenza dx', shotName: 'A-jug-dx' });
    await place('Hold4', SX.at(0.45, 0.45), { label: 'A pinza sx centro' });
    await place('Hold3', F('VSPIG/1').at(0.5, 0.35), { distance: 1.6, label: 'A svaso su volume (faccia verso lo spigolo)', shotName: 'A-svaso-volume-spigolo' });
    await place('Hold2', DX.at(0.15, 0.62), { distance: 1.8, label: 'A tacca dx vicino allo spigolo interno' });
    await place('Hold15', F('VSPIG/0').at(0.5, 0.3), { distance: 1.4, label: 'A piede su faccia strapiombante del volume' });
    await place('Hold5', SX.at(0.5, 0.85), { label: 'A buco sx alto' });
    await place('Hold9', DX.at(0.25, 0.9), { distance: 1.8, label: 'A listello dx sotto il tetto', shotName: 'A-listello-sotto-tetto' });
    await place('Hold16', TETTO.at(0.2, 0.2), { distance: 1.7, label: 'A uscita: maniglia sul tetto vicino allo spigolo', shotName: 'A-jug-tetto' });
    A(await view(cornerAt(0.55), add(OUT, [0.2, 0.05, 0]), 4));
    A(await sim.escape());
    await shot('via-A', 'Via A completa (opposizione nel diedro)');

    // ---------- 2b. VIA B: dai volumi al tetto fino al labbro ----------
    await place('Hold19', DX.at(0.7, 0.2), { distance: 1.6, label: 'B piede dx' });
    await place('Hold8', DX.at(0.75, 0.45), { label: 'B blob dx' });
    await place('Hold17', F('VSOTTO/1').at(0.5, 0.5), { distance: 1.5, label: 'B tacca in rovescio sotto il prisma', shotName: 'B-tacca-rovescio-prisma' });
    // Sovrapposizione: lo svaso Hold18 prima sopra la maniglia Hold1, poi 8 cm a lato (attesi due rifiuti).
    A(await sim.useHold('Hold18'));
    const jugState = (await sim.state()).holdStates.Hold1;
    if (jugState?.contactPoint) {
      const onTop = A(await sim.attachAt('Hold18', { point: jugState.contactPoint, normal: jugState.attachmentNormal, faceId: 'DX' }, { distance: 1.8, escapeOnFail: false }), { faceId: 'DX', label: 'ATTESO RIFIUTO: stesso punto di Hold1' });
      report.note(`Sovrapposizione Hold18 sopra Hold1: ${onTop.ok ? 'ACCETTATA (inatteso)' : onTop.reason} ${JSON.stringify(await diag())}`);
      await shot('rifiuto-sovrapposizione', `Hold18 sullo stesso punto di Hold1: ${onTop.ok ? 'ACCETTATA' : `rifiuto ${onTop.reason}`} (shadow rossa attesa)`);
      A(await sim.escape());
      const beside = { point: add(jugState.contactPoint, mul(norm(sub(DX.vertices[1], DX.vertices[0])), 0.08)), normal: jugState.attachmentNormal, faceId: 'DX' };
      const near = A(await sim.attachAt('Hold18', beside, { distance: 1.8 }), { faceId: 'DX', label: 'ATTESO RIFIUTO: 8 cm a lato di Hold1' });
      report.note(`Hold18 a 8 cm da Hold1: ${near.ok ? 'ACCETTATA (inatteso)' : near.reason} ${JSON.stringify(near.detail.poseDiagnostic ?? {})}`);
      if (near.ok) A(await sim.detach('Hold18'));
    }
    {
      const target = F('VSOTTO/0').at(0.5, 0.5);
      const attached = A(await sim.attachAt('Hold18', target, { distance: 1.5 }), { faceId: target.faceId, label: 'B svaso sulla mensola del prisma' });
      if (attached.ok) await noteOrientation('Hold18', target.faceId, 'aggancio');
      await shot('B-svaso-mensola-prisma', `Hold18 sulla faccia superiore del prisma: ${attached.ok ? 'ok' : attached.reason}`);
    }
    await place('Hold20', TETTO.at(0.62, 0.15), { distance: 1.7, label: 'B maniglia sul tetto lato dx' });
    await place('Hold13', F('VTETTO/1').at(0.5, 0.3), { distance: 1.3, label: 'B duotex su piramide del tetto (faccia verso +Z)', shotName: 'B-duotex-volume-tetto' });
    await place('Hold12', F('VTETTO/3').at(0.5, 0.3), { distance: 0.9, label: 'B dual su piramide del tetto (faccia verso lo spigolo, normale con Z<0)', shotName: 'B-dual-volume-tetto-retro' });
    await place('Hold11', TETTO.at(0.62, 0.3), { distance: 1.7, label: 'B corno sul tetto vicino al labbro', shotName: 'B-corno-tetto' });
    await place('Hold10', LABBRO.at(0.5, 0.3), { distance: 1.8, label: 'B piatta sul labbro', shotName: 'B-piatta-labbro' });
    // Presa grande vicino allo spigolo interno: a 17 cm dallo spigolo deve collidere con l'altra faccia.
    A(await sim.useHold('Hold7'));
    const macroCorner = A(await sim.attachAt('Hold7', SX.at(0.93, 0.83), { distance: 2, escapeOnFail: false }), { faceId: 'SX', label: 'ATTESO RIFIUTO: macro a 17 cm dallo spigolo interno' });
    report.note(`Macro Hold7 a 17 cm dallo spigolo interno (SX 0.93,0.83): ${macroCorner.ok ? 'ACCETTATA (inatteso)' : macroCorner.reason} ${JSON.stringify(await diag())}`);
    await shot('rifiuto-macro-spigolo', `Macro a 17 cm dallo spigolo interno: ${macroCorner.ok ? 'ACCETTATA' : `rifiuto ${macroCorner.reason}`}`);
    if (macroCorner.ok) A(await sim.detach('Hold7')); else A(await sim.escape());
    {
      const target = SX.at(0.76, 0.84);
      const attached = A(await sim.attachAt('Hold7', target, { distance: 2 }), { faceId: 'SX', label: 'macro separata dallo spigolo (58 cm)' });
      if (attached.ok) await noteOrientation('Hold7', 'SX', 'aggancio');
      await shot('macro-sx-alto', `Macro su SX a 58 cm dallo spigolo: ${attached.ok ? 'ok (popup con presa grande)' : attached.reason}`);
    }
    A(await view(cornerAt(0.6), add(OUT, [-0.15, 0.05, 0]), 4));
    A(await sim.escape());
    await shot('vie-A-B', 'Le due vie dopo la prima stesura');

    // ---------- 3. messa a punto ----------
    // 3a. Sposta/ruota sulla faccia sinistra (click, drag freccia, drag libero).
    A(await sim.focusHold('Hold4', { distance: 1.4 }));
    A(await sim.moveStep('Hold4', 'right', 5));
    A(await sim.moveStep('Hold4', 'up', 3));
    A(await sim.moveDragArrow('Hold4', 'left', 80));
    A(await sim.moveDragFree('Hold4', { dx: 90, dy: -50 }));
    A(await sim.rotateStep('Hold4', 'clockwise', 10));
    A(await sim.rotateDrag('Hold4', 60));
    await shot('messa-a-punto-pinza', 'Hold4 (pinza) dopo click, drag e rotazione: maniglie di rotazione visibili');

    // 3b. Macro verso lo spigolo a click: deve fermarsi contro l'altra faccia, poi la separo.
    A(await sim.focusHold('Hold7', { distance: 2 }));
    const macroPush = A(await sim.moveStep('Hold7', 'right', 40), { faceId: 'SX', label: 'ATTESO ARRESTO: macro a click verso lo spigolo interno' });
    {
      const scene = await sim.state();
      const contact = scene.holdStates.Hold7.contactPoint;
      const distanceToCorner = contact ? len(sub(contact, cornerAt((contact[1]) / DX.vertices[3][1]))) : null;
      report.note(`Macro a click verso lo spigolo: applicati ${macroPush.detail.applied}/${macroPush.detail.requested} passi, motivo ${macroPush.reason}, distanza finale contatto-spigolo ${distanceToCorner?.toFixed(3)} m; ${JSON.stringify(await diag())}`);
    }
    await overlayProbe('macro Hold7, modalita Sposta, 2 m');
    await shot('macro-contro-spigolo', 'Macro spinta a click verso lo spigolo interno: arresto contro la faccia destra');
    A(await sim.moveStep('Hold7', 'left', 6), { faceId: 'SX', label: 'separo la macro dallo spigolo' });

    // 3c. Tacca vicino allo spigolo: a click non puo cambiare faccia; col drag libero si.
    A(await view(cornerAt(0.45), add(OUT, [0, 0.05, 0]), 2.6));
    const crimpPush = A(await sim.moveStep('Hold2', 'left', 35), { faceId: 'DX', label: 'ATTESO ARRESTO: tacca a click verso lo spigolo interno' });
    report.note(`Tacca Hold2 a click verso lo spigolo: applicati ${crimpPush.detail.applied}/${crimpPush.detail.requested}, motivo ${crimpPush.reason}; ${JSON.stringify(await diag())}`);
    await shot('tacca-allo-spigolo', 'Hold2 spinta a click fino allo spigolo interno');
    {
      const before = (await sim.state()).holdStates.Hold2;
      const dragged = A(await sim.moveDragArrow('Hold2', 'left', 170), { label: 'drag della freccia sinistra oltre lo spigolo interno (DX→SX)' });
      const after = (await sim.state()).holdStates.Hold2;
      const landed = wall.faces.filter((face) => dot(face.normal, after.attachmentNormal) > 0.995)
        .sort((l, r) => len(sub(l.center, after.contactPoint)) - len(sub(r.center, after.contactPoint)))[0]?.id ?? '?';
      const crossed = landed !== 'DX';
      if (dragged.ok) await noteOrientation('Hold2', landed, 'drag freccia oltre lo spigolo');
      report.note(`Drag freccia Hold2 oltre lo spigolo: ${dragged.ok ? 'ok' : dragged.reason}; normale prima ${r3(before.attachmentNormal)} dopo ${r3(after.attachmentNormal)} => faccia di arrivo ${landed}${crossed ? ' (ha cambiato superficie)' : ' (rimasta su DX)'}; spostamento ${(len(sub(after.contactPoint, before.contactPoint)) * 1000).toFixed(0)} mm; ${JSON.stringify(dragged.detail)}`);
      await shot('drag-freccia-oltre-spigolo', `Hold2 dopo il drag della freccia sinistra oltre lo spigolo interno: finita su ${landed}`);
      const back = A(await sim.moveDragFree('Hold2', DX.at(0.1, 0.6)), { faceId: 'DX', label: 'drag libero di ritorno su DX vicino allo spigolo' });
      if (back.ok) await noteOrientation('Hold2', 'DX', 'drag di ritorno SX→DX');
    }
    A(await view(cornerAt(0.4), add(OUT, [0, 0.05, 0]), 2.6));
    {
      const target = SX.at(0.92, 0.24);
      const moved = A(await sim.moveDragFree('Hold2', target), { faceId: 'SX', label: 'drag libero attraverso lo spigolo DX→SX' });
      if (moved.ok) await noteOrientation('Hold2', 'SX', 'drag DX→SX');
      report.note(`Drag Hold2 DX→SX: ${moved.ok ? 'ok' : moved.reason} ${JSON.stringify(moved.detail)}`);
      await shot('drag-attraverso-spigolo', `Hold2 trascinata da DX a SX attraverso lo spigolo: ${moved.ok ? 'ok' : moved.reason}`);
    }

    // 3d. Dalla parete al tetto con drag libero (listello).
    A(await view(DX.at(0.3, 0.92).point, add(mul(DX.normal, 0.7), [0, -0.75, 0]), 1.7));
    {
      const target = TETTO.at(0.34, 0.1);
      const moved = A(await sim.moveDragFree('Hold9', target), { faceId: 'TETTO', label: 'drag libero parete→tetto' });
      if (moved.ok) await noteOrientation('Hold9', 'TETTO', 'drag DX→TETTO');
      report.note(`Drag Hold9 DX→TETTO: ${moved.ok ? 'ok' : moved.reason} ${JSON.stringify(moved.detail)}`);
      await shot('drag-parete-tetto', `Hold9 (listello) trascinata da DX al tetto: ${moved.ok ? 'ok' : moved.reason}`);
    }

    // 3e. Da pannello a volume con drag libero (blob → fianco esterno del prisma).
    A(await view(mul(add(F('VSOTTO/2').center, DX.at(0.75, 0.45).point), 0.5), add(add(DX.normal, F('VSOTTO/2').normal), [0, -0.1, 0]), 2.4));
    {
      const target = F('VSOTTO/2').at(0.3, 0.3);
      const moved = A(await sim.moveDragFree('Hold8', target), { faceId: 'VSOTTO/2', label: 'drag libero pannello→volume' });
      if (moved.ok) await noteOrientation('Hold8', moved.detail.normalErrorDeg < 5 ? 'VSOTTO/2' : 'ALTRA FACCIA', 'drag DX→VSOTTO/2');
      report.note(`Drag Hold8 DX→VSOTTO/2: ${moved.ok ? 'ok' : moved.reason} ${JSON.stringify(moved.detail)}`);
      await shot('drag-pannello-volume', `Hold8 (blob) trascinata da DX al fianco del prisma: ${moved.ok ? 'ok' : moved.reason}`);
    }

    // 3f. Drag di un piede sopra un'altra presa: atteso rifiuto e ritorno al punto di partenza.
    A(await view(DX.at(0.3, 0.3).point, DX.normal, 2));
    {
      const scene = await sim.state();
      const jug = scene.holdStates.Hold1;
      const before = scene.holdStates.Hold14.contactPoint;
      const moved = A(await sim.moveDragFree('Hold14', { point: jug.contactPoint, normal: jug.attachmentNormal }), { faceId: 'DX', label: 'ATTESO RIFIUTO: piede trascinato sopra Hold1' });
      const after = (await sim.state()).holdStates.Hold14.contactPoint;
      report.note(`Drag Hold14 sopra Hold1: ${moved.ok ? 'ACCETTATO (inatteso)' : moved.reason}; rollback ${(len(sub(after, before)) * 1000).toFixed(2)} mm dal punto iniziale; ${JSON.stringify(await diag())}`);
      await shot('rifiuto-drag-su-presa', `Piede trascinato sopra la maniglia: ${moved.ok ? 'ACCETTATO' : `rifiuto ${moved.reason}`}`);
    }

    // 3g. Lavoro sul tetto: rotazione a click e drag, spostamento a click.
    A(await sim.focusHold('Hold16', { distance: 1.4 }));
    A(await sim.rotateStep('Hold16', 'counterclockwise', 15), { faceId: 'TETTO' });
    {
      const pushed = A(await sim.moveStep('Hold16', 'up', 4), { faceId: 'TETTO', label: 'ATTESO ARRESTO: maniglia sul tetto a click contro la piramide VTETTO' });
      report.note(`Hold16 sul tetto a click verso la piramide: applicati ${pushed.detail.applied}/${pushed.detail.requested}, motivo ${pushed.reason}, messaggio "${pushed.detail.message ?? ''}"; ${JSON.stringify(await diag())}`);
      A(await sim.moveStep('Hold16', 'down', 6), { faceId: 'TETTO', label: 'tetto: click in direzione libera' });
    }
    await shot('tetto-ruota-click', 'Hold16 sul tetto dal basso: rotazione e spostamento a click');
    A(await sim.focusHold('Hold20', { distance: 1.4 }));
    A(await sim.rotateDrag('Hold20', -90), { faceId: 'TETTO' });
    A(await sim.moveDragArrow('Hold20', 'left', 60), { faceId: 'TETTO' });
    await noteOrientation('Hold20', 'TETTO', 'dopo rotate-drag -90 e drag freccia');
    await shot('tetto-ruota-drag', 'Hold20 sul tetto dopo rotazione con drag');
    A(await sim.rotateStep('Hold11', 'clockwise', 20), { faceId: 'TETTO', label: 'corno sul tetto' });

    // 3h. Profili ravvicinati per controllare l'appoggio (di fronte, poi di taglio).
    for (const [id, azimuth, polar] of [['Hold1', 78, 0], ['Hold3', -75, 0], ['Hold16', 0, -78], ['Hold11', 0, -78], ['Hold10', 82, 0], ['Hold12', 0, -70], ['Hold17', 0, -60]]) {
      const focused = A(await sim.focusHold(id, { distance: 0.6 }));
      await shot(`fronte-${id}`, `${id} (${typeOf(id)}) di fronte da 0.6 m${focused.ok ? '' : ` — inquadratura KO: ${focused.reason}`}`);
      A(await sim.orbit(azimuth, polar));
      await shot(`profilo-${id}`, `${id} (${typeOf(id)}) di profilo: il retro deve poggiare sulla superficie`);
    }

    // 3i. Prese piccole: popup e frecce su un piede visto da lontano e da vicino.
    A(await view(SX.at(0.82, 0.10).point, SX.normal, 3));
    A(await sim.selectHold('Hold6'));
    await shot('piede-lontano-popup', 'Piede Hold6 selezionato da 3 m: popup');
    A(await sim.moveStep('Hold6', 'up', 2));
    await overlayProbe('piede Hold6, modalita Sposta, 3 m');
    await shot('piede-lontano-frecce', 'Piede Hold6 in Sposta da 3 m: frecce');
    A(await sim.focusHold('Hold6', { distance: 0.5 }));
    A(await sim.rotateStep('Hold6', 'clockwise', 5));
    await shot('piede-vicino-ruota', 'Piede Hold6 in Ruota da 0.5 m');
    A(await sim.escape());

    // 3j. Sgancia e riaggancia altrove: dove finisce la presa sganciata dal tetto e dentro il diedro?
    for (const [id, target, label] of [['Hold16', LABBRO.at(0.78, 0.5), 'tetto → labbro'], ['Hold2', DX.at(0.12, 0.52), 'diedro basso → DX vicino allo spigolo']]) {
      const before = (await sim.state()).holdStates[id];
      const detached = A(await sim.detach(id), { label: `sgancio (${label})` });
      const scene = await sim.state();
      const position = scene.selectedHoldPosition;
      if (position && before.contactPoint) {
        const offset = sub(position, before.contactPoint);
        const inFront = await sim.visibility(position, null);
        report.note(`Sgancio ${id}: ${detached.ok ? 'ok' : detached.reason}; la presa libera finisce a ${r3(position)}, cioe ${len(offset).toFixed(2)} m dal punto di contatto lungo la normale ${r3(before.attachmentNormal)} (quota ${position[1].toFixed(2)} m); visibile senza muovere la camera: ${inFront.inView && !inFront.occluded}.`);
      }
      A(await view(cornerAt(0.6), add(OUT, [0.15, 0, 0]), 4.2));
      await shot(`sganciata-${id}`, `${id} sganciata (${label}): posizione della presa libera`);
      const attached = A(await sim.attachAt(id, target, { distance: 1.8 }), { faceId: target.faceId, label: `riaggancio (${label})` });
      if (attached.ok) await noteOrientation(id, target.faceId, 'riaggancio');
      await shot(`riagganciata-${id}`, `${id} riagganciata su ${target.faceId}: ${attached.ok ? 'ok' : attached.reason}`);
    }

    // 3k. Rimuovi e riusa; stesso modello due volte; Escape a meta operazione; Dettagli.
    A(await sim.remove('Hold19'));
    A(await sim.useHold('Hold1'), { label: 'ATTESO RIFIUTO: secondo esemplare dello stesso modello gia in scena' });
    report.note(`Catalogo dopo le azioni: ${await sim.page.locator('[data-catalog-count]').textContent()} prese disponibili; card Hold1 presente: ${await sim.page.locator('[data-hold-id="Hold1"]').count() > 0}.`);
    await shot('catalogo-senza-doppioni', 'Catalogo: le prese in scena non sono piu disponibili (un solo esemplare per modello)');
    A(await sim.useHold('Hold19'));
    A(await sim.menu('attach'));
    A(await sim.escape(), { label: 'Escape durante il targeting di aggancio' });
    {
      const scene = await sim.state();
      report.note(`Dopo Escape in aggancio: Hold19 in scena ${scene.holdInstanceIds.includes('Hold19')}, stato ${scene.holdStates.Hold19?.physicalState}, modalita ${scene.interactionMode}.`);
    }
    {
      const target = DX.at(0.86, 0.12);
      const attached = A(await sim.attachAt('Hold19', target, { distance: 1.6 }), { faceId: 'DX', label: 'piede riusato dopo Rimuovi' });
      if (attached.ok) await noteOrientation('Hold19', 'DX', 'riuso');
    }
    A(await sim.focusHold('Hold1', { distance: 1.5 }));
    A(await custom('escape-mid-drag', 'Hold1', async () => {
      const selected = await sim.selectHold('Hold1');
      if (!selected.ok) return { ok: false, reason: selected.reason };
      const entered = await sim.menu('move');
      if (!entered.ok) return { ok: false, reason: entered.reason };
      const handle = await sim.page.locator('[data-move="right"]').boundingBox();
      if (!handle) return { ok: false, reason: 'handle-not-clickable' };
      const before = (await sim.state()).holdStates.Hold1.contactPoint;
      const start = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
      await sim.page.mouse.move(start.x, start.y);
      await sim.page.mouse.down();
      for (let i = 1; i <= 6; i += 1) { await sim.page.mouse.move(start.x + i * 12, start.y); await sim.page.waitForTimeout(25); }
      const during = await sim.state();
      await shot('escape-a-meta-drag', 'Drag della freccia in corso (shadow gialla) un attimo prima di Escape');
      await sim.page.keyboard.press('Escape');
      await sim.page.waitForTimeout(120);
      const afterEscape = await sim.state();
      await sim.page.mouse.up();
      await sim.page.waitForTimeout(150);
      const scene = await sim.state();
      const moved = len(sub(scene.holdStates.Hold1.contactPoint, before)) * 1000;
      const clean = moved < 0.01 && scene.interactionMode === 'idle' && scene.selectedHoldId === null && !scene.dragPreview && scene.orbitControlsEnabled;
      return { ok: clean, reason: clean ? null : 'escape-drag-dirty', detail: { previewDuring: Boolean(during.dragPreview), movedMm: Math.round(moved * 100) / 100, modeAfterEscape: afterEscape.interactionMode, mode: scene.interactionMode, selected: scene.selectedHoldId, orbitControlsEnabled: scene.orbitControlsEnabled, previewObjects: scene.previewObjectCount } };
    }), { faceId: 'DX', label: 'Escape a meta drag: posa invariata attesa' });
    A(await sim.details('Hold7', 'dettagli-macro'));
    A(await sim.details('Hold12', 'dettagli-dual'));
    A(await sim.details('Hold6', 'dettagli-piede'));
    A(await sim.escape());

    // 3l. Camera: orbita e zoom per lavorare sulle facce laterali e guardare il tetto dal basso.
    A(await view(cornerAt(0.5), OUT, 3.5));
    A(await sim.orbit(45, 0));
    await shot('camera-faccia-sx', 'Orbita di 45 gradi: faccia sinistra di fronte');
    A(await sim.orbit(-95, 0));
    await shot('camera-faccia-dx', 'Orbita opposta: faccia destra di fronte');
    A(await sim.zoom(-900));
    {
      const scene = await sim.state();
      report.note(`Zoom massimo verso l'interno del diedro: distanza camera-target ${len(sub(scene.cameraPosition, scene.controlsTarget)).toFixed(3)} m (minimo app dopo DEC-030 = 0.05 m; prima era il 5% della dimensione massima = ${(scene.wallMaxDimension * 0.05).toFixed(3)} m); camera ${r3(scene.cameraPosition)}.`);
    }
    await shot('camera-zoom-dentro', 'Zoom al massimo dentro il diedro');
    A(await sim.zoom(900));
    A(await view(add(TETTO.center, mul(TETTO.normal, 0.3)), [0.05, -1, 0.25], 2.2));
    await shot('camera-tetto-dal-basso', 'Tetto visto dal basso');

    // ---------- 4. export ----------
    A(await view(cornerAt(0.6), add(OUT, [0.1, 0.05, 0]), 4.6));
    await shot('insieme-finale', 'Vista d\'insieme finale (prima dell\'export frontale)');
    A(await sim.generateImage(join(shotsDir, 'guida-frontale.jpg')), { label: 'export frontale nel diedro' });
    report.shot(join(shotsDir, 'guida-frontale.jpg'), 'JPG esportato: frontale nel diedro');
    A(await view(add(TETTO.center, mul(TETTO.normal, 0.3)), [0.05, -1, 0.45], 2.7));
    A(await sim.generateImage(join(shotsDir, 'guida-tetto.jpg')), { label: 'export dal basso verso il tetto' });
    report.shot(join(shotsDir, 'guida-tetto.jpg'), 'JPG esportato: dal basso verso il tetto');

    // ---------- stato finale ----------
    const end = await sim.state();
    const attachedIds = end.holdInstanceIds.filter((id) => end.holdStates[id].physicalState === 'attached');
    report.note(`Stato finale: ${end.holdInstanceIds.length} prese in scena, ${attachedIds.length} agganciate, libere: ${end.holdInstanceIds.filter((id) => !attachedIds.includes(id)).join(', ') || 'nessuna'}.`);
    report.note('Orientamento delle prese (up = +Y locale in coordinate mondo; angolo = scostamento dal riferimento; retro = angolo fra +Z locale e normale):');
    for (const item of orientations) {
      report.note(`  ${item.id} ${item.type} su ${item.faceId} [${item.how}]: normale ${JSON.stringify(item.normal)}, up ${JSON.stringify(item.up)}, ${item.upVsSurfaceUpDeg} gradi da "${item.reference}", retro ${item.backToSurfaceDeg} gradi, twist ${item.twistDeg} gradi`);
    }
  } finally {
    report.finish({ errors: sim.errors });
    await sim.close();
  }
});
// La sezione di analisi (scritta a mano dopo aver guardato gli screenshot) viene riaccodata a ogni esecuzione.
if (existsSync(join(root, 'ANALISI.md'))) appendFileSync(join(root, 'REPORT.md'), `\n${readFileSync(join(root, 'ANALISI.md'), 'utf8')}`);
console.log(`Report: ${join(root, 'REPORT.md')}`);
