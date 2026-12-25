# Specifica dei requisiti
## Applicazione per tracciatura vie climbing indoor

Ogni requisito usa ID `REQ-<DOMINIO>-<NUMERO>` e include criteri di accettazione verificabili.

Domini: ARC, MOD, CAT, SCN, FIS, HUL, UI, UX, IMG, VIE, PRF, ERR, LOG, TST, DOC, DEP.

## Baseline v0.0.1 e prevalenza

Le fasi 0-9 e i relativi report restano congelati come baseline storica. Dalla fase 9UX in avanti i requisiti aggiornati in questo documento sostituiscono le precedenti regole di interazione basate su snap automatico, comandi avanti/indietro, pannello comandi fisso e shortcut globali. Non e richiesto retrofittare i report delle fasi congelate.

### Requisiti e accettazione di versione

I criteri restano normativi entro costituzione e decisioni esplicite; design, codice e report non li riducono implicitamente. La matrice `04` collega requisiti e test ma non certifica da sola il loro soddisfacimento. Restano tutti i `101` requisiti attivi della v0.0.1 e l'ID storico `REQ-TST-008`; i `15` requisiti `REQ-VIE-*` di `DEC-033` portano i requisiti attivi a `116`.

Lo sviluppo di **v0.0.1 e CHIUSO e ACCETTATO dall'utente con limiti noti** (`DEC-029`). `REQ-ARC-007` e aggiornato al supporto ufficiale solo Chrome; `DEC-028` mantiene prefisso dei click senza sliding e indici hull obbligatori. Le limitazioni accettate sono eccezioni di release, non eliminazioni di funzionalita, test implicitamente superati o correzioni dei limiti. [06-stato-versione-v0.0.1.md](06-stato-versione-v0.0.1.md) e l'unica fonte di stato, rischi, eccezioni ed esiti con provenienza; le attenzioni residue non bloccano questa chiusura.

### Aggiornamenti successivi alla v0.0.1

Dopo la chiusura, `DEC-030` (robustezza e usabilita su prese e pareti eterogenee, rimozione del codice legacy) e `DEC-031` (istanza unica confermata, asset non conformi solo segnalati) aggiornano il testo dei requisiti esistenti senza introdurre nuovi ID: discovery e formati asset (`REQ-MOD-*`, `REQ-HUL-*`), inserimento nel campo visivo (`REQ-SCN-005`), orientamento di aggancio (`REQ-FIS-006`), drag libero con offset (`REQ-UX-007`), camera (`REQ-UI-003`, `REQ-UX-008`), feedback (`REQ-UX-010`) e baseline dipendenze (`REQ-DEP-004`). Effetti sui punti di attenzione e nuovi limiti noti in [06-stato-versione-v0.0.1.md](06-stato-versione-v0.0.1.md).

`DEC-033` (2026-12-16) introduce l'anagrafica vie con persistenza server: nuovo dominio `VIE` (`REQ-VIE-001..015`) e revisione di `REQ-ARC-005` coerente con `C4`.

## ARC - Architettura

**REQ-ARC-001 - Architettura a due livelli.**
Backend ASP.NET Core Web API + frontend browser con three.js.
- Criteri: backend e frontend sono separati; comunicazione via REST/JSON.

**REQ-ARC-002 - API standard.**
OpenAPI/Swagger + separazione Controller/Service.
- Criteri: Swagger disponibile; controller senza business logic.

**REQ-ARC-003 - Rendering client-side.**
- Criteri: nessun rendering 3D lato server.

**REQ-ARC-004 - Rapier solo client-side.**
- Criteri: backend senza dipendenze Rapier; interazioni continue senza chiamate REST.

**REQ-ARC-005 - Persistenza tracciature solo server ed esplicita.**
- Criteri: revisione approvata dall'utente in `DEC-033` (`C4`), che sostituisce il precedente criterio "nessun endpoint di salvataggio; il reload riparte dallo stato iniziale". Le tracciature si salvano solo tramite le API dell'anagrafica (`REQ-VIE-*`) su richiesta esplicita dell'utente; nessun salvataggio automatico ne persistenza della tracciatura nel browser. Un reload riapre la revisione nello stato salvato e perde soltanto le modifiche non salvate, dopo l'avviso del browser.

**REQ-ARC-006 - Nessuna autenticazione/autorizzazione.**
- Criteri: nessun login/token/ruoli richiesti per l'uso.

**REQ-ARC-007 - Compatibilita browser.**
- Criteri: per v0.0.1 funzionamento ufficialmente supportato su Chrome Stable desktop con WebGL 2.0, senza installazioni aggiuntive. Ultima versione testata: Chrome 152; nessuna garanzia automatica per ogni futura Stable del vendor. Edge e Firefox sono esplorativi, non target ufficiali ne blocchi di release. Revisione normativa approvata dall'utente in `DEC-029`, coerente con `C12` e `app_definition.md`.

**REQ-ARC-008 - No REST ad alta frequenza.**
- Criteri: durante movimento continuo non ci sono chiamate per frame/mouse move.

## MOD - File modelli

**REQ-MOD-001 - Struttura cartelle.**
`main-wall` + `holds/Hold<number>` (es. `Hold1`, `Hold2`).
- Criteri: naming hold univoco `Hold<number>` in tutti i flussi.
- Discovery: e una presa soltanto la cartella il cui nome corrisponde esattamente, con maiuscole e minuscole, a `Hold` seguito da cifre rappresentabili come intero; il modello e il primo `.glb` in ordine alfabetico (estensione e ordinamento senza distinzione di maiuscole), anche per la parete in `main-wall`. Cartelle con altro nome (`hold3`, `Hold_3`), cartelle senza `.glb` e cartelle con piu `.glb` sono segnalate una sola volta a `Warning` nel log di avvio, insieme alla radice asset risolta (`Information`) e alle cartelle `main-wall`/`holds` mancanti; non sono errori bloccanti per le altre prese.

**REQ-MOD-002 - Caricamento tollerante.**
GLB obbligatorio; texture/asset opzionali.
- Criteri: hold senza texture e comunque caricabile.
- "Opzionale" vale per i file della cartella non referenziati dal GLB: la loro assenza non impedisce discovery ne caricamento. Una risorsa referenziata dal GLB (texture o buffer esterni) che non si carica e invece un errore di caricamento dell'intera presa (`AssetLoad`), non un asset opzionale mancante.

**REQ-MOD-003 - Anteprima PREV_.**
- Criteri: catalogo usa file `PREV_`; errore preview singola hold non blocca il catalogo.
- E usato il primo file il cui nome inizia con `PREV_` (prefisso senza distinzione di maiuscole) in ordine alfabetico; la preview resta facoltativa.

**REQ-MOD-004 - File statici backend.**
- Criteri: GLB/preview/collider serviti come statici con URL risolvibili.
- Parete, modello, preview, collider e asset opzionali sono serviti con `Cache-Control: no-cache`, `Last-Modified` ed `ETag` derivato da data di modifica e dimensione, cosi un GLB sostituito viene rivalidato e non resta abbinato a un collider nuovo; range, `206` e `416` invariati. Manifest e download usano lo stesso file risolto dalla discovery.
- Formati: i GLB con compressione Draco (`KHR_draco_mesh_compression`) o meshopt (`EXT_meshopt_compression`) non sono supportati. Il backend lascia la presa `Failed` con motivo dedicato; il frontend rifiuta prima del parsing un GLB di parete o di presa che dichiara Draco o che richiede meshopt, con un messaggio esplicito. Le geometrie di parete con attributi interleaved sono lette come le altre.

**REQ-MOD-005 - Convenzione orientamento modelli.**
- Tutti i modelli devono utilizzare un sistema di coordinate destrorso coerente con three.js.
- L'asse `Y` deve rappresentare la direzione verticale verso l'alto.
- Il lato frontale arrampicabile della parete deve essere orientato verso `+Z`.
- I modelli devono essere espressi in metri, con `1 unita = 1 metro`.
- Rotazione e scala devono essere applicate prima dell'esportazione GLB.
- Il piano `y = 0` rappresenta il suolo: la base della parete giace su `y = 0` e le quote della parete sono altezze da terra (`DEC-032`). Le prese hanno le loro dimensioni reali, nello stesso sistema in metri: fra parete e prese non esiste un fattore di scala relativo. Convenzione degli asset, non verificata ne corretta dall'applicazione.
- Criteri: la camera iniziale posta sul semiasse `+Z` visualizza il fronte arrampicabile senza correzioni automatiche lato applicazione.
- Per le prese valgono anche pivot sul retro (`REQ-FIS-005`) e asse `+Z` uscente dal lato arrampicabile. L'applicazione non corregge scala, origine o orientamento (`DEC-031`); controlla soltanto, prima dell'inserimento in scena, che la diagonale del bounding box dell'hull sia compresa fra `5 mm` e `3 m` (modello plausibilmente in metri) e che la base dell'hull disti al massimo `2 mm` dal piano locale `z = 0`. Fuori soglia la presa non viene inserita, torna nel catalogo e il messaggio riporta la misura rilevata (`Dimensione della presa non plausibile...`, `Il pivot della presa non e sul retro...`). Orientamento di parete e prese, `Y-up` e fronte `+Z` non sono verificati automaticamente.

## CAT - Catalogo

**REQ-CAT-001 - Catalogo a sinistra.**
- Criteri: pannello sinistro con lista verticale e scrolling.

