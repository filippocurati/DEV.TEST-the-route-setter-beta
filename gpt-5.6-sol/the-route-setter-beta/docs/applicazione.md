# Guida Applicativa E Tecnica

**TheRouteSetter v0.0.1: release CHIUSA per accettazione dell'utente, con limiti noti accettati.** Stato, evidenze e punti di attenzione sono raccolti nel solo [stato della versione](../sdd-specs/06-stato-versione-v0.0.1.md), non in questa guida operativa. La chiusura non equivale a certificazione universale.

Il target ufficiale e solo Google Chrome Stable desktop con WebGL 2.0; la versione verificata e `152.0.7977.76`. Gli aggiornamenti Chrome successivi richiedono le normali verifiche di regressione. Chromium e Firefox pinned restano runtime di test, Edge e Firefox non sono browser supportati della baseline v0.0.1; gli strumenti opzionali restano disponibili.

## Scopo

TheRouteSetter consente di comporre una tracciatura di arrampicata su una parete tridimensionale. Il browser visualizza la parete e il catalogo locale, crea le istanze delle prese, gestisce la fisica Rapier, il targeting, le trasformazioni e l'esportazione JPG. Il backend ASP.NET Core scopre e distribuisce gli asset, genera i collider Convex Hull mancanti e gestisce logging server ed errori applicativi. Il frontend inoltra al server riepiloghi diagnostici sicuri tramite un reporter globale e applicativo con coda volatile limitata, senza logging di rete per frame.

Le prese sono organizzate in **Set prese**: gruppi di prese affini con nome, descrizione facoltativa e colore indicativo, gestiti dall'anagrafica dell'applicazione e salvati dal backend in `hold-sets/<setId>`. Il colore del set non viene mai applicato alle prese: ogni presa conserva il proprio colore e la conformita cromatica del set resta a cura dell'utente, aiutato da un controllo indicativo al momento dell'aggiunta. Ogni presa ha un'anagrafica (nome, tipologia, ancoraggio, colore rilevato). In tracciatura si lavora con un solo set alla volta.

Non esistono account, autenticazione o persistenza delle tracciature. Lo stato della composizione vive esclusivamente nella sessione browser; i set e le loro prese sono invece persistiti dal backend.

## Baseline E UX Attiva

Le fasi 0-9 costituiscono la baseline storica. Alcuni nomi tecnici e test conservano termini come `snap`, ma non descrivono più un aggancio automatico attivo.

Dalla fase 9UX la UX normativa è:

- selezione della presa con popup contestuale;
- `Dettagli`, `Aggancia`, `Sgancia`, `Ruota`, `Sposta` e `Rimuovi` nel popup;
- aggancio esplicito tramite mouse e shadow 3D aderente alla parete;
- movimento e rotazione con click incrementale oppure drag transazionale;
- preview shadow durante il drag e commit soltanto al rilascio;
- nessun comando legacy avanti/indietro e nessuna shortcut globale di trasformazione;
- `Escape` annulla la modalità, elimina la preview, deseleziona la presa e nasconde il popup.

Il primo gruppo (`DEC-025`) riguarda tolleranza/diedri, continuita dei click, diagnostica locale e regressioni. `DEC-026`, approvata dall'utente, ne sostituisce soltanto la parte tolleranza con soglie separate e configurazione runtime della parete. Il consolidamento successivo implementa backend/catalogo, gestione errori e lifecycle. `DEC-028` approva i click arrestati al prefisso conservativo nella direzione richiesta, senza sliding automatico, e gli indici collider obbligatori; non modifica il drag endpoint-only.

## Architettura

```mermaid
flowchart LR
  U[Utente] --> UI[UI DOM e router hash]
  UI --> SC[WallScene three.js]
  UI --> TH[Miniature WebGL offscreen]
  SC --> RP[Rapier WASM]
  UI --> API[ASP.NET Core API]
  SC --> API
  API --> AC[Asset catalog]
  API --> HS[Hold set service]
  API --> HW[Convex Hull worker]
  API --> LOG[Serilog]
  AC --> WALL[(main-wall)]
  AC --> HOLDS[(holds/Hold-number legacy)]
  HS --> SETS[(hold-sets/setId/holds/Hold-number)]
  HW --> HOLDS
  HW --> SETS
```

Il backend non esegue la simulazione fisica e non genera immagini: le miniature PNG delle prese sono renderizzate nel browser al caricamento del GLB e inviate al backend insieme al modello. Il frontend mantiene separate la mesh grafica Three.js e il collider Rapier. La parete usa un TriMesh statico; ogni presa usa un rigid body cinematico con Convex Hull pre-calcolato.

## Struttura Dei Sorgenti

```mermaid
flowchart TD
  ROOT[the-route-setter-beta]
  ROOT --> SRC[source]
  SRC --> BE[backend/src/TheRouteSetter.Api]
  SRC --> BT[backend/tests/TheRouteSetter.Api.Tests]
  SRC --> FE[frontend/src]
  SRC --> FT[frontend/tests]
  SRC --> SCRIPTS[scripts]
  ROOT --> WALL[main-wall]
  ROOT --> HOLDS[holds/Hold-number legacy]
  ROOT --> SETS[hold-sets/setId]
  ROOT --> TOOLS[tools/hold-generator]
  ROOT --> DOCS[docs]
  ROOT --> SDD[sdd-specs]
  ROOT --> OUT[phases-outcome]
  FE --> APP[app: router, dialog, DOM]
  FE --> VIEWS[views: home, anagrafica, tracciatura]
  FE --> API_TS[api]
  FE --> HOLDS_TS[holds: colore rilevato, misure e miniature]
  FE --> CATALOG[catalog]
  FE --> PHYS[physics]
  FE --> SCENE[scene]
  FE --> INTERACTION[interaction]
  FE --> EXPORT[export]
```

