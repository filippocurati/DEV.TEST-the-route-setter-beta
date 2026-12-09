## Analisi

(Sezione scritta a mano dopo aver guardato gli screenshot; `scenario.mjs` la riaccoda a `REPORT.md` a ogni esecuzione.)

### Riaprire la parete a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-3-diedro-tetto --frontend 5193 --backend 5093
# poi aprire http://127.0.0.1:5193   (Ctrl+C per fermare)
# rieseguire lo scenario:  node .\wall-3-diedro-tetto\scenario.mjs
```

### Parete

Definita in `wall-def.mjs` con soli `panels` a vertici espliciti (giunzioni esatte), ingombro 3,31 x 3,32 x 1,57 m, 16 facce, 53 triangoli:

- `SX` faccia sinistra del diedro: larga 2,40 m, alta 2,63 m, strapiombo 3,4 gradi.
- `DX` faccia destra: larga 1,90 m, alta 2,51 m, strapiombo 2,9 gradi. Angolo interno fra le due facce 100,1 gradi; lo spigolo interno avanza di 18 cm in 2,5 m.
- `TETTO` triangolare fra le due facce: strapiombo 85 gradi (sale di 5 gradi verso l'esterno), profondita massima circa 1,4 m, quota 2,5-2,6 m.
- `LABBRO` fascia verticale finale 3,31 x 0,70 m.
- Volumi: `VSPIG` piramide 0,8 x 0,9 x 0,3 m su SX a ~13 cm dallo spigolo interno; `VSOTTO` prisma 0,9 x 0,6 x 0,28 m su DX sotto il margine del tetto (mensola sopra, rovescio sotto, due testate triangolari); `VTETTO` piramide 0,6 x 0,6 x 0,22 m appesa al tetto.

Fonti per le proporzioni (2 ricerche web, nessuna con quote normative; i valori sono quindi una scelta plausibile, non una misura):
- tetto "quasi orizzontale" come angolo piu ripido di una sala: https://boulderingproject.com/blog/bouldering-walls-explained/
- profondita del tetto di circa 4 ft (1,2 m) riportata da un costruttore di home wall: https://www.mountainproject.com/forum/message/106901819
- volumi come grandi prismi/piramidi avvitati al pannello come una presa: https://blog.movementgyms.com/volumes-the-new-dimensions-of-indoor-climbing

### Sonda "simmetrico" (ipotesi NON confermata)

L'agente precedente sospettava che un diedro perfettamente simmetrico (spigolo interno esattamente sul centro X del bounding box) facesse fallire l'avvio, perche l'app cerca il "punto frontale" con un raggio lungo -Z dal centro (`wallScene.ts:1852-1865`) e il raggio cade sullo spigolo condiviso dai due pannelli. Rieseguita la sonda (diedro 50/50, facce da 2,10 m, senza volumi): avvio riuscito in 2,3 s, `wallFrontReference = [0, 1.659, 0.119]` (cioe esattamente sullo spigolo interno), nessun errore console. **Non e un difetto.** Sonda e cartella rimosse.

### Esito dell'esecuzione

Tre esecuzioni complete (126, 129 e 129 azioni; l'ultima dura 10 min 56 s). Le prime due hanno fatto emergere solo errori di scenario (tipo b), corretti:
- due mire "tetto dal basso" fallivano con `target-occluded` perche il centro del tetto e coperto dalla piramide `VTETTO`: ora si mira un punto 30 cm sotto il tetto;
- il drag pannello->volume finiva su `VSOTTO/1` a 136 mm dal bersaglio: la presa era fuori inquadratura, il kit (`select`) ha re-inquadrato da solo e il bersaglio sulla testata `VSOTTO/2` e finito di taglio. Ora la vista contiene presa e bersaglio: errore di posizione 0 mm.

Nell'ultima esecuzione tutti gli esiti KO sono rifiuti attesi; 0 errori console/rete; collider 20/20 `Ready` (nessun `colliderFailureReason`).

| Rifiuto | Dove | Classificazione |
|---|---|---|
| `hold-collision` x2 (aggancio) | svaso Hold18 sopra e a 8 cm dalla maniglia Hold1, penetrazione 63 mm, shadow rossa | (a) corretto |
| `wall-collision` (aggancio) | macro Hold7 a 17 cm dallo spigolo interno, penetrazione 38 mm nell'altra faccia | (a) corretto |
| `hold-collision` (drag libero) | piede Hold14 rilasciato sopra Hold1, ritorno al punto di partenza con scarto 0,00 mm | (a) corretto |
| `path-unresolved` x3 (click freccia) | macro verso lo spigolo (30 passi su 40, si ferma a 27 cm), tacca verso lo spigolo (23 su 35), maniglia sul tetto contro la piramide (0 su 4, avanza 8 mm) | arresto corretto, **motivo/messaggio sbagliati: difetto D1** |
| `not-in-catalog` | secondo `Utilizza` di Hold1 gia in scena | (a) scelta confermata (una istanza per modello) |

### Difetti e limiti dell'applicazione (tipo c)

**D1 - Media. L'arresto a click contro l'altra faccia del diedro o contro un volume viene comunicato come "impossibile verificare un tratto del percorso".**
- Repro minimo: agganciare una presa su `DX` a ~30 cm dallo spigolo interno, `Sposta`, cliccare la freccia verso lo spigolo finche si ferma. Stesso esito con la macro su `SX` e con una maniglia sul tetto accanto alla piramide.
- Evidenza: 3 casi su 3. `lastActionResult = { status: 'blocked', reason: 'path-unresolved', message: 'Movimento arrestato: impossibile verificare un tratto del percorso.' }`, `lastPoseDiagnostic = { blocker: null, penetrationMm: 5, toleranceMm: 5, uncertain: false }`. Screenshot `20-macro-contro-spigolo`, `21-tacca-allo-spigolo`, `27-tetto-ruota-click`.
- La presa si ferma nel punto giusto (penetrazione pari alla tolleranza parete di 5 mm): e sbagliato solo cio che l'app dice. Il tracciatore legge un messaggio da errore interno invece di "contatto con la parete", mentre lo stesso ostacolo in aggancio dice correttamente "Collisione con la parete".
- Causa probabile: `physicsWorld.ts:376-377`, la bisezione termina esattamente sul bordo della tolleranza e restituisce `unresolved: contact.margin >= -CONTACT_NUMERICAL_EPSILON`, vero proprio nel caso normale di contatto al limite; `wallScene.ts:1446` trasforma poi `unresolved` (o `blocker` nullo) in `path-unresolved`. Non verificato con un test unitario.

**D2 - Media. Sulle superfici rivolte verso il basso il "sopra" della presa dipende dall'orientamento della faccia rispetto all'asse Z del mondo, non dalla superficie.**
- Repro: agganciare due prese sulle facce opposte della piramide del tetto: `VTETTO/1` (rivolta al labbro) e `VTETTO/3` (rivolta allo spigolo interno).
- Evidenza (nota "Orientamento" del report): su `VTETTO/1` il +Y della presa sta a 10 gradi dalla direzione "in salita lungo la faccia"; su `VTETTO/3` a 132 gradi, cioe la presa nasce quasi capovolta. Sul tetto il "sopra" punta sempre verso +Z (verso il labbro), sulle due facce del diedro entro 1-2 gradi dalla verticale (coerente), sul rovescio e sulla mensola del prisma a 17-20 gradi.
- Causa: `snapMath.ts:48-53` (`orientationFromNormal`) usa `setFromUnitVectors(+Z, normale)`, la rotazione minima da +Z: non esiste un riferimento "alto" proiettato sulla superficie, quindi su normali con componente Z negativa o quasi verticali il risultato ruota liberamente.
- Effetto pratico: su tetti e volumi il tracciatore deve quasi sempre ruotare dopo l'aggancio; a click servono 1 grado per click (`holdCommands.ts:11`), quindi per 90-180 gradi resta solo il drag di rotazione (funziona, anche sul tetto: -90 gradi applicati esatti).

**D3 - Bassa/Media. La freccia "su" di `Sposta` copre il pulsante `Sgancia` del popup.**
- Repro: selezionare qualsiasi presa agganciata e premere `Sposta`.
- Evidenza: screenshot `20-macro-contro-spigolo`, `22-drag-freccia-oltre-spigolo`, `25-drag-pannello-volume`, `27-tetto-ruota-click`, `44-piede-lontano-frecce`: il cerchio della freccia sta sopra `Sgancia` con prese piccole, medie e col macro.
- Causa: il popup e posizionato a `top - altezza - 8 px` sopra il riquadro della presa (`holdOverlay.ts:129`), la freccia "su" a `-(mezza altezza) - 2.5rem` (`style.css:56`), cioe nella stessa fascia verticale e centrata come il popup.
- Rischio: click sulla freccia che cade su `Sgancia` o viceversa; `Sgancia` resta raggiungibile solo sui bordi.

**D4 - Bassa (limite). Il drag della freccia non resta sulla superficie di partenza.**
- Repro: tacca su `DX` vicino allo spigolo, `Sposta`, trascinare la freccia sinistra di 170 px oltre lo spigolo.
- Evidenza: `committed`, la presa si sposta di 511 mm e finisce sulla faccia superiore della piramide `VSPIG` (normale [0.495, 0.504, 0.707]), ruotata di 25 gradi rispetto all'alto; il click sulla stessa freccia invece si ferma allo spigolo.
- Causa: `wallScene.ts:1130-1138`, il drag della freccia proietta il puntatore sull'asse dello schermo e lancia un raggio dalla camera: atterra sulla prima superficie sotto il cursore. Il click (`wallScene.ts:1013`) rifiuta invece ogni cambio di inclinazione oltre 5 gradi. Due gesti sulla stessa maniglia con regole diverse. Utile per cambiare faccia, ma il tracciatore non lo puo prevedere; l'esito si vede solo dalla shadow gialla.

**D5 - Bassa (limite). Una presa trascinata su un'altra faccia arriva con un orientamento diverso da una presa agganciata li direttamente.**
- Evidenza: listello Hold9 trascinato da `DX` al tetto: twist 40,6 gradi, 35 gradi dal "verso il labbro"; una maniglia agganciata sullo stesso tetto: 5 gradi. Attraverso lo spigolo interno lo scarto e piccolo (3 gradi).
- Causa: `wallScene.ts:1145` trasporta l'orientamento con la rotazione minima fra le due normali (il listello resta parallelo allo spigolo di giunzione, comportamento geometricamente sensato), mentre l'aggancio riparte da `orientationFromNormal`. Non e un errore, ma il valore di twist non e confrontabile fra prese.

### Cosa funziona bene

- Appoggio: in tutti i 27 rilievi il retro della presa coincide con la normale della superficie (scarto massimo 0,01 gradi) e il contatto sta sul punto richiesto (errore 0 mm nei drag riusciti). Negli screenshot controllati (`30-profilo-Hold1`, `36-profilo-Hold11`, `38-profilo-Hold10`, viste d'insieme e JPG) nessuna presa appare affondata o sospesa: il corno pende dal tetto con la base appoggiata, la presa piatta da 5 mm resta visibile sul labbro. I profili sul tetto presi di taglio sono poco leggibili (vedi Kit), quindi li' il giudizio si basa soprattutto sui valori numerici.
- Collisioni: sovrapposizione fra prese e macro contro l'altra faccia del diedro rifiutate con messaggio chiaro e shadow rossa; dopo la separazione (macro a 58 cm dallo spigolo, svaso sulla mensola del prisma) l'aggancio riesce.
- Drag libero attraverso lo spigolo interno, da parete a tetto e da pannello a testata del volume: tutti applicati al primo tentativo.
- `Sgancia`: la presa libera finisce 50 cm davanti al punto di contatto lungo la normale (`wallScene.ts:970-972`): dal tetto scende a quota 2,05 m, nel diedro resta a quota 0,57 m. In entrambi i casi era visibile senza muovere la camera e il riaggancio e riuscito (tetto -> labbro, diedro -> DX).
- `Escape` durante il targeting lascia la presa libera in scena; `Escape` a meta drag della freccia: posa invariata (0 mm), modalita `idle`, orbita riattivata.
- `Rimuovi` e riuso, `Dettagli` (macro, presa a due corpi, piede), export.
- JPG: 2560 x 1630, senza popup ne maniglie, leggibili sia frontale sia dal basso; il tetto dal basso mostra bene piramide, corno, listello e labbro.

### Usabilita dal punto di vista del tracciatore

- Piedi da 3 cm: a 3 m sono un punto di 4-5 px (`43`, `44`); selezione e frecce funzionano perche le maniglie hanno dimensione fissa, ma la presa sparisce fra le quattro frecce e nel JPG d'insieme i piedi sono quasi invisibili.
- Col macro le frecce stanno a 40 cm l'una dall'altra sullo schermo, comunque utilizzabili.
- Passo di 1 cm e 1 grado per click: preciso ma lento; per avvicinare una presa di 30 cm servono 30 click.
- Lo zoom verso l'interno del diedro si ferma a 2,2 m dal target quando il target dell'orbita e rimasto lontano: per lavorare da vicino nell'angolo bisogna prima spostare il target (pan), cosa non evidente.
- Guardare il tetto dal basso richiede di portare la camera quasi sotto il pavimento; funziona, ma la vista iniziale dell'app mostra il tetto solo di scorcio.
- Le anteprime grandi nel catalogo (macro, piatta, corno) escono dal riquadro della card (`13`).

### Kit

- `user-sim.mjs` `select()` (righe 304-307): se la presa non e inquadrata sposta la camera di propria iniziativa, e l'azione successiva (`moveDragFree` verso un punto mondo) usa la nuova vista senza controllare che il bersaglio sia visibile o coperto. Aggirato nello scenario inquadrando presa e bersaglio insieme. Sarebbe utile che `moveDragFree` restituisse `target-occluded` come fa `attachAt`.
- `face.at(0.5, 0.5)` di un pannello puo cadere sotto un volume: `aimAt` risponde `target-occluded` (corretto), ma non c'e un modo diretto per chiedere "un punto libero della faccia".
- `orbit(0, polare)` per i profili delle prese sul tetto porta la camera dentro il volume vicino (`34-profilo-Hold16`): vista inutilizzabile, non e un problema dell'app.