**REQ-CAT-002 - Box hold.**
- Criteri: ogni box mostra `PREV_`, `Utilizza`, `Dettagli`.
- Per una presa `Failed` il box mostra sotto lo stato il testo `colliderFailureReason` ricevuto dal backend (`REQ-HUL-005`). Il manifest e validato prima dell'uso (ID `Hold<number>` univoci, stati noti, URL relativi a `/api/`); un manifest non valido e un errore del catalogo.

**REQ-CAT-003 - Cache catalogo.**
- Criteri: manifest e preview richiesti una volta per sessione.
- La cache riguarda i metadati statici immutabili e le preview; la readiness evolve separatamente tramite `GET /api/holds/status`, senza refetch del manifest/preview o caricamento GLB. Si aggiornano soltanto stati, URL collider e motivo del fallimento delle hold gia note in `Pending`/`Missing`, non i metadati o l'insieme dei modelli della sessione.
- Criteri watcher: prima richiesta dopo `1 s`, richieste seriali con intervallo base `1 s` dalla conclusione della precedente; solo finche esistono hold `Pending`/`Missing`. `Ready`/`Failed` sono terminali per il watcher; nessun timer o richiesta dopo dispose. Errori transitori conservano l'ultimo stato, vengono segnalati e ritentati con backoff `2, 4, 8, 16, 30 s`, reset a `1 s` al successo; timeout richiesta `10 s`, abort su timeout/dispose. Nessun polling per frame o mouse move.

**REQ-CAT-004 - Lazy load GLB.**
- Criteri: GLB hold richiesto solo su `Utilizza` o `Dettagli`.

**REQ-CAT-005 - Modale dettagli.**
- Criteri: modello caricato all'apertura e rilasciato alla chiusura.

**REQ-CAT-006 - Transizione catalogo/scena.**
- Criteri: hold in scena non presente in catalogo; rimozione la riporta in catalogo.

**REQ-CAT-007 - Unicita uso hold.**
- Criteri: stessa hold non utilizzabile due volte contemporaneamente.
- Confermato dall'utente dopo la v0.0.1 (`DEC-031`): una sola istanza per modello di presa.

## SCN - Scena e istanze

**REQ-SCN-001 - Separazione modello/istanza.**
- Criteri: istanza mantiene stato scena; modello resta risorsa catalogo.

**REQ-SCN-002 - Selezione via click.**
- Criteri: hold selezionata evidenziata; compare popup contestuale ancorato alla hold; azioni e overlay agiscono solo sulla selezionata.
- L'evidenziazione usa il canale emissivo del materiale oppure, sui materiali che ne sono privi (unlit), schiarisce il colore del clone di selezione. Una hold coperta dalla parete lungo il raggio del click (margine pari alla tolleranza parete piu `2 mm`) non e selezionabile ne trascinabile attraverso la superficie che la copre.

**REQ-SCN-003 - Rimozione hold selezionata.**
- Criteri: rimozione elimina istanza e collider associato.

**REQ-SCN-004 - Parete auto-load.**
- Criteri: parete visibile all'avvio senza input utente.
- Il caricamento della parete non dipende dal catalogo: se `GET /api/holds` fallisce o restituisce un manifest non valido, la parete viene comunque caricata e il pannello catalogo mostra l'errore al posto delle card (`REQ-ERR-005`).

