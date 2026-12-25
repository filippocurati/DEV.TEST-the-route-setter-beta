# Contratti Backend

Stato al `2026-09-09`, verificato sui sorgenti CON01, CON03 e CON05. Questa guida italiana sostituisce il resoconto provvisorio `source/backend/CON01-CON03-CON05.md`, non un report storico di fase. Chiusura di TheRouteSetter v0.0.1, perimetro supportato e punti di attenzione in [06-stato-versione-v0.0.1.md](../sdd-specs/06-stato-versione-v0.0.1.md).

## Readiness

`GET /api/holds/status` restituisce HTTP 200, `Cache-Control: no-store` e un array contenente soltanto:

```json
[
  { "id": "Hold1", "colliderStatus": "Pending", "colliderUrl": null, "colliderFailureReason": null },
  { "id": "Hold2", "colliderStatus": "Ready", "colliderUrl": "/api/holds/Hold2/collider", "colliderFailureReason": null },
  { "id": "Hold3", "colliderStatus": "Failed", "colliderUrl": null, "colliderFailureReason": "Geometria insufficiente o degenere." }
]
```

- Stati: `Missing`, `Pending`, `Ready`, `Failed`; URL valorizzato solo per `Ready`.
- `colliderFailureReason` (stringa o `null`) e presente anche in ogni elemento di `GET /api/holds`; e valorizzato solo per `Failed`, con uno dei testi dell'insieme chiuso sotto. Non contiene messaggi di eccezione ne percorsi: il dettaglio tecnico resta nei log, correlato da ErrorId.
- La discovery legge nomi dei file e stato del job store, non il contenuto GLB. Metadati, preview, hash e geometria non sono inclusi nella risposta di stato.
- Dopo il completamento della discovery iniziale, un ID mai accodato e `Failed`, anche se la directory torna leggibile o contiene un collider non verificato. Prima restano i fallback `Missing`/`Ready`; gli stati espliciti noti non vengono sovrascritti.
- Suffissi numerici fuori range vengono scartati tramite `int.TryParse`; errori I/O/accesso di una directory sono isolati e correlati con ErrorId. Un job fallito non blocca il successivo.
- Non e un hot reload del catalogo. Il frontend aggiorna solo le prese in attesa con polling seriale limitato, non per frame.

## Collider E Modelli GLB

Il worker genera `collider.json` accanto al GLB: `{ "sourceHash", "generatorVersion", "vertices", "indices" }`, JSON compatto. Un collider esistente e riusato solo se `sourceHash` coincide con il GLB, `generatorVersion` coincide con la costante del backend (oggi `2`) e la geometria e valida; altrimenti viene rigenerato. La costante va incrementata quando cambia la geometria prodotta.

- **Vertici letti**: solo le mesh raggiungibili dalla scena di default (`scene`, altrimenti la prima), con le trasformazioni dei nodi applicate, come `gltf.scene` in three.js. Nodi orfani o di altre scene sono ignorati. Skin, morph target e istanze GPU non sono applicati.
- **Validazione**: il GLB e caricato senza la validazione Strict di SharpGLTF (accessor con `min`/`max` incoerenti sono accettati); restano i controlli su valori finiti, almeno 4 vertici e geometria valida. SharpGLTF rifiuta comunque JSON fuori schema (ad esempio array vuoti) ed estensioni obbligatorie che non conosce.
- **Non supportati**: `KHR_draco_mesh_compression` e `EXT_meshopt_compression` (nemmeno il frontend ha i decoder): esportare il GLB senza compressione. `KHR_mesh_quantization` e accettata.
- **Limite hull**: oltre `2048` vertici l'hull e ridotto ai punti di supporto lungo 2048 direzioni fisse (sei assi piu sfera di Fibonacci) e ricalcolato: approssimazione interna e deterministica, che conserva il bounding box. Sotto la soglia l'hull resta esatto.
- **Geometria degenere**: rifiutata se il bounding box dei vertici o lo spessore dell'hull (misurato lungo le normali delle facce) e inferiore a `0,1 mm`, o se il calcolo dell'hull fallisce (punti coplanari).

Motivi di fallimento esposti in `colliderFailureReason`:

| Testo | Causa |
|---|---|
| `Modello GLB non leggibile o non valido.` | File corrotto, troncato, bloccato o fuori schema. |
| `Compressione Draco o meshopt non supportata: esportare il GLB senza compressione.` | Estensione di compressione dichiarata dal modello. |
| `Geometria insufficiente o degenere.` | Meno di 4 vertici validi nella scena di default, mesh piatta o hull non calcolabile. |
| `Scrittura del collider negata o non riuscita.` | Permessi o I/O sulla cartella della presa. |
| `Presa non rilevata all'avvio: riavviare il backend.` | Cartella aggiunta o diventata leggibile dopo la discovery iniziale. |
| `Errore interno durante la generazione del collider.` | Ogni altro guasto. |

## Discovery E Cache Degli Asset

- All'avvio il backend registra a `Information` il percorso assoluto della radice asset e a `Warning` l'assenza di `main-wall` o `holds`. Alla prima discovery registra una sola volta, a `Warning`: cartelle con nome diverso da `Hold<numero>` (`hold3`, `Hold_3`, `Presa3`), cartelle `Hold<numero>` senza `.glb` e cartelle (o `main-wall`) con piu `.glb`, indicando il file usato (il primo in ordine alfabetico, senza distinzione tra maiuscole e minuscole).
- Manifest e download di modello e preview usano lo stesso file risolto dalla discovery. I temporanei `collider.json.*.tmp` non sono asset opzionali.
- Parete, modello, preview, collider e asset opzionali sono serviti con `Cache-Control: no-cache`, `Last-Modified` ed `ETag` derivato da data di modifica e dimensione: il browser rivalida a ogni uso (HTTP 304 se invariato) e un GLB sostituito non resta abbinato a un collider nuovo. Range, 206 e 416 sono invariati.

## Set Prese

Gruppi di prese con nome, descrizione e colore indicativo, creati da UI e popolati caricando GLB dal client; ogni presa ha un'anagrafica (nome, tipologia, ancoraggio, colore rilevato). Il colore del set non viene mai applicato alle prese: la coerenza cromatica e responsabilita dell'utente. Servizio `IHoldSetService` (`FileSystemHoldSetService`), controller `HoldSetsController` e `HoldOptionsController`. L'API legacy `api/holds` e invariata.

**Storage.** Opzione `AssetStorage:HoldSetsDirectory` (default `hold-sets`, relativa alla radice asset oppure assoluta):

```
hold-sets/<setId>/set.json                      { "id", "name", "description", "color": "#RRGGBB", "createdAt": "<ISO 8601 UTC>" }
hold-sets/<setId>/holds/Hold<n>/<nome>.glb      modello (primo .glb in ordine alfabetico)
hold-sets/<setId>/holds/Hold<n>/PREV_<nome>.png anteprima opzionale
hold-sets/<setId>/holds/Hold<n>/hold.json       anagrafica { "name", "type": "<code>", "anchoring": "<code>", "color": "#RRGGBB" | null }
hold-sets/<setId>/holds/Hold<n>/collider.json   generato dal worker
```

- `setId`: `^[a-z0-9][a-z0-9-]{0,62}$`; i set creati via API ricevono `set-` + 12 caratteri esadecimali. I set gia su disco (es. creati da script) sono scoperti leggendo `set.json`; cartelle con nome non valido, senza `set.json`, con JSON illeggibile o colore non valido sono ignorate con un solo `Warning` per cartella. Se `id` nel file differisce dal nome cartella fa fede la cartella. `createdAt` mancante: data di creazione della cartella. `description` mancante vale `""` (oltre 500 caratteri viene troncata). `name` mancante o non valido (set creati prima del nome): descrizione troncata a 80 caratteri, oppure `id` se la descrizione e vuota.
- `hold.json` assente, illeggibile o con valori non validi non fa scartare la presa: i campi non validi valgono `null` e `name` ricade sul nome del GLB senza estensione (un solo `Warning` per presa e motivo). `hold.json` e `collider.json` non sono mai esposti come asset.
- Cartella `hold-sets` assente: lista vuota, creata alla prima scrittura. Le cartelle che iniziano con `.` (`.staging`, `.deleting-*`) sono escluse dalla discovery.
- Scritture atomiche: set e prese (GLB, anteprima e `hold.json`) vengono composti in `hold-sets/.staging/<guid>` e rinominati a contenuto completo; `set.json`, `hold.json` e anteprime passano da un temporaneo sostituito con rename. Le eliminazioni rinominano prima la cartella in `.deleting-*`, poi la cancellano (ritentando se un file e aperto dal worker).