Gli asset sono esterni a `source`. Le cartelle delle prese devono rispettare `Hold<number>`, sia nella cartella legacy `holds` sia dentro ogni set (`hold-sets/<setId>/holds/Hold<number>`). I sorgenti applicativi e di test sono contenuti in `source`; la documentazione stabile è in `docs`. `hold-sets` contiene dati runtime (set creati dall'utente e set dimostrativi rigenerabili con `npm run build:demo-sets` in `tools/hold-generator`) ed e ignorata da git.

Nel frontend `main.ts` avvia soltanto il router a hash (`app/router.ts`), che monta una vista per rotta: `views/homeView.ts` (`#/`), `views/setRegistryView.ts` (`#/anagrafica`), `views/setDetailView.ts` (`#/anagrafica/<setId>`), `views/tracingSetPicker.ts` (`#/tracciatura`) e `views/tracingWorkspace.ts` (`#/tracciatura/<setId>`, lo spazio di lavoro con scena, catalogo, popup ed export). `api/holdSetApi.ts` incapsula le API dei set, dell'anagrafica delle prese e degli elenchi `GET /api/hold-options`. In `holds/`: `holdThumbnail.ts` genera le miniature PNG con un renderer WebGL offscreen e i materiali originali, `holdColorDetection.ts` stima il colore della presa, `colorSimilarity.ts` confronta i colori (CIEDE2000), `holdMeasurements.ts` misura l'ingombro in millimetri e `previewVersions.ts` versiona gli URL delle miniature cambiate nella sessione. In `views/`: `holdCarousel.ts` (carosello delle miniature di un set), `setFilters.ts` (filtri testo e colore), `holdDialogs.ts` (dialog "Aggiungi presa" e "Modifica presa") e `setActions.ts` (form e conferme del set). `catalog/measurementGuides.ts` disegna le quote 3D del modale dettagli. `app/dialogs.ts` contiene i dialog di conferma (anche in variante di avviso) e del form del set.

## API

```mermaid
flowchart LR
  B[Browser] -->|GET /api/system/health| SYS[SystemController]
  B -->|GET /api/wall| WC[WallController]
  B -->|GET /api/hold-options| HOC[HoldOptionsController]
  B -->|GET POST /api/hold-sets| HSC[HoldSetsController]
  B -->|GET PUT DELETE /api/hold-sets/setId| HSC
  B -->|GET POST /api/hold-sets/setId/holds| HSC
  B -->|GET /api/hold-sets/setId/holds/status| HSC
  B -->|GET /api/hold-sets/setId/holds/id/model preview collider| HSC
  B -->|PUT /api/hold-sets/setId/holds/id/preview| HSC
  B -->|PUT DELETE /api/hold-sets/setId/holds/id| HSC
  B -.->|legacy GET /api/holds| HC[HoldsController]
  B -->|GET /api/holds/status| HC
  B -->|GET /api/holds/id/model| HC
  B -->|GET /api/holds/id/preview| HC
  B -->|GET /api/holds/id/collider| HC
  B -->|GET /api/holds/id/assets/fileName| HC
  B -->|POST /api/logs: coda limitata| LC[LogsController]
  HC --> AS[IAssetCatalogService]
  HSC --> HSS[IHoldSetService]
  HOC --> HCO[HoldCatalogOptions]
  WC --> AS
  LC --> LS[IFrontendLogService]
```

| Metodo | Percorso | Scopo |
|---|---|---|
| `GET` | `/api/system/health` | Disponibilità del backend. |
| `GET` | `/api/wall` | Modello GLB della parete con supporto range. |
| `GET` | `/api/hold-options` | Elenchi chiusi dell'anagrafica prese: `holdTypes` e `anchorings` (`{ code, label }`). |
| `GET`, `POST` | `/api/hold-sets` | Elenco dei set (`id`, `name`, `description`, `color`, `holdCount`, `createdAt`) e creazione con `{ name, description, color }` (nome obbligatorio 1-80 caratteri, descrizione facoltativa fino a 500). |
| `GET`, `PUT`, `DELETE` | `/api/hold-sets/{setId}` | Lettura, modifica di nome/descrizione/colore (le prese non vengono toccate) ed eliminazione del set con le sue prese. |
| `GET` | `/api/hold-sets/{setId}/holds` | Manifest del set: come quello legacy piu l'anagrafica `name`, `type`, `anchoring`, `color` (da `hold.json`). |
| `GET` | `/api/hold-sets/{setId}/holds/status` | Readiness `no-store` dei collider del set. |
| `POST` | `/api/hold-sets/{setId}/holds` | Upload multipart di un GLB (`model`) con miniatura PNG opzionale (`preview`), `type` e `anchoring` obbligatori, `name` e colore rilevato `color` facoltativi; collider generato a runtime. |
| `PUT` | `/api/hold-sets/{setId}/holds/{id}` | Modifica dell'anagrafica `{ name, type, anchoring }`; il colore rilevato resta invariato. |
| `GET` | `/api/hold-sets/{setId}/holds/{id}/model`, `/preview`, `/collider` | Modello, miniatura e collider della presa del set, con la stessa semantica degli endpoint legacy. |
| `PUT`, `DELETE` | `/api/hold-sets/{setId}/holds/{id}/preview`, `/api/hold-sets/{setId}/holds/{id}` | Sostituzione della miniatura (non usata dalla UI) ed eliminazione della presa. |
| `GET` | `/api/holds` | Legacy: manifest leggero delle prese di `holds`, senza contenuto GLB; include `colliderFailureReason`. Non usato dalla UI. |
| `GET` | `/api/holds/status` | Readiness `no-store`: solo `id`, `colliderStatus`, `colliderUrl`, `colliderFailureReason`. |
| `GET` | `/api/holds/{id}/model` | Modello GLB caricato on demand. |
| `GET` | `/api/holds/{id}/preview` | Immagine catalogo opzionale. |
| `GET` | `/api/holds/{id}/collider` | Documento JSON del Convex Hull pronto. |
| `GET` | `/api/holds/{id}/assets/{fileName}` | Asset opzionale appartenente alla presa. |
| `POST` | `/api/logs` | Eventi sanitizzati dal reporter frontend; ricevuta HTTP 202 correlata, accettazione best effort. |

Swagger UI e esposta su `/swagger`; il documento OpenAPI e `/swagger/v1/swagger.json`. Nella pipeline applicativa, eccezioni, binding/validazione MVC, risorse/route mancanti e status di errore condividono `ErrorResponse` con `errorId`, `requestId` e messaggio non tecnico. HTTP 416 conserva `Content-Range` e restituisce lo stesso JSON sicuro; i range validi restano HTTP 206. Risposte gia iniziate e rifiuti del trasporto/proxy precedenti alla pipeline non possono essere riscritti con questo contratto. Limiti dei payload, correlazione e schema, compresa la sezione Set Prese, sono nei [contratti backend](backend-contracts.md). Gli endpoint `api/holds/*` restano disponibili ma la UI usa solo `api/hold-sets/*`.

## Lifecycle Della Presa

Stato fisico dell'istanza, distinto dalla presenza nel catalogo e dalla modalita UI:

```mermaid
stateDiagram-v2
  [*] --> Detached: Utilizza / load on demand
  Detached --> Attached: Aggancia / click valido
  Detached --> Detached: target invalido / posa invariata
  Attached --> Attached: movimento o rotazione / commit oppure rollback
  Attached --> Detached: Sgancia
  Detached --> [*]: Rimuovi / torna disponibile nel catalogo
  Attached --> [*]: Rimuovi / torna disponibile nel catalogo
```

Modalita UI della presa selezionata:

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> AttachTargeting: Aggancia / presa detached
  AttachTargeting --> AttachTargeting: target invalido / nuovo tentativo
  AttachTargeting --> Idle: click valido / attached e selezionata
  Idle --> Moving: Sposta / presa attached
  Idle --> Rotating: Ruota / presa attached
  Moving --> Moving: click o drag / commit, rollback o no-change
  Rotating --> Rotating: click o drag / commit, rollback o no-change
  Moving --> Rotating: Ruota
  Rotating --> Moving: Sposta
  Moving --> Idle: Sgancia
  Rotating --> Idle: Sgancia
  AttachTargeting --> Idle: Escape / cleanup e deselezione
  Moving --> Idle: Escape / cleanup e deselezione
  Rotating --> Idle: Escape / cleanup e deselezione
  Idle --> Idle: Escape / deselezione
```

Lo stato fisico e `detached` o `attached`; la modalita UI e `idle`, `attach-targeting`, `moving` o `rotating`. `idle` non implica deselezione: il commit di aggancio conserva selezione e popup, sopprimendo la successiva selezione involontaria del click DOM; `Escape` deseleziona senza sganciare. Dopo un commit o rollback di trasformazione si resta in `moving` o `rotating`.

Il lifecycle mantiene una sola presa e una sola sessione drag attive, con cleanup senza commit su `pointercancel`, perdita della capture, blur, rimozione e cambio selezione. CON04 aggiunge regressioni deterministiche per le sequenze asincrone e gli eventi; la verifica finale cross-browser resta distinta dalla presenza di questi percorsi.

| Percorso | Stato e limite dell'evidenza |
|---|---|
| `pointerup` con sessione attiva | Conclude la transazione, elimina shadow e ripristina l'abilitazione precedente di OrbitControls; non termina la modalita di trasformazione. |
| `pointercancel` / `lostpointercapture` | Annulla handle e drag libero; il rilascio della capture dopo commit non annulla una nuova sessione. |
| Blur / cambio selezione / rimozione / `Escape` | Annulla preview, frame e stato pointer; rilascia capture e ripristina controlli. |
| Dettagli con caricamenti sovrapposti | Generazione della richiesta e cleanup idempotente scartano successi/errori obsoleti. |
| Errore irreversibile del rendering/callback scena | Arresta i frame, annulla interazioni, disabilita controlli e rifiuta comandi successivi senza mutazioni invisibili. |

## Flusso UI

L'applicazione usa un router a hash. All'apertura mostra la home con due scelte; lo spazio di lavoro 3D esiste solo dopo la scelta di un set.

```mermaid
flowchart TD
  HOME["Home #/"] -->|Anagrafica set prese| REG["Elenco set #/anagrafica"]
  HOME -->|Tracciatura| PICK["Scelta set #/tracciatura"]
  REG -->|Nuovo set: nome, descrizione e colore| DET["Dettaglio set #/anagrafica/setId"]
  REG -->|Apri / Aggiungi presa| DET
  REG -->|Filtri testo e colore| REG
  REG -->|Miniatura del carosello| MOD[Modale dettagli: anagrafica, quote e misure]
  REG -->|Modifica / Elimina con conferma| REG
  DET -->|Aggiungi presa: GLB, tipologia, ancoraggio| ADD{Colore in linea col set?}
  ADD -->|Si| DET
  ADD -.->|No: avviso non bloccante| WARN[Aggiungi comunque / Annulla]
  WARN --> DET
  DET -->|Modifica presa / Elimina presa| DET
  DET -->|Modifica set: colore solo indicativo| DET
  DET -->|Miniatura| MOD
  PICK -->|Set con prese| WS["Spazio di lavoro #/tracciatura/setId"]
  PICK -.->|Set vuoto: non selezionabile| PICK
  WS -->|Cambia set: ricarica pagina| PICK
  WS -->|Home: ricarica pagina| HOME
  WS -.->|Set inesistente: avviso| PICK
  UNKNOWN[Hash sconosciuto] --> HOME
```

Nello spazio di lavoro il flusso di tracciatura resta quello storico:

```mermaid
flowchart TD
  START[Avvio spazio di lavoro del set] --> CONFIG{Configurazione fisica valida?}
  CONFIG -->|Si| LOAD[Carica set, manifest del set e parete]
  CONFIG -->|No| ERROR[Errore in pagina: avvio bloccato]
  LOAD --> READY[Catalogo e scena pronti]
  READY --> USE[Utilizza]
  USE --> SPAWN[Spawn detached libero]
  SPAWN --> SELECT[Selezione e popup]
  SELECT --> DETAILS[Dettagli 3D con anagrafica e misure]
  SELECT --> ATTACH[Aggancia]
  ATTACH --> TARGET[Shadow target sulla parete]
  TARGET --> VALID{Endpoint valido?}
  VALID -->|Si| COMMIT[Commit attached]
  VALID -->|No| RETRY[Shadow rossa e nuovo tentativo]
  COMMIT --> MOVE[Sposta]
  COMMIT --> ROTATE[Ruota]
  MOVE --> PREVIEW[Shadow drag]
  ROTATE --> PREVIEW
  PREVIEW --> ENDPOINT{Endpoint disponibile e variato?}
  ENDPOINT -->|No| UNCHANGED[No-change o no-surface: posa invariata]
  ENDPOINT -->|Si| CHECK{Validazione endpoint}
  CHECK -->|Valido| TRANSFORM[Commit: resta moving o rotating]
  CHECK -->|Invalido| ROLLBACK[Rollback: resta moving o rotating]
  SELECT --> EXPORT[Genera JPG]
  SELECT --> REMOVE[Rimuovi e torna al catalogo]
  TARGET --> ESC[Escape: annulla e deseleziona]
  PREVIEW --> ESC
```

### Home, Anagrafica E Scelta Del Set

La home (`#/`) offre `Anagrafica set prese` e `Tracciatura`; un hash non riconosciuto viene normalizzato su `#/` senza nuove voci di cronologia. Le viste di anagrafica non creano scene WebGL persistenti e si smontano liberando timer, richieste e dialog.

- **Elenco set** (`#/anagrafica`): ogni set occupa una sezione a tutta larghezza, uno sotto l'altro, con bordo e sfondo tinti del colore del set: campione colore, nome, descrizione (se presente), numero di prese, colore `#RRGGBB`, data e comandi `Apri`, `Modifica`, `Elimina`. Sotto l'intestazione un **carosello** mostra le miniature delle prese (nome e tipologia) con scorrimento nativo (trackpad, touch, trascinamento col mouse, frecce della tastiera) e frecce che compaiono solo con contenuto in overflow; l'ultima card porta al dettaglio per aggiungere prese, un set vuoto mostra l'invito `Aggiungi presa`. Le prese di un set sono richieste solo quando la sua sezione si avvicina alla parte visibile della pagina (caricamento pigro, una richiesta per set). Il clic su una miniatura apre il modale dettagli.
- **Filtri dell'elenco**: la ricerca testuale cerca ogni parola nel nome o nella descrizione del set, senza distinzione di maiuscole e accenti. Il filtro colore (selettore, scorciatoie con i colori dei set esistenti) mostra i set il cui colore dista dal colore scelto al massimo la tolleranza del cursore `Somiglianza` (ΔE CIEDE2000 con peso della luminosita `kL = 2`, da `5` a `50`, predefinita `20`: `Molto simile`, `Simile`, `Affine`, `Ampia`), ordinati dal piu simile; `Azzera` disattiva il solo filtro colore. Testo e colore si combinano; senza risultati compare `Azzera filtri`. I filtri restano nella sessione del browser (`sessionStorage`).
- **Form del set**: `Nuovo set` e `Modifica` chiedono nome obbligatorio (1-80 caratteri dopo il trim), descrizione facoltativa (fino a 500 caratteri, con contatore) e colore `#RRGGBB` (salvato maiuscolo), validati anche dal backend. Il colore e indicativo: cambiarlo non modifica le prese, ne le miniature, ne i modelli. Dopo la creazione si apre il dettaglio; l'eliminazione chiede conferma e rimuove anche tutte le prese del set.
- **Dettaglio set** (`#/anagrafica/<setId>`): intestazione con nome, descrizione e colore; comandi `Aggiungi presa` (verde), `Modifica set` ed `Elimina set`. La griglia mostra miniatura, nome, tipologia, ancoraggio e stato del collider (`In attesa`, `In elaborazione`, `Pronto`, `Fallito` con motivo), aggiornato con polling degli stati finche esistono collider in elaborazione. Il clic sulla miniatura apre il modale dettagli, `✎` apre `Modifica presa` (nome, tipologia, ancoraggio; il colore rilevato non e modificabile) e `×` elimina la presa dopo conferma.
- **Aggiungi presa**: un dialog per un GLB alla volta (selettore o trascinamento; solo `.glb` fino a `50 MB` con intestazione `glTF`). Il browser analizza il modello con i materiali originali: genera la miniatura PNG `512x384`, misura l'ingombro e rileva il colore della presa (media del colore d'albedo pesata per area: `baseColorFactor` per colore medio della texture base e dei colori per vertice, in spazio lineare). Il nome e proposto dal nome del file; tipologia e ancoraggio sono obbligatori e scelti dagli elenchi fissi del backend (`GET /api/hold-options`: tipologie maniglione, tacca, lista, svaso, pinza, rovescio, laterale, buco, monodito, bidito, corno, appoggio, macro, volume; ancoraggi viti, bullone, viti e bullone). Il colore rilevato e confrontato con quello del set: entro ΔE `20` e `In linea`, altrimenti, al momento dell'aggiunta, un avviso non bloccante chiede `Aggiungi comunque` o `Annulla` (che non carica nulla); se il colore non e rilevabile la presa si aggiunge senza controllo. `Aggiungi e continua` carica e riporta il dialog pronto per la presa successiva, conservando l'ancoraggio scelto. Ogni presa caricata e inviata con `type`, `anchoring`, `name` e `color` rilevato; il backend salva l'anagrafica in `hold.json` e la miniatura come `PREV_<nome>.png`.
- **Miniature nella sessione**: il backend riusa il numero `Hold<n>` dopo un'eliminazione, quindi caricamenti ed eliminazioni fatti dalla pagina invalidano l'anteprima della presa e griglia e carosello aggiungono un parametro di versione all'URL (`holds/previewVersions.ts`): una presa nuova non mostra la miniatura di quella eliminata con lo stesso numero.
- **Scelta del set** (`#/tracciatura`): ogni set mostra nome, descrizione, numero di prese e colore; i set senza prese sono visibili ma non selezionabili, con un collegamento all'anagrafica. La scelta apre `#/tracciatura/<setId>`.
- **Spazio di lavoro**: l'intestazione mostra il set attivo (campione colore e nome; descrizione, numero di prese e colore nel suggerimento) con `Cambia set` e `Home`. Entrare, uscire o cambiare set ricarica la pagina: WebGL, Rapier e i listener globali non sopravvivono alla sessione precedente. Un set inesistente riporta alla scelta del set con un avviso. Il catalogo laterale mostra solo le prese del set scelto; in scena ogni presa conserva i materiali e il colore originali del proprio GLB.