**REQ-SCN-005 - Posizionamento iniziale hold in stato detached.**
- All'aggiunta in scena, la hold deve essere posta in stato `detached`, con orientamento identita (asse locale `+Z` verso `+Z` mondo), e risultare selezionata con il popup visibile.
- La presa nasce nel campo visivo corrente: l'ancora e il primo punto della parete colpito dal raggio della camera al centro dello schermo; se il raggio non colpisce la parete l'ancora e il punto di riferimento frontale.
- Il punto di riferimento frontale e il primo punto della parete colpito da un raggio lungo `-Z` dal centro `(x, y)` del bounding box; se il raggio non colpisce nulla (centro vuoto) e il centro della faccia frontale del bounding box, senza bloccare l'avvio.
- Il centro di ricerca arretra dall'ancora verso la camera di `min(2 m, max(40% della distanza camera-ancora, min(raggio dell'hull dal pivot + 0.05 m, 80% di tale distanza)))`: al massimo `2 m`, mai oltre l'`80%` della distanza, quindi sempre davanti alla camera.
- I candidati sono una griglia deterministica sul piano perpendicolare alla direzione di vista (assi destro e alto della camera), limitata all'`80%` della semiampiezza e semialtezza inquadrate a quella distanza, con passo `min(0.30 m, max(meta del lato minore del dominio, 0.01 m))`, senza margine aggiuntivo. La visita parte dal centro e procede per distanza crescente, a parita in senso orario dall'alto, con ordinamento stabile.
- Solo se tutti i candidati dell'area inquadrata sono occupati si usa la griglia storica: centro a `2.0 m` dal riferimento frontale lungo `+Z`, assi `X`/`Y` del mondo, passo `0.30 m`, dominio pari al bounding frontale della parete esteso di un margine fisso di `0.30 m`.
- Ogni posizione candidata deve essere validata tramite Rapier rispetto alla parete e alle hold gia presenti, con ricerca cooperativa che non blocca la UI.
- L'inserimento deve essere annullato soltanto se nessuna posizione valida e disponibile dopo esaurimento deterministico di entrambe le griglie.
- Criteri: la hold compare in una posizione detached libera, non compenetra, non viene agganciata automaticamente e piu hold possono essere aggiunte contemporaneamente. Sostituisce per `DEC-030` il precedente criterio "primo candidato a `2.0 m` dal punto frontale con griglia sul piano frontale e margine configurabile".

## FIS - Fisica, aggancio, movimento

Eccezione di release `DEC-029`: i controlli collisione e le soglie restano obbligatori per tutti i requisiti di posa e movimento, ma v0.0.1 accetta i limiti noti di Rapier `0.12.0`, senza garanzia universale di CCD, impenetrabilita o agganciabilita. Limiti e relativo stato sono in [06-stato-versione-v0.0.1.md](06-stato-versione-v0.0.1.md); l'accettazione non implica una soluzione generale implementata.

**REQ-FIS-001 - Sistema unita.**
- Criteri: 1 unita = 1 metro, sistema destrorso coerente three.js.

**REQ-FIS-002 - Regole fisiche base.**
Gravita off, corpi hold cinematici, no dinamica, no inerzia, no rimbalzo, no attrito.
- Criteri: hold non si muovono autonomamente.

**REQ-FIS-003 - CCD.**
- Il CCD e l'assenza di tunneling si applicano alle trasformazioni reali incrementali e alle pose committate.
- Il percorso visuale della shadow e il teletrasporto editoriale endpoint-only dei drag non sono una simulazione fisica e sono esclusi dal requisito di tunneling.
- Criteri: nessun tunneling nei click incrementali e nei movimenti cinematici reali; un endpoint drag libero oltre un ostacolo intermedio e accettato se la posa finale e valida.
- Verifica dei click: shape cast solo a rotazione fissa e da partenza separata fino al primo contatto; contatti iniziali e rotazione sono gestiti da intervalli ricorsivi con clearance rispetto al massimo moto dei punti. Intervalli irrisolti bloccati conservativamente; vale l'eccezione di release della sezione FIS.

**REQ-FIS-004 - Click cinematici al prefisso valido, senza sliding.**
- Per `DEC-028` (approvazione esplicita utente), il click conserva un prefisso conservativo del movimento richiesto nella stessa direzione, entro riproiezione e surface-lock locali. Al blocco non deve scomporre il movimento per mantenere componenti libere, aggirare l'ostacolo o avviare move-and-slide automatico. Anche la rotazione incrementale si arresta al prefisso angolare validato; gli intervalli irrisolti non autorizzano ulteriori commit.
- Criteri: avanzamento integrale quando il percorso e valido, prefisso o arresto quando bloccato/irrisolto, nessuna deviazione automatica tangenziale all'ostacolo. `maximumValidPoseFraction` coordina shape-cast/contact query native Rapier; non introduce un altro motore fisico o hull frontend. Autostep, snap-to-ground, dinamica e impulsi restano esclusi.
- KinematicCharacterController: RIMOSSO. Gia fondazione legacy/opzionale non necessaria nei click attivi, con `DEC-030` sono stati rimossi i metodi di movimento che lo usavano, i relativi test foundation e infine l'istanza creata e configurata in `PhysicsWorld` con i campi diagnostici dello snapshot; non ha ruolo nella semantica corrente. Drag e riposizionamenti editoriali restano endpoint-only.
- Prevalenza: `DEC-028` sostituisce esplicitamente il precedente criterio move-and-slide; prefisso senza sliding approvato, non una scelta ancora aperta.

**REQ-FIS-005 - Origine hold.**
- Criteri: rotazione attorno al punto di contatto posteriore.
- L'origine locale del modello deve coincidere con il centro del retro della presa: l'applicazione non la ricentra (`DEC-031`) e rifiuta l'inserimento se la base dell'hull dista piu di `2 mm` dal piano locale `z = 0` (`REQ-MOD-005`). Il controllo non verifica la centratura in `x`/`y` dell'origine sul retro.

**REQ-FIS-006 - Aggancio diretto al target.**
- L'aggancio e avviato esclusivamente dall'azione contestuale `Aggancia` e dal click su un target della parete.
- Il percorso fra posa detached e target non viene simulato ne validato.
- La posa finale allinea l'asse locale `+Z` della hold alla normale stabilizzata della superficie dominante e conserva il twist corrente.
- L'orientamento di base e ancorato alla verticale del mondo (`DEC-030`): con twist nullo l'asse locale `+Y` della hold punta verso l'alto del mondo proiettato sul piano della superficie (rollio nullo, asse locale `+X` orizzontale). Se la normale e quasi verticale (componente `|y| > 0.999`, circa `2,5 gradi`), il riferimento diventa `+Z` mondo sotto un tetto e `-Z` sopra un piano, in continuita con strapiombo e placca. Il twist si applica attorno alla normale dopo questo allineamento. Sostituisce la rotazione minima da `+Z` per targeting e aggancio; il drag di movimento continua a trasportare l'orientamento con la rotazione minima (`REQ-UX-007`).
- Criteri: nessuno snap automatico per prossimita; target valido produce stato `attached`; target invalido lascia invariata la hold e mantiene attiva la modalita di targeting.

**REQ-FIS-007 - Sgancio progressivo controllato.**
- `Sgancia` e disponibile soltanto in stato attached.
- Il sistema ripristina l'orientamento detached iniziale e verifica pose lungo la normale uscente, iniziando a `0.50 m` dal punto di aggancio e aumentando la distanza di `0.10 m` per tentativo.
- La ricerca termina alla prima posa valida oppure a una distanza massima configurata di `10 m`.
- Criteri: primo candidato valido selezionato deterministicamente; nessun fallback allo spawn iniziale; se nessun candidato e valido la hold resta attached e viene mostrato un messaggio non tecnico.

**REQ-FIS-008 - Inclinazione non manuale.**
- Criteri: nessun controllo UI modifica tilt indipendente dalla normale.

**REQ-FIS-009 - Rotazione input.**
- La rotazione e disponibile soltanto in modalita `rotating` per una hold attached.
- Click senza drag sulle frecce circolari: `1 grado`, con validazione immediata come nella prima implementazione 9UX.
- Il drag crea una shadow 3D runtime, ruotata attorno alla normale corrente e quantizzata a `1 grado`, mentre la hold reale resta invariata.
- Durante il drag non vengono eseguite query di collisione; al rilascio esattamente una query applicativa endpoint solo se il candidato e cambiato e disponibile, nessuna per no-change o candidato indisponibile.
- Endpoint valido: commit atomico. Endpoint invalido: rollback totale, nessun angolo parziale applicato.
- Criteri: twist candidato derivato dallo snapshot iniziale; shadow piu arco/linea; pointer capture; camera congelata; nessuna shortcut globale.

**REQ-FIS-010 - Traslazione input.**
- La traslazione e disponibile soltanto in modalita `moving` per una hold attached.
- Quattro frecce contestuali muovono alto/basso/destra/sinistra rispetto alla vista corrente.
- Ogni click senza drag applica `0.01 m`; piu click singoli producono piu passi indipendenti.
- Ogni freccia e anche origine di un drag lungo la propria direzione screen-space; la componente pointer perpendicolare viene ignorata.
- Durante il drag la hold reale resta invariata, una shadow 3D runtime segue aderente alla parete e una linea/freccia gialla mostra origine e target richiesto.
- Durante il drag non vengono eseguite query di collisione; al rilascio esattamente una query applicativa endpoint solo se il candidato e cambiato e disponibile, nessuna per no-change o no-hit.
- Endpoint valido: commit atomico di posizione, normale e inclinazione. Endpoint invalido: rollback totale, nessuna posizione parziale applicata.
- Criteri: nessun comando avanti/indietro; nessun limite totale di distanza; pointer release committa o annulla; pointercancel/Escape annullano; nessuna shortcut globale.

**REQ-FIS-011 - No compenetrazione.**
- Tutto il TriMesh, incluso il retro non classificato, deve partecipare ai controlli di non compenetrazione durante spostamento, rotazione e sgancio, con l'eccezione di release della sezione FIS.
- Aggancio e sgancio diretto validano la posa finale candidata ma non simulano il percorso editoriale verso la destinazione.
- Il contatto a distanza zero e valido; la tolleranza geometrica verso la parete e configurabile in `1..10 mm` inclusi, con decimali e default `5 mm`; fra prese resta immutabile a `1 mm`. L'epsilon numerico separato resta `2e-6 m` (`DEC-026`, che supera soltanto la parte tolleranza di `DEC-025`).
- `PhysicsWorld` usa il minimo per contatto di `distance + tolerance`, non la distanza grezza piu profonda con una soglia unica. Questo margine governa sia gli endpoint sia gli intervalli dei click; uno scontro fra prese non puo essere mascherato da una maggiore penetrazione parete entro la propria soglia.
- La validazione interroga la posa originale contro l'intero TriMesh e le altre hold, senza offset uscente dipendente dal pannello; un contatto negativo deve essere corroborato dall'intersezione nativa. Una violazione accertata prevale sull'incertezza di un altro collider, con blocker, handle, penetrazione, tolleranza e `uncertain: false` coerenti con il contatto governante. In assenza di violazioni accertate, risposte contraddittorie oltre epsilon rendono la posa incerta (`lastPoseDiagnostic.uncertain`), rifiutata con feedback `path-unresolved` anziche collisione accertata. Il criterio vale anche per gli intervalli ed e indipendente dall'ordine broadphase.
- Contatto presa-presa numericamente degenere (`DEC-030`): quando la distanza fra due prese rientra nell'epsilon (tipicamente retri complanari sullo stesso pannello), il contatto viene ripetuto su quattro pose spostate di `2e-5 m` (20 micron) in direzioni non complanari; una penetrazione oltre lo spostamento, confermata dall'intersezione nativa, sostituisce la misura degenere e rifiuta la posa come `hold-collision`; altrimenti le prese si toccano soltanto e la posa resta valida.
- I click incrementali di spostamento e rotazione continuano ad arrestarsi all'ultima posa valida.
- I drag di spostamento e rotazione validano esclusivamente l'endpoint al rilascio; il percorso puo attraversare ostacoli per scelta editoriale esplicita.
- Criteri: ogni posa committata deve rispettare la soglia del singolo contatto con il solo epsilon numerico dichiarato; endpoint drag invalido annulla integralmente il drag; nessun commit parziale. Gli sweep da partenza separata continuano a fermarsi prima del primo contatto, anche con il pavimento, senza avanzare fino alla profondita tollerata.
- Configurazione: `source/frontend/public/physics-config.json` contiene soltanto `{"wallPenetrationToleranceMm":5}` come valore iniziale. Numero JSON finito, senza virgolette, decimali con punto, nessun commento; chiavi sconosciute, valori fuori intervallo o non numerici sono invalidi. Non esiste una chiave configurabile per la tolleranza fra prese.
- Bootstrap: una sola fetch con `cache: 'no-store'`, prima di creare la scena; nessuna rilettura durante le interazioni. File invalido, HTTP non riuscito, parsing o rete falliti impediscono l'avvio senza fallback silenzioso; messaggio gestito nella pagina, niente eccezioni `pageerror` non gestite. Per la gestione globale errori valgono i requisiti ERR.
- Operativita: modifica del file servito e reload applicano il valore alla nuova sessione. In sviluppo nessun riavvio backend/frontend o compilazione; Vite puo ricaricare automaticamente dopo una modifica a `public`. Esportare prima di modificare: reload perde la sessione e JPG non salva lo stato editabile. In produzione installazione/build iniziale della funzionalita necessari; poi modifica del `dist/physics-config.json` distribuito e reload senza rebuild/riavvio su server statico. Modifiche al solo sorgente richiedono rebuild/copia nel deploy; conservare il valore permanente in `public`, perche il build sovrascrive `dist`. Server/proxy/cache devono rispettare `no-store`.
- Accettazione v0.0.1: vale l'eccezione di release FIS approvata in `DEC-029`, coerente con `C17`/`C18`; le soglie si applicano alle query richieste, senza dichiarare infallibile la rilevazione su geometrie arbitrarie.

**REQ-FIS-012 - Separazione mesh/collider.**
- Criteri: fisica usa solo collider Rapier.
- Parete e istanze fisiche hanno mesh e collider separati; shadow/overlay visual-only non hanno collider o rigid body (`C6`).

**REQ-FIS-013 - Parete TriMesh statica client-side.**
- Tutti i triangoli del modello partecipano al collider e sono candidabili per l'aggancio, indipendentemente da normale, inclinazione, prominenza, curvatura o cavita.
- Il retro non viene classificato o filtrato per il targeting; un uso intenzionale del retro e fuori ambito ma resta fisicamente collidente.
- Criteri: collider derivato da tutti i vertici/triangoli parete lato client; nessun filtro basato su `+Z` durante targeting e collisioni.
- Candidabilita di tutti i triangoli non significa validita di tutte le pose: resta obbligatoria la validazione dell'intero hull, con l'eccezione di release FIS.

**REQ-FIS-014 - Target e degeneri deterministici.**
- Criteri: normali finite; raggruppamento e tie-break deterministici; target privo di hit non agganciabile; posa invalida non modifica la hold.

**REQ-FIS-015 - Vincolo dei click incrementali alla superficie di aggancio.**
- Al momento dell'aggancio viene memorizzata la normale stabilizzata di aggancio.
- Durante i click da `1 cm` la hold puo seguire piccole variazioni locali pur restando aderente, ma la normale candidata deve rimanere entro `5 gradi` dalla normale di aggancio.
- Un diedro, spigolo, prominenza, gap o cambio di inclinazione oltre soglia arresta il click all'ultima posa valida.
- Il drag transazionale e escluso dal surface-lock iniziale e puo scegliere qualsiasi superficie visibile del modello.
- Il gap massimo di riproiezione resta `5 mm` e il limite angolare resta `5 gradi`: entrambi sono indipendenti da `wallPenetrationToleranceMm`.

## HUL - Convex Hull backend

**REQ-HUL-001 - Libreria hull vincolata.**
Uso di MIConvexHull (.NET), indipendente da Rapier.
- Criteri: modulo hull dipende da MIConvexHull.

**REQ-HUL-002 - Parsing GLB backend.**
Uso SharpGLTF.
- Criteri: vertici letti da GLB via SharpGLTF.
- Sono letti soltanto i nodi con mesh della scena di default del GLB (in assenza, la prima scena), con le trasformazioni dei nodi applicate; nodi orfani o di altre scene sono ignorati, skin e morph target non applicati. Il caricamento avviene senza validazione Strict (accessor con `min`/`max` incoerenti accettati), mantenendo i controlli a valle su valori finiti e numero di vertici. GLB con `KHR_draco_mesh_compression` o `EXT_meshopt_compression` sono rifiutati con motivo dedicato (`REQ-MOD-004`).

**REQ-HUL-003 - Formato collider JSON.**
`sourceHash`, `vertices`, `indices` tutti obbligatori e non null (`DEC-028`); il backend scrive anche `generatorVersion` (`DEC-030`).
- Criteri: `sourceHash` SHA-256 del GLB con prefisso `sha256:` e 64 cifre esadecimali; `vertices` array piatto XYZ di numeri finiti, almeno 12 valori e cardinalita multipla di 3; `indices` array di interi non negativi, almeno 12 valori e cardinalita multipla di 3, ciascuno inferiore al numero di vertici. Le facce triangolari descrivono l'hull generato dal backend; nessuna ricostruzione hull nel browser.
- `ColliderDocument` backend e schema OpenAPI devono dichiarare gli indici obbligatori. Riuso solo con hash coerente e geometria valida; indici mancanti, nulli, vuoti o fuori intervallo invalidano il file anche con hash uguale. `HoldColliderDocument` e `convexMesh` consumano i dati precalcolati; il frontend verifica anche rappresentabilita finita dei vertici in float32.
- Non sono necessari migrazione o supporto retrocompatibile per documenti senza indici. La normale invalidazione/rigenerazione backend resta `REQ-HUL-004`, non un percorso di migrazione.
- Geometria: almeno 4 vertici validi; geometria rifiutata come degenere se la dimensione minima del bounding box o lo spessore dell'hull lungo le normali delle facce e inferiore a `0,1 mm`, o se l'hull non e calcolabile (punti coplanari). L'hull ha al massimo `2048` vertici: oltre la soglia e ridotto ai punti di supporto lungo `2048` direzioni fisse (sei assi e sfera di Fibonacci) e ricalcolato, approssimazione interna deterministica che conserva il bounding box; sotto la soglia resta esatto.
- `generatorVersion` e un intero (oggi `2`) che identifica l'algoritmo di generazione; il frontend non lo richiede ne lo valida.

**REQ-HUL-004 - Invalidazione hash.**
- Criteri: hash uguale -> riuso; hash diverso -> rigenerazione.
- Il riuso richiede anche `generatorVersion` uguale alla costante del backend e geometria valida: un collider prodotto da una versione diversa dell'algoritmo viene rigenerato all'avvio come un hash diverso.

**REQ-HUL-005 - Generazione asincrona non bloccante.**
- Criteri: backend disponibile anche con collider in generazione.
- Le prese devono diventare utilizzabili nel catalogo man mano che il collider e pronto, senza reload della sessione. `GET /api/holds/status` restituisce HTTP `200`, `no-store`, array di soli `{ id, colliderStatus, colliderUrl, colliderFailureReason }`; stati `Missing`, `Pending`, `Ready`, `Failed`, URL `/api/holds/{id}/collider` solo per `Ready`, altrimenti `null`. `colliderFailureReason`, presente anche in ogni elemento di `GET /api/holds`, e valorizzato solo per `Failed` con uno dei testi di un insieme chiuso in italiano (modello non leggibile, compressione Draco/meshopt non supportata, geometria insufficiente o degenere, scrittura del collider non riuscita, presa non rilevata all'avvio, errore interno), senza messaggi di eccezione o percorsi; altrimenti `null`. Nessun metadato preview/modello, hash o geometria nella risposta; discovery senza leggere il contenuto GLB. Dopo la discovery iniziale, ID mai accodati nel job store risultano `Failed`, anche se la directory torna leggibile o contiene un collider non verificato; prima valgono i fallback `Missing`/`Ready`, senza sovrascrivere stati espliciti. Il worker elabora il backlog iniziale, non esegue hot reload: una presa aggiunta a backend avviato resta `Failed` con motivo "presa non rilevata all'avvio" fino al riavvio. Il watcher segue `REQ-CAT-003`; test backend reali e browser simulati restano evidenze distinte.

**REQ-HUL-006 - Consumo collider dal frontend.**
- Criteri: nessun calcolo hull nel frontend.
- Coerenza modello/collider: il frontend richiede GLB di parete e prese, collider e anteprime con `cache: 'no-cache'` (richiesta condizionale: il browser rivalida anche una copia ritenuta fresca e riusa il `304`; mai `no-store` sui GLB). Prima di mettere in scena una presa (aggiunta dal catalogo, ripristino di una via, ombra di un'altra via) confronta lo SHA-256 dei byte del GLB ricevuto, calcolato una sola volta per download, con il `sourceHash` del collider (`REQ-HUL-003`). Se differiscono la presa non entra in scena: dall'aggiunta torna nel catalogo, nel ripristino e nelle ombre finisce fra le prese saltate; in entrambi i casi compare il messaggio "Il modello grafico della presa <id> non corrisponde alla sua geometria fisica (collider): la presa non viene usata. Ricarica la pagina; se il problema persiste riavvia il server." e il modello rifiutato esce dalla cache dei modelli. Dove `crypto.subtle` non esiste (contesto non sicuro, es. `http` su indirizzo di rete) la verifica e saltata senza bloccare l'uso e la mancanza e segnalata una sola volta per pagina al reporter errori. Il viewer `Dettagli` carica solo il modello e non applica la verifica.

**REQ-HUL-007 - Guardrail CI behavior-driven.**
La pipeline deve fallire se non e rispettato il comportamento hull richiesto.
- Criteri: fallimento CI se test REQ-TST-003 falliscono, se `collider.json` non e conforme a REQ-HUL-003 o se hash/invalidazione non rispettano REQ-HUL-004.

## UI - Interfaccia

**REQ-UI-001 - Layout.**
- Criteri: catalogo sinistra, viewport nel resto dello spazio.

**REQ-UI-002 - Menu superiore.**
- Criteri: bottone `Genera immagine` disponibile; `Rimuovi` e presente esclusivamente nel popup contestuale.

**REQ-UI-003 - OrbitControls.**
- Criteri: orbit/zoom/pan con target parete.
- Mappatura fuori dal targeting: sinistro rotazione, rotella zoom, destro pan. Lo zoom avvicina la camera verso il punto sotto il cursore fino a una distanza minima costante di `0.05 m` dal punto di lavoro, indipendente dalle dimensioni della parete (`DEC-030`). Il targeting segue `REQ-UX-008`.

**REQ-UI-004 - Tastiera e accessibilita.**
- Non esistono shortcut globali per spostamento o rotazione hold.
- `Escape` annulla `attach-targeting`, `moving` o `rotating`, torna a `idle`, deseleziona la hold e nasconde il popup senza modificare la posa committata.
- I pulsanti del popup restano utilizzabili tramite focus, `Enter` e `Space`; gli handle che producono movimento o rotazione sono mouse-only.
- Le azioni semantiche del popup, incluso `Sgancia`, possono produrre cambi di stato o riposizionamenti diretti quando attivate da tastiera; il divieto riguarda gli input incrementali di movimento e rotazione.
- Criteri: pressione delle vecchie shortcut non modifica le hold; hint `Escape` visibile nelle modalita attive.

## UX - Interazione contestuale fase 9UX

**REQ-UX-001 - Popup contestuale.**
- Alla selezione di una hold compare un popup DOM vicino al bounding box proiettato della hold.
- Il popup mostra sempre `Dettagli`, `Aggancia`, `Sgancia`, `Ruota`, `Sposta`, `Rimuovi`.
- `Dettagli` e sempre abilitato e apre per la hold selezionata lo stesso viewer 3D on-demand usato dal catalogo.
- Stato detached: `Aggancia` e `Rimuovi` abilitati.
- Stato attached: `Sgancia`, `Ruota`, `Sposta`, `Rimuovi` abilitati.
- Il popup e compatto e usa uno sfondo semitrasparente con blur leggero per limitare l'occlusione della scena.
- Criteri: popup aggiornato durante camera, resize e trasformazioni; mantenuto nella viewport; nascosto in `attach-targeting`, dopo `Escape` e durante export.
- Popup e frecce non si sovrappongono e restano dentro il contenitore della viewport per qualsiasi dimensione della hold proiettata: il riquadro delle frecce e limitato al contenitore e in `moving` il popup occupa una fascia separata sopra la freccia "su" (`DEC-030`).

**REQ-UX-002 - Macchina a stati interazione.**
- Stati fisici hold: `detached`, `attached`.
- Modalita UI: `idle`, `attach-targeting`, `moving`, `rotating`.
- Le modalita sono mutuamente esclusive; cambio selezione, rimozione, blur, `Escape` e pointer cancel interrompono le interazioni attive secondo il design.
- Le modalita moving/rotating possono contenere una sessione drag transazionale con snapshot iniziale e posa candidata.
- Criteri: una sola modalita attiva; una sola sessione drag; nessun timer, pointer capture, shadow o materiale preview resta attivo dopo l'uscita.

**REQ-UX-003 - Shadow target di aggancio.**
- Il target visibile e una shadow 3D runtime della hold selezionata, gialla e trasparente in stato ordinario e rossa dopo un tentativo invalido.
- La shadow usa geometrie e texture gia caricate, materiali preview dedicati e nessun collider/rigid body.
- Pivot, inclinazione e prospettiva derivano dal punto e dalla normale del ray centrale; la base appare aderente alla parete rispetto alla camera.
- Il footprint proiettato della base resta usato internamente per posizionare i 37 campioni ed e limitato fra `48 px` e `160 px`, ma non viene renderizzato come cerchio/ellisse.
- Durante `pointermove` viene aggiornato al massimo una volta per frame usando il ray centrale.
- Dopo un click invalido la shadow resta rossa per `500 ms` o fino al successivo movimento, poi torna gialla.
- Criteri: shadow assente fuori dalla parete; hold reale invariata durante targeting; shadow esclusa dal picking e dall'export.

**REQ-UX-004 - Campionamento superficie dominante.**
- Al click il footprint invisibile usa `37` campioni deterministici: centro e tre anelli rispettivamente da `6`, `12`, `18` punti.
- Ogni campione ha peso unitario ed esegue un raycast camera verso il primo triangolo visibile della parete.
- Gli hit di campioni adiacenti nel pattern vengono raggruppati se la distanza world e inferiore o uguale al diametro fisico della base e la differenza delle normali e entro `5 gradi`; la chiusura transitiva definisce il gruppo.
- Se il campione centrale e valido, vince il gruppo che lo contiene per mantenere coerenti shadow visibile e posa finale; se il centro non colpisce la parete, vince il gruppo con maggior peso fra i soli campioni validi. Non esiste copertura minima.
- Per ogni gruppo la distanza camera e il minimo delle distanze dei membri e l'ID stabile e il minimo ID dei membri.
- Tie-break residui: distanza camera del gruppo minore, poi ID stabile del gruppo minore.
- Se il centro cade in un foro ma altri campioni colpiscono la parete, il gruppo dominante resta candidabile.
- Criteri: risultato deterministico; nessun hit produce target non valido; superficie dominante verificata su bordo e curva.

**REQ-UX-005 - Commit aggancio.**
- Il click in `attach-targeting` costruisce una posa sul gruppo dominante.
- Il punto candidato e il campione del gruppo dominante piu vicino al centro del footprint; a pari distanza vince l'indice campione minore. La normale e stabilizzata usando soltanto i campioni del gruppo entro `5 gradi` dalla normale del punto candidato e deve restare entro `5 gradi` da tale normale, garantendo che punto e orientamento appartengano alla stessa patch locale anche sui raccordi.
- L'orientamento della posa e della shadow segue `REQ-FIS-006` (verticale del mondo, poi twist corrente).
- La posa valida viene applicata direttamente e il popup ricompare nello stato attached.
- La posa invalida non sposta la hold, colora il target di rosso e mantiene il targeting.
- `Escape` annulla senza modifiche.
- Criteri: nessuna validazione del percorso detached-target; posa finale validata contro parete e altre hold.

**REQ-UX-006 - Gizmo rotazione.**
- Due frecce circolari DOM/SVG compatte e semitrasparenti attorno alla hold selezionata.
- Click senza drag = `1 grado` con commit immediato.
- Drag = shadow 3D trasparente piu arco/linea gialla; angolo candidato quantizzato a `1 grado` e calcolato dallo snapshot iniziale.
- La modalita resta attiva fino a `Escape`; click esterno non la chiude.
- Durante il drag OrbitControls, zoom e pan sono completamente disabilitati.
- Nessuna validazione fisica avviene su pointermove; al pointerup esattamente una query applicativa endpoint (`validatePose`) solo se il candidato e cambiato e disponibile, poi commit o annullamento integrale. No-change, candidato indisponibile e annullamento: zero query endpoint e zero commit. Le query native interne su piu collider non sono ulteriori validazioni applicative.
- Criteri: hold reale immutata durante drag; endpoint valido committato una volta; endpoint invalido lascia posa e twist iniziali; cleanup su pointerup, pointercancel, lostpointercapture, blur, cambio selezione, rimozione ed Escape.

**REQ-UX-007 - Gizmo movimento.**
- Quattro frecce DOM/SVG compatte e semitrasparenti ai bordi della hold proiettata.
- Click senza drag = `1 cm`; piu click singoli restano disponibili. La pressione prolungata non avvia piu ripetizione automatica: superata la soglia drag, inizia la preview transazionale.
- Drag dalla freccia = shadow 3D aderente alla parete piu linea/freccia gialla retta verso il target richiesto; movimento vincolato all'asse della freccia.
- In modalita `moving`, il drag puo iniziare anche direttamente sulla mesh della hold selezionata (non coperta dalla parete, `REQ-SCN-002`); in questo caso il contact point segue il puntatore in entrambe le dimensioni screen-space conservando l'offset iniziale pointer-contact point (`DEC-030`): il punto richiesto e la proiezione iniziale del contact point piu lo spostamento del puntatore, cosi una hold grande afferrata dal bordo non scatta sotto il cursore.
- La modalita resta attiva fino a `Escape`; click esterno non la chiude.
- Durante pointermove e consentito un raycast globale sul primo punto visibile, ma nessuna validazione Convex Hull o collision query.
- Durante il drag libero il contact point richiesto e il punto di partenza traslato dello spostamento del puntatore, non il puntatore stesso. La shadow usa il primo punto visibile dell'intero modello, puo passare fra pannelli e adegua posizione e orientamento alla nuova normale trasportando il twist con la rotazione minima; non viene validato il percorso intermedio.
- Al pointerup esattamente una query applicativa endpoint solo se il candidato e cambiato e disponibile; no-change, no-hit e annullamento non eseguono query endpoint ne commit. Endpoint invalido annulla integralmente il drag.
- Criteri: direzioni coerenti con lo schermo; shadow sul punto visibile richiesto; nessun limite totale; hold reale immutata fino al commit; cambio pannello consentito; commit aggiorna punto, normale di aggancio e orientamento; cleanup completo su annullamento.

**REQ-UX-008 - Interazione camera durante targeting.**
- In `attach-targeting` il click sinistro e riservato al target e non raggiunge OrbitControls.
- Il tasto destro ruota la camera e, con Ctrl/Shift/Meta premuto, la trasla; la rotella resta lo zoom verso il cursore (`REQ-UI-003`). All'uscita dalla modalita torna la mappatura ordinaria (sinistro rotazione, destro pan) (`DEC-030`).
- Durante drag di movimento o rotazione OrbitControls, zoom e pan sono completamente congelati fino alla chiusura della sessione.
- Criteri: target e popup si riallineano dopo camera/resize; nessun doppio comando camera+hold.

**REQ-UX-009 - Piattaforma di input.**
- La fase 9UX e progettata per mouse desktop.
- Touch, gesture mobile e trasformazioni hold via tastiera non sono requisiti di questa fase; la viewport deve comunque continuare a caricarsi su schermi piccoli.
- Criteri: flussi E2E eseguiti con mouse desktop Chromium; nessuna promessa di parita touch.

**REQ-UX-010 - Risultati e feedback.**
- Le azioni scena restituiscono esiti distinguibili: `applied`, `blocked`, `invalid-target`, `not-available`, `previewing`, `committed`, `cancelled`, `invalid-endpoint`, `surface-limit`, con motivo non tecnico.
- La diagnostica locale espone un `reason` opzionale: `wall-collision`, `hold-collision`, `no-surface`, `surface-gap`, `normal-limit`, `no-change`, `path-unresolved`. Un percorso irrisolto non va presentato come collisione accertata; un click arrestato da un contatto accertato al limite della tolleranza e riportato come `wall-collision` o `hold-collision`, mentre `path-unresolved` resta per risposte contraddittorie o budget di intervalli esaurito (`DEC-030`). Quando un click di movimento si arresta per `surface-gap` o `normal-limit`, il messaggio suggerisce il trascinamento per passare su un'altra faccia; lo snapshot dell'ultima query posa e consultabile senza log persistenti o rete per frame. Non sostituisce la gestione globale errori definita nei requisiti ERR.
- Lo snapshot read-only `window.__ROUTE_SETTER_SCENE__.collisionTolerancesMm` espone i valori attivi, normalmente `{ wall: 5, holds: 1 }`. `lastPoseDiagnostic.toleranceMeters` indica la soglia del contatto governante selezionato dal minimo `distance + tolerance`, non necessariamente quello con distanza grezza piu profonda; non e un controllo per modificare la configurazione.
- Criteri: nessun messaggio `comando applicato` quando la trasformazione non avviene; errore locale non chiude il popup o la modalita salvo necessita.

## IMG - Generazione immagine

**REQ-IMG-001 - Esportazione della vista corrente.**
- Criteri: l'export mantiene esattamente posizione, orientamento, zoom, proiezione prospettica e rapporto d'aspetto della camera interattiva corrente.

**REQ-IMG-002 - Output della sola scena.**
- Criteri: l'immagine contiene esclusivamente il rendering 3D committato, senza catalogo, menu, popup, target, hint, gizmo, linee, archi o shadow 3D; lo sfondo corrisponde a quello corrente della scena.

**REQ-IMG-003 - Formato.**
- Criteri: file JPG valido ad alta risoluzione.

**REQ-IMG-004 - Specifica concreta export.**
- Criteri: il lato lungo e 2560 px e il lato corto e proporzionale al rapporto d'aspetto della viewport corrente; qualita JPEG 0.90.

## VIE - Anagrafica vie

Requisiti introdotti da `DEC-033` (approvata dall'utente il 2026-12-16). La regola sulle prese condivise fra vie (`REQ-VIE-012`) e definita dalla revisione utente del 2026-12-25.

**REQ-VIE-001 - Archivio su file configurabile.**
- Criteri: zone, vie, revisioni, foto e anteprime sono salvate dal backend come file JSON e immagini nella cartella `RouteStorage.RootPath` (variabile `RouteStorage__RootPath`, default `routes-data` nella radice asset, esclusa da git); nessun database ne nuova dipendenza. ID generati dal server (32 cifre esadecimali minuscole) e validati prima di ogni accesso al disco; ID non valido o inesistente -> 404. Scritture atomiche serializzate da un lock per processo.

**REQ-VIE-002 - Zone.**
- Criteri: una zona ha nome (1..80 caratteri dopo trim), descrizione (0..2000) e foto opzionale; tutte le zone usano la stessa parete. La foto e caricata come corpo binario JPEG/PNG/WebP fino a 10 MB, con tipo verificato dai primi byte: 400 per tipo non riconosciuto, 413 oltre il limite, entrambi mostrati all'utente con un messaggio chiaro. Una zona con vie non si elimina (409).

**REQ-VIE-003 - Vie e revisioni.**
- Criteri: una via ha nome, descrizione e numero catena modificabili e revisioni numerate da 1; il numero catena e facoltativo (testo, al massimo 20 caratteri dopo trim, 400 oltre) e vale stringa vuota per le vie salvate prima della sua introduzione (revisione utente del 2026-12-21); la via ha un set di prese scelto alla creazione fra quelli del magazzino con almeno una presa, non modificabile dopo, nel quale valgono gli id `HoldN` delle sue revisioni; le vie create prima ne sono prive e usano il catalogo legacy; un set usato da una via e una presa presente in una sua revisione non si eliminano (409) (revisione utente del 2026-12-24); la creazione produce la revisione 1 `InCorso` vuota. Lo stato appartiene alla revisione: `InCorso`, `Completata`, `Montata`, `Smontata`. Lo stato mostrato della via e quello della revisione montata se esiste, altrimenti dell'ultima.

**REQ-VIE-004 - Transizioni di stato.**
- Criteri: il backend ammette soltanto `InCorso -> Completata`, `Completata -> InCorso`, `Completata -> Montata`, `Montata -> Smontata` e rifiuta ogni altra con 409; ogni cambio richiede `expectedVersion` e registra data e stato nello storico della revisione. La UI propone solo le azioni ammesse dallo stato, con conferma per quelle irreversibili.

**REQ-VIE-005 - Via montata e nuove revisioni.**
- Criteri: solo una revisione `InCorso` accetta contenuto e anteprima (409 negli altri stati). Una via montata senza revisioni aperte puo creare una nuova revisione `InCorso` copia del contenuto e dell'anteprima della montata; al suo montaggio la precedente diventa `Smontata` con `supersededBy`. Con una revisione aperta lo smontaggio manuale e rifiutato.

**REQ-VIE-006 - Storico ed eliminazioni.**
- Criteri: dopo lo smontaggio la via resta solo come storico, consultabile, senza nuove revisioni. Si eliminano soltanto vie mai montate o smontate e revisioni aperte con numero maggiore di 1; il resto risponde 409 e la UI non offre l'azione o ne spiega il motivo.

**REQ-VIE-007 - Navigazione e viste dell'anagrafica.**
- Criteri: la pagina iniziale offre due sole schede grandi con logo dedicato, `Magazzino prese` (set di prese) e `Tracciatura` (zone e vie), interamente cliccabili, senza pulsanti ed evidenziate al passaggio del mouse (revisione utente del 2026-12-24); la navigazione usa l'hash dell'URL e supporta indietro/avanti del browser. Zone in schede grandi affiancate (foto, nome, descrizione, numero vie) con i comandi `Modifica` ed `Elimina` della zona sulla scheda stessa, piu la creazione di una zona; la pagina della zona mostra solo il nome come titolo e le vie (niente foto, descrizione o comandi della zona); vie della zona in schede con anteprima automatica, numero catena se indicato, nome, descrizione e stato, le smontate nella sezione `Storico`; il clic sulla scheda di una via apre direttamente l'editor (revisione aperta se esiste, altrimenti quella che determina lo stato), anche dall'indirizzo `#/vie/{id}`; la scheda offre `Lista revisioni`, un modale con le sole anteprime delle revisioni precedenti, ingrandibili con `Dettagli` (immagine intera, senza parti tagliate), senza accesso all'editor (disabilitato se non ce ne sono), e `Nuova revisione`, ammesso solo per una via `Montata` senza revisioni aperte, che crea la revisione copiata dalla montata e apre l'editor su di essa (revisioni utente del 2026-12-22, che sostituiscono la pagina di dettaglio della via). Lo stato `Smontata` e mostrato come `Storica`: la revisione sostituita al montaggio della nuova, o la via smontata, resta solo visualizzabile. Foto e miniature sono mostrate intere e centrate nella scheda. La nuova via chiede zona esistente o nuova, set di prese, nome, numero catena e descrizione; il set e indicato sulla scheda della via. Griglia di schede responsive coerente con lo stile esistente.

