# test-walls — kit per simulare l'uso reale di TheRouteSetter

Strumentazione di test (non un framework): genera pareti e prese GLB sintetiche, avvia l'applicazione su una
root asset isolata, pilota la UI reale con Playwright e produce un report. Nessuna dipendenza nuova: usa Node 22
e i pacchetti già presenti in `source/frontend/node_modules` (Playwright 1.44 + Chromium, Vite).

Ogni parete vive in una propria cartella (`test-walls/<nome>/`) che è una **root asset** completa:

```
test-walls/<nome>/
  main-wall/wall.glb        parete (un solo GLB: pannelli + fianchi + volumi)
  holds/Hold<n>/<tipo>-<n>.glb, PREV_<tipo>-<n>.png, collider.json (scritto dal backend)
  wall-meta.json            descrizione + facce (centro, normale, vertici)
  holds-meta.json           elenco prese (tipo, dimensioni, seed)
  scenario.mjs              lo scenario (scritto da chi usa il kit)
  results.json, REPORT.md   esiti
  screenshots/              immagini
  logs/, runtime/           log backend, log processi, cache Vite (ignorati da git)
```

## Prerequisiti

- Backend **già pubblicato**; il percorso va in `TRS_API_DIR` (cartella che contiene `TheRouteSetter.Api.dll`).
  Il kit non esegue mai `dotnet build/publish/run` sul progetto.
- Due porte libere per ogni stack (default frontend `5190`, backend `5090`). Più stack in parallelo = porte diverse.

```powershell
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish'
```

## Eseguire lo smoke di esempio

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish'
node .\wall-0-smoke\scenario.mjs          # ~2 minuti; scrive REPORT.md, results.json, screenshots\
```

Porte diverse: `$env:TRS_FRONTEND_PORT = '5191'; $env:TRS_BACKEND_PORT = '5091'` (lette da quello scenario).

## Aprire a mano l'app su una parete generata

Con il kit (un solo comando, Ctrl+C per fermare; termina tutto l'albero di processi):

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish'
node .\kit\stack.mjs .\wall-0-smoke --frontend 5190 --backend 5090
# poi aprire http://127.0.0.1:5190
```

Senza il kit (due terminali PowerShell):

```powershell
# Terminale 1 — backend
$root = 'C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-0-smoke'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:AssetStorage__RootPath = $root
$env:Logging__FilePath = "$root\logs\log-.json"
cd 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish'
dotnet .\TheRouteSetter.Api.dll --urls http://127.0.0.1:5090
```

```powershell
# Terminale 2 — frontend
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\source\frontend
$env:E2E_FRONTEND_PORT = '5190'
$env:E2E_BACKEND_PORT = '5090'
npm run dev -- --host 127.0.0.1 --port 5190 --strictPort
# poi aprire http://127.0.0.1:5190
```

`stack.mjs` lancia lo stesso Vite (`node node_modules/vite/bin/vite.js`, senza shell intermedia) con la config
`kit/vite.kit.config.mjs`: stessi sorgenti, stesso proxy `/api`, ma cache in `<root>/runtime/.vite` così più stack
in parallelo non scrivono nella stessa `node_modules/.vite`.

## Convenzioni asset (verificate sul codice dell'app)

