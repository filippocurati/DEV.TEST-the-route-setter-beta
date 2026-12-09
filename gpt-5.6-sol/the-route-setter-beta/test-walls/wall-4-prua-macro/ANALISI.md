## Esito dopo le correzioni (2026-12-09)

Riesecuzione di `scenario.mjs` contro l'app con le correzioni `DEC-030`/`DEC-031` (backend `api-publish-2`). Due esecuzioni complete; quella di riferimento (`REPORT.md`, `results.json`, `screenshots/`) è la seconda. Lo storico è in `results-prima.json`, `REPORT-prima.md`, `screenshots-prima/`.

### Numeri prima/dopo

| | Prima | Dopo (esec. 1) | Dopo (esec. 2, riferimento) |
|---|---|---|---|
| Azioni | 147 | 128 | 128 |
| Riuscite | 138 | 120 | 120 |
| Esiti KO | 9 | 8 | 8 |
| Rifiuti per motivo | wall-collision 2, hold-collision 2, path-unresolved 1, surface-gap 1, normal-limit 1, not-in-catalog 1, selected-through-wall 1 | wall-collision 2, hold-collision 2, surface-gap 1, normal-limit 1, not-in-catalog 1, grab-failed 1 (kit) | wall-collision 3, hold-collision 2, surface-gap 1, normal-limit 1, not-in-catalog 1 |
| Errori console/rete | 0 | 0 | 0 |
| Durata totale | 595 s | 608 s | 554 s |
| Presa nata fuori vista dopo `Utilizza` | 19 su 21 (prima analisi), con 20 mire di recupero per 149 s | 0 su 21 | 0 su 21 (1 mira per 9 s, per riselezionare una presa libera dopo Escape) |

Le 19 azioni in meno sono le mire di recupero. Il tempo totale scende di 41 s, anche se gli agganci sono più lenti (219 s contro 147 s per 24 agganci; motivo non isolato).

### Difetti della prima analisi

| Id | Difetto | Stato | Evidenza (esecuzione 2) |
|---|---|---|---|
| D1 | Selezione di una presa nascosta dietro la parete | **RISOLTO** | Click sulla proiezione di Hold15 (coperta, 104° dalla normale): nessuna selezione (`selected: null`; prima `Hold15`). `53-selezione-presa-nascosta`: "Interazione annullata e presa deselezionata", nessun popup. |
| D2 | Drag libero del macro dal bordo: la presa salta sotto il cursore | **RISOLTO** | Presa afferrata a 225 mm dal centro. Dopo 7 px la shadow è a 9,1 mm, cioè 7 px a 773 px/m (prima 235 mm). Al rilascio il cursore ha percorso 57,9 mm e la presa 58,2 mm: scarto 0,3 mm (prima presa 279 mm contro cursore 58 mm). |
| D3 | `Utilizza` con camera vicina: presa fuori vista | **RISOLTO** | 21 `Utilizza` su 21 con presa in vista e popup visibile (prima 19 su 21 fuori vista). |
| D4 | Frecce fuori schermo col macro a 0,5 m | **RISOLTO** | Frecce `up@936,129 left@312,495 right@1560,495 down@936,860`, tutte dentro il canvas (x 304–1600) e cliccabili. Popup dentro lo schermo (`30-frecce-macro-0m5`). |
| D5 | La freccia "su" copre `Sgancia` | **RISOLTO** | Macro a 1,4 m: popup y 186–224, freccia ↑ col bordo superiore a y=232, nessuna sovrapposizione. Stesso esito col piede a 0,6 m (`43-frecce-piede-0m6`) e a 0,5 m. |
| D6 | I click non superano spigolo convesso e faccette | **LIMITE NOTO**, messaggio migliorato (PARZIALE) | `surface-gap` dopo 14/20 (140 mm) e `normal-limit` dopo 12/25 (120 mm), come prima. Ora il messaggio aggiunge "…per passare su un'altra faccia usa il trascinamento.". |
| D7 | "Alto" ruotato fino a 21,5° su facce girate e inclinate | **RISOLTO** | Rotazione dell'alto 0° in tutti i 23 agganci (L/0, L/1, R/0, R/1, BOX/0, BOX/2, BOX/3, BOX/4, DOME/0, DOME/9, DOME/12, DOME/17, CUNEO/0–3, F/0, F/1). Dopo un drag l'alto resta trasportato: F/1→DOME/11 -9,8°, L→F→L/1 -7,3° (per progetto). |
| D8 | Macro fermato dal volume riportato come `path-unresolved` | **RISOLTO** | 7/18 passi, 77,2 mm, `wall-collision`, "Movimento arrestato al contatto con la parete.", `blocker: wall`. |
| D9 | Drag di freccia oltre lo spigolo non proporzionale | **NON RISOLTO** (non affrontato) | 60 px → 150,4 mm (prima 150 mm). |
| — | Prese di 2 cm poco visibili nel JPG | **LIMITE NOTO NON AFFRONTATO** | Il piede Hold13 a 6,4 m occupa 3,5 px a schermo. |