**REQ-VIE-008 - Editor di una revisione.**
- Criteri: l'editor si apre su una revisione e ripristina camera e prese nella posa salvata, senza ricerca di spawn ne validazione. Revisioni non `InCorso` si aprono in sola lettura (nessuna selezione, trasformazione o aggiunta). Le prese salvate non ripristinabili (assenti dal catalogo o collider non pronto) sono elencate; un salvataggio che le perderebbe richiede conferma esplicita. `Genera immagine` resta disponibile. Un pannello laterale, espanso all'apertura, comprimibile ed espandibile ma mai chiuso, modifica nome (obbligatorio), numero catena e descrizione della via senza toccare la scena e offre `Completa la via` e le azioni di stato ammesse per la revisione (`Monta`, `Smonta`, `Crea nuova revisione`, `Elimina revisione`, `Elimina via`); `Torna alla zona` riporta alle schede della zona. `Revisioni`, pulsante a due stati, confronta la via con una sola altra revisione alla volta, scelta dalla legenda (all'inizio la piu recente): le prese della via nella stessa posizione diventano grigie come ombre, compaiono solo le prese della revisione scelta in posizione diversa (stessa presa entro 1 mm e circa 0,5 gradi) con il colore della revisione, e le prese della via assenti o spostate nella revisione scelta sono rosse a strisce, voce riportata in legenda (revisione utente del 2026-12-23); il confronto e solo da guardare e un secondo clic lo chiude ripristinando colori e modificabilita. Su una revisione `Completata` l'editor offre `Riapri` (`Completata -> InCorso`) e la ricarica modificabile; dopo un completamento riuscito l'editor resta sulla revisione, in sola lettura.

**REQ-VIE-009 - Salvataggio manuale.**
- Criteri: il pulsante `Salva struttura via` invia contenuto e `expectedVersion`, poi genera un'anteprima JPG 640x480 e la invia; un errore della sola anteprima non fa apparire il contenuto come non salvato. Indicatore di modifiche non salvate; conferma all'uscita dall'editor (anche con indietro del browser) e avviso `beforeunload` quando ci sono modifiche non salvate.

**REQ-VIE-010 - Concorrenza ottimistica.**
- Criteri: ogni scrittura del contenuto e ogni cambio di stato incrementano `version`; se `expectedVersion` non coincide il backend risponde 409 senza modificare nulla. Il client mostra un messaggio chiaro, conserva le modifiche nella pagina e non sovrascrive mai in silenzio.

**REQ-VIE-011 - Ombre delle altre vie.**
- Criteri: un unico pulsante a due stati `Mostra altre vie` (`aria-pressed`) mostra o nasconde le prese delle revisioni `Completata` e `Montata` delle altre vie della stessa zona, ciascuna risolta nel set della propria via; l'ultima scelta e ricordata in `localStorage`. Le ombre hanno un materiale neutro, non sono selezionabili, non entrano nelle query fisiche dell'editor, nell'export ne nell'anteprima e diventano rosse se compenetrano una presa della via (tolleranza fra prese `1 mm`). L'ombra in conflitto resta visibile anche quando la presa della via la copre o la contiene (disegnata sopra la geometria) e, a ombre visibili, anche la presa della via coinvolta e evidenziata in rosso con un segnale distinto dalla selezione, compatibile con essa e rimosso quando il conflitto cessa, la presa e rimossa o le ombre sono nascoste; nessuna evidenza entra nell'immagine guida o nella miniatura. Il numero di compenetrazioni e visibile anche a ombre nascoste, come avviso evidente quando e maggiore di zero (con l'invito ad attivare `Mostra altre vie` se le ombre sono nascoste), e si ricalcola solo dopo mutazioni confermate, mai durante pointermove. Il salvataggio di una via in corso con compenetrazioni e permesso, ma il suo esito indica quante sono e che la via non potra essere completata finche restano.

**REQ-VIE-012 - Completamento bloccato e prese condivise.**
- Criteri: `Completa la via` salva, ricarica le prese delle altre vie e blocca il passaggio a `Completata` se esistono compenetrazioni con le ombre o prese non agganciate, elencando prese e vie coinvolte e attivando le ombre; il backend rifiuta comunque prese `detached`. Ogni presa di un set si usa una sola volta (revisione utente del 2026-12-25): e **usata** quando compare in una revisione `Completata` o `Montata` di una via, in qualunque zona, e torna disponibile quando la via viene riaperta, smontata o eliminata. Le prese usate da altre vie non compaiono nel catalogo dell'editor, che ne indica il numero; la loro presenza in una via blocca il passaggio a `Completata` e a `Montata`, anche nel backend (409). Le prese inserite in un'altra via `InCorso` restano utilizzabili: selezionarle mostra solo un avviso di possibile sovrapposizione con via e zona. Nel magazzino ogni set indica le prese disponibili sul totale, e carosello e dettaglio del set evidenziano le prese usate, i cui dettagli restano consultabili. Dentro una revisione vale una sola istanza per presa. Le vie sul catalogo legacy, senza set, sono escluse dalla regola.

**REQ-VIE-013 - Sicurezza dei contenuti e del traffico.**
- Criteri: nomi, descrizioni, messaggi e URL ricevuti dal server entrano nel DOM solo come testo o attributi, mai come HTML; URL di immagini accettati solo se percorsi `/api/` relativi. Il messaggio di errore del server e mostrato solo per gli status previsti e se e testo semplice. Nessuna chiamata di rete durante drag o pointermove (`C3`).

**REQ-VIE-014 - Ciclo di vita delle viste.**
- Criteri: l'editor e una vista montata e smontata dal router; lo smontaggio rilascia scena, catalogo, overlay, listener globali (`keydown`, `blur`, `beforeunload`) e object URL, e il rientro ripetuto nell'editor funziona senza errori ne risorse residue.

**REQ-VIE-015 - Test isolati dai dati reali.**
- Criteri: i test backend e gli E2E usano una cartella dati temporanea e vuota (`RouteStorage__RootPath`) rimossa a fine esecuzione, mai la `routes-data` reale; le spec dell'editor preesistenti creano zona e via via API senza perdere asserzioni o casi.

## PRF - Prestazioni

Per v0.0.1 i criteri prestazionali restano obiettivi richiesti; limiti del metodo, delle misure e della copertura sono eccezioni di release accettate in `DEC-029`, documentate in [06-stato-versione-v0.0.1.md](06-stato-versione-v0.0.1.md). Non sono una certificazione di tutti gli hardware, asset o FPS durante input.

**REQ-PRF-001 - Hardware target.**
- Criteri: scenario validato su PC domestico con GPU integrata WebGL 2.0.

**REQ-PRF-002 - Capacita.**
- Criteri: almeno 40 hold + parete interattive.

**REQ-PRF-003 - Reattivita.**
- Criteri: risposta percepita immediata sui comandi principali; preview drag aggiornata al massimo una volta per frame; nessuna `validatePose`, `contactShape` o shape-cast Convex Hull durante pointermove; movimento preview usa un singolo raycast globale sul modello per aggiornamento, senza sottopassi locali o surface-lock del drag (`DEC-024`); validazione endpoint tipica <= `50 ms`, caso complesso <= `100 ms`, nessun long task > `200 ms`.

**REQ-PRF-004 - Framerate.**
- Criteri: target indicativo >= 30 FPS durante interazione.

**REQ-PRF-005 - Nessun blocco UI.**
- Criteri: interfaccia resta responsiva durante load/posizionamento.

**REQ-PRF-006 - Metodo benchmark vincolante.**
- Criteri: scenario 40 hold, 1920x1080, 60s, interazione ripetibile, mediana FPS >= 30.

## ERR - Gestione errori

Le limitazioni di copertura e classificazione sono eccezioni di release accettate per v0.0.1 (`DEC-029`), non garanzie universali di recupero: [06-stato-versione-v0.0.1.md](06-stato-versione-v0.0.1.md). Restano richiesti i controlli e i contratti seguenti.

**REQ-ERR-001 - Gestione centralizzata backend/frontend.**
- Criteri: backend con contratto uniforme nella pipeline applicativa; frontend con `AppError`/`toAppError`, helper `api/http.ts`, `ErrorReporter`, listener `error`/`unhandledrejection` e boundary dei callback asincroni/render/UI. Il reporter non deve propagare errori del proprio trasporto o callback di notifica, ne sopprimere la diagnostica nativa del browser.

**REQ-ERR-002 - Backend error contract.**
- Criteri: ErrorId univoco, status coerente, messaggio utente non tecnico.
- JSON uniforme `{ errorId, requestId, message }` e header `X-Request-Id`, correlati al log. Comprende binding/validazione MVC, risultati HTTP falliti, route/risorse mancanti, metodo/media type non supportato, payload troppo grande ed eccezioni propagate. OpenAPI deve documentare gli errori degli endpoint insieme ai successi.
- HTTP `416` usa ErrorResponse e lo stesso ErrorId nei log, mantenendo `Content-Range: bytes */<lunghezza>`; HTTP `206` mantiene il contenuto binario parziale. Il middleware di completamento HTTP usa il logger Serilog dell'host via DI, non il logger statico.
- Limiti di trasporto: risposta gia iniziata non riscrivibile, da interrompere dopo logging; cancellazione client non tradotta in `500`; errori di proxy/trasporto prima della pipeline fuori dal controllo applicativo. Non dichiarare uniformita universale per tali casi.

**REQ-ERR-003 - Nessuna esposizione dettagli tecnici.**
- Criteri: assenza stack trace/path/config in risposte utente.
- Frontend: solo messaggi applicativi sicuri, mai `message` remoto/HTML/JSON arbitrario o proprieta grezze dell'eccezione. Conservare solo identificativi validati; `AppError` usa contesto limitato e sanitizzato. Non inoltrare stack, URL, payload o dettagli sensibili al reporter.

**REQ-ERR-004 - Copertura categorie errori frontend.**
- Criteri: copertura JS, REST/HTTP, model load/parsing, three.js, Rapier, export immagine, UI.
- Categorie disponibili nel codice: `Unknown`, `JavaScript`, `Network`, `Http`, `Parsing`, `AssetLoad`, `Configuration`, `Rendering`, `Physics`, `Export`, `UI`. La presenza nell'unione di tipi non prova classificazione o intercettazione di ogni ramo: globali e callback possono ancora produrre `Unknown`. Vale l'eccezione di release della sezione ERR.

**REQ-ERR-005 - Isolamento errori locali.**
- Criteri: errore su singola hold non blocca il resto quando possibile.
- Un errore del catalogo (manifest non disponibile o non valido) non impedisce il caricamento della parete (`REQ-SCN-004`); una hold rifiutata per formato, risorse o convenzioni (`REQ-MOD-002`, `REQ-MOD-004`, `REQ-MOD-005`) torna nel catalogo con un messaggio comprensibile, senza effetti sulle altre.
- Guasti recuperabili devono rilasciare risorse/stato parziale; se un callback compromette la coerenza della scena, fermare il flusso coinvolto e comunicare il problema in sicurezza, senza promettere prosecuzione illimitata. Blocco collisionale e target invalido attesi sono feedback, non errori da notificare per frame.

## LOG - Logging

Le limitazioni di logging e diagnostica sono eccezioni di release accettate per v0.0.1 (`DEC-029`), descritte in [06-stato-versione-v0.0.1.md](06-stato-versione-v0.0.1.md). Restano obbligatori sanitizzazione, dati non sensibili e comportamento bounded; l'accettazione non promette consegna o riconoscimento universale dei dati sensibili.

**REQ-LOG-001 - Logging server-side asincrono non bloccante.**
- Criteri: consumer backend bounded (default `2048` eventi), overflow scarta nuovi eventi senza attendere I/O; scrittura/retention sul consumer, drain in shutdown. `202` indica accettazione best-effort, non garanzia di persistenza contro filtri, overflow o guasti I/O.

**REQ-LOG-002 - Frontend senza persistenza log locale.**
- Criteri: `ErrorReporter` solo in memoria, coda massima `20`, deduplica massima `100` chiavi per `30 s`; un invio alla volta, throttle `1 s`, massimo `3` tentativi totali, backoff esponenziale base `1 s` con tetto `8 s`, timeout invio `5 s`. Rete/timeout e HTTP `408`/`429`/`5xx` ritentabili; altri rifiuti scartati. Overflow/tentativi esauriti scartano senza bloccare la UI; dispose rimuove listener, timer, coda/cache e annulla l'invio. Il trasporto log non segnala i propri fallimenti al reporter.

**REQ-LOG-003 - Logging JSON strutturato.**
- Criteri: campi minimi timestamp/livello/categoria/messaggio/componente + RequestId/ErrorId quando disponibili.
- `POST /api/logs`: obbligatori `level` (`Trace..Critical`, non `None`), `category` e `component` (1..80 caratteri), `message` (1..2000); opzionali `errorId` GUID, `requestId` (1..128 caratteri ASCII alfanumerici o `._:-`) e `context` dizionario stringa/stringa (massimo 20 voci, chiavi <=80, valori <=500; niente JSON annidato). Limite body `32768` byte.
- Risposta `202` esattamente `{ errorId, requestId }`: per Error/Critical preserva ErrorId fornito o ne genera uno, per altri livelli `null`; RequestId originale fornito o quello di ingestione. `X-Request-Id` e `IngestionRequestId` identificano sempre la richiesta di ingestione; la ricevuta non sostituisce la correlazione originale nel frontend. Il reporter corrente invia eventi di livello `Error`.

**REQ-LOG-004 - Soglia configurabile.**
- Criteri: default `Information` in `appsettings.json`.
- `Logging:LogLevel` usa livelli .NET `Trace..Critical` e `None` per disabilitare, con override arbitrari di categoria a prefisso piu lungo. Mapping Serilog coerente: `Verbose` -> `Trace`, `Fatal` -> `Critical` nell'output JSON; nessun uso di `None` come livello evento.

**REQ-LOG-005 - Rotazione/retention.**
- Criteri: file giornaliero, retention 7 giorni.
- Eta effettiva da `LastWriteTimeUtc < utcNow - 7 giorni`, non conteggio file; selezionare solo il pattern rolling configurato, preservando file estranei. Pulizia all'avvio consumer e al primo ciclo dopo cambio data UTC, anche con timer idle di un minuto; errori di accesso/I/O gestiti best-effort tramite SelfLog, non garanzia di cancellazione quando il filesystem la impedisce.

**REQ-LOG-006 - Sanitizzazione.**
- Criteri: assenza dati sensibili nei log.
- Sanitizzare ricorsivamente valori strutturati prima del rendering del messaggio e applicare limiti. Contesto browser sconosciuto oscurato; allowlist backend: `operation`, `assetId`, `holdId`, `status`, `statusCode`, `errorType`, `retryCount`, `phase`, `resource`, `errorClass`, `event`. Anche i valori ammessi sono sanitizzati e limitati.
- I chiamanti devono inviare solo sintesi diagnostiche non sensibili, non payload grezzi. Le euristiche correnti non garantiscono riconoscimento di ogni dato personale arbitrario non etichettato; vale l'eccezione di release della sezione LOG, senza autorizzare l'invio di dati sensibili.

**REQ-LOG-007 - Stack logging vincolato.**
- Criteri: uso Serilog nel backend.

## TST - Test automatici

La copertura non esaustiva e i casi limite sono attenzioni accettate, non bloccanti per la chiusura di v0.0.1: [06-stato-versione-v0.0.1.md](06-stato-versione-v0.0.1.md). Restano le suite e i criteri seguenti; test falliti o non eseguiti non diventano superati per effetto dell'accettazione.

**REQ-TST-001 - CI fail-on-test-failure.**
- Criteri: un test obbligatorio fallito deve far fallire la pipeline. Edge/Firefox sono verifiche esplorative separate, non gate di release (`REQ-ARC-007`, `DEC-029`); i relativi esiti vanno conservati come tali.

**REQ-TST-002 - Unit test backend xUnit.**

**REQ-TST-003 - Test hull obbligatori.**
- Criteri: mancante->generato; coerente->no rigenerazione; GLB modificato->rigenerazione.

**REQ-TST-004 - Integrazione REST.**

**REQ-TST-005 - E2E Playwright flussi principali.**
- Criteri: verifiche di release sul target ufficiale Chrome; Chromium puo fornire regressioni di supporto, senza sostituire la verifica del browser ufficiale.

**REQ-TST-006 - Test fisica headless completi (Vitest).**
- Criteri: copertura dei 5 scenari obbligatori da app_definition.md:
  1) hold non attraversa parete;
  2) due hold non compenetrano;
  3) hold posizionabile correttamente in assenza collisioni;
  4) rimozione hold libera spazio;
  5) comportamento collisioni invariato dopo modifiche (regressione).

