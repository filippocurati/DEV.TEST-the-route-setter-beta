# TheRouteSetter v0.0.1

Applicazione web per progettare tracciature di arrampicata indoor su una parete 3D, usando prese GLB locali e collider Convex Hull pre-calcolati.

**Release v0.0.1 CHIUSA per accettazione dell'utente, con limiti noti accettati.** Il riferimento unico per stato, perimetro supportato, evidenze e punti di attenzione e lo [stato della versione](sdd-specs/06-stato-versione-v0.0.1.md). La chiusura non e una certificazione universale; i report delle fasi conservano gli esiti storici. Le correzioni successive alla v0.0.1 (`DEC-030`..`DEC-033`) e i nuovi limiti noti sono nelle sezioni finali dello stesso documento.

Dal `DEC-033` le vie sono salvate dal backend in un'anagrafica di zone, vie e revisioni con stato (`In corso`, `Completata`, `Montata`, `Smontata`): dalla home si traccia una nuova via o si apre l'anagrafica; l'editor delle vie usa il catalogo legacy `holds` (`/api/holds`). I dati sono file JSON nella cartella `RouteStorage.RootPath` (default `routes-data` accanto a `holds`, esclusa da git; variabile `RouteStorage__RootPath`). In produzione usare una cartella persistente, scrivibile dal servizio e inclusa nel backup: dettagli nella [guida applicativa](docs/applicazione.md).

Gli asset devono rispettare le convenzioni descritte nella guida (metri, `Y` verso l'alto, fronte `+Z`, pivot sul retro delle prese, GLB senza compressione Draco/meshopt): l'applicazione segnala gli asset non conformi ma non li corregge.

## Prerequisiti

- .NET SDK `8.0.424`;
- Node.js `22.18.0`;
- npm `10.9.3`;
- Google Chrome Stable desktop con WebGL 2.0, unico browser ufficialmente supportato; versione verificata `152.0.7977.76`. Gli aggiornamenti successivi rientrano nelle normali verifiche di regressione, non sono gia certificati.

Le versioni sono vincolate da `source/global.json`, `source/frontend/.nvmrc`, `source/frontend/package.json` e dai lockfile.

## Avvio Rapido

Terminale backend, dalla cartella `source`:

```powershell
dotnet restore .\TheRouteSetter.sln --locked-mode
dotnet run --project .\backend\src\TheRouteSetter.Api\TheRouteSetter.Api.csproj --launch-profile http
```

Terminale frontend, dalla cartella `source/frontend`:

```powershell
npm ci
npm run dev -- --host 127.0.0.1
```

Aprire `http://127.0.0.1:5173`. Swagger è disponibile su `http://localhost:5080/swagger`.

## Set Prese

La home propone quattro schede: `Nuova via` e `Anagrafica vie` (sezione precedente) e i due percorsi dei set:

- **Anagrafica set prese** (`#/anagrafica`): crea, modifica ed elimina i set, ciascuno con nome (obbligatorio), descrizione (facoltativa) e colore indicativo. L'elenco mostra ogni set a tutta larghezza, tinto del suo colore, con un carosello delle miniature delle prese; si filtra per testo (nome e descrizione) e per colore con una tolleranza di somiglianza regolabile. Il clic su una miniatura apre il dettaglio della presa con dati anagrafici, quote 3D e pannello delle misure in millimetri.
- **Dettaglio set**: il bottone verde `Aggiungi presa` apre un dialog per un GLB alla volta, con anteprima, misure, nome, tipologia e ancoraggio obbligatori (elenchi fissi). Il browser rileva il colore della presa e lo confronta con quello del set: se si discosta compare un avviso non bloccante (`Aggiungi comunque` / `Annulla`). Il colore del set non viene mai applicato alle prese e cambiarlo non modifica prese ne miniature: la conformita delle prese al set resta a cura dell'utente. `Modifica presa` cambia nome, tipologia e ancoraggio; il backend calcola il collider e la griglia ne mostra lo stato fino a `Pronto`.
- **Tracciatura** (`#/tracciatura`): si sceglie per nome un set con almeno una presa e si apre lo spazio di lavoro 3D, il cui catalogo contiene solo le prese di quel set, ognuna con il proprio colore. `Cambia set` torna alla scelta.

I dati vivono nella cartella `hold-sets/` della radice asset (`hold-sets/<setId>/set.json` con nome, descrizione e colore, e `holds/Hold<n>/` con GLB, `PREV_<nome>.png`, `hold.json` con l'anagrafica della presa e `collider.json`); la posizione si cambia con `AssetStorage:HoldSetsDirectory` (variabile `AssetStorage__HoldSetsDirectory`). La cartella è ignorata da git. Per rigenerare i set dimostrativi, dalla cartella `tools/hold-generator`:

```powershell
npm run build:demo-sets
```

poi riavviare il backend, che legge i set copiati su disco e ne prepara i collider solo all'avvio. Dettagli nella [guida applicativa](docs/applicazione.md) e nei [contratti backend](docs/backend-contracts.md).

## Documentazione

- [Guida applicativa e architettura](docs/applicazione.md)
- [Test automatici e benchmark](docs/test-automatici.md)
- [Contratti backend, inclusa l'anagrafica vie](docs/backend-contracts.md)
- [Checklist documentale](docs/checklist-fase-12.md)
- [Specifiche SDD](sdd-specs/00-costituzione.md)
- [Tracciabilità requisiti](sdd-specs/04-tracciabilita.md)
- [Stato TheRouteSetter v0.0.1 e punti di attenzione](sdd-specs/06-stato-versione-v0.0.1.md)

## Comandi Principali

Dalla cartella `source/frontend`:

```powershell
npm run build
npm test
npm run test:e2e
npm run test:traceability
```

`npm run test:e2e` avvia un backend con un archivio vie temporaneo e vuoto, rimosso a fine esecuzione: la `routes-data` reale non viene toccata.

Il benchmark split-phase richiede una sessione desktop con accelerazione hardware; metodo ed evidenze precedenti sono descritti nella guida test, senza ricertificazione implicita:

```powershell
$env:PERF_HEADLESS = "false"
$env:PERF_DURATION_MS = "60000"
$env:PERF_HOLD_COUNT = "40"
npm run test:performance
```
