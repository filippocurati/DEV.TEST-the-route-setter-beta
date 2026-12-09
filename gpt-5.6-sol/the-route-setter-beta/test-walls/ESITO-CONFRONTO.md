# Esito del confronto prima/dopo le correzioni (2026-12-09)

Le 4 pareti di test sono state rieseguite contro l'app corretta (`DEC-030`/`DEC-031`, backend pubblicato `api-publish-2`), con le 4 esecuzioni in parallelo come nella prima tornata. Per ogni parete ci sono due esecuzioni complete; i numeri "dopo" sono della seconda, quella salvata in `REPORT.md`/`results.json`/`screenshots/`. Lo storico è in `results-prima.json`, `REPORT-prima.md`, `screenshots-prima/`. Il dettaglio per parete è in testa a ciascun `ANALISI.md`.

## Numeri prima/dopo

| Parete | Azioni | Riuscite | KO (tutti attesi salvo nota) | Errori console/rete | Durata | Ricerca della presa nuova | `Utilizza` in vista + popup |
|---|---|---|---|---|---|---|---|
| 1 placca-spigolo | 147 → 151 | 135 → 135 | 12 → 16 (+5 test coincidenti nuovi) | 0 → 0 | 452 → 560 s (esec. 1: 654 s) | 0 → 0 | ? → 21/21 |
| 2 strapiombo-board | 152 → 130 | 145 → 123 | 7 → 7 | 0 → 0 | 947 → 700 s (759 s) | 24 mire / 167 s → 0 (2 mire / 13 s non legate a `Utilizza`) | 0/22 → 22/22 |
| 3 diedro-tetto | 129 → 129 | 121 → 120 | 8 → 9 (1 `select-failed` del kit) | 0 → 0 | 656 → 691 s (763 s) | non separata → 0 | ? → 21/21 |
| 4 prua-macro | 147 → 128 | 138 → 120 | 9 → 8 | 0 → 0 | 595 → 554 s (608 s) | 20 mire / 149 s → 0 (1 mira / 9 s dopo Escape) | 2/21 → 21/21 |

Rifiuti per motivo, prima → dopo (somma delle 4 pareti): `path-unresolved` 6 → **0**, `wall-collision` 4 → 9, `hold-collision` 16 → 20, `normal-limit` 2 → 3, `surface-gap` 1 → 1, `no-surface` 2 → 2, `not-in-catalog` 4 → 4, `selected-through-wall` 1 → **0**, `select-failed` (kit) 0 → 1.

Tempi: la ricerca della presa appena inserita è sparita: −167 s sulla parete 2 e −149 s sulla parete 4, che sono anche le due pareti col tempo totale in calo. Gli agganci però durano di più su 3 pareti su 4 (somma `attach`: 817 s prima, 925 s dopo) e le pareti 1 e 3 sono più lente nel complesso. La causa non è stata isolata (carico della macchina, mira della camera con lo zoom verso il cursore: entrambe ipotesi non verificate).

## Difetti × pareti

R = risolto, P = parziale, N = non risolto, L = limite noto confermato invariato, — = non misurato su quella parete.

| Difetto (prima analisi) | P1 | P2 | P3 | P4 | Evidenza principale |
|---|---|---|---|---|---|
| `Utilizza`: presa nata fuori vista, senza popup | R | R | R | R | 85 `Utilizza` su 85 con presa in vista e popup visibile (prima: 22/22 fuori vista sulla P2, 19/21 sulla P4) |
| Sovrapposizione accettata a contatto coincidente | R | — | — | — | P1: 16 tentativi su 16 rifiutati `hold-collision` nelle due esecuzioni (6 drag + 10 `Aggancia` sullo stesso pixel, contatti a 0–0,056 µm, penetrazione 14,1–14,6 mm). Prima: accettata 1 volta su 3 nello scenario, 4 su 6 nella prova dedicata |
| Selezione di una presa attraverso la parete | — | — | — | R | P4: click sulla presa nascosta dietro la prua → `selected: null` (prima `Hold15`) |
| Drag libero: la presa salta con l'origine sotto il cursore | — | — | — | R | Macro afferrato a 225 mm dal centro: cursore 57,9 mm, presa 58,2 mm, scarto 0,3 mm (prima presa 279 mm contro 58 mm) |
| Freccia "su" sopra `Sgancia` (43%) | R | R | R | R | Sovrapposizione misurata nel DOM in 21 stati (16 con maniglie visibili: piede, jug, pinza, macro in Sposta e Ruota, da 0,5 a 7 m): 0 px in tutti |
| Frecce fuori schermo col macro da vicino | — | — | — | R | Macro a 0,5 m: le 4 frecce dentro il canvas e cliccabili |
| Arresto a click riportato come `path-unresolved` | — | R | R | R | 6 casi: 5 ora `wall-collision` con `blocker: wall`, 1 `normal-limit` (kicker→40°) |
| `lastPoseDiagnostic` vuota all'arresto contro una presa | R | R | — | R | `blocker: "hold"` nei 3 arresti a click contro una presa (prima `null`) |
| "Alto" della presa sbagliato su facce oblique o rivolte in basso | — | R | R | R | 0° in tutti gli agganci (P2 25, P3 21, P4 23). Prima 132° su VTETTO/3, 10–20° su facce del tetto e del prisma, ±11,3° su P/1-P/3, fino a 21,5° su BOX/3 |
| I click non attraversano spigoli e cambi di faccia | L/P | L/P | — | L/P | Arresti identici (16/25, 19/25, 14/20, 12/25 passi); il messaggio ora suggerisce il trascinamento |
| Nessun controllo di appoggio oltre bordi, pavimento e spigoli | L | — | — | — | Listello a y=3,898 su bordo 3,9 (metà nel vuoto), piede a y=0, pinza accettata sull'angolo del pannello |
| Prese di 2–4 cm poco visibili nel JPG | L | L | L | L | JPG 2560 × 1630: piedi di pochi pixel |
| Frecce lontane dal macro ruotato | — | N | — | — | Frecce a 232–248 px dal contatto, semiassi del macro 148 × 96 px (non affrontato) |
| Drag della freccia oltre lo spigolo: salta su un'altra faccia, non proporzionale | — | — | N | N | P3: 170 px → 511 mm su VSPIG/2; P4: 60 px → 150 mm (come prima) |
| Orientamento trasportato dal drag diverso da quello dell'aggancio | — | — | L | L | Per progetto (il drag usa la rotazione minima): DX→TETTO 36,7°, F/1→DOME/11 −9,8° |
| Zoom minimo 5% della parete | R | — | — | — | Distanza minima ottenuta 0,050 m (prima 0,195 m) |