**REQ-TST-007 - Determinismo test fisici.**

**REQ-TST-008 - Test snap e degeneri completi.**
- Stato: requisito storico della fase 8 congelata, escluso dai 101 requisiti attivi. Le verifiche dell'interazione corrente sono definite in `REQ-TST-010`; i comportamenti legacy seguenti non sono normativi.
- Criteri storici: no snap oltre 5 cm, snap entro 5 cm, normale del punto di contatto corretta, rotazione post-snap attorno alla normale, movimento tangenziale post-snap, fallback normale deterministico, tie-break deterministico.

**REQ-TST-009 - Verifica lockfile CI.**
- Criteri: CI usa lockfile, fallisce con drift dipendenze.

**REQ-TST-010 - Test interazione contestuale 9UX.**
- Criteri: copertura automatica popup, stati, targeting, superficie dominante, target invalido, aggancio diretto, sgancio progressivo e click incrementali.
- Criteri drag: shadow creata senza richieste PNG/GLB/asset; geometrie e texture condivise; nessun rigid body/collider; shadow esclusa dal picking; hold reale, collider, contact point, normale e twist immutati durante pointermove; nessuna `validatePose`, `contactShape` o shape-cast Convex Hull durante pointermove; contact point che segue il mouse conservando l'offset di presa nel drag libero (`DEC-030`); passaggio fra pannelli e adeguamento alla nuova normale; rotazione quantizzata a 1 grado; linea/arco coerenti; nessun limite totale alla distanza richiesta; esattamente una query applicativa endpoint al pointerup solo per candidato cambiato e disponibile, zero per no-change/no-hit/annullamento; endpoint valido committato una sola volta; endpoint invalido con rollback totale di tutti gli stati; endpoint libero oltre ostacolo intermedio accettato; cleanup pointer/materiali/preview; camera congelata; shadow esclusa dall'export; nessuna perdita risorse dopo drag ripetuti.

