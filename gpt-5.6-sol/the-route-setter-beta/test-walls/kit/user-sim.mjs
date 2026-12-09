// Simulatore d'utente: pilota la UI REALE dell'app con Playwright (mouse e tastiera veri, nessun hook nel sorgente).
// Ogni azione restituisce { action, ok, reason, detail, ms, ... } e non lancia mai.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import {
  FRONTEND_DIR, add, sub, scale, dot, cross, length, normalize, distance, angleDeg, radToDeg, rotateByQuaternion, round, roundVec,
} from './util.mjs';

const require = createRequire(join(FRONTEND_DIR, 'package.json'));
const MENU = { details: 'Dettagli', attach: 'Aggancia', detach: 'Sgancia', rotate: 'Ruota', move: 'Sposta', remove: 'Rimuovi' };
const MOVE_VECTORS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/**
 * Apre l'app in Chromium e attende "Parete pronta".
 * @param {object} options
 * @param {string} options.url URL del frontend
 * @param {string} options.shotsDir cartella degli screenshot
 * @param {Float64Array|number[]} [options.wallTriangles] triangoli mondo della parete (wall.triangles) per il test di occlusione
 * @param {{width:number,height:number}} [options.viewport={width:1600,height:900}]
 * @param {boolean} [options.headless=true]
 * @returns {Promise<object>} il simulatore; `sim.ready` e l'esito dell'avvio.
 */