| Aspetto | Convenzione |
|---|---|
| Unità / assi | metri, destrorso, Y in alto, suolo a `y = 0` (`DEC-032`); le pareti del kit sono alte 15 m. L'app non applica **nessuna** scala, ricentratura o normalizzazione a parete e prese (solo il viewer `Dettagli` ricentra). |
| Parete: file | il **primo** `*.glb` (ordine alfabetico) in `main-wall/`; qualsiasi nome. Tutte le mesh di tutti i nodi finiscono nel TriMesh con la loro matrice mondo. |
| Parete: orientamento | deve guardare verso **+Z**: la camera iniziale sta a `centro bbox + (0, 8% dim, +distanza)`. Le prese nuove (`Utilizza`) nascono nel campo visivo corrente: sul raggio del centro schermo, arretrate dalla parete verso la camera, e restano selezionate col popup visibile (`computeViewSpawn` in `wallScene.ts`); la griglia storica a 2 m davanti (+Z) al "punto frontale" resta solo come ripiego. Origine e quota del pavimento sono libere (la parete originale ha il bbox centrato sull'origine); il kit mette il pavimento a y=0 e centra in X. |
| Parete: punto frontale | l'app lancia un raggio lungo −Z dal centro (x,y) del bounding box e usa la superficie più avanzata colpita; se il centro è vuoto (finestra, pareti separate) ripiega sul centro del fronte del bounding box (`findFrontReference` in `wallScene.ts`) e l'avvio prosegue. `buildWall` controlla ancora il raggio e, se manca la superficie, mette in `wall.warnings` un avviso informativo (`INFO: …`): il riferimento frontale si sposta sul fronte del bounding box (usato dallo spawn quando il centro dello schermo non inquadra la parete e dalla griglia di ripiego a 2 m). |
| Parete: lati | spessore zero, singolo strato. Il TriMesh Rapier è colpito dai raggi da entrambi i lati e la normale usata è sempre girata verso la camera; il kit usa comunque winding CCW visto dall'arrampicatore e materiale `doubleSided` (si vede anche da dietro). |
| Presa: cartella/file | `holds/Hold<numero>/` (regex `^Hold[0-9]+$`), primo `*.glb` in ordine alfabetico; preview opzionale = primo file `PREV_*`; `collider.json` generato dal backend (hash SHA-256 del GLB: se il GLB cambia viene rigenerato). |
| Presa: posa | l'origine locale finisce **sul punto di contatto** e il **+Z locale sulla normale** della parete (`orientationFromNormal`), senza offset: quindi pivot sul retro, retro piatto a z=0, la presa sporge verso +Z. +Y locale è "l'alto" a twist 0 su parete verticale. |
| Presa: collider | convex hull di tutti i vertici `POSITION` (matrici mondo dei nodi incluse, servono ≥4 vertici non complanari). L'impronta per il mirino è l'insieme dei vertici dell'hull entro 2 mm (o 2% dell'altezza) dal minimo Z. |
| Presa: GLB accettati | più primitive, più nodi con TRS/scala, mesh istanziati, indici uint32, con o senza normali: tutti letti sia da SharpGLTF (backend) sia da GLTFLoader (frontend). Texture esterne vanno in `holds/Hold<n>/` (servite da `/assets/`). |

## API del kit

Tutti i moduli sono ES module in `kit/`. I punti di superficie hanno la forma `{ point:[x,y,z], normal:[x,y,z], faceId }`.

### `glb.mjs`
- `writeGlb(path, model) → bytes` / `buildGlb(model) → Buffer` — `model = { primitives:[{positions, indices, normals?, color?:[r,g,b] lineare, doubleSided?}], meshes?, nodes? }`.
- `readGlb(path)` / `parseGlb(buffer) → { json, triangles (9 numeri/triangolo, mondo), triangleCount, bounds:{min,max,size,center} }` — legge anche GLB non prodotti dal kit.

### `wall-builder.mjs`
- `buildWall(spec) → wall`, `writeWall(root, spec) → wall` (scrive `main-wall/wall.glb` + `wall-meta.json`), `loadWall(root) → wall`.
- `spec = { name, maxEdge=1, doubleSided=true, centerX=true, columns, panels, volumes }`
  - `columns: [{ id, width, turn=0, offset=[0,0,0], color, fill, bands:[{ height, tilt=0, id, color }] }]` — colonne affiancate da sinistra a destra;
    `turn` = gradi in pianta rispetto alla colonna precedente (**>0 diedro concavo**, **<0 spigolo convesso**);
    bande impilate dal basso, `height` = lunghezza lungo la superficie, `tilt` = gradi dalla verticale (**>0 strapiombo**, <0 appoggio, 90 tetto).
    Id faccia = `<colonna>/<indice banda>`. Fra colonne con `turn = 0` e tilt diversi viene generato il "fianco" (`<A>|<B>/<k>`).
  - `panels: [{ id, vertices:[3 o 4 punti], color }]` — poligoni liberi in metri, CCW visti dall'arrampicatore (quad: basso-sx, basso-dx, alto-dx, alto-sx).
  - `volumes: [{ id, type, on, u=.5, v=.5, size:[w,h,d], rotation=0, color, ... }]` — `type`: `pyramid` (`sides`, `apex:[x,y]`), `prism` (`ridge`), `wedge`, `dome` (`segments`, `rings`), `box`;
    `on` = id del pannello ospite, `(u,v)` posizione sul pannello, `rotation` gradi attorno alla normale. Id facce = `<volume>/<i>`.
- `wall = { faces, face(id), facesOf(owner), triangles, bounds, warnings, model }`;
  ogni faccia: `{ id, kind:'panel'|'filler'|'volume-face', owner, vertices, center, normal, area, tiltDeg, width, height, point(u,v), at(u,v), sample(n, {margin, seed}) }`.

