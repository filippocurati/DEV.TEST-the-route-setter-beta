// Scenario "prua a piu facce con macro-volumi": un tracciatore costruisce due blocchi su una prua convessa.
// Uso (PowerShell, dalla cartella test-walls):
//   $env:TRS_API_DIR = '<cartella backend pubblicato>'
//   node .\wall-4-prua-macro\scenario.mjs        (porte 5194/5094, rieseguibile da zero)
//   $env:TRS_DRY = 1; node .\wall-4-prua-macro\scenario.mjs   -> genera solo parete e prese e stampa la geometria.
import { appendFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWall } from '../kit/wall-builder.mjs';
import { generateHolds } from '../kit/hold-generator.mjs';
import { withStack } from '../kit/stack.mjs';
import { openApp } from '../kit/user-sim.mjs';
import { createReport } from '../kit/report.mjs';
import { add, sub, scale, dot, cross, length, normalize, distance, angleDeg, rotateByQuaternion, round, roundVec } from '../kit/util.mjs';
import { prowSpec, HOLD_TYPES_404 } from './wall-spec.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const shotsDir = join(root, 'screenshots');
rmSync(shotsDir, { recursive: true, force: true });
const FRONTEND_PORT = 5194;
const BACKEND_PORT = 5094;

// 1. Parete e prese ---------------------------------------------------------------------------------------------
const wall = writeWall(root, prowSpec());
const holds = generateHolds(root, { seed: 404, types: HOLD_TYPES_404 });
if (process.env.TRS_DRY) { // solo parete e prese: stampa la geometria ed esce senza avviare lo stack
  console.log('bounds', wall.bounds, 'warnings', wall.warnings);
  for (const face of wall.faces) console.log(face.id.padEnd(14), face.kind.padEnd(12), 'tilt', String(face.tiltDeg).padStart(7), 'area', face.area.toFixed(2));
  process.exit(0);
}
const holdOf = (id) => holds.find((hold) => hold.id === id);
const report = createReport({ root, scenario: 'wall-4-prua-macro', wall, holds });
report.note(`Parete: ${wall.faces.filter((face) => face.kind === 'panel').map((face) => `${face.id} tilt ${face.tiltDeg}° n=[${roundVec(face.normal, 2)}]`).join('; ')}`);
if (wall.warnings.length) report.note(`wall.warnings: ${wall.warnings.join(' | ')}`); else report.note('wall.warnings: nessuno');

