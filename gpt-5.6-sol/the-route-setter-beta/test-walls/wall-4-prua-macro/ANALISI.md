## Analisi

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
