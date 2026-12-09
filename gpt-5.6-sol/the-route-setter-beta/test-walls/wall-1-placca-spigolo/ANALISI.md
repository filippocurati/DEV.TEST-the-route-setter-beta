## Esito dopo le correzioni (2026-12-09)

Riesecuzione di `scenario.mjs` contro l'app con le correzioni `DEC-030`/`DEC-031` (backend `api-publish-2`, 4 pareti in parallelo come nella prima tornata). Due esecuzioni complete: la prima con il kit adeguato, la seconda (quella di `REPORT.md`, `results.json`, `screenshots/`) dopo due ritocchi del kit nei soli rami di errore (`select`, `moveDragFree`). I risultati precedenti sono in `results-prima.json`, `REPORT-prima.md`, `screenshots-prima/`.

### Numeri prima/dopo

| | Prima | Dopo (esec. 1) | Dopo (esec. 2, riferimento) |
|---|---|---|---|
| Azioni | 147 | 151 | 151 |
| Riuscite | 135 | 135 | 135 |
| Esiti KO | 12 | 16 | 16 |
| Rifiuti per motivo | hold-collision 8, no-surface 2, normal-limit 1, not-in-catalog 1 | hold-collision 12, no-surface 2, normal-limit 1, not-in-catalog 1 | hold-collision 12, no-surface 2, normal-limit 1, not-in-catalog 1 |
| Errori console/rete | 0 | 0 | 0 |
| Durata totale | 452 s | 654 s | 560 s |
| `Utilizza` riusciti / con presa in vista e popup visibile | 21 / non misurato | 21 / 21 | 21 / 21 |