### Catalogo E Dettagli

Il manifest del set (`/api/hold-sets/<setId>/holds`) viene caricato una volta per sessione e validato come la readiness (ID `HoldN` univoci, stati noti, URL relativi a `/api/`); i suoi valori entrano nelle card solo come testo o attributi, mai come HTML. Se il manifest del set fallisce o non e valido la parete viene caricata comunque e il pannello mostra l'errore del catalogo al posto delle card. Le preview sono richieste subito alla creazione delle card (`eager`), anche fuori viewport, e memorizzate nella cache di sessione; non sono lazy su visibilita o click. L'immagine e contenuta nel riquadro della card qualunque sia la sua dimensione. Un guasto di caricamento preview viene segnalato al reporter e mantiene il fallback della card. GLB e collider sono invece caricati on demand: il GLB quando si aprono i dettagli o si usa una presa, il collider quando la si inserisce in scena. I modelli con lo stesso URL condividono download, parsing, geometrie e texture tramite reference counting finche esistono riferimenti attivi.

Le card mostrano il nome della presa, mentre `data-hold-id` e lo snapshot di scena usano l'id `HoldN`. Solo finche esistono prese `Pending`/`Missing`, il catalogo richiede `/api/hold-sets/<setId>/holds/status` serialmente: intervallo iniziale `1 s`, timeout `10 s`, backoff degli errori fino a `30 s`. Aggiorna readiness, pulsante `Utilizza` e motivo del fallimento senza reload, refetch del manifest/preview o caricamento anticipato dei GLB; `Ready` e `Failed` sono terminali per il watcher; per `Failed` la card mostra sotto lo stato il testo `colliderFailureReason` fornito dal backend. Il dispose interrompe richiesta e timer. La discovery backend isola cartelle problematiche e suffissi numerici fuori range; dopo la discovery iniziale un ID mai accodato e `Failed`, non un Pending senza fine. Le prese caricate dall'anagrafica sono invece accodate al worker al momento dell'upload e passano a `Ready` senza riavvio. Non e un hot reload degli asset copiati a mano.