## DOC - Documentazione

**REQ-DOC-001 - Documentazione inline esaustiva in italiano.**
- Criteri: tutte le classi e tutti i metodi backend/frontend documentati in italiano.
- I gate strutturali non certificano da soli lingua o qualita semantica della documentazione; resta richiesto il controllo del contenuto.

**REQ-DOC-002 - Documento applicativo completo.**
- Criteri: descrive logica completa, struttura software, avvio live/debug e separa esplicitamente baseline storica 0-9 dalla UX attiva dalla fase 9UX.

**REQ-DOC-003 - Diagrammi obbligatori.**
- Criteri: presenti 6 diagrammi richiesti (architettura, cartelle, API, lifecycle hold, flusso UI, responsabilita backend/frontend).

**REQ-DOC-004 - Documento test completo.**
- Criteri: copre scopi, risultati attesi, framework, strumenti.

**REQ-DOC-005 - Cartella documentazione dedicata.**
- La guida italiana [backend-contracts.md](../docs/backend-contracts.md) documenta i contratti backend; documentazione applicativa in `docs`, report originali di fase storici.

## DEP - Gestione dipendenze

**REQ-DEP-001 - Versioni esatte pin-nate.**

**REQ-DEP-002 - Lockfile obbligatori versionati.**

**REQ-DEP-003 - Vietate versioni floating (`^`, `~`, wildcard).**

