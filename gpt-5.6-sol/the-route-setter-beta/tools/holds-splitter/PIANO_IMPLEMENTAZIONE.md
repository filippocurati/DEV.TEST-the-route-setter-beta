# Holds Splitter: piano di implementazione

Questo documento è il piano di sviluppo di uno strumento che divide un modello 3D di fotogrammetria, contenente molte prese di arrampicata montate su un pannello, in tanti modelli GLB di singole prese utilizzabili dall'applicazione TheRouteSetter.

Il piano è scritto per l'agente che lo implementerà. Contiene le decisioni già prese con l'utente, le misure ricavate dai modelli di esempio, gli algoritmi con i parametri di partenza, e per ogni fase i criteri con cui stabilire che è finita.

## 1. Come usare questo piano

### 1.1 Ambito di lavoro

- Lavora solo dentro `gpt-5.6-sol/the-route-setter-beta/tools/holds-splitter/`. Tutti i percorsi di questo documento sono relativi a quella cartella, salvo diversa indicazione.
- Non leggere e non modificare le cartelle `gpt-5.3-codex` e `DeepSeek-V4-Flash` alla radice del repository: contengono altre implementazioni che non devono influenzare questo lavoro.
- Non modificare l'applicazione principale (`../../source/`), le sue specifiche (`../../sdd-specs/`, `../../docs/`) né le prese esistenti (`../../holds/`). Puoi leggerle per capire le convenzioni.
- Non modificare, rinominare o cancellare nulla in `goup-models/` (il nome della cartella è così, non correggerlo): sono i modelli di esempio dell'utente, da 0,8 a 3,1 GB l'uno.
- Commit: li fa solo il coordinatore, mai l'agente che implementa. Dopo che una fase è stata validata (dal coordinatore, o dall'utente dove è previsto un checkpoint) e prima di avviare la fase successiva, il coordinatore fa un commit con lo stato del lavoro sul branch `holds-splittere-generator`. Il commit contiene solo i file dello strumento; i file `.glb` e `.png` sono sempre esclusi (regole in `.gitignore`). Nessun push, salvo richiesta dell'utente.

### 1.2 Elaborazioni pesanti: le esegue l'utente

I test automatici non devono mai aprire i file in `goup-models/`. Tutti i test usano modelli sintetici piccoli generati dai test stessi (vedi §10).

L'elaborazione completa dei modelli reali è demandata all'utente ai checkpoint indicati nelle fasi. A ogni checkpoint ti fermi, consegni i comandi da lanciare e l'elenco di cosa guardare, e aspetti l'esito prima di proseguire con la fase successiva.

Fa eccezione una prova manuale leggera sui modelli reali, da eseguire una volta alla fine delle fasi 1, 3 e 4, prima di consegnare il checkpoint:

- per ciascuno dei tre modelli esegui l'analisi del pannello, poi estrai e ricostruisci una sola presa, scelta a caso tra le regioni trovate;
- usa un seme casuale nuovo a ogni prova e riportalo nel resoconto insieme all'identificativo della regione scelta, così la prova è ripetibile e nel tempo copre prese diverse;
- pannello: lato lungo 1200 mm, lato corto 560 mm;
- parti dal modello Red, il più piccolo. Se un passaggio supera i dieci minuti o la memoria indicata al §6.1, interrompi e segnalalo invece di insistere;
- riporta all'utente tempi, memoria, metriche della presa e ogni anomalia.

Non lanciare mai la ricostruzione di tutte le prese di un modello e non ripetere la prova più volte per mettere a punto i parametri: la messa a punto si fa sui modelli sintetici.

### 1.3 Margini di decisione

Le decisioni del §3 e le convenzioni del §5 sono fisse: sono state concordate con l'utente o derivano da come l'applicazione principale carica le prese.

Gli algoritmi del §6 sono il punto di partenza consigliato, con parametri che hanno funzionato in un'analisi preliminare. Se un passaggio non raggiunge i criteri di accettazione, puoi cambiare tecnica, a patto di rispettare ingressi, uscite e criteri. Annota ogni scostamento nella sezione "Scostamenti dal piano" del `README.md` dello strumento, con il motivo.

I due dettagli di libreria incerti sono stati verificati in fase 0 con prove reali: i nomi dei filtri di PyMeshLab 2025.7.post1 con i loro parametri e l'API di scrittura di SharpGLTF.Core 1.0.0. Gli esiti sono nella sezione "Verifiche di libreria" del `README.md`: usali da lì, senza rifare le prove. Le prove restano come test (`worker/tests/test_pymeshlab_filters.py`, `tests/HoldsSplitter.Core.Tests/SharpGltfWriteApiTests.cs`).

### 1.4 Stile

Segui lo stile dell'applicazione principale: C# con `Nullable` attivo e commenti di documentazione in italiano, TypeScript senza framework, testi dell'interfaccia in italiano. Versioni dei pacchetti fissate, come in `../../source/`.

## 2. Contesto e obiettivo

TheRouteSetter è un ambiente 3D in cui un tracciatore simula il posizionamento delle prese su una parete. Oggi le prese disponibili sono poche. L'utente vuole ottenere i modelli delle prese reali fotografando un pannello su cui sono montate, ricostruendolo con RealityScan 2.1, e dividendo poi il modello unico in prese singole.

Lo scopo immediato dello strumento è valutare se questa strada dà prese di qualità sufficiente. Per questo:

- la priorità è la qualità dei modelli delle singole prese;
- lo strumento deve restare semplice e leggero: un solo utente, in locale, nessuna autenticazione, nessun database, un solo lavoro in esecuzione alla volta;
- la prima fase produce il nucleo senza interfaccia, perché la decisione se proseguire dipende solo dalla qualità delle prese estratte.

"Qualità sufficiente" significa: forma riconoscibile e fedele entro 1–2 mm, mesh chiusa con base piatta, 15–30 mila triangoli, colore corretto, e dove serve la distinzione tra zona con grip e zona lucida. Non serve una superficie perfetta.

## 3. Decisioni fisse

| Tema | Decisione |
|---|---|
| Linguaggio principale | C# su .NET 8, come l'applicazione principale, per poter integrare in futuro il nucleo nel backend |
| Python | Usato per un solo passo: la ricostruzione della singola presa. Lanciato da C# come processo separato che legge e scrive file. Niente Python.NET, niente servizio HTTP Python |
| Interfaccia | Pagina web con TypeScript, Vite e three.js, servita dalla stessa applicazione C# |
| Selezione del file | Il file non viene caricato dal browser. L'utente indica un percorso sul disco locale, digitandolo o navigando un elenco di cartelle fornito dal server |
| Riduzione del modello | Il modello sorgente non viene mai ridotto né copiato. L'identificazione lavora su un raster 2D ricavato leggendo il file a flusso; ogni presa viene estratta dal sorgente a piena risoluzione e ridotta singolarmente |
| Dati chiesti all'utente | Nome della sessione, percorso del GLB, lato lungo e lato corto del pannello in millimetri, presenza di prese lucide (sì/no). Facoltativo: numero di prese atteso, usato solo come controllo |
| Dati non chiesti | Spessore del pannello, colore del pannello, colore delle prese: si ricavano dal modello |
| Affinamento della divisione | In 2D, sulla vista dall'alto |
| Ritocco delle prese | Solo operazioni parametriche che rilanciano la ricostruzione della singola presa. Nessuno strumento di scultura libera |
| Colore | Presa a finitura unica: un materiale con il colore medio. Presa con zona lucida: due materiali, uno per zona, ciascuno con il colore medio della propria zona |
| Prese lucide | Se la sessione dichiara che non ce ne sono, le funzioni delle zone restano nascoste. La scelta è modificabile in qualsiasi momento senza rifare l'elaborazione. I colori di scansione di ogni presa vengono sempre conservati nei dati di sessione |
| Sessioni | Una cartella per sessione con un file JSON di stato. All'avvio l'utente sceglie se riprenderne una o crearne una nuova |
| Export | Cartelle `Hold<n>` nel formato che il backend dell'applicazione principale già legge |

## 4. Cosa sappiamo dei dati di ingresso

Le misure seguenti vengono da un'analisi preliminare dei tre modelli in `goup-models/`. Usale come riferimento per dimensionare lettura, memoria e parametri. Non sono criteri di test automatico.

### 4.1 Formato dei file

| | Red | Black | Multicolor |
|---|---|---|---|
| File | `red-holds/RedHoldsModel.glb` | `black-holds/BlackHoldsModel.glb` | `multicolor-holds/MultiColorHolds.glb` |
| Dimensione | 0,8 GB | 3,1 GB | 2,1 GB |
| Vertici | 13.850.080 | 56.461.800 | 38.757.714 |
| Triangoli | 26.232.430 | 102.430.620 | 71.990.934 |
| Texture | incorporata, PNG 47 MB | incorporata, PNG 68 MB | file PNG esterno, 64 MB |

Caratteristiche comuni:

- glTF 2.0 binario generato da RealityScan 2.1; un nodo senza trasformazione, una mesh, una primitiva.
- `POSITION` float32 `VEC3`, `COLOR_0` float32 `VEC3` (lineare, da convertire in sRGB per la visualizzazione), `TEXCOORD_0`, indici `uint32`. Nessuna normale.
- Il blocco binario supera i 2 GB: gli scostamenti nel file vanno trattati come interi a 64 bit e il file non può essere caricato in un solo array.
- Unità arbitrarie e diverse per modello: 1 unità vale circa 36 mm (Red), 33 mm (Black), 27 mm (Multicolor), con il lato lungo del pannello a 1200 mm.
- L'asse perpendicolare al pannello è vicino all'asse Z del file ma non coincide, e il pannello è ruotato nel suo piano di un angolo qualsiasi (fino a 16° nei campioni).

### 4.2 Geometria

- Lato medio dei triangoli tra 0,17 e 0,34 mm. Una presa occupa da 1 a 3 milioni di triangoli.
- Il pannello non è piano: si scosta di 3–7 mm dal miglior piano. Rispetto a una superficie quadratica lo scarto residuo è entro ±1 mm, che è il rumore della scansione.
- Il pannello dei tre modelli misura 1200×560 mm, confermato dall'utente. La proporzione misurata nei modelli è 2,13:1, coerente con queste misure (2,14:1). Altri pannelli potranno avere misure diverse: lo strumento le chiede sempre e segnala le discrepanze (vedi §6.3).
- Presa e pannello sono un'unica superficie continua, con un piccolo raccordo alla base della presa.

### 4.3 Risultato di una separazione di prova

Con soglia di sporgenza a 4 mm sopra la superficie del pannello, apertura morfologica di circa 1 mm e area minima di 300 mm²:

- Red: 31 regioni, corrispondenti alle 31 prese.
- Black: 39 regioni, corrispondenti alle 39 prese.
- Multicolor: 35 regioni per circa 38 prese. Due gruppi di prese a contatto risultano fusi; un volume azzurro a cui manca metà della faccia superiore risulta frammentato in tre regioni.

Le teste delle viti del pannello sporgono meno della soglia o hanno area inferiore al minimo, quindi vengono scartate.