## Difetti nuovi o regressioni dell'app

1. **Aggancio spostato di 25,9 mm quando il raggio centrale passa esattamente su un lato condiviso di due triangoli della parete** (parete 4, Hold10 su L/1 `at(0.5,0.35)`). Visto in 2 esecuzioni su 2 e in 2 tentativi su 2 di una sonda.
   - Sul pixel esatto `targetVisible=false` e nessuna shadow; a ±1 px la shadow c'è. Il click aggancia comunque (`applied`), 25,9 mm più in basso.
   - Causa probabile: `physics/physicsWorld.ts:126-143` (`castRayToWall`) non trova il TriMesh sul lato condiviso; `scene/wallScene.ts:907-951` (`commitAttachTarget`) aggancia sulla superficie dominante dei soli campioni periferici, senza segnalarlo.
   - Non è dimostrato che sia una regressione: prima lo stesso bersaglio dava 0 mm, ma la camera non era identica al pixel.
   - Repro completo in `wall-4-prua-macro/ANALISI.md`.
2. Nessuna altra regressione osservata.
   - Il `select-failed` sulla parete 3 (Dettagli di Hold12 a due corpi su una faccia rovescia) non è stato riprodotto come difetto dell'app: una sonda isolata seleziona la presa al primo tentativo.
   - È coerente con la correzione 3 (niente selezione attraverso la parete) unita al punto di presa calcolato allo spawn.

## Limiti noti confermati (invariati, non affrontati)

- Nessun controllo di appoggio oltre bordi, pavimento e spigoli (P1).
- I click da 1 cm non attraversano spigoli né cambi di faccia (P1, P2, P4); ora il messaggio indica il trascinamento.
- Prese di 2–4 cm poco visibili nei JPG (tutte le pareti).

## Modifiche a kit e scenari

- `kit/user-sim.mjs`:
  - mappatura del mouse per modalità (in `Aggancia`: destro = orbita, Shift+destro = pan);
  - `moveDragFree` rilascia in `presa + (proiezione del bersaglio − proiezione del contatto)` e restituisce `grabOffsetPx` / `release-offscreen`;
  - `useHold` riporta `inView`, `menuVisible`, `cameraToHoldM`;
  - `select` inquadra una presa agganciata coperta o non colpita prima di cliccarla e prova anche punti a lato del contatto (prese a due corpi).
- `kit/wall-builder.mjs`: l'avviso sul punto frontale ora è informativo (c'è il ripiego).
- `README.md`: aggiornati spawn nel campo visivo, ripiego del punto frontale, mappatura del mouse, drag a offset, selezione, `Sgancia` a 0,5 m.
- Scenari:
  - P1: misura del contatto coincidente bit per bit (5×) e zoom a 0,05 m;
  - P2: misura delle frecce del macro ruotato;
  - P3: misura DOM delle sovrapposizioni e testo della nota zoom;
  - P4: inquadratura presa+bersaglio per il drag del macro contro il box e messaggi negli arresti.
- Smoke `wall-0-smoke` rieseguito col kit finale sulle porte 5191/5091: 35/35, 0 errori. La porta 5090 era occupata da un processo estraneo (`HoldsSplitter.Api.exe`), lasciato attivo.

## Riaprire le pareti a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-1-placca-spigolo   --frontend 5191 --backend 5091   # http://127.0.0.1:5191
node .\kit\stack.mjs .\wall-2-strapiombo-board --frontend 5192 --backend 5092   # http://127.0.0.1:5192
node .\kit\stack.mjs .\wall-3-diedro-tetto     --frontend 5193 --backend 5093   # http://127.0.0.1:5193
node .\kit\stack.mjs .\wall-4-prua-macro       --frontend 5194 --backend 5094   # http://127.0.0.1:5194
# rieseguire uno scenario: node .\wall-N-...\scenario.mjs
```