### `hold-generator.mjs`
- `generateHolds(root, { seed=1, types?, count=8, previews=true }) → [{ id, type, hard, file, size, min, max, triangles, color }]` — scrive GLB, preview PNG e `holds-meta.json`; max 20; deterministico.
  `types` = elenco di nomi o `{ type, seed, color }`. `loadHolds(root)` rilegge l'elenco.
- `HOLD_TYPES`: `jug`, `crimp`, `sloper`, `pinch`, `pocket`, `foot`, `macro`, `blob`, `rail` + casi difficili `flat` (4–6 mm), `horn` (molto sporgente e inclinata),
  `dual` (2 nodi figli istanziati, radice con scala 0.001, non connessa), `duotex` (2 primitive / 2 materiali).
- `createHold(type, seed, color?) → { glb: Buffer, color }`.

### `stack.mjs`
- `startStack({ root, frontendPort=5190, backendPort=5090, apiDir=TRS_API_DIR, timeoutMs }) → { frontendUrl, backendUrl, holds:[{id, colliderStatus}], stop() }` —
  attende health, collider tutti `Ready`/`Failed`, parete servita, Vite e proxy.
- `withStack(options, async (stack) => …)` — come sopra, con stop garantito (`taskkill /T /F`). `killTree(pid)`, `portInUse(port)`.

### `user-sim.mjs`
- `openApp({ url, shotsDir, wallTriangles?, viewport={1600×900}, headless=true }) → sim`; `sim.ready` è l'esito dell'avvio.
- Ogni azione restituisce `{ action, holdId, ok, reason, detail, ms, newErrors }` e **non lancia mai**.
  `reason` è quello dell'app (`wall-collision`, `hold-collision`, `no-surface`, `surface-gap`, `normal-limit`, `no-change`, `path-unresolved`, …)
  oppure del kit (`target-occluded`, `target-offscreen`, `menu-hidden`, `menu-disabled`, `handle-not-clickable`, `grab-failed`, `select-failed`, `use-disabled`, `exception`, …).
- Catalogo e popup: `useHold(id)`, `selectHold(id)`, `menu('attach'|'detach'|'move'|'rotate'|'remove'|'details')`, `details(id, shotName?)`, `detach(id)`, `remove(id)`, `escape()`.
- Aggancio: `attachAt(id, target, { distance=3, aim=true, escapeOnFail=true })`.
- Spostamento: `moveStep(id, 'up'|'down'|'left'|'right', times)`, `moveDragArrow(id, direction, pixels)`, `moveDragFree(id, target | { dx, dy })`.
- Rotazione: `rotateStep(id, 'clockwise'|'counterclockwise', times)`, `rotateDrag(id, degrees)`.
- Camera (solo mouse): `orbit(azimuthDeg, polarDeg)`, `zoom(deltaY)`, `pan(dx, dy)`, `aimAt(target, { distance })`, `focusHold(id, { distance })`.
- Lettura: `state()` (snapshot `window.__ROUTE_SETTER_SCENE__`), `project(point)`, `visibility(point, normal)`, `feedback()`, `errors` (console/pageerror/richieste fallite/HTTP ≥ 400), `actions`.
- Output: `screenshot(name) → path`, `generateImage(path)` (click su `Genera immagine`, salva il JPG), `close()`.

### `report.mjs`
- `createReport({ root, scenario, wall, holds }) → { add(esito, { faceId?, label? }), shot(path, caption), note(text), defect(title, repro), finish({ errors }) }` —
  `finish` scrive `results.json` e `REPORT.md` (tabelle per azione, tipo di presa, pannello/volume, motivi di rifiuto, errori console, screenshot).

## Esempio completo