const stackStartedAt = Date.now();
await withStack({ root, frontendPort: FRONTEND_PORT, backendPort: BACKEND_PORT }, async (stack) => {
  const stackMs = Date.now() - stackStartedAt;
  report.note(`Avvio stack (backend + collider + Vite): ${stackMs} ms. Collider: ${stack.holds.map((hold) => `${hold.id}=${hold.colliderStatus}`).join(', ')}`);
  const failed = stack.holds.filter((hold) => hold.colliderStatus !== 'Ready');
  if (failed.length) {
    const manifest = await (await fetch(`${stack.backendUrl}/api/holds`)).json().catch(() => []);
    for (const hold of failed) report.note(`Collider NON pronto ${hold.id}: ${JSON.stringify(manifest.find?.((item) => item.id === hold.id)?.colliderFailureReason ?? hold)}`);
  }
  const openStartedAt = Date.now();
  const sim = await openApp({ url: stack.frontendUrl, shotsDir, wallTriangles: wall.triangles });
  const { page } = sim;
  const A = (entry, context) => report.add(entry, context);
  const shot = async (name, caption) => report.shot(await sim.screenshot(name), caption);
  const F = (faceId, u = 0.5, v = 0.5) => wall.face(faceId).at(u, v);
  const wait = (ms = 100) => page.waitForTimeout(ms);
  /** Azione personalizzata (gesti non coperti dal kit) nello stesso formato degli esiti del kit. */
  const custom = async (action, holdId, body) => {
    const startedAt = Date.now();
    const errorsBefore = sim.errors.length;
    let outcome;
    try { outcome = await body(); } catch (error) { outcome = { ok: false, reason: 'exception', detail: { message: String(error?.message ?? error).split('\n')[0] } }; }
    return { action, holdId: holdId ?? null, ok: outcome.ok, reason: outcome.reason ?? null, detail: outcome.detail ?? {}, ms: Date.now() - startedAt, newErrors: sim.errors.slice(errorsBefore).map((error) => `${error.kind}: ${error.text}`) };
  };
  /** Rotazione (gradi, attorno alla normale) fra l'asse +Y locale della presa e "l'alto" della faccia. */
  const upRoll = async (id) => {
    const scene = await sim.state();
    if (scene.selectedHoldId !== id || !scene.selectedHoldRotation) return null;
    const normal = scene.holdStates[id].attachmentNormal;
    const ideal = sub([0, 1, 0], scale(normal, normal[1]));
    if (length(ideal) < 0.3) return null; // faccia quasi orizzontale: "alto" non definito
    const localUp = rotateByQuaternion([0, 1, 0], scene.selectedHoldRotation);
    const angle = angleDeg(localUp, ideal);
    return round((dot(cross(normalize(ideal), localUp), normal) >= 0 ? 1 : -1) * angle, 1);
  };
  const placements = [];
  const OVERVIEW = { point: [0, 1.9, 0.6], normal: [0, 0, 1] };
  let hiddenAfterUse = 0;
  const menuVisible = () => page.locator('[data-context-menu]').isVisible().catch(() => false);
  /** Utilizza; se la presa nasce fuori vista (camera vicina alla parete) il popup non compare: come farebbe l'utente, si allontana. */
  const use = async (id) => {
    const entry = A(await sim.useHold(id));
    if (entry.ok && !await menuVisible()) {
      hiddenAfterUse += 1;
      const scene = await sim.state();
      report.note(`Dopo Utilizza ${id}: presa creata a [${roundVec(scene.selectedHoldPosition ?? [], 2)}] ma FUORI VISTA (camera a [${roundVec(scene.cameraPosition, 2)}], ${round(distance(scene.cameraPosition, scene.controlsTarget), 2)} m dal target): nessun popup; recupero con inquadratura d'insieme.`);
      if (hiddenAfterUse === 1) report.shot(await sim.screenshot('utilizza-presa-fuori-vista'), `Dopo Utilizza ${id} con camera vicina alla parete: la presa nasce fuori vista e non compare alcun popup`);
      A(await sim.aimAt(OVERVIEW, { distance: 7 }), { label: 'recupero presa nata fuori vista' });
    }
    return entry;
  };
  /** Presa libera non selezionata: per cliccarla deve essere in vista (sta 2 m davanti alla parete). */
  const overviewIfUnselected = async (id) => {
    if ((await sim.state()).selectedHoldId !== id) A(await sim.aimAt(OVERVIEW, { distance: 7 }), { label: `inquadratura per riselezionare ${id} libera` });
  };
  const attach = async (id, faceId, u, v, { distance: d = 2.2, label, escapeOnFail = true } = {}) => {
    await overviewIfUnselected(id);
    const entry = await sim.attachAt(id, F(faceId, u, v), { distance: d, escapeOnFail });
    if (entry.ok) entry.detail.upRollDeg = await upRoll(id);
    A(entry, { faceId, label });
    const face = wall.face(faceId);
    placements.push(`${id} ${holdOf(id).type} → ${faceId} (tilt ${face.tiltDeg}°, nz ${round(face.normal[2], 2)}) u=${u} v=${v}: ${entry.ok ? `OK, errore posizione ${entry.detail.positionErrorMm} mm, normale ${entry.detail.normalErrorDeg}°, rotazione dell'alto ${entry.detail.upRollDeg}°` : `KO ${entry.reason} ${JSON.stringify(entry.detail.poseDiagnostic ?? entry.detail.message ?? '')}`}${label ? ` [${label}]` : ''}`);
    return entry;
  };
  const place = async (id, faceId, u = 0.5, v = 0.5, options) => { await use(id); return attach(id, faceId, u, v, options); };
  /** Misura popup e maniglie: dentro la viewport? cliccabili (non coperti)? */
  const overlayAudit = async (label) => {
    const data = await page.evaluate(() => {
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const canvas = document.querySelector('[data-scene-canvas]')?.getBoundingClientRect();
      const describe = (element) => {
        const box = element.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) return { visible: false };
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        const top = document.elementFromPoint(cx, cy);
        return {
          visible: true, box: [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)],
          inViewport: box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height,
          inCanvas: canvas ? box.x >= canvas.x && box.y >= canvas.y && box.x + box.width <= canvas.x + canvas.width && box.y + box.height <= canvas.y + canvas.height : null,
          clickable: Boolean(top && (top === element || element.contains(top))),
        };
      };
      const menu = document.querySelector('[data-context-menu]');
      const handles = {};
      for (const element of document.querySelectorAll('[data-move],[data-rotate]')) handles[element.dataset.move ?? element.dataset.rotate] = describe(element);
      const overlaps = [];
      if (menu && !menu.hidden) for (const handle of document.querySelectorAll('[data-move],[data-rotate]')) {
        const h = handle.getBoundingClientRect();
        if (h.width === 0) continue;
        for (const button of menu.querySelectorAll('button')) {
          const b = button.getBoundingClientRect();
          const w = Math.min(h.right, b.right) - Math.max(h.left, b.left);
          const t = Math.min(h.bottom, b.bottom) - Math.max(h.top, b.top);
          if (w > 2 && t > 2) overlaps.push(`${handle.dataset.move ?? handle.dataset.rotate}→${button.textContent.trim()} (${Math.round((100 * w * t) / (b.width * b.height))}% del pulsante)`);
        }
      }
      return { overlaps, viewport, canvas: canvas ? [Math.round(canvas.x), Math.round(canvas.y), Math.round(canvas.width), Math.round(canvas.height)] : null, menu: menu ? describe(menu) : null, handles };
    });
    const scene = await sim.state();
    const id = scene.selectedHoldId;
    const cameraDistance = id && scene.holdStates[id]?.contactPoint ? round(distance(scene.cameraPosition, scene.holdStates[id].contactPoint), 2) : null;
    const handleList = Object.entries(data.handles).filter(([, item]) => item.visible);
    const bad = handleList.filter(([, item]) => !item.inCanvas || !item.clickable).map(([name, item]) => `${name}${item.inCanvas ? '' : ':fuori'}${item.clickable ? '' : ':coperta'}`);
    const menuBad = data.menu?.visible ? (!data.menu.inViewport ? 'fuori schermo' : null) : 'non visibile';
    report.note(`Overlay [${label}] ${id} a ${cameraDistance} m, modalita ${scene.interactionMode}: popup ${data.menu?.visible ? `box ${data.menu.box}` : 'assente'}${menuBad ? ` (${menuBad})` : ' ok'}; maniglie ${handleList.length ? handleList.map(([name, item]) => `${name}@${item.box.slice(0, 2)}`).join(' ') : 'nessuna'}${bad.length ? ` — PROBLEMI: ${bad.join(', ')}` : ''}${data.overlaps.length ? ` — SOVRAPPOSIZIONI maniglia/popup: ${data.overlaps.join('; ')}` : ''}`);
    return { data, bad, menuBad };
  };
  /** Un errore dello scenario in una fase non deve impedire le fasi successive. */
  const phase = async (name, body) => {
    try { await body(); } catch (error) {
      report.note(`ERRORE DELLO SCENARIO nella fase ${name}: ${String(error?.stack ?? error).split('\n').slice(0, 3).join(' | ')}`);
      await page.mouse.up().catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
    }
  };
  const contactOf = async (id) => (await sim.state()).holdStates[id]?.contactPoint ?? null;
  const mm = (a, b) => (a && b ? round(distance(a, b) * 1000, 1) : null);

  try {
    A(sim.ready);
    report.note(`Apertura pagina fino a "Parete pronta": ${Date.now() - openStartedAt} ms (di cui attesa stato ${sim.ready.ms} ms).`);
    await shot('parete-caricata', 'Vista iniziale: prua con cuneo, semisfera e box');
    if (!sim.ready.ok) return;
    A(await sim.orbit(-45, 0));
    await shot('parete-da-sinistra', 'Parete vista da sinistra (faccia L appoggiata/strapiombante)');
    A(await sim.orbit(90, 0));
    await shot('parete-da-destra', 'Parete vista da destra (faccia R strapiombante 28°, box a cavallo dello spigolo)');
    A(await sim.orbit(-45, 0));

    // 2A. Blocco 1: frontale, macro sui pannelli e prese piccole sulle facce dei volumi ---------------------------
    await place('Hold1', 'F/1', 0.3, 0.14, { distance: 2.6 });
    await shot('macro1-frontale', 'Hold1 (macro 53x40 cm) sulla banda alta della frontale, sotto la semisfera');
    A(await sim.useHold('Hold1'), { label: 'riuso dello stesso modello gia in scena (atteso: non disponibile)' });

    // Macro contro il cuneo: il punto e libero ma il macro (36x37 cm) entra nel fianco del cuneo.
    await use('Hold2');
    const macroVsWedge = await attach('Hold2', 'F/0', 0.74, 0.42, { distance: 2.4, label: 'macro contro CUNEO (atteso rifiuto)', escapeOnFail: false });
    await shot('rifiuto-macro-contro-cuneo', `Hold2 macro a 12 cm dal fianco del cuneo: ${macroVsWedge.ok ? 'ACCETTATA' : `rifiutata (${macroVsWedge.reason})`}`);
    report.note(`Feedback UI dopo macro contro cuneo: "${(await sim.feedback())?.trim()}"`);
    if (macroVsWedge.ok) { A(await sim.detach('Hold2')); await attach('Hold2', 'F/0', 0.3, 0.82, { distance: 2.4 }); } else {
      // Come farebbe l'utente: resta in modalita Aggancia, sposta il mouse su un punto libero e riclicca.
      const target = F('F/0', 0.3, 0.82);
      const retry = await custom('attach', 'Hold2', async () => {
        const before = await sim.state();
        if (before.interactionMode !== 'attach-targeting') return { ok: false, reason: 'mode-not-entered', detail: { mode: before.interactionMode } };
        const seen = await sim.visibility(target.point, target.normal);
        if (!seen.visible) return { ok: false, reason: seen.occluded ? 'target-occluded' : 'target-offscreen', detail: {} };
        await page.mouse.move(seen.x + 10, seen.y + 6);
        await page.mouse.move(seen.x, seen.y, { steps: 4 });
        await wait(150);
        await page.mouse.down();
        await page.mouse.up();
        await wait(150);
        const scene = await sim.state();
        const hold = scene.holdStates.Hold2;
        const attached = hold.physicalState === 'attached';
        return { ok: attached, reason: attached ? null : (scene.lastActionResult?.reason ?? scene.lastActionResult?.status ?? 'no-result'), detail: { status: scene.lastActionResult?.status, message: scene.lastActionResult?.message, faceId: 'F/0', ...(attached ? { positionErrorMm: round(distance(hold.contactPoint, target.point) * 1000, 1), normalErrorDeg: round(angleDeg(hold.attachmentNormal, target.normal), 2), upRollDeg: await upRoll('Hold2') } : {}) } };
      });
      A(retry, { faceId: 'F/0', label: 'secondo click nella stessa modalita Aggancia, punto libero' });
      placements.push(`Hold2 macro → F/0 u=0.3 v=0.82 (secondo click senza uscire da Aggancia): ${retry.ok ? `OK, errore posizione ${retry.detail.positionErrorMm} mm, alto ${retry.detail.upRollDeg}°` : `KO ${retry.reason}`}`);
      if (!retry.ok) { A(await sim.escape()); await attach('Hold2', 'F/0', 0.3, 0.82, { distance: 2.4 }); }
    }

    await place('Hold6', 'CUNEO/0', 0.3, 0.65, { distance: 1.8 });
    await place('Hold11', 'CUNEO/0', 0.75, 0.2, { distance: 1.5 });
    await place('Hold4', 'CUNEO/1', 0.5, 0.5, { distance: 1.6 });
    await place('Hold7', 'CUNEO/2', 0.5, 0.5, { distance: 1.6 });
    await shot('cuneo-lavorato', 'Cuneo: tacca e piede sulla rampa, maniglia sulla mensola, tacca sul fianco sinistro (normale -X)');
    await place('Hold13', 'DOME/9', 0.5, 0.5, { distance: 1.5 });
    await place('Hold14', 'DOME/12', 0.5, 0.5, { distance: 1.6 });
    await place('Hold19', 'DOME/0', 0.5, 0.5, { distance: 1.6 });
    await place('Hold16', 'DOME/17', 0.5, 0.5, { distance: 1.6 });
    A(await sim.aimAt({ point: wall.face('DOME/17').center, normal: [0, -0.2, 1] }, { distance: 2.2 }));
    await shot('semisfera-lavorata', 'Semisfera: piede, blob, duotex e piatta sulle faccette');
    await place('Hold9', 'BOX/0', 0.5, 0.5, { distance: 1.8 });
    await place('Hold18', 'BOX/4', 0.5, 0.5, { distance: 1.6 });
    await place('Hold17', 'BOX/3', 0.5, 0.5, { distance: 1.6 });
    await shot('box-lavorato', 'Box a cavallo dello spigolo: pinza sul frontale, dual sul fianco verso la frontale, corno sulla mensola');
    await place('Hold5', 'F/1', 0.55, 0.93, { distance: 2.2 });
    await shot('top-frontale', 'Hold5 (maniglia di top) in alto sulla frontale');

    // 2B. Blocco 2: parte dalla faccia sinistra (appoggiata), gira lo spigolo e finisce sulla frontale/destra -------
    await place('Hold12', 'L/0', 0.35, 0.1, { distance: 1.8 });
    await place('Hold15', 'L/0', 0.5, 0.45, { distance: 2.2 });
    await place('Hold20', 'L/0', 0.88, 0.75, { distance: 2.2 });
    await place('Hold10', 'L/1', 0.5, 0.35, { distance: 2.2 });
    await shot('faccia-sinistra', 'Faccia sinistra: piede basso, listello, svaso vicino allo spigolo, buco sulla banda alta');
    await place('Hold8', 'F/1', 0.1, 0.55, { distance: 2.2 });
    await place('Hold3', 'R/1', 0.5, 0.45, { distance: 2.6 });
    await shot('macro3-faccia-destra', 'Hold3 (macro 53x52 cm) sulla faccia destra strapiombante');
    A(await sim.aimAt({ point: [0, 1.9, 0.6], normal: [0, 0, 1] }, { distance: 6.5 }));
    await shot('insieme-dopo-tracciatura', 'Vista d\'insieme dopo la tracciatura dei due blocchi');
    A(await sim.escape());

    // Profili: appoggio del retro sulla superficie.
    for (const [id, azimuth, polar] of [['Hold1', 80, 0], ['Hold7', 75, 0], ['Hold19', -75, 0], ['Hold20', 80, 0], ['Hold3', -80, 0], ['Hold4', 0, 70]]) {
      A(await sim.focusHold(id, { distance: holdOf(id).type === 'macro' ? 1.3 : 0.7 }));
      await shot(`fronte-${id}`, `${id} (${holdOf(id).type}) vista lungo la normale`);
      A(await sim.orbit(azimuth, polar));
      await shot(`profilo-${id}`, `${id} (${holdOf(id).type}) di profilo: appoggio sulla superficie`);
    }

    // 3. Messa a punto ------------------------------------------------------------------------------------------
    // 3a. Macro: popup e frecce da media distanza e da vicino, passi da 1 cm, drag freccia, drag dal bordo.
    await phase('3a', async () => {
    A(await sim.focusHold('Hold1', { distance: 1.4 }));
    A(await sim.selectHold('Hold1'));
    await overlayAudit('macro popup 1.4 m');
    await shot('popup-macro-1m4', 'Popup di Hold1 (macro) da 1.4 m');
    A(await sim.menu('move'));
    await overlayAudit('macro frecce 1.4 m');
    await shot('frecce-macro-1m4', 'Frecce di spostamento di Hold1 (macro) da 1.4 m');
    A(await sim.moveStep('Hold1', 'right', 3), { faceId: 'F/1', label: 'macro passi da 1 cm' });
    A(await sim.moveStep('Hold1', 'up', 2), { faceId: 'F/1', label: 'macro passi da 1 cm' });
    A(await sim.moveDragArrow('Hold1', 'left', 80), { faceId: 'F/1' });

    // Drag libero afferrando il macro dal bordo: la presa salta sotto il cursore?
    const edgeDrag = await custom('move-drag-free:bordo', 'Hold1', async () => {
      const scene = await sim.state();
      if (scene.selectedHoldId !== 'Hold1' || scene.interactionMode !== 'moving') return { ok: false, reason: 'mode-not-entered', detail: { mode: scene.interactionMode } };
      const hold = scene.holdStates.Hold1;
      const xAxis = rotateByQuaternion([1, 0, 0], scene.selectedHoldRotation);
      const centre = await sim.project(add(hold.contactPoint, scale(hold.attachmentNormal, 0.01)));
      for (const fraction of [0.78, 0.6, 0.45]) {
        const offset = fraction * holdOf('Hold1').max[0];
        const grab = await sim.project(add(add(hold.contactPoint, scale(xAxis, offset)), scale(hold.attachmentNormal, 0.01)));
        await page.mouse.move(grab.x, grab.y);
        await page.mouse.down();
        await page.mouse.move(grab.x + 3, grab.y);
        await page.mouse.move(grab.x + 7, grab.y);
        await wait(120);
        const started = await sim.state();
        if (!started.dragPreview) { await page.mouse.move(grab.x, grab.y); await page.mouse.up(); await wait(); continue; }
        const pxPerMeter = Math.hypot(grab.x - centre.x, grab.y - centre.y) / offset;
        const jumpMm = started.dragCandidatePosition ? round(distance(started.dragCandidatePosition, hold.contactPoint) * 1000, 1) : null;
        report.shot(await sim.screenshot('drag-macro-dal-bordo-inizio'), `Hold1 afferrata a ${Math.round(offset * 1000)} mm dal centro, cursore mosso di 7 px: shadow candidata a ${jumpMm} mm dalla posa`);
        for (let i = 1; i <= 6; i += 1) { await page.mouse.move(grab.x + 7 + (33 * i) / 6, grab.y - (20 * i) / 6); await wait(25); }
        await wait(100);
        await page.mouse.up();
        await wait(150);
        const after = await sim.state();
        const cursorMm = round((Math.hypot(40, 20) / pxPerMeter) * 1000, 1);
        const movedMm = round(distance(after.holdStates.Hold1.contactPoint, hold.contactPoint) * 1000, 1);
        const status = after.lastActionResult?.status ?? null;
        return {
          ok: status === 'committed', reason: status === 'committed' ? null : (after.lastActionResult?.reason ?? status ?? 'no-result'),
          detail: { status, grabOffsetMm: Math.round(offset * 1000), jumpAfter7pxMm: jumpMm, cursorTravelMm: cursorMm, holdMovedMm: movedMm, extraJumpMm: round(movedMm - cursorMm, 1), pxPerMeter: Math.round(pxPerMeter), message: after.lastActionResult?.message ?? null },
        };
      }
      return { ok: false, reason: 'grab-failed', detail: {} };
    });
    A(edgeDrag, { faceId: 'F/1', label: 'macro afferrato dal bordo' });
    report.note(`Drag libero del macro dal bordo: ${JSON.stringify(edgeDrag.detail)} (${edgeDrag.reason ?? 'ok'})`);
    await shot('drag-macro-dal-bordo-fine', 'Hold1 dopo il drag libero dal bordo');

    A(await sim.escape());
    A(await sim.focusHold('Hold1', { distance: 0.5 }));
    A(await sim.selectHold('Hold1'));
    await overlayAudit('macro popup 0.5 m');
    await shot('popup-macro-0m5', 'Popup di Hold1 (macro) da 0.5 m: il macro riempie lo schermo');
    A(await sim.menu('move'));
    const closeMove = await overlayAudit('macro frecce 0.5 m');
    await shot('frecce-macro-0m5', 'Frecce di Hold1 (macro) da 0.5 m');
    A(await sim.menu('rotate'));
    const closeRotate = await overlayAudit('macro rotazione 0.5 m');
    await shot('rotazione-macro-0m5', 'Maniglie di rotazione di Hold1 (macro) da 0.5 m');
    report.note(`Macro da 0.5 m: frecce problematiche=${closeMove.bad.join(',') || 'nessuna'}; rotazione problematiche=${closeRotate.bad.join(',') || 'nessuna'}`);
    { const d = A(await sim.details('Hold1', 'dettagli-macro')); if (d.detail.screenshot) report.shot(d.detail.screenshot, 'Dettagli di Hold1 (macro)'); }
    A(await sim.escape());

    // Macro a passi da 1 cm verso la mensola del cuneo: deve fermarsi al contatto.
    A(await sim.focusHold('Hold2', { distance: 1.6 }));
    const beforeDown = await contactOf('Hold2');
    const down = A(await sim.moveStep('Hold2', 'down', 18), { faceId: 'F/0', label: 'macro a passi da 1 cm contro il cuneo (atteso arresto)' });
    const afterDown = await contactOf('Hold2');
    report.note(`Hold2 macro verso il cuneo: ${down.detail.applied}/${down.detail.requested} passi, ${mm(beforeDown, afterDown)} mm, motivo ${down.reason ?? '-'}, messaggio "${down.detail.message ?? ''}" ${JSON.stringify(down.detail.poseDiagnostic ?? {})}; distanza libera teorica lungo il pannello fra bordo basso del macro e sommita del cuneo ≈ ${round(((beforeDown[1] - wall.face('CUNEO/1').vertices[0][1]) / Math.cos((15 * Math.PI) / 180) + holdOf('Hold2').min[1]) * 1000, 0)} mm`);
    await shot('macro2-contro-cuneo-passi', 'Hold2 (macro) dopo i passi verso il cuneo');
    A(await sim.orbit(80, 0));
    await shot('macro2-contro-cuneo-profilo', 'Hold2 (macro) e cuneo di profilo');

    // Macro contro il box con drag libero (atteso rifiuto).
    // 2026-12-09 (DEC-030): col drag a offset conservato contatto del macro e bersaglio devono essere entrambi inquadrati:
    // si mira il punto medio fra i due invece del solo bordo alto di R/0.
    {
      const c3 = await contactOf('Hold3');
      const goal = F('R/0', 0.3, 0.85).point;
      A(await sim.aimAt({ point: c3 ? scale(add(c3, goal), 0.5) : goal, normal: wall.face('R/0').normal }, { distance: 3.8 }));
    }
    const macroVsBox = A(await sim.moveDragFree('Hold3', F('R/0', 0.3, 0.85)), { faceId: 'R/0', label: 'macro trascinato contro BOX (atteso rifiuto)' });
    report.note(`Hold3 macro trascinato 18 cm sopra il box: ${macroVsBox.ok ? 'ACCETTATO' : `rifiutato ${macroVsBox.reason} ${JSON.stringify(macroVsBox.detail.poseDiagnostic ?? {})}`}; feedback "${(await sim.feedback())?.trim()}"`);
    await shot('rifiuto-macro-contro-box', 'Hold3 (macro) dopo il drag verso il box');
    A(await sim.rotateDrag('Hold3', 45), { faceId: 'R/1', label: 'macro ruotato con drag' });
    await shot('macro3-ruotato', 'Hold3 (macro) ruotato di 45° sulla faccia destra');
    });

    // 3b. Attraverso lo spigolo convesso L|F: click (atteso arresto), drag freccia, drag libero.
    await phase('3b', async () => {
    A(await sim.focusHold('Hold20', { distance: 2.4 }));
    A(await sim.orbit(22, 0));
    const edgeSteps = A(await sim.moveStep('Hold20', 'right', 20), { faceId: 'L/0', label: 'click verso lo spigolo L|F' });
    report.note(`Hold20 click destra verso lo spigolo (distante ~138 mm): ${edgeSteps.detail.applied}/${edgeSteps.detail.requested} passi, ${edgeSteps.detail.movedMm} mm, motivo ${edgeSteps.reason ?? '-'}, messaggio "${edgeSteps.detail.message ?? ''}"`);
    await shot('click-fino-allo-spigolo', 'Hold20 portata a click verso lo spigolo L|F');
    const arrowEdge = A(await sim.moveDragArrow('Hold20', 'right', 60), { label: 'drag freccia oltre lo spigolo L→F' });
    report.note(`Hold20 drag freccia oltre lo spigolo: ${arrowEdge.ok ? 'ok' : arrowEdge.reason}, ${arrowEdge.detail.movedMm} mm; normale finale ${JSON.stringify(roundVec((await sim.state()).holdStates.Hold20.attachmentNormal, 2))}`);
    await shot('drag-freccia-oltre-spigolo', 'Hold20 dopo il drag della freccia oltre lo spigolo');
    A(await sim.moveDragFree('Hold20', F('F/0', 0.1, 0.9)), { faceId: 'F/0', label: 'drag libero L→F attraverso lo spigolo' });
    await shot('drag-libero-L-F', 'Hold20 trascinata sulla frontale vicino allo spigolo');
    A(await sim.moveDragFree('Hold20', F('L/1', 0.85, 0.1)), { faceId: 'L/1', label: 'drag libero F→L (banda alta)' });
    report.note(`Hold20 dopo F→L/1: rotazione dell'alto ${await upRoll('Hold20')}° (trasporto dell'orientamento fra facce)`);
    await shot('drag-libero-F-L', 'Hold20 riportata sulla faccia sinistra, banda alta');
    });

    // 3c. Da pannello a volume: svaso dalla frontale a una faccetta della semisfera; click fra faccette.
    await phase('3c', async () => {
    A(await sim.aimAt({ point: wall.face('DOME/11').center, normal: normalize([-0.3, -0.2, 1]) }, { distance: 2.6 }));
    const toDome = A(await sim.moveDragFree('Hold8', F('DOME/11')), { faceId: 'DOME/11', label: 'drag libero pannello→semisfera' });
    report.note(`Hold8 svaso F/1→DOME/11: ${toDome.ok ? `ok, errore ${toDome.detail.positionErrorMm} mm, normale ${toDome.detail.normalErrorDeg}°, alto ${await upRoll('Hold8')}°` : `${toDome.reason} ${JSON.stringify(toDome.detail.poseDiagnostic ?? {})}`}`);
    await shot('drag-pannello-volume', 'Hold8 (svaso) trascinata dalla frontale alla semisfera');
    A(await sim.focusHold('Hold13', { distance: 0.6 }));
    A(await sim.selectHold('Hold13'));
    await overlayAudit('piede popup 0.6 m');
    await shot('popup-piede-0m6', 'Popup di Hold13 (piede 2 cm) da 0.6 m');
    A(await sim.menu('move'));
    await overlayAudit('piede frecce 0.6 m');
    await shot('frecce-piede-0m6', 'Frecce di Hold13 (piede 2 cm) da 0.6 m');
    const facetSteps = A(await sim.moveStep('Hold13', 'left', 25), { faceId: 'DOME/9', label: 'click fra faccette della semisfera (27° fra le normali)' });
    report.note(`Hold13 piede a click verso la faccetta vicina: ${facetSteps.detail.applied}/${facetSteps.detail.requested} passi, ${facetSteps.detail.movedMm} mm, motivo ${facetSteps.reason ?? '-'}, messaggio "${facetSteps.detail.message ?? ''}"`);
    await shot('click-fra-faccette', 'Hold13 dopo i click verso la faccetta adiacente');
    { const d = A(await sim.details('Hold13', 'dettagli-piede')); if (d.detail.screenshot) report.shot(d.detail.screenshot, 'Dettagli di Hold13 (piede 2 cm)'); }
    });

    // 3d. Rotazione: click e drag.
    await phase('3d', async () => {
    A(await sim.focusHold('Hold9', { distance: 1.2 }));
    A(await sim.rotateStep('Hold9', 'clockwise', 5), { faceId: 'BOX/0' });
    A(await sim.rotateDrag('Hold9', 90), { faceId: 'BOX/0' });
    await overlayAudit('pinza rotazione 1.2 m');
    await shot('pinza-ruotata', 'Hold9 (pinza) ruotata sul box');
    A(await sim.rotateDrag('Hold15', -30), { faceId: 'L/0' });
    await shot('listello-ruotato', 'Hold15 (listello) ruotato sulla faccia appoggiata');
    });

    // 3e. Due prese sovrapposte (atteso rifiuto), poi separate.
    await phase('3e', async () => {
    A(await sim.focusHold('Hold15', { distance: 1.8 }));
    const railContact = await contactOf('Hold15');
    const overlap = A(await sim.moveDragFree('Hold12', { point: add(railContact, scale(wall.face('L/0').normal, 0.0)), normal: wall.face('L/0').normal }), { faceId: 'L/0', label: 'piede trascinato sopra il listello (atteso rifiuto)' });
    report.note(`Hold12 piede sul listello Hold15: ${overlap.ok ? `ACCETTATO (posa a ${mm(await contactOf('Hold12'), railContact)} mm dal centro del listello)` : `rifiutato ${overlap.reason} ${JSON.stringify(overlap.detail.poseDiagnostic ?? {})}`}; feedback "${(await sim.feedback())?.trim()}"`);
    await shot('rifiuto-prese-sovrapposte', 'Hold12 (piede) dopo il drag sopra Hold15 (listello)');
    const near = add(railContact, [0, -0.07, 0.007]);
    const nearPoint = sub(near, scale(wall.face('L/0').normal, dot(sub(near, railContact), wall.face('L/0').normal)));
    A(await sim.moveDragFree('Hold12', { point: nearPoint, normal: wall.face('L/0').normal }), { faceId: 'L/0', label: 'piede 7 cm sotto il listello' });
    const closeSteps = A(await sim.moveStep('Hold12', 'up', 8), { faceId: 'L/0', label: 'piede a click contro il listello (atteso arresto)' });
    report.note(`Hold12 a click verso il listello: ${closeSteps.detail.applied}/${closeSteps.detail.requested} passi, motivo ${closeSteps.reason ?? '-'} ${JSON.stringify(closeSteps.detail.poseDiagnostic ?? {})}`);
    await shot('prese-vicine', 'Hold12 (piede) accostata a Hold15 (listello)');
    });

    // 3f. Escape a meta operazione.
    await phase('3f', async () => {
    const escDrag = await custom('escape:durante-drag', 'Hold9', async () => {
      const focus = await sim.focusHold('Hold9', { distance: 1.2 });
      const mode = await sim.moveStep('Hold9', 'left', 1);
      if (!mode.ok) return { ok: false, reason: mode.reason, detail: { step: 'enter-move', focus: focus.ok } };
      const before = await contactOf('Hold9');
      const box = await page.locator('[data-move="right"]').boundingBox();
      const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      for (let i = 1; i <= 5; i += 1) { await page.mouse.move(start.x + 14 * i, start.y); await wait(25); }
      const during = await sim.state();
      await page.keyboard.press('Escape');
      await wait(120);
      const afterEscape = await sim.state();
      await page.mouse.up();
      await wait(120);
      const after = await sim.state();
      const moved = round(distance(after.holdStates.Hold9.contactPoint, before) * 1000, 2);
      const clean = after.interactionMode === 'idle' && after.selectedHoldId === null && !after.dragPreview && moved === 0;
      return { ok: clean, reason: clean ? null : 'escape-incomplete', detail: { previewDuringDrag: Boolean(during.dragPreview), modeAfterEscape: afterEscape.interactionMode, modeAfterRelease: after.interactionMode, selectedAfter: after.selectedHoldId, movedMm: moved, previewObjects: after.previewObjectCount, lastStatus: after.lastActionResult?.status ?? null } };
    });
    A(escDrag, { faceId: 'BOX/0', label: 'Escape durante un drag di freccia' });
    });

    // 3g. Sgancia e riaggancia altrove; rimuovi e riusa.
    await phase('3g', async () => {
    A(await sim.detach('Hold6'));
    await shot('dopo-sgancia', 'Hold6 (tacca) sganciata: torna libera davanti alla parete');
    await attach('Hold6', 'R/0', 0.7, 0.2, { distance: 2.0, label: 'riaggancio altrove (faccia destra, in basso)' });
    A(await sim.remove('Hold11'));
    await use('Hold11');
    A(await sim.menu('attach'));
    A(await sim.escape(), { label: 'Escape durante Aggancia' });
    const afterEsc = await sim.state();
    report.note(`Dopo Escape in Aggancia: modalita ${afterEsc.interactionMode}, Hold11 ${afterEsc.holdStates.Hold11?.physicalState}, selezione ${afterEsc.selectedHoldId}`);
    await attach('Hold11', 'CUNEO/3', 0.5, 0.5, { distance: 1.5, label: 'riuso dopo Rimuovi (fianco destro del cuneo, normale +X)' });
    A(await sim.detach('Hold12'));
    await attach('Hold12', 'BOX/2', 0.5, 0.5, { distance: 1.5, label: 'riaggancio sul fianco del box che guarda indietro (nz<0)' });
    await shot('piede-su-fianco-box', 'Hold12 (piede) sul fianco destro del box (normale con Z negativa)');
    A(await sim.escape());
    });

    // 3h. Selezione: presa piccola da lontano, presa nascosta dietro lo spigolo.
    await phase('3h', async () => {
    A(await sim.aimAt({ point: [0, 1.9, 0.6], normal: [0, 0, 1] }, { distance: 7 }));
    const farSelect = await custom('select:piede-da-lontano', 'Hold13', async () => {
      const scene = await sim.state();
      const hold = scene.holdStates.Hold13;
      const a = await sim.project(hold.contactPoint);
      const b = await sim.project(add(hold.contactPoint, [holdOf('Hold13').size[0], 0, 0]));
      const lifted = await sim.project(add(hold.contactPoint, scale(hold.attachmentNormal, 0.007)));
      await page.mouse.click(lifted.x, lifted.y);
      await wait(150);
      const selected = (await sim.state()).selectedHoldId;
      return { ok: selected === 'Hold13', reason: selected === 'Hold13' ? null : 'select-failed', detail: { selected, sizeOnScreenPx: round(Math.hypot(a.x - b.x, a.y - b.y), 1), cameraDistance: round(distance(scene.cameraPosition, hold.contactPoint), 2), click: [Math.round(lifted.x), Math.round(lifted.y)] } };
    });
    A(farSelect, { faceId: 'DOME/9', label: 'click singolo su piede da 2 cm a 7 m' });
    await overlayAudit('piede popup 7 m');
    await shot('selezione-piede-da-lontano', `Click su Hold13 (piede) da 7 m: ${farSelect.ok ? 'selezionata' : `non selezionata (${farSelect.detail.selected})`}, ${farSelect.detail.sizeOnScreenPx} px a schermo`);
    A(await sim.escape());
    A(await sim.orbit(60, 0), { label: 'vista da destra: la faccia sinistra e nascosta dietro la prua' });
    const hiddenSelect = await custom('select:presa-nascosta', 'Hold15', async () => {
      const scene = await sim.state();
      const hold = scene.holdStates.Hold15;
      const seen = await sim.visibility(add(hold.contactPoint, scale(hold.attachmentNormal, 0.01)), hold.attachmentNormal);
      if (!seen.inView) return { ok: false, reason: 'target-offscreen', detail: {} };
      await page.mouse.click(seen.x, seen.y);
      await wait(150);
      const selected = (await sim.state()).selectedHoldId;
      // Corretto = NON selezionare attraverso la parete una presa non visibile.
      return { ok: selected !== 'Hold15', reason: selected === 'Hold15' ? 'selected-through-wall' : null, detail: { selected, occludedByWall: seen.occluded, facing: seen.facing, viewAngleDeg: seen.viewAngleDeg, click: [Math.round(seen.x), Math.round(seen.y)] } };
    });
    A(hiddenSelect, { faceId: 'L/0', label: 'click dove sta una presa nascosta dietro la prua (atteso: nessuna selezione di Hold15)' });
    await shot('selezione-presa-nascosta', `Vista da destra: click sulla posizione di Hold15 (nascosta): selezionata=${hiddenSelect.detail.selected}`);
    A(await sim.escape());
    A(await sim.zoom(-300));
    A(await sim.pan(60, -30));
    await shot('vista-laterale-zoom', 'Faccia destra dopo zoom e pan');
    });

    // 4. Export da due inquadrature -----------------------------------------------------------------------------
    await phase('4', async () => {
    A(await sim.aimAt({ point: [0, 1.9, 0.6], normal: [0, 0, 1] }, { distance: 6.2 }));
    A(await sim.generateImage(join(shotsDir, 'guida-frontale.jpg')), { label: 'frontale' });
    report.shot(join(shotsDir, 'guida-frontale.jpg'), 'JPG esportato, inquadratura frontale');
    A(await sim.orbit(-42, 8));
    A(await sim.generateImage(join(shotsDir, 'guida-tre-quarti-sx.jpg')), { label: 'tre quarti da sinistra' });
    report.shot(join(shotsDir, 'guida-tre-quarti-sx.jpg'), 'JPG esportato, tre quarti da sinistra');
    A(await sim.orbit(84, 0));
    A(await sim.generateImage(join(shotsDir, 'guida-tre-quarti-dx.jpg')), { label: 'tre quarti da destra' });
    report.shot(join(shotsDir, 'guida-tre-quarti-dx.jpg'), 'JPG esportato, tre quarti da destra');
    await shot('finale', 'Stato finale (tre quarti da destra)');
    const final = await sim.state();
    report.note(`Stato finale: ${final.holdInstanceIds.length} prese in scena, ${Object.values(final.holdStates).filter((hold) => hold.physicalState === 'attached').length} agganciate; catalogo residuo ${await page.locator('[data-catalog-count]').textContent()}`);
    });

  } finally {
    report.note(`Utilizza con presa nata fuori vista (popup assente): ${hiddenAfterUse} volte su ${sim.actions.filter((entry) => entry.action === 'use' && entry.ok).length}`);
    for (const line of placements) report.note(`Aggancio: ${line}`);
    report.note(`Durata totale scenario (stack incluso): ${Math.round((Date.now() - stackStartedAt) / 1000)} s`);
    report.finish({ errors: sim.errors });
    await sim.close();
  }
});
// Sezione di analisi scritta a mano (ANALISI.md), accodata al report generato dal kit.
const analysis = join(root, 'ANALISI.md');
if (existsSync(analysis)) appendFileSync(join(root, 'REPORT.md'), `\n${readFileSync(analysis, 'utf8')}`);
console.log(`Report: ${join(root, 'REPORT.md')}`);