### 4.4 Difetti delle scansioni da gestire

- Buchi nella mesh sulle superfici lisce o lucide, da piccoli a molto estesi.
- Fori dei bulloni aperti o rumorosi.
- Interno di maniglie e tasche parzialmente mancante.
- Prese a contatto tra loro.

## 5. Convenzioni

### 5.1 Sistemi di riferimento

Sono tre. Tenerli distinti è importante: un errore di segno produce prese specchiate, che è un difetto grave e poco visibile.

1. **Riferimento del file**: le coordinate così come sono nel GLB sorgente, in unità arbitrarie.
2. **Riferimento del pannello**, in millimetri:
   - origine in un angolo del rettangolo del pannello;
   - X lungo il lato lungo, Y lungo il lato corto;
   - Z è l'altezza sopra la superficie del pannello, positiva dal lato delle prese, calcolata sottraendo la superficie quadratica stimata. In questo riferimento il pannello è piatto a Z = 0;
   - la terna deve essere destrorsa (X × Y = Z). Dopo aver scelto X e la normale, ricava Y come Z × X e verifica che il determinante della trasformazione sia positivo.
3. **Riferimento della presa**: stessi assi del riferimento del pannello, origine sul piano Z = 0 al centro dell'ingombro in pianta della presa. È usato in millimetri nei file intermedi e in metri nell'export.

### 5.2 Raster

- Griglia regolare nel riferimento del pannello con cella quadrata di lato `cellMm` (predefinito 0,5).
- La cella di colonna `i` e riga `j` copre X in `[i·cellMm, (i+1)·cellMm)` e Y in `[j·cellMm, (j+1)·cellMm)`. Memorizzazione per righe, indice `j·W + i`.
- Le immagini mostrate all'utente rappresentano il pannello visto di fronte, cioè guardando verso −Z: X verso destra e Y verso l'alto. La riga 0 del PNG corrisponde quindi a `j = H−1`.

### 5.3 Formato delle prese esportate

Deriva da come l'applicazione principale carica le prese. Riferimenti: `../../source/frontend/src/holds/holdResources.ts`, la funzione `computeBaseFootprint` in `../../source/frontend/src/scene/wallScene.ts`, `../../source/backend/src/TheRouteSetter.Api/Services/ConvexHull/SharpGltfVertexReader.cs`, `../../source/backend/src/TheRouteSetter.Api/Services/Assets/FileSystemAssetCatalogService.cs`.

- GLB (glTF 2.0), una mesh, nessuna texture, nessuna trasformazione sul nodo.
- Unità in metri, vertici scritti già in metri.
- Base piatta su Z = 0, che è anche la quota minima; +Z esce dalla parete. L'applicazione appoggia l'origine del modello sul punto scelto della parete.
- Mesh chiusa, normali verso l'esterno. Il backend calcola un inviluppo convesso da tutti i vertici.
- Attributi `POSITION`, `NORMAL`, `COLOR_0`. `COLOR_0` è bianco; il colore sta nel `baseColorFactor` del materiale, in lineare. `metallicFactor` 0.
- Tra 15.000 e 30.000 triangoli. Obiettivo predefinito 20.000.
- Presa a finitura unica: una primitiva, un materiale con `roughnessFactor` 0,9.
- Presa con zona lucida: due primitive nella stessa mesh. Materiale grip con `roughnessFactor` 0,9; materiale lucido con `roughnessFactor` 0,25 e colore moltiplicato per 0,85, perché la differenza resti visibile anche con un'illuminazione che non mostra i riflessi.
- Cartella `Hold<n>` contenente `hold<n>.glb` e `PREV_hold<n>.png` (1280×720, senza sfondo: PNG con canale alfa e fondo trasparente). Il backend considera solo le cartelle con nome `Hold` seguito da un numero e genera `collider.json` da solo all'avvio: lo strumento non lo scrive.

## 6. Pipeline di elaborazione

Gli stadi sono in sequenza. Ogni stadio legge e scrive file nella cartella della sessione (§7) ed è rieseguibile.

### 6.1 Lettura a flusso del GLB

Scrivi un lettore dedicato: SharpGLTF non può caricare file di queste dimensioni.

- Legge l'intestazione e il blocco JSON con `System.Text.Json`, poi accede al blocco binario con `FileStream` o `RandomAccess` usando scostamenti a 64 bit.
- Espone: le informazioni del modello (conteggi, ingombro dagli accessor, attributi presenti, tipo di texture), un'iterazione a blocchi sui vertici (posizione e colore, circa un milione di vertici per blocco), un'iterazione a blocchi sugli indici.
- Formati da supportare: `POSITION` float32 `VEC3`; indici `uint16` e `uint32`; `COLOR_0` float32, oppure `uint8` o `uint16` normalizzati, `VEC3` o `VEC4`; `byteStride` nei buffer view; trasformazione del nodo, se presente, applicata alle posizioni; più primitive e più mesh, concatenate.
- Casi rifiutati con messaggio chiaro: file non GLB, primitive non a triangoli, posizioni non float32, buffer esterni al GLB, compressione Draco o meshopt.
- `COLOR_0` assente: l'elaborazione procede; il colore delle prese resta un grigio predefinito e l'interfaccia avvisa che il colore andrà assegnato a mano. La lettura del colore dalla texture non è prevista.

Obiettivo di memoria per tutta la pipeline C#: restare sotto circa 2 GB con il modello Black.

### 6.2 Stima del pannello

Ingresso: il GLB. Uscita: `analysis/panel.json`.

1. **Campionamento**: un vertice ogni `k`, con `k` scelto per ottenere circa 400.000 campioni.
2. **Piano**: RANSAC con seme fisso, 400 iterazioni, soglia pari allo 0,15% della diagonale dell'ingombro. Rifinitura con due passate di minimi quadrati sui punti entro la soglia.
3. **Verso della normale**: orientala verso il lato che contiene più campioni fuori dal piano, cioè il lato delle prese.
4. **Rettangolo del pannello**: proietta sul piano i campioni che non stanno sotto il piano di più di due soglie. Cerca il rettangolo di area minima facendo variare l'angolo tra −45° e +45° a passi di 0,25°, e misura i lati con i percentili 0,5 e 99,5 per ignorare i punti spuri. L'asse X è il lato lungo.
5. **Scala**: vedi §6.3.
6. **Superficie del pannello**: dopo il raster (§6.4), adatta sulle celle del pannello la superficie `z = a + b·x + c·y + d·x² + e·x·y + f·y²` con minimi quadrati ripetuti quattro volte, restringendo a ogni passata la fascia delle celle accettate: 6 mm, 3 mm, 1,2 mm, 1,2 mm attorno alla superficie corrente. L'altezza di ogni cella e di ogni vertice sopra il pannello è la differenza rispetto a questa superficie.
7. **Colore del pannello**: mediana del colore delle celle del pannello.

`panel.json` contiene: piano, assi, trasformazione completa dal riferimento del file a quello del pannello, coefficienti della superficie, lati misurati in unità del file, scala, colore del pannello, eventuali avvisi.

L'utente può correggere il rettangolo indicando i quattro angoli sulla vista dall'alto. In quel caso i passi 4 e 5 vengono sostituiti dai punti indicati e gli stadi successivi vanno rieseguiti.

### 6.3 Scala e controllo delle dimensioni

- Scala predefinita: lato lungo dichiarato diviso lato lungo misurato.
- Controllo: confronta la proporzione misurata con quella dichiarata. Se differiscono di oltre il 3%, salva un avviso che riporta entrambe le proporzioni e il lato corto che risulterebbe dalla scala calcolata. L'elaborazione prosegue: è un avviso, non un errore.
- Alternativa: l'utente indica due punti sulla vista dall'alto e la loro distanza reale in millimetri. Questa misura, se presente, ha la precedenza.
- Scala dal lato corto (aggiunta in fase 1): `analyze --scale-from short` calcola la scala dal lato corto dichiarato. Serve quando la scansione è tagliata lungo il lato lungo. Il riepilogo e `panel.json` riportano sempre anche la scala alternativa e la differenza percentuale. L'interfaccia della fase 2 deve offrire la stessa scelta.
- Dati fuori dal rettangolo (aggiunta in fase 1): l'analisi conta i vertici più alti di `minHeightMm` che cadono oltre ciascun lato del rettangolo e la loro sporgenza massima (`outsideData` in `panel.json`), e avvisa quando oltre 2 mm dal bordo ce ne sono abbastanza da coprire 25 mm². L'interfaccia della fase 2 mostra l'avviso insieme a quelli su scala e conteggio.
- I lati misurati tra i percentili 0,5 e 99,5 vengono divisi per 0,99, perché su punti distribuiti in modo uniforme quei percentili coprono il 99% del lato.

### 6.4 Raster di analisi

Ingresso: il GLB e `panel.json`. Uscita: `analysis/height.bin`, `analysis/count.bin`, `analysis/orthophoto.png`, `analysis/hillshade.png`.

- Una passata completa sui vertici. Per ogni cella conserva la quota massima, il numero di vertici e il colore del vertice più alto.
- Se la densità dei vertici è troppo bassa per riempire le celle, aumenta `cellMm` fino al doppio della distanza media tra vertici e registra il valore usato.
- `height.bin`: float32, altezza sopra il pannello in millimetri, `NaN` per le celle senza dati.
- `orthophoto.png`: colore in sRGB; celle senza dati in un colore neutro uniforme.
- `hillshade.png`: ombreggiatura del rilievo, utile a riconoscere le forme quando le prese hanno lo stesso colore.

### 6.5 Identificazione delle regioni

Ingresso: i raster. Uscita: `analysis/labels.bin` (uint16 per cella, 0 = sfondo) e `analysis/regions.json`.

1. Maschera: celle con dati e altezza maggiore di `minHeightMm` (predefinito 4).
2. Apertura morfologica di raggio `openingMm` (predefinito 1) per staccare il rumore.
3. Componenti connesse a 4 vicini.
4. Scarto delle componenti con area inferiore a `minAreaMm2` (predefinito 300).
5. Chiusura dei buchi: le zone di sfondo completamente racchiuse da una regione, comprese le celle senza dati, vengono assegnate a quella regione. Serve per le prese con buchi di scansione, come il volume azzurro del §4.3.

Per ogni regione `regions.json` riporta: identificativo, rettangolo d'ingombro, area, altezza massima, colore medio, quota di celle senza dati, e un'impronta della maschera usata per capire se l'estrazione è aggiornata.

Gli identificativi sono interi crescenti e non vengono mai riutilizzati: una regione modificata nella forma riceve un identificativo nuovo.

Se l'utente ha indicato il numero di prese atteso, salva il confronto con il numero trovato.

Non è prevista la separazione automatica delle prese a contatto: si separano a mano (§6.6).

### 6.6 Modifiche manuali alle regioni

Operazioni applicate al raster delle etichette, ciascuna salvata subito su disco:

