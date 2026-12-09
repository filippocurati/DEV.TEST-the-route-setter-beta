## Esito dopo le correzioni (2026-12-09)

Riesecuzione di `scenario.mjs` contro l'app con le correzioni `DEC-030`/`DEC-031` (backend `api-publish-2`). Due esecuzioni complete; quella di riferimento (`REPORT.md`, `results.json`, `screenshots/`) è la seconda. Lo storico è in `results-prima.json`, `REPORT-prima.md`, `screenshots-prima/`.

### Numeri prima/dopo

| | Prima | Dopo (esec. 1) | Dopo (esec. 2, riferimento) |
|---|---|---|---|
| Azioni | 152 | 130 | 130 |
| Riuscite | 145 | 123 | 123 |
| Esiti KO | 7 | 7 | 7 |
| Rifiuti per motivo | hold-collision 3, path-unresolved 2, wall-collision 1, not-in-catalog 1 | hold-collision 3, wall-collision 2, normal-limit 1, not-in-catalog 1 | uguale all'esec. 1 |
| Errori console/rete | 0 | 0 | 0 |
| Durata totale | 947 s | 759 s | 700 s |
| Ricerca della presa libera fuori vista (`bringFree`) | 24 mire, 167 s | 2 mire, 14 s | 2 mire, 13 s |
| `Utilizza` riusciti con presa in vista e popup visibile | non misurato (22 su 22 fuori vista) | 22/22 | 22/22 |

Le 22 azioni in meno sono le mire di ricerca che non servono più. Le 2 rimaste non riguardano `Utilizza`: dopo l'aggancio rifiutato di Hold13 il kit preme Escape, la presa viene deselezionata e resta dov'era nata mentre la camera si è spostata. Il tempo totale scende di 247 s.

### Difetti della prima analisi

| Id | Difetto | Stato | Evidenza (esecuzione 2) |
|---|---|---|---|
| 1 | `Utilizza`: presa fuori vista, senza popup | **RISOLTO** | 22 `Utilizza` su 22 con presa in vista (`inView`) e popup visibile; nessuna ricerca dopo `Utilizza`. |
| 2 | La freccia "su" copre `Sgancia` | **RISOLTO** | Misura DOM su jug, piede, pinza in Ruota e macro: "nessuna" sovrapposizione; ogni maniglia è in primo piano sul proprio centro. Visivo: `46-macro-maniglie`. |
| 3 | Arresto a click contro un raccordo riportato come `path-unresolved` | **RISOLTO** | Hold8 su P/2: 19/30 passi, `wall-collision`, "Movimento arrestato al contatto con la parete.", `blocker: wall`. Hold1 dal kicker al 40°: 19/25 passi, ora `normal-limit` con "…per passare su un'altra faccia usa il trascinamento." (prima `path-unresolved`). |
| 4 | `lastPoseDiagnostic` non descrive l'arresto contro una presa | **RISOLTO** | Hold2 verso Hold1: 6/8 passi, `hold-collision`, diagnostica `blocker: "hold"` (prima `null`). Distanza finale fra i contatti 22,5 mm, come prima. |
| 5 | Prese inclinate sulle facce oblique (P/1, P/3 ±11,3°) | **RISOLTO** | Roll 0° e upErr 0° su tutti i 25 agganci, compresi P/1 (Hold18) e P/3 (Hold17). Visivo: `34-profilo-Hold17` (dual dritta sulla faccia obliqua). |
| 6 | Frecce lontane dal macro ruotato | **NON RISOLTO** (non affrontato) | Macro Hold12 ruotato di 45°: frecce a 232–248 px dal contatto, semiassi del macro a schermo 148 × 96 px. Le frecce stanno circa 85–140 px oltre il bordo della presa (`46-macro-maniglie`). La causa resta il riquadro a schermo allineato agli assi (`interaction/holdOverlay.ts:376-382`). |
| 7 | Le frecce non cambiano pannello | **LIMITE NOTO**, messaggio migliorato | Vedi 3: arresto `normal-limit` con suggerimento del trascinamento; i 4 drag liberi fra facce sono tutti `committed` (errore ≤ 0,5 mm). |
| — | Prese di 2–4 cm poco visibili nel JPG | **LIMITE NOTO NON AFFRONTATO** | `guida-frontale.jpg` e `guida-dal-basso.jpg`: piedi di pochi pixel. |

