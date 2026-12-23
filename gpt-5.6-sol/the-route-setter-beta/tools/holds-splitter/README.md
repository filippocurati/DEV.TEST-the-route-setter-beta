# Holds Splitter

Strumento locale che divide un modello GLB di fotogrammetria, con molte prese montate su un pannello, in modelli GLB di singole prese per TheRouteSetter. Il piano di sviluppo è in [`PIANO_IMPLEMENTAZIONE.md`](PIANO_IMPLEMENTAZIONE.md).

Stato: **fase 4 (zone grip e lucido)**. In fase 4 si aggiungono la proposta automatica delle zone grip e lucido, gli strumenti per correggerle nel visualizzatore, la loro conservazione in `zones.json` e l'export a due materiali; l'impostazione "prese lucide" si cambia in qualsiasi momento senza rifare l'elaborazione. Riepilogo delle fasi precedenti: **fase 3 (revisione delle prese, ritocco, export)**. Il nucleo C# e il worker Python della fase 1 implementano tutti gli stadi della pipeline per prese a finitura unica (lettura a flusso del GLB, pannello e scala, raster, regioni, estrazione, ricostruzione, export, sessioni, riga di comando). In fase 2 si aggiungono l'API delle sessioni, dell'analisi e delle regioni con un lavoro lungo alla volta, e le schermate Sessioni, Nuova sessione e Identificazione. In fase 3 si aggiungono "conferma e dividi" (estrazione e ricostruzione come lavoro), le schermate Prese (griglia, visualizzatore 3D, ritocchi, correzioni locali con un clic sul modello) ed Esporta, le anteprime senza sfondo generate nel browser e le relative API.
## Struttura

```
HoldsSplitter.sln, global.json, Directory.Build.props
src/HoldsSplitter.Core/        libreria del nucleo (nessuna dipendenza da ASP.NET)
  Glb/                         lettura a flusso del GLB (offset a 64 bit, blocchi), scrittore GLB minimo
  Panel/ Raster/ Imaging/      stima del pannello, raster e superficie, PNG
  Regions/                     regioni, modifiche (unisci, dividi, elimina, aggiungi, annulla), contorni
  Holds/                       estrazione delle prese (raw.ply), elenco e ritocchi (HoldCatalog),
                               riferimento del visualizzatore (HoldViewFrame), tratti di pennello (BrushStrokes:
                               gomma e area della levigatura), impostazioni della levigatura della presa
  Smoothing/                   levigatura della presa (HoldSmoothing) e quadro unico delle levigature (SmoothingPanel)
  Reconstruction/              lanciatore del worker Python e stato automatico
  Zones/                       zone grip e lucido: proposta (Lab, 2-medie), adiacenza e voto di maggioranza,
                               zones.json con l'impronta di recon.ply, materiali dell'export
  Export/                      scrittura e verifica dei GLB Hold<n> (una o due primitive)
  Sessions/                    sessioni su disco e pipeline
  Ply/ Geometry/ Synthetic/    PLY, geometria, generatore del modello sintetico
src/HoldsSplitter.Cli/         riga di comando (eseguibile holds-splitter)
src/HoldsSplitter.Api/         ASP.NET Core, 127.0.0.1:5090; serve anche web/dist
  Endpoints/                   file system, sessioni, analisi e regioni, prese ed export, lavoro corrente
  Jobs/JobManager.cs           un solo lavoro lungo alla volta, avanzamento e annullamento (riusabile in fase 3)
  Sessions/SessionService.cs   risoluzione sicura delle sessioni, controllo "occupato", cache delle regioni
tests/HoldsSplitter.Core.Tests/
tests/HoldsSplitter.Api.Tests/
tests/default.runsettings      esclude il test di collegamento; tests/link.runsettings lo esegue
tests/shared/                  dati condivisi C# ↔ TypeScript (parità della levigatura della presa)
worker/holds_worker/           pacchetto Python della ricostruzione (§6.8)
worker/tests/                  test pytest del worker
worker/requirements.txt        versioni Python fissate
web/                           interfaccia: Vite, TypeScript, three.js, vitest; porta 5174
  src/screens/                 Sessioni, Nuova sessione, Identificazione, Prese, Esporta
  src/holds/                   riferimento del visualizzatore e clic, logica della revisione, visualizzatore three.js,
                               anteprime, logica pura delle zone (zones.ts), levigatura della presa (holdSmoothing.ts,
                               uguale al bit al C#) e tratti della gomma e dell'area (strokes.ts)
  src/identify/                conversioni schermo ↔ raster ↔ pannello, sovrapposizione, vista dall'alto, richieste
  src/api/ src/jobBar.ts       client dell'API, barra del lavoro in corso
```

## Prerequisiti

- Windows 11
- .NET SDK 8.0.424 (fissato in `global.json`, `rollForward: latestPatch`)
- Node.js 22.18.0 e npm 10.9.3
- Python 3.11.9, tramite il launcher `py -3.11` (il comando `python` non serve nel PATH)

## Installazione

Tutti i comandi partono dalla cartella dello strumento (`gpt-5.6-sol/the-route-setter-beta/tools/holds-splitter`).

```powershell
# .NET
dotnet restore

# Python: ambiente virtuale locale, mai il Python di sistema
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r worker\requirements.txt
# (su una .venv già installata, per le foto basta rieseguire la riga sopra: aggiunge opencv-python-headless)

# Interfaccia
cd web
npm install
cd ..
```

## Avvio e verifiche

```powershell
# Build e test .NET (il test di collegamento con Python è escluso, vedi sotto)
dotnet build
dotnet test

# Test di collegamento (§10.5): lancia il vero worker Python su una presa sintetica.
# Richiede la .venv installata. Da eseguire a mano alla fine delle fasi 1 e 3.
dotnet test --settings tests\link.runsettings

# Worker Python: la cartella di lavoro deve essere worker\ (il pacchetto non è installato nella .venv)
cd worker
..\.venv\Scripts\python.exe -m holds_worker --help
..\.venv\Scripts\python.exe -m holds_worker reconstruct --help
..\.venv\Scripts\python.exe -m pytest
cd ..

# Interfaccia
cd web
npm run build      # compila in web\dist, servita dall'API
npm test           # vitest
cd ..

# API (http://127.0.0.1:5090, controllo di stato su /api/health)
dotnet run --project src\HoldsSplitter.Api

# Riga di comando
dotnet run --project src\HoldsSplitter.Cli -- --help
```

