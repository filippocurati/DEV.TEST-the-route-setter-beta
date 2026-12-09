# Report scenario: wall-1-placca-spigolo: due vie su placca, spigolo e volumi

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-1-placca-spigolo`
- Eseguito: 2026-12-09T09:21:41.840Z → 2026-12-09T09:28:45.564Z
- Azioni: 121/132 riuscite; errori console/rete: 0
- Parete: 15 facce, 63 triangoli, dimensioni 3.53 × 3.90 × 1.52 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| use | 21/22 (95%) | not-in-catalog×1 |
| attach | 25/26 (96%) | hold-collision×1 |
| escape | 12/12 (100%) | - |
| aim | 4/9 (44%) | target-occluded×5 |
| orbit | 8/8 (100%) | - |
| focus | 14/14 (100%) | - |
| select | 4/4 (100%) | - |
| move-click | 9/12 (75%) | no-surface×1, normal-limit×1, hold-collision×1 |
| rotate-click | 2/2 (100%) | - |
| move-drag-arrow | 1/1 (100%) | - |
| move-drag-free | 5/6 (83%) | target-offscreen×1 |
| rotate-drag | 3/3 (100%) | - |
| detach | 4/4 (100%) | - |
| remove | 1/1 (100%) | - |
| details | 2/2 (100%) | - |
| menu | 1/1 (100%) | - |
| zoom | 1/1 (100%) | - |
| pan | 1/1 (100%) | - |
| generate-image | 2/2 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 20/23 (87%) | target-offscreen×1, hold-collision×2 |
| jug | 9/10 (90%) | not-in-catalog×1 |
| flat | 2/2 (100%) | - |
| sloper | 6/6 (100%) | - |
| crimp | 9/9 (100%) | - |
| pocket | 2/2 (100%) | - |
| macro | 6/6 (100%) | - |
| rail | 3/4 (75%) | no-surface×1 |
| pinch | 7/8 (88%) | normal-limit×1 |
| horn | 3/3 (100%) | - |
| dual | 2/2 (100%) | - |
| blob | 2/2 (100%) | - |
| duotex | 2/2 (100%) | - |

### Aggancio per tipo di presa

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 7/8 (88%) | hold-collision×1 |
| jug | 2/2 (100%) | - |
| flat | 1/1 (100%) | - |
| sloper | 3/3 (100%) | - |
| crimp | 3/3 (100%) | - |
| pocket | 1/1 (100%) | - |
| macro | 1/1 (100%) | - |
| rail | 1/1 (100%) | - |
| pinch | 2/2 (100%) | - |
| horn | 1/1 (100%) | - |
| dual | 1/1 (100%) | - |
| blob | 1/1 (100%) | - |
| duotex | 1/1 (100%) | - |

### Per pannello / volume

| Superficie | Successi | Motivi di rifiuto |
|---|---|---|
| panel PLACCA-BASSA | 7/11 (64%) | normal-limit×1, target-offscreen×1, hold-collision×2 |
| volume-face PIR | 5/5 (100%) | - |
| panel PLACCA-ALTA | 3/4 (75%) | no-surface×1 |
| panel VERT-BASSO | 6/6 (100%) | - |
| volume-face PRI | 4/4 (100%) | - |
| volume-face TRI | 3/3 (100%) | - |
| panel VERT-ALTO | 3/3 (100%) | - |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| target-occluded | 0/5 (0%) | target-occluded×5 |
| no-surface | 0/1 (0%) | no-surface×1 |
| normal-limit | 0/1 (0%) | normal-limit×1 |
| target-offscreen | 0/1 (0%) | target-offscreen×1 |
| hold-collision | 0/2 (0%) | hold-collision×2 |
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |

## Note

- Avvio stack (backend + collider di 20 prese + Vite): 1612 ms. Collider Ready: 20/20.
- Tolleranze attive (mm): {"wall":5,"holds":1}; parete nel browser: 63 triangoli.
- Escape durante Aggancia: Hold20 resta detached, modalita idle, selezione null.
- Escape in modalita Sposta: Hold17 conserva lo spostamento gia applicato (20.0 mm).
- Zoom massimo richiesto 0.15 m su Hold14: distanza camera-target ottenuta 0.195 m (parete max 3.90 m).
- Stato finale: 20 prese in scena, 20 agganciate; libere: nessuna.
- Durata totale (stack + scenario): 424 s.

## Prese

| Id | Tipo | Difficile | Dimensioni (m) |
|---|---|---|---|
| Hold1 | jug | no | 0.1244 × 0.0921 × 0.066 |
| Hold2 | crimp | no | 0.1147 × 0.0556 × 0.0572 |
| Hold3 | sloper | no | 0.1415 × 0.189 × 0.0458 |
| Hold4 | pinch | no | 0.0773 × 0.2304 × 0.067 |
| Hold5 | pocket | no | 0.1599 × 0.1599 × 0.0522 |
| Hold6 | foot | no | 0.0396 × 0.0386 × 0.0146 |
| Hold7 | macro | no | 0.4265 × 0.4998 × 0.1334 |
| Hold8 | blob | no | 0.1419 × 0.1877 × 0.0575 |
| Hold9 | rail | no | 0.4831 × 0.0589 × 0.0447 |
| Hold10 | flat | si | 0.1111 × 0.0889 × 0.0043 |
| Hold11 | horn | si | 0.0757 × 0.0927 × 0.168 |
| Hold12 | dual | si | 0.1891 × 0.0892 × 0.0346 |
| Hold13 | duotex | si | 0.1348 × 0.108 × 0.047 |
| Hold14 | foot | no | 0.0277 × 0.027 × 0.0102 |
| Hold15 | foot | no | 0.0323 × 0.0315 × 0.0102 |
| Hold16 | crimp | no | 0.0883 × 0.0531 × 0.0302 |
| Hold17 | jug | no | 0.145 × 0.0973 × 0.0632 |
| Hold18 | foot | no | 0.0335 × 0.0327 × 0.012 |
| Hold19 | pinch | no | 0.0631 × 0.2637 × 0.0551 |
| Hold20 | sloper | no | 0.1979 × 0.1474 × 0.0673 |

## Azioni

| # | Azione | Presa | Superficie | Esito | Motivo | ms | Dettaglio |
|---|---|---|---|---|---|---|---|
| 1 | open | - | - | OK | - | 709 | `{"triMeshTriangles":63,"wallCenter":[0,1.95,-0.694],"wallMaxDimension":3.9,"catalogCount":20}` |
| 2 | use | Hold6 foot | - | OK | - | 382 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 3 | attach (piede in basso a 12 cm dal pavimento) | Hold6 foot | PLACCA-BASSA | OK | - | 5344 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4539,0.115,-0.0203],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadow...` |
| 4 | use | Hold14 foot | - | OK | - | 397 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 5 | attach (piede basso) | Hold14 foot | PLACCA-BASSA | OK | - | 5248 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.5318,0.276,-0.0487],"faceId":"PLACCA-BASSA","viewAngleDeg":0.2,"cameraDistance":2.2,"shadow...` |
| 6 | use | Hold1 jug | - | OK | - | 338 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 7 | attach (partenza (jug)) | Hold1 jug | PLACCA-BASSA | OK | - | 4261 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4128,0.966,-0.1703],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.203,"shad...` |
| 8 | use | Hold10 flat | - | OK | - | 364 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 9 | attach (flat sulla faccia sinistra della piramide) | Hold10 flat | PIR/3 | OK | - | 3479 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.0761,1.2661,-0.1319],"faceId":"PIR/3","viewAngleDeg":0.1,"cameraDistance":2.197,"shadowVisi...` |
| 10 | use | Hold3 sloper | - | OK | - | 361 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 11 | attach (sloper sulla faccia alta della piramide) | Hold3 sloper | PIR/2 | OK | - | 6072 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.7983,1.6147,-0.1933],"faceId":"PIR/2","viewAngleDeg":0.3,"cameraDistance":2.198,"shadowVisi...` |
| 12 | use | Hold15 foot | - | OK | - | 352 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 13 | attach (piede sulla faccia bassa (strapiombante) della piramide) | Hold15 foot | PIR/0 | OK | - | 4662 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.7222,0.9925,-0.0836],"faceId":"PIR/0","viewAngleDeg":0,"cameraDistance":2.32,"shadowVisible...` |
| 14 | use | Hold2 crimp | - | OK | - | 395 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 15 | attach (tacca vicino al cambio di pendenza e al bordo sinistro) | Hold2 crimp | PLACCA-BASSA | OK | - | 4599 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.5136,2.07,-0.365],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.203,"shadow...` |
| 16 | use | Hold5 pocket | - | OK | - | 369 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 17 | attach (buco sopra il cambio di pendenza) | Hold5 pocket | PLACCA-ALTA | OK | - | 4156 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.1902,2.7,-0.4335],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVis...` |
| 18 | use | Hold7 macro | - | OK | - | 380 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 19 | attach (macro sulla placca alta) | Hold7 macro | PLACCA-ALTA | OK | - | 3316 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.0863,3.292,-0.4749],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":3,"shadowVis...` |
| 20 | use | Hold9 rail | - | OK | - | 350 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 21 | attach (listello di uscita a ~11 cm dal bordo alto) | Hold9 rail | PLACCA-ALTA | OK | - | 4273 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.5893,3.788,-0.5096],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowV...` |
| 22 | escape | - | - | OK | - | 111 | `{}` |
| 23 | aim | - | - | KO | target-occluded | 5629 | `{"viewAngleDeg":20.5,"distance":6.5,"inView":true,"occluded":true}` |
| 24 | use | Hold18 foot | - | OK | - | 396 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 25 | attach (piede basso sul verticale, vicino allo spigolo) | Hold18 foot | VERT-BASSO | OK | - | 4101 | `{"status":"applied","message":"Presa agganciata.","requested":[0.6033,0.161,-0.1996],"faceId":"VERT-BASSO","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVis...` |
| 26 | use | Hold4 pinch | - | OK | - | 383 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 27 | attach (pinza sulla placca a ~15 cm dallo spigolo) | Hold4 pinch | PLACCA-BASSA | OK | - | 4474 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4083,0.92,-0.1622],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVi...` |
| 28 | use | Hold19 pinch | - | OK | - | 398 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 29 | attach (pinza sul verticale a ~12 cm dallo spigolo) | Hold19 pinch | VERT-BASSO | OK | - | 4031 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7315,1.38,-0.3524],"faceId":"VERT-BASSO","viewAngleDeg":0.1,"cameraDistance":2.313,"shadowVi...` |
| 30 | use | Hold11 horn | - | OK | - | 383 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 31 | attach (horn sulla faccia destra (ripida) del prisma) | Hold11 horn | PRI/0 | OK | - | 4395 | `{"status":"applied","message":"Presa agganciata.","requested":[1.4435,1.04,-0.9677],"faceId":"PRI/0","viewAngleDeg":0.1,"cameraDistance":2.197,"shadowVisible...` |
| 32 | use | Hold12 dual | - | OK | - | 377 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 33 | attach (dual sulla faccia sinistra del prisma) | Hold12 dual | PRI/1 | OK | - | 2437 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2186,1.15,-0.6996],"faceId":"PRI/1","viewAngleDeg":0,"cameraDistance":2.205,"shadowVisible":...` |
| 34 | use | Hold8 blob | - | OK | - | 347 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 35 | attach (blob in alto a destra del verticale basso) | Hold8 blob | VERT-BASSO | OK | - | 4783 | `{"status":"applied","message":"Presa agganciata.","requested":[1.4899,1.978,-1.2563],"faceId":"VERT-BASSO","viewAngleDeg":0,"cameraDistance":2.2,"shadowVisib...` |
| 36 | use | Hold13 duotex | - | OK | - | 368 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 37 | attach (duotex sulla faccia superiore (molto appoggiata) della piramide triangolare) | Hold13 duotex | TRI/1 | OK | - | 8968 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.0637,3.2489,-0.3817],"faceId":"TRI/1","viewAngleDeg":0,"cameraDistance":2.196,"shadowVisibl...` |
| 38 | use | Hold16 crimp | - | OK | - | 427 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 39 | attach (tacca sulla faccia inferiore destra (strapiombante) di TRI) | Hold16 crimp | TRI/0 | OK | - | 5431 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0229,2.9496,-0.3608],"faceId":"TRI/0","viewAngleDeg":0.1,"cameraDistance":2.197,"shadowVisib...` |
| 40 | use | Hold17 jug | - | OK | - | 376 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 41 | attach (jug sul leggero strapiombo) | Hold17 jug | VERT-ALTO | OK | - | 4819 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2627,3.02,-0.8875],"faceId":"VERT-ALTO","viewAngleDeg":0.2,"cameraDistance":2.195,"shadowVis...` |
| 42 | use | Hold20 sloper | - | OK | - | 368 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 43 | attach (sloper di uscita a ~13 cm dal bordo alto) | Hold20 sloper | VERT-ALTO | OK | - | 4130 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2481,3.772,-0.7678],"faceId":"VERT-ALTO","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVisi...` |
| 44 | escape | - | - | OK | - | 119 | `{}` |
| 45 | aim | - | - | KO | target-occluded | 6493 | `{"viewAngleDeg":20.5,"distance":6.5,"inView":true,"occluded":true}` |
| 46 | aim | - | - | OK | - | 5410 | `{"screen":[950.8,487.7],"viewAngleDeg":0.1,"distance":4.993}` |
| 47 | orbit | - | - | OK | - | 574 | `{"camera":[5.828,1.198,-2.628]}` |
| 48 | focus | Hold6 foot | - | OK | - | 6845 | `{"screen":[946.4,488.7],"viewAngleDeg":0.4,"distance":0.701}` |
| 49 | escape | - | - | OK | - | 147 | `{}` |
| 50 | orbit | - | - | OK | - | 528 | `{"camera":[-0.784,0.237,0.158]}` |
| 51 | focus | Hold10 flat | - | OK | - | 5775 | `{"screen":[955.7,487.7],"viewAngleDeg":0.1,"distance":0.707}` |
| 52 | escape | - | - | OK | - | 185 | `{}` |
| 53 | orbit | - | - | OK | - | 665 | `{"camera":[-1.75,1.268,-0.336]}` |
| 54 | focus | Hold3 sloper | - | OK | - | 13891 | `{"screen":[951.9,487.8],"viewAngleDeg":0,"distance":0.801}` |
| 55 | escape | - | - | OK | - | 161 | `{}` |
| 56 | orbit | - | - | OK | - | 642 | `{"camera":[-0.241,2.153,0.019]}` |
| 57 | focus | Hold7 macro | - | OK | - | 6110 | `{"screen":[951.8,487.7],"viewAngleDeg":0.1,"distance":1.279}` |
| 58 | escape | - | - | OK | - | 162 | `{}` |
| 59 | orbit | - | - | OK | - | 728 | `{"camera":[0.17,3.381,-0.253]}` |
| 60 | focus | Hold11 horn | - | OK | - | 6047 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.805}` |
| 61 | escape | - | - | OK | - | 156 | `{}` |
| 62 | orbit | - | - | OK | - | 639 | `{"camera":[1.51,1.04,-1.77]}` |
| 63 | focus | Hold12 dual | - | OK | - | 3928 | `{"screen":[953.7,487.7],"viewAngleDeg":0,"distance":0.802}` |
| 64 | escape | - | - | OK | - | 175 | `{}` |
| 65 | orbit | - | - | OK | - | 685 | `{"camera":[0.529,1.15,-0.283]}` |
| 66 | focus | Hold17 jug | - | OK | - | 7152 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.806}` |
| 67 | escape | - | - | OK | - | 152 | `{}` |
| 68 | orbit | - | - | OK | - | 642 | `{"camera":[1.877,2.95,-1.404]}` |
| 69 | focus | Hold14 foot | - | OK | - | 9892 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":0.997}` |
| 70 | select | Hold14 foot | - | OK | - | 156 | `{"attempt":0}` |
| 71 | move-click:right | Hold14 foot | - | OK | - | 852 | `{"status":"applied","requested":4,"applied":4,"movedMm":40,"results":["applied"]}` |
| 72 | move-click:down | Hold14 foot | - | OK | - | 385 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 73 | move-click:down (verso il pavimento (8 cm sopra y=0)) | Hold14 foot | PLACCA-BASSA | OK | - | 1545 | `{"status":"applied","requested":12,"applied":12,"movedMm":120,"results":["applied"]}` |
| 74 | rotate-click:clockwise | Hold14 foot | - | OK | - | 874 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":-5}` |
| 75 | focus | Hold1 jug | - | OK | - | 6356 | `{"screen":[948.8,487.8],"viewAngleDeg":0.2,"distance":1.488}` |
| 76 | move-click:right | Hold1 jug | - | OK | - | 828 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 77 | move-click:up | Hold1 jug | - | OK | - | 393 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 78 | move-drag-arrow:left | Hold1 jug | - | OK | - | 945 | `{"status":"committed","message":"Spostamento applicato.","pixels":90,"previewActive":true,"shadowVisible":true,"movedMm":124.65}` |
| 79 | move-drag-free | Hold1 jug | - | OK | - | 1027 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":180.26}` |
| 80 | focus | Hold7 macro | - | OK | - | 6552 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":2}` |
| 81 | select | Hold7 macro | - | OK | - | 173 | `{"attempt":0}` |
| 82 | rotate-click:counterclockwise | Hold7 macro | - | OK | - | 1364 | `{"status":"applied","requested":8,"applied":8,"twistDeltaDeg":8}` |
| 83 | rotate-drag | Hold7 macro | - | OK | - | 1169 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":45,"previewDeg":-45,"twistDeltaDeg":-45}` |
| 84 | move-click:left | Hold7 macro | - | OK | - | 944 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 85 | focus | Hold9 rail | - | OK | - | 4620 | `{"screen":[951.4,487.8],"viewAngleDeg":0.1,"distance":1.599}` |
| 86 | rotate-drag | Hold9 rail | - | OK | - | 1272 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-30,"previewDeg":29.999999999999996,"twistDeltaDeg":30}` |
| 87 | move-click:up (listello verso il bordo alto della parete) | Hold9 rail | PLACCA-ALTA | KO | no-surface | 1663 | `{"status":"blocked","message":"Limite della superficie raggiunto.","requested":15,"applied":11,"movedMm":110,"results":["applied","blocked:no-surface"],"pose...` |
| 88 | aim | - | - | OK | - | 9938 | `{"screen":[950.8,487.9],"viewAngleDeg":0.1,"distance":2.6}` |
| 89 | move-click:right (click verso lo spigolo: arresto atteso al bordo) | Hold4 pinch | PLACCA-BASSA | KO | normal-limit | 2176 | `{"status":"blocked","message":"Cambio di inclinazione raggiunto.","requested":25,"applied":16,"movedMm":160,"results":["applied","blocked:normal-limit"],"pos...` |
| 90 | move-drag-free (drag libero attraverso lo spigolo placca→verticale) | Hold4 pinch | VERT-BASSO | OK | - | 1130 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":221,"positionErrorMm":0,"normalErrorDeg":0}` |
| 91 | move-drag-free (drag libero con rilascio esattamente SULLO spigolo) | Hold4 pinch | VERT-BASSO | OK | - | 1137 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":1622.14,"positionErrorMm":1524,"normalErrorDeg":25.36}` |
| 92 | rotate-drag | Hold4 pinch | - | OK | - | 1767 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":90,"previewDeg":-90,"twistDeltaDeg":-90}` |
| 93 | aim | - | - | KO | target-occluded | 9709 | `{"viewAngleDeg":16,"distance":2.599,"inView":true,"occluded":true}` |
| 94 | move-drag-free (drag libero pannello→volume (PIR/1)) | Hold2 crimp | PIR/1 | OK | - | 5528 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":1312.67,"positionErrorMm":0,"normalErrorDeg":0}` |
| 95 | move-click:up (click sul volume fino al bordo della faccia) | Hold2 crimp | PIR/1 | OK | - | 3656 | `{"status":"applied","requested":30,"applied":30,"movedMm":300,"results":["applied"]}` |
| 96 | aim | - | - | KO | target-occluded | 13116 | `{"viewAngleDeg":28.7,"distance":3.002,"inView":true,"occluded":true}` |
| 97 | move-drag-free (drag libero volume→pannello) | Hold11 horn | VERT-BASSO | OK | - | 1379 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":546.91,"positionErrorMm":0,"normalErrorDeg":0}` |
| 98 | focus | Hold6 foot | - | OK | - | 8100 | `{"screen":[950,488.1],"viewAngleDeg":0.2,"distance":1.4}` |
| 99 | aim | - | - | OK | - | 4629 | `{"screen":[951.2,487.9],"viewAngleDeg":0.1,"distance":2.003}` |
| 100 | move-drag-free (drag di un piede SOPRA la jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | target-offscreen | 3797 | `{}` |
| 101 | detach | Hold6 foot | - | OK | - | 173 | `{"status":"applied","message":"Presa sganciata."}` |
| 102 | attach (aggancio SOPRA la jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 5401 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.3357,1.091,-0.1924],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraD...` |
| 103 | attach (riaggancio accanto alla jug (separata)) | Hold6 foot | PLACCA-BASSA | OK | - | 4450 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.2385,1.091,-0.1924],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":1.999,"shad...` |
| 104 | move-click:left (click verso la jug vicina: arresto atteso al contatto) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1129 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":8,"applied":1,"movedMm":15.2,"results":["applied","blocked:ho...` |
| 105 | move-click:right (separazione a click) | Hold6 foot | - | OK | - | 762 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 106 | detach | Hold15 foot | - | OK | - | 308 | `{"status":"applied","message":"Presa sganciata."}` |
| 107 | attach (piede sul "tetto" orizzontale del prisma (normale verso l'alto)) | Hold15 foot | PRI/3 | OK | - | 11483 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2947,1.7,-0.8837],"faceId":"PRI/3","viewAngleDeg":11.5,"cameraDistance":1.801,"shadowVisible...` |
| 108 | detach | Hold18 foot | - | OK | - | 400 | `{"status":"applied","message":"Presa sganciata."}` |
| 109 | attach (riaggancio su TRI/2 (faccia inferiore sinistra)) | Hold18 foot | TRI/2 | OK | - | 10512 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.2802,3.0244,-0.366],"faceId":"TRI/2","viewAngleDeg":0,"cameraDistance":1.801,"shadowVisible...` |
| 110 | remove | Hold16 crimp | - | OK | - | 512 | `{"feedback":"Hold16 riportata nel catalogo."}` |
| 111 | use | Hold16 crimp | - | OK | - | 498 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 112 | attach (riuso: tacca sotto il prisma (faccia inferiore, normale verso il basso)) | Hold16 crimp | PRI/2 | OK | - | 9309 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2497,0.6,-0.8301],"faceId":"PRI/2","viewAngleDeg":11.5,"cameraDistance":1.801,"shadowVisible...` |
| 113 | use (secondo esemplare dello stesso modello (Hold1 gia in scena)) | Hold1 jug | - | KO | not-in-catalog | 17 | `{"feedback":"Presa agganciata."}` |
| 114 | details | Hold14 foot | - | OK | - | 11765 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\scre...` |
| 115 | details | Hold7 macro | - | OK | - | 7268 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\scre...` |
| 116 | detach | Hold20 sloper | - | OK | - | 12739 | `{"status":"applied","message":"Presa sganciata."}` |
| 117 | select | Hold20 sloper | - | OK | - | 19 | `{"already":true}` |
| 118 | menu:Aggancia | - | - | OK | - | 166 | `{"mode":"attach-targeting"}` |
| 119 | escape | - | - | OK | - | 176 | `{}` |
| 120 | attach (riaggancio dopo Escape) | Hold20 sloper | VERT-ALTO | OK | - | 3211 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2436,3.74,-0.7667],"faceId":"VERT-ALTO","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVisib...` |
| 121 | focus | Hold17 jug | - | OK | - | 3712 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":1.5}` |
| 122 | move-click:left | Hold17 jug | - | OK | - | 614 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 123 | escape | - | - | OK | - | 144 | `{}` |
| 124 | focus | Hold14 foot | - | OK | - | 13715 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.195}` |
| 125 | select | Hold14 foot | - | OK | - | 171 | `{"attempt":0}` |
| 126 | zoom | - | - | OK | - | 689 | `{"camera":[-0.491,0.201,0.392]}` |
| 127 | pan | - | - | OK | - | 437 | `{}` |
| 128 | escape | - | - | OK | - | 173 | `{}` |
| 129 | aim | - | - | KO | target-occluded | 15714 | `{"viewAngleDeg":20.5,"distance":6.381,"inView":true,"occluded":true}` |
| 130 | generate-image | - | - | OK | - | 2599 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\screenshot...` |
| 131 | aim | - | - | OK | - | 7942 | `{"screen":[951.1,487.8],"viewAngleDeg":0.1,"distance":5.496}` |
| 132 | generate-image | - | - | OK | - | 1947 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\screenshot...` |

## Errori console / rete

Nessuno.

## Screenshot

- [screenshots/01-parete-caricata.png](screenshots/01-parete-caricata.png) — Parete appena caricata (vista iniziale)
- [screenshots/02-via-a-partenza.png](screenshots/02-via-a-partenza.png) — Via A: partenza e piedi sulla placca bassa
- [screenshots/03-via-a-piramide.png](screenshots/03-via-a-piramide.png) — Via A: prese sulla piramide PIR
- [screenshots/04-via-a-macro.png](screenshots/04-via-a-macro.png) — Via A: macro sulla placca alta (popup con presa grande)
- [screenshots/05-ko1-aim-x.png](screenshots/05-ko1-aim-x.png) — KO #23 aim  : target-occluded
- [screenshots/06-via-a-insieme.png](screenshots/06-via-a-insieme.png) — Via A completata: vista d'insieme
- [screenshots/07-via-b-spigolo.png](screenshots/07-via-b-spigolo.png) — Via B: prese ai due lati dello spigolo
- [screenshots/08-via-b-prisma.png](screenshots/08-via-b-prisma.png) — Via B: horn e dual sul prisma PRI
- [screenshots/09-via-b-tri.png](screenshots/09-via-b-tri.png) — Via B: prese sulla piramide triangolare TRI
- [screenshots/10-ko2-aim-x.png](screenshots/10-ko2-aim-x.png) — KO #45 aim  : target-occluded
- [screenshots/11-vie-complete.png](screenshots/11-vie-complete.png) — Due vie complete: vista frontale d'insieme
- [screenshots/12-vista-destra.png](screenshots/12-vista-destra.png) — Vista frontale al pannello verticale (lato destro dello spigolo)
- [screenshots/13-vista-spigolo-da-destra.png](screenshots/13-vista-spigolo-da-destra.png) — Orbit di 60 gradi: profilo dello spigolo e dei volumi
- [screenshots/14-fronte-Hold6.png](screenshots/14-fronte-Hold6.png) — Hold6 (foot) di fronte da 0.7 m
- [screenshots/15-profilo-Hold6.png](screenshots/15-profilo-Hold6.png) — Hold6 (foot) di profilo (orbit 75/0)
- [screenshots/16-fronte-Hold10.png](screenshots/16-fronte-Hold10.png) — Hold10 (flat) di fronte da 0.7 m
- [screenshots/17-profilo-Hold10.png](screenshots/17-profilo-Hold10.png) — Hold10 (flat) di profilo (orbit -75/0)
- [screenshots/18-fronte-Hold3.png](screenshots/18-fronte-Hold3.png) — Hold3 (sloper) di fronte da 0.8 m
- [screenshots/19-profilo-Hold3.png](screenshots/19-profilo-Hold3.png) — Hold3 (sloper) di profilo (orbit 80/0)
- [screenshots/20-fronte-Hold7.png](screenshots/20-fronte-Hold7.png) — Hold7 (macro) di fronte da 1.3 m
- [screenshots/21-profilo-Hold7.png](screenshots/21-profilo-Hold7.png) — Hold7 (macro) di profilo (orbit 80/0)
- [screenshots/22-fronte-Hold11.png](screenshots/22-fronte-Hold11.png) — Hold11 (horn) di fronte da 0.8 m
- [screenshots/23-profilo-Hold11.png](screenshots/23-profilo-Hold11.png) — Hold11 (horn) di profilo (orbit 75/0)
- [screenshots/24-fronte-Hold12.png](screenshots/24-fronte-Hold12.png) — Hold12 (dual) di fronte da 0.8 m
- [screenshots/25-profilo-Hold12.png](screenshots/25-profilo-Hold12.png) — Hold12 (dual) di profilo (orbit -75/0)
- [screenshots/26-fronte-Hold17.png](screenshots/26-fronte-Hold17.png) — Hold17 (jug) di fronte da 0.8 m
- [screenshots/27-profilo-Hold17.png](screenshots/27-profilo-Hold17.png) — Hold17 (jug) di profilo (orbit 80/0)
- [screenshots/28-popup-piede.png](screenshots/28-popup-piede.png) — Popup su piede piccolo (Hold14) da 1 m
- [screenshots/29-frecce-piede.png](screenshots/29-frecce-piede.png) — Frecce Sposta su piede piccolo
- [screenshots/30-ruota-piede.png](screenshots/30-ruota-piede.png) — Maniglie Ruota su piede piccolo
- [screenshots/31-sposta-jug.png](screenshots/31-sposta-jug.png) — Hold1 dopo click, drag freccia e drag libero
- [screenshots/32-popup-macro.png](screenshots/32-popup-macro.png) — Popup su macro (Hold7) da 2 m
- [screenshots/33-ruota-macro.png](screenshots/33-ruota-macro.png) — Macro ruotato (click + drag)
- [screenshots/34-frecce-macro.png](screenshots/34-frecce-macro.png) — Frecce Sposta sul macro
- [screenshots/35-ko3-move-click_up-Hold9.png](screenshots/35-ko3-move-click_up-Hold9.png) — KO #87 move-click:up Hold9 listello verso il bordo alto della parete: no-surface
- [screenshots/36-listello-bordo-alto.png](screenshots/36-listello-bordo-alto.png) — Listello spinto verso il bordo alto
- [screenshots/37-spigolo-prima.png](screenshots/37-spigolo-prima.png) — Spigolo inquadrato in asse prima degli spostamenti
- [screenshots/38-ko4-move-click_right-Hold4.png](screenshots/38-ko4-move-click_right-Hold4.png) — KO #89 move-click:right Hold4 click verso lo spigolo: arresto atteso al bordo: normal-limit (rifiuto atteso)
- [screenshots/39-spigolo-click.png](screenshots/39-spigolo-click.png) — Hold4 dopo i click verso lo spigolo
- [screenshots/40-spigolo-drag.png](screenshots/40-spigolo-drag.png) — Hold4 trascinata oltre lo spigolo
- [screenshots/41-spigolo-rilascio-sul-filo.png](screenshots/41-spigolo-rilascio-sul-filo.png) — Hold4 rilasciata sul filo dello spigolo
- [screenshots/42-ko5-aim-x.png](screenshots/42-ko5-aim-x.png) — KO #93 aim  : target-occluded
- [screenshots/43-drag-pannello-volume.png](screenshots/43-drag-pannello-volume.png) — Hold2 trascinata dalla placca alla faccia destra della piramide
- [screenshots/44-click-bordo-volume.png](screenshots/44-click-bordo-volume.png) — Hold2 dopo i click verso il bordo della faccia del volume
- [screenshots/45-ko6-aim-x.png](screenshots/45-ko6-aim-x.png) — KO #96 aim  : target-occluded
- [screenshots/46-drag-volume-pannello.png](screenshots/46-drag-volume-pannello.png) — Horn trascinato dal prisma al pannello verticale
- [screenshots/47-ko7-move-drag-free-Hold6.png](screenshots/47-ko7-move-drag-free-Hold6.png) — KO #100 move-drag-free Hold6 drag di un piede SOPRA la jug: rifiuto atteso: target-offscreen (rifiuto atteso)
- [screenshots/48-sovrapposte-drag.png](screenshots/48-sovrapposte-drag.png) — Tentativo di sovrapporre Hold6 a Hold1 con drag
- [screenshots/49-dopo-sgancia.png](screenshots/49-dopo-sgancia.png) — Hold6 sganciata: presa libera davanti alla parete
- [screenshots/50-ko8-attach-Hold6.png](screenshots/50-ko8-attach-Hold6.png) — KO #102 attach Hold6 aggancio SOPRA la jug: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/51-sovrapposte-aggancio.png](screenshots/51-sovrapposte-aggancio.png) — Tentativo di agganciare Hold6 sopra Hold1
- [screenshots/52-ko9-move-click_left-Hold6.png](screenshots/52-ko9-move-click_left-Hold6.png) — KO #104 move-click:left Hold6 click verso la jug vicina: arresto atteso al contatto: hold-collision (rifiuto atteso)
- [screenshots/53-vicine-click.png](screenshots/53-vicine-click.png) — Hold6 avvicinata a click fino al contatto con Hold1
- [screenshots/54-vicine-separate.png](screenshots/54-vicine-separate.png) — Hold6 e Hold1 separate
- [screenshots/55-piede-tetto-prisma.png](screenshots/55-piede-tetto-prisma.png) — Tentativo: piede sulla faccia superiore orizzontale del prisma
- [screenshots/56-dopo-rimuovi.png](screenshots/56-dopo-rimuovi.png) — Hold16 rimossa: torna nel catalogo
- [screenshots/57-riuso-sotto-prisma.png](screenshots/57-riuso-sotto-prisma.png) — Tentativo: tacca sulla faccia inferiore del prisma
- [screenshots/58-ko10-use-Hold1.png](screenshots/58-ko10-use-Hold1.png) — KO #113 use Hold1 secondo esemplare dello stesso modello (Hold1 gia in scena): not-in-catalog (rifiuto atteso)
- [screenshots/61-aggancio-in-corso.png](screenshots/61-aggancio-in-corso.png) — Modalita aggancio attiva (shadow) prima di Escape
- [screenshots/62-zoom-massimo-piede.png](screenshots/62-zoom-massimo-piede.png) — Zoom massimo su piede piccolo con popup
- [screenshots/63-ko11-aim-x.png](screenshots/63-ko11-aim-x.png) — KO #129 aim  : target-occluded
- [screenshots/64-finale-fronte.png](screenshots/64-finale-fronte.png) — Stato finale: vista frontale
- [screenshots/guida-fronte.jpg](screenshots/guida-fronte.jpg) — JPG esportato: vista frontale
- [screenshots/65-finale-destra.png](screenshots/65-finale-destra.png) — Stato finale: vista dal lato destro
- [screenshots/guida-destra.jpg](screenshots/guida-destra.jpg) — JPG esportato: vista lato destro