Il modale dettagli, uguale in anagrafica (griglia e carosello) e in tracciatura (catalogo e popup), affianca alla vista 3D il pannello **Dati anagrafici** (set, tipologia, ancoraggio, colore rilevato o `Non rilevato`, stato del collider; i codici sconosciuti sono mostrati come `Non specificato`) e il pannello **Misure** con larghezza (X), altezza (Y) e profondita (Z, sporgenza dalla parete) in millimetri, cioe il bounding box del GLB (in metri) senza la traslazione di centratura. Nella vista 3D le stesse misure sono disegnate come quote: linee colorate per asse lungo gli spigoli del bounding box con etichette in millimetri, nascondibili con l'interruttore `Mostra misure`. Le misure sotto i `100 mm` hanno un decimale.

Il viewer `Dettagli` e condiviso tra catalogo e popup. Una generazione identifica l'apertura corrente: chiusura/riapertura o aperture sovrapposte non accettano risultati obsoleti. Il cleanup viene predisposto prima dei caricamenti e rilascia observer, controlli, renderer, canvas, istanza e riferimento al modello anche dopo errori intermedi. Un caricamento completato dopo la chiusura rilascia la propria risorsa senza sostituire il viewer corrente.

### Inserimento In Scena

`Utilizza` fa nascere la presa nel campo visivo corrente: l'ancora e il punto di parete colpito dal raggio al centro dello schermo (se il raggio non colpisce nulla, il riferimento frontale della parete), arretrato verso la camera di `min(2 m, 40% della distanza camera-parete)`, aumentato quanto serve a staccare l'ingombro della presa dalla superficie ma mai oltre l'80% di quella distanza, quindi sempre davanti alla camera. I candidati sono una griglia deterministica sul piano perpendicolare alla direzione di vista, limitata all'80% dell'area inquadrata e con passo adattato (al massimo `30 cm`); viene scelto il primo che non interseca parete o altre prese, con la stessa ricerca cooperativa. Solo se l'area inquadrata e tutta occupata si usa la griglia storica a `2 m` dal riferimento frontale. La presa appena aggiunta e selezionata, quindi il popup compare subito. L'evidenziazione della selezione usa il canale emissivo del materiale oppure, sui materiali unlit che ne sono privi, schiarisce il colore del clone temporaneo. Il riferimento frontale e il punto colpito dal centro del bounding box lungo `-Z`; se il centro della parete e vuoto vale il centro del fronte del bounding box, senza bloccare l'avvio.

Prima dell'inserimento il collider viene controllato, senza alcuna correzione automatica: se la base dell'hull dista piu di `2 mm` dal piano locale `z = 0` (pivot non sul retro) o se la diagonale del suo ingombro e inferiore a `5 mm` o superiore a `3 m` (modello probabilmente non in metri), la presa non viene inserita, torna nel catalogo e il pannello indica la misura rilevata. Resta una sola istanza per modello.