export async function openApp(options) {
  const { chromium } = require('@playwright/test');
  const viewport = options.viewport ?? { width: 1600, height: 900 };
  mkdirSync(options.shotsDir, { recursive: true });
  const browser = await chromium.launch({ headless: options.headless ?? true, args: ['--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const noteError = (kind, text) => errors.push({ kind, text: String(text).slice(0, 500), at: new Date().toISOString() });
  page.on('console', (message) => { if (message.type() === 'error') noteError('console', message.text()); });
  page.on('pageerror', (error) => noteError('pageerror', error.message));
  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText ?? '';
    if (!/ERR_ABORTED/.test(failure) || !request.url().startsWith('blob:')) noteError('requestfailed', `${request.method()} ${request.url()} ${failure}`);
  });
  page.on('response', (response) => { if (response.status() >= 400) noteError('http', `${response.status()} ${response.request().method()} ${response.url()}`); });

  const triangles = options.wallTriangles ?? null;
  const actions = [];
  let shotIndex = 0;
  const wait = (ms = 90) => page.waitForTimeout(ms);
  const state = () => page.evaluate(() => {
    const scene = window.__ROUTE_SETTER_SCENE__;
    return scene ? JSON.parse(JSON.stringify(scene)) : null;
  });
  const canvasBox = () => page.locator('[data-scene-canvas]').boundingBox();
  const feedback = () => page.locator('[data-catalog-feedback]').textContent().catch(() => '');
  const elementAt = (x, y) => page.evaluate(([px, py]) => {
    const element = document.elementFromPoint(px, py);
    if (!element) return null;
    if (element.matches('[data-scene-canvas]')) return 'canvas';
    return `${element.tagName.toLowerCase()}${element.dataset.action ? `[${element.dataset.action}]` : ''}${element.dataset.move ? `[move-${element.dataset.move}]` : ''}${element.dataset.rotate ? `[rotate-${element.dataset.rotate}]` : ''}`;
  }, [x, y]);

  /** Esegue un'azione catturando eccezioni e misurando tempo ed errori console emersi. */
  async function act(action, holdId, body) {
    const startedAt = Date.now();
    const errorsBefore = errors.length;
    let outcome;
    try {
      outcome = await body();
    } catch (error) {
      outcome = fail('exception', { message: String(error?.message ?? error).split('\n')[0] });
    }
    const scene = await state().catch(() => null);
    if (scene?.failed) outcome = fail('scene-failed', { ...outcome.detail, previousReason: outcome.reason });
    const entry = {
      action, holdId: holdId ?? null, ok: outcome.ok, reason: outcome.reason ?? null, detail: outcome.detail ?? {},
      ms: Date.now() - startedAt, newErrors: errors.slice(errorsBefore).map((error) => `${error.kind}: ${error.text}`),
    };
    actions.push(entry);
    return entry;
  }
  const ok = (detail = {}) => ({ ok: true, reason: null, detail });
  const fail = (reason, detail = {}) => ({ ok: false, reason, detail });
  /** Esito di un comando scena letto da lastActionResult. */
  const sceneOutcome = (scene, successStatuses, extra = {}) => {
    const last = scene.lastActionResult;
    const detail = { status: last?.status ?? null, message: last?.message ?? null, ...extra };
    if (last && successStatuses.includes(last.status)) return ok(detail);
    if (scene.lastPoseDiagnostic) detail.poseDiagnostic = summarizeDiagnostic(scene.lastPoseDiagnostic);
    return fail(last?.reason ?? last?.status ?? 'no-result', detail);
  };

  // ---------- camera: proiezione e visibilita calcolate dallo snapshot ----------

  /** Proietta un punto mondo in coordinate pagina usando la camera dello snapshot. */
  function projectWith(scene, box, point) {
    const q = scene.cameraQuaternion;
    const view = rotateByQuaternion(sub(point, scene.cameraPosition), [-q[0], -q[1], -q[2], q[3]]);
    const depth = -view[2];
    const tan = Math.tan((scene.cameraFov * Math.PI) / 360) / scene.cameraZoom;
    const ndc = [view[0] / (depth * tan * scene.cameraAspect), view[1] / (depth * tan)];
    const x = box.x + ((ndc[0] + 1) / 2) * box.width;
    const y = box.y + ((1 - ndc[1]) / 2) * box.height;
    const margin = 6;
    return {
      x, y, depth, ndc,
      inView: depth > scene.cameraNear && x > box.x + margin && x < box.x + box.width - margin && y > box.y + margin && y < box.y + box.height - margin,
    };
  }
  async function project(point) {
    return projectWith(await state(), await canvasBox(), point);
  }
  /** Visibilita di un punto di superficie: in vista, rivolto alla camera, non coperto dalla parete. */
  function visibilityWith(scene, box, point, normal) {
    const projected = projectWith(scene, box, point);
    const toCamera = sub(scene.cameraPosition, point);
    const viewAngleDeg = normal ? angleDeg(normal, toCamera) : 0;
    const occluded = triangles ? rayOccluded(triangles, scene.cameraPosition, point) : false;
    return { ...projected, viewAngleDeg: round(viewAngleDeg, 1), facing: viewAngleDeg < 88, occluded, distance: round(length(toCamera), 3), visible: projected.inView && viewAngleDeg < 88 && !occluded };
  }

  // ---------- gesti di basso livello ----------

  async function dragMouse(from, to, { button = 'left', steps = 6, shift = false, holdMs = 0 } = {}) {
    if (shift) await page.keyboard.down('Shift');
    try {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down({ button });
      for (let i = 1; i <= steps; i += 1) {
        await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
        await wait(16);
      }
      if (holdMs) await wait(holdMs);
      await page.mouse.up({ button });
    } finally {
      if (shift) await page.keyboard.up('Shift');
    }
    await wait();
  }
  /** Trova un punto del canvas libero da overlay DOM da cui iniziare un drag di `delta` pixel. */
  async function findCanvasStart(delta = { x: 0, y: 0 }) {
    const box = await canvasBox();
    for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) {
      const start = { x: box.x + box.width * fx - delta.x / 2, y: box.y + box.height * fy - delta.y / 2 };
      const end = { x: start.x + delta.x, y: start.y + delta.y };
      const inside = (p) => p.x > box.x + 8 && p.x < box.x + box.width - 8 && p.y > box.y + 8 && p.y < box.y + box.height - 8;
      if (inside(start) && inside(end) && await elementAt(start.x, start.y) === 'canvas') return { start, end };
    }
    return null;
  }
  /**
   * Orbita di (dx,dy) pixel. Mappatura dell'app (DEC-030): in idle sinistro; in `attach-targeting` destro
   * (il sinistro e riservato); nelle altre modalita Shift+destro (destro = pan, il modificatore lo trasforma in orbita).
   */
  async function orbitPixels(dx, dy) {
    const limit = 260;
    const parts = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / limit));
    for (let i = 0; i < parts; i += 1) {
      const delta = { x: dx / parts, y: dy / parts };
      if (Math.hypot(delta.x, delta.y) < 5) return true;
      const path = await findCanvasStart(delta);
      if (!path) return false;
      const mode = (await state()).interactionMode;
      await dragMouse(path.start, path.end, mode === 'idle' ? {} : mode === 'attach-targeting' ? { button: 'right' } : { button: 'right', shift: true });
    }
    return true;
  }
  /** Pan di (dx,dy) pixel: destro, ma in `attach-targeting` Shift+destro (li il destro ruota, DEC-030). */
  async function panPixels(dx, dy) {
    const limit = 300;
    const parts = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / limit));
    for (let i = 0; i < parts; i += 1) {
      const delta = { x: dx / parts, y: dy / parts };
      if (Math.hypot(delta.x, delta.y) < 2) return true;
      const path = await findCanvasStart(delta);
      if (!path) return false;
      const targeting = (await state()).interactionMode === 'attach-targeting';
      await dragMouse(path.start, path.end, targeting ? { button: 'right', shift: true } : { button: 'right' });
    }
    return true;
  }
  async function wheel(deltaY) {
    const path = await findCanvasStart();
    if (!path) return false;
    await page.mouse.move(path.start.x, path.start.y);
    let remaining = deltaY;
    while (Math.abs(remaining) > 0.5) {
      const step = Math.sign(remaining) * Math.min(Math.abs(remaining), 240);
      await page.mouse.wheel(0, step);
      remaining -= step;
      await wait(30);
    }
    await wait();
    return true;
  }

  // ---------- camera: mira un punto della parete ----------

  /**
   * Porta la camera a guardare `point` circa lungo `-normal` da `distance` metri, usando solo
   * orbit (drag), pan (drag destro) e zoom (rotella). Prova direzioni alternative se il punto resta coperto.
   */
  async function aim(point, normal, { distance: wanted = 3, attempts = 3 } = {}) {
    const candidates = [normal, normalize(add(normal, [0, 0, 0.8])), normalize(add(normal, [0, 0.6, 0.6]))].slice(0, attempts);
    const spherical = (direction) => ({
      theta: Math.hypot(direction[0], direction[2]) < 0.05 ? null : Math.atan2(direction[0], direction[2]),
      phi: Math.max(0.2, Math.min(Math.PI - 0.2, Math.acos(Math.max(-1, Math.min(1, direction[1]))))),
    });
    /** Orbita finche la camera guarda il target dalla direzione (theta, phi) richiesta. */
    const orbitTo = async ({ theta: wantedTheta, phi: wantedPhi }) => {
      for (let i = 0; i < 2; i += 1) {
        const scene = await state();
        const box = await canvasBox();
        const offset = sub(scene.cameraPosition, scene.controlsTarget);
        const theta = Math.atan2(offset[0], offset[2]);
        const phi = Math.acos(Math.max(-1, Math.min(1, offset[1] / length(offset))));
        let dTheta = (wantedTheta ?? theta) - theta;
        while (dTheta > Math.PI) dTheta -= 2 * Math.PI;
        while (dTheta < -Math.PI) dTheta += 2 * Math.PI;
        const dx = (-dTheta * box.height) / (2 * Math.PI);
        const dy = (-(wantedPhi - phi) * box.height) / (2 * Math.PI);
        if (Math.hypot(dx, dy) < 5) return true;
        if (!await orbitPixels(dx, dy)) return false;
      }
      return true;
    };
    /** Pan finche il punto e al centro del canvas. */
    const centerPoint = async () => {
      for (let i = 0; i < 6; i += 1) {
        const scene = await state();
        const box = await canvasBox();
        const projected = projectWith(scene, box, point);
        if (projected.depth <= scene.cameraNear * 2) { if (!await wheel(400)) return false; continue; }
        const dx = box.x + box.width / 2 - projected.x;
        const dy = box.y + box.height / 2 - projected.y;
        if (Math.hypot(dx, dy) < 6) return true;
        const clamp = (value) => Math.max(-600, Math.min(600, value));
        if (!await panPixels(clamp(dx), clamp(dy))) return false;
      }
      return true;
    };
    let last = null;
    for (const direction of candidates) {
      const front = spherical(direction);
      // Vista "di fianco" (quasi perpendicolare a quella finale): centrando il punto da due direzioni
      // il target di OrbitControls finisce SUL punto, e lo zoom puo avvicinarsi davvero.
      const elevated = Math.abs(front.phi - Math.PI / 2) > Math.PI / 4;
      const side = elevated ? { theta: front.theta, phi: Math.PI / 2 } : { theta: (front.theta ?? 0) + Math.PI / 2, phi: front.phi };
      for (let i = 0; i < 3; i += 1) {
        const scene = await state();
        if (distance(scene.controlsTarget, point) < 0.03) break;
        if (!await orbitTo(side) || !await centerPoint()) return fail('no-free-canvas', {});
        if (!await orbitTo(front) || !await centerPoint()) return fail('no-free-canvas', {});
      }
      if (!await orbitTo(front) || !await centerPoint()) return fail('no-free-canvas', {});
      for (let i = 0; i < 8; i += 1) {
        const current = distance((await state()).cameraPosition, point);
        if (Math.abs(Math.log(current / wanted)) < 0.06) break;
        const amount = Math.max(30, Math.min(900, (Math.abs(Math.log(current / wanted)) / 0.0513) * 100));
        await wheel(current > wanted ? -amount : amount);
        const after = distance((await state()).cameraPosition, point);
        if (Math.abs(after - current) < 1e-4) break; // limite min/max di OrbitControls
      }
      await centerPoint();
      last = visibilityWith(await state(), await canvasBox(), point, normal);
      if (last.visible) return ok({ screen: [round(last.x, 1), round(last.y, 1)], viewAngleDeg: last.viewAngleDeg, distance: last.distance });
    }
    return fail(last?.occluded ? 'target-occluded' : !last?.facing ? 'target-backfacing' : 'target-offscreen', {
      viewAngleDeg: last?.viewAngleDeg, distance: last?.distance, inView: last?.inView, occluded: last?.occluded,
    });
  }

  // ---------- menu e selezione ----------

  async function menuButton(key) {
    const button = page.locator(`[data-context-menu] [data-action="${key}"]`);
    if (!await button.isVisible().catch(() => false)) return { button, state: 'menu-hidden' };
    if (await button.isDisabled()) return { button, state: 'menu-disabled' };
    return { button, state: 'ready' };
  }
  /** Click reale sul pulsante del popup; se il popup non si vede (presa fuori vista) allontana lo zoom. */
  async function clickMenu(key) {
    let found = await menuButton(key);
    for (let i = 0; i < 6 && found.state === 'menu-hidden'; i += 1) {
      if (!(await state()).selectedHoldId) break;
      await wheel(500);
      found = await menuButton(key);
    }
    if (found.state !== 'ready') return found.state;
    const box = await found.button.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await wait();
    return 'clicked';
  }
  async function select(id) {
    let scene = await state();
    if (!scene.holdInstanceIds.includes(id)) return fail('not-in-scene');
    if (scene.selectedHoldId === id) return ok({ already: true });
    if (scene.interactionMode === 'attach-targeting') { await page.keyboard.press('Escape'); await wait(); }
    for (let attempt = 0; attempt < 4; attempt += 1) {
      scene = await state();
      const box = await canvasBox();
      const hold = scene.holdStates[id];
      const [nx, ny] = scene.holdScreenPositions[id];
      const candidates = [{ x: box.x + ((nx + 1) / 2) * box.width, y: box.y + ((1 - ny) / 2) * box.height }];
      if (hold.contactPoint) {
        for (const lift of [0.01, 0.03, 0.002]) {
          const projected = projectWith(scene, box, add(hold.contactPoint, scale(hold.attachmentNormal, lift)));
          if (projected.inView) candidates.push({ x: projected.x, y: projected.y });
        }
        // Prese a piu corpi (dual): il contatto cade nel vuoto fra i corpi e il punto di presa calcolato
        // allo spawn puo restare dietro la presa; si prova anche a lato del contatto.
        let side = cross([0, 1, 0], hold.attachmentNormal);
        side = length(side) < 0.2 ? [1, 0, 0] : normalize(side);
        for (const offset of [0.05, -0.05, 0.07, -0.07]) {
          const projected = projectWith(scene, box, add(add(hold.contactPoint, scale(side, offset)), scale(hold.attachmentNormal, 0.01)));
          if (projected.inView) candidates.push({ x: projected.x, y: projected.y });
        }
      }
      const inside = (p) => p.x > box.x + 4 && p.x < box.x + box.width - 4 && p.y > box.y + 4 && p.y < box.y + box.height - 4;
      const usable = candidates.filter(inside);
      // DEC-030: una presa coperta dalla parete non si seleziona attraverso di essa: prima la si inquadra.
      if (usable.length > 0 && hold.contactPoint && attempt < 2) {
        const seen = visibilityWith(scene, box, add(hold.contactPoint, scale(hold.attachmentNormal, 0.01)), hold.attachmentNormal);
        if (seen.occluded || !seen.facing) {
          await aim(hold.contactPoint, hold.attachmentNormal, { distance: 2.5, attempts: 1 });
          continue;
        }
      }
      if (usable.length === 0) {
        // Presa fuori vista: inquadrala (agganciata) oppure allontana lo zoom (libera).
        if (hold.contactPoint) await aim(hold.contactPoint, hold.attachmentNormal, { distance: 2.5, attempts: 1 });
        else await wheel(600);
        continue;
      }
      for (const candidate of usable) {
        if (await elementAt(candidate.x, candidate.y) !== 'canvas') continue;
        await page.mouse.click(candidate.x, candidate.y);
        await wait();
        const selected = (await state()).selectedHoldId;
        if (selected === id) return ok({ attempt });
        if (selected) { await page.keyboard.press('Escape'); await wait(); } // presa sbagliata (copertura): deseleziona e riprova
      }
      // Popup o maniglie di un'altra selezione coprono la presa: deseleziona e riprova.
      await page.keyboard.press('Escape');
      await wait();
      // Nessun click ha colpito la presa agganciata (vista di taglio o coperta): inquadrala lungo la normale e riprova.
      if (hold.contactPoint && attempt < 3) await aim(hold.contactPoint, hold.attachmentNormal, { distance: 1.5, attempts: 1 });
    }
    return fail('select-failed', { selected: (await state()).selectedHoldId });
  }
  /** Garantisce la modalita richiesta ('moving' | 'rotating') per la presa agganciata `id`. */
  async function ensureMode(id, mode) {
    const selection = await select(id);
    if (!selection.ok) return selection;
    const scene = await state();
    if (scene.holdStates[id].physicalState !== 'attached') return fail('not-attached');
    if (scene.interactionMode === mode) return ok();
    const clicked = await clickMenu(mode === 'moving' ? 'move' : 'rotate');
    if (clicked !== 'clicked') return fail(clicked);
    return (await state()).interactionMode === mode ? ok() : fail('mode-not-entered', { mode: (await state()).interactionMode });
  }
  /** Centro pagina di una maniglia DOM, o null se non cliccabile; se serve inquadra la presa una volta. */
  async function handleCenter(id, selector, tag) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const handle = page.locator(selector);
      const box = await handle.boundingBox().catch(() => null);
      if (box) {
        const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        if (await elementAt(center.x, center.y) === tag) return center;
      }
      const hold = (await state()).holdStates[id];
      if (attempt === 0 && hold?.contactPoint) await aim(hold.contactPoint, hold.attachmentNormal, { distance: 2, attempts: 1 });
    }
    return null;
  }
  const holdPose = (scene, id) => ({
    contact: scene.holdStates[id]?.contactPoint ?? null,
    normal: scene.holdStates[id]?.attachmentNormal ?? null,
    twistDeg: scene.holdStates[id] ? radToDeg(scene.holdStates[id].twistRadians) : null,
  });
  const movedMm = (before, after) => (before.contact && after.contact ? round(distance(before.contact, after.contact) * 1000, 2) : null);

  // ---------- API pubblica ----------

  const sim = {
    page, browser, errors, actions,
    /** Snapshot diagnostico `window.__ROUTE_SETTER_SCENE__` (copia JSON) o null. */
    state,
    /** Proietta un punto mondo [x,y,z] in coordinate pagina: {x, y, depth, inView}. */
    project,
    /** Visibilita di un punto di superficie: {visible, inView, facing, occluded, viewAngleDeg, distance}. */
    async visibility(point, normal) { return visibilityWith(await state(), await canvasBox(), point, normal); },
    feedback,

    /** Screenshot della pagina in `<shotsDir>/<NN>-<name>.png`; restituisce il percorso. */
    async screenshot(name) {
      shotIndex += 1;
      const path = join(options.shotsDir, `${String(shotIndex).padStart(2, '0')}-${name}.png`);
      await page.screenshot({ path });
      return path;
    },

    /** Catalogo: click su `Utilizza` della card; attende che la presa compaia in scena. */
    useHold: (id) => act('use', id, async () => {
      const card = page.locator(`[data-hold-id="${id}"]`);
      if (await card.count() === 0) return fail('not-in-catalog', { feedback: await feedback() });
      const button = card.locator('[data-use]');
      const status = await card.locator('.collider-state').textContent().catch(() => null);
      if (await button.isDisabled()) return fail('use-disabled', { colliderStatus: status });
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      const deadline = Date.now() + 60_000;
      while (Date.now() < deadline) {
        const scene = await state();
        if (scene?.holdInstanceIds.includes(id)) {
          await wait(150);
          const now = await state();
          const position = now.selectedHoldId === id ? now.selectedHoldPosition : null;
          const seen = position ? projectWith(now, await canvasBox(), position) : null;
          const menuVisible = await page.locator('[data-context-menu] [data-action="attach"]').isVisible().catch(() => false);
          // DEC-030: la presa nasce nel campo visivo ed e selezionata; inView/menuVisible misurano l'esito.
          return ok({
            spawnCandidateIndex: now.holdStates[id].spawnCandidateIndex, selected: now.selectedHoldId === id, position: position && roundVec(position),
            inView: seen ? seen.inView : null, menuVisible, cameraToHoldM: position ? round(distance(now.cameraPosition, position), 3) : null,
          });
        }
        const text = await feedback();
        if (/Impossibile|non (e|è) |errore/i.test(text ?? '')) return fail('use-failed', { feedback: text });
        await wait(150);
      }
      return fail('use-timeout', { feedback: await feedback() });
    }),

    /** Seleziona una presa in scena cliccandola sul canvas. */
    selectHold: (id) => act('select', id, () => select(id)),

    /** Click su un pulsante del popup: 'details' | 'attach' | 'detach' | 'rotate' | 'move' | 'remove'. */
    menu: (key) => act(`menu:${MENU[key] ?? key}`, null, async () => {
      const clicked = await clickMenu(key);
      return clicked === 'clicked' ? ok({ mode: (await state()).interactionMode }) : fail(clicked);
    }),

    /** Camera: orbita di gradi (azimut, elevazione) trascinando il mouse. */
    orbit: (azimuthDeg, polarDeg = 0) => act('orbit', null, async () => {
      const box = await canvasBox();
      const done = await orbitPixels((-azimuthDeg / 360) * box.height, (-polarDeg / 360) * box.height);
      return done ? ok({ camera: roundVec((await state()).cameraPosition, 3) }) : fail('no-free-canvas');
    }),
    /** Camera: zoom con la rotella (deltaY < 0 avvicina). */
    zoom: (deltaY) => act('zoom', null, async () => (await wheel(deltaY) ? ok({ camera: roundVec((await state()).cameraPosition, 3) }) : fail('no-free-canvas'))),
    /** Camera: pan col tasto destro di (dx,dy) pixel. */
    pan: (dx, dy) => act('pan', null, async () => (await panPixels(dx, dy) ? ok() : fail('no-free-canvas'))),
    /** Camera: inquadra un punto di superficie { point, normal } da `distance` metri. */
    aimAt: (target, opts) => act('aim', null, () => aim(target.point, target.normal, opts)),
    /** Camera: inquadra una presa agganciata. */
    focusHold: (id, opts) => act('focus', id, async () => {
      const hold = (await state()).holdStates[id];
      if (!hold?.contactPoint) return fail('not-attached');
      return aim(hold.contactPoint, hold.attachmentNormal, opts);
    }),

    /**
     * Aggancia la presa `id` nel punto { point, normal } (es. `face.at(u,v)`): seleziona, `Aggancia`,
     * inquadra il punto, muove il mouse e clicca. Opzioni: distance (m, default 3), aim (default true),
     * escapeOnFail (default true: Escape dopo un rifiuto, che deseleziona la presa).
     */
    attachAt: (id, target, opts = {}) => act('attach', id, async () => {
      const selection = await select(id);
      if (!selection.ok) return selection;
      if ((await state()).holdStates[id].physicalState !== 'detached') return fail('not-detached');
      const clicked = await clickMenu('attach');
      if (clicked !== 'clicked') return fail(clicked);
      if ((await state()).interactionMode !== 'attach-targeting') return fail('mode-not-entered');
      const cancel = async () => { if (opts.escapeOnFail ?? true) { await page.keyboard.press('Escape'); await wait(); } };
      if (opts.aim ?? true) {
        const aimed = await aim(target.point, target.normal, { distance: opts.distance ?? 3 });
        if (!aimed.ok) { await cancel(); return aimed; }
      }
      const seen = visibilityWith(await state(), await canvasBox(), target.point, target.normal);
      if (!seen.visible) { await cancel(); return fail(seen.occluded ? 'target-occluded' : 'target-offscreen', { viewAngleDeg: seen.viewAngleDeg }); }
      const under = await elementAt(seen.x, seen.y);
      if (under !== 'canvas') { await cancel(); return fail('ui-obstructed', { element: under }); }
      await page.mouse.move(seen.x + 14, seen.y + 9);
      await page.mouse.move(seen.x, seen.y, { steps: 4 });
      await wait(120);
      const targeting = await state();
      await page.mouse.down();
      await page.mouse.up();
      await wait(120);
      const scene = await state();
      const hold = scene.holdStates[id];
      const detail = {
        requested: roundVec(target.point), faceId: target.faceId ?? null, viewAngleDeg: seen.viewAngleDeg, cameraDistance: seen.distance,
        shadowVisible: targeting.targetVisible,
      };
      if (hold?.physicalState === 'attached') {
        return sceneOutcome(scene, ['applied'], {
          ...detail,
          contactPoint: roundVec(hold.contactPoint),
          positionErrorMm: round(distance(hold.contactPoint, target.point) * 1000, 1),
          normalErrorDeg: round(angleDeg(hold.attachmentNormal, target.normal), 2),
        });
      }
      const outcome = sceneOutcome(scene, [], detail);
      await cancel();
      return outcome;
    }),

    /** `Sposta` + click su una freccia ('up'|'down'|'left'|'right') ripetuto `times` volte (1 cm a click). */
    moveStep: (id, direction, times = 1) => act(`move-click:${direction}`, id, async () => {
      const mode = await ensureMode(id, 'moving');
      if (!mode.ok) return mode;
      const before = holdPose(await state(), id);
      const results = [];
      for (let i = 0; i < times; i += 1) {
        const center = await handleCenter(id, `[data-move="${direction}"]`, `span[move-${direction}]`);
        if (!center) return fail('handle-not-clickable', { done: i });
        await page.mouse.click(center.x, center.y);
        await wait(70);
        const last = (await state()).lastActionResult;
        results.push(last?.status === 'applied' ? 'applied' : `${last?.status}:${last?.reason ?? ''}`);
        if (last?.status !== 'applied') break;
      }
      const scene = await state();
      const applied = results.filter((item) => item === 'applied').length;
      const extra = { requested: times, applied, movedMm: movedMm(before, holdPose(scene, id)), results: [...new Set(results)] };
      return applied === times ? ok({ status: 'applied', ...extra }) : sceneOutcome(scene, [], extra);
    }),

    /** `Sposta` + drag di una freccia per `pixels` pixel lungo il suo asse (transazione: commit al rilascio). */
    moveDragArrow: (id, direction, pixels = 80) => act(`move-drag-arrow:${direction}`, id, async () => {
      const mode = await ensureMode(id, 'moving');
      if (!mode.ok) return mode;
      const center = await handleCenter(id, `[data-move="${direction}"]`, `span[move-${direction}]`);
      if (!center) return fail('handle-not-clickable');
      const before = holdPose(await state(), id);
      const [vx, vy] = MOVE_VECTORS[direction];
      await page.mouse.move(center.x, center.y);
      await page.mouse.down();
      for (let i = 1; i <= 8; i += 1) { await page.mouse.move(center.x + (vx * pixels * i) / 8, center.y + (vy * pixels * i) / 8); await wait(25); }
      await wait(80);
      const during = await state();
      await page.mouse.up();
      await wait(120);
      const scene = await state();
      return sceneOutcome(scene, ['committed'], { pixels, previewActive: Boolean(during.dragPreview), shadowVisible: during.dragShadowVisible, movedMm: movedMm(before, holdPose(scene, id)) });
    }),

    /**
     * `Sposta` + drag libero afferrando la presa e rilasciandola su { point, normal } (punto mondo)
     * oppure spostandola di { dx, dy } pixel. Puo cambiare pannello.
     */
    moveDragFree: (id, to) => act('move-drag-free', id, async () => {
      const mode = await ensureMode(id, 'moving');
      if (!mode.ok) return mode;
      let scene = await state();
      const box = await canvasBox();
      const hold = scene.holdStates[id];
      const before = holdPose(scene, id);
      const [nx, ny] = scene.holdScreenPositions[id];
      const grabs = [0.01, 0.03, 0.002, 0.06].map((lift) => projectWith(scene, box, add(hold.contactPoint, scale(hold.attachmentNormal, lift))));
      grabs.push({ x: box.x + ((nx + 1) / 2) * box.width, y: box.y + ((1 - ny) / 2) * box.height, inView: true });
      // DEC-030: il drag conserva l'offset fra puntatore e contatto. Il punto richiesto dall'app e
      // proiezione(contatto) + (puntatore - puntatore iniziale): per portare il contatto sul bersaglio
      // il puntatore va rilasciato in grab + (proiezione(bersaglio) - proiezione(contatto)).
      const contactScreen = projectWith(scene, box, hold.contactPoint);
      const goal = to.point ? projectWith(scene, box, to.point) : null;
      if (goal && !goal.inView) return fail('target-offscreen');
      let releaseOffscreen = 0;
      for (const grab of grabs) {
        if (!grab.inView || await elementAt(grab.x, grab.y) !== 'canvas') continue;
        const end = goal
          ? { x: grab.x + goal.x - contactScreen.x, y: grab.y + goal.y - contactScreen.y }
          : { x: grab.x + to.dx, y: grab.y + to.dy };
        const insideCanvas = end.x > box.x + 2 && end.x < box.x + box.width - 2 && end.y > box.y + 2 && end.y < box.y + box.height - 2;
        if (!insideCanvas) { releaseOffscreen += 1; continue; }
        if (Math.hypot(end.x - grab.x, end.y - grab.y) < 6) return fail('drag-too-short');
        const ux = (end.x - grab.x) / Math.hypot(end.x - grab.x, end.y - grab.y);
        const uy = (end.y - grab.y) / Math.hypot(end.x - grab.x, end.y - grab.y);
        await page.mouse.move(grab.x, grab.y);
        await page.mouse.down();
        await page.mouse.move(grab.x + ux * 6, grab.y + uy * 6);
        await wait(60);
        if (!(await state()).dragPreview) {
          // Il puntatore non ha preso la presa (starebbe orbitando la camera): torna al punto iniziale e riprova altrove.
          await page.mouse.move(grab.x, grab.y);
          await page.mouse.up();
          await wait();
          continue;
        }
        for (let i = 1; i <= 8; i += 1) { await page.mouse.move(grab.x + ((end.x - grab.x) * i) / 8, grab.y + ((end.y - grab.y) * i) / 8); await wait(25); }
        await wait(100);
        const during = await state();
        await page.mouse.up();
        await wait(120);
        scene = await state();
        const after = holdPose(scene, id);
        return sceneOutcome(scene, ['committed'], {
          shadowVisible: during.dragShadowVisible,
          grabOffsetPx: round(Math.hypot(grab.x - contactScreen.x, grab.y - contactScreen.y), 1),
          movedMm: movedMm(before, after),
          ...(to.point && after.contact ? { positionErrorMm: round(distance(after.contact, to.point) * 1000, 1), normalErrorDeg: to.normal ? round(angleDeg(after.normal, to.normal), 2) : null } : {}),
        });
      }
      // Con l'offset conservato il rilascio cade fuori dal canvas se il contatto non e inquadrato: serve una vista con presa e bersaglio.
      return fail(releaseOffscreen ? 'release-offscreen' : 'grab-failed', { contactInView: contactScreen.inView, releaseOffscreen });
    }),

    /** `Ruota` + click su una freccia ('clockwise'|'counterclockwise') ripetuto `times` volte (1 grado a click). */
    rotateStep: (id, direction, times = 1) => act(`rotate-click:${direction}`, id, async () => {
      const mode = await ensureMode(id, 'rotating');
      if (!mode.ok) return mode;
      const before = holdPose(await state(), id);
      let applied = 0;
      for (let i = 0; i < times; i += 1) {
        const center = await handleCenter(id, `[data-rotate="${direction}"]`, `span[rotate-${direction}]`);
        if (!center) return fail('handle-not-clickable', { done: i });
        await page.mouse.click(center.x, center.y);
        await wait(70);
        if ((await state()).lastActionResult?.status !== 'applied') break;
        applied += 1;
      }
      const scene = await state();
      const extra = { requested: times, applied, twistDeltaDeg: round(holdPose(scene, id).twistDeg - before.twistDeg, 2) };
      return applied === times ? ok({ status: 'applied', ...extra }) : sceneOutcome(scene, [], extra);
    }),

    /** `Ruota` + drag della maniglia lungo un arco di `degrees` gradi attorno al punto di contatto. */
    rotateDrag: (id, degrees = 45) => act('rotate-drag', id, async () => {
      const mode = await ensureMode(id, 'rotating');
      if (!mode.ok) return mode;
      const center = await handleCenter(id, '[data-rotate="clockwise"]', 'span[rotate-clockwise]');
      if (!center) return fail('handle-not-clickable');
      let scene = await state();
      const before = holdPose(scene, id);
      const pivot = projectWith(scene, await canvasBox(), before.contact);
      const radius = Math.hypot(center.x - pivot.x, center.y - pivot.y);
      const startAngle = Math.atan2(center.y - pivot.y, center.x - pivot.x);
      const steps = Math.max(4, Math.ceil(Math.abs(degrees) / 6));
      await page.mouse.move(center.x, center.y);
      await page.mouse.down();
      for (let i = 1; i <= steps; i += 1) {
        const angle = startAngle + ((degrees * Math.PI) / 180) * (i / steps);
        await page.mouse.move(pivot.x + radius * Math.cos(angle), pivot.y + radius * Math.sin(angle));
        await wait(25);
      }
      await wait(80);
      const during = await state();
      await page.mouse.up();
      await wait(120);
      scene = await state();
      return sceneOutcome(scene, ['committed'], { requestedDeg: degrees, previewDeg: during.dragPreview?.angleDegrees ?? null, twistDeltaDeg: round(holdPose(scene, id).twistDeg - before.twistDeg, 2) });
    }),

    /** `Sgancia`: la presa torna libera davanti alla parete. */
    detach: (id) => act('detach', id, async () => {
      const selection = await select(id);
      if (!selection.ok) return selection;
      const clicked = await clickMenu('detach');
      if (clicked !== 'clicked') return fail(clicked);
      const scene = await state();
      return scene.holdStates[id].physicalState === 'detached' ? sceneOutcome(scene, ['applied']) : sceneOutcome(scene, []);
    }),

    /** `Rimuovi`: la presa torna nel catalogo. */
    remove: (id) => act('remove', id, async () => {
      const selection = await select(id);
      if (!selection.ok) return selection;
      const clicked = await clickMenu('remove');
      if (clicked !== 'clicked') return fail(clicked);
      await wait(150);
      const scene = await state();
      const back = await page.locator(`[data-hold-id="${id}"]`).count() > 0;
      return !scene.holdInstanceIds.includes(id) && back ? ok({ feedback: await feedback() }) : fail('remove-failed', { inScene: scene.holdInstanceIds.includes(id), inCatalog: back });
    }),

    /** `Dettagli` dal popup: apre il viewer, salva uno screenshot opzionale e lo richiude. */
    details: (id, shotName) => act('details', id, async () => {
      const selection = await select(id);
      if (!selection.ok) return selection;
      const clicked = await clickMenu('details');
      if (clicked !== 'clicked') return fail(clicked);
      const dialog = page.locator('[data-details-dialog]');
      try { await dialog.locator('canvas').waitFor({ state: 'visible', timeout: 20_000 }); } catch { return fail('details-not-shown', { feedback: await feedback() }); }
      await wait(400);
      const shot = shotName ? await sim.screenshot(shotName) : null;
      await page.locator('[data-close-details]').click();
      await wait(150);
      return await dialog.isVisible() ? fail('details-not-closed') : ok({ screenshot: shot });
    }),

    /** Tasto Escape: annulla la modalita e deseleziona. */
    escape: () => act('escape', null, async () => {
      await page.keyboard.press('Escape');
      await wait();
      const scene = await state();
      return scene.interactionMode === 'idle' && scene.selectedHoldId === null ? ok() : fail('escape-ineffective', { mode: scene.interactionMode, selected: scene.selectedHoldId });
    }),

    /** `Genera immagine`: salva il JPG scaricato in `path`. */
    generateImage: (path) => act('generate-image', null, async () => {
      const button = page.locator('[data-generate-image]');
      if (await button.isDisabled()) return fail('export-disabled');
      const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
      await button.click();
      const download = await downloadPromise;
      await download.saveAs(path);
      await wait(200);
      const scene = await state();
      return ok({ path, fileName: download.suggestedFilename(), dimensions: scene.lastExportDimensions, feedback: await feedback() });
    }),

    /** Chiude il browser. */
    async close() { await browser.close().catch(() => {}); },
  };

  sim.ready = await act('open', null, async () => {
    await page.goto(options.url, { waitUntil: 'domcontentloaded' });
    const status = page.locator('[data-scene-status]');
    const deadline = Date.now() + (options.readyTimeoutMs ?? 90_000);
    while (Date.now() < deadline) {
      const text = await status.textContent().catch(() => '');
      if (text === 'Parete pronta') {
        const scene = await state();
        return ok({ triMeshTriangles: scene.triMeshIndexCount / 3, wallCenter: roundVec(scene.wallCenter, 3), wallMaxDimension: round(scene.wallMaxDimension, 3), catalogCount: Number(await page.locator('[data-catalog-count]').textContent()) });
      }
      if (/Impossibile/.test(text ?? '')) return fail('startup-failed', { status: text, feedback: await feedback() });
      await wait(200);
    }
    return fail('startup-timeout', { status: await status.textContent().catch(() => null), feedback: await feedback() });
  });
  return sim;
}

