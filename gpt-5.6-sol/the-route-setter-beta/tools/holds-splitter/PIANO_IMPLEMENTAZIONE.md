# Holds Splitter: piano di implementazione

Questo documento è il piano di sviluppo di uno strumento che divide un modello 3D di fotogrammetria, contenente molte prese di arrampicata montate su un pannello, in tanti modelli GLB di singole prese utilizzabili dall'applicazione TheRouteSetter.

Il piano è scritto per l'agente che lo implementerà. Contiene le decisioni già prese con l'utente, le misure ricavate dai modelli di esempio, gli algoritmi con i parametri di partenza, e per ogni fase i criteri con cui stabilire che è finita.

## 1. Come usare questo piano

### 1.1 Ambito di lavoro

- Lavora solo dentro `gpt-5.6-sol/the-route-setter-beta/tools/holds-splitter/`. Tutti i percorsi di questo documento sono relativi a quella cartella, salvo diversa indicazione.
- Non leggere e non modificare le cartelle `gpt-5.3-codex` e `DeepSeek-V4-Flash` alla radice del repository: contengono altre implementazioni che non devono influenzare questo lavoro.
- Non modificare l'applicazione principale (`../../source/`), le sue specifiche (`../../sdd-specs/`, `../../docs/`) né le prese esistenti (`../../holds/`). Puoi leggerle per capire le convenzioni.
- Non modificare, rinominare o cancellare nulla in `goup-models/` (il nome della cartella è così, non correggerlo): sono i modelli di esempio dell'utente, da 0,8 a 3,1 GB l'uno.
- Non fare commit. L'utente decide cosa versionare.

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

Alcuni dettagli di libreria non sono stati verificati e li devi controllare sul posto: i nomi esatti dei filtri di PyMeshLab nella versione che installi, e l'API di scrittura di SharpGLTF.Core 1.0.0. Sono indicati nel testo.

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
- Cartella `Hold<n>` contenente `hold<n>.glb` e `PREV_hold<n>.png` (1280×720, fondo bianco). Il backend considera solo le cartelle con nome `Hold` seguito da un numero e genera `collider.json` da solo all'avvio: lo strumento non lo scrive.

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

Librerie: PyMeshLab come libreria principale, più NumPy e SciPy (albero k-d per il trasferimento dei colori). I nomi dei filtri di PyMeshLab cambiano tra le versioni: verificali sulla versione installata prima di usarli. Open3D è ammesso come alternativa per singoli passaggi se PyMeshLab non raggiunge i criteri; in quel caso annotalo tra gli scostamenti.

Contratto del processo:

- comando: `<python> -m holds_worker reconstruct --input raw.ply --params params.json --output recon.ply --metrics metrics.json`;
- avanzamento su standard output, una riga JSON per aggiornamento con frazione completata e messaggio;
- codice di uscita 0 se le verifiche passano, 2 se la mesh è stata scritta ma una verifica fallisce (dettagli in `metrics.json`), altro valore per errori;
- tempo massimo configurabile, predefinito 10 minuti per presa.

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
- Anteprima `PREV_hold<n>.png`: generata dal browser, che disegna la presa su una tela 1280×720 a fondo bianco e la invia al server. Dalla riga di comando l'export avviene senza anteprima; il backend dell'applicazione principale lo tollera.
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

`.gitignore` dello strumento: `goup-models/`, `sessions/`, `.venv/`, `node_modules/`, `bin/`, `obj/`, cartelle di output di build e di test.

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
3. Generazione delle anteprime nel browser e schermata Esporta.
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
- **Scala**: la proporzione misurata dovrebbe essere circa 2,13:1 e con 1200×560 non deve comparire l'avviso sulla proporzione.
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
- Scarto di una presa, export, verifica nell'applicazione principale con le anteprime.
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