```js
// test-walls/wall-1-esempio/scenario.mjs  →  node scenario.mjs
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeWall } from '../kit/wall-builder.mjs';
import { generateHolds } from '../kit/hold-generator.mjs';
import { withStack } from '../kit/stack.mjs';
import { openApp } from '../kit/user-sim.mjs';
import { createReport } from '../kit/report.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const wall = writeWall(root, {
  name: 'diedro-con-tetto',
  columns: [
    { id: 'SX', width: 2.5, bands: [{ height: 2.5, tilt: -5 }, { height: 1.5, tilt: 30 }] },
    { id: 'DX', width: 2.5, turn: 60, bands: [{ height: 4, tilt: 0 }] },      // diedro concavo di 60°
  ],
  volumes: [{ id: 'CUNEO', type: 'wedge', on: 'DX/0', u: 0.5, v: 0.4, size: [0.8, 1.0, 0.35], rotation: 20 }],
});
const holds = generateHolds(root, { seed: 11, types: ['jug', 'crimp', 'foot', 'macro', 'horn', 'dual'] });
const report = createReport({ root, scenario: 'esempio', wall, holds });

await withStack({ root, frontendPort: 5191, backendPort: 5091 }, async (stack) => {
  const sim = await openApp({ url: stack.frontendUrl, shotsDir: join(root, 'screenshots'), wallTriangles: wall.triangles });
  try {
    report.add(sim.ready);
    report.add(await sim.useHold('Hold1'));
    const target = wall.face('SX/1').at(0.5, 0.5);               // centro dello strapiombo
    const attach = report.add(await sim.attachAt('Hold1', target, { distance: 2 }));
    if (!attach.ok) report.note(`Hold1 rifiutata: ${attach.reason}`);
    report.shot(await sim.screenshot('hold1'), 'Hold1 sullo strapiombo');
    for (const sample of wall.face('CUNEO/0').sample(3, { seed: 5 })) {   // punti casuali sul volume
      report.add(await sim.useHold('Hold2'));
      report.add(await sim.attachAt('Hold2', sample, { distance: 1.5 }));
      report.add(await sim.remove('Hold2'));
    }
    report.add(await sim.moveStep('Hold1', 'up', 10));
    report.add(await sim.rotateDrag('Hold1', 90));
    report.add(await sim.generateImage(join(root, 'screenshots', 'guida.jpg')));
  } finally {
    report.finish({ errors: sim.errors });
    await sim.close();
  }
});
```

## Avvertenze

- **Tempi**: avvio stack 5–10 s (collider di 13 prese sintetiche: < 2 s); `attachAt` 3–10 s (la mira usa veri drag/rotella);
  `focusHold`/`aimAt` 1–14 s; click e drag < 1,5 s. Lo smoke (35 azioni) dura ~2 minuti.
- **Mira**: `aimAt` porta il *target* di OrbitControls sul punto centrandolo da due direzioni quasi perpendicolari, poi fa zoom
  (rotella sul centro del canvas: l'app fa zoom verso il cursore, distanza minima 0,05 m). Serve perché il pan non cambia la profondità del target.
- **Mappatura mouse** (DEC-030): fuori dal targeting sinistro = orbita, destro = pan (Shift+destro = orbita);
  in modalità `Aggancia` il sinistro è riservato, destro = orbita, Shift+destro = pan. Il kit sceglie il gesto in base a `interactionMode`.
- **Drag libero**: l'app conserva l'offset fra puntatore e punto di contatto; `moveDragFree(id, {point})` rilascia quindi il puntatore in
  `presa + (proiezione del bersaglio − proiezione del contatto)`, non sul bersaglio.
- **Selezione**: una presa coperta dalla parete non si seleziona cliccandoci sopra; `select()` re-inquadra le prese agganciate coperte.
- **`escapeOnFail`**: dopo un aggancio rifiutato il kit preme Escape, che **deseleziona** la presa (resta libera in scena dov'era nata).
- **Prese libere**: con `Utilizza` nascono nel campo visivo corrente (fra camera e parete); `Sgancia` le lascia 0,5 m davanti al punto di contatto.
  Se ne lasci molte libere possono coprire la vista. Agganciale o rimuovile.
- **`wallTriangles`**: passalo sempre a `openApp`, altrimenti il kit non riconosce i punti coperti da volumi/pannelli e cliccherebbe sulla superficie sbagliata.
- **Punti validi**: `target.point` deve stare sulla superficie (`face.at/sample`), non in aria; sui bordi condivisi l'esito dipende dal campionamento dell'app.
- **Volumi**: sono gusci aperti appoggiati al pannello (il pannello sotto resta); un volume si applica solo a pannelli, non ad altri volumi.
- **Diedri con bande inclinate**: i bordi laterali di due colonne con `turn ≠ 0` e tilt diversi non combaciano (si compenetrano o lasciano fessure):
  usare `panels` con vertici espliciti quando serve una giunzione esatta.
- **Rigenerazione**: `generateHolds` riscrive i GLB solo se cambiano e lascia i `collider.json`; se si cambiano le prese con lo stack acceso, riavviarlo (nessun hot reload asset).
- **Pulizia**: `withStack` ferma sempre i processi; se uno script viene ucciso dall'esterno, liberare le porte con
  `Get-NetTCPConnection -LocalPort 5190,5090 -State Listen | % { taskkill /PID $_.OwningProcess /T /F }`.