In sviluppo dell'interfaccia: con l'API avviata, `npm run dev` in `web\` apre Vite su http://localhost:5174 e inoltra `/api` alla porta 5090. In uso normale basta l'API, che serve i file compilati di `web\dist` (percorso configurabile con `HoldsSplitter:WebDistPath`).

Il worker scrive standard output e standard error sempre in UTF-8, indipendentemente dalla code page della console; il lanciatore C# li legge come UTF-8.

Il test di collegamento ha il tratto `Category=Collegamento`. L'esclusione predefinita viene da `tests/default.runsettings` (filtro `Category!=Collegamento`), collegato al progetto di test con `RunSettingsFilePath`; `tests/link.runsettings` contiene il filtro opposto e, passato con `--settings`, sostituisce quello predefinito.

## Uso dell'interfaccia

```powershell
cd web
npm install        # solo la prima volta
npm run build
cd ..
dotnet run --project src\HoldsSplitter.Api
```

Poi aprire http://127.0.0.1:5090. Il server ascolta solo su 127.0.0.1 e accetta solo gli host `127.0.0.1` e `localhost`.

- **Sessioni**: elenco con stato degli stadi, apertura ed eliminazione (cancella solo la cartella della sessione, mai il GLB sorgente).
- **Nuova sessione**: scelta del GLB sfogliando le cartelle del PC o incollando il percorso, riepilogo del file (vertici, triangoli, ingombro), lati del pannello, prese attese, prese lucide, scala dal lato lungo o corto e, nelle opzioni avanzate, il lato della cella. "Crea e analizza" avvia l'analisi come lavoro in corso.
- **Identificazione**: vista dall'alto del pannello (foto, rilievo e regioni, con zoom con la rotella, spostamento trascinando e "Adatta"). Strumenti: seleziona (clic, Maiusc o Ctrl per più regioni), unisci, dividi con una spezzata, elimina, aggiungi con un poligono, ricalcola con nuovi parametri (con conferma), annulla (Ctrl+Z). Ogni modifica è salvata subito sul server.
  - **Aggiungi** assegna alla nuova regione (o alla regione da estendere) le celle di sfondo nel poligono e **incorpora le regioni che stanno nel poligono per almeno il 90% delle loro celle** (per intero, anche la parte fuori). Le regioni toccate solo in parte restano separate e il messaggio in alto le elenca ("La regione 53 resta separata: solo il 4% delle sue celle è dentro il poligono…"). Si annulla come le altre operazioni.
  - **Prese lucide e buchi senza dati**: con "Prese lucide" attivo, l'analisi e "Ricalcola" uniscono le regioni separate da un buco senza dati racchiuso quasi solo da regioni (tipico della fascia lucida di una presa, dove la fotogrammetria non ha dati). La regione unita è segnata **"unita, da verificare"** nell'elenco, nella selezione e negli avvisi: se in realtà sono due prese, dividila. Cambiare l'impostazione non ricalcola le regioni: un avviso invita a usare "Ricalcola". Correzioni del pannello: quattro angoli del rettangolo e misura di scala tra due punti; entrambe rieseguono l'analisi (con conferma, perché le modifiche manuali alle regioni vengono sostituite). Gli avvisi mostrano la scala usata e l'alternativa, i dati fuori dal rettangolo e il confronto con le prese attese. Le impostazioni della sessione (nome, prese lucide, prese attese, lato della scala) si modificano dal pannello laterale. "Conferma e dividi" avvia estrazione e ricostruzione delle regioni nuove o cambiate e apre la schermata Prese.
- **Prese** (`#/sessione/<id>/prese`): griglia con miniatura (l'anteprima, oppure il colore), misure, stato e indicatori di qualità (superficie ricostruita, fuori dalla zona lucida se il passo "zona lucida come superficie tesa" l'ha resa tesa, zona lucida tesa, controlli non superati, celle senza dati, contatto con il bordo, bordi aperti, regione unita automaticamente da verificare, messe a punto da applicare, zone da rifare); filtro per stato. Un clic su una presa apre il dettaglio, ordinato come il lavoro:
  - **Barra della forma** (in alto, sempre visibile e fissa durante lo scorrimento): elenco delle **messe a punto da applicare** (ogni parametro della forma cambiato rispetto all'ultima ricostruzione, con il valore vecchio e nuovo, es. "altezza del taglio: 1,5 → 2,0 mm"), l'unico **"Rigenera la presa"** e **"Annulla le modifiche"** (torna ai parametri dell'ultima ricostruzione, senza ricostruire). Prima di rigenerare una presa con zone salvate viene chiesta conferma, spiegando che le zone non varranno più e che la presa resterà esclusa dall'export finché non le rifai. Durante la ricostruzione mostra l'avanzamento; alla fine l'esito ("Presa rigenerata: da rivedere") e cosa resta da rifare (zone, motivi di "da rivedere", proposta dalla zona riempita), e apre il pannello "Finitura".
  - Visualizzatore 3D (trascina per ruotare, rotella per lo zoom; colori di scansione, colore finale, parti ricostruite, zone). In "Parti ricostruite" la zona lucida resa superficie tesa è verde acqua, il resto ricostruito come prima. La levigatura della presa si vede in "Colore finale" (come nell'anteprima e nell'export).
  - **Strumenti della presa**: sotto il visualizzatore, tre pulsanti con il riepilogo di quanto è impostato ("presa 75 (~18 mm)", "13 tratti", "3 riporti · da riapplicare"); sono attivi quando la presa è ricostruita e aggiornata. Ognuno apre una finestra quasi a schermo intero con il suo visualizzatore 3D (titolo, comandi, Esc per chiudere con conferma se ci sono modifiche non salvate). L'intestazione della finestra dice quante messe a punto aspettano «Rigenera la presa», che resta solo nella barra della forma del dettaglio; ogni comando porta l'etichetta "si applica subito" o "richiede «Rigenera la presa»".
    - **Leviga…**: tutte le levigature in un posto (una sola lettura e un solo salvataggio, `GET`/`PATCH …/smoothing`). 1) *Levigatura della presa* (si applica subito ad anteprima ed export, la ricostruzione non cambia): manopola 0–100 (trascinamento, rotella, con Maiusc a passi fini, frecce, Pag↑/Pag↓, Home/Fine) con il valore e la scala in mm (25 ≈ 4 mm, 50 ≈ 8 mm, 75 ≈ 18 mm, 100 ≈ 40 mm); anteprima 3D immediata calcolata in un Web Worker (l'ultima richiesta vince); spostamento medio e massimo, variazione di volume, vertici fermi; avviso "forma regolare, non necessariamente vera"; spigoli protetti sempre attivi, mostrabili in magenta, con la sensibilità regolabile; area facoltativa dipinta "leviga solo qui" / "proteggi qui" con elenco dei tratti e annulla. Vista "Spostamento" per vedere dove e quanto si muove (colori a soglie 0,05 / 0,2 / 0,5 / 1,5 mm). 2) *Levigatura della ricostruzione* (passate di Taubin, era "Levigatura" del pannello Forma; richiede «Rigenera»). 3) *"Liscia qui"* (correzioni locali con un clic, era nel pannello Forma; richiede «Rigenera»). 4) *Levigatura della zona lucida* (era nel pannello Finitura; si applica subito; disattiva con il motivo se "Prese lucide" è spento o le zone non sono salvate/valide). Non cambia materiali, zone né colori.
    - **Gomma…** (richiede «Rigenera la presa»): pennello sul modello 3D (sinistro dipinge, destro ruota); le parti spariscono subito dall'anteprima, la cancellazione vera avviene alla rigenerazione, che richiude la superficie (il risultato può differire un poco) e invalida le zone salvate. Raggio da 0,3 a 30 mm (cursore logaritmico, campo in mm, tasti `[` e `]`), sfera rossa del raggio vero, annulla l'ultimo tratto (Ctrl+Z), elenco dei tratti con stato (nuovo, in attesa di «Rigenera», applicato) e rimozione, vista "Parti ricostruite". I tratti salvati compaiono tra le messe a punto ("gomma: 12 → 13 tratti").
    - **Riporta dalla foto…**: due schede. *Riporta sulla presa*: scelta della foto (le migliori prima), foto ritagliata sulla presa con zoom e spostamento, contorno a poligono (clic aggiunge, clic sul primo vertice o doppio clic chiude, trascina un vertice per spostarlo, clic su un lato chiuso inserisce, tasto destro toglie, Ctrl+Z annulla), cosa riportare (zona lucida/grip, colore con l'ambito, forma piana/curva con il margine), anteprima 3D di dove cade il contorno e del colore, avvisi (la faccia piana appiattisce anche i buchi; il colore porta esposizione e bilanciamento del bianco della foto). Elenco dei riporti con lo stato, "Mostra", "Elimina" e, dopo una rigenerazione, "Riapplica" (con aggiornamento delle camere e base delle zone): finché i colori di selezione sono da riapplicare la presa non si esporta, e la finestra lo dice. *Foto del pannello*: caricamento di più foto (anche trascinandole), elenco con stato, qualità ed errore, "Allinea" con avanzamento, "Riallinea tutte", eliminazione e **allineamento a mano**: coppie di punti cliccati sulla foto e sulla vista dall'alto del pannello (ortofoto dell'analisi), contatore (minimo 4, consigliate 6), selezione e rimozione di una coppia, Ctrl+Z, "Avvia l'allineamento". Senza foto la finestra si apre su questa scheda.
  - Quattro pannelli richiudibili (lo stato aperto/chiuso viene ricordato), ciascuno con una riga di aiuto e un'etichetta che dice quando vale la modifica:
    1. **Presa** ("nome e stato"): nome, stato (automatico, valida, da rivedere, scartata), indicatori, motivi di "da rivedere", note informative (es. la quota di zona lucida tesa), avviso della regione unita automaticamente, "Misure e metriche" (sotto-pannello).
    2. **Forma (ricostruzione)** ("richiede Rigenera la presa"): altezza del taglio, triangoli (la levigatura della ricostruzione è mostrata con il valore e si cambia in "Leviga…"); "Zona lucida come superficie tesa": passo (predefinito della sessione, cioè acceso se "Prese lucide" è attivo, oppure sempre acceso o sempre spento per questa presa), isole di dati nella zona (tieni le isole coerenti, scarta tutte, tieni tutte), forma della zona ("piana o tesa", predefinita, per fasce piane o rigate; "curva o bombata" per zone tonde o a calotta), in "Avanzate" soglia (0,1–0,9) e finestra (3–15 mm) di copertura; correzioni locali "riempi qui" con il raggio, indicate con un clic sul modello ("liscia qui" è in "Leviga…"; l'elenco le ricorda). Ogni valore si salva subito ma cambia la forma solo con "Rigenera la presa".
    3. **Finitura (zone grip e lucido)** ("si applica subito", solo con "Prese lucide" attivo): proposte, ritocco, salvataggio (vedi sotto); la levigatura della zona lucida è mostrata con il valore e si cambia in "Leviga…".
    4. **Anteprima ed export** ("controllo finale"): anteprima com'è esportata, se la presa sarà esportata e perché no, "Rigenera l'anteprima".
  
  Aprendo una presa ricostruita senza anteprima, l'anteprima viene generata e inviata al server; "Genera anteprime mancanti" lo fa per tutte. "Torna all'identificazione" porta a correggere i contorni: alla nuova "conferma e dividi" si estraggono e ricostruiscono solo le regioni cambiate, mentre nome, stato e parametri delle altre restano.
- **Zona lucida come superficie tesa** (passo `glossyFill` della ricostruzione): dove la parte lucida è scansionata poco o male, la ricostruzione sostituisce i dati con una superficie tesa tra i bordi ben scansionati invece di lasciarli alla Poisson. Il predefinito segue "Prese lucide" della sessione; cambiare "Prese lucide" non ricostruisce nulla, ma le prese che seguono il predefinito e sono state ricostruite con l'altro valore mostrano la messa a punto da applicare.
- **Zone grip e lucido** (solo con "Prese lucide" attivo; la casella è nell'intestazione della schermata Prese e nelle impostazioni dell'Identificazione, e si cambia in qualsiasi momento senza rifare l'elaborazione). Nel dettaglio di una presa ricostruita compaiono la modalità di colore "Zone" (grip in azzurro, lucido in arancio, mescolati al colore di scansione) e il riquadro "Zone grip e lucido":
  - "Lucido dalla zona riempita" (la proposta principale, evidenziata, quando l'ultima ricostruzione ha reso tesa una zona lucida): lucido i triangoli con la maggioranza dei vertici `filled` (proprietà di `recon.ply`, attributo `_FILLED` di `view.glb`), grip gli altri, base a Z = 0 grip, poi lo stesso voto di maggioranza per le isole. Modifica **non salvata**, da rifinire come le altre. Senza zona riempita la proposta principale resta "Proponi zone".
  - "Proponi zone" calcola la proposta automatica e la applica **senza salvarla**; se il colore non si divide in due insiemi netti dice perché (con la separazione misurata e la soglia).
  - "Lucido dove manca la scansione": per le prese in cui la scansione manca proprio sulla parte lucida (la proposta dai colori lì non può funzionare). Assegna a lucido i triangoli con la maggioranza dei vertici ricostruiti (proprietà `reconstructed` di `recon.ply`, attributo `_RECONSTRUCTED` di `view.glb`, gli stessi della modalità "Parti ricostruite"), a grip gli altri; la base a Z = 0 resta grip. Poi toglie le isole con lo stesso voto di maggioranza della proposta (5 passate). È una modifica **non salvata** e annullabile, da rifinire con pennello e riempimento.
  - Strumenti: "Riempi" (clic: riempie l'area fino agli spigoli vivi oltre 25° o ai salti di colore oltre la tolleranza ΔE indicata), "Pennello" (tasto sinistro dipinge, destro ruota; raggio in mm), valore da assegnare lucido o grip; "Tutta grip", "Tutta lucida", "Inverti le zone", "Annulla" (anche Ctrl+Z) per le modifiche non salvate.
  - "Salva le zone" le scrive in `zones.json` e rigenera subito l'anteprima con le due finiture; "Scarta le modifiche" torna alle zone salvate; "Rimuovi le zone" torna alla finitura unica. Lasciando la presa con modifiche non salvate viene chiesta conferma.
  - **Levigatura della zona lucida** (passate da 0 a 100, 0 = nessuna; intensità "normale" o "forte"; si imposta in "Leviga…", sezione 4): toglie la ruvidità della sola zona lucida **senza rifare la ricostruzione**, quindi le zone restano valide. La finestra mostra subito la forma levigata; il valore si salva con "Salva" della finestra e da lì vale per l'anteprima, rigenerata subito, e per l'export, anche da riga di comando. Nel dettaglio "Colore finale" e "Zone" mostrano la forma levigata, "Colori di scansione" e "Parti ricostruite" sempre quella di `recon.ply`.
    - Si muovono solo i vertici interni alla zona lucida: i vertici del grip, quelli sul confine tra le zone e quelli della base restano fermi, quindi il grip resta identico al bit e la base su Z = 0; nessun vertice scende sotto Z = 0. Stessi triangoli nello stesso ordine.
    - "Normale" (filtro di Taubin, λ 0,5 e μ −0,53 per passata): toglie la ruvidità fine e conserva il volume, ma lascia quasi intatte le ondulazioni larghe (bozzi di qualche millimetro). "Forte" (solo il passo λ, laplaciano): appiattisce anche quelle e tende alla superficie più tesa tra i bordi fermi, ma arrotonda gli spigoli e sgonfia le parti bombate della zona lucida; va scelta guardando l'anteprima dal vivo. Per il lingotto con la fascia lucida a bozzi in genere serve "forte" con 20–60 passate.
    - La levigatura toglie la ruvidità ma **non ricrea facce piane né spigoli vivi**: per quelli serve una ricostruzione migliore o un ritocco esterno.
    - Le correzioni locali "riempi qui" e "liscia qui" si indicano sulla forma di `recon.ply`: scegliendole il visualizzatore torna alla forma non levigata.
  - Il colore finale e l'anteprima mostrano grip e lucido come l'export. Se la presa viene ricostruita dopo il salvataggio, le zone non valgono più: il dettaglio lo segnala, la griglia mostra "Zone da rifare" e la presa è esclusa dall'export finché le zone non vengono rifatte o rimosse.
  - Con "Prese lucide" disattivo le funzioni delle zone spariscono, anteprime ed export tornano a una sola finitura; i file `zones.json` restano e tornano in uso riattivando l'impostazione (le anteprime delle prese con zone vanno rigenerate: lo fa "Genera anteprime mancanti" o l'export).
- **Esporta** (`#/sessione/<id>/esporta`): cartella di destinazione (sfogliando le cartelle o incollando il percorso), riepilogo delle prese valide, generazione delle anteprime mancanti, avanzamento, esito con le cartelle `Hold<n>` create e l'avviso di riavviare il backend dell'applicazione principale.
- La barra in alto mostra il lavoro in corso con avanzamento e "Annulla lavoro", su ogni schermata.

### API (§9.2)

| Metodo e percorso | Uso |
|---|---|
| `GET /api/health` | stato e versione |
| `GET /api/fs?path=` | unità e cartella home se `path` manca; altrimenti cartelle e file `.glb` |
| `POST /api/inspect` | `{ path }` → riepilogo del GLB (400 non `.glb`, 404 assente, 422 non valido) |
| `GET /api/sessions` | elenco delle sessioni |
| `POST /api/sessions` | crea la sessione; con `analyze: true` avvia anche l'analisi (202) |
| `GET /api/sessions/{id}` | sessione, stato degli stadi, avvisi della sorgente, profondità di "annulla" |
| `PATCH /api/sessions/{id}` | chiavi `name`, `hasGlossyHolds`, `expectedHolds`, `panelLongMm`, `panelShortMm`, `scaleFrom`, `cellMm` |
| `DELETE /api/sessions/{id}` | elimina la cartella della sessione (409 se ha un lavoro in corso) |
| `POST /api/sessions/{id}/analyze` | avvia o riavvia l'analisi (202; 409 se c'è già un lavoro) |
| `GET /api/sessions/{id}/analysis/{file}` | solo `panel.json`, `regions.json`, `orthophoto.png`, `hillshade.png`, `labels-preview.png`, `labels.bin` |
| `POST /api/sessions/{id}/panel` | angoli del rettangolo, misura di scala, ripristini, lato della scala; poi rianalisi (202) |
| `POST /api/sessions/{id}/regions/ops` | `merge`, `split`, `delete`, `add`, `recompute`; la risposta ha `notices` (regioni rimaste separate dopo `add`, regioni unite automaticamente dopo `recompute`). `recompute` unisce i buchi se la sessione ha le prese lucide |
| `POST /api/sessions/{id}/regions/undo` | annulla l'ultima modifica (409 se non c'è nulla) |
| `POST /api/sessions/{id}/extract` | "conferma e dividi": `{ ids?, force? }`; estrae le regioni nuove o cambiate (o quelle indicate) e ricostruisce quelle appena estratte o senza ricostruzione (202) |
| `GET /api/sessions/{id}/holds` | prese delle regioni attuali, con stato, metriche e indicatori; conteggi esportabili e da estrarre o ricostruire |
| `GET /api/sessions/{id}/holds/{hid}` | dettaglio: riepilogo, mesh grezza, origine nel pannello, `metrics.json` |
| `GET /api/sessions/{id}/holds/{hid}/model` | `view.glb`: mesh ricostruita con i colori di scansione, in metri nel riferimento della presa, con gli attributi per vertice `_RECONSTRUCTED` e (se presente) `_FILLED` |
| `PATCH /api/sessions/{id}/holds/{hid}` | `name`, `status` (`valid`, `toReview`, `discarded`, `auto`), `cutHeightMm`, `smoothingIterations`, `targetTriangles`, `corrections`, `glossyFill` (`{ mode: auto\|on\|off, islands: coherent\|discard\|keep, surface: membrane\|biharmonic, coverageThreshold: 0,1–0,9, coverageWindowMm: 3–15 }`, anche parziale), `revertToLastReconstruction: true` (riporta i parametri della forma a quelli dell'ultima ricostruzione, prima delle altre chiavi), `eraser` (gomma: `{ clear?, remove?: ["g1"], add?: [{ radiusMm, points: [[x,y,z],…] }] }`, in quest'ordine; messa a punto: vale con "Rigenera la presa"); 422 se fuori dai limiti. Il riepilogo della presa (anche in `GET …/holds`) ha `pendingChangeList` (messe a punto da applicare, testo italiano), `pendingChanges`, `reconstructedWith`, `glossyFillActive` (valore che userebbe la prossima ricostruzione), `glossyFill` (metriche dell'ultima), `reconstructedAreaRatioForStatus`, `statusNotes`, `autoMerge`, `shapeSmoothing` (`{ level, scaleMm, edgeSensitivity, strokes, key }`, assente se mai impostata), `eraserStrokes` (numero di tratti attuali), `eraser` (blocco `eraser` di `metrics.json` dell'ultima) |
| `GET /api/sessions/{id}/holds/{hid}/smoothing?metrics=true\|false` | quadro unico delle levigature: `order` (`lisciaQui`, `ricostruzione`, `presa`, `zonaLucida`), `reconstruction` (Taubin 0–50, `applies: rigenera`, `pending`), `localSmooth` ("liscia qui", `rigenera`), `hold` (levigatura della presa: `level` 0–100, `scaleMm`, `edgeSensitivity` 0–100, `edgeAngleDeg`, tratti dell'area `m<n>`, `key`, `fixedBelowZMm`, `metrics` se accesa e `metrics` non è `false`, `applies: subito`, `notice`), `glossy` (zona lucida: `available`, `reason`, passate, intensità, `subito`) |
| `PATCH /api/sessions/{id}/holds/{hid}/smoothing` | `{ reconstruction?: { iterations }, localSmooth?: [{ center, radiusMm }] (elenco completo delle "liscia qui"; le "riempi qui" restano), hold?: { level?, edgeSensitivity?, strokes?: { clear?, remove?, add?: [{ kind: leviga\|proteggi, radiusMm, points }] } }, glossy?: { iterations?, strength? } }` → quadro aggiornato; 400 corpo nullo, 422 valori non validi (nulla cambia), 409 lavoro in corso o zona lucida non disponibile. Se cambia la forma che si applica subito, l'export è da rifare |
| `GET /api/sessions/{id}/holds/{hid}/recon-mesh` | mesh esatta di `recon.ply` per i calcoli nel browser: `{ reconFingerprint, vertexCount, triangleCount, positionsF32, trianglesU32, fixedBelowZMm }` (mm, float32 e uint32 little-endian in base64, stesso ordine di `view.glb`); 404 se non ricostruita |
| `POST /api/sessions/{id}/holds/{hid}/rebuild` | ricostruisce una presa con i parametri salvati (202; 409 se la regione è cambiata o la presa è scartata) |
| `GET`/`PUT /api/sessions/{id}/holds/{hid}/preview` | anteprima PNG 1280×720 con alfa e fondo trasparente (422 se non lo è) |
| `GET /api/sessions/{id}/holds/{hid}/zones` | stato delle zone (`none`, `valid`, `stale`), `used`, impronta di `recon.ply` attuale, numero di triangoli, etichette (solo se valide), materiali che l'export scriverebbe ora, `glossySmoothingIterations` e `glossySmoothingStrength` salvate |
| `PUT /api/sessions/{id}/holds/{hid}/zones` | `{ reconFingerprint, labels, source?, glossySmoothingIterations?, glossySmoothingStrength? }`: salva un'etichetta per triangolo (0 grip, 1 lucido) e la levigatura della zona lucida (passate 0–100, predefinito 0; intensità `normale`, predefinita, o `forte`); 422 se numero o valori sono sbagliati, 409 se la presa è stata ricostruita nel frattempo o le prese lucide non sono attive |
| `DELETE /api/sessions/{id}/holds/{hid}/zones` | rimuove `zones.json` (409 se le prese lucide non sono attive) |
| `POST /api/sessions/{id}/holds/{hid}/zones/propose` | proposta automatica, non salvata: `{ reconFingerprint, proposal }` con esito, messaggio, separazione, rapporto di valle, quote ed etichette (409 se le prese lucide non sono attive o la presa non è ricostruita) |
| `POST /api/sessions/{id}/export` | `{ targetDirectory }` (percorso assoluto); esporta le prese valide (202); l'esito del lavoro elenca le cartelle create, con la finitura (`unica` o `zone`) e i materiali |
| `GET /api/sessions/{id}/export` | `export.json` |
| `GET /api/sessions/{id}/photos` | foto della sessione (stato `nonAllineata`, `allineata`, `fallita`; camera e qualità se allineata), `analysisAvailable`, punti manuali minimi (4) e consigliati (6) |
| `POST /api/sessions/{id}/photos` | caricamento multipart di una o più foto JPEG o PNG (201 `{ added, errors }`; 422 se nessuna è valida; 409 con un lavoro in corso) |
| `GET`/`DELETE /api/sessions/{id}/photos/{pid}` | una foto; eliminazione (file e voce di `photos.json`) |
| `GET /api/sessions/{id}/photos/{pid}/image?size=preview\|full` | anteprima JPEG (lato lungo 1600) o originale a piena risoluzione (con `Range`) |
| `POST /api/sessions/{id}/photos/align` | `{ photoIds?, realign? }`: allineamento automatico (lavoro `photoAlignment`, 202) |
| `POST /api/sessions/{id}/photos/{pid}/align-manual` | `{ points: [{ photoPx: [u,v], panelMm: [x,y] }] }` (almeno 4): allineamento manuale con rifinitura (202) |
| `GET /api/sessions/{id}/holds/{hid}/photos` | foto allineate che vedono la presa, le migliori prima, con il rettangolo della presa nella foto |
| `GET /api/sessions/{id}/holds/{hid}/photos/{pid}/projection` | dati di proiezione della presa sulla foto (camera, origine, superficie del pannello, matrici 3×4) |
| `GET`/`POST /api/sessions/{id}/holds/{hid}/photo-transfers` | riporti dalla foto della presa; aggiunta di un riporto `zona`, `colore` o `forma` |
| `DELETE /api/sessions/{id}/holds/{hid}/photo-transfers/{rid}` | elimina un riporto |
| `POST /api/sessions/{id}/holds/{hid}/photo-transfers/reapply` | `{ updateCameras?, zonesBase?: auto\|grip\|proposta }`: "riapplica i riporti dalla foto" sulla ricostruzione attuale |
| `GET /api/sessions/{id}/holds/{hid}/appearance` | aspetto finale come nell'export: materiali e materiale per triangolo (con i colori dalla foto) |
| `GET /api/jobs/current` | lavoro corrente o ultimo terminato (con `result` per estrazione, ricostruzione ed export) |
| `POST /api/jobs/current/cancel` | chiede l'annullamento (409 se nessun lavoro è in corso) |

Gli errori sono JSON `{ "error": "…" }` in italiano. Un solo lavoro lungo alla volta: un secondo avvio risponde 409. Le modifiche alle regioni sono rapide e restano sincrone, ma sono rifiutate (409) mentre la stessa sessione ha un lavoro in corso. All'avvio del server le sessioni rimaste "in corso" vengono segnate "interrotte" e si possono rilanciare.

## Riga di comando

```powershell
dotnet build
$cli = ".\src\HoldsSplitter.Cli\bin\Debug\net8.0\holds-splitter.exe"   # oppure: dotnet run --project src\HoldsSplitter.Cli --

& $cli inspect <file.glb>
& $cli analyze <file.glb> --name <nome> --panel-long <mm> --panel-short <mm> [--expected-holds <n>] [--session <cartella>]
          [--min-height <mm>] [--min-area <mm2>] [--opening <mm>] [--cell <mm>] [--no-auto-cell] [--margin <mm>] [--glossy]
          [--scale-from long|short]
& $cli recompute <sessione> [--min-height <mm>] [--min-area <mm2>] [--opening <mm>]
& $cli extract <sessione> [--only <id,id,...>] [--force]
& $cli reconstruct <sessione> [--only <id,id,...>] [--parallel <n>] [--timeout-min <minuti>]
& $cli export <sessione> --target <cartella holds> [--include-review]
& $cli synthetic <file.glb> [--noisy-band]   # modello sintetico di prova (§10.1)
& $cli photos <sessione>                                   # foto della sessione e stato dell'allineamento
& $cli photos-add <sessione> <foto.jpg> [<foto2.jpg> ...]  # aggiunge foto (copia, anteprima, EXIF)
& $cli photos-align <sessione> [--only p1,p2] [--realign]  # allineamento automatico
& $cli photos-manual <sessione> --photo <id> --points <punti.json>   # allineamento manuale
& $cli smoothing <sessione> --hold <id> [--level <0-100>] [--edge-sensitivity <0-100>] [--save] [--output <file.ply>]
& $cli eraser <sessione> --hold <id> [--add <tratti.json>] [--remove g1,g2] [--clear]
```

- `smoothing`: levigatura della presa. Calcola sulla ricostruzione attuale (con il livello e la sensibilità indicati o, se mancano, quelli salvati, e con i tratti dell'area salvati) e stampa misure e tempi (preparazione e levigatura); `--save` salva livello e sensibilità in `hold.json` (si applica subito ad anteprima ed export), `--output` scrive la mesh levigata in PLY.
- `eraser`: tratti della gomma (messe a punto: valgono con `reconstruct --only <id>`). `tratti.json` è `[{ "radiusMm": 3, "points": [[x, y, z], …] }, …]` in mm nel riferimento della presa.

- `photos-manual`: `punti.json` è un elenco `[{ "photoPx": [u, v], "panelMm": [x, y] }, …]` (oppure `{ "points": [...] }`), almeno 4 coppie, consigliate 6 ben distribuite. I riporti dalla foto sulle prese si fanno solo dall'API (interfaccia).

- `synthetic --noisy-band` aggiunge al modello sintetico una sesta presa, il "lingotto con fascia lucida" (prisma 50 × 76 × 18 mm tra la forma a L e la coppia): giallo con una fascia centrale blu scuro con forte rumore di quota (±1,5 mm) e un buco senza dati sul ripiano, per provare "Lucido dove manca la scansione" e la levigatura della zona lucida. Senza l'opzione il modello è quello di sempre.

- `analyze` crea la sessione in `sessions\<aaaaMMgg-HHmmss>-<nome>` (oppure nella cartella di `--session`), stima pannello e scala, costruisce il raster, identifica le regioni e scrive `analysis\labels-preview.png` (pannello visto di fronte, regioni colorate con il loro numero). Stampa scala, rotazione, avvisi e la tabella delle regioni.
- Scala (§6.3): predefinita dal lato lungo (`--scale-from long`). Con `--scale-from short` è lato corto dichiarato diviso lato corto misurato: utile quando la scansione è tagliata lungo un lato corto o il rettangolo stimato è stretto, cioè quando il lato lungo misurato è più corto del vero. Il riepilogo stampa sempre anche la scala alternativa (mm per unità dall'altro lato e differenza percentuale): le misure delle prese cambierebbero nella stessa proporzione. La scelta è salvata in `panel.json` (`scaleSource`: `latoLungoDichiarato` o `latoCortoDichiarato`, più `alternativeMmPerUnit` e `alternativeScaleDifferencePercent`) e nei parametri della sessione (`scaleFrom`).
- Dati fuori dal rettangolo: durante la passata del raster vengono contati, per ciascun lato, i vertici più alti della soglia delle regioni (`--min-height`, predefinita 4 mm) che cadono fuori dal rettangolo del pannello, con la sporgenza massima in mm (`panel.json`, `outsideData`). Se oltre 2 mm dal bordo ci sono almeno 50 vertici che coprono almeno 25 mm² (circa 500 vertici con la densità dei modelli reali), compare l'avviso "Ci sono dati di prese oltre il bordo <lato> del rettangolo…". Il raster non viene allargato. In questo caso conviene confrontare la proporzione misurata e la scala alternativa, e provare `--scale-from short`.
- `recompute` ricalcola le regioni dal raster salvato (senza rileggere il GLB), come "Ricalcola" dell'interfaccia: annullabile, parametri predefiniti quelli della sessione, unione dei buchi se la sessione ha le prese lucide. Stampa la tabella delle regioni con le unioni automatiche.
- `extract` estrae solo le regioni nuove o cambiate (impronta della maschera diversa); `--only` limita alle regioni indicate, `--force` ripete anche quelle aggiornate.
- `reconstruct` lancia il worker Python per ogni presa estratta e aggiornata (non scartata), al massimo `--parallel` (predefinito 2) alla volta, ciascuno con il tempo massimo `--timeout-min` (predefinito 10). Stampa stato, codice di uscita, durata, memoria del worker e metriche.
- `export` esporta le prese **valide** (con `--include-review` anche quelle da rivedere) in nuove cartelle `Hold<n>\hold<n>.glb`, con `n` successivo al più alto esistente: non sovrascrive mai. Le anteprime `PREV_hold<n>.png` non vengono generate dalla riga di comando (§6.10). Se la sessione ha le prese lucide attive (`--glossy` in `analyze`, o la casella dell'interfaccia), usa le zone salvate come l'interfaccia: due materiali per le prese con zone valide (con la levigatura della zona lucida salvata), esclusione (con il motivo) per quelle con zone non più valide.
- Ogni comando stampa l'avanzamento, il tempo trascorso e la memoria di picco del processo. Codici di uscita: 0 riuscito, 1 errore, 2 argomenti non validi.
- I comandi funzionano da qualsiasi cartella di lavoro: i percorsi relativi delle impostazioni sono risolti rispetto alla cartella dello strumento.

Esempio completo su un modello sintetico:

```powershell
& $cli synthetic $env:TEMP\synth.glb
& $cli analyze $env:TEMP\synth.glb --name sintetico --panel-long 600 --panel-short 300 --expected-holds 5 --cell 1.2 --session $env:TEMP\sess-sint
& $cli extract $env:TEMP\sess-sint
& $cli reconstruct $env:TEMP\sess-sint
& $cli export $env:TEMP\sess-sint --target $env:TEMP\holds-prova
```

## Struttura di una sessione

```
sessions/<aaaaMMgg-HHmmss>-<nome>/
  session.json            stato: sorgente (percorso, dimensione, data), dati utente, parametri
                          (anche le correzioni del pannello, in coordinate del file), stato degli stadi
  analysis/
    panel.json            riferimento del pannello, scala, superficie, raster, avvisi
    height.bin count.bin  raster float32 (quota in mm, NaN senza dati) e int32 (vertici per cella), indice j·W+i
    color.bin             raster RGB sRGB a 8 bit (colore del vertice più alto)
    orthophoto.png hillshade.png labels-preview.png
    labels.bin            etichette uint16 per cella; 0 = sfondo
    regions.json          regioni (id, impronta, ingombro, area, statistiche, autoMerge se unita
                          automaticamente attraverso un buco senza dati) e parametri, mergeGlossyHoles
    labels.history/       ultime 10 versioni per "annulla": index.json (ordine e operazioni) e
                          coppie <nnnnnn>.bin/.json con nomi mai riutilizzati
  holds/<id>/
    hold.json             stato, contorni, origine nel pannello, impostazioni (anche glossyFill:
                          mode, islands, surface, coverageThreshold, coverageWindowMm), ultima
                          ricostruzione (reconstructedWith, con glossyFillEnabled = valore effettivo
                          del passo), statusReasons e statusNotes (note informative); gomma in
                          reconstruction.eraserStrokes (tratti g<n>, solo se presenti) con il contatore
                          eraserNextNumber; levigatura della presa in shapeSmoothing (level,
                          edgeSensitivity, strokes m<n>, nextStrokeNumber, updatedAt; assente se mai usata)
    raw.ply               mesh estratta, mm, riferimento della presa
    params.json           parametri passati al worker (glossyFill: oggetto se acceso, null se spento;
                          eraserStrokes solo se ci sono tratti della gomma)
    recon.ply             mesh ricostruita (con proprietà per vertice "reconstructed" e, se il passo
                          glossyFill era acceso, "filled"; con forme dalla foto "shaped" = numero
                          1-based della forma, 0 altrove; con la gomma "erased" = richiude una parte
                          tolta; i file senza queste proprietà restano leggibili)
    metrics.json          metriche e verifiche del worker (blocchi glossyFill, photoShapes ed eraser)
    view.glb              modello del visualizzatore (rigenerato dalla ricostruzione, non versionato;
                          attributi _RECONSTRUCTED, _FILLED e, con forme dalla foto, _SHAPED; con la
                          gomma _ERASED). Non contiene la levigatura della presa: il browser la
                          calcola dalla mesh di recon-mesh (web/src/holds/holdSmoothing.ts)
    preview.png           anteprima della ricostruzione attuale, generata dal browser
    zones.json            zone grip e lucido: un'etichetta per triangolo di recon.ply (0 grip, 1 lucido),
                          impronta SHA-256 di recon.ply, origine (proposta o manuale), revisione,
                          levigatura della zona lucida (glossySmoothingIterations 0–100,
                          glossySmoothingStrength normale|forte); recon.ply non viene mai riscritto:
                          la forma levigata si ricalcola da recon.ply + zone + levigatura
                          (origine "foto" se scritte dai riporti di zona)
    photo-transfers.json  riporti di zona e colore dalla foto (contorno, camera, risultato legato
                          all'impronta di recon.ply), zone di partenza, contatore degli id r<n>
                          (condiviso con le forme, che stanno in hold.json: reconstruction.photoShapes)
  photos/
    photos.json           foto: id p<n>, file, dimensioni, EXIF, focale, stato, metodo, camera
                          (intrinseci, distorsione, posa nel pannello), qualità, punti manuali,
                          impronta di analysis/panel.json dell'allineamento
    p<n>.jpg|.png         originale, copiato tale e quale; i pixel delle API sono quelli dopo l'orientamento EXIF
    p<n>.preview.jpg      anteprima, lato lungo 1600 px
  export.json             registro degli export
  logs/pipeline.log
```

Gli stadi sono `analysis`, `extraction`, `reconstruction`, `export`, con stato `notRun`, `running`, `completed`, `stale` (da rieseguire), `failed`, `interrupted`. Completare uno stadio segna "da rieseguire" quelli successivi già completati; uno stadio rimasto "in corso" (processo interrotto) è segnato "interrotto" alla riapertura. All'apertura la sessione avvisa se il file sorgente non esiste più o se dimensione o data sono cambiate.

## Foto e riporti dalla foto

Foto del pannello intero (anche di sbieco) allineate al modello della sessione; su una foto si traccia un contorno e lo si riporta su una presa. Le foto appartengono alla sessione; sessioni e prese senza foto si comportano come prima.

**Allineamento** (worker `photos-align`, lavoro `photoAlignment`): punti SIFT della foto (ridotta a 3200 px sul lato lungo) contro l'ortofoto della sessione, omografia robusta (MAGSAC), sollevamento dei punti sul raster delle quote, PnP e rifinitura per confronto con la vista resa; seconda passata contro le foto già allineate; intrinseci comuni stimati insieme per le foto della stessa fotocamera (focale iniziale dall'EXIF: focale × risoluzione del piano focale). Una foto è `allineata` con almeno 25 corrispondenze coerenti ed errore mediano sui punti di prova (20% tenuti da parte) ≤ 1,5 mm, altrimenti `fallita` con il motivo. Per le fallite: allineamento manuale con almeno 4 coppie (consigliate 6) pixel della foto ↔ punto del pannello in mm, poi accoppiamenti guidati e rifinitura. L'allineamento vale per l'analisi con cui è stato fatto: se `analysis/panel.json` cambia la foto torna "non allineata".

**Riporti** (ordinati, id `r<n>`):
- **Zona** (`zona`, `grip` o `lucido`; servono le prese lucide): i triangoli visibili sotto il contorno. Scrive subito `zones.json` (origine `foto`) partendo dalle zone salvate (o dalla proposta, o tutto grip).
- **Colore** (`colore`): mediana robusta dei pixel ben illuminati dei triangoli visti di fronte (coseno ≥ 0,5), oppure un colore indicato. Ambito `zonaGrip`/`zonaLucida` (colore del materiale di quella zona, senza il ×0,85 del lucido) o `selezione` (materiale in più `grip-foto-r<n>`/`lucido-foto-r<n>` sui triangoli scelti). Vale subito per anteprima ed export.
- **Forma** (`forma`, `piana` o `curva`): è una messa a punto della ricostruzione (`reconstruction.photoShapes` di `hold.json`) e si applica con "Rigenera la presa". Il worker, sui dati grezzi, adatta un piano robusto (o una superficie liscia biarmonica) ai dati buoni dentro il contorno e lungo il suo bordo, sostituisce la nuvola nella zona e segna i vertici (`shaped`). La superficie voluta non conta per "da rivedere" (note in `statusNotes`); le metriche sono in `metrics.json` (`photoShapes`).
- **Raccordo**: non realizzato.

Calcolo: zona e colore sul server (worker `photos-transfer`, sincrono, 2–5 s per riporto), con visibilità (z-buffer della presa e occlusione delle altre prese e dei loro fianchi) e scarto dei triangoli radenti (coseno < 0,26 predefinito). Dopo una nuova ricostruzione i riporti di zona e i colori su una selezione sono "da riapplicare" (i colori su una selezione bloccano l'export fino a "riapplica"); i colori su una zona restano validi.

**Riferimenti** (in tutte le API):
- pixel della foto: piena risoluzione dopo l'orientamento EXIF, origine nel centro del pixel in alto a sinistra (convenzione OpenCV), u verso destra, v verso il basso;
- pannello: mm, x lungo il lato lungo, y lungo il lato corto, z uscente; cella (i, j) del raster con centro ((i + 0,5)·cella, (j + 0,5)·cella); pixel (u, v) dell'ortofoto → x = (u + 0,5)·cella, y = (altezza − 0,5 − v)·cella;
- presa: mm, x = X − ox, y = Y − oy, z = Z − S(X, Y), con (ox, oy) = `originPanelMm` e S(X, Y) = s0 + s1·X + s2·Y + s3·X² + s4·X·Y + s5·Y² (`surface` di `panel.json`);
- `view.glb`: lo stesso riferimento della presa in metri, nessuna trasformazione di nodo, triangolo i = triangolo i di `recon.ply`.

Da vertice di `view.glb` a pixel della foto (camera e dati da `…/projection`): h = 1000·v; X = h.x + ox; Y = h.y + oy; Z = h.z + S(X, Y); c = R·[X, Y, Z] + t; x' = c.x / c.z, y' = c.y / c.z; r² = x'² + y'²; d = 1 + k1·r² + k2·r⁴; u = fx·x'·d + cx; v = fy·y'·d + cy. `projectionViewGlb` è la matrice 3×4 lineare equivalente (superficie linearizzata al centro della presa, senza distorsione) con il suo errore massimo `approximationMaxErrorPx`.

Tempi indicativi (foto 6240 × 4160, PC di sviluppo): caricamento 2 s a foto; allineamento automatico di 5 foto 40–45 s; manuale 40–50 s; dati di proiezione 1–2 s; riporto di zona o colore 3–5 s; "Rigenera" del lingotto con due forme 70–80 s.

## Configurazione

Sezione `HoldsSplitter` in `src/HoldsSplitter.Api/appsettings.json` (classe `HoldsSplitterOptions` del nucleo); per la riga di comando, variabili d'ambiente `HoldsSplitter__<Chiave>`. I percorsi relativi si intendono rispetto alla cartella dello strumento, trovata in quest'ordine: `ToolRoot`, variabile `HOLDS_SPLITTER_ROOT`, ricerca risalendo dalla cartella dell'eseguibile e poi dalla cartella di lavoro di una cartella che contiene `HoldsSplitter.sln` e `worker/holds_worker`.

| Chiave | Predefinito |
|---|---|
| `ToolRoot` | (ricerca automatica) |
| `SessionsRoot` | `sessions` |
| `PythonPath` | `.venv/Scripts/python.exe` |
| `WorkerDirectory` | `worker` |
| `ReconstructionTimeoutMinutes` | 10 |
| `MaxParallelReconstructions` | 2 |
| `WebDistPath` | `../../web/dist` (relativo alla cartella del progetto API) |

## Versioni fissate

- .NET: `net8.0`; SharpGLTF.Core 1.0.0; xunit 2.7.1; xunit.runner.visualstudio 2.5.8; Microsoft.NET.Test.Sdk 17.10.0; Microsoft.AspNetCore.Mvc.Testing 8.0.5. File `packages.lock.json` generati come nell'applicazione principale.
- Web: three 0.161.0; @types/three 0.161.0; vite 5.2.0; typescript 5.4.5; vitest 1.6.0.
- Python (vedi `worker/requirements.txt`): pymeshlab 2025.7.post1 (basato su MeshLab 2025.07d); numpy 2.4.6; scipy 1.17.1; opencv-python-headless 5.1.0.95 (foto: lettura, SIFT, PnP, calibrazione); pytest 9.2.0; più le dipendenze transitive.

## Verifiche di libreria

Eseguite in fase 0 con prove reali. Le prove restano come test e falliscono se una versione diversa cambia nomi o comportamenti:

- PyMeshLab: `worker/tests/test_pymeshlab_filters.py`;
- SharpGLTF: `tests/HoldsSplitter.Core.Tests/SharpGltfWriteApiTests.cs`.

### PyMeshLab 2025.7.post1

I filtri sono metodi di `pymeshlab.MeshSet`. Valori assoluti: `pymeshlab.PureValue(x)`, in unità della mesh; `pymeshlab.PercentageValue(p)` è in percentuale della diagonale dell'ingombro. Il vecchio nome `AbsoluteValue` non esiste. L'elenco completo dei parametri si ottiene con `pymeshlab.print_filter_parameter_list("<nome>")`.

| Passo §6.8 | Filtro | Parametri principali (predefinito) | Esito della prova |
|---|---|---|---|
| Creazione della mesh | `pymeshlab.Mesh(vertex_matrix=…, face_matrix=…, v_normals_matrix=…, v_color_matrix=…)`, poi `ms.add_mesh(mesh, nome)` | colori RGBA float 0–1 (N×4) | ok |
| Lettura e scrittura PLY | `ms.load_new_mesh(path)`; `ms.save_current_mesh(path, binary=True, save_vertex_color=True, save_vertex_normal=…, save_face_color=False, save_wedge_texcoord=False)` | — | legge PLY binario con posizioni float32 e colore uint8 (formato di `raw.ply`); in scrittura le posizioni sono in **double** |
| 1, 3. Selezione di vertici | `compute_selection_by_condition_per_vertex` | `condselect: str` ('(q < 0)'), espressione muparser su `x y z`, ad es. `"z < 1.5"`, `"(x-a)^2+(y-b)^2+(z-c)^2 < r^2"` | ok |
| 1, 3. Eliminazione dei vertici selezionati | `meshing_remove_selected_vertices` | nessuno | ok: elimina anche le facce incidenti. Esiste anche `meshing_remove_selected_vertices_and_faces` |
| 2, 7. Componenti connesse | `generate_splitting_by_connected_components` | `delete_source_mesh: bool` (False) | ok: aggiunge una mesh per componente dopo la sorgente |
| 2, 7. Rimozione componenti piccole | `meshing_remove_connected_component_by_face_number` | `mincomponentsize: int` (25), `removeunref: bool` (True) | ok |
| | `meshing_remove_connected_component_by_diameter` | `mincomponentdiag: PercentageValue\|PureValue` (10%), `removeunref` (True) | ok |
| | `compute_selection_by_small_disconnected_components_per_face` | `nbfaceratio: float` (0.1), `nonclosedonly: bool` (False), `nbneighbors: int` (16) | ok. Per la regola "componenti con almeno il 2% dell'area della più grande" conviene comunque misurare l'area per componente (split + `get_geometric_measures()["surface_area"]`), perché i filtri lavorano su numero di facce o diametro |
| 4. Normali dai triangoli | `compute_normal_per_face`; `compute_normal_per_vertex` | `weightmode: str` ('Simple Average'; anche 'By Angle', 'By Area', 'As defined by N. Max') | ok, normali verso l'esterno se i triangoli sono orientati correttamente |
| 4. Normali per nuvole senza facce | `compute_normal_for_point_clouds` | `k: int` (10), `smoothiter: int` (0), `flipflag: bool` (False), `viewpos: ndarray[3]` ([0,0,0]) | ok |
| 4. Riduzione a griglia della nuvola | `generate_sampling_clustered_vertex` | `threshold: PercentageValue\|PureValue` (1%) = lato della cella, `sampling: str` ('Closest to center' oppure 'Average'), `selected: bool` (False) | crea una nuova mesh senza facce. **Il colore non viene conservato** (`has_vertex_color()` è False). Con 'Average' **le normali sono sommate e non normalizzate** (lunghezza fino a 2): vanno rinormalizzate |
| 4. Alternativa che conserva il colore | `generate_simplified_point_cloud` | `samplenum: int` (1000), `radius: PercentageValue\|PureValue` (0%), `bestsampleflag` (True), `bestsamplepool` (10), `exactnumflag` (False), `exactnumtolerance` (0.005) | ok: disco di Poisson, colore e normali unitarie conservati |
| 6. Poisson schermata | `generate_surface_reconstruction_screened_poisson` | `depth: int` (8), `fulldepth` (5), `cgdepth` (0), `scale: float` (1.1), `samplespernode: float` (1.5), `pointweight: float` (4), `iters` (8), `confidence: bool` (False), `preclean: bool` (False), `threads` (numero di core), `visiblelayer` (False) | ok: crea una nuova mesh, che diventa la corrente. Semisfera con base di punti a normale −Z, depth 7: volume entro il 10% di quello atteso |
| 7. Facce degeneri | `meshing_remove_null_faces` | nessuno | ok |
| 7. Duplicati | `meshing_remove_duplicate_faces`; `meshing_remove_duplicate_vertices` | nessuno | ok |
| 7. Vertici non referenziati | `meshing_remove_unreferenced_vertices` | nessuno | ok |
| 7. Vertici vicini | `meshing_merge_close_vertices` | `threshold: PercentageValue\|PureValue` (1%) | ok |
| 8. Decimazione quadrica | `meshing_decimation_quadric_edge_collapse` | `targetfacenum: int`, `targetperc: float` (0), `qualitythr` (0.3), `preserveboundary` (False), `boundaryweight` (1), `preservenormal` (False), `preservetopology` (False), `optimalplacement` (True), `planarquadric` (False), `planarweight` (0.001), `qualityweight` (False), `autoclean` (True), `selected` (False) | ok con `preservetopology=True`: da circa 14.400 a 2.000 facce o meno, nessun bordo aperto dopo la decimazione |
| 9. Levigatura Taubin | `apply_coord_taubin_smoothing` | `lambda_: float` (0.5, con trattino basso), `mu: float` (−0.53), `stepsmoothnum: int` (10), `selected: bool` (False) | ok. **Con `selected=True` agisce sulle facce selezionate**: la sola selezione di vertici non basta, perché senza facce selezionate vengono mossi tutti i vertici. Dopo `compute_selection_by_condition_per_vertex` serve `compute_selection_transfer_vertex_to_face(inclusive=True)` |
| 9. Selezione da vertici a facce | `compute_selection_transfer_vertex_to_face` | `inclusive: bool` (True) | ok. Prova: 746 vertici selezionati; `inclusive=True` seleziona 1.427 facce, `inclusive=False` 1.553 |
| Chiusura buchi | `meshing_close_holes` | `maxholesize: int` (30, in numero di spigoli del bordo), `selected` (False), `newfaceselected` (True), `selfintersection` (True), `refinehole` (False), `refineholeedgelen` (3%) | ok: semisfera aperta (48 spigoli di bordo) chiusa |
| Riparazioni | `meshing_repair_non_manifold_edges` | `method: str` ('Remove Faces') | solo elencato, non provato |
| | `meshing_repair_non_manifold_vertices` | `vertdispratio: float` (0) | solo elencato, non provato |
| Misure geometriche | `get_geometric_measures()` → dict | chiavi verificate: `bbox`, `surface_area`, `mesh_volume`, `center_of_mass`, `total_edge_length` | ok |
| Misure topologiche | `get_topological_measures()` → dict | chiavi verificate: `vertices_number`, `edges_number`, `faces_number`, `boundary_edges`, `connected_components_number`, `is_mesh_two_manifold`, `number_holes`, `genus`, `non_two_manifold_edges`, `non_two_manifold_vertices` | ok |
| Ingombro | `ms.current_mesh().bounding_box()` → `min()`, `max()`, `dim_x()`… | — | ok |

Accesso ai dati della mesh: `vertex_matrix()`, `face_matrix()`, `vertex_normal_matrix()`, `vertex_color_matrix()`, `has_vertex_color()`, `vertex_number()`, `face_number()`, `selected_vertex_number()`, `selected_face_number()`. Non esiste `has_vertex_normal()`.

Il trasferimento dei colori (passo 10) e la metrica `reconstructedAreaRatio` restano in NumPy/SciPy (`scipy.spatial.cKDTree`), come previsto dal piano: non dipendono da filtri PyMeshLab.

### SharpGLTF.Core 1.0.0: scrittura GLB

Prova riuscita: mesh con due primitive e due materiali, attributi `POSITION`, `NORMAL`, `COLOR_0`, indici `uint32`, `baseColorFactor`, `metallicFactor`, `roughnessFactor`, salvata e riletta sia con SharpGLTF sia leggendo direttamente il blocco JSON del GLB.

Il pacchetto Core non contiene le estensioni comode del Toolkit (`WithVertexAccessor`, `WithPBRMetallicRoughness(...)` con argomenti, `MeshBuilder`): buffer view e accessor vanno creati a mano. Sequenza verificata:

```csharp
var model = ModelRoot.CreateModel();

// Materiale
var material = model.CreateMaterial("grip");
material.InitializePBRMetallicRoughness();
var baseColor = material.FindChannel("BaseColor")!.Value;   // MaterialChannel è una struct
baseColor.Color = new Vector4(r, g, b, 1f);                   // lineare -> baseColorFactor
var mr = material.FindChannel("MetallicRoughness")!.Value;
mr.SetFactor("MetallicFactor", 0f);                           // -> metallicFactor
mr.SetFactor("RoughnessFactor", 0.9f);                        // -> roughnessFactor

// Attributo di vertice float32
var view = model.UseBufferView(bytes, 0, null, 0, BufferMode.ARRAY_BUFFER);
var accessor = model.CreateAccessor();
accessor.SetVertexData(view, 0, count, DimensionType.VEC3, EncodingType.FLOAT, false);

// Indici uint32
var indexView = model.UseBufferView(indexBytes, 0, null, 0, BufferMode.ELEMENT_ARRAY_BUFFER);
var indexAccessor = model.CreateAccessor("indices");
indexAccessor.SetIndexData(indexView, 0, indexCount, IndexEncodingType.UNSIGNED_INT);

// Primitiva: una per materiale, nella stessa mesh
var mesh = model.CreateMesh("hold");
var primitive = mesh.CreatePrimitive();
primitive.DrawPrimitiveType = PrimitiveType.TRIANGLES;
primitive.SetVertexAccessor("POSITION", positionAccessor);
primitive.SetVertexAccessor("NORMAL", normalAccessor);
primitive.SetVertexAccessor("COLOR_0", colorAccessor);        // VEC4 float, bianco
primitive.SetIndexAccessor(indexAccessor);
primitive.Material = material;

model.UseScene("scene").CreateNode("hold").Mesh = mesh;       // nodo senza trasformazione
model.SaveGLB(path);                                          // oppure WriteGLB(Stream)
```

Osservazioni:

- `min` e `max` di `POSITION` risultano scritti nel file senza chiamate esplicite (verificato sul JSON); `Accessor.UpdateBounds()` è comunque disponibile.
- Il nodo creato non ha la proprietà `matrix`: la trasformazione è l'identità.
- Lettura: `ModelRoot.Load(path)`, `primitive.GetVertexAccessor("POSITION").AsVector3Array()`, `AsColorArray(1f)`, `primitive.GetIndices()`, `GetTriangleIndices()`, `channel.GetFactor("RoughnessFactor")`.
- `ModelRoot.GetJSON(bool)` è obsoleto e la compilazione lo rifiuta come errore (CS0619); al suo posto c'è `GetJsonPreview()`.

L'API è sufficiente per l'export del §6.10: lo scrittore GLB scritto a mano non serve.

## Scostamenti dal piano

### Levigatura della presa e gomma (motore)

**Levigatura della presa** (`hold.json` → `shapeSmoothing`; si applica subito, `recon.ply` non viene riscritto; vale anche con "prese lucide" spento). Codice: `HoldsSplitter.Core/Smoothing/HoldSmoothing.cs` e, identico al bit, `web/src/holds/holdSmoothing.ts` (dati condivisi in `tests/shared/hold-smoothing-parity.json`; si rigenerano con `HOLDS_SPLITTER_WRITE_PARITY=1` solo se l'algoritmo cambia in entrambi).

- Filtro: diffusione implicita con laplaciano cotangente (pesi negativi a 0) e masse di area; un passo S = (M + tL)⁻¹M, risultato H = 2S² − S⁴ = 1 − (1 − S²)², piatto al second'ordine sulle forme larghe e ripido sulle onde corte. t = 0,8477·(λc/2π)² dà risposta 1/2 alla scala λc. Gradiente coniugato con Jacobi, tolleranza relativa 10⁻⁷.
- Potenziometro 0–100 → scala λc lineare a tratti: 1 → 1,5 mm (grana), 25 → 4, 50 → 8, 75 → 18, 100 → 40 mm (onde di qualche centimetro); 0 = spenta. Scelta per avere la grana nella prima metà della corsa e le onde larghe nell'ultima; oltre 40 mm la presa perde forma (prova a 60 mm: −11% di volume prima della correzione).
- Spigoli, tacche e fori (sempre protetti): tensore medio delle normali dei triangoli entro un raggio, misura F = somma dei minori principali (0 su superfici lisce anche se rumorose, f(1 − f)·sin²α vicino a uno spigolo di angolo α). Due scale: 2 mm con la soglia della sensibilità (0,22 − 0,0021·s: predefinita 50 → circa 43°) e 6 mm con soglia fissa 60° (spigoli netti e fori, non disattivabile); gruppi sotto 12 vertici ignorati (rumore). I vertici riconosciuti restano fermi al bit. La fascia protetta attorno a uno spigolo a 90° è larga circa ±2–3 mm: lì la superficie non viene levigata.
- Base e gonna (Z ≤ quota del taglio dell'ultima ricostruzione) ferme al bit; nessun vertice sotto Z = 0. Volume conservato: dopo il filtro i vertici liberi si spostano lungo la normale con un peso liscio (S applicato a "libero = 1") fino al volume iniziale (due passi).
- Area facoltativa: tratti `leviga` (se ce n'è almeno uno si muove solo l'interno) e `proteggi` (interno fermo).
- Misure (`smoothing` → `hold.metrics`): spostamento rms e massimo, vertici liberi/spigoli/base/area, volume prima, dopo il filtro e finale, iterazioni, avvertenza "forma regolare, non necessariamente vera".
- Ordine di tutte le levigature: "liscia qui" e Taubin della ricostruzione nel worker (come prima), poi sulla mesh salvata la levigatura della presa e infine quella della zona lucida (che tiene fermo il grip al bit e rifinisce partendo dalla forma già regolare; nell'ordine inverso la levigatura della presa muoverebbe di nuovo il grip).
- Chiavi: `PhotoTransfers.AppearanceKey` e `previewKey` (browser) ricevono `|leviga:<chiave>` / `-s<chiave>` solo se la levigatura è accesa: le prese che non la usano tengono le chiavi di sempre. `view.glb` resta la ricostruzione non levigata.

**Gomma** (`hold.json` → `reconstruction.eraserStrokes`, messa a punto: vale con "Rigenera la presa"; differenze, "annulla le modifiche" e 422 come le altre). Tratti = spezzate di centri (mm, riferimento della presa) con raggio; volume = unione delle capsule (sfera con un centro solo). Id `g<n>` mai riusati (`eraserNextNumber`), punti arrotondati al centesimo di mm e compattati con Douglas–Peucker (tolleranza 5% del raggio). Limiti: raggio 0,3–30 mm, 300 tratti, 2.000 punti per tratto, 20.000 in tutto. Stessa regola in `BrushStrokes` (C#), `web/src/holds/strokes.ts` e `worker/holds_worker/eraser.py`. Per l'anteprima nel browser `eraserPreviewTriangles` (strokes.ts) toglie i triangoli toccati dai tratti e anche quelli della base (z = 0) sotto i tratti o vicini a ciò che si toglie, se in pianta non c'è più superficie sopra: approssima il restringimento dell'impronta che il worker fa davvero.

- Worker, dopo il taglio e le componenti: tolti i triangoli con un vertice o il baricentro dentro un tratto (stessa regola dell'anteprima), poi i pezzi rimasti staccati dalla loro parte (si tiene il più grande, con avviso).
- Impronta della base: parte da quella della scansione intera e perde le celle che stanno sotto un tratto o sotto un punto tolto e non hanno più dati della scansione entro 1 mm in pianta; i pezzi di base isolati sotto il 5% del più grande sono tolti. La stessa esclusione vale per l'impronta della zona lucida (la chiusura morfologica non la riporta dentro). Le forme dalla foto lavorano sulla scansione rimasta.
- I bordi lasciati dalla gomma non contano come "bordi aperti". La richiusura (vertici lontani più di 1 mm dalla scansione rimasta ed entro 3 mm da un punto tolto: proprietà `erased`, attributo `_ERASED`) è voluta: non conta per la soglia della superficie ricostruita e diventa una nota.
- `metrics.json` → `eraser`: `enabled`, `applied`, `strokes`, `removedPoints`, `removedAreaMm2`, `removedAreaRatio`, `removedVolumeMm3` (stima: volume sotto la parte tolta meno quello sotto la richiusura), `footprintBeforeMm2`, `footprintAfterMm2`, `detachedPieces`, `detachedAreaMm2`, `erasedVertexRatio`, `erasedSurfaceAreaRatio`, `reconstructedAreaRatioOutsideIntended`, `warnings` (parte grande oltre il 20% della superficie, pezzi staccati). Senza tratti: `{ "enabled": false }` e nient'altro cambia.

### Zona lucida come superficie tesa (`glossyFill`) e dettaglio della presa a pannelli

- Passo facoltativo `glossyFill` della ricostruzione (`worker/holds_worker/glossyfill.py`), spento se l'oggetto manca in `params.json`. In pianta (celle di 1 mm) la copertura è contata solo sui triangoli "buoni" (spigolo ≤ max(1 mm, 4 × mediana)). Zona = celle dell'impronta con copertura sotto `coverageThreshold` nella finestra `coverageWindowMm`, area ≥ `minAreaMm2`, coperta almeno al 30% da dati qualsiasi (i buchi puri restano alla Poisson); sottosquadri esclusi. Isole: `discard`, `keep`, `coherent`. Superficie: membrana (Laplace) con bordo sulle facce (`membrane`, "piana o tesa"); `biharmonic` ("curva o bombata") prosegue la pendenza dei bordi, più adatta a zone tonde o a calotta, ma sul lingotto gonfia. In `recon.ply` la proprietà `filled`, in `metrics.json` il blocco `glossyFill`, con in più `filledSurfaceAreaRatio` (facce con almeno 2 vertici `filled` sulla superficie sopra il taglio) e `reconstructedAreaRatioOutsideFill` (superficie ricostruita fuori da quelle facce).
- **Parametri per presa** in `hold.json` (`settings.glossyFill`): `mode` `auto` (predefinito: acceso se la sessione ha "prese lucide", spento altrimenti), `on`, `off`; `islands` (predefinito `coherent`), `surface` (predefinito `membrane`), e come avanzati `coverageThreshold` (0,5; 0,1–0,9) e `coverageWindowMm` (5; 3–15). Si è scelto `auto` come valore memorizzato, invece di copiare acceso/spento alla creazione della presa, perché così cambiare "prese lucide" vale anche per le prese già estratte senza toccarle una per una; la scelta esplicita per presa resta possibile. `HoldReconstructor` risolve il modo con `session.json` al momento della ricostruzione e registra il valore effettivo in `reconstructedWith.glossyFillEnabled`; senza la chiave (ricostruzioni precedenti al passo) vale spento.
- **Messe a punto da applicare**: non più un sì/no ma l'elenco delle differenze tra parametri salvati e `reconstructedWith` (`Reconstruction.DifferencesFrom`), calcolato a ogni lettura; isole, superficie, soglia e finestra contano solo se il passo è acceso in entrambe. Cambiare "prese lucide" non ricostruisce: le prese in `auto` ricostruite con l'altro valore compaiono con "zona lucida come superficie tesa: accesa → spenta (segue "prese lucide" della sessione)". "Annulla le modifiche" (`revertToLastReconstruction`) riporta i parametri a quelli dell'ultima ricostruzione; se nel frattempo "prese lucide" è cambiato, il modo diventa esplicito (`on`/`off`) per restare uguale all'ultima ricostruzione.
- **Regola dello stato automatico**: la soglia "superficie ricostruita oltre il 15% → da rivedere" usa, quando la zona lucida è stata resa tesa, la quota ricostruita **fuori** dalla zona (`reconstructedAreaRatioOutsideFill`): la zona tesa è voluta e non deve da sola mandare la presa da rivedere. La quota della zona tesa diventa una nota informativa (`statusNotes`, che non cambia lo stato), mostrata nel pannello "Presa" e nella riga di comando. Le altre regole (celle senza dati, controlli, bordo) non cambiano: sul lingotto reale la presa resta "da rivedere" per il 37,2% di celle senza dati.
- **Proposta "Lucido dalla zona riempita"** (`web/src/holds/zones.ts`, `labelsFromFilled`): come "Lucido dove manca la scansione" ma sui vertici `filled`; è la proposta principale quando la presa ha la zona riempita.
- **Dettaglio della presa a pannelli** (`web/src/screens/holdsScreen.ts`, logica pura in `web/src/holds/refine.ts`): barra della forma fissa in alto con le messe a punto, "Rigenera la presa" e "Annulla le modifiche" (un solo punto per ricostruire, invece del pulsante "Ricostruisci" in fondo al ritocco), poi i pannelli Presa, Forma, Finitura, Anteprima ed export nell'ordine del lavoro. Motivo: prima ritocco della forma e zone stavano nella stessa colonna senza distinguere cosa richiede una ricostruzione (e invalida le zone) e cosa si applica subito; ora ogni pannello lo dichiara con un'etichetta e i parametri della forma si salvano subito ma valgono solo con "Rigenera". L'indicatore "Ricostruita" della griglia diventa "Ricostruita fuori dalla zona lucida" più "Zona lucida tesa" quando il passo ha agito, e la regione unita automaticamente compare tra gli indicatori.
- Prova reale (copia della sessione multicolor f4, lingotto azzurro, regione 85 unita da 3 parti): passo acceso dalla sessione, 79 s (passo 6,9 s); zona 15.484 mm² in pianta, 34,4% della superficie, 62 isole (24 tenute, 38 scartate); superficie ricostruita 21,9% in tutto ma 1,7% fuori dalla zona; deviazione rms 0,55 mm. "Lucido dalla zona riempita" propone grip 78,3%, lucido 21,7%; export con due materiali (17.806 + 2.194 triangoli).

### Identificazione con prese lucide e "aggiungi" che incorpora (dopo la fase 4)

Caso reale: il "lingotto azzurro" della sessione multicolor f4 ha due facce grip ben scansionate e una fascia lucida quasi senza dati; il §6.5 lo spezzava in 3 regioni e "Aggiungi" attorno alla presa creava una quarta regione col solo buco, lasciando le altre tre separate senza avviso.

- **Identificazione consapevole dei buchi** (`Regions/GlossyHoleMerger.cs`, solo con "prese lucide": l'analisi la attiva da `session.json`, "Ricalcola" dall'impostazione della sessione e non da un parametro del client; `regions.json` registra `mergeGlossyHoles`). Dopo il §6.5 e il riempimento dei buchi racchiusi da una sola regione:
  1. "pannello" = celle di sfondo misurate sotto la sporgenza minima, in macchie di almeno 20 mm²; il resto dello sfondo (senza dati, macchie di dati non assegnate, singole celle basse) è "buco";
  2. apertura del buco con un disco di 2 mm di raggio (larghezza minima 4 mm): gli spazi stretti tra prese vicine spariscono e i canali stretti verso il fuori senza dati vengono tagliati;
  3. un buco viene assorbito se non tocca il bordo del raster, ha almeno il 50% di celle senza dati, almeno il **65%** del suo contorno confina con regioni (il resto con il pannello), tocca almeno due regioni con un contatto di almeno 5 mm e il 5% del contatto ciascuna, e non è più grande di 3 volte le regioni che unisce. Le regioni toccate vengono unite (anche a catena) e gli identificativi seguono l'ordine di scansione come prima.
  - Taratura sui dati reali (copie delle sessioni): lingotto con contorno su regioni 0,789 (contatti 441/228/515 celle con le tre parti, 330 con il pannello alle due estremità della fascia), buco 15.877 mm², 1,08 volte le regioni; nessun altro buco di red, black e multicolor (f3, f4 e le sessioni complete) tocca due regioni (il caso più vicino, su black senza apertura, ha 0,175). Risultato su multicolor f4: da 35 a 33 regioni, il lingotto (x 332–600, y 23,5–163,5 mm) è una sola regione con le tre parti e la fascia; le altre 32 regioni sono identiche cella per cella; red e black con le prese lucide attivate restano identiche (31 e 39 regioni).
  - La regione risultante ha `autoMerge` in `regions.json` (parti, area del buco, quota del contorno), mostrato come avviso "da verificare". Il segno resta finché la regione non cambia forma (cambia identificativo) e torna con "annulla".
  - Limite noto: due prese distinte con uno spazio senza dati largo più di 4 mm, chiuso dal pannello solo alle estremità, verrebbero unite: per questo la regione è segnata da verificare.
- **"Aggiungi" incorpora le regioni contenute** (`RegionWorkspace.AddPolygon`): le regioni con almeno il 90% delle celle nel poligono entrano per intero nella nuova regione; quelle toccate in parte restano e sono elencate negli avvisi della risposta (`notices`), mostrati dall'interfaccia. Un poligono senza sfondo ma con regioni intere ora è accettato (equivale a unire); senza né sfondo né regioni intere è ancora rifiutato. Le celle interne sono cercate solo nell'ingombro del poligono. Sulla copia di multicolor f4 il rettangolo attorno al lingotto (x 326–606, y 22,5–166,5 mm) incorpora 47, 49 e 51, lascia separata la 53 (4% dentro) e passa da 35 a 33 regioni.
- Riga di comando: comando `recompute` per ricalcolare le regioni di una sessione dal raster salvato (usato per la taratura).

### Fase 4

Proposta automatica (`Zones/ZoneProposer.cs`):

- Campioni: i vertici non ricostruiti, pesati con un terzo dell'area dei triangoli incidenti **interamente misurati** (tre vertici non ricostruiti). Così la base e le pareti ricostruite non pesano, anche quando un vertice misurato del bordo tocca triangoli ricostruiti. Colori convertiti in Lab (D65).
- Raggruppamento: 2-medie pesate con tre avvii (divisione alla mediana pesata lungo ciascun asse principale), si tiene la divisione migliore.
- "Ben separati" è misurato con due numeri, perché uno solo non distingueva le sfumature graduali dai due colori:
  - **separazione**: distanza tra i centri in unità della deviazione standard media dei due insiemi (distanza di Mahalanobis con la media non pesata delle due covarianze, più 0,25 sulla diagonale per i colori quasi uniformi; un'estensione in 3D dell'indice D di Ashman). Soglia **5,0**;
  - **rapporto di valle**: istogramma pesato per area (48 classi, lisciato 1-2-1) lungo la retta che unisce i centri; il minimo tra i due picchi diviso il picco più basso. Soglia **0,5**: due colori hanno una valle vuota, una sfumatura no;
  - inoltre ΔE tra i centri almeno 6 e ciascun insieme almeno il 10% dell'area misurata.
- Taratura sui sintetici (`ZoneProposalTests`): due toni di rosa separati da uno spigolo, con ombreggiatura, separazione 10,0, proposta corretta al 98,9% dell'area; stesso chiaroscuro e tinta diversa 30,6; cinque casi di sola variazione graduale di luminosità (occlusione 0,45→1, luce di lato, grigio con entrambe, blu con ombra 0,15→1, rosa con ombra solo nella fascia bassa) tutti tra 3,07 e 3,73, senza proposta. La soglia 5 sta circa a metà; va rivista al checkpoint 3 sui modelli reali.
- Candidato lucido: l'insieme più scuro se la differenza di luminosità L* è almeno 5, altrimenti il più saturo (croma).
- Regolarizzazione: etichetta del triangolo per maggioranza dei tre vertici, poi 5 passate sincrone di voto di maggioranza tra i tre vicini per lato (a parità resta l'etichetta attuale). I triangoli senza vertici misurati prendono l'etichetta dei vicini.
- **La proposta non viene salvata dal server**: `POST …/zones/propose` restituisce le etichette e l'interfaccia le applica come modifica non salvata, da correggere e poi salvare con `PUT`. Così una proposta non sovrascrive mai zone già corrette a mano. Nessuna proposta automatica all'attivazione delle prese lucide: ogni presa parte come finitura unica (§6.9).

Conservazione e validità:

- `zones.json` contiene anche il numero di triangoli, l'origine (`proposta` o `manuale`), una revisione (hash di impronta ed etichette) e la quota lucida. L'impronta è lo SHA-256 di `recon.ply` (in memoria per dimensione e data di modifica).
- **Zone non più valide ed export (decisione)**: con le prese lucide attive, una presa le cui zone non corrispondono più a `recon.ply` viene **esclusa** dall'export, con il motivo "Zone grip e lucido non più valide…" tra le escluse, ed è segnata non esportabile in griglia e nella schermata Esporta, finché le zone non vengono rifatte o rimosse. Esportarla a finitura unica in silenzio avrebbe perso la scelta dell'utente; usare le vecchie etichette su una mesh diversa è impossibile. Con le prese lucide disattive le zone sono ignorate e la presa si esporta normalmente.
- In più rispetto al piano: `DELETE …/zones` (torna alla finitura unica). Salvataggio, rimozione e proposta rispondono 409 con le prese lucide disattive; la lettura funziona sempre.
- Cambiare "prese lucide" (o salvare e rimuovere zone) segna da rieseguire lo stadio di export, non ricostruzione ed estrazione.
- L'anteprima vale per la ricostruzione **e** per l'aspetto: `hold.json` ha in più `previewZonesKey` (vuoto per la finitura unica, `zone:<revisione>` con le zone in uso). Salvare o rimuovere zone, o cambiare "prese lucide" su una presa con zone, rende l'anteprima da rigenerare; l'interfaccia la rigenera subito dopo il salvataggio. Le anteprime a finitura unica della fase 3 restano valide.

Export e visualizzatore:

- Le due primitive hanno ciascuna i soli vertici che usano (duplicati lungo il confine), con le normali calcolate sulla mesh intera: sul confine le normali coincidono. Con una sola primitiva che usa tutti i vertici gli indici restano quelli di `recon.ply`, per cui `view.glb` conserva ordine e numero dei triangoli (test `ViewModelKeepsTriangleOrderAndCount` in C# e "il caricatore conserva ordine e numero dei triangoli" in vitest, che passa da `GLTFLoader`).
- Colore del materiale grip: media della zona grip; lucido: media della zona lucida × 0,85; entrambe con la regola del colore medio del worker (vertici non ricostruiti, escluso il 10% più scuro). Una presa tutta in una zona usa il colore medio della presa (§6.8), con il materiale di quella zona. Una zona senza vertici misurati usa il colore medio della presa.
- L'indirizzo della miniatura cambia anche con le zone in uso (`previewKey`): prima la griglia mostrava dalla cache del browser l'anteprima a finitura unica anche dopo il salvataggio delle zone (difetto trovato nella prova nel browser).
- `export.json` e l'esito del lavoro hanno in più `finish` (`unica` o `zone`) e `materials` (nome, colore, ruvidità, triangoli).
- Il colore finale del visualizzatore e l'anteprima usano ora ruvidità 0,9 anche per la finitura unica (in fase 3 era 0,75), come l'export. Le anteprime già fatte non vengono rigenerate per questo.
- Modalità "zone": grip in azzurro e lucido in arancio, mescolati all'80% con il colore di scansione (al 60% le tinte si confondevano con i colori della presa: sulla coppia verde e arancio del sintetico il grip appariva viola), su una copia non indicizzata della geometria (un colore per triangolo). Il colore finale con le zone usa una copia con gli indici raggruppati per materiale e due materiali, come le due primitive dell'export.
- Riempimento: il salto di colore si misura tra **triangoli vicini** (ΔE del colore medio dei tre vertici), non rispetto al triangolo cliccato: una sfumatura non ferma il riempimento, un bordo netto sì. Tolleranza predefinita 8, regolabile da 0,5 a 100. Pennello: triangoli connessi a quello sotto il cursore con il baricentro entro il raggio (predefinito 4 mm, da 0,5 a 50 mm); la connessione evita di dipingere l'altra faccia di una parete sottile. Un tratto di pennello è un solo passo di "annulla".
- La casella "prese lucide" è anche nell'intestazione della schermata Prese, oltre che nelle impostazioni della sessione dell'Identificazione.
- La riga di comando non ha un comando per le zone: l'export usa quelle salvate dall'interfaccia (sopra).

Test:

- Il finto worker ha `TransferScanColors`: il prisma prende il colore del vertice scansionato più vicino in pianta e la base è marcata `reconstructed`, così la presa a due colori del modello sintetico resta a due colori. Sul prisma del finto worker le pareti verticali (fuori dalla superficie misurata) seguono le etichette vicine: le quote d'area della proposta sono riferite alla superficie misurata.
- `PlyWriter` scrive anche le proprietà di vertice aggiuntive (`reconstructed`), che servono ai test delle zone.

### Fase 4, aggiunte richieste dall'utente: levigatura della zona lucida e "Lucido dove manca la scansione"

- **Levigatura della zona lucida senza nuova ricostruzione (scostamento voluto dall'utente dalla riga "Ritocco delle prese" del §3, dove ogni ritocco rifà la ricostruzione).** Rifare la ricostruzione con più levigatura cambierebbe `recon.ply`, e quindi l'impronta, e renderebbe non valide le zone. La levigatura è invece un parametro per presa salvato in `zones.json` (`glossySmoothingIterations`, `glossySmoothingStrength`) e la forma levigata è **derivata**: si ricalcola in modo deterministico da `recon.ply` + etichette + parametro, che non viene mai riscritto. La usano l'export (anche da riga di comando, `HoldZones.FinalMesh` in `HoldExporter`) e l'anteprima; le verifiche dell'export (mesh chiusa, quota minima 0, ingombro, volume positivo) si applicano alla mesh levigata e un errore esclude la presa come le altre verifiche.
- `view.glb` resta la forma di `recon.ply`: il triangolo t resta l'etichetta t e le correzioni locali restano riferite alla ricostruzione. La forma levigata del visualizzatore e dell'anteprima è calcolata nel browser dalla stessa funzione portata in TypeScript (`taubinSmooth` in `web/src/holds/zones.ts`, stesse operazioni in doppia precisione nello stesso ordine di `ZoneSmoothing.SmoothPositions`; i test C# e vitest controllano gli stessi valori di riferimento sul lingotto sintetico). Così l'anteprima dal vivo non richiede il server e corrisponde all'export (nel browser le posizioni partono dai metri di `view.glb`, nell'export dai millimetri di `recon.ply`: differenze sotto il micrometro).
- Viste: "Colore finale" e "Zone" mostrano la forma levigata, "Colori di scansione" e "Parti ricostruite" quella di `recon.ply` (le prime due sono l'aspetto finale, le altre servono a controllare la ricostruzione). Le correzioni locali si indicano solo sulla forma della ricostruzione: sceglierle con la forma levigata visibile riporta ai colori di scansione, e un clic con la forma levigata visibile viene rifiutato con un messaggio. Gli strumenti delle zone (pennello, riempimento) funzionano anche sulla forma levigata, perché lavorano per indice di triangolo.
- Confine: i vertici sul confine tra grip e lucido restano **fermi**, come quelli della base. Muoverli deformerebbe i triangoli grip che li usano; tenendoli fermi la zona grip resta identica al bit (verificato nei test e sull'export della prova nel browser) e non serve alcun vincolo in più. Effetto: la fascia lucida resta "cucita" al grip lungo il confine, anche dove il confine stesso è ruvido.
- Base: i vertici con Z ≤ 0,001 mm restano fermi e la Z dei vertici mobili non scende mai sotto 0 (limitata dopo ogni passo), quindi la base resta piana a Z = 0.
- **Intensità, secondo valore oltre le passate (valutato come richiesto)**: con il solo filtro di Taubin, sulla prova nel browser 60 passate lasciavano ben visibili i bozzi del lingotto (Taubin per costruzione non attenua le ondulazioni larghe e non sgonfia), mentre il laplaciano semplice li appiattisce ma su una fascia stretta che scavalca uno spigolo abbassa il ripiano (test `StrongSmoothingFlattensMoreAndKeepsTheRules`: ruvidità 0,912 → 0,540 mm con "normale", 0,320 mm con "forte"; scarto dal piano vero 0,921 → 0,367 mm con "normale", 0,845 mm con "forte"). Le due cose non si ottengono con lo stesso filtro, quindi l'intensità è un secondo valore: `normale` (predefinita, Taubin λ 0,5 e μ −0,53) o `forte` (solo λ 0,5). Le passate restano da 0 a 100.
- La revisione delle zone include la levigatura solo se le passate sono più di 0 (e l'intensità solo se è "forte"): le revisioni, e quindi le anteprime, delle zone salvate prima di questa aggiunta restano valide. La chiave della miniatura (`previewKey`) include passate e intensità. `export.json` ha in più `glossySmoothingIterations` e `glossySmoothingStrength`.
- Con "Prese lucide" disattivo la levigatura non si applica (le zone non si usano): l'export usa `recon.ply` com'è.
- **"Lucido dove manca la scansione"**: funzione pura `labelsFromReconstructed` in `zones.ts`. Triangolo lucido se almeno 2 dei 3 vertici sono ricostruiti (attributo `_RECONSTRUCTED` di `view.glb`, cioè la proprietà `reconstructed` di `recon.ply`); i triangoli con tutti e tre i vertici a Z ≤ 0,001 mm sono la base e restano grip, anche durante il voto. Poi 5 passate di voto di maggioranza come la proposta (`majoritySmooth`, porting di `ZoneMeshTools.MajoritySmooth`). È lato browser perché lavora su dati già nel visualizzatore e produce una modifica non salvata, come la proposta.
- Nota della proposta: il testo "separazione …, soglia …" si aggiunge solo se il messaggio del server non riporta già la separazione (`describeProposal`, con test), così non compare due volte.
- Modello sintetico: l'opzione `IncludeNoisyBandHold` (`synthetic --noisy-band`) aggiunge il lingotto con la fascia lucida rumorosa e il buco senza dati. È spenta per impostazione predefinita: il modello e i test esistenti non cambiano. Il test `NoisyBandHoldAddsOneRegionOnly` controlla che con l'opzione ci sia una regione in più e meno di 150.000 triangoli. I test del nucleo usano anche un lingotto più piccolo costruito direttamente (`ZoneTestMeshes.NoisyBandIngot`, lo stesso in vitest).

### Fase 3

Nucleo e API:

- **Riferimento del visualizzatore**: `view.glb` usa la stessa convenzione dei GLB esportati (riferimento della presa del §5.1 in metri, Z uscente dalla parete, nessuna trasformazione di nodo). Il punto cliccato torna ai millimetri della presa con un solo fattore 1000, senza specchiature né scambi di assi (`HoldViewFrame` nel nucleo, `web/src/holds/viewFrame.ts` nell'interfaccia, con gli stessi valori di riferimento nei test). Il visualizzatore tiene l'asse Y della presa verso l'alto dello schermo, come la vista dall'alto. `view.glb` ha il materiale bianco, i colori di scansione per vertice e l'attributo `_RECONSTRUCTED`; il colore finale lo applica il visualizzatore.
- La ricostruzione scrive prima su `recon.new.ply` e `metrics.new.json`: se viene annullata, la ricostruzione precedente resta intatta. Un annullamento segna lo stadio `interrupted`.
- `hold.json` ha in più `autoStatus` (stato calcolato dall'ultima ricostruzione, ripristinabile con `status: "auto"`), `reconstructedWith` (parametri dell'ultima ricostruzione, per segnalare i ritocchi non applicati) e `previewOfReconstruction` (l'anteprima vale solo per la ricostruzione con cui è stata fatta: una nuova ricostruzione o estrazione la rende obsoleta e cancella `preview.png` e `view.glb`).
- Limiti dei ritocchi (422 oltre): taglio 0,5–10 mm, levigatura 0–50 iterazioni, triangoli 15.000–30.000, raggio 0,5–40 mm, al più 40 correzioni, centro entro 1 m dall'origine. Centri e raggi sono arrotondati al centesimo di mm.
- L'export rifiuta una cartella `Hold<n>` già esistente anche nel caso (teorico) di una corsa con un altro processo; copia l'anteprima attuale come `PREV_hold<n>.png` e, se manca, lo segnala tra gli avvisi della presa. L'interfaccia genera le anteprime mancanti prima di avviare l'export. La destinazione dev'essere un percorso assoluto; si crea al più l'ultima cartella. `export.json` accumula tutti gli export della sessione.
- Il server controlla le anteprime decodificando il PNG (`Imaging/PngReader.cs`): 1280×720, con canale alfa, almeno un pixel trasparente (fondo) e non tutto trasparente.
- Le prese delle regioni eliminate o divise restano su disco ma non compaiono più nell'elenco e non vengono esportate (l'export considera solo le regioni attuali con impronta invariata).
- `labels-preview.png` non è più riscritto a ogni modifica delle regioni: viene cancellato e rigenerato alla prima richiesta (residuo b della fase 2).
- Gli avvisi della fase 1 (proporzione, scala, tempo massimo del worker, verifiche dell'export) usano ora la virgola decimale (residuo c).
- **Angoli del pannello fuori dal raster (residuo a): non fatto.** Il server accetta angoli ovunque, ma la vista dall'alto mostra solo il raster, quindi non si può cliccare oltre. Servirebbe un'immagine dei dintorni del rettangolo prodotta dall'analisi; rimandato per non allargare la fase.

Test:

- Il finto worker dei test (`tests/HoldsSplitter.Core.Tests/FakeWorker.cs`) è collegato anche al progetto dei test dell'API e sostituisce `IReconstructionWorker` con `ConfigureTestServices`. Ha un ritardo facoltativo che rispetta l'annullamento.
- Il test di collegamento ha due casi in più: la correzione "riempi" indicata sulla punta del braccio lungo della L agisce lì (vertici ricostruiti vicino al punto, non sull'altro braccio) e l'annullamento termina davvero il processo Python.

Interfaccia:

- Rotte `#/sessione/<id>/prese`, `#/sessione/<id>/prese/<presa>`, `#/sessione/<id>/esporta`.
- In più rispetto al piano: modalità "parti ricostruite" del visualizzatore (vertici con `reconstructed`), utile per decidere dove riempire o lisciare.
- L'anteprima è disegnata nel colore finale, con la camera dal lato uscente dalla parete, leggermente dal basso e di lato; renderer con canale alfa, colore di pulizia trasparente, nessun piano d'appoggio.
- `vite.config.ts`: soglia dell'avviso sulla dimensione dei blocchi alzata a 900 kB, perché three.js da solo supera i 500 kB.
- **Difetto della fase 2 corretto**: le schermate registravano i gestori di clic e di modifica sul contenitore comune `main`, e non li toglievano lasciando la schermata. Passando dall'Identificazione alle Prese (o da una presa all'altra) i gestori della schermata precedente reagivano ancora: un cambio di stato poteva finire sulla presa vista prima, i campi del ritocco venivano mandati anche come impostazioni della sessione, "Elimina" partiva due volte. Ora ogni schermata riceve un contenitore nuovo (`main.ts`), e l'Identificazione non aggiorna più la pagina se è già stata lasciata quando arriva una risposta.
- Gli indicatori "bordi aperti" della griglia sono informativi: il worker conta già il contorno esterno della superficie estratta, quindi quasi ogni presa ne ha uno.
- La barra del lavoro annuncia la fine anche di un lavoro brevissimo avviato dall'interfaccia (prima un lavoro già finito alla prima interrogazione, senza lavori precedenti, non veniva annunciato).

### Fase 2

Nucleo:

- **Test instabile `HistoryKeepsTenVersions` (difetto del prodotto)**: su Windows un altro processo (antivirus, indicizzatore) può tenere aperto per un attimo un file appena scritto. `File.Move` su `labels.bin` falliva allora con `UnauthorizedAccessException`, e la storia veniva prima ruotata rinominando i file (anche questo fallibile) e lasciata a metà. Correzione: sostituzioni atomiche con brevi ripetizioni (`SafeFile.Replace`, usata da `JsonFiles.WriteAtomic`, `PngWriter`, `HoldExtractor` e dalle regioni); storia con un indice `labels.history/index.json` e file con nomi sempre nuovi, così nessun file viene rinominato o sovrascritto e le cancellazioni sono "al meglio" (i file orfani sono ripuliti dopo); ogni operazione sulle regioni lavora su copie e ripristina lo stato in caso di errore, e la storia registra solo le operazioni riuscite. Le cartelle di storia della fase 1 senza indice sono importate dai file esistenti.
- Una nuova analisi svuota la storia di "annulla": il raster può avere dimensioni diverse e le versioni precedenti non sarebbero più valide. Rieseguire l'analisi (anche per correggere il pannello o la scala) sostituisce quindi le modifiche manuali alle regioni; l'interfaccia lo chiede prima.
- `Recompute` è annullabile come le altre modifiche. "Aggiungi" con un poligono che non contiene celle di sfondo è rifiutato invece di registrare un'operazione vuota.
- Correzioni del pannello (`Panel/PanelCorrection.cs`): gli angoli e i punti della misura di scala sono salvati in `session.json` in coordinate del file GLB, non del pannello, perché il riferimento del pannello cambia a ogni correzione. Il rettangolo dagli angoli è adattato ai quattro punti proiettati sul piano (lati opposti mediati), mantenendo l'orientamento automatico. La misura di scala ha precedenza sulla scelta del lato (`scaleSource` = `misuraUtente`). `panel.json` ha il campo in più `rectangleSource` (`automatico` o `angoliUtente`).
- Un'analisi annullata dall'utente finisce nello stato `interrupted` (rilanciabile), come una interrotta dalla chiusura del server.
- Il riepilogo dell'analisi e l'avviso della misura di scala usano la virgola decimale (`ItalianNumbers`: il progetto gira in globalizzazione invariante, quindi non si può usare la cultura `it-IT`). Gli avvisi della fase 1 restavano con il punto decimale (corretto in fase 3).

API:

- Il lato della cella è un parametro della sessione (`cellMm`, `null` = automatico) anche via API: serve ai test e alle prove con il modello sintetico (cella 1,2 mm).
- `PATCH` accetta solo le chiavi elencate sopra; quelle che cambiano pannello o scala segnano l'analisi "da rieseguire" senza rilanciarla. `expectedHolds` aggiorna subito il confronto in `regions.json`.
- `AllowedHosts` è limitato a `127.0.0.1;localhost` (difesa dal DNS rebinding: l'API legge e cancella file locali).
- Le modifiche alle regioni non passano dal gestore dei lavori: durano frazioni di secondo sui raster di prova e sono sincrone, come prevede il "salvate subito" del §5.3.
- Nessun worker Python finto nei test di questa fase: non c'è ancora un'API di ricostruzione. I test dell'API usano un modello sintetico in una cartella temporanea; i test di stato (`/api/health`) usano anch'essi una radice delle sessioni temporanea per non toccare `sessions/`.

Interfaccia:

- three.js resta tra le dipendenze ma non è usato in questa fase: la vista dall'alto è un canvas 2D con le immagini PNG del server e la sovrapposizione delle etichette calcolata da `labels.bin`.
- "Conferma e dividi" è presente ma disattivato fino alla fase 3.

Repository:

- `.gitignore`: la regola `sessions/` era senza ancora e, con `core.ignorecase=true`, escludeva anche `src/HoldsSplitter.Core/Sessions/`. È diventata `/sessions/`.

### Fase 1

Algoritmi:

- **Lati del pannello (§6.2 passo 4)**: i lati **non** sono misurati con i percentili 0,5 e 99,5. I percentili contano i vertici, quindi dove la scansione è più rada tagliano via pannello vero: su Red la fascia destra ha circa 2 vertici per cella contro 5 della media e il rettangolo risultava stretto di circa 30 mm (proporzione 2,086, prese tagliate dal bordo destro). La correzione con la divisione per 0,99 valeva solo a densità uniforme ed è stata tolta. Procedura attuale:
  1. sui campioni si adatta una superficie quadratica nel piano (fasce di 3, 1,5, 0,6 e 0,6 soglie del piano) e si separano i campioni del pannello (entro una soglia dalla superficie) da quelli delle prese (oltre due soglie sopra);
  2. l'angolo è quello del rettangolo di area minima dei soli campioni del pannello (percentili approssimati, passo 0,25° su ±45°: qui i percentili vanno bene, perché servono solo a confrontare angoli);
  3. ogni bordo è misurato in 60 fasce trasversali: in ogni fascia si parte dalla mediana e si avanza verso il bordo finché i campioni (pannello e prese) restano contigui, cioè senza buchi più larghi dell'8% del lato; il bordo della fascia è l'ultimo campione di pannello raggiunto. È un estremo, non un percentile: dipende dalla presenza dei dati, non dalla loro densità;
  4. le fasce con campioni di presa entro il 2% del lato dal bordo trovato sono scartate, perché lì il bordo vero è coperto da una presa o la presa sporge; il bordo è la mediana delle fasce rimaste (tutte le fasce se ne restano meno di 6).

  Così una presa che sporge oltre il bordo non sposta il rettangolo, e i dati staccati dal pannello (oltre il buco massimo) sono ignorati. Sui sintetici: fascia di 60 mm con circa 10 volte meno vertici, scala entro lo 0,01%; presa sporgente di 15 mm, scala entro lo 0,01%. Il vecchio metodo dava +4,7% nel primo caso.
- **Raster (§6.3)**: oltre a `height.bin` e `count.bin` viene scritto `color.bin` (colore del vertice più alto per cella): serve a statistiche di colore delle regioni e all'ortofoto senza ripassare il GLB.
- **Ricostruzione (§6.8)**, scelte emerse dalle prove sui modelli sintetici:
  - oltre ai punti di base a normale −Z, il worker aggiunge una "gonna" di punti: l'anello più basso della presa estruso in verticale fino a Z = 0 con normali orizzontali. Senza, la Poisson gonfiava la presa alla base oltre il contorno;
  - la maschera della base è erosa di una cella e intersecata con il contorno di estrazione; se la maschera fallisce si usa l'inviluppo convesso dell'anello;
  - la base e la verifica `footprintInsideContour` usano il **contorno di estrazione** (regione allargata del margine di 3 mm), non quello della regione: la mesh grezza arriva fino al margine. La verifica ammette 2 mm di tolleranza sull'ingombro del contorno;
  - `reconstructedAreaRatio` conta l'area dei triangoli sopra la quota di taglio a più di 1 mm dalla mesh grezza: la fascia sotto il taglio è sempre ricostruita per costruzione e non viene contata;
  - la memoria di picco è misurata dal worker stesso (`peakMemoryMb` in `metrics.json`): il `python.exe` della `.venv` su Windows è un lanciatore che avvia un processo figlio, quindi la misura dal lato C# vedeva solo pochi MB. Il lanciatore C# riporta il massimo tra le due.
- **Stato automatico**: una presa è "da rivedere" anche quando la regione tocca il bordo del pannello (oltre ai criteri del §6.8: verifiche fallite, superficie ricostruita oltre il 15%, oltre il 10% di celle senza dati).
- **Export (§6.10)**: il GLB viene scritto e verificato prima in `holds/<id>/export.glb` nella sessione, poi copiato nella nuova cartella `Hold<n>`; se la verifica fallisce non viene creata nessuna cartella. La verifica "mesh chiusa" salda i vertici per posizione, perché le normali per vertice non lo impediscono.

Riga di comando e configurazione:

- Scala dal lato corto (`--scale-from short`): alternativa non prevista dal §6.3, richiesta dal coordinatore dopo la prova leggera (proporzione misurata 2,086 e 2,093 su Red e Multicolor contro 2,143 dichiarata, prese tagliate dal bordo destro del raster). Il predefinito resta il lato lungo. L'avviso sulla proporzione del §6.3 ha la stessa soglia, ma il testo aggiunge la scala alternativa.
- Diagnostica dei dati fuori dal rettangolo (`outsideData` in `panel.json` e avviso), aggiunta per lo stesso motivo. Dettagli: sono esaminati solo i vertici entro 150 mm dal rettangolo (oltre è sfondo della scansione) e al più 4 milioni di candidati (oltre, i conteggi sono per difetto e c'è un avviso); l'altezza è calcolata dopo l'adattamento della superficie, estrapolata fuori dal rettangolo. La soglia dell'avviso è espressa come area (25 mm², almeno 50 vertici) invece che come numero di vertici, perché la densità dei modelli sintetici è molto più bassa di quella reale. I vertici tra il bordo del rettangolo e il bordo del raster (meno di una cella) sono dentro il raster e non vengono contati.
- Il generatore sintetico ha tre varianti in più per questi test: `CropMaxXMm` (scansione tagliata lungo un lato corto), `ProtrudingHoldMm` (presa che sporge oltre il bordo destro) e `SparseLeftStripMm` (fascia a un'estremità del lato lungo con circa 10 volte meno vertici).
- Opzioni in più rispetto al §11: `analyze --session --min-height --min-area --opening --cell --no-auto-cell --margin --glossy`, `extract --force`, `reconstruct --parallel --timeout-min`, `export --include-review`; comando `synthetic` che scrive il modello sintetico di prova. `--session` permette di scegliere la cartella della sessione; `--cell` fissa il lato della cella e disattiva l'aumento automatico.
- Impostazione `ToolRoot` (e variabile `HOLDS_SPLITTER_ROOT`) per indicare la cartella dello strumento quando la ricerca automatica non basta.
- Il generatore sintetico (§10.1) sta nel nucleo (`HoldsSplitter.Core.Synthetic`) invece che nei test, per poterlo usare dal comando `synthetic`. Le pareti delle prese sintetiche sono inclinate (pendenza 3:1) invece che verticali: con le pareti verticali la mesh campionata a griglia aveva triangoli quasi verticali che il taglio a 1,5 mm eliminava insieme alle pareti.

Test:

- Il test di collegamento è escluso tramite un file `.runsettings` collegato al progetto di test (vedi "Avvio e verifiche").
- Il test "export: due primitive e due materiali con le zone" del §10.2 non c'era: le zone sono della fase 4 (aggiunto in fase 4, `ZoneExportTests`).

### Fase 0

Aggiunte rispetto alla struttura del §8, tutte di scheletro:

- `global.json` e `Directory.Build.props` nella cartella dello strumento, copiati dall'applicazione principale per fissare l'SDK e le impostazioni comuni (`Nullable`, `ImplicitUsings`, file di lock dei pacchetti).
- Endpoint `GET /api/health` e pagina minima dell'interfaccia che lo interroga: servono solo a verificare porta, inoltro di Vite e file statici.
- Chiave di configurazione `HoldsSplitter:WorkerDirectory` (cartella di lavoro del worker) e `HoldsSplitter:WebDistPath` (cartella dell'interfaccia compilata).
- Open3D non installato: in fase 0 non serve. Il piano lo ammette solo come alternativa se PyMeshLab non raggiunge i criteri.