- **Unisci**: più regioni diventano una.
- **Dividi**: data una spezzata disegnata dall'utente, le celle della regione entro 1 mm dalla spezzata tornano sfondo, poi la regione viene rietichettata nelle sue componenti.
- **Elimina**: la regione torna sfondo.
- **Aggiungi**: dato un poligono, le celle interne diventano una nuova regione oppure estendono la regione indicata. Serve anche a correggere un bordo.
- **Ricalcola**: riesegue il §6.5 con nuovi parametri. Annulla le modifiche manuali, quindi l'interfaccia chiede conferma.

Tieni le ultime dieci versioni delle etichette per l'annullamento.

### 6.7 Estrazione delle prese

Ingresso: il GLB, `panel.json`, le etichette. Uscita, per ogni regione: `holds/<id>/raw.ply` e `holds/<id>/hold.json`.

1. **Margine**: estendi ogni regione di `marginMm` (predefinito 3) assegnando ogni cella di sfondo entro il margine alla regione più vicina, così i margini di prese adiacenti non si sovrappongono.
2. **Passata sui vertici**: per ogni vertice calcola la posizione nel riferimento del pannello. Se cade in una regione estesa e la sua altezza è maggiore di −2 mm, assegnagli la regione e un indice locale progressivo, e accoda posizione e colore al flusso di quella regione. Servono due array lunghi quanto il numero di vertici: regione (uint16) e indice locale (int32).
3. **Passata sugli indici**: un triangolo appartiene a una regione se tutti e tre i vertici le appartengono; accoda i tre indici locali al flusso della regione.
4. **Scrittura**: per ogni regione un file PLY binario con vertici (posizione float32 in millimetri nel riferimento della presa, colore uint8 sRGB) e facce.

`hold.json` contiene: identificativo della regione, impronta della maschera, origine della presa nel riferimento del pannello, contorno della regione come poligoni nel riferimento della presa, ingombro, colore medio della regione, stato, nome, parametri di ricostruzione.

L'estrazione viene rieseguita solo per le regioni la cui impronta è cambiata. Il verso dei triangoli del sorgente va conservato.

### 6.8 Ricostruzione della singola presa (Python)

È l'unico passo in Python. Ingresso: `raw.ply` e `params.json`. Uscita: `recon.ply` e `metrics.json`.

Obiettivo: una mesh chiusa, con base piatta a Z = 0, che riproduce la superficie scansionata, riempie i buchi in modo plausibile ed è ridotta al numero di triangoli richiesto, con i colori di scansione sui vertici.

Procedura consigliata:

1. Carica la mesh. Elimina i vertici con Z inferiore a `cutHeightMm` (predefinito 1,5): rimuove il pannello e il raccordo alla base.
2. Tieni la componente connessa più grande e quelle con almeno il 2% della sua area.
3. Applica le correzioni locali di tipo "riempi": elimina i vertici entro il raggio indicato dal centro indicato. La ricostruzione chiuderà la zona in modo liscio.
4. Calcola le normali dai triangoli. Costruisci una nuvola di punti con normali e colori, ridotta con una griglia di `voxelMm` (predefinito 0,4).
5. Aggiungi i punti della base: una griglia di punti sul piano Z = 0 all'interno del contorno della regione, con passo simile a quello della nuvola e normale verso −Z. Servono a far chiudere la ricostruzione con una base piana.
6. Ricostruzione di Poisson schermata. Profondità automatica in base alla dimensione della presa, per ottenere una risoluzione tra 0,5 e 1 mm, limitata tra 7 e 9.
7. Tieni la componente più grande del risultato. Porta a Z = 0 tutti i vertici con Z negativa. Rimuovi triangoli degeneri, vertici duplicati e non referenziati.
8. Riduci a `targetTriangles` con decimazione quadrica che preserva la topologia.
9. Applica le correzioni locali di tipo "liscia" e la levigatura globale, se richieste (Taubin, che non restringe la forma). Riporta a Z = 0 i vertici della base.
10. Trasferisci i colori: per ogni vertice finale il colore del vertice scansionato più vicino. Se la distanza supera 1,5 mm, il vertice è "ricostruito" e riceve il colore medio della presa.
11. Verifica e scrivi le uscite.

Verifiche sul risultato, da riportare in `metrics.json`:

- ogni spigolo condiviso da esattamente due triangoli con verso opposto;
- volume positivo;
- quota minima uguale a 0 entro 0,001 mm;
- numero di triangoli non oltre `maxTriangles` (predefinito 30.000);
- ingombro in pianta contenuto nell'ingombro del contorno più 2 mm.

Metriche di qualità, sempre in `metrics.json`:

- `reconstructedAreaRatio`: quota di superficie, base esclusa, più lontana di 1 mm da qualsiasi punto scansionato. Misura quanto della presa è stato inventato dal riempimento;
- numero e perimetro massimo dei bordi aperti nella mesh di partenza;
- ingombro in millimetri, volume, numero di triangoli;
- colore medio: media in lineare dei vertici non ricostruiti, escluso il 10% più scuro, che corrisponde a ombre e fori.

Come è stata implementata in fase 1 (dettagli nella sezione "Scostamenti dal piano" del `README.md`):

- oltre ai punti della base, la nuvola riceve una "gonna" di punti verticali tra l'anello più basso della scansione e Z = 0, altrimenti Poisson gonfia la fascia senza dati sotto il taglio;
- la base è la griglia dentro l'impronta dell'anello più basso, erosa di una cella e limitata al contorno;
- il contorno passato al worker e usato dalla verifica dell'ingombro è quello di estrazione, cioè la regione più il margine, con 2 mm di tolleranza;
- `reconstructedAreaRatio` esclude la fascia sotto la quota di taglio;
- `recon.ply` ha una proprietà per vertice `reconstructed` (0/1), utile alla proposta delle zone della fase 4;
- stato "da rivedere" anche quando la regione tocca il bordo del raster (riga dei rischi del §14).

Note emerse dalla verifica di fase 0 su PyMeshLab 2025.7.post1 (dettagli nel `README.md`):

- passo 2: nessun filtro lavora sull'area delle componenti; dividi in componenti e confronta le aree misurate;
- passo 4: `generate_sampling_clustered_vertex` non conserva il colore e con `sampling='Average'` restituisce normali non unitarie, da rinormalizzare. I colori nella nuvola non sono indispensabili, perché il passo 10 li prende dai vertici scansionati; è ammessa anche una riduzione a griglia scritta in NumPy;
- passo 9: la levigatura Taubin con `selected=True` agisce sulle facce selezionate, quindi la selezione dei vertici va prima trasferita alle facce;
- `meshing_close_holes` misura i buchi in numero di spigoli di bordo;
- PyMeshLab scrive i PLY con posizioni in double: chi legge `recon.ply` in C# deve accettare float32 e float64.

Librerie: PyMeshLab come libreria principale, più NumPy e SciPy (albero k-d per il trasferimento dei colori). Le versioni sono fissate in `worker/requirements.txt`. Open3D non è installato; è ammesso come alternativa per singoli passaggi se PyMeshLab non raggiunge i criteri; in quel caso annotalo tra gli scostamenti.

Contratto del processo:

- comando: `<python> -m holds_worker reconstruct --input raw.ply --params params.json --output recon.ply --metrics metrics.json`;
- avanzamento su standard output, una riga JSON per aggiornamento con frazione completata e messaggio;
- codice di uscita 0 se le verifiche passano, 2 se la mesh è stata scritta ma una verifica fallisce (dettagli in `metrics.json`), altro valore per errori;
- tempo massimo configurabile, predefinito 10 minuti per presa. Lo applica il lanciatore C#, che allo scadere termina il processo: il worker non ha un argomento dedicato;
- il processo va lanciato con il Python di `.venv` e con `worker/` come cartella di lavoro (`HoldsSplitter:WorkerDirectory`), perché il pacchetto non è installato nell'ambiente virtuale;
- standard output e standard error del worker sono sempre in UTF-8: il lanciatore li legge come UTF-8.

`params.json`: `cutHeightMm`, `voxelMm`, `poissonDepth` (nullo per automatico), `targetTriangles`, `maxTriangles`, `smoothingIterations`, contorno della regione, elenco delle correzioni locali (`center`, `radiusMm`, `mode` tra `fill` e `smooth`).

Stato automatico della presa dopo la ricostruzione: "da rivedere" se una verifica fallisce, se `reconstructedAreaRatio` supera 0,15 o se la regione ha più del 10% di celle senza dati; altrimenti "valida". L'utente può sempre cambiarlo.

### 6.9 Zone grip e lucido

Attivo solo se la sessione dichiara la presenza di prese lucide. Ogni presa parte come finitura unica. Le zone sono un'etichetta per triangolo della mesh ricostruita: 0 = grip, 1 = lucido.

