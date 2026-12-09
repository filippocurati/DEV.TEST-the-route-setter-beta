// Avvia/ferma lo stack applicativo (backend pubblicato + Vite dev) per una root asset.
// Uso da CLI:  node stack.mjs <root> [--frontend 5190] [--backend 5090]   (Ctrl+C per fermare)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync } from 'node:fs';
import { createConnection } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FRONTEND_DIR, KIT_DIR, sleep } from './util.mjs';

/**
 * @param {object} options
 * @param {string} options.root root asset (contiene `main-wall` e `holds`)
 * @param {number} [options.frontendPort=5190]
 * @param {number} [options.backendPort=5090]
 * @param {string} [options.apiDir=process.env.TRS_API_DIR] cartella del backend PUBBLICATO (contiene TheRouteSetter.Api.dll)
 * @param {number} [options.timeoutMs=180000]
 * @returns {Promise<{frontendUrl:string, backendUrl:string, holds:Array<{id:string,colliderStatus:string}>, stop:()=>Promise<void>}>}
 */
export async function startStack(options) {
  const root = resolve(options.root);
  const frontendPort = options.frontendPort ?? 5190;
  const backendPort = options.backendPort ?? 5090;
  const apiDir = options.apiDir ?? process.env.TRS_API_DIR;
  const timeoutMs = options.timeoutMs ?? 180_000;
  if (!apiDir || !existsSync(join(apiDir, 'TheRouteSetter.Api.dll'))) {
    throw new Error(`Backend pubblicato non trovato: imposta TRS_API_DIR (ora: ${apiDir ?? 'non impostata'}).`);
  }
  if (!existsSync(join(root, 'main-wall'))) throw new Error(`${root}: manca la cartella main-wall.`);
  for (const port of [frontendPort, backendPort]) {
    if (await portInUse(port)) throw new Error(`Porta ${port} gia occupata: ferma il processo che la usa o scegline un'altra.`);
  }
  const runtime = join(root, 'runtime');
  mkdirSync(runtime, { recursive: true });
  mkdirSync(join(root, 'logs'), { recursive: true });
  mkdirSync(join(root, 'holds'), { recursive: true });
  const children = [];
  const launch = (name, command, args, cwd, env) => {
    const log = openSync(join(runtime, `${name}.out.log`), 'w');
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', log, log], windowsHide: true });
    child.on('error', (error) => { child.spawnError = error; });
    children.push({ name, child });
    return child;
  };
  let stopped = false;
  const killAll = () => {
    if (stopped) return;
    stopped = true;
    for (const { child } of children) killTree(child.pid);
  };
  process.once('exit', killAll);
  const stop = async () => {
    killAll();
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline && (await portInUse(frontendPort) || await portInUse(backendPort))) await sleep(200);
  };

  try {
    const backendUrl = `http://127.0.0.1:${backendPort}`;
    const frontendUrl = `http://127.0.0.1:${frontendPort}`;
    launch('backend', 'dotnet', [join(apiDir, 'TheRouteSetter.Api.dll'), '--urls', backendUrl], apiDir, {
      AssetStorage__RootPath: root,
      Logging__FilePath: join(root, 'logs', 'log-.json'),
      ASPNETCORE_ENVIRONMENT: 'Development',
    });
    // Equivale a `npm run dev -- --host 127.0.0.1 --port <porta> --strictPort`, senza shell intermedia.
    launch('vite', process.execPath, [
      join(FRONTEND_DIR, 'node_modules', 'vite', 'bin', 'vite.js'),
      '--config', join(KIT_DIR, 'vite.kit.config.mjs'),
      '--host', '127.0.0.1', '--port', String(frontendPort), '--strictPort',
    ], FRONTEND_DIR, {
      TRS_FRONTEND_DIR: FRONTEND_DIR,
      TRS_BACKEND_PORT: String(backendPort),
      TRS_VITE_CACHE_DIR: join(runtime, '.vite'),
      E2E_FRONTEND_PORT: String(frontendPort),
      E2E_BACKEND_PORT: String(backendPort),
    });

    const deadline = Date.now() + timeoutMs;
    const waitFor = async (label, probe) => {
      for (;;) {
        const dead = children.find(({ child }) => child.exitCode !== null || child.spawnError);
        if (dead) throw new Error(`Il processo ${dead.name} e terminato durante l'avvio: vedi ${join(runtime, `${dead.name}.out.log`)}`);
        const value = await probe().catch(() => null);
        if (value) return value;
        if (Date.now() > deadline) throw new Error(`Timeout in attesa di: ${label}`);
        await sleep(400);
      }
    };
    await waitFor('health backend', async () => (await fetch(`${backendUrl}/api/system/health`)).ok);
    const holds = await waitFor('collider (nessuna presa Pending/Missing)', async () => {
      const statuses = await (await fetch(`${backendUrl}/api/holds/status`)).json();
      return statuses.every((item) => item.colliderStatus === 'Ready' || item.colliderStatus === 'Failed') ? statuses : null;
    });
    await waitFor('parete servita', async () => (await fetch(`${backendUrl}/api/wall`, { headers: { Range: 'bytes=0-11' } })).status < 300);
    await waitFor('frontend Vite', async () => (await fetch(`${frontendUrl}/`)).ok);
    await waitFor('proxy /api del frontend', async () => (await fetch(`${frontendUrl}/api/system/health`)).ok);
    return { frontendUrl, backendUrl, holds, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

/** Esegue `task(stack)` e ferma sempre lo stack, anche in caso di errore. */
export async function withStack(options, task) {
  const stack = await startStack(options);
  try {
    return await task(stack);
  } finally {
    await stack.stop();
  }
}

/** Termina un processo e tutti i discendenti (su Windows: taskkill /T /F). */
export function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  else { try { process.kill(pid, 'SIGKILL'); } catch { /* gia terminato */ } }
}

export function portInUse(port, host = '127.0.0.1') {
  return new Promise((resolvePort) => {
    const socket = createConnection({ port, host });
    socket.setTimeout(1000);
    socket.once('connect', () => { socket.destroy(); resolvePort(true); });
    socket.once('timeout', () => { socket.destroy(); resolvePort(false); });
    socket.once('error', () => resolvePort(false));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (name, fallback) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : fallback);
  if (!args[0] || args[0].startsWith('--')) {
    console.error('Uso: node stack.mjs <root> [--frontend 5190] [--backend 5090]');
    process.exit(2);
  }
  const stack = await startStack({ root: args[0], frontendPort: option('--frontend', 5190), backendPort: option('--backend', 5090) });
  console.log(`Applicazione: ${stack.frontendUrl}   (backend ${stack.backendUrl})`);
  console.log(`Prese: ${stack.holds.map((hold) => `${hold.id}=${hold.colliderStatus}`).join(', ') || 'nessuna'}`);
  console.log('Ctrl+C per fermare.');
  const shutdown = async () => { await stack.stop(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  setInterval(() => {}, 1 << 30);
}