Le 4 azioni in più sono la nuova misura del contatto coincidente (5 `Aggancia` sullo stesso pixel con la camera ferma, più 1 riaggancio della jug e 1 sgancio) al posto dei 2 click e del recupero della presa inglobata, che non servono più. Tutti i 16 KO sono rifiuti attesi o arresti al bordo. La parete è più lenta di prima (+108 s nell'esecuzione 2): `attach` 209 s contro 170 s (35 agganci contro 29), `focus` 115 s contro 96 s. Qui la ricerca della presa appena inserita non pesava nemmeno prima (0 azioni di ricerca). Il motivo del rallentamento non è stato isolato.

### Difetti della prima analisi

| Id | Difetto | Stato | Evidenza (esecuzione 2) |
|---|---|---|---|
| D1 | Sovrapposizione accettata con contatto coincidente | **RISOLTO** | Drag del piede sullo stesso punto della jug: 3 rifiuti su 3 `hold-collision` (#108, #110, #112; la candidata dista 0,000 / 0,193 / 0,366 mm dal contatto della jug, penetrazione 14,62 mm). `Aggancia` sullo stesso pixel con la camera ferma: 5 rifiuti su 5 (#116–#120). Contatti identici bit per bit al 1° tentativo (0,000 µm), a 0,056 µm nei successivi; penetrazione 14,07–14,62 mm. Prima: accettato 1 volta su 3 nello scenario e 4 su 6 nella prova dedicata. Nelle due esecuzioni: 16 tentativi su 16 rifiutati. Non compaiono più i KO "presa inglobata" (#113, #114 di prima). |
| L1 | Nessun controllo di appoggio oltre bordi/pavimento/spigolo | **LIMITE NOTO NON AFFRONTATO**, invariato | Listello a click fino a y=3,898 su bordo 3,9 (`32-listello-bordo-alto`: metà presa nel vuoto); piede a y=0,000; pinza sull'angolo libero `committed` in [1,647, 0,018, -1,444]; piede a 7 mm dal bordo sinistro `applied`. |
| L2 | I click non attraversano spigoli e raccordi | **LIMITE NOTO**, messaggio migliorato (PARZIALE) | #87 `normal-limit` dopo 16/25 click, ora con il messaggio "Cambio di inclinazione raggiunto: per passare su un'altra faccia usa il trascinamento.". Il drag libero attraversa sempre (spigolo, pannello→volume, volume→pannello: tutti `committed`). |
| L3 | La freccia "su" copre il 43% di `Sgancia` | **RISOLTO** | Misura DOM in 6 stati (piede in idle/Sposta/Ruota, macro in Ruota/Sposta, pinza in Sposta): sovrapposizioni "nessuna", nessun centro di pulsante coperto, nessun elemento fuori dal canvas. Visivo: `24-frecce-piede`, `30-frecce-macro` (popup in una fascia separata sopra la freccia ↑). |
| — | Zoom minimo 0,195 m (5% della parete) | **RISOLTO** (correzione 8) | `focusHold` a 0,05 m: distanza camera-target 0,050 m. |
| — | Prese di 2–4 cm poco visibili nel JPG | **LIMITE NOTO NON AFFRONTATO**, invariato | `guida-fronte.jpg`: i piedi in basso sono punti di circa 10 px su 2560. |

### Verifica visiva (screenshot aperti)

- `30-frecce-macro`: popup sopra la freccia ↑, frecce attorno al macro, nessuna sovrapposizione.
- `32-listello-bordo-alto`: il listello sporge oltre il bordo alto (L1 confermato).
- `guida-fronte.jpg`: prese appoggiate, nessun overlay, piedi minuscoli.

### Modifiche allo scenario

- Drag coincidente: dopo ogni tentativo una nota con la distanza fra il contatto della jug e la posa candidata e con la penetrazione misurata. Con il drag a offset conservato "stesso pixel" non garantisce più contatti identici bit per bit.
- Nuovo blocco "contatto coincidente bit per bit": jug agganciata su T0, poi 5 `Aggancia` del piede sullo stesso pixel con `aim: false`.
- Zoom massimo richiesto 0,05 m invece di 0,15 m.

### Non coperto

Questa parete non misura l'orientamento all'aggancio né la selezione attraverso la parete (sono misurati sulle pareti 2, 3 e 4).


## Analisi originale (prima delle correzioni, storico)

File accodato automaticamente a `REPORT.md` da `scenario.mjs` a ogni esecuzione. Le righe citate (`#n`) sono quelle della tabella "Azioni" dell'esecuzione del 2026-12-09 14:19–14:27 UTC (147 azioni, 135 riuscite, 0 errori console/rete, 452 s).

### Riaprire la parete a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-1-placca-spigolo --frontend 5191 --backend 5091
# poi aprire http://127.0.0.1:5191  (Ctrl+C per fermare)
# rieseguire lo scenario:  node .\wall-1-placca-spigolo\scenario.mjs
```

### Parete e fonti

- 4 pannelli espliciti: `PLACCA-BASSA` (appoggiata 10°, 2,2 m al piede, 0–2,3 m), `PLACCA-ALTA` (appoggiata 4°, 2,3–3,9 m), `VERT-BASSO` (verticale, 1,9 m, ruotato di 50° in pianta = spigolo convesso), `VERT-ALTO` (strapiombo 5°). Ingombro 3,53 × 3,90 × 1,52 m, 63 triangoli.
- 3 volumi: `PIR` piramide 0,9 × 0,9 × 0,3 m ruotata 15° sulla placca bassa; `PRI` prisma 0,7 × 1,1 × 0,3 m sul verticale basso (facce laterali, "tetto" orizzontale e faccia inferiore); `TRI` piramide triangolare da 1 m sulla placca alta.
- Fonti (2 ricerche web, 2026-12-09): EN 12572-2 (altezza massima dei muri boulder 4,5 m, 4,0 m se si può stare in piedi in cima: la parete da 3,9 m rientra) — https://standards.iteh.ai/catalog/standards/cen/f7c22aae-f66b-42f4-b12e-1ead2f70378f/en-12572-2-2008 ; moduli basati sul foglio di compensato 4×8 ft = 1,22 × 2,44 m (larghezze 2,2 m e 1,9 m ≈ 1,5–2 fogli) — https://www.rei.com/learn/expert-advice/build-home-climbing-wall.html . Le ricerche NON hanno restituito fonti per l'inclinazione delle placche (5–10°) né per le dimensioni dei volumi: sono valori di esperienza; il riferimento "Nicros Large Pyramid 36×36×12 in" nel commento dello scenario viene dall'agente precedente e non è stato verificato.

### Esito visivo (screenshot aperti)

- `14-profilo-Hold6`, `16-profilo-Hold10`, `18-profilo-Hold7`, `20-profilo-Hold11`, `22-profilo-Hold13`, `59-riuso-sotto-prisma`: le prese appoggiano col retro sulla superficie, non affondate né sospese né capovolte, anche su facce di volume laterali (normale quasi a 90° dal fronte), sul "tetto" orizzontale e sulla faccia inferiore del prisma. La presa `flat` da 4 mm e la `dual` (2 nodi, scala 0,001) si comportano come le altre.
- `09-vie-complete`, `guida-fronte.jpg`, `guida-destra.jpg` (2560 × 1630): JPG leggibili, senza popup/maniglie; i piedi da 3 cm nella vista d'insieme sono ~6 px (visibili solo sapendo dove guardare).
- `24-frecce-piede`, `30-frecce-macro`, `38-angolo-parete`: frecce e popup utilizzabili sia col piede da 2,8 cm sia col macro da 50 cm; la freccia ↑ si sovrappone sempre al pulsante "Sgancia" (vedi L3).
- Collider: 20/20 `Ready` (generatorVersion 2), nessun `colliderFailureReason`.

### Classificazione dei 12 KO

| # | Azione | Motivo | Classe |
|---|---|---|---|
| 69 | 30 click ↓ del piede verso il pavimento | `no-surface` dopo 25 | (a) arresto corretto al bordo; ma vedi L1 (il centro arriva a y=0,000) |
| 84 | 15 click ↑ del listello verso il bordo alto | `no-surface` dopo 11 | (a) + L1 (contatto a y=3,898 su bordo 3,9) |
| 87 | 25 click → della pinza verso lo spigolo | `normal-limit` dopo 16 | (a) per progetto + L2 |
| 101, 102 | aggancio del piede sopra la jug (1,5 cm dal centro; ~0,01 mm dal centro) | `hold-collision`, penetrazione 14,1 / 14,6 mm | (a) rifiuto atteso |
| 104 | drag del piede sopra la jug | `hold-collision` | (a) rifiuto atteso |
| 105 | 8 click ← verso la jug | `hold-collision` dopo 3 (39 mm) | (a) arresto al contatto |
| 108, 110 | drag del piede sullo stesso punto della jug (tentativi 1 e 2) | `hold-collision`, 14,6 mm | (a) rifiuto atteso |
| 112 | idem, tentativo 3 | **accettato** (`committed`) | (c) D1 |
| 113, 114 | click ← / → del piede inglobato | `hold-collision`, 0 mm | (c) conseguenza di D1 |
| 128 | `Utilizza` di Hold1 già in scena | `not-in-catalog` (kit) | (a) una sola istanza per modello: scelta confermata |

Errori di scenario/kit (b) trovati nelle due esecuzioni precedenti e corretti: mira su un punto coperto dal volume `PIR`, mira sul filo dello spigolo (auto-occlusione), drag verso l'angolo con bersaglio fuori inquadratura, selezione di un piede con la camera rimasta in vista dall'alto. Vedi "Bug del kit".

### Difetti e limiti dell'applicazione (tipo c)

**D1 — ALTA — Due prese con lo stesso punto di contatto vengono accettate sovrapposte; la presa piccola sparisce dentro la grande e resta bloccata.**
- Repro minimo (senza `Utilizza` in mezzo, camera ferma): agganciare la jug Hold1 e un piede (Hold6 o Hold14) sulla placca; `Sposta` + drag libero della jug su un punto T; `Sposta` + drag libero del piede rilasciando sullo **stesso pixel** T. Esito instabile: accettato 4 volte su 6 in una prova dedicata, al 3° tentativo su 3 in questa esecuzione (#112), 1 volta anche con `Aggancia` (esecuzione precedente, differenza fra i due contatti ~5·10⁻⁹ m). Con 1e-7 m o più di distanza il rifiuto è sempre corretto (penetrazione 14,6 mm).
- Evidenza (#112): `lastActionResult = {"status":"committed","message":"Spostamento applicato."}`; `lastPoseDiagnostic = {"position":[-1.647458438039372,0.9199999799256535,-0.1622207527142736],"blocker":null,"penetrationMeters":0,"colliderHandle":1.5e-323 (jug),"toleranceMeters":0.001}`; contatti Hold6 e Hold1 identici bit per bit. Screenshot `53-sovrapposte-stesso-pixel`: il piede non si vede (è dentro la jug).
- Conseguenze: ogni click di spostamento è bloccato con `hold-collision` e 0 mm (#113, #114: "Movimento arrestato al contatto con un'altra presa"); la rotazione a click invece passa; deselezionata, la presa inglobata non è più selezionabile col click (la jug la copre). Si recupera solo con `Sgancia`/`Rimuovi` finché è selezionata, oppure spostando la jug.
- Causa nel codice: `source/frontend/src/physics/physicsWorld.ts:216-274` (`poseClearance`). Con traslazione relativa nulla (`relative`, riga 236) la query `contactShape` sugli hull normalizzati (righe 237-240) restituisce distanza ≈ 0 invece della penetrazione reale: il diagnostico riporta il collider della jug con `penetrationMeters: 0`, quindi `margin = 0 + 1 mm ≥ 0` e `validatePose` (righe 188-213) dà `valid`. Il controllo di coerenza con `intersectsShape` (righe 243-247) scatta solo se `contactDistance > 2e-6` o `< -2e-6`, quindi una distanza esattamente 0 con intersezione vera non viene né bloccata né marcata `uncertain`. I commit che si fidano di questo esito: `scene/wallScene.ts:918-923` (aggancio) e `1179-1181` (drag). Il blocco successivo viene da `maximumValidPoseFraction` (`physicsWorld.ts:362-380`) che sugli intervalli intermedi misura correttamente la penetrazione. Non ho strumentato Rapier: il meccanismo interno (GJK/EPA degenere con origini coincidenti) è un'ipotesi, i fatti sono distanza 0 riportata e posa accettata.

**L1 — MEDIA — Nessun controllo di appoggio: una presa può sporgere per metà (o quasi tutta) oltre il bordo libero della parete, sotto il pavimento o a cavallo di uno spigolo.**
- Repro: (i) `Sposta` + click ↑ sul listello da 48 cm fino all'arresto: contatto a y=3,898 su bordo 3,9 → metà listello nel vuoto (`32-listello-bordo-alto`). (ii) click ↓ sul piede: contatto a y=0,000. (iii) drag libero della pinza da 26 cm sull'angolo basso destro di `VERT-BASSO`: `committed`, contatto [1,647, 0,018, -1,444], cioè ~11 cm di presa sotto quota 0 e oltre il bordo laterale (`38-angolo-parete`). (iv) aggancio del piede a 7 mm dal bordo sinistro: `applied`. (v) rilascio sul filo dello spigolo e 45 click sul volume `PIR`: presa a cavallo di due facce (`37`, `40`).
- `lastActionResult` sempre `applied`/`committed`, `lastPoseDiagnostic.blocker = null`.
- Causa: la validazione misura solo la compenetrazione (`physicsWorld.ts:188-213`); il click riproietta soltanto il punto centrale con un raggio (`wallScene.ts:1005-1008`), il drag usa il solo punto sotto il puntatore (`1138-1148`, `1179`), l'aggancio la superficie dominante del mirino (`915-918`). Su uno spigolo convesso la parte sporgente è in aria, quindi non c'è collisione da rilevare. Può essere una scelta (prese a sbalzo esistono), ma mezzo listello fuori parete o una presa sotto il pavimento non sono montabili.

**L2 — MEDIA (usabilità) — Le frecce non attraversano spigoli né raccordi fra facce.**
- Repro: `Sposta` + click → sulla pinza Hold4 verso lo spigolo: dopo 16 click `{"status":"blocked","message":"Cambio di inclinazione raggiunto.","reason":"normal-limit"}` col centro a 4 mm dal filo. Stesso arresto fra facce di un volume e fra pannello e volume.
- Causa: `wallScene.ts:1013-1015` (soglia 5° rispetto alla normale d'aggancio) e `1010` (`surface-gap`). Comportamento voluto; il drag libero invece attraversa spigolo, pannello→volume e volume→pannello senza problemi (#88, #96, #99). Il messaggio però non suggerisce di usare il drag, e la presa resta col centro sul filo (vedi L1).

**L3 — BASSA (usabilità) — La freccia ↑ copre il 43% del pulsante "Sgancia" (e l'8% di "Ruota") in modalità Sposta, con qualunque presa.**
- Misurato nel DOM su piede, pinza e macro (note "Overlay" sopra); visibile in `24-frecce-piede`, `30-frecce-macro`. Il centro dei pulsanti resta cliccabile, ma un click impreciso sulla freccia può sganciare la presa.
- Causa: popup posto a `top − altezza − 8 px` (`interaction/holdOverlay.ts:124-129`) e freccia ↑ a `−metà altezza − 2.5rem` dallo stesso bordo (`style.css:56`): occupano la stessa fascia verticale.

### Usabilità dal punto di vista del tracciatore

- Aggancio: 27 agganci riusciti su 27 validi, su tutti i pannelli e su tutte le facce dei volumi (anche tetto e faccia inferiore del prisma), in 2–6 s ciascuno; la shadow gialla aiuta. Gli unici rifiuti sono le sovrapposizioni volute.
- Prese piccole: un piede da 3 cm si seleziona anche dalla vista d'insieme a 6,5 m; lo zoom minimo è 0,195 m (5% della dimensione massima, `wallScene.ts:1975`), sufficiente.
- Spostamento a click: passo 1 cm, preciso ma lento per tratti lunghi (25 click per 25 cm); per cambiare faccia serve il drag libero (L2).
- Rotazione a click e drag: sempre applicate, maniglie mai sovrapposte al popup.
- Escape: durante `Aggancia` la presa resta libera e deselezionata; durante `Sposta` lo spostamento già fatto resta (20 mm): coerente ma non è un "annulla".
- `Sgancia`/riaggancia, `Rimuovi`/riuso, `Dettagli` (piede e macro): tutto regolare.
- Messaggi di esito: compaiono solo come riga piccola nel pannello sinistro, lontano dal punto in cui si sta lavorando.

### Bug / limiti del kit (aggirati nello scenario, kit non modificato)

1. `select()` (e quindi `detach`, `moveStep`, …) non ri-inquadra la presa se la sua proiezione è "in vista" ma la presa è di taglio o coperta: `select-failed`. Aggirato con `focusHold` prima dell'azione.
2. `moveDragFree` ri-inquadra la presa e poi fallisce con `target-offscreen` (dettaglio vuoto) se il bersaglio è lontano; non prova a inquadrare entrambi. Aggirato con un `aimAt` a metà strada da più lontano.
3. `aimAt` su un punto esattamente sul filo di uno spigolo dà `target-occluded` (auto-occlusione con la faccia adiacente). Aggirato sollevando il punto di 3 cm lungo la normale.
4. `report.mjs` conta come KO anche i rifiuti attesi (non esiste il concetto di "atteso") e la tabella "Motivi di rifiuto" ha colonne poco sensate (`0/n`).
