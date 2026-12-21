# hold-generator

Genera un modello GLB di presa o volume da una spec JSON, lo verifica e ne produce le anteprime PNG.
Stessa spec, stesso GLB: lo script non usa nulla di casuale.

## Uso

```bash
cd tools/hold-generator
npm install                      # solo la prima volta
node src/cli.js <file.spec.json | cartella> [...] [--no-preview] [--only-missing]
```

Esempio, dopo aver corretto a mano una spec:

```bash
node src/cli.js ../../holds/test-new-holds/output/green_hold/green_hold.spec.json
```

Per ogni `<nome>.spec.json` lo script scrive nella stessa cartella:

- `<nome>.glb`: il modello, in metri, con l'origine al centro della base;
- `PREV_<nome>.png`: l'anteprima 1280×720 con sfondo trasparente (PNG con canale alfa), come le anteprime delle prese Hold1 e Hold2;
- `VIEW_<nome>_<vista>.png`: una vista in più per ogni voce di `views` (per esempio `foto`, cioè l'angolazione della foto).

Se gli passi una cartella, cerca i file `*.spec.json` anche nelle sottocartelle. Con `--only-missing` salta le spec che hanno già il GLB.

Se la verifica fallisce, il comando termina con codice 1 ed elenca i problemi. Il modello scartato viene salvato come `<nome>.rejected.glb`.

## Set dimostrativi

Quattro "Set prese" pronti per le prove nell'applicazione, ognuno con 15 prese di forma diversa e tutte del colore del set:

| set | nome | descrizione | colore |
|---|---|---|---|
| `set-giallo` | Tecnico giallo | Giallo – tacche, liste e appoggi tecnici | `#F2C200` |
| `set-rosso` | Potenza rossa | Rosso – maniglioni, pinze e rovesci | `#D92B2B` |
| `set-blu` | Svasi blu | Blu – svasi, macro e forme tonde | `#2D6FD6` |
| `set-verde` | Volumi verdi | Verde – volumi sfaccettati e forme miste | `#2FA84F` |

Ogni presa ha anche l'anagrafica letta dal backend (`hold.json`):

- `name`: nome leggibile ricavato dal nome file (`tacca-svasata` -> "Tacca svasata");
- `type`: tipologia scelta in base alla forma, dalla tabella `CATALOG_TYPES` di `genera-spec.js`;
- `anchoring`: ricavato dai fori reali della spec: solo `bolt` -> `bullone`, solo fori a vite (`screw`, `blindScrew`, `insert`) -> `viti`, entrambi -> `viti-e-bullone`;
- `color`: il colore della spec.

I codici ammessi di `type` e `anchoring` stanno in un solo punto del tool, `src/catalog-options.js`, da tenere allineato a `HoldCatalogOptions` del backend (`GET /api/hold-options`).

I sorgenti sono in `demo-sets/`:

- `genera-spec.js`: la definizione di tutte le prese (forme, misure reali in mm, fori); scrive le spec e il manifest;
- `sets.json`: il manifest dei set (id, nome, descrizione, colore, `createdAt` fisso e, nell'ordine, le prese con `file`, `name` e `type`);
- `<setId>/<nome>.spec.json`: le 60 spec generate, normali spec di questo strumento.

Per rigenerarli:

```bash
cd tools/hold-generator
npm run demo-sets:specs   # solo se hai modificato demo-sets/genera-spec.js: riscrive spec e manifest
npm run build:demo-sets   # genera GLB e anteprime e scrive ../../hold-sets/
```

`build:demo-sets` (`src/build-demo-sets.js`) costruisce tutto in una cartella temporanea e, solo se tutte le spec superano la verifica, sostituisce in `hold-sets/` le sole cartelle dei quattro set, nel formato letto dal backend:

```
hold-sets/<setId>/set.json
hold-sets/<setId>/holds/Hold<n>/<nome>.glb
hold-sets/<setId>/holds/Hold<n>/PREV_<nome>.png
hold-sets/<setId>/holds/Hold<n>/hold.json
```

Gli altri set presenti in `hold-sets/` (per esempio quelli creati dall'utente) non vengono toccati; `collider.json` lo genera il backend. Se una spec non passa la verifica il comando termina con codice 1 e `hold-sets/` resta com'era. Con `--out <cartella>` scrive altrove. La cartella `hold-sets/` non è versionata.

## Verifiche sul GLB scritto

Lo script rilegge il file appena scritto e controlla:

- una sola mesh e un solo materiale, nessuna texture, attributi POSITION, NORMAL e COLOR_0, nessuna trasformazione sui nodi;
- mesh chiusa: dopo aver unito i vertici con la stessa posizione, ogni spigolo deve avere esattamente due triangoli, con verso opposto;
- nessun triangolo degenere, volume positivo (normali verso l'esterno), normali dei vertici coerenti con le facce;
- quota minima Z = 0;
- origine al centro dell'ingombro della base;
- ingombro uguale a `size × scale`, con tolleranza del maggiore tra 0,2 mm e 0,5 %;
- numero di triangoli non oltre `maxTriangles`.

## Formato della spec

Tutte le lunghezze sono in millimetri. Le posizioni sono normalizzate: `[u, v]` va da -1 a 1 sull'ingombro in pianta. `u` corre lungo X; `v` corre lungo Y, che sulla parete è l'alto. +Z esce dalla parete.

Se cambi `size`, la forma si allarga o si restringe di conseguenza, mentre i diametri dei fori restano quelli reali.

| campo | significato |
|---|---|
| `size` `{x, y, z}` | ingombro reale in mm (a `scale` = 1) |
| `scale` | fattore di scala uniforme, predefinito 1 (scala anche i fori). Per TheRouteSetter lascialo a 1: parete e prese sono in metri reali (`DEC-032`) e una presa ingrandita non e realistica e oltre 3 m di diagonale viene rifiutata |
| `color` | `#RRGGBB` sRGB, il colore della plastica; nel GLB viene convertito in lineare in `baseColorFactor` |
| `roughness` | predefinito 0,85 |
| `targetTriangles` / `maxTriangles` | predefiniti 22000 / 30000 |
| `shape` | la forma, vedi sotto |
| `holes` | l'elenco dei fori, vedi sotto |
| `views` | viste in più `{azimuth, elevation, roll, fov}` in gradi; con 0/0/0 si guarda la presa di fronte, da +Z |

### `shape.kind = "organic"`: prese e macro arrotondate

La superficie è un campo di altezza sopra l'impronta, chiuso da una parete laterale verticale e da una base piana.

- `outline`: l'impronta in pianta. Tipi: `ellipse`, `superellipse` (`exponent`; oltre 3 circa gli angoli quasi vivi possono dare una mesh non chiusa, che la verifica rifiuta), `egg` (`taper`) oppure `spline` (`points`, i punti di controllo `[u, v]` di una curva chiusa).
- `apex [u, v]`: il punto più alto della cupola. L'impronta deve essere stellata rispetto a questo punto, cioè ogni punto del contorno deve essere visibile dall'apice.
- `profile {a, b}`: il profilo della cupola `(1 - s^a)^(1/b)`. Con `a` e `b` bassi la cupola è conica; con valori alti è piatta in cima e ripida ai bordi.
- `edgeHeight`: l'altezza in mm della parete laterale verticale.
- `flangeWidth`: la larghezza in mm di una flangia piatta lungo il bordo (macro con viti perimetrali).
- `tilt [tu, tv]`: inclina la cupola. Per esempio `0.3` alza il lato +u.
- `featureEdgeFade`: la fascia vicino al bordo in cui le feature si attenuano (predefinito 0,15).
- `features`: forme che si sommano alla cupola. `amount` è una frazione di `size.z`.
  - `bump` e `dent`: rilievo o incavo ellittico con `center`, `radius [ru, rv]`, `angle` (gradi) e `profile`.
  - `ridge` e `groove`: dorso o solco lungo `path` (polilinea `[u, v]`), con `width`, `taper [inizio, fine]` e `profile`.
  - Profili: `smooth`, `gauss`, `dish` (scodella con labbro netto, per tasche e svasi), `plateau`, `mesa` (gradino piatto con bordo netto).

### `shape.kind = "faceted"`: volumi a facce piane

- `base`: i vertici `[u, v]` a quota 0.
- `top`: i vertici `[u, v, w]` sopra la base, con `w` in frazione dell'altezza.

Il volume è l'inviluppo convesso di questi punti; i triangoli complanari vengono uniti in facce.

### Fori

| `type` | uso | predefiniti (mm) |
|---|---|---|
| `bolt` | foro del bullone M10 | passante Ø11, sede Ø24, profondità sede 10, asse Z |
| `screw` | vite su presa piccola | passante Ø5, svasatura Ø10 × 2,5, asse Z |
| `blindScrew` | vite su macro o volume | svasatura Ø10 × 2,5 + cieco Ø5 × 6, perpendicolare alla superficie |
| `insert` | inserto filettato su volume | cieco Ø13 × 8 con smusso Ø17, perpendicolare alla faccia |

Ogni foro ha una posizione:

- `at [u, v]`: la posizione in pianta; sui volumi viene proiettata sulla faccia sottostante;
- solo sui volumi, `onEdge [i, j]` con `t` (da 0 a 1 lungo lo spigolo) e `inset` (in mm): un foro vicino allo spigolo di base tra `base[i]` e `base[j]`.

Ogni valore predefinito può essere sovrascritto nel foro: `shaftDiameter`, `seatDiameter`, `seatDepth`, `countersinkDiameter`, `countersinkDepth`, `depth`, `diameter`, `axis` (`"z"` o `"normal"`) e `segments`.

## Come è costruita la mesh

- **Superficie organica.** Triangolazione di Delaunay vincolata (delaunator + constrainautor) di punti in pianta:
  - il contorno e i bordi dei fori sono imposti come lati obbligati;
  - attorno ai fori ci sono anelli di gradazione, lungo il bordo della cupola anelli che seguono la salita, lungo i labbri netti delle feature punti dedicati;
  - poi un raffinamento adattivo divide i lati dove la superficie curva o è ripida, fino al budget di triangoli.
- **Fori.** Sono anelli concentrici cuciti esattamente sul bordo del foro nella superficie, per cui un foro da 5 mm costa poche decine di triangoli anche su un volume di 1 m.
- **Normali.** Gli spigoli vivi sono superfici separate. Dentro una superficie le normali vengono mediate solo tra facce che differiscono meno di 65°.
- **Anteprime.** three 0.161 in Chromium headless, tramite playwright-core 1.44, con le stesse luci e lo stesso tone mapping della scena dell'applicazione.