**Endpoint.** Errori sempre con `ErrorResponse`. `setId` e `id` malformati sono trattati come inesistenti (404), mai usati per comporre percorsi.

| Metodo e route | Esito |
|---|---|
| `GET /api/hold-options` | 200 `{ holdTypes: [{ code, label }], anchorings: [{ code, label }] }`, elenchi chiusi di `HoldCatalogOptions` (fonte unica anche per la validazione); `public, max-age=300`. |
| `GET /api/hold-sets` | 200 `[{ id, name, description, color, holdCount, createdAt }]` ordinati per `createdAt` poi `id`; `no-store`. |
| `POST /api/hold-sets` `{ name, description, color }` | 201 con il set e `Location`; 400 se `name` (trim) non e 1..80 caratteri, `description` (trim, facoltativa: `null`/assente = `""`) supera 500 caratteri o `color` non e `#RRGGBB` (salvato maiuscolo). |
| `GET /api/hold-sets/{setId}` | 200 set; 404. |
| `PUT /api/hold-sets/{setId}` `{ name, description, color }` | 200 set aggiornato (`id` e `createdAt` invariati, prese non toccate); 400; 404. |
| `DELETE /api/hold-sets/{setId}` | 204, rimuove cartella e stati collider delle prese; 404; 409 se una via usa il set. |
| `GET /api/hold-sets/{setId}/holds` | 200 manifest legacy piu `name` (da `hold.json`, altrimenti nome GLB senza estensione), `type`, `anchoring`, `color` (code/`#RRGGBB` o `null`), ordinati per numero; `optionalAssetUrls` sempre `[]`; URL `/api/hold-sets/{setId}/holds/{id}/model\|preview\|collider`; 404. |
| `GET /api/hold-sets/{setId}/holds/status` | 200 `[{ id, colliderStatus, colliderUrl, colliderFailureReason }]`; `no-store`; 404. |
| `POST /api/hold-sets/{setId}/holds` multipart `model` (+ `preview`), `type`, `anchoring` (+ `name`, `color`) | 201 manifest (tipicamente `Pending`); 400; 404; 415 se il body non e un form. |
| `PUT /api/hold-sets/{setId}/holds/{id}` `{ name, type, anchoring }` | 200 manifest aggiornato; tutti obbligatori (stesse regole dell'upload); `color` conservato, `hold.json` creato se mancante; 400; 404. |
| `PUT /api/hold-sets/{setId}/holds/{id}/preview` multipart `preview` | 204; 400; 404. |
| `DELETE /api/hold-sets/{setId}/holds/{id}` | 204; 404; 409 se la presa compare in una revisione di una via (il numero verrebbe riassegnato a un'altra presa). |
| `GET /api/hold-sets/{setId}/holds/{id}/model\|preview\|collider` | Come il legacy: range, `ETag`, `no-cache`; collider solo con stato `Ready`. |

Le GET JSON per singolo set e lista prese sono anch'esse `no-store`, perche i set cambiano a runtime.

**Upload.** Una presa per richiesta. Validazioni (400): `model` mancante o vuoto, oltre 50 MB, senza magic `glTF` o con versione diversa da 2; `preview` vuota, oltre 5 MB o senza firma PNG; `type` o `anchoring` mancanti o non tra i codici di `GET /api/hold-options` (confronto esatto); `name` presente oltre 80 caratteri dopo il trim; `color` presente e non `#RRGGBB`. `name` assente o vuoto: nome del file caricato senza percorso ne `.glb` (non sanificato, senza caratteri di controllo, troncato a 80); `color` (colore rilevato dal frontend, informativo, non modificabile dopo) e salvato maiuscolo o `null`. Limiti di richiesta: 56 MB per l'upload, 6 MB per la sostituzione anteprima; i superamenti a livello di form/Kestrel producono 400 (o 413) con `ErrorResponse`, mai errori non gestiti. Il nome del file salvato e ridotto al solo nome base con caratteri `[A-Za-z0-9._-]` (altri caratteri diventano `_`, fallback `model`; un nome che inizia con `PREV_` riceve il prefisso `hold-`); l'anteprima e salvata come `PREV_<nome>.png`. Il numero e `Hold<max+1>` sulle cartelle `Hold<n>` esistenti, assegnato sotto un lock per set: upload concorrenti non collidono. La sostituzione anteprima scrive `PREV_<nome file GLB>.png` (non il nome di display) e rimuove eventuali altri file `PREV_*`. Le modifiche dell'anagrafica sono serializzate con lo stesso lock per set.

**Collider e worker.** All'avvio il worker accoda le prese legacy (chiave `Hold<n>`) e quelle di tutti i set (chiave `{setId}/Hold<n>`, senza collisioni). Il worker non termina a coda vuota: attende nuovi lavori (canale in memoria) fino all'arresto, quindi una presa caricata a runtime passa `Pending` -> `Ready`/`Failed` senza riavvio. Ogni accodamento ha un progressivo: l'esito di un lavoro obsoleto (presa eliminata, set eliminato o numero riutilizzato e riaccodato) viene scartato senza log di errore, e un numero riutilizzato riparte da `Pending`. Le eliminazioni rimuovono gli stati dal job store. Restano valide le regole del job store: un set copiato su disco dopo l'avvio, senza passare dall'API, risulta `Failed` con `Presa non rilevata all'avvio: riavviare il backend.`

## Log Frontend

`POST /api/logs` accetta un singolo evento JSON:

```json
{
  "level": "Error",
  "category": "AssetLoad",
  "component": "Catalog",
  "message": "Impossibile caricare la presa.",
  "errorId": "12345678-1234-1234-1234-123456789abc",
  "requestId": "original-request:12",
  "context": { "operation": "load", "holdId": "Hold1" }
}
```

| Campo | Contratto |
|---|---|
| `level` | Obbligatorio: `Trace`, `Debug`, `Information`, `Warning`, `Error`, `Critical`; `None` e valori non definiti rifiutati. |
| `category`, `component` | Obbligatori, da 1 a 80 caratteri. |
| `message` | Obbligatorio, da 1 a 2000 caratteri. |
| `errorId` | Opzionale, massimo 36 caratteri; se presente deve essere un GUID valido, preservato nella forma fornita (formati N/D coperti dai test). |
| `requestId` | Opzionale, da 1 a 128 caratteri ASCII: lettere, cifre, `.`, `_`, `:`, `-`. |
| `context` | Opzionale, dizionario stringa/stringa, massimo 20 voci, chiavi fino a 80 e valori fino a 500 caratteri; JSON nidificato rifiutato. |
| Body | Massimo 32768 byte, controllo preventivo `Content-Length` e limite MVC/Kestrel. |

La ricevuta HTTP 202 contiene esattamente `{ "errorId": string|null, "requestId": string }`. Per Error/Critical preserva l'ErrorId fornito o ne genera uno; per gli altri livelli restituisce null. Il RequestId nel body e quello originale fornito oppure quello della richiesta di ingestione. `X-Request-Id` identifica sempre la richiesta HTTP di ingestione; i log conservano anche `IngestionRequestId`.

HTTP 202 e accettazione best effort, non conferma di persistenza: filtro di livello e saturazione della coda possono scartare eventi. Il consumer esegue I/O e retention fuori dal produttore; a saturazione scarta gli eventi in arrivo senza attesa I/O, allo shutdown drena quelli accettati.

## Anagrafica Vie

Introdotta da `DEC-033`. I servizi sono `ZonesController` e `RoutesController` su `IRouteStore`, implementato da `FileSystemRouteStore` nella cartella `RouteStorage.RootPath` (variabile `RouteStorage__RootPath`). JSON camelCase, stati come stringhe `InCorso`, `Completata`, `Montata`, `Smontata`. Gli ID di zona e via sono generati dal server (GUID formato `N`, 32 cifre esadecimali minuscole) e validati prima di ogni accesso al disco: un ID non valido o inesistente risponde 404.

| Oggetto | Campi |
|---|---|
| Zona | `id`, `name` (1..80 caratteri dopo trim), `description` (0..2000), `photoUrl` o null, `routeCount`, `createdAt`, `updatedAt`. |
| Sommario via | `id`, `zoneId`, `name`, `description`, `chainNumber` (0..20 caratteri dopo trim, stringa vuota se assente; vie salvate prima del campo restituite con stringa vuota), `holdSetId` (set di prese, null per le vie sul catalogo legacy), `status`, `openRevision` (`number`, `status`) o null, `currentRevision`, `previewUrl` o null, `holdCount`, `createdAt`, `updatedAt`. |
| Dettaglio via | Sommario piu `revisions[]` con `number`, `status`, `version`, `holdCount`, `previewUrl`, `supersededBy`, `createdAt`, `updatedAt`, `statusHistory[]` (`status`, `at`). |
| Revisione | `routeId`, `number`, `status`, `version`, date, `statusHistory`, `supersededBy`, `camera` (`position`, `target`) o null, `holds[]`. |
| Presa salvata | `holdId` (`HoldN`, unico nella revisione), `physicalState` (`detached`/`attached`), `position[3]`, `rotation[4]` (quaternione x,y,z,w), `attachmentNormal[3]`/`contactPoint[3]`/`contactFeatureId` o null, `twistRadians`. Numeri finiti, massimo 500 prese; altrimenti 400. |
| Prese posate | `placed-holds`: `routeId`, `routeName`, `revision`, `status`, `holdSetId` (catalogo in cui risolvere gli id), `holds[]` delle revisioni `Completata`/`Montata` delle altre vie della zona; `no-store`. |
| Uso delle prese | `GET /api/hold-usage?setId=` (`setId` facoltativo): elenco di `setId`, `holdId`, `routeId`, `routeName`, `zoneId`, `zoneName`, `revision`, `status` per ogni presa delle revisioni `InCorso`, `Completata` e `Montata` di tutte le zone; vie senza set escluse. Con `Completata` o `Montata` la presa e usata, quindi non disponibile. `no-store`. |

`status` della via e quello della revisione montata se esiste, altrimenti dell'ultima revisione; `holdCount` e `previewUrl` si riferiscono alla revisione aperta se esiste. Gli URL di foto e anteprime sono percorsi relativi `/api/...` con query di cache busting.

Regole applicate dal server, con 409 e messaggio italiano sicuro in caso di violazione:

- transizioni ammesse soltanto `InCorso -> Completata` (rifiutata se una presa e `detached`), `Completata -> InCorso`, `Completata -> Montata` (la precedente montata diventa `Smontata` con `supersededBy`), `Montata -> Smontata` (rifiutata se esiste una revisione aperta);
- passaggio a `Completata` o `Montata` rifiutato se una presa del set e gia in una revisione `Completata` o `Montata` di un'altra via, in qualunque zona (le vie senza set sono escluse); il salvataggio in corso resta ammesso;
- solo una revisione `InCorso` accetta contenuto e anteprima;
- nuova revisione solo da una via con revisione `Montata` e senza revisioni aperte: nasce `InCorso` copiando contenuto e anteprima della montata;
- eliminazione di vie mai montate, di revisioni aperte con numero maggiore di 1 e di zone senza vie.

Creazione e modifica di una via (`POST /api/zones/{zoneId}/routes`, `PUT /api/routes/{routeId}`) accettano `name`, `description` e `chainNumber` opzionale: assente o null vale stringa vuota, oltre 20 caratteri risponde 400; il PUT sostituisce tutti e tre i dati. Alla creazione `holdSetId` indica il set di prese: se non esiste risponde 400, se assente o null la via usa il catalogo legacy (l'interfaccia lo invia sempre). Nel PUT e facoltativo e non modificabile: un set diverso da quello della via risponde 409.

Concorrenza ottimistica: ogni PUT di contenuto e ogni cambio di stato richiedono `expectedVersion`; la `version` della revisione aumenta di 1 a ogni scrittura del contenuto e a ogni cambio di stato, non al PUT dell'anteprima. Ordine dei controlli sul contenuto: 404, 400, 409 di stato, 409 di versione. Limiti: contenuto 2 MB, anteprima JPEG 1 MB, foto zona JPEG/PNG/WebP 10 MB con tipo verificato dai magic byte (400 se non riconosciuto, 413 oltre il limite). PUT foto restituisce la zona aggiornata, PUT anteprima il sommario della revisione.

Persistenza: `zones/{zoneId}/zone.json` e `photo.<ext>`, `zones/{zoneId}/routes/{routeId}/route.json`, `revisions/{n}/revision.json` e `preview.jpg`; scritture atomiche (file temporaneo e sostituzione) serializzate da un lock per processo. Non e previsto l'accesso concorrente di piu istanze del backend alla stessa cartella. I test di integrazione usano una cartella temporanea per factory (`RouteApiIntegrationTests`).

## Errori HTTP

Eccezioni propagate, binding/validazione MVC, risultati di errore, risorse/route mancanti, metodi/media type non supportati e richieste troppo grandi condividono nella pipeline applicativa:

```json
{
  "errorId": "guid-generato-formato-N",
  "requestId": "identificativo-richiesta",
  "message": "Messaggio sicuro per l'utente"
}
```

Lo status HTTP resta appropriato al caso; lo stesso ErrorId e registrato nei log. Nessun dettaglio di validazione framework, stack o percorso interno viene esposto. HTTP 206 conserva il contenuto parziale; HTTP 416 restituisce ErrorResponse e conserva `Content-Range: bytes */<lunghezza>`. La normalizzazione del 416 avviene dopo il file result, prima dell'inizio della risposta.

Una risposta gia iniziata non e riscrivibile: l'errore viene registrato e la connessione interrotta. La cancellazione del client non diventa un errore interno. Rifiuti di proxy/trasporto precedenti alla pipeline non sono coperti dal contratto JSON. OpenAPI descrive readiness con `colliderFailureReason`, ricevute log, errori e collider con `generatorVersion` e con `sourceHash`, `vertices` e `indices` obbligatori (DEC-028); indici mancanti, nulli, vuoti o fuori range non sono accettati, neppure con hash corrispondente. Nessuna generazione hull nel browser.

## Livelli E Privacy

La configurazione .NET `Trace..None` e mappata in Serilog, con override arbitrari per categoria a prefisso piu lungo; l'output usa `Trace`/`Critical`, non `Verbose`/`Fatal`. Il middleware di completamento HTTP riceve il logger Serilog dell'host via DI, senza dipendere dal logger statico.

La sanitizzazione strutturata e ricorsiva e precede il rendering del messaggio: chiavi prefissate/nidificate, Basic/Bearer, password quotate con spazi, interpolazioni e pattern personali sono coperti da regressioni sintetiche. Il contesto browser ammette soltanto le chiavi diagnostiche `operation`, `assetId`, `holdId`, `status`, `statusCode`, `errorType`, `retryCount`, `phase`, `resource`, `errorClass`, `event`; altri valori vengono oscurati. Anche campi ammessi e testo libero sono limitati e sanitizzati, ma dati personali arbitrari non etichettati non sono riconoscibili con garanzia assoluta. I chiamanti devono inviare riepiloghi, non payload grezzi.

La retention usa l'eta effettiva `LastWriteTimeUtc`, default 7 giorni, e il pattern rolling di `Logging.FilePath`, non il conteggio dei file. Il consumer controlla all'avvio e alla prima iterazione dopo il cambio data UTC, incluso timer idle di un minuto. File estranei non vengono rimossi; errori I/O/accesso del cleanup sono best effort e segnalati a Serilog SelfLog.

## Verifica E Limiti

Le factory API derivano da `Support/IsolatedApiFactory`: root temporanea imposta prima di costruire i worker, asset sintetici e test esplicito di isolamento. Dalla radice applicativa:

```powershell
dotnet build source/backend/tests/TheRouteSetter.Api.Tests/TheRouteSetter.Api.Tests.csproj --configuration Release --no-restore
dotnet test source/backend/tests/TheRouteSetter.Api.Tests/TheRouteSetter.Api.Tests.csproj --configuration Release --no-build --no-restore
```

Esito definitivo nelle [verifiche persistite](../phases-outcome/Consolidation_verification_results.json): `110/110` test backend Release, zero fail/skip/retry e build Release con zero warning/errori; hash SHA-256 del TRX registrato nel JSON. Copertura: contratti HTTP, worker reale Pending -> Ready, GLB bloccato, guasti directory iniettati, log/correlazione persistiti, livelli, saturazione/drain, pattern retention e mezzanotte simulata. Questo e l'esito storico della chiusura v0.0.1, non lo stato corrente: per le modifiche successive (`DEC-030`/`DEC-031`) e le relative verifiche vedi la sezione "Aggiornamenti Successivi Alla v0.0.1" dello [stato della versione](../sdd-specs/06-stato-versione-v0.0.1.md).

Le prove in-memory non certificano soak reale multi-giorno, ACL reali, errori del reverse proxy o enforcement chunked del limite body su Kestrel. Le suite browser sono evidenze separate; CI remota non eseguita, senza introdurla come nuovo obbligo o blocco. Dettagli in [test automatici](test-automatici.md).