**REQ-DEP-004 - Baseline versioni stabili (no prerelease).**
- Frontend runtime: `three@0.161.0`, `@dimforge/rapier3d-compat@0.12.0`.
- Frontend tooling: `vite@5.2.0`, `typescript@5.4.5`, `@types/three@0.161.0`.
- Frontend test: `vitest@1.6.0`, `@playwright/test@1.44.0`.
- Backend runtime: `Serilog.AspNetCore@8.0.1`, `Serilog.Sinks.File@5.0.0`, `SharpGLTF.Core@1.0.0`, `MIConvexHull@1.1.19.504`, `Swashbuckle.AspNetCore@6.5.0`.
- Backend test: `xunit@2.7.1`, `xunit.runner.visualstudio@2.5.8`, `Microsoft.NET.Test.Sdk@17.10.0`, `Microsoft.AspNetCore.Mvc.Testing@8.0.5`.
- Framework target: `.NET 8` LTS; SDK `8.0.424` come versione minima in `source/global.json`, con `rollForward: latestPatch` e `allowPrerelease: false`: la feature band resta `8.0.4xx`, ma puo essere usata una patch successiva installata. Il pinning esatto vale per i pacchetti, non per la patch dell'SDK.
- Toolchain frontend: `Node.js 22.18.0` LTS con `npm 10.9.3`.
- Versioni NuGet dirette espresse come intervalli esatti (esempio: `[1.1.19.504]`).
- Criteri: nessuna dipendenza prerelease (`-alpha`, `-beta`, `-rc`) in baseline/CI.