### Verifica visiva

- `46-macro-maniglie`: popup sopra, freccia ↑ sotto il popup, frecce sinistra/destra lontane dal macro (difetto 6).
- `34-profilo-Hold17`: presa a due corpi appoggiata sulla faccia obliqua della piramide, senza rollio.
- Gli sganci sotto lo strapiombo restano in vista: la nota "Sgancio" riporta `in vista=true` per Hold19, Hold16 e Hold5.

### Modifiche allo scenario

Nessuna correzione necessaria. È stata aggiunta una misura delle frecce del macro ruotato (distanza dal contatto e semiassi a schermo) per il difetto 6. `bringFree` è rimasto: ora serve da misura (si attiva solo se la presa è fuori vista).


## Analisi originale (prima delle correzioni, storico)

Riferita all'esecuzione del 2026-12-09 (14:07–14:22 UTC, backend `api-publish-2`, collider `generatorVersion` 2): 152 azioni, 145 riuscite, 0 errori console/rete, 15 min 52 s. Le sezioni sopra sono rigenerate a ogni esecuzione; questa sezione è scritta a mano (file `ANALISI.md`, accodato da `scenario.mjs`) e i numeri vanno riverificati se lo scenario viene rieseguito con un'app diversa.

### Riaprire la parete a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-2-strapiombo-board --frontend 5192 --backend 5092
# poi aprire http://127.0.0.1:5192  (Ctrl+C per fermare)
# rieseguire lo scenario: node .\wall-2-strapiombo-board\scenario.mjs   (~16 minuti)
```

### Parete e fonti

Colonna unica larga 3,6 m: kicker verticale 0,40 m (B/0), pannello 3,4 m a 40° (B/1), fascia sommitale 0,5 m a 15° (B/2); ingombro 3,60 × 3,49 × 2,31 m, 15 facce, 64 triangoli. Tre volumi sul 40°: cuneo W 0,9×0,8×0,35 (faccia grande a 64° rivolta in basso, mensola sopra), piramide P 1,0×1,0×0,4 (faccia bassa a 79°), prisma R 1,1×0,6×0,45 (faccia bassa oltre l'orizzontale, 96°, faccia alta appoggiata).
Fonti (2 ricerche web): MoonBoard 40° = 2440 × 3174 mm, kickboard 370 mm (moonclimbing.com, "How to build a MoonBoard v2.2"; eu.moonclimbing.com/choose-your-moonboard); Kilter Board 12x12 = 3,66 × 3,66 m più kickboard esposto 0,46–0,91 m, telai 0–70° (settercloset.com/pages/kb-board-sizes; kiltergrips.com/pages/the-kilter-board). Sulle dimensioni dei volumi da spray wall la ricerca non ha dato fonti: le misure dei volumi sono una scelta del test.

### Cosa si vede negli screenshot

- Appoggio: in tutti i profili (27–34, 38, 43, 56) le prese toccano la superficie col retro, senza affondare né restare sospese; errore di posizione e di normale dei 25 agganci riusciti = 0 mm / 0°. Vale anche per la piatta da 6 mm (32), per il corno sulla faccia oltre l'orizzontale (30), per lo sloper sotto il cuneo (29) e sotto la piramide (31), per il blob sulla mensola (56).
- "Alto" della presa: sulle facce con normale nel piano verticale (kicker, 40°, 15°, W/0, W/1, P/0, P/2, R/0) l'asse laterale resta orizzontale (roll 0°) e l'alto segue la salita. Sulla faccia R/1 oltre l'orizzontale l'alto punta verso l'esterno: è la continuazione coerente dell'orientamento sul 40° (il valore `upErr=180°` nelle note è un limite della metrica dello scenario, non un capovolgimento). Sulle facce oblique della piramide (P/1, P/3) la presa nasce ruotata di ±11,3° rispetto all'orizzontale (vedi limite 5).
- Popup e frecce: la freccia "su" copre sempre il 43% del pulsante `Sgancia` (36, 38, 46; vedi difetto 2). Con il piede da 2 cm le quattro frecce restano distinte e cliccabili (36). Con il macro ruotato le frecce sinistra/destra stanno a circa 140 px dal bordo visibile della presa (46).
- Sgancia sotto lo strapiombo (50–52): la presa si stacca di 0,5 m lungo la normale (quindi verso il basso sotto piramide e prisma), resta selezionata, in vista e col popup; non finisce dietro la parete.
- JPG (2560 × 1630): parete, volumi e prese leggibili sia frontale sia dal basso; i piedi da 2–4 cm sono punti di pochi pixel; nessuna annotazione o evidenziazione dei due problemi.

### Classificazione dei 7 esiti non riusciti

| # | Azione | Motivo | Classe |
|---|---|---|---|
| 82 | Hold1, click "su" dal kicker al raccordo (19/25) | `path-unresolved` | (a) arresto corretto, (c) messaggio fuorviante: difetto 3 |
| 90 | Hold8, click "su" fino al bordo alto di P/2 (19/30) | `path-unresolved` | come sopra |
| 105 | Hold2 trascinata sopra Hold1 | `hold-collision` (8,43 mm > 1 mm) | (a) atteso; posa ripristinata |
| 107 | Hold2 a click verso Hold1 (6/8) | `hold-collision` | (a) atteso; ferma a 22,5 mm fra i centri, poi separata |
| 124 | `Utilizza` di Hold6 già in scena | `not-in-catalog` (kit) | (a) una sola istanza per modello, scelta confermata |
| 128 | Hold13 agganciata sopra Hold20 | `hold-collision` (57,9 mm) | (a) atteso |
| 130 | Hold13 a cavallo del raccordo concavo kicker/40° | `wall-collision` (43,19 mm > 5 mm) | (a) corretto |

### Difetti e limiti dell'app (tipo c)

1. **ALTA (usabilità) — la presa presa con `Utilizza` compare fuori vista, senza popup.** 22 `Utilizza` su 22 (più 2 casi dopo un aggancio rifiutato): presa selezionata ma non inquadrata, popup assente, in 6 casi dietro la camera. Il feedback dice solo "HoldN aggiunta alla scena." (screenshot `05` dell'esecuzione precedente; nota "Prese libere fuori vista"). Repro: avvicinarsi al kicker, `Utilizza` su una presa qualsiasi. Causa: la posizione iniziale è fissa, `puntoFrontale + 2 m` lungo +Z, indipendente dalla camera (`scene/wallScene.ts:1513-1524`, `scene/spawnCandidates.ts`); il popup è nascosto se il bounding box della presa è fuori schermo (`interaction/holdOverlay.ts:120`). Nel test la ricerca della presa è costata 167 s su 948 s totali.
2. **MEDIA — la freccia "su" di `Sposta` copre il pulsante `Sgancia`.** Misurato su piede, jug e macro: `up∩Sgancia = 25×27 px` (43% del pulsante), `up∩Ruota = 4×27 px`. La freccia è in primo piano: un click sulla metà destra di `Sgancia` sposta la presa di 1 cm. Causa: popup posto a `top − altezza − 8 px` (`holdOverlay.ts:129`) e freccia "su" a `top − 2.5rem` (`style.css:56`): stessa fascia, stesso centro. Le maniglie di `Ruota` non si sovrappongono.
3. **MEDIA-BASSA — messaggio sbagliato all'arresto contro un raccordo.** Con le frecce a click, contro il raccordo concavo kicker/40° e contro il bordo alto della faccia P/2 l'app dice "Movimento arrestato: impossibile verificare un tratto del percorso." (`reason: path-unresolved`, `lastPoseDiagnostic`: `blocker null`, penetrazione 5 mm = tolleranza 5 mm, `uncertain false`). È un normale contatto con la parete. Causa probabile: `physics/physicsWorld.ts:377` marca `unresolved` quando il margine è esattamente al limite di tolleranza, e `wallScene.ts:1446` lo traduce in quel messaggio.
4. **BASSA — `lastPoseDiagnostic` non descrive l'arresto a click contro un'altra presa**: `reason hold-collision` ma diagnostica `blocker null, penetrazione 0` (resta quella dell'ultima posa valida).
5. **BASSA (usabilità) — sulle facce oblique dei volumi la presa nasce inclinata** (P/1 e P/3: roll ±11,3°, 13,1° dalla linea di salita). Causa: rotazione minima da +Z alla normale (`physics/snapMath.ts:47-52`). Si corregge con `Ruota`.
6. **BASSA (usabilità) — frecce lontane dalle prese grandi ruotate**: posizionate sul bounding box allineato agli assi mondo (`wallScene.ts:1825-1842`); col macro ruotato di 45° stanno a ~140 px dal bordo.
7. **LIMITE — le frecce non cambiano pannello** (`normal-limit` oltre 5°, `wallScene.ts:1013`): dal kicker al 40°, da pannello a volume e sul labbro 40°/15° si passa solo col drag libero, che ha funzionato in tutti e 4 i casi (errore 0 mm). L'interfaccia non lo suggerisce.

### Usabilità dal punto di vista del tracciatore

- Il flusso reale è: `Utilizza` → cercare la presa → `Aggancia` → tornare al punto → click. La ricerca è il costo principale (limite 1).
- Aggancio preciso e prevedibile su tutte le superfici provate, comprese le facce rivolte in basso e i fianchi piccoli dei volumi (W/3, R/2 da 0,13 m²).
- Rifiuti chiari e reversibili: sovrapposizioni e raccordo concavo rifiutati col motivo giusto, presa rimasta dov'era. `Escape` a metà drag e durante il targeting riporta tutto allo stato precedente.
- Rotazione a click (1°) e a drag regolari anche sotto il cuneo e oltre l'orizzontale; nessun rifiuto.
- `Rimuovi` e riuso funzionano (Hold13, Hold2); `Dettagli` funziona per macro, piede e presa a due corpi.
- La presa a due corpi (dual) si seleziona solo cliccando su uno dei due corpi, non nel vuoto fra i due: comportamento naturale.

### Kit: problemi incontrati e aggirati nello scenario

- `user-sim.mjs` `clickMenu`/`attachAt`: se la presa libera è fuori vista lo zoom indietro non basta e l'azione fallisce con `menu-hidden` (3 falsi rifiuti nell'esecuzione dell'agente precedente). Aggirato con `bringFree` nello scenario.
- `user-sim.mjs` `select`: clicca sul punto di contatto, che per la presa `dual` cade nel vuoto fra i due corpi (`select-failed`). Aggirato cliccando su un corpo.
- `wall-builder.mjs:38`: `tiltDeg = asin(-ny)` satura a 90°: la faccia R/1 (96,3°) risulta 83,69°.
- `aimAt` su un punto della superficie visto di taglio o sotto un volume dà `target-occluded`: nello scenario i punti delle viste d'insieme sono sollevati dalla superficie.

### Non coperto

Faccia W/2 (simmetrica di W/3) e R/3 (simmetrica di R/2); pavimento e bordi laterali della parete; prese con collider `Failed` (tutte e 20 `Ready`, nessun `colliderFailureReason`).