### Targeting E Aggancio

La shadow gialla segue il ray centrale e orienta l'asse locale `+Z` sulla normale della parete tenendo il `+Y` della presa verso l'alto del mondo (lato destro orizzontale), poi applica il twist. Su tetto e pavimento, dove la normale e verticale entro circa `2,5°`, il sopra della presa prosegue per continuita strapiombo e placca: `+Z` sotto un tetto, `-Z` sopra un piano. L'orientamento iniziale non dipende quindi dalla faccia di provenienza. Il footprint della base non è disegnato, ma genera 37 campioni deterministici. Al click gli hit sono raggruppati per continuità e compatibilità delle normali; il gruppo dominante determina punto e normale. Una posa invalida non modifica la presa e rende temporaneamente rossa la shadow.

Camera change e resize ricalcolano il target dall'ultima posizione del puntatore anche a mouse fermo. Durante targeting il sinistro e riservato all'aggancio: il tasto destro ruota la camera e, con Ctrl/Shift/Meta, la trasla; all'uscita dalla modalita torna la mappatura normale (sinistro rotazione, destro pan). Lo zoom avvicina la camera verso il cursore fino a `5 cm` dal punto di lavoro, indipendentemente dalle dimensioni della parete. Durante drag la camera e congelata e il resize e rinviato, poi applicato alla chiusura della sessione. Popup e frecce usano i bounds proiettati della presa, non offset fissi indipendenti dalla geometria: il riquadro delle frecce e limitato alla viewport, cosi restano raggiungibili anche con una presa che la riempie, e in `Sposta` il popup sale sopra la freccia "su" in una fascia separata.

La selezione col click e l'avvio del drag libero ignorano una presa coperta dalla parete lungo lo stesso raggio (margine pari alla tolleranza parete piu `2 mm`, per non scartare le prese appoggiate): una presa nascosta dietro uno spigolo non si seleziona cliccando sulla superficie che la copre.

### Movimento E Rotazione

Il click sulle frecce richiede `1 cm` o `1°`, arrestando il passo alla frazione ammessa dalle query. Solo i click di movimento restano entro `5°` dalla normale di aggancio e si arrestano su gap o discontinuita; in quei casi il messaggio suggerisce il trascinamento per passare su un'altra faccia. Oltre la soglia pointer di `4 px`, il gesto diventa una transazione: la presa reale e il collider restano invariati, la shadow mostra il candidato e il rilascio valida solo l'endpoint, senza query collisioni durante pointermove. Il drag da freccia e vincolato all'asse; quello iniziato sulla presa usa entrambe le dimensioni dello schermo e conserva l'offset di presa: il bersaglio e la proiezione iniziale del contact point piu lo spostamento del puntatore, quindi una presa grande afferrata dal bordo non scatta sotto il cursore. Il drag usa la prima superficie visibile dell'intero modello, puo cambiare pannello senza limite di `5°` e trasporta l'orientamento sulla nuova normale. Un endpoint invalido annulla tutto; senza hit la shadow e nascosta e l'endpoint non e committabile, fino a un nuovo hit.

Gli aggiornamenti da frecce/handle e drag libero sulla presa sono raggruppati tramite RAF; al rilascio viene applicata l'ultima posizione del puntatore prima del commit. Al rilascio di una sessione valida si esegue esattamente una `validatePose` solo con endpoint disponibile e variato; `no-change` e `no-surface` terminano senza validazione fisica endpoint. I raycast geometrici per trovare la superficie non sono inclusi in questo conteggio. La verifica esaustiva delle query native resta un criterio di accettazione distinto dal contatore applicativo.

### Validazione Fisica E Limiti

`PhysicsWorld` misura la posa originale con `collider.contactShape` contro l'intero TriMesh e le altre prese, senza spostarla verso l'esterno lungo la normale del pannello. La broadphase AABB nativa seleziona i candidati con semiestensione `raggio + prediction`; i contatti negativi devono essere confermati da `intersectsShape`, mentre risposte contraddittorie oltre epsilon rendono la posa incerta e non committabile. Il contatto e valido; la tolleranza parete e configurabile in `1..10 mm`, decimali inclusi, default `5 mm`, mentre fra prese resta immutabile a `1 mm`. L'epsilon numerico separato resta `2e-6 m`. Per endpoint e intervalli governa il minimo per contatto di `distance + tolerance`, non la distanza grezza piu profonda con una soglia unica: ad esempio una parete a `-4 mm` entro i suoi `5 mm` non puo mascherare una presa a `-2 mm` oltre il suo `1 mm`. Le sole query fra coppie convesse supportate usano copie normalizzate di fattore `100`, con gli stessi vertici e indici degli hull precalcolati e distanze riconvertite in metri. Non vengono generati hull frontend: GLB, geometria renderizzata e collider del mondo restano invariati.

Due hull con il retro complanare (prese sullo stesso pannello), in particolare con lo stesso punto di contatto, portano GJK/EPA in un caso degenere: la query riporta distanza `~0` anche quando le prese sono compenetrate e `intersectsShape` puo dare esiti discordi. Quando la distanza fra due prese rientra nell'epsilon, il contatto viene quindi ripetuto su quattro pose spostate di `20 µm` in direzioni non complanari: una penetrazione oltre lo spostamento, confermata dall'intersezione, sostituisce la misura degenere e blocca la posa come `hold-collision`; se tutte le sonde restano entro lo spostamento le prese si toccano soltanto e la posa resta valida.

Per i click, lo shape cast opera solo a rotazione fissa e da partenza separata, arrestando la traslazione prima del primo contatto, anche verso il pavimento: la tolleranza non autorizza lo sweep a proseguire fino alla profondita ammessa. Contatti iniziali e rotazione sono gestiti dalla suddivisione ricorsiva degli intervalli, confrontando il margine minimo `distance + tolerance` con il massimo moto dei punti del collider, dato da traslazione piu raggio per angolo di rotazione. Ogni chiamata usa budget `512` e bound minimo `2e-6 m`; gli intervalli incerti o irrisolti sono bloccati conservativamente, non accettati perche gli endpoint sono liberi. Un arresto dovuto a un contatto accertato al limite di tolleranza e riportato con la sua causa (`wall-collision` o `hold-collision`); `path-unresolved` resta alle risposte contraddittorie e al budget esaurito. La regressione pavimento/pinna nello stesso collider con contatto iniziale passa, ma non elimina il limite nativo dei cast da contatto iniziale. Il drag resta editoriale endpoint-only e non usa questo controllo del percorso. Il surface-lock dei click resta a `5 gradi` e il gap massimo di riproiezione a `5 mm`, indipendenti dalla tolleranza parete.

Limiti noti Rapier `0.12.0` accettati per v0.0.1, riproduzioni CON09 e valutazioni future sono centralizzati nello [stato della versione](../sdd-specs/06-stato-versione-v0.0.1.md). Questa sezione descrive l'algoritmo implementato, non garanzie fisiche universali.

La tolleranza configurabile (`DEC-026`) non garantisce che ogni superficie sia agganciabile ne compensa necessariamente tutte le imperfezioni di modelli da foto/fotogrammetria. Una soglia maggiore ammette maggiore penetrazione parete, non corregge la mesh o la precisione delle query.