- **Proposta automatica** (C#): raggruppa in due insiemi i colori dei vertici non ricostruiti, nello spazio Lab. La proposta è valida solo se i due insiemi sono ben separati e ciascuno copre almeno il 10% della superficie; in caso contrario non proporre nulla. Poi regolarizza le etichette con alcune passate di voto di maggioranza tra triangoli adiacenti. La soglia di separazione va tarata sui modelli sintetici e sarà rivista al checkpoint.
- **Correzione dell'utente** (nel browser, sulla mesh da circa 20.000 triangoli):
  - riempimento da un clic: parte dal triangolo cliccato e si estende ai triangoli adiacenti finché non incontra uno spigolo vivo (angolo tra le facce oltre 25°) o un salto di colore oltre una tolleranza regolabile;
  - pennello con raggio regolabile;
  - assegnazione di tutta la presa a una sola finitura.
- **Salvataggio**: `holds/<id>/zones.json` con le etichette e l'impronta di `recon.ply`. Se la presa viene ricostruita di nuovo, le zone non sono più valide e l'interfaccia lo segnala.

Nella proposta automatica l'insieme più scuro o più saturo è il candidato "lucido", ma l'attribuzione è incerta: l'interfaccia deve offrire lo scambio delle due zone con un clic.

### 6.10 Export

Ingresso: le prese con stato "valida", `recon.ply`, `zones.json` se presente. Uscita: cartelle `Hold<n>` nella destinazione scelta.

- Conversione nel formato del §5.3: da millimetri a metri, normali per vertice ricalcolate, materiali secondo le zone. Lungo il confine tra le due zone i vertici vengono duplicati tra le due primitive.
- Numerazione a partire dal numero successivo al più alto già presente nella destinazione. Mai sovrascrivere una cartella esistente.
- Verifica finale sul GLB scritto, rileggendolo: mesh chiusa, quota minima 0, unità plausibili (ingombro tra 1 cm e 3 m), numero di triangoli.
- Anteprima `PREV_hold<n>.png`: generata dal browser, che disegna la presa su una tela 1280×720 senza sfondo e la invia al server. Le immagini di anteprima dei modelli, sia `PREV_hold<n>.png` sia `preview.png` in sessione, sono PNG con fondo trasparente: il renderer usa un canale alfa e non disegna alcun colore di fondo né piano d'appoggio, e il server rifiuta o segnala un'anteprima priva di canale alfa. Dalla riga di comando l'export avviene senza anteprima; il backend dell'applicazione principale lo tollera.
- Scrivi in sessione `export.json` con la corrispondenza tra prese e cartelle create.

Per scrivere il GLB usa SharpGLTF.Core nella stessa versione dell'applicazione principale (1.0.0), verificandone l'API di scrittura. Se risulta scomoda, è ammesso uno scrittore GLB scritto a mano: il formato per questo caso è semplice.

Dopo l'export l'utente deve riavviare il backend dell'applicazione principale, che genera i collider solo all'avvio. Scrivilo nel messaggio di fine export.

## 7. Sessioni e persistenza

Radice delle sessioni configurabile (`HoldsSplitter:SessionsRoot`), predefinita `sessions/`.

```
sessions/<aaaaMMgg-HHmmss>-<nome-normalizzato>/
  session.json
  analysis/
    panel.json  height.bin  count.bin  orthophoto.png  hillshade.png
    labels.bin  labels.history/  regions.json
  holds/<idRegione>/
    hold.json  raw.ply  params.json  recon.ply  metrics.json
    zones.json  view.glb  preview.png
  export.json
  logs/
```

`session.json`:

- versione dello schema, identificativo, nome, data di creazione e di ultima modifica;
- sorgente: percorso, dimensione, data di modifica, conteggi. All'apertura confronta dimensione e data con il file attuale e avvisa se è cambiato o non esiste più;
- dati dell'utente: lati del pannello, numero di prese atteso, presenza di prese lucide;
- parametri di analisi usati;
- stato di ogni stadio: non eseguito, in corso, completato, da rieseguire, fallito con messaggio.

Regole:

- scrittura atomica di `session.json` (file temporaneo e sostituzione);
- un lavoro rimasto "in corso" all'avvio del server viene segnato come interrotto e può essere rilanciato;
- modificare uno stadio segna "da rieseguire" gli stadi successivi che ne dipendono, senza cancellare i loro file;
- l'eliminazione di una sessione cancella solo la sua cartella, mai il file sorgente.

## 8. Struttura del progetto

```
tools/holds-splitter/
  PIANO_IMPLEMENTAZIONE.md
  README.md
  .gitignore
  HoldsSplitter.sln
  global.json                  SDK fissato, come l'applicazione principale
  Directory.Build.props        impostazioni comuni dei progetti C#
  goup-models/                 modelli di esempio dell'utente, non toccare
  sessions/                    dati di lavoro, non versionati
  .venv/                       ambiente virtuale Python, non versionato
  src/
    HoldsSplitter.Core/        libreria: lettura GLB, pannello, raster, regioni,
                               estrazione, zone, export, sessioni, lancio del worker
    HoldsSplitter.Cli/         riga di comando sopra Core
    HoldsSplitter.Api/         ASP.NET Core: API, lavori, file statici dell'interfaccia
  tests/
    HoldsSplitter.Core.Tests/
    HoldsSplitter.Api.Tests/
  worker/
    holds_worker/              pacchetto Python
    tests/
    requirements.txt
  web/                         interfaccia: Vite, TypeScript, three.js
```

`HoldsSplitter.Core` non deve dipendere da ASP.NET, così potrà essere referenziata in futuro dal backend dell'applicazione principale.

Ambiente verificato sulla macchina dell'utente:

- Windows 11; .NET SDK 8.0.424; Node.js 22.18.0.
- Python 3.11.9, raggiungibile con il launcher `py -3.11`. Il comando `python` non è nel PATH. Usa questa versione: è già installata ed è supportata sia da PyMeshLab sia da Open3D, mentre le versioni più recenti di Python non sempre hanno i pacchetti precompilati di queste librerie.
- L'ambiente virtuale va creato nella cartella dello strumento, in `.venv` (`py -3.11 -m venv .venv`). La configurazione `HoldsSplitter:PythonPath` punta a `.venv/Scripts/python.exe`, con percorso relativo alla cartella dello strumento. Non installare pacchetti nel Python di sistema.
- Chromium di Playwright è installato, ma i test end-to-end nel browser non sono richiesti.

Versioni da allineare all'applicazione principale: `net8.0`; xunit 2.7.1; Microsoft.NET.Test.Sdk 17.10.0; Microsoft.AspNetCore.Mvc.Testing 8.0.5; SharpGLTF.Core 1.0.0; three 0.161.0; vite 5.2.0; typescript 5.4.5; vitest 1.6.0. Per Python fissa in `requirements.txt` le versioni esatte che installi.

Porte: API su 5090, server di sviluppo Vite su 5174 con inoltro di `/api` alla 5090. L'applicazione principale usa 5080 e 5173. In uso normale basta un solo processo: l'API serve i file compilati dell'interfaccia.

`.gitignore` dello strumento: `goup-models/`, `sessions/`, `.venv/`, `node_modules/`, `bin/`, `obj/`, cartelle di output di build e di test, e tutti i file `*.glb` e `*.png`. Di conseguenza nessun test e nessuna parte dello strumento può dipendere da un file `.glb` o `.png` versionato: i modelli di prova si generano a ogni esecuzione e l'interfaccia non usa immagini statiche in questi formati.

## 9. Interfaccia e API

### 9.1 Schermate

1. **Sessioni**: elenco con nome, data, stato di avanzamento, numero di prese. Azioni: apri, elimina, nuova.
2. **Nuova sessione**: nome; scelta del GLB tramite navigazione delle cartelle sul server o percorso incollato; riepilogo del file (dimensione, vertici, triangoli, presenza del colore); lati del pannello in millimetri; "sono presenti prese lucide?"; numero di prese atteso, facoltativo; parametri avanzati richiudibili (sporgenza minima, area minima).
3. **Identificazione**: vista dall'alto con livelli attivabili (foto, rilievo, regioni colorate); avvisi su scala e conteggio; strumenti del §6.6 con annulla; correzione del rettangolo del pannello; misura tra due punti per la scala; pulsante "conferma e dividi".
4. **Prese**: griglia delle prese con miniatura, misure, stato e indicatori di qualità; filtro per stato. Dettaglio della singola presa:
   - visualizzatore 3D con scelta tra colori di scansione, colore finale e zone;
   - misure in millimetri e metriche;
   - nome e stato (valida, da rivedere, scartata);
   - ritocco: altezza del taglio, levigatura, numero di triangoli, correzioni locali "riempi qui" e "liscia qui" con raggio, indicate con un clic sul modello; pulsante "ricostruisci";
   - zone grip e lucido, se attive nella sessione;
   - collegamento "torna all'identificazione" per correggere il contorno.
5. **Esporta**: scelta della cartella di destinazione, riepilogo delle prese valide, avanzamento, esito con l'avviso sul riavvio del backend.

In ogni schermata una barra mostra il lavoro in corso con avanzamento e pulsante di annullamento. La scelta "prese lucide" è modificabile dalle impostazioni della sessione.

### 9.2 API

Elenco indicativo: puoi adattare nomi e forma, mantenendo le funzioni.

| Metodo e percorso | Funzione |
|---|---|
| `GET /api/fs?path=` | Unità disco, sottocartelle e file `.glb` di una cartella |
| `POST /api/inspect` | Riepilogo di un GLB dato il percorso |
| `GET, POST /api/sessions` | Elenco; creazione |
| `GET, PATCH, DELETE /api/sessions/{id}` | Stato; modifica di nome e impostazioni; eliminazione |
| `POST /api/sessions/{id}/analyze` | Avvia stima del pannello, raster e identificazione |
| `GET /api/sessions/{id}/analysis/{file}` | Immagini, etichette, regioni, dati del pannello |
| `POST /api/sessions/{id}/panel` | Correzione del rettangolo o misura di scala |
| `POST /api/sessions/{id}/regions/ops` | Operazioni del §6.6 |
| `POST /api/sessions/{id}/regions/undo` | Annulla l'ultima operazione |
| `POST /api/sessions/{id}/extract` | Avvia estrazione e ricostruzione, per tutte le regioni non aggiornate o per quelle indicate |
| `GET /api/sessions/{id}/holds` | Elenco delle prese con metriche e stato |
| `GET /api/sessions/{id}/holds/{hid}/model` | GLB per il visualizzatore, con i colori di scansione |
| `PATCH /api/sessions/{id}/holds/{hid}` | Nome, stato, parametri, correzioni locali |
| `POST /api/sessions/{id}/holds/{hid}/rebuild` | Avvia la ricostruzione della singola presa |
| `GET, PUT /api/sessions/{id}/holds/{hid}/zones` | Lettura e salvataggio delle zone |
| `POST /api/sessions/{id}/holds/{hid}/zones/propose` | Proposta automatica |
| `PUT /api/sessions/{id}/holds/{hid}/preview` | Caricamento dell'anteprima PNG |
| `POST /api/sessions/{id}/export` | Avvia l'export |
| `GET /api/jobs/current`, `POST /api/jobs/current/cancel` | Stato del lavoro in corso; annullamento |

Lavori: uno alla volta. Una richiesta di avvio mentre un lavoro è in corso riceve risposta 409. Il client interroga lo stato a intervalli di circa un secondo.

I percorsi ricevuti dal client vanno normalizzati. L'export scrive solo sotto la cartella di destinazione scelta; l'eliminazione di una sessione agisce solo sotto la radice delle sessioni.

## 10. Strategia di test

### 10.1 Modelli sintetici

Tutti i test automatici usano modelli generati in memoria o in una cartella temporanea da un generatore condiviso nei test C#. Il generatore produce un GLB con le stesse caratteristiche dei file reali (una primitiva, `POSITION` e `COLOR_0` float32, indici `uint32`, nessuna normale), in unità arbitrarie e con una rotazione qualsiasi.

Scena base, da tenere sotto i 150.000 triangoli:

- pannello 600×300 mm, colore grigio, incurvato di 3 mm con una superficie quadratica;
- quattro o cinque prese di forma e misure note: una semisfera, un parallelepipedo smussato, una forma a L non simmetrica, due prese a contatto tra loro;
- rumore di ±0,3 mm sulle quote, con seme fisso;
- varianti: una presa con una zona di triangoli mancante; una presa con due colori separati da uno spigolo; un file con `COLOR_0` assente; un file con indici `uint16`.

La forma a L serve a verificare che le prese non escano specchiate.

### 10.2 Test C#

- **Lettore GLB**: conteggi e ingombro; lettura a blocchi con blocchi più piccoli del modello; varianti di formato; rifiuto dei casi non supportati.
- **Pannello**: normale entro 0,5° da quella vera; lati entro l'1%; scala entro l'1%; avviso quando la proporzione dichiarata è diversa; terna destrorsa.
- **Raster e superficie**: scarto residuo del pannello entro ±1 mm nonostante la curvatura.
- **Regioni**: numero atteso con le due prese a contatto fuse in una; ingombri entro 1,5 mm; rumore scartato; chiusura dei buchi sulla presa con zona mancante.
- **Modifiche**: unisci, dividi, elimina, aggiungi, annulla; nuovi identificativi; impronta della maschera che cambia.
- **Estrazione**: i triangoli di ogni presa finiscono nella regione giusta; coordinate nel riferimento della presa; forma a L non specchiata; estrazione ripetuta solo per le regioni cambiate.
- **Zone**: proposta sulla presa a due colori; nessuna proposta sulla presa a colore unico.
- **Export**: convenzioni del §5.3 verificate rileggendo il GLB; due primitive e due materiali con le zone; numerazione che non sovrascrive.
- **Sessioni**: salvataggio e rilettura; lavoro interrotto; invalidazione degli stadi successivi; sorgente mancante o cambiato.
- **API**: creazione di una sessione, analisi di un modello sintetico, operazione sulle regioni, risposta 409 con un lavoro in corso, navigazione del file system limitata come previsto. Il worker Python è sostituito da un finto che copia una mesh pronta.

### 10.3 Test Python

Con pytest, su mesh sintetiche di poche migliaia di triangoli generate nel test:

- semisfera aperta alla base: risultato chiuso, quota minima 0, misure entro 1 mm, triangoli entro il massimo;
- semisfera con un buco: buco chiuso, `reconstructedAreaRatio` maggiore di zero e coerente con l'area del buco;
- correzione "riempi": la zona indicata risulta ricostruita;
- trasferimento dei colori: mesh a due colori che resta a due colori;
- codice di uscita 2 e `metrics.json` compilato quando una verifica fallisce.

### 10.4 Test dell'interfaccia

Con vitest, solo sulla logica pura: conversione tra coordinate dello schermo, del raster e del pannello; riempimento delle zone a partire da un triangolo, con arresto su spigoli e salti di colore; pennello; costruzione delle richieste per le operazioni sulle regioni.

Non sono richiesti test end-to-end nel browser.

### 10.5 Un test di collegamento

Un solo test C#, marcato in una categoria separata ed escluso dall'esecuzione predefinita, lancia il vero worker Python su una presa sintetica piccola. Serve a verificare il contratto tra i due processi. Eseguilo a mano alla fine delle fasi 1 e 3.

### 10.6 Cosa non fare nei test

- Non aprire i file in `goup-models/`.
- Non generare modelli sintetici oltre 150.000 triangoli.
- Non far dipendere i test predefiniti da Python installato, dalla rete o da un browser.
- Tempo complessivo dei test predefiniti: indicativamente sotto i due minuti.

## 11. Fasi di sviluppo

Ogni fase si chiude quando i suoi test passano e i criteri sono soddisfatti. Ai checkpoint consegna all'utente i comandi e l'elenco dei controlli, poi fermati.

### Fase 0: preparazione

1. Crea la struttura del §8, la soluzione, i progetti, il `.gitignore`.
2. Crea l'ambiente virtuale Python in `.venv` nella cartella dello strumento e installa lì le dipendenze; fissa le versioni in `worker/requirements.txt`.
3. Verifica i due punti di libreria incerti: i nomi dei filtri di PyMeshLab necessari al §6.8 e l'API di scrittura di SharpGLTF.Core.
4. Scrivi il `README.md` con prerequisiti, installazione, avvio, e la sezione "Scostamenti dal piano", inizialmente vuota.

Criteri: `dotnet build` e `dotnet test` funzionano sulla soluzione vuota; il worker risponde a `-m holds_worker --help`.

### Fase 1: nucleo senza interfaccia

È la fase che risponde alla domanda dell'utente sulla qualità. Niente API e niente interfaccia.

1. Generatore di modelli sintetici per i test (§10.1).
2. Lettore GLB a flusso (§6.1).
3. Stima del pannello, scala, raster, superficie (§6.2, §6.3, §6.4).
4. Identificazione delle regioni (§6.5) e operazioni di modifica (§6.6), come funzioni di libreria.
5. Estrazione (§6.7).
6. Worker Python di ricostruzione (§6.8) e suo lancio da C#.
7. Export (§6.10), con materiale unico.
8. Sessioni su disco (§7): la riga di comando lavora sulla stessa struttura che userà l'interfaccia.
9. Riga di comando:

```
holds-splitter inspect <file.glb>
holds-splitter analyze <file.glb> --session <cartella> --name <nome>
                       --panel-long <mm> --panel-short <mm>
                       [--expected-holds <n>] [--min-height <mm>] [--min-area <mm2>]
holds-splitter extract <cartella> [--only <id,id,...>]
holds-splitter reconstruct <cartella> [--only <id,id,...>]
holds-splitter export <cartella> --target <cartella>
```

Opzioni aggiunte in fase 1: `analyze` accetta anche `--opening`, `--cell`, `--no-auto-cell`, `--margin`, `--glossy`, `--scale-from long|short`, e senza `--session` crea la sessione sotto la radice delle sessioni; `extract --force`; `reconstruct --parallel` e `--timeout-min`; `export --include-review`; comando `synthetic <file.glb>` che scrive il modello sintetico di prova (per il quale serve `--cell 1.2`, perché è molto più rado dei modelli reali). L'eseguibile è `src\HoldsSplitter.Cli\bin\Release\net8.0\holds-splitter.exe`.

Il test di collegamento si lancia con `dotnet test --settings tests\link.runsettings`.

`analyze` scrive anche un'immagine `analysis/labels-preview.png` con le regioni colorate e numerate sopra la foto, perché in questa fase è l'unico modo di vedere la divisione.

Criteri: test dei §10.2 (escluse API e zone) e §10.3 superati; il test di collegamento passa; ogni comando stampa avanzamento e tempo impiegato.

**Checkpoint utente 1.** Consegna i comandi per elaborare i tre modelli e l'elenco dei controlli del §12.1. La decisione se proseguire spetta all'utente. Se l'esito indica problemi di qualità, la priorità diventa correggere la ricostruzione, non passare alla fase 2.

### Fase 2: API, sessioni e identificazione nel browser

1. API per file system, ispezione, sessioni, analisi, regioni, lavori (§9.2).
2. Gestione del lavoro unico con avanzamento, annullamento e ripresa dopo interruzione.
3. Interfaccia: schermate Sessioni, Nuova sessione, Identificazione (§9.1).
4. Correzione del rettangolo del pannello e misura di scala tra due punti.

Criteri: test API e test dell'interfaccia relativi superati; con un modello sintetico è possibile creare una sessione, analizzarla, modificare le regioni, chiudere e riaprire ritrovando lo stesso stato.

### Fase 3: revisione delle prese, ritocco, export

1. API per estrazione, prese, ricostruzione singola, anteprime, export.
2. Schermata Prese con visualizzatore 3D, metriche, stati, ritocco parametrico e correzioni locali.
3. Generazione delle anteprime nel browser, senza sfondo (§6.10), e schermata Esporta.
4. Ritorno all'identificazione con riestrazione delle sole regioni cambiate.

Criteri: test relativi superati; il test di collegamento passa; con un modello sintetico l'intero percorso, dalla nuova sessione alle cartelle `Hold<n>`, funziona nel browser.

**Checkpoint utente 2.** Controlli del §12.2.

### Fase 4: zone grip e lucido

1. Proposta automatica (§6.9) e relative API.
2. Strumenti di correzione nel visualizzatore.
3. Export con due materiali.
4. Impostazione "prese lucide" modificabile nella sessione; funzioni nascoste quando è disattivata.

Criteri: test delle zone e dell'export a due materiali superati; una sessione creata senza prese lucide può attivarle senza rielaborare.

**Checkpoint utente 3.** Controlli del §12.3.

### Fase 5: estensioni facoltative

Da affrontare solo su richiesta dell'utente dopo il checkpoint 3, una alla volta:

- ricostruzione parametrica del foro del bullone, con sottrazione booleana di un cilindro nel punto indicato;
- reimportazione di una presa ritoccata in un programma esterno (Blender, MeshLab);
- suggerimento automatico per le prese a contatto;
- riconoscimento dei marker sul pannello per la scala, quando l'utente avrà un set di foto che li contiene.

## 12. Verifiche demandate all'utente

A ogni checkpoint consegna questi controlli insieme ai comandi esatti. I valori di riferimento vengono dall'analisi preliminare del §4.

### 12.1 Checkpoint 1: qualità delle prese

Elaborazione, per ciascuno dei tre modelli: `analyze`, `extract`, `reconstruct`, `export` in una cartella di prova. Indica all'utente di partire dal modello Red, il più piccolo, con il pannello a 1200×560 mm.

Da controllare:

- **Tempi e memoria** di ogni comando per ciascun modello: chiedi all'utente di riportarli.
- **Scala**: nella prova leggera la proporzione misurata è 2,086 (Red), 2,093 (Multicolor) e 2,140 (Black), contro 2,143 dichiarata. In Red e Multicolor alcune prese sono tagliate dal bordo destro: guardare la riga "Scala alternativa" e gli avvisi "oltre il bordo", e se compaiono rianalizzare con `--scale-from short`, confrontando poi le misure con il calibro.
- **Numero di regioni**: 31 per Red, 39 per Black, circa 35 per Multicolor.
- **Immagine delle regioni**: ogni presa ha una regione sola e intera; nel modello Multicolor sono attesi due gruppi fusi.
- **Misure**: due o tre prese reali misurate con un calibro, confrontate con l'ingombro riportato dallo strumento. Attesa una differenza entro 2 mm, a parità di scala corretta.
- **Prese nell'applicazione**: copiare alcune cartelle `Hold<n>` in `../../holds/`, riavviare il backend, guardarle in scena e agganciarle alla parete.
- **Giudizio visivo**: forma, base, bordi, buchi riempiti, fori dei bulloni. Quante prese sono buone, quante accettabili, quante da rifare.
- **Casi difficili**: nel modello Multicolor, il volume azzurro con la faccia superiore mancante e la cupola arancione grande; nel modello Black, le prese con tasche.

### 12.2 Checkpoint 2: flusso completo nel browser

- Creazione di una sessione sul modello Red, interruzione e ripresa.
- Separazione delle prese fuse nel modello Multicolor con lo strumento "dividi"; unione dei frammenti del volume azzurro.
- Ritocco di due o tre prese imperfette con i parametri e le correzioni locali: migliorano davvero?
- Scarto di una presa, export, verifica nell'applicazione principale con le anteprime, che devono risultare senza sfondo.
- Tempo complessivo necessario per portare un pannello dal file alle prese esportate.

### 12.3 Checkpoint 3: prese lucide

- Sessione sul modello Multicolor con prese lucide attive.
- Proposta automatica su una presa rosa (due toni evidenti) e su una presa arancione a cupola (differenza lieve): è utile o va rifatta a mano?
- Correzione manuale delle zone: quanto tempo richiede per presa?
- Nell'applicazione principale: il GLB con due materiali si carica, le due zone si distinguono, l'evidenziazione della selezione e la shadow funzionano, il collider viene generato. È la prima volta che l'applicazione riceve una presa con due materiali.

## 13. Fuori ambito

- Ricostruzione fotogrammetrica dalle foto: resta in RealityScan.
- Riduzione o riscrittura del modello sorgente.
- Vista 3D dell'intero pannello nel browser.
- Scultura libera delle mesh.
- Texture nei modelli esportati.
- Autenticazione, più utenti, più lavori in parallelo, database.
- Separazione automatica delle prese a contatto e riconoscimento dei marker, salvo la fase 5.
- Modifiche all'applicazione principale. Se al checkpoint 3 emergesse un'incompatibilità con le prese a due materiali, segnalala all'utente senza intervenire su `../../source/`.

## 14. Rischi noti

| Rischio | Come affrontarlo |
|---|---|
| La ricostruzione di Poisson gonfia o deforma la forma sui buchi grandi | È il limite atteso: la metrica `reconstructedAreaRatio` lo rende visibile e la presa va in "da rivedere". Non cercare di nasconderlo |
| La mesh non risulta chiusa dopo la decimazione | Decimazione che preserva la topologia; in caso di fallimento, chiusura dei buchi e nuova verifica; in ultima istanza un obiettivo di triangoli più alto |
| Vertici della base schiacciati a Z = 0 che generano triangoli degeneri | Rimozione dei degeneri dopo lo schiacciamento e nuova verifica della chiusura |
| Il rettangolo del pannello è sbagliato perché la scansione include molto ambiente circostante | Correzione manuale dei quattro angoli |
| Regioni che toccano il bordo del pannello o prese tagliate dalla scansione | Segnalarle come "da rivedere" |
| Prese specchiate per un errore di segno | Test con la forma a L in estrazione ed export |
| Memoria insufficiente sul modello Black | Lettura a blocchi, due soli array lunghi quanto i vertici, flussi su disco per regione |
| Tempi lunghi della ricostruzione su decine di prese | Riduzione della nuvola con la griglia; numero di ricostruzioni in parallelo configurabile, predefinito 2 |
| Differenze di nome dei filtri PyMeshLab tra versioni | Verifica in fase 0 e versioni fissate |

## Registro di avanzamento

Serve a riprendere il lavoro se la sessione di coordinamento si interrompe: si riparte dalla prima fase non completata.

### 2026-12-07 — Fase 0: completata

Esito verificato dal coordinatore: `dotnet build` senza avvisi; `dotnet test` 4 superati (3 Core, 1 Api); `pytest` 14 superati; `npm run build` e `npm test` (3 superati) in `web/`; `-m holds_worker --help` e `reconstruct --help` rispondono con gli argomenti del §6.8.

Scostamenti, tutti di scheletro e riportati nel README:

- aggiunti `global.json` e `Directory.Build.props`;
- aggiunti l'endpoint `GET /api/health` e una pagina minima, per verificare porta, inoltro di Vite e file statici;
- aggiunte le chiavi `HoldsSplitter:WorkerDirectory` e `HoldsSplitter:WebDistPath`;
- Open3D non installato.

Decisioni del coordinatore:

- il tempo massimo per presa lo applica il lanciatore C# terminando il processo (§6.8 aggiornato);
- riduzione della nuvola al passo 4: libera tra il filtro a griglia di PyMeshLab con normali rinormalizzate e una griglia in NumPy, perché i colori della nuvola non servono al passo 10 (§6.8 aggiornato);
- `npm audit` segnala 4 vulnerabilità in dipendenze di vite 5.2.0 e vitest 1.6.0 (esbuild, tinypool). Le versioni restano quelle fissate dal piano, uguali all'applicazione principale: lo strumento è locale e a utente singolo. Da segnalare all'utente al checkpoint 1.

Questioni aperte passate alla fase 1: risoluzione dei percorsi relativi alla cartella dello strumento (`PythonPath`, `SessionsRoot`, `WorkerDirectory`); i filtri `meshing_repair_non_manifold_*` sono solo elencati, non provati.

### 2026-12-07 — Fase 1: implementata, in attesa dell'esito del checkpoint utente 1

Esito verificato dal coordinatore: `dotnet build` senza avvisi; `dotnet test` 75 superati (74 Core, 1 Api) in circa 10 s; `pytest` 20 superati in circa 30 s; test di collegamento superato; riga di comando eseguita di fila su un modello sintetico (`synthetic`, `inspect`, `analyze`, `extract`, `reconstruct`, `export`) fino alle cartelle `Hold<n>`.

Prova leggera del §1.2 (eseguita dall'agente, una regione per modello, pannello 1200×560):

| | Red | Multicolor | Black |
|---|---|---|---|
| Sessione in `sessions/` | `20261207-192902-red-prova-leggera` | `20261207-192931-multicolor-prova-leggera` | `20261207-193007-black-prova-leggera` |
| Regioni trovate | 31 | 35 | 39 |
| Proporzione misurata | 2,086 | 2,093 | 2,140 |
| Seme / regione | 1407505646 / 30 | 1080348686 / 12 | 4059234428 / 3 |
| analyze | 2,8 s, 454 MB | 3,9 s, 442 MB | 4,6 s, 438 MB |
| extract | 1,0 s, 178 MB | 2,1 s, 228 MB | 3,2 s, 264 MB |
| reconstruct (worker) | 4,4 s, 219 MB | 4,3 s, 246 MB | 12,8 s, 615 MB |
| Presa | valida, 43×105×19 mm, ricostruito 2,1% | valida, 90×83×25 mm, 3,7% | valida, 130×98×51 mm, 13,0% |

I tempi di lettura sono probabilmente con i file già nella cache del sistema.

Un giro di correzione chiesto dal coordinatore: opzione `--scale-from long|short` e diagnostica dei dati fuori dal rettangolo (§6.3 aggiornato). Motivo: in Red e Multicolor la proporzione misurata è più bassa della dichiarata del 2,3–2,7% e alcune prese sono tagliate dal bordo destro, quindi la scala dal lato lungo potrebbe ingrandire le prese; lo scarto resta sotto la soglia di avviso del 3%. Le due aggiunte non sono state provate sui modelli reali.

Scostamenti accettati (elenco completo nel README): divisione per 0,99 dei lati misurati; `color.bin` tra i raster; gonna di punti e base erosa nel worker; contorno di estrazione per la verifica dell'ingombro; "da rivedere" per le regioni che toccano il bordo; generatore sintetico nel nucleo (`HoldsSplitter.Core/Synthetic`) per il comando `synthetic`; opzioni in più nella CLI.

Limiti noti:

- sul modello sintetico la cella automatica sale a 3,7 mm e la semisfera fallisce la verifica dell'ingombro; con `--cell 1.2` passa. Sui modelli reali la cella resta 0,5 mm;
- le prese sintetiche escono circa 1,5 mm per lato più larghe alla base (semisfera 53 mm invece di 50): da confrontare con il calibro sui modelli reali;
- la specchiatura è verificata solo sul sintetico con la forma a L;
- il volume azzurro di Multicolor resta diviso in tre regioni (6, 7, 8) e la regione 30 fonde tre prese: si correggono a mano con l'interfaccia della fase 2.

Da decidere con l'utente al checkpoint: lato da usare per la scala di Red e Multicolor; vulnerabilità di `npm audit`.

### 2026-12-07 — Fase 1: correzione del rettangolo del pannello dopo la prima prova dell'utente

L'utente ha lanciato `analyze` su Red: 14.302 vertici di prese oltre il bordo destro del rettangolo (fino a 48,5 mm), prese 9, 13 e 22 tagliate. Causa accertata dall'agente: i lati erano misurati con percentili sul numero di vertici, che dove la scansione è rada scartano pannello vero; nel calcolo entravano anche i punti delle prese.

Correzione (sostituisce il passo 4 del §6.2 e la divisione per 0,99 del §6.3): il rettangolo si cerca sui soli campioni vicini alla superficie del pannello; ogni bordo è misurato in 60 fasce trasversali come ultimo campione di pannello raggiunto senza buchi oltre l'8% del lato, scartando le fasce con una presa sul bordo, e vale la mediana delle fasce. Dettagli nel README.

Verifica (una sola analisi per modello, eseguita dall'agente): Red 1200×565,4 mm, proporzione 2,123, 31 regioni, nessuna tocca il bordo; Multicolor 1200×564,7 mm, proporzione 2,125, 35 regioni, nessuna tocca il bordo; nessun avviso. Lo scarto tra scala dal lato lungo e dal lato corto è sceso sotto l'1%. Black non è stato rianalizzato. Il coordinatore ha controllato l'immagine delle regioni di Red: le prese del bordo destro sono intere.

Esito dei test dopo la correzione: 76 .NET, 20 pytest e collegamento superati. Problema aperto: `RegionEditTests.HistoryKeepsTenVersions` è fallito una volta su cinque esecuzioni della suite (non riprodotto da solo): probabile dipendenza dai tempi del file system nella storia delle etichette. Da accertare e correggere all'inizio della fase 2, che lavora sulle stesse operazioni.

Le sessioni create prima della correzione (`20261207-210003-red` e le tre `-prova-leggera`) hanno il rettangolo vecchio: il checkpoint va rifatto da `analyze`.

### 2026-12-07 — Checkpoint utente 1: superato

Esito dell'utente: la qualità delle prese rosse va bene. Ci sono messe a punto da fare, che l'utente valuterà alla fine dell'implementazione dello strumento: non bloccano le fasi successive. Black e Multicolor sono stati avviati dall'utente; nessun esito riportato.

Nuove istruzioni dell'utente, recepite nel piano:

- commit del coordinatore dopo ogni fase validata e prima della successiva, sul branch `holds-splittere-generator` (§1.1). L'utente lo ha indicato come "holds-spiltter-generator"; il branch esistente e attivo nel repository ha il nome qui riportato;
- file `.glb` e `.png` esclusi dai commit (§8, `.gitignore`);
- immagini di anteprima dei modelli senza sfondo (§5.3, §6.10, fase 3, §12.2).

Prossimo passo: su comando dell'utente, commit delle fasi 0 e 1, poi fase 2. All'inizio della fase 2 va accertato il test instabile `HistoryKeepsTenVersions`.

Nota precedente, superata: attendere l'esito del checkpoint 1.

### 2026-12-07 — Commit delle fasi 0 e 1

Commit `a691dd3` sul branch `holds-splittere-generator`, confermato dall'utente come branch giusto. Difetto scoperto in fase 2: la regola `sessions/` del `.gitignore`, non ancorata, escludeva anche `src/HoldsSplitter.Core/Sessions/` (su Windows i nomi non distinguono le maiuscole), quindi quel commit non contiene tre file del nucleo e non compila da un checkout pulito. Regola corretta in `/sessions/`; i file entrano nel commit della fase 2.

### 2026-12-07 — Fase 2: completata

Esito verificato dal coordinatore: `dotnet build` senza avvisi; `dotnet test` 104 superati (87 Core, 17 Api) in tre esecuzioni consecutive, circa 20 s l'una; `pytest` 20 superati; in `web/` build riuscita e 32 test vitest superati. Lette le conversioni di coordinate (`web/src/identify/coords.ts`, conformi al §5.2) e la risoluzione degli identificativi di sessione (`SessionService`). Viste le schermate della prova nel browser fatta dall'agente con Playwright su un modello sintetico: creazione, analisi, correzione degli angoli, misura di scala, dividi, unisci, elimina, aggiungi, annulla, riavvio del server con stato identico.

Test instabile della fase 1: causa accertata, un altro processo di Windows teneva aperto per un istante un file appena scritto e la sostituzione di `labels.bin` falliva, lasciando la storia a metà. Corretto nel prodotto: `SafeFile.Replace` con brevi ripetizioni, storia delle etichette con indice e nomi mai riusati, operazioni sulle regioni transazionali.

Come è stata implementata (da tenere presente nelle fasi successive):

- `Api/Jobs/JobManager` gestisce il lavoro unico (`TryStart`, 409 se occupato, avanzamento, annullamento): la fase 3 lo riusa per estrazione, ricostruzione ed export;
- le modifiche alle regioni sono sincrone e fuori dal gestore dei lavori; rispondono 409 se un lavoro sta elaborando la sessione;
- le correzioni del pannello (quattro angoli, misura tra due punti) sono salvate in `session.json` in coordinate del file e riapplicate a ogni analisi; `panel.json` ha `rectangleSource`;
- ogni nuova analisi, anche per una correzione del pannello o della scala, sostituisce le modifiche manuali alle regioni e svuota la storia: l'interfaccia chiede conferma;
- la misura tra due punti ha la precedenza sulla scelta del lato; scegliere un lato la rimuove;
- il server accetta solo gli host `127.0.0.1` e `localhost`;
- il pulsante "Conferma e dividi" esiste ma è disattivato: lo attiva la fase 3;
- avvio per l'utente: `npm install` e `npm run build` in `web/`, poi `dotnet run --project src\HoldsSplitter.Api` e pagina http://127.0.0.1:5090.

Decisioni del coordinatore: accettati gli scostamenti elencati nel README ("Scostamenti dal piano – Fase 2"); accettato che la rianalisi sostituisca le modifiche manuali, coerente con "Ricalcola" del §6.6.

Limiti noti, da riferire all'utente al checkpoint 2:

- gli angoli del pannello si possono indicare solo dentro il raster, quindi la correzione manuale può restringere il rettangolo ma non allargarlo;
- la fluidità della vista dall'alto e il costo della riscrittura di `labels-preview.png` a ogni modifica non sono misurati sui raster reali da 2400×1150 celle: da osservare nella prova leggera della fase 3;
- "Ricalcola" e l'annullamento di un lavoro sono provati solo nei test dell'API, non dal browser;
- gli avvisi nati in fase 1 usano il punto decimale, i testi nuovi la virgola.

Commit della fase 2: `e7cbb09`, verificato che compila da un checkout pulito.

### 2026-12-08 — Fase 3: sospesa a metà su richiesta dell'utente

L'utente ha chiesto di sospendere il lavoro (PC senza connessione). L'agente della fase 3 si è fermato in modo ordinato; nessun processo in esecuzione, porta 5090 libera, nessun commit. Le modifiche della fase 3 sono sul disco, non versionate. Stato riferito dall'agente e non ancora verificato dal coordinatore:

Completato e con test verdi (una esecuzione): nel nucleo "conferma e dividi" (`SessionPipeline.ExtractAndReconstructAsync`, solo regioni cambiate), ricostruzione su file temporanei, `view.glb` in metri nel riferimento della presa (`HoldViewFrame`), `HoldCatalog` (elenco, PATCH, anteprime), lettore PNG e controllo dell'anteprima (1280×720, alfa, fondo trasparente), export con `PREV_hold<n>.png`, `labels-preview.png` rigenerata solo quando serve, virgola decimale nei messaggi; nell'API `Endpoints/HoldEndpoints.cs` (extract, holds, dettaglio, model, PATCH, rebuild, preview, export). Test: Core 104, Api 20, build senza avvisi.

Scritto ma mai compilato (web): `api/types.ts`, `api/client.ts`, `router.ts` con le rotte `prese`, `prese/<id>`, `esporta`; `holds/viewFrame.ts`, `holds/review.ts`, `holds/viewer.ts`, `holds/previews.ts`.

Resta, in ordine: schermate `holdsScreen.ts` ed `exportScreen.ts`, collegamento delle rotte in `main.ts`, attivazione di "Conferma e dividi" in `identifyScreen.ts`, stili; test vitest; estensione del test di collegamento; eventuali angoli del pannello fuori dal raster; README; verifiche finali (build e test tre volte, pytest, npm, collegamento); prova nel browser sul sintetico con il vero worker; prova leggera sui tre modelli reali con misure di fluidità su Red; resoconto.

### 2026-12-08 — Fase 3: implementata, in attesa dell'esito del checkpoint utente 2

Ripresa su comando dell'utente con lo stesso agente, che ha completato la fase. Le modifiche sono sul disco, non ancora versionate: il commit si fa dopo l'esito dell'utente.

Esito verificato dal coordinatore: `dotnet build` senza avvisi; `dotnet test` 124 superati (104 Core, 20 Api) in due esecuzioni; test di collegamento 3 superati, con il vero worker Python (ricostruzione, correzione "riempi" nel punto cliccato della forma a L, annullamento che termina il processo); `pytest` 20 superati; in `web/` build riuscita e 43 test vitest superati; porta 5090 libera. Viste le schermate della prova nel browser fatta dall'agente: schermata Prese sul modello Red reale, anteprima della presa 14, export completato sul sintetico.

Prova nel browser sul sintetico con il vero worker (agente, Playwright): nuova sessione, "conferma e dividi" (5 prese in 19,6 s), ritocco parametrico, correzione locale con clic, scarto, modifica delle regioni con riestrazione delle sole regioni cambiate, export di `Hold1` e `Hold2` con `PREV_hold<n>.png` 1280×720 RGBA, 82–88% di pixel trasparenti e angoli con alfa 0 (misurati con un decodificatore).

Prova leggera del §1.2 (agente, una regione per modello, pannello 1200×560):

| | Red | Multicolor | Black |
|---|---|---|---|
| Sessione in `sessions/` | `20261208-135545-red-prova-leggera-f3` | `20261208-135635-multicolor-prova-leggera-f3` | `20261208-135721-black-prova-leggera-f3` |
| Seme / regione | 97388922 / 14 | 418457700 / 30 | 112477050 / 1 |
| Regioni | 31 | 35 | 39 |
| Pannello, proporzione | 1200×565,4, 2,123 | 1200×564,7, 2,125 | 1200×561,7, 2,136 |
| analyze | 8,3 s, 295 MB | 10,1 s, 322 MB | 13,9 s, 302 MB |
| extract | 2,4 s, 181 MB | 6,7 s, 266 MB | 8,7 s, 297 MB |
| reconstruct (worker) | 8,3 s, 428 MB | 13,5 s, 753 MB | 7,2 s, 379 MB |
| Presa | valida, 76×155×30 mm, ricostruito 2,4% | valida, 205×159×56 mm, 12,3% | valida, 95×80×40 mm, 7,8% |

Su Red nel browser, con il raster reale 2400×1131: caricamento dell'Identificazione 0,45 s, elimina 0,88 s, annulla 0,73 s, visualizzatore della presa 0,49 s. La regione 30 di Multicolor è il gruppo di tre prese fuse già noto.

Come è stata implementata (da tenere presente nella fase 4):

- `view.glb` ha la stessa convenzione dell'export (metri, riferimento della presa, nessuna trasformazione): il punto cliccato torna in millimetri moltiplicando per 1000 (`HoldViewFrame` in C#, `web/src/holds/viewFrame.ts`); porta l'attributo per vertice `_RECONSTRUCTED`;
- il visualizzatore ha tre modalità (colori di scansione, colore finale, parti ricostruite): la modalità "zone" si aggiunge in fase 4;
- `hold.json` ha in più `autoStatus`, `reconstructedWith`, `previewOfReconstruction`; la ricostruzione scrive su file temporanei e un annullamento lascia intatta la precedente;
- le anteprime sono generate nel browser e accettate dal server solo se 1280×720 con alfa e fondo trasparente; l'export genera prima quelle mancanti;
- ogni schermata riceve un contenitore nuovo (`main.ts`): corretto un difetto della fase 2 per cui i gestori di eventi delle schermate precedenti restavano attivi;
- `export.json` accumula tutti gli export della sessione.

Decisioni del coordinatore: accettati gli scostamenti del README ("Scostamenti dal piano – Fase 3"); il residuo sugli angoli del pannello fuori dal raster resta non fatto, perché richiede un'immagine dei dintorni del pannello.

Problemi aperti, da riferire all'utente:

- alette sottili spurie sul fianco di alcune prese ricostruite (visibili nell'anteprima della presa 14 di Red): difetto del worker della fase 1, rientra nelle messe a punto di qualità che l'utente ha rimandato a fine implementazione;
- gli angoli del pannello non si possono indicare fuori dal raster;
- l'indicatore "bordi aperti della scansione" conta anche il contorno dell'estrazione, quindi è solo informativo;
- inquadratura dell'anteprima scelta dall'agente (dal lato uscente dalla parete, leggermente dal basso e di lato): da confermare con l'utente;
- non provati dal browser: lo strumento "Dividi" disegnato a mano in questa fase (provato in fase 2), l'annullamento di un lavoro (coperto dai test).

### 2026-12-09 — Checkpoint utente 2: superato

Esito dell'utente: quanto implementato finora va bene. Decisioni dell'utente: gli angoli del pannello restano limitati all'immagine del modello, per ora non serve allargare il rettangolo oltre; l'inquadratura delle anteprime va bene così. Le alette spurie della ricostruzione restano tra le messe a punto di fine implementazione.

Commit della fase 3: `239289d`.

### 2026-12-09 — Fase 4: avviata e sospesa su richiesta dell'utente

L'utente ha chiesto di sospendere perché la quota di utilizzo è quasi finita. All'agente della fase 4 è stato chiesto di fermarsi in modo ordinato e di riferire lo stato. Le modifiche della fase 4 sono sul disco, non versionate.

Stato riferito dall'agente al momento della sospensione, non ancora verificato dal coordinatore. Agente fermo, nessun processo attivo, porta 5090 libera, nessun commit.

Completato, con test verdi in una sola esecuzione (build senza avvisi, 116 Core + 21 Api, 59 vitest):

- nucleo `src/HoldsSplitter.Core/Zones/` (`LabColor`, `ZoneProposer`, `ZoneMeshTools`, `HoldZones` con `zones.json` e impronta SHA-256 di `recon.ply`); export a due primitive e due materiali in `HoldExporter`; l'export dalla riga di comando usa le zone;
- API `Endpoints/ZoneEndpoints.cs`: GET, PUT, DELETE `.../zones` e POST `.../zones/propose`; la PATCH di `hasGlossyHolds` invalida solo lo stadio di export;
- web: `holds/zones.ts` (logica pura), modalità "Zone" nel visualizzatore con pennello e riempimento, anteprima con le zone, riquadro zone e casella "Prese lucide" nella schermata Prese, schermata Esporta aggiornata.

Scritto ma non verificato: README della fase 4; l'interfaccia delle zone non è mai stata provata in un browser.

Resta, in ordine: (1) prova nel browser sul sintetico con il vero worker (sessione senza prese lucide, attivazione senza rielaborare, proposta sì e no, riempimento, pennello, scambio, salvataggio, ricostruzione con un parametro diverso e avviso di zone non più valide, export, controllo strumentale del GLB a due materiali e dell'anteprima); la cartella `scratchpad\fase4\` con `sintetico.glb` è già pronta, lo script Playwright va scritto partendo da `scratchpad\fase3\drive.cjs`; (2) `dotnet test` altre due volte, test di collegamento, pytest; (3) prova leggera sui tre modelli reali, Multicolor con prese lucide e proposta delle zone; (4) lettura di `../../source/` per la compatibilità con le prese a due materiali; (5) resoconto finale. Il comando `zones` per la riga di comando non è stato fatto.

### 2026-12-09 — Fase 4: implementata, in attesa dell'esito del checkpoint utente 3

Ripresa su comando dell'utente con lo stesso agente, che ha completato la fase. Le modifiche sono sul disco, non ancora versionate: il commit si fa dopo l'esito dell'utente.

Esito verificato dal coordinatore: `dotnet build` senza avvisi; `dotnet test` 137 superati (116 Core, 21 Api) in due esecuzioni; test di collegamento 3 superati; `pytest` 20 superati; in `web/` build riuscita e 60 test vitest superati; `../../source/` non modificata; porta 5090 libera. Viste le schermate della modalità zone sul sintetico e della presa 26 di Multicolor. Durante la fase sulla macchina girava un'altra sessione di lavoro su un'altra copia del repository (backend sulla porta 5091, Vite, Chromium): spiega i tempi più lunghi misurati dall'agente (worker fino a 350 s per presa sul sintetico, pytest 279 s); a macchina meno carica il coordinatore ha misurato pytest in 45 s.

Prova nel browser sul sintetico con il vero worker (agente, Playwright): sessione creata senza prese lucide, attivazione senza rielaborare, nessuna proposta sulla presa a colore unico, proposta sulle prese a due colori (separazione 19,8 e 14,4), riempimento, pennello, inversione, annulla, salvataggio, zone non più valide dopo una nuova ricostruzione ed esclusione dall'export, zone rifatte, export. GLB esportato controllato con uno strumento: una mesh, due primitive, due materiali con ruvidità 0,9 e 0,25 e `metallicFactor` 0; anteprima 1280×720 trasparente con i due colori. Due difetti dell'interfaccia trovati e corretti dall'agente (miniatura non aggiornata per la cache del browser; tinte poco leggibili in modalità zone).

Prova leggera del §1.2 (agente, una regione per modello, pannello 1200×560):

| | Red | Multicolor (prese lucide) | Black |
|---|---|---|---|
| Sessione in `sessions/` | `20261209-151909-red-prova-leggera-f4` | `20261209-152007-multicolor-prova-leggera-f4` | `20261209-152059-black-prova-leggera-f4` |
| Seme / regione | 78499801 / 14 | 165579696 / 26 | 1325167102 / 17 |
| Regioni | 31 | 35 | 39 |
| analyze | 20 s, 295 MB | 25,6 s, 322 MB | 27,5 s, 302 MB |
| extract | 4,5 s, 181 MB | 10,3 s, 251 MB | 16 s, 298 MB |
| reconstruct (worker) | 31,4 s, 424 MB | 15,9 s, 278 MB | 21,0 s, 494 MB |
| Presa | valida, 76×155×30 mm, ricostruito 2,4% | valida, 90×58×45 mm, 0,6% | valida, 84×102×38 mm, 3,8% |

Proposta delle zone sulla presa 26 di Multicolor (rosa): nessuna proposta, separazione 4,28 contro soglia 5; rapporto di valle 0,19 (criterio superato), ΔE tra i centri 28,5, quote 62% / 38%. La soglia è tarata solo sui sintetici e va rivista con l'utente.

Come è stata implementata:

- proposta (`Core/Zones/ZoneProposer`): due insiemi in Lab pesati per area; accettata se separazione ≥ 5, rapporto di valle ≤ 0,5, ΔE tra i centri ≥ 6 e ciascun insieme ≥ 10% della superficie; 5 passate di voto di maggioranza; lucido = insieme più scuro se la differenza di luminosità è almeno 5, altrimenti il più saturo;
- la proposta non viene salvata dal server: l'interfaccia la applica come modifica da salvare;
- `zones.json` porta l'impronta SHA-256 di `recon.ply`; con le prese lucide attive una presa con zone non più valide è esclusa dall'export finché le zone non vengono rifatte o rimosse (`DELETE .../zones`);
- cambiare "prese lucide" invalida solo lo stadio di export; con l'impostazione disattivata le API delle zone rispondono 409 e i `zones.json` restano sul disco;
- il colore finale a finitura unica nel visualizzatore e nell'anteprima usa ruvidità 0,9 come l'export (in fase 3 era 0,75): le anteprime fatte prima restano com'erano finché non vengono rigenerate.

Compatibilità con l'applicazione principale (sola lettura di `../../source/`, nessun GLB caricato nell'applicazione): caricamento, evidenziazione della selezione, shadow, picking e collider scorrono tutte le mesh e i materiali, quindi non sono attese incompatibilità bloccanti. L'illuminazione dell'applicazione non ha mappa d'ambiente, quindi la differenza di ruvidità si vedrà poco: la distinzione verrà soprattutto dal colore moltiplicato per 0,85.

Problemi aperti e limiti:

- soglia di separazione da rivedere sui modelli reali (presa rosa 26 a 4,28);
- nella prova su Multicolor il messaggio "nessuna proposta" riporta due volte la separazione nel riquadro delle zone: difetto di testo da correggere;
- non provati dal browser: disattivazione delle prese lucide con zone salvate e rimozione delle zone (coperti dai test);
- fluidità del pennello non misurata sulle prese reali;
- alette spurie della ricostruzione: invariate, messa a punto rimandata dall'utente.

Decisioni chieste all'utente al checkpoint 3: esclusione dall'export delle prese con zone non più valide (alternativa: finitura unica con avviso); soglia di separazione; ruvidità 0,9 nel colore finale; regola di attribuzione del lucido.

### 2026-12-10 — Fase 4: aggiunte chieste dall'utente durante il checkpoint 3

Caso sollevato dall'utente: presa 42 di Multicolor (lingotto azzurro, facce grandi con grip e fascia centrale lucida), sessione `20261209-152007-multicolor-prova-leggera-f4`. La scansione manca sulla parte lucida (62% dell'impronta senza dati, 65% di superficie ricostruita): la fascia esce grumosa e la proposta automatica dai colori non può scattare.

Aggiunte implementate dall'agente della fase 4 e verificate dal coordinatore (build senza avvisi, 144 test .NET, 68 vitest, viste le schermate prima/dopo sul sintetico):

- **Levigatura della zona lucida**: `glossySmoothingIterations` (0–100) e `glossySmoothingStrength` (`normale` = Taubin, `forte` = solo passo λ, che appiattisce ma arrotonda) in `zones.json`. La forma levigata è derivata e mai salvata: `recon.ply` non cambia e le zone restano valide. La calcolano `Core/Zones/ZoneSmoothing` per export e anteprima, e la stessa funzione in TypeScript per il visualizzatore ("Colore finale" e "Zone" mostrano la forma levigata, le altre viste quella di `recon.ply`). Vertici del confine tra le zone e della base fermi: la zona grip resta identica. Con le prese lucide disattivate non si applica.
- **"Lucido dove manca la scansione"**: pulsante che marca lucidi i triangoli ricostruiti (base esclusa), come modifica non salvata e annullabile.
- Corretto il testo duplicato della separazione; comando `synthetic --noisy-band` per il lingotto di prova.

Scostamento da una decisione fissa, voluto dall'utente: la levigatura della zona lucida è un ritocco che non rilancia la ricostruzione, diversamente dalla riga "Ritocco delle prese" del §3.

Limite: la levigatura toglie la ruvidità ma non ricrea facce piane né spigoli vivi. Proposta discussa con l'utente e non avviata: correzione "spiana qui" (piano indicato dall'utente, punti sul piano inseriti prima della ricostruzione).

### 2026-12-10 — Commit della fase 4 su richiesta dell'utente, checkpoint 3 ancora aperto

L'utente ha chiesto di versionare la fase 4 con le aggiunte mentre sta ancora valutando le modifiche: il commit non equivale al superamento del checkpoint 3.

In sospeso, in attesa dell'utente:

- esito del checkpoint 3 (§12.3): proposta automatica sulle prese rosa e arancioni, tempo di correzione manuale, prese a due materiali nell'applicazione principale;
- esito della levigatura della zona lucida e di "Lucido dove manca la scansione" sulla presa 42 di Multicolor;
- quattro decisioni: esclusione dall'export delle prese con zone non più valide (oggi escluse; alternativa finitura unica con avviso); soglia di separazione della proposta (oggi 5; presa rosa 26 a 4,28); regola di attribuzione del lucido (zona più scura); ruvidità 0,9 nel colore finale a finitura unica;
- vulnerabilità di `npm audit` in dipendenze di vite 5.2.0 e vitest 1.6.0: domanda posta al checkpoint 1, senza risposta.

Rimandato dall'utente a fine implementazione: messe a punto di qualità della ricostruzione, tra cui le alette sottili spurie sul fianco di alcune prese e la base circa 1,5 mm per lato più larga sui sintetici.

Non avviato, solo su richiesta dell'utente: correzione "spiana qui"; fase 5 (foro del bullone, reimportazione da Blender o MeshLab, suggerimento per le prese a contatto, marker per la scala).

Limiti noti non pianificati: non provati dal browser la disattivazione delle prese lucide con zone salvate, la rimozione delle zone e l'annullamento di un lavoro in corso (coperti dai test); fluidità del pennello non misurata sulle prese reali; miniature della griglia presenti solo dopo aver generato le anteprime; indicatore "bordi aperti" solo informativo; il riepilogo della riga di comando usa ancora il punto decimale.

Prossimo passo: attendere l'esito dell'utente. La fase 5 non va avviata senza richiesta dell'utente.

Nota precedente, superata. Per riprendere, su comando dell'utente: controllare che non ci siano processi rimasti (porta 5090), eseguire `dotnet build`, `dotnet test` e in `web/` `npm run build` e `npm test` per conoscere lo stato reale; poi rimandare lo stesso agente, o un agente nuovo con l'incarico della fase 4 (proposta automatica delle zone, strumenti di correzione nel visualizzatore, export con due materiali, impostazione "prese lucide", prova nel browser sul sintetico, prova leggera sui tre modelli reali con proposta delle zone). Poi verifica del coordinatore, checkpoint utente 3 (§12.3) e commit della fase 4 dopo l'esito dell'utente. La fase 5 non va avviata.

Nota precedente, superata. Per riprendere: su comando dell'utente, rimandare lo stesso agente (se ancora raggiungibile) o un agente nuovo, con questo elenco e l'incarico originale della fase 3; primo passo, controllare che `web/` compili (`npm run build`). Poi verifica del coordinatore, checkpoint utente 2, e commit della fase 3 dopo l'esito dell'utente. Se segnala problemi di qualità, correggerli prima di avviare la fase 2.