function summarizeDiagnostic(diagnostic) {
  return {
    blocker: diagnostic.blocker ?? null,
    penetrationMm: Number.isFinite(diagnostic.penetrationMeters) ? round(diagnostic.penetrationMeters * 1000, 2) : null,
    toleranceMm: Number.isFinite(diagnostic.toleranceMeters) ? round(diagnostic.toleranceMeters * 1000, 2) : null,
    uncertain: diagnostic.uncertain ?? null,
  };
}

/** Vero se un triangolo della parete sta fra `origin` e `target` (Moller-Trumbore). */
function rayOccluded(triangles, origin, target) {
  const direction = sub(target, origin);
  const reach = length(direction);
  const d = scale(direction, 1 / reach);
  for (let i = 0; i < triangles.length; i += 9) {
    const a = [triangles[i], triangles[i + 1], triangles[i + 2]];
    const e1 = sub([triangles[i + 3], triangles[i + 4], triangles[i + 5]], a);
    const e2 = sub([triangles[i + 6], triangles[i + 7], triangles[i + 8]], a);
    const p = cross(d, e2);
    const det = dot(e1, p);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(origin, a);
    const u = dot(s, p) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1);
    const v = dot(d, q) / det;
    if (v < 0 || u + v > 1) continue;
    const t = dot(e2, q) / det;
    if (t > 1e-4 && t < reach - 2e-3) return true;
  }
  return false;
}