Se una query rileva una violazione accertata e un altro collider restituisce dati incerti, prevale la violazione: la posa resta rifiutata per collisione, non per semplice incertezza. Blocker, handle, penetrazione, tolleranza e `uncertain: false` restano riferiti allo stesso contatto. Senza violazioni confermate, l'incertezza resta bloccante e produce `path-unresolved`.

### Export

`Genera immagine` produce un JPG con lato lungo `2560 px`, rapporto della viewport e qualità `0.90`. Il render temporaneo clona camera e proiezione esatte, senza ricalcolare l'aspect dai pixel arrotondati, conserva lo sfondo, esclude DOM, evidenziazioni, shadow e indicatori e ripristina lo stato nel `finally`, anche su errore render/JPEG. Il comando e disabilitato durante un drag.

## Responsabilità Backend E Frontend

```mermaid
flowchart LR
  subgraph Backend
    DISC[Discovery asset]
    SERVE[Serving HTTP e range]
    HULL[Generazione Convex Hull]
    HASH[Hash e invalidazione]
    ERR[Error contract]
    LOG[Logging Serilog]
  end
  subgraph Frontend
    CATALOG[Catalogo sessione]
    THREE[Rendering three.js]
    RAPIER[Fisica Rapier]
    UX[Macchina a stati UX]
    PREVIEW[Shadow e drag endpoint-only]
    IMAGE[Export JPG]
  end
  DISC --> CATALOG
  SERVE --> THREE
  HULL --> RAPIER
  HASH --> RAPIER
  UX --> THREE
  UX --> RAPIER
  PREVIEW --> THREE
  PREVIEW --> RAPIER
  THREE --> IMAGE
   UX -->|riepiloghi sicuri e limitati| LOG
  ERR --> UX
```

## Flusso Convex Hull

```mermaid
sequenceDiagram
  participant W as Worker backend
  participant A as Asset catalog
  participant F as File system
  participant C as Client Rapier
  W->>A: enumera Hold-number
  A->>F: legge GLB e collider.json
  alt collider assente, hash diverso o generatorVersion diversa
    W->>F: legge vertici GLB
    W->>W: calcola Convex Hull
    W->>F: scrive collider.json atomico
  else collider coerente
    W->>W: riusa il documento
  end
  C->>A: GET collider
  A-->>C: vertici, indici obbligatori, sourceHash, generatorVersion
  C->>C: crea collider cinematico
```

Formati GLB: sono lette solo le mesh della scena di default, con le trasformazioni dei nodi; la validazione Strict non e applicata, quindi sono accettati anche GLB con metadati imprecisi che il browser carica. Non sono supportati GLB con compressione Draco (`KHR_draco_mesh_compression`) o meshopt (`EXT_meshopt_compression`), ne mesh piatte o con meno di 4 vertici: la presa resta `Failed` e `colliderFailureReason` ne indica il motivo. Anche il frontend non ha decoder: un GLB di parete o di presa che dichiara Draco, o che richiede meshopt, viene rifiutato prima del parsing con il messaggio `GLB compresso (Draco o meshopt) non supportato`. Le geometrie di parete con attributi interleaved sono lette come le altre. Un hull oltre `2048` vertici (tipico della fotogrammetria) e ridotto a un'approssimazione interna deterministica. `generatorVersion` (oggi `2`) fa rigenerare all'avvio i collider prodotti da versioni precedenti dell'algoritmo. Gli asset sono serviti con `Cache-Control: no-cache`. Dettagli nei [contratti backend](backend-contracts.md).

## Flusso Drag Transazionale

```mermaid
sequenceDiagram
  participant U as Utente
  participant O as Input handle o canvas
  participant S as WallScene
  participant P as Rapier
  U->>O: pointerdown
  U->>O: movimento oltre 4 px
  O->>S: begin drag
  S->>S: crea shadow runtime
  loop pointermove: ultimo candidato via RAF per handle e drag libero
    U->>O: pointermove
    O->>S: aggiorna candidato geometrico
    S->>S: aggiorna solo shadow
  end
  U->>O: pointerup
  O->>S: aggiorna candidato finale e richiede commit
  alt sessione valida, endpoint disponibile e variato
    S->>P: esattamente una validatePose endpoint
    alt posa valida
      S->>P: aggiorna corpo cinematico una volta
    else posa invalida
      S->>S: conserva posa e stato iniziali
    end
  else no-change o no-surface
    S->>S: posa invariata, zero validatePose endpoint
  end
  S->>S: elimina shadow, ripristina OrbitControls
  Note over O,S: La modalita resta moving o rotating
```

La sequenza descrive una sessione attiva conclusa normalmente, non un click incrementale ne la matrice completa delle cancellazioni. Nessuna `validatePose`, `contactShape` o shape-cast durante pointermove; restano i raycast geometrici. Una richiesta senza sessione valida e `not-available` e non esegue la validazione endpoint.

## Configurazione

Il backend legge `source/backend/src/TheRouteSetter.Api/appsettings.json`:

- `AssetStorage.RootPath`: radice che contiene `main-wall` e `holds`;
- `AssetStorage.MainWallDirectory`: directory della parete;
- `AssetStorage.HoldsDirectory`: directory delle prese legacy;
- `AssetStorage.HoldSetsDirectory`: directory dei Set prese, default `hold-sets`, relativa alla radice oppure assoluta (i test E2E la puntano a una cartella temporanea con `AssetStorage__HoldSetsDirectory`);
- `Logging.FilePath`: pattern file Serilog;
- `Logging.RetentionDays`: retention, valore predefinito 7;
- `Logging.QueueCapacity`: capacità della coda asincrona.

Le variabili d'ambiente ASP.NET Core possono sovrascrivere i valori con la sintassi `Sezione__Chiave`, per esempio `AssetStorage__RootPath`.

Il frontend usa:

- `E2E_FRONTEND_PORT`, `E2E_BACKEND_PORT`, `E2E_BACKEND_COMMAND`, `E2E_REUSE_SERVER` per la suite E2E (fixture dei set descritta in [test automatici](test-automatici.md));
- `E2E_BROWSERS`: matrice opzionale separata da virgole, default `chromium`; valori `chromium,chrome,msedge,firefox`, senza skip silenzioso se il browser richiesto manca;
- `PERF_FRONTEND_PORT`, `PERF_BACKEND_PORT`, `PERF_BACKEND_COMMAND`, `PERF_BROWSER`, `PERF_HEADLESS`, `PERF_DURATION_MS`, `PERF_HOLD_COUNT` e `PERF_SMOKE` per il benchmark. Lo smoke ridotto non certifica il profilo hardware; comandi e metodo split-phase in [test automatici](test-automatici.md).

### Tolleranza Parete Runtime

Il file sorgente da modificare e `source/frontend/public/physics-config.json`. Contenuto iniziale:

```json
{
  "wallPenetrationToleranceMm": 5
}
```

Il valore e un numero JSON in millimetri da `1` a `10` inclusi. Sono ammessi decimali, ad esempio `7.5`, con punto e senza virgolette: non `"5"` o `7,5`. Nessun commento, virgola finale o chiave aggiuntiva. La tolleranza fra prese e sempre `1 mm` e non ha una chiave modificabile; l'epsilon resta `2e-6 m`.