### Nuovo difetto osservato: aggancio spostato di 25,9 mm quando il raggio centrale passa su un lato interno della mesh

- Hold10 (pocket) su L/1 `at(0.5, 0.35)`: `applied` con contatto [-0,9116, 2,378, 0,3753] invece di [-0,9058, 2,4, 0,3877]. Errore 25,9 mm, normale 0°, `shadowVisible: false` al momento del click. Visto in entrambe le esecuzioni (#43) e in 2 tentativi su 2 di una sonda isolata.
- Repro minimo: stack della parete 4, `Utilizza` Hold10, `Aggancia`, camera a ~2,2 m lungo la normale di L/1 puntata su `L/1.at(0.5,0.35)`. Sul pixel esatto del punto `targetVisible=false` e nessuna shadow; a ±1 px (e a +0,5 px) shadow visibile su L/1 a ≤ 1,6 mm dal punto. Il click sul pixel esatto aggancia lo stesso, ma 25,9 mm più in basso. `lastActionResult = {status: 'applied', message: 'Presa agganciata.'}`.
- Il punto richiesto sta **esattamente** su un lato condiviso da due triangoli della parete (distanza minima da un lato 0,0000 mm, calcolata sulla mesh del kit).
- Causa nel codice, letto in sola lettura (ipotesi su Rapier non strumentata): `physics/physicsWorld.ts:126-143` (`castRayToWall`, `castRayAndGetNormal` sul TriMesh) non trova intersezione per un raggio che passa sul lato condiviso. `scene/wallScene.ts:877-900` (`updateAttachTarget`) nasconde allora la shadow. `commitAttachTarget` (`wallScene.ts:907-951`) campiona comunque il cerchio attorno al pixel (righe 913-931) e aggancia sulla superficie dominante fra i campioni periferici, cioè a 25,9 mm dal punto indicato, senza feedback. Nella prima tornata lo stesso bersaglio aveva errore 0 mm, con camera quasi uguale (2,207 m): **non è dimostrato che sia una regressione**, potrebbe dipendere dal pixel esatto.
- Gravità: bassa-media. Il tracciatore vede la shadow sparire sotto il cursore, ma il click aggancia lo stesso in un punto diverso.

### Verifica visiva

- `30-frecce-macro-0m5`: col macro che riempie lo schermo popup in alto e frecce ai bordi, tutto dentro.
- `43-frecce-piede-0m6`: frecce raccolte attorno al piede da 2 cm, popup separato sopra.
- `53-selezione-presa-nascosta`: nessuna selezione attraverso la prua.
- `12-insieme-dopo-tracciatura`: prese appoggiate su pannelli, cuneo, semisfera e box.

### Modifiche allo scenario

- Drag del macro Hold3 contro il box: prima si mirava solo il bordo alto di R/0, con il contatto del macro fuori inquadratura. Col drag a offset conservato il rilascio sarebbe caduto fuori dal canvas (esec. 1: `grab-failed`), quindi ora si mira il punto medio fra contatto e bersaglio da 3,8 m. Esec. 2: rifiuto atteso `wall-collision`, penetrazione 33,62 mm.
- Nelle note degli arresti a click è stato aggiunto il messaggio dell'app.


## Analisi originale (prima delle correzioni, storico)

(Sezione scritta a mano in `ANALISI.md`; `scenario.mjs` la accoda al report generato dal kit a ogni esecuzione.
Numeri riferiti alla terza esecuzione completa: 147 azioni, 138 riuscite, 9 rifiuti, 0 errori console/rete, 595 s.)

### Parete e fonti

- Prua convessa a tre facce x due bande (cambio pendenza a 1,70 m, sommita a 3,70 m), ingombro 4,30 x 3,70 x 2,20 m, 39 facce / 112 triangoli.
  Frontale F strapiombante 15° (bassa) e 25° (alta); laterale sinistra L arretrata di 45° in pianta, -6° (appoggiata) sotto e +12° sopra;
  laterale destra R arretrata di 35°, strapiombo 28° su entrambe le bande. Gli spigoli L|F e F|R combaciano esattamente (pannelli a vertici espliciti)
  e risultano inclinati lateralmente, come in una prua reale con facce di pendenza diversa.
- Volumi: CUNEO (wedge 80x90x35 cm, in basso sulla frontale), DOME (semisfera sfaccettata 8x3, diametro 1 m, sporgenza 34 cm, banda alta della frontale),
  BOX (80x55x28 cm sulla laterale destra, a cavallo dello spigolo F|R).
- Fonti web (2 ricerche, usate solo per verificare la plausibilita delle proporzioni, la parete non e stata rifatta):
  - altezza dei blocchi da gara fino a 4,5 m: https://en.wikipedia.org/wiki/Competition_climbing ; requisiti IFSC (4-5 profili diversi, macro e volumi): https://images.ifsc-climbing.org/ifsc/image/private/t_q_good/prd/zyoowsp9iiywlszflw99.pdf
  - altezza minima consigliata 3 m per sale boulder e inclinazioni 15°-60° dei pannelli da allenamento (Walltopia): https://walltopia.com/products/training-boards ; strapiombi fissi 25°/40° (MoonBoard) citati in https://www.climbingbusinessjournal.com/prefabricated-climbing-walls-for-training-boards/
  - Le ricerche non hanno restituito misure normate per volumi/macro: le dimensioni (volumi 80-100 cm, macro 36-53 cm) sono valori d'uso comune non verificati su fonte.

### Cosa si vede negli screenshot

- Appoggio: nei profili (`15`, `17`, `19`, `21`, `23`, `25`) le prese poggiano col retro sulla superficie, senza affondare ne restare sospese, anche su mensola del cuneo,
  faccette della semisfera, fianchi del box (compreso `BOX/2` con normale rivolta all'indietro) e strapiombo a 28°. Errore di posizione e di normale all'aggancio: 0 mm / 0° su 23 agganci.
- "Alto" della presa: coerente (0°) sulla frontale e sulle facce verticali; ruotato senza che l'utente lo chieda sulle facce insieme girate in pianta e inclinate:
  L/0 +2,5°, L/1 -5°, R e BOX/0 +9°, DOME/0 -6,3°, DOME/12 -12,6°, BOX/3 (mensola) -21,5°. Dopo un drag F/1→DOME/11 -9,8°, dopo L→F→L/1 -4,8°. Mai capovolta.
- Popup: sempre dentro lo schermo (viene riallineato al bordo), anche col macro a 0,5 m (`30`).
- Frecce di spostamento: col macro a 1,4 m e col piede a 0,6 m sono raggiungibili ma la freccia "su" copre il 43% del pulsante `Sgancia` (`27`, `44`);
  col macro a 0,5 m tutte e quattro sono fuori schermo (`31`). Le maniglie di rotazione restano al centro e utilizzabili (`32`).
- JPG (`guida-frontale.jpg`, `guida-tre-quarti-*.jpg`, 2560x1630): leggibili, senza overlay; i piedi da 2 cm sono pochi pixel e quasi invisibili.

### Classificazione dei 9 rifiuti

| # | Azione | Motivo | Classe |
|---|---|---|---|
| 7 | Utilizza di Hold1 gia in scena | not-in-catalog | (a) corretto (una istanza per modello) |
| 10 | Aggancio macro Hold2 a 5 cm dentro il fianco del cuneo | wall-collision (penetrazione 28,4 mm, tolleranza 5) | (a) corretto; il secondo click nella stessa modalita su un punto libero riesce |
| 95 | Macro Hold2 a passi da 1 cm verso il cuneo: 7/18 passi, 77 mm | path-unresolved | arresto corretto (a), messaggio sbagliato (c, D8) |
| 98 | Drag libero del macro Hold3 sopra il box | wall-collision (34,8 mm) | (a) corretto, posa invariata |
| 102 | Click freccia verso lo spigolo convesso L\|F: 14/20 passi | surface-gap | (c) limite, D6 |
| 111 | Click freccia fra faccette della semisfera: 12/25 passi | normal-limit | (c) limite, D6 |
| 118 | Drag del piede sopra il listello | hold-collision (8,4 mm, tolleranza 1) | (a) corretto |
| 120 | Piede a click contro il listello: 2/8 passi | hold-collision | (a) corretto, messaggio corretto |
| 138 | Click sulla posizione di Hold15 nascosta dietro la prua | selected-through-wall | (c) difetto, D1 |

Errori di scenario corretti durante la ripresa (classe b): nella prima esecuzione il macro Hold2 era a fianco del cuneo (scendeva 18/18 passi senza toccarlo:
la frontale e un parallelogramma inclinato) e l'inquadratura per la presa nascosta la lasciava fuori schermo; nella seconda il drag di freccia oltre lo spigolo finiva sul macro spostato.

### Difetti e limiti di usabilita dell'app (classe c)

| Id | Gravita | Cosa succede | Repro minimo | Evidenza | Causa nel codice |
|---|---|---|---|---|---|
| D1 | Alta | Una presa nascosta dietro la parete viene selezionata cliccando sulla parete che la copre | Presa su L/0, vista da destra (faccia L non visibile), click sul punto dello schermo dove si proietta | azione 138: `selected: Hold15, occludedByWall: true, viewAngleDeg: 104`; `54-selezione-presa-nascosta.png` (popup sopra la frontale) | `scene/wallScene.ts:809-813`: il raycast del click interseca solo gli oggetti presa, la parete non fa da occlusore |
| D2 | Alta | Nel drag libero la presa salta con l'origine sotto il cursore: afferrando un macro dal bordo lo scarto e pari alla distanza di presa | `Sposta` su macro, premere a 22 cm dal centro e muovere di 7 px | azione 86: presa a 225 mm dal centro, dopo 7 px shadow a 235 mm; cursore 58 mm, presa 279 mm (`28-drag-macro-dal-bordo-inizio.png`) | `scene/wallScene.ts:1136` (`target = point`) e `:1142`: il candidato e il punto sotto il cursore, nessun offset di presa viene memorizzato |
| D3 | Media | `Utilizza` con camera vicina alla parete: la presa nasce fuori vista, nessun popup, solo il testo "HoldN aggiunta alla scena" | Zoomare a ~2 m da un pannello, `Utilizza` | 19 volte su 21; `05-utilizza-presa-fuori-vista.png` | `scene/wallScene.ts:1514`: spawn fisso a punto frontale + 2 m, indipendente dalla camera; `interaction/holdOverlay.ts:120`: popup solo se la presa e nello schermo |
| D4 | Media | Frecce di spostamento fuori schermo quando la presa riempie la vista (macro da vicino) | Macro, camera a 0,5 m, `Sposta` | overlay: `up@1053,-226 left@-202,439 right@2308,439 down@1053,1104`; `31-frecce-macro-0m5.png` | `interaction/holdOverlay.ts:274-281` + `style.css:56-59`: frecce poste fuori dal bounding box a schermo, senza limite alla viewport (il popup invece e limitato, `holdOverlay.ts:128-129`) |
| D5 | Media | La freccia "su" si sovrappone al popup e copre il 43% di `Sgancia` (8% di `Ruota`), con qualunque presa | `Sposta` su una presa qualsiasi | overlay macro 1,4 m e piede 0,6 m; `27-frecce-macro-1m4.png`, `44-frecce-piede-0m6.png` | `interaction/holdOverlay.ts:129` (popup a `top - altezza - 8`) e `style.css:56` (freccia su a `top - 2.5rem`): stessa fascia sopra la presa |
| D6 | Media | I click freccia non superano ne uno spigolo convesso ne il cambio di faccetta di un volume; drag di freccia e drag libero invece si | Presa a 14 cm dallo spigolo L\|F, click destra; piede su DOME/9, click sinistra | azione 102 `surface-gap` "Cambio di superficie raggiunto" dopo 140 mm; azione 111 `normal-limit` "Cambio di inclinazione raggiunto" dopo 120 mm; `lastPoseDiagnostic.blocker: null` | `scene/wallScene.ts:1006-1010` (raggio di 4 cm lungo la normale corrente, scarto > 5 mm) e `:1013` (normale oltre 5° da quella di aggancio) |
| D7 | Bassa | "Alto" della presa ruotato fino a 21,5° su facce girate e inclinate, senza indicazione del valore | Aggancio su BOX/3, R/1, faccette laterali della semisfera | valori nella sezione precedente | `physics/snapMath.ts:47-52`: rotazione minima da +Z alla normale, non allineata alla verticale del mondo |
| D8 | Bassa | Macro fermato dal volume a passi: messaggio "impossibile verificare un tratto del percorso" invece di "arrestato al contatto con la parete" | Macro sopra il cuneo, click giu ripetuti | azione 95: `path-unresolved`, `lastPoseDiagnostic {blocker: null, penetrationMm: 5, toleranceMm: 5}`; 77 mm percorsi contro ~69 mm liberi stimati | `physics/physicsWorld.ts:376-377` (al limite di tolleranza `unresolved = true`) + `scene/wallScene.ts:1446` |
| D9 | Bassa | Drag di freccia oltre lo spigolo: spostamento non proporzionale ai pixel | Presa sullo spigolo L\|F, drag freccia destra | 60 px → 150 mm (questa esecuzione), 170 px → 448 mm (prima esecuzione) | `scene/wallScene.ts:1130-1138`: il punto a schermo viene proiettato sulla faccia vista di scorcio |

### Usabilita dal punto di vista del tracciatore

- Funziona bene: aggancio preciso su ogni faccia, anche strette o rivolte all'indietro; rifiuti con messaggio chiaro e posa invariata; secondo click nella stessa modalita `Aggancia`;
  `Sgancia` lascia la presa 50 cm davanti al punto dov'era (`51-dopo-sgancia.png`); Escape a meta drag annulla senza residui; selezione con un click di un piede da 2 cm a 6,4 m (3,5 px);
  rotazione a click (1°) e drag; rimuovi e riusa.
- Faticoso: lavorando da vicino, a ogni `Utilizza` bisogna allontanarsi per ritrovare la presa (D3); coi macro il posizionamento fine col drag libero non e possibile senza salto (D2)
  e da vicino restano solo le maniglie di rotazione (D4); sui volumi sfaccettati i click da 1 cm sono confinati alla faccetta (D6).
- `Dettagli` mostra solo l'anteprima 3D, senza dimensioni della presa (`33-dettagli-macro.png`, `46-dettagli-piede.png`).

### Limiti del kit incontrati (aggirati nello scenario, kit non modificato)

- `attachAt`/`selectHold` falliscono con `menu-hidden` / `select-failed` se la presa libera non e nell'inquadratura (conseguenza di D3): lo scenario usa un wrapper `use()` che torna a una vista d'insieme.
- `attachAt(..., { escapeOnFail: true })` deseleziona la presa rifiutata, e il tentativo successivo fallisce con `select-failed` se e fuori vista: usato `escapeOnFail: false` e un secondo click manuale.
- `face.at(u, v)` su pannelli a parallelogramma inclinato: `u` non corrisponde a una x costante (fonte dell'errore di scenario su Hold2).
- La tabella "Motivi di rifiuto" del report ha intestazioni di colonna ereditate (Successi 0/1).

### Riaprire la parete a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-4-prua-macro --frontend 5194 --backend 5094
# poi aprire http://127.0.0.1:5194  (Ctrl+C per fermare)
```

Rieseguire lo scenario da zero: `node .\wall-4-prua-macro\scenario.mjs` (circa 10 minuti).