Il frontend richiede il file una sola volta al bootstrap con `cache: 'no-store'`, prima di creare la scena. Non lo importa nel bundle e non lo rilegge durante le interazioni. La configurazione resta fissa per quella sessione; solo una nuova apertura/reload applica il valore cambiato. File mancante, errore HTTP/rete, JSON malformato o valore invalido impediscono l'avvio senza ripiegare silenziosamente su `5 mm`: compare un errore gestito nella pagina, non un'eccezione `pageerror` non gestita. Correggere il file servito e ricaricare.

**Prima di modificare il file, esportare l'eventuale vista da conservare con `Genera immagine`.** Il reload perde tutte le prese e lo stato della sessione. Il JPG salva soltanto un riferimento visivo: non e una sessione editabile e non permette di ripristinare la tracciatura. Vite puo ricaricare automaticamente la pagina non appena si modifica un file in `public`, quindi non attendere il reload manuale per esportare.

In sviluppo, con `npm run dev` gia avviato:

1. Esportare prima dell'edit se serve un riferimento della sessione corrente.
2. Modificare il numero in `source/frontend/public/physics-config.json` e verificare il JSON.
3. Ricaricare la pagina se Vite non l'ha gia ricaricata; controllare il valore attivo in console come indicato in Avvio Debug.

Non occorrono riavvio del backend, riavvio del frontend, compilazione o nuova installazione delle dipendenze per questo cambio di valore: Vite serve direttamente `public`.

In produzione, il codice che introduce questa funzionalita richiede prima la normale installazione delle dipendenze (`npm ci`), build (`npm run build`) e distribuzione iniziali. Dopo tale deploy:

1. Individuare il `dist/physics-config.json` effettivamente distribuito e servito dal sito (alla base URL dell'applicazione).
2. Dopo l'eventuale export, modificarne il numero e ricaricare la pagina. Con un server statico non servono rebuild o riavvio del server/backend.
3. Riportare il valore permanente in `source/frontend/public/physics-config.json`: il build successivo copia `public` e sovrascrive il file in `dist`.

Modificare soltanto `source/frontend/public/physics-config.json` non cambia un deploy esistente: occorre ricompilare/distribuire oppure copiare quel JSON nella posizione servita. Configurare server statico, reverse proxy e CDN/cache affinche rispettino `Cache-Control: no-store` per `physics-config.json`; il `no-store` della fetch browser non sostituisce la configurazione degli intermediari. In DevTools Network verificare che la risposta contenga il nuovo valore.

Evidenza prodotta durante l'implementazione `DEC-026`: su una build di produzione in dist temporanea, il file reale servito e stato modificato `5 -> 3 -> 5` e ciascun valore e stato applicato al reload senza rebuild fra le modifiche. Non e soltanto una risposta simulata nei test e non e una verifica del deployment operativo. Anche gli esiti unitari `331/331` in `12` file ed E2E `43/43` sono evidenze dell'implementazione, non test prodotti o eseguiti dall'utente. La conferma dell'utente riguarda la risoluzione del bug funzionale originale. Provenienza corrente nel report di stato; il [report storico DEC-026](../phases-outcome/Wall_tolerance_configuration_done.md) resta invariato.

### Prove Consigliate

| Valore parete | Uso suggerito |
|---|---|
| `1 mm` | Baseline piu restrittiva, confrontabile con la precedente soglia unica. |
| `3 mm` | Prova conservativa. |
| `5 mm` | Default raccomandato sulla base delle pose reali verificate. |
| `7.5 mm`, `10 mm` | Prove esplorative; non una garanzia di risoluzione su tutte le superfici. |

Confrontare gli stessi punti, click `+/-1 cm` e twist `+/-1 grado`, annotando il valore attivo e il motivo del rifiuto. Ogni reload azzera la sessione: esportare prima di ciascun edit. I risultati reali verificati sono in `docs/test-automatici.md`; non modificare soglia hold, limite angolare o gap per queste prove.

## Avvio Live

Questa sezione descrive lo sviluppo locale con Vite e `dotnet run`, non un deployment di produzione. Per pubblicare l'applicazione usare la sezione Produzione seguente.

Prerequisiti: .NET SDK `8.0.424`, Node.js `22.18.0`, npm `10.9.3` e Google Chrome Stable desktop con WebGL 2.0.

Backend, dalla cartella `source`:

```powershell
dotnet restore .\TheRouteSetter.sln --locked-mode
dotnet run --project .\backend\src\TheRouteSetter.Api\TheRouteSetter.Api.csproj --launch-profile http
```

Frontend, dalla cartella `source/frontend`:

```powershell
npm ci
npm run dev -- --host 127.0.0.1
```

Aprire `http://127.0.0.1:5173`: compare la home. Il proxy Vite inoltra `/api` a `http://127.0.0.1:5080`. Senza set in `hold-sets` l'anagrafica e vuota: creare un set e caricare i GLB, oppure generare i set dimostrativi con `npm run build:demo-sets` in `tools/hold-generator` e riavviare il backend.

## Produzione

Procedura minima di riferimento, non eseguita ne certificata in questo aggiornamento. Sostituire percorsi e dominio con quelli dell'ambiente; i controlli HTTP sotto sono verifiche da eseguire, non esiti di un deploy gia testato. La build frontend e statica: ne Vite dev/preview ne `dotnet run` sono il servizio di produzione.

Pubblicare il backend dalla cartella `source`:

```powershell
dotnet restore .\TheRouteSetter.sln --locked-mode
dotnet publish .\backend\src\TheRouteSetter.Api\TheRouteSetter.Api.csproj -c Release --no-restore -o .\publish\api
```

Preparare il frontend dalla cartella `source/frontend`:

```powershell
npm ci
npm run build
```

Distribuire il contenuto di `source/publish/api` nella directory API e quello di `source/frontend/dist` nella directory del sito statico, incluso `physics-config.json`. Il publish indicato richiede il runtime ASP.NET Core 8 sul server. Distribuire separatamente `main-wall`, `holds` e `hold-sets`: non assumere che il publish includa gli asset esterni.

Esempio Windows, dalla directory API pubblicata, con directory asset e log gia predisposte:

```powershell
$env:ASPNETCORE_ENVIRONMENT = 'Production'
$env:AssetStorage__RootPath = 'D:\RouteSetter\assets'
$env:Logging__FilePath = 'D:\RouteSetter\logs\log-.json'
dotnet .\TheRouteSetter.Api.dll --urls http://127.0.0.1:5080
```

`AssetStorage__RootPath` deve essere assoluto e contenere `main-wall` e `holds`. L'identita del servizio deve poter leggere gli asset e creare/sostituire i `collider.json` nelle cartelle delle prese, creare, rinominare ed eliminare cartelle e file in `hold-sets` (set, upload, anteprime), oltre a scrivere e rimuovere i file nella directory log per la retention. Non riusare il `RootPath` relativo di sviluppo. Configurare directory di lavoro, variabili e avvio/riavvio nel gestore di servizi della piattaforma; il comando sopra da solo non installa un servizio.

Servire `dist` con un server statico e inoltrare `/api/` alla API sulla stessa origine, mantenendo il prefisso. Esempio minimo Nginx, con percorsi da adattare:

```nginx
server {
    listen 80;
    server_name routes.example.test;
    root D:/RouteSetter/site;
    index index.html;

    location = /physics-config.json {
        add_header Cache-Control "no-store" always;
        try_files $uri =404;
    }
    location /api/ {
        proxy_pass http://127.0.0.1:5080;
    }
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

L'esempio non configura TLS: predisporre HTTPS e le regole di rete prima dell'esposizione pubblica. Nessuna autenticazione e aggiunta dall'applicazione; valutare le restrizioni di accesso al proxy. `/swagger` non e inoltrato dall'esempio: verificarlo sull'origine backend oppure pubblicarlo esplicitamente secondo la policy dell'ambiente. Controllare sul sito distribuito pagina iniziale, `/api/system/health`, `/api/hold-sets`, `/api/wall` e `physics-config.json`; verificare download GLB/collider, supporto range e scrittura log con l'identita effettiva del servizio. L'API non serve automaticamente il frontend statico e il proxy Vite non esiste in produzione.

## Avvio Debug

Backend con hot reload, dalla cartella `source`:

```powershell
dotnet watch --project .\backend\src\TheRouteSetter.Api\TheRouteSetter.Api.csproj run --launch-profile http
```

Frontend con HMR e source map, dalla cartella `source/frontend`:

```powershell
npm run dev -- --host 127.0.0.1
```

Usare DevTools del browser per TypeScript/WebGL e il debugger .NET dell'IDE collegato al processo API. Lo snapshot `window.__ROUTE_SETTER_SCENE__` è diagnostico per gli E2E; la telemetria `window.__ROUTE_SETTER_PERFORMANCE__` esiste solo con query string `?performance=1`.

Per diagnosticare un rifiuto, consultare in sola lettura lo snapshot corrente in DevTools, senza modificarlo:

```javascript
window.__ROUTE_SETTER_SCENE__?.collisionTolerancesMm
window.__ROUTE_SETTER_SCENE__?.lastActionResult?.reason
window.__ROUTE_SETTER_SCENE__?.lastPoseDiagnostic
```

Con il file iniziale, `window.__ROUTE_SETTER_SCENE__.collisionTolerancesMm` restituisce `{ wall: 5, holds: 1 }`. Sono valori attivi in millimetri da leggere, non da assegnare per cambiare la fisica. `lastPoseDiagnostic.toleranceMeters` e invece in metri e indica la soglia scelta per il contatto governante dal minimo `distance + tolerance`, non necessariamente il contatto con distanza grezza piu profonda; anche `penetrationMeters` va interpretato rispetto a quel contatto, non come massimo globale indipendente.

`reason` distingue `wall-collision`, `hold-collision`, `no-surface`, `surface-gap`, `normal-limit`, `no-change` e `path-unresolved`; puo essere assente quando non applicabile. `path-unresolved` significa arresto conservativo, non collisione accertata. `lastPoseDiagnostic` contiene `position`, `rotation` (quaternion), `blocker`, `penetrationMeters`, `toleranceMeters`, `colliderHandle` e il booleano `uncertain` dell'ultima `validatePose` oppure, quando un click si arresta lungo il percorso, del contatto che lo ha fermato. Puo essere nullo o precedente all'azione corrente (ad esempio no-op o controllo del percorso senza query endpoint); non rappresenta una cronologia ne una misura certificata nei casi limite descritti sopra. Una violazione accertata prevale su risposte contraddittorie di altri collider: tutti i campi restano associati al contatto della violazione e `uncertain = false`. Senza violazioni accertate, viene selezionato un contatto incerto con campi coerenti e `uncertain = true`, senza sentinelle infinite in `penetrationMeters`: la UI restituisce `path-unresolved` anche in presenza di un blocker. Sono dati volatili in memoria, senza log persistenti, invii di rete o logging per frame.

## Errori E Logging

Il middleware di correlazione assegna un identificatore alla richiesta; la pipeline produce il contratto sicuro della sezione API quando puo ancora scrivere la risposta. Serilog scrive JSON tramite consumer asincrono con coda limitata, livelli .NET `Trace..None` e override per prefisso di categoria. Il logger di completamento HTTP usa l'istanza dell'host tramite DI. La retention usa l'eta `LastWriteTimeUtc` e il pattern configurato, all'avvio e al cambio giorno anche senza eventi tramite timer idle, non il semplice numero di file.

`AppError` e gli helper HTTP separano messaggio pubblico, categoria e identificativi validati dai dettagli tecnici. `main.ts` collega i catch applicativi e gli eventi globali `error`/`unhandledrejection` a `ErrorReporter`; gli handler globali non sopprimono la diagnostica nativa del browser. Il reporter conserva al massimo `20` eventi e `100` chiavi di deduplica per `30 s`, con un invio alla volta, throttle `1 s`, timeout `5 s` e massimo `3` tentativi; il proprio trasporto non genera segnalazioni ricorsive. Nessun log persistente nel browser, payload grezzo o rete per frame. Anche i guasti preview caricata dal catalogo vengono segnalati; `lastActionResult.reason` e `lastPoseDiagnostic` restano invece diagnostica locale volatile.

L'avvio fallisce in modo chiuso se configurazione, parete o inizializzazione non sono recuperabili. Dopo un guasto irreversibile di rendering/callback, la scena ferma i frame e rifiuta ulteriori comandi, aggiunte ed export: non prosegue a modificare una composizione non piu visibile. Gli errori locali recuperabili mantengono rollback e operazioni indipendenti. Questo comportamento non promette recupero universale da ogni eccezione. La sanitizzazione e ricorsiva e il contesto browser usa una allowlist; dati personali arbitrari non etichettati non sono riconoscibili con garanzia assoluta: inviare solo riepiloghi diagnostici.

## Risoluzione Problemi

- `Parete non disponibile`: verificare `AssetStorage.RootPath`, la cartella `main-wall` e `GET /api/wall`.
- Configurazione fisica non valida/non disponibile: controllare la risposta di `physics-config.json`, numero `1..10` senza virgolette, punto decimale, nessun commento o altra chiave. Correggere il file effettivamente servito, controllare cache/proxy e ricaricare; nessun fallback automatico. Questo caso non richiede una correzione generale del backend.
- Presa senza pulsante `Utilizza`: verificare `colliderStatus` e `colliderFailureReason` nel manifest del set e la presenza di `collider.json`.
- Set non elencato: verificare `set.json` (JSON leggibile, colore `#RRGGBB`; `name` mancante viene ricavato dalla descrizione o dall'id) e il nome della cartella (`[a-z0-9-]`); le cartelle scartate producono un `Warning` nel log. Un set copiato a mano dopo l'avvio ha i collider `Failed` finche il backend non viene riavviato.
- Eliminazione di set o prese in errore HTTP 500 su Windows: un altro processo tiene aperte le cartelle di `hold-sets` (es. un watcher sul file system); chiuderlo e riprovare.
- Tipologia o ancoraggio `Non specificato`: `hold.json` della presa manca o contiene un codice non presente in `GET /api/hold-options`; correggerlo con `Modifica presa` (il backend registra un `Warning` per presa e motivo).
- Presa assente dal catalogo: cercare nel log di avvio i `Warning` della discovery (nome cartella diverso da `Hold<numero>`, nessun `.glb`) e il percorso della radice asset registrato a `Information`.
- Errori proxy frontend: verificare che il backend ascolti sulla porta `5080` o impostare `E2E_BACKEND_PORT` coerentemente.
- WebGL non disponibile: aggiornare driver/browser e verificare l'accelerazione hardware.
- Benchmark a pochi FPS in headless: eseguire headed; SwiftShader e il throttling RAF non certificano il profilo hardware.
- Porta occupata: terminare il processo esistente o impostare le variabili porta supportate dalle configurazioni Playwright/Vite.
