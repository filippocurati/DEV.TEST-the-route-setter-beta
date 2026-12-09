# Report scenario: wall-1-placca-spigolo: due vie su placca, spigolo e volumi

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-1-placca-spigolo`
- Eseguito: 2026-12-09T14:19:54.071Z → 2026-12-09T14:27:25.954Z
- Azioni: 135/147 riuscite; errori console/rete: 0
- Parete: 15 facce, 63 triangoli, dimensioni 3.53 × 3.90 × 1.52 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| use | 21/22 (95%) | not-in-catalog×1 |
| attach | 27/29 (93%) | hold-collision×2 |
| escape | 11/11 (100%) | - |
| aim | 14/14 (100%) | - |
| select | 5/5 (100%) | - |
| orbit | 1/1 (100%) | - |
| focus | 12/12 (100%) | - |
| move-click | 10/16 (63%) | no-surface×2, normal-limit×1, hold-collision×3 |
| rotate-click | 3/3 (100%) | - |
| move-drag-arrow | 1/1 (100%) | - |
| move-drag-free | 12/15 (80%) | hold-collision×3 |
| rotate-drag | 3/3 (100%) | - |
| detach | 6/6 (100%) | - |
| remove | 1/1 (100%) | - |
| details | 2/2 (100%) | - |
| menu | 1/1 (100%) | - |
| zoom | 1/1 (100%) | - |
| pan | 1/1 (100%) | - |
| generate-image | 2/2 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 26/35 (74%) | no-surface×1, hold-collision×8 |
| jug | 12/13 (92%) | not-in-catalog×1 |
| flat | 2/2 (100%) | - |
| sloper | 6/6 (100%) | - |
| crimp | 9/9 (100%) | - |
| pocket | 2/2 (100%) | - |
| macro | 6/6 (100%) | - |
| rail | 4/5 (80%) | no-surface×1 |
| pinch | 10/11 (91%) | normal-limit×1 |
| horn | 3/3 (100%) | - |
| dual | 2/2 (100%) | - |
| blob | 2/2 (100%) | - |
| duotex | 2/2 (100%) | - |

### Aggancio per tipo di presa

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 9/11 (82%) | hold-collision×2 |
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
| panel PLACCA-BASSA | 13/23 (57%) | no-surface×1, normal-limit×1, hold-collision×8 |
| volume-face PIR | 5/5 (100%) | - |
| panel PLACCA-ALTA | 3/4 (75%) | no-surface×1 |
| panel VERT-BASSO | 9/9 (100%) | - |
| volume-face PRI | 4/4 (100%) | - |
| volume-face TRI | 3/3 (100%) | - |
| panel VERT-ALTO | 3/3 (100%) | - |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| no-surface | 0/2 (0%) | no-surface×2 |
| normal-limit | 0/1 (0%) | normal-limit×1 |
| hold-collision | 0/8 (0%) | hold-collision×8 |
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |

## Difetti / limiti dell'applicazione

1. **Sovrapposizione accettata con drag sullo stesso pixel**
   - Repro: Hold6 (foot) trascinata DENTRO Hold1 (jug): contatti Hold6 [-1.647458438039372,0.9199999799256535,-0.1622207527142736] / Hold1 [-1.647458438039372,0.9199999799256535,-0.1622207527142736]; lastActionResult {"status":"committed","message":"Spostamento applicato."}; lastPoseDiagnostic {"position":[-1.647458438039372,0.9199999799256535,-0.1622207527142736],"rotation":[-0.0871557373397171,0,0,0.9961946985648791],"blocker":null,"penetrationMeters":0,"colliderHandle":1.5e-323,"uncertain":false,"toleranceMeters":0.001}

## Note

- Avvio stack (backend + collider di 20 prese + Vite): 2627 ms. Collider Ready: 20/20.
- Tolleranze attive (mm): {"wall":5,"holds":1}; parete nel browser: 63 triangoli; apertura pagina fino a "Parete pronta": 1311 ms.
- Overlay [piede Hold14, popup in idle]: pulsanti 6, maniglie nessuna; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Overlay [piede Hold14, modalita Sposta]: pulsanti 6, maniglie up/left/right/down; sovrapposizioni: freccia up copre il 43% di "detach"; freccia up copre il 8% di "rotate"; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Dopo i click verso il pavimento: Hold14 (foot, 0.0277×0.027×0.0102 m) attached, contatto -0.492, 0.000, -0.000, normale 0.00, 0.17, 0.98.
- Overlay [piede Hold14, modalita Ruota]: pulsanti 6, maniglie counterclockwise/clockwise; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Overlay [macro Hold7, modalita Ruota]: pulsanti 6, maniglie counterclockwise/clockwise; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Overlay [macro Hold7, modalita Sposta]: pulsanti 6, maniglie up/left/right/down; sovrapposizioni: freccia up copre il 43% di "detach"; freccia up copre il 8% di "rotate"; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Bordo alto della placca a y=3.9: Hold9 (rail, 0.4831×0.0589×0.0447 m) attached, contatto -0.589, 3.898, -0.517, normale 0.00, 0.07, 1.00.
- Dopo i click verso lo spigolo (filo a x=0.572 alla stessa quota circa): Hold4 (pinch, 0.0773×0.2304×0.067 m) attached, contatto 0.568, 0.933, -0.164, normale 0.00, 0.17, 0.98.
- Overlay [pinza Hold4, modalita Sposta]: pulsanti 6, maniglie up/left/right/down; sovrapposizioni: freccia up copre il 43% di "detach"; freccia up copre il 8% di "rotate"; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Rilascio sul filo dello spigolo: Hold4 (pinch, 0.0773×0.2304×0.067 m) attached, contatto 0.504, 0.460, -0.081, normale 0.00, 0.17, 0.98.
- Rilascio sull'angolo libero (pavimento y=0): Hold19 (pinch, 0.0631×0.2637×0.0551 m) attached, contatto 1.647, 0.018, -1.444, normale 0.77, 0.00, 0.64.
- Dopo i click verso il bordo della faccia PIR/1: Hold2 (crimp, 0.1147×0.0556×0.0572 m) attached, contatto -0.479, 1.770, -0.276, normale 0.54, 0.29, 0.79.
- Aggancio sul bordo sinistro (bordo a x=-1.764): Hold15 (foot, 0.0323×0.0315×0.0102 m) attached, contatto -1.757, 0.690, -0.122, normale 0.00, 0.17, 0.98.
- Escape durante Aggancia: Hold20 resta detached, modalita idle, selezione null.
- Escape in modalita Sposta: Hold17 conserva lo spostamento gia applicato (20.0 mm).
- Zoom massimo richiesto 0.15 m su Hold14: distanza camera-target ottenuta 0.195 m (dimensione massima parete 3.90 m).
- Stato finale: 20 prese in scena, 20 agganciate; libere: nessuna.
- Durata totale (stack + scenario): 452 s.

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
| 1 | open | - | - | OK | - | 1311 | `{"triMeshTriangles":63,"wallCenter":[0,1.95,-0.694],"wallMaxDimension":3.9,"catalogCount":20}` |
| 2 | use | Hold6 foot | - | OK | - | 750 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 3 | attach (piede in basso a 12 cm dal pavimento) | Hold6 foot | PLACCA-BASSA | OK | - | 7876 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4539,0.115,-0.0203],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadow...` |
| 4 | use | Hold14 foot | - | OK | - | 463 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 5 | attach (piede basso) | Hold14 foot | PLACCA-BASSA | OK | - | 7642 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.5318,0.276,-0.0487],"faceId":"PLACCA-BASSA","viewAngleDeg":0.2,"cameraDistance":2.2,"shadow...` |
| 6 | use | Hold1 jug | - | OK | - | 440 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 7 | attach (partenza (jug)) | Hold1 jug | PLACCA-BASSA | OK | - | 6083 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4128,0.966,-0.1703],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.203,"shad...` |
| 8 | use | Hold10 flat | - | OK | - | 457 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 9 | attach (flat sulla faccia sinistra della piramide) | Hold10 flat | PIR/3 | OK | - | 4924 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.0761,1.2661,-0.1319],"faceId":"PIR/3","viewAngleDeg":0.1,"cameraDistance":2.197,"shadowVisi...` |
| 10 | use | Hold3 sloper | - | OK | - | 414 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 11 | attach (sloper sulla faccia alta della piramide) | Hold3 sloper | PIR/2 | OK | - | 7324 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.7983,1.6147,-0.1933],"faceId":"PIR/2","viewAngleDeg":0.3,"cameraDistance":2.198,"shadowVisi...` |
| 12 | use | Hold15 foot | - | OK | - | 386 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 13 | attach (piede sulla faccia bassa (strapiombante) della piramide) | Hold15 foot | PIR/0 | OK | - | 5600 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.7222,0.9925,-0.0836],"faceId":"PIR/0","viewAngleDeg":0,"cameraDistance":2.32,"shadowVisible...` |
| 14 | use | Hold2 crimp | - | OK | - | 394 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 15 | attach (tacca vicino al cambio di pendenza e al bordo sinistro) | Hold2 crimp | PLACCA-BASSA | OK | - | 5820 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.5136,2.07,-0.365],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.203,"shadow...` |
| 16 | use | Hold5 pocket | - | OK | - | 407 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 17 | attach (buco sopra il cambio di pendenza) | Hold5 pocket | PLACCA-ALTA | OK | - | 5135 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.1902,2.7,-0.4335],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVis...` |
| 18 | use | Hold7 macro | - | OK | - | 451 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 19 | attach (macro sulla placca alta) | Hold7 macro | PLACCA-ALTA | OK | - | 4256 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.0863,3.292,-0.4749],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":3,"shadowVis...` |
| 20 | use | Hold9 rail | - | OK | - | 401 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 21 | attach (listello di uscita a ~11 cm dal bordo alto) | Hold9 rail | PLACCA-ALTA | OK | - | 5695 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.5893,3.788,-0.5096],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowV...` |
| 22 | escape | - | - | OK | - | 163 | `{}` |
| 23 | aim (inquadratura complessiva) | - | - | OK | - | 7374 | `{"screen":[951.4,487.8],"viewAngleDeg":0.1,"distance":6.502}` |
| 24 | use | Hold18 foot | - | OK | - | 449 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 25 | attach (piede basso sul verticale, vicino allo spigolo) | Hold18 foot | VERT-BASSO | OK | - | 5323 | `{"status":"applied","message":"Presa agganciata.","requested":[0.6033,0.161,-0.1996],"faceId":"VERT-BASSO","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVis...` |
| 26 | use | Hold4 pinch | - | OK | - | 406 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 27 | attach (pinza sulla placca a ~16 cm dallo spigolo) | Hold4 pinch | PLACCA-BASSA | OK | - | 5253 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4083,0.92,-0.1622],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVi...` |
| 28 | use | Hold19 pinch | - | OK | - | 1090 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 29 | attach (pinza sul verticale a ~12 cm dallo spigolo) | Hold19 pinch | VERT-BASSO | OK | - | 4643 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7315,1.38,-0.3524],"faceId":"VERT-BASSO","viewAngleDeg":0.1,"cameraDistance":2.313,"shadowVi...` |
| 30 | use | Hold11 horn | - | OK | - | 442 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 31 | attach (horn sulla faccia destra del prisma (faccia laterale, normale quasi a 90 gradi dal fronte)) | Hold11 horn | PRI/0 | OK | - | 5295 | `{"status":"applied","message":"Presa agganciata.","requested":[1.4435,1.04,-0.9677],"faceId":"PRI/0","viewAngleDeg":0.1,"cameraDistance":2.197,"shadowVisible...` |
| 32 | use | Hold12 dual | - | OK | - | 447 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 33 | attach (dual sulla faccia sinistra del prisma) | Hold12 dual | PRI/1 | OK | - | 3374 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2186,1.15,-0.6996],"faceId":"PRI/1","viewAngleDeg":0,"cameraDistance":2.205,"shadowVisible":...` |
| 34 | use | Hold8 blob | - | OK | - | 427 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 35 | attach (blob in alto a destra del verticale basso) | Hold8 blob | VERT-BASSO | OK | - | 6188 | `{"status":"applied","message":"Presa agganciata.","requested":[1.4899,1.978,-1.2563],"faceId":"VERT-BASSO","viewAngleDeg":0,"cameraDistance":2.2,"shadowVisib...` |
| 36 | use | Hold13 duotex | - | OK | - | 397 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 37 | attach (duotex sulla faccia superiore (molto appoggiata) della piramide triangolare) | Hold13 duotex | TRI/1 | OK | - | 11456 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.0637,3.2489,-0.3817],"faceId":"TRI/1","viewAngleDeg":0,"cameraDistance":2.196,"shadowVisibl...` |
| 38 | use | Hold16 crimp | - | OK | - | 414 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 39 | attach (tacca sulla faccia inferiore destra (strapiombante) di TRI) | Hold16 crimp | TRI/0 | OK | - | 6074 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0229,2.9496,-0.3608],"faceId":"TRI/0","viewAngleDeg":0.1,"cameraDistance":2.197,"shadowVisib...` |
| 40 | use | Hold17 jug | - | OK | - | 401 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 41 | attach (jug sul leggero strapiombo) | Hold17 jug | VERT-ALTO | OK | - | 5342 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2627,3.02,-0.8875],"faceId":"VERT-ALTO","viewAngleDeg":0.2,"cameraDistance":2.195,"shadowVis...` |
| 42 | use | Hold20 sloper | - | OK | - | 399 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 43 | attach (sloper di uscita a ~13 cm dal bordo alto) | Hold20 sloper | VERT-ALTO | OK | - | 5083 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2481,3.772,-0.7678],"faceId":"VERT-ALTO","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVisi...` |
| 44 | escape | - | - | OK | - | 174 | `{}` |
| 45 | aim (inquadratura complessiva) | - | - | OK | - | 6574 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":6.5}` |
| 46 | select (selezione di un piede di 3 cm dalla vista d'insieme (6.5 m)) | Hold18 foot | - | OK | - | 154 | `{"attempt":0}` |
| 47 | escape | - | - | OK | - | 138 | `{}` |
| 48 | aim | - | - | OK | - | 3517 | `{"screen":[951.4,487.7],"viewAngleDeg":0.1,"distance":4.996}` |
| 49 | orbit | - | - | OK | - | 686 | `{"camera":[0.763,1.373,4.023]}` |
| 50 | focus | Hold6 foot | - | OK | - | 8576 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.7}` |
| 51 | escape | - | - | OK | - | 151 | `{}` |
| 52 | aim (profilo Hold6) | - | - | OK | - | 657 | `{"screen":[946.3,486.8],"viewAngleDeg":0.3,"distance":0.699}` |
| 53 | focus | Hold10 flat | - | OK | - | 5725 | `{"screen":[956.1,487.6],"viewAngleDeg":0.2,"distance":0.707}` |
| 54 | escape | - | - | OK | - | 158 | `{}` |
| 55 | aim (profilo Hold10) | - | - | OK | - | 716 | `{"screen":[957.5,487.7],"viewAngleDeg":0.3,"distance":0.698}` |
| 56 | focus | Hold7 macro | - | OK | - | 6926 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":1.2}` |
| 57 | escape | - | - | OK | - | 118 | `{}` |
| 58 | aim (profilo Hold7) | - | - | OK | - | 686 | `{"screen":[948.8,487.5],"viewAngleDeg":0.1,"distance":1.199}` |
| 59 | focus | Hold11 horn | - | OK | - | 6334 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.8}` |
| 60 | escape | - | - | OK | - | 179 | `{}` |
| 61 | aim (profilo Hold11) | - | - | OK | - | 1524 | `{"screen":[952.4,487.7],"viewAngleDeg":0.1,"distance":0.801}` |
| 62 | focus | Hold13 duotex | - | OK | - | 24780 | `{"screen":[952,488.1],"viewAngleDeg":0,"distance":0.803}` |
| 63 | escape | - | - | OK | - | 166 | `{}` |
| 64 | aim (profilo Hold13) | - | - | OK | - | 3181 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.8}` |
| 65 | focus | Hold14 foot | - | OK | - | 10035 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":1}` |
| 66 | select | Hold14 foot | - | OK | - | 162 | `{"attempt":0}` |
| 67 | move-click:right | Hold14 foot | - | OK | - | 597 | `{"status":"applied","requested":4,"applied":4,"movedMm":40,"results":["applied"]}` |
| 68 | move-click:down | Hold14 foot | - | OK | - | 373 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 69 | move-click:down (click verso il pavimento fino al bordo inferiore) | Hold14 foot | PLACCA-BASSA | KO | no-surface | 2845 | `{"status":"blocked","message":"Limite della superficie raggiunto.","requested":30,"applied":25,"movedMm":250,"results":["applied","blocked:no-surface"],"pose...` |
| 70 | move-click:up | Hold14 foot | - | OK | - | 1370 | `{"status":"applied","requested":12,"applied":12,"movedMm":120,"results":["applied"]}` |
| 71 | rotate-click:clockwise | Hold14 foot | - | OK | - | 761 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":-5}` |
| 72 | focus | Hold1 jug | - | OK | - | 5712 | `{"screen":[949,487.8],"viewAngleDeg":0.2,"distance":1.489}` |
| 73 | move-click:right | Hold1 jug | - | OK | - | 805 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 74 | move-click:up | Hold1 jug | - | OK | - | 356 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 75 | move-drag-arrow:left | Hold1 jug | - | OK | - | 911 | `{"status":"committed","message":"Spostamento applicato.","pixels":90,"previewActive":true,"shadowVisible":true,"movedMm":124.7}` |
| 76 | move-drag-free | Hold1 jug | - | OK | - | 946 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":180.32}` |
| 77 | focus | Hold7 macro | - | OK | - | 5103 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":2}` |
| 78 | select | Hold7 macro | - | OK | - | 133 | `{"attempt":0}` |
| 79 | rotate-click:counterclockwise | Hold7 macro | - | OK | - | 929 | `{"status":"applied","requested":8,"applied":8,"twistDeltaDeg":8}` |
| 80 | rotate-drag | Hold7 macro | - | OK | - | 926 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":45,"previewDeg":-45,"twistDeltaDeg":-45}` |
| 81 | move-click:left | Hold7 macro | - | OK | - | 811 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 82 | focus | Hold9 rail | - | OK | - | 3692 | `{"screen":[951.4,487.8],"viewAngleDeg":0.1,"distance":1.599}` |
| 83 | rotate-drag | Hold9 rail | - | OK | - | 960 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-30,"previewDeg":29.999999999999996,"twistDeltaDeg":30}` |
| 84 | move-click:up (listello a click verso il bordo alto della parete) | Hold9 rail | PLACCA-ALTA | KO | no-surface | 1393 | `{"status":"blocked","message":"Limite della superficie raggiunto.","requested":15,"applied":11,"movedMm":110,"results":["applied","blocked:no-surface"],"pose...` |
| 85 | move-click:down | Hold9 rail | - | OK | - | 1003 | `{"status":"applied","requested":9,"applied":9,"movedMm":90,"results":["applied"]}` |
| 86 | aim (inquadratura in asse con lo spigolo) | - | - | OK | - | 5654 | `{"screen":[948.6,488.3],"viewAngleDeg":0.2,"distance":2.523}` |
| 87 | move-click:right (click verso lo spigolo: arresto atteso al cambio di superficie) | Hold4 pinch | PLACCA-BASSA | KO | normal-limit | 2099 | `{"status":"blocked","message":"Cambio di inclinazione raggiunto.","requested":25,"applied":16,"movedMm":160,"results":["applied","blocked:normal-limit"],"pos...` |
| 88 | move-drag-free (drag libero attraverso lo spigolo placca→verticale) | Hold4 pinch | VERT-BASSO | OK | - | 1009 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":243.8,"positionErrorMm":0,"normalErrorDeg":0}` |
| 89 | move-drag-free (drag libero con rilascio esattamente SUL filo dello spigolo) | Hold4 pinch | VERT-BASSO | OK | - | 1005 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":406.82,"positionErrorMm":0,"normalErrorDeg":25.36}` |
| 90 | rotate-drag | Hold4 pinch | - | OK | - | 1538 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":90,"previewDeg":-90,"twistDeltaDeg":-90}` |
| 91 | move-drag-free (ritorno sul pannello verticale) | Hold4 pinch | VERT-BASSO | OK | - | 1269 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":375.41,"positionErrorMm":0,"normalErrorDeg":0}` |
| 92 | aim | - | - | OK | - | 5582 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":4.034}` |
| 93 | move-drag-free (drag libero sull'ANGOLO libero in basso a destra (a ~1.5 cm dai bordi)) | Hold19 pinch | VERT-BASSO | OK | - | 1302 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":1970.77,"positionErrorMm":0,"normalErrorDeg":0}` |
| 94 | move-drag-free (rientro dall'angolo) | Hold19 pinch | VERT-BASSO | OK | - | 1052 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":559.56,"positionErrorMm":0,"normalErrorDeg":0}` |
| 95 | aim | - | - | OK | - | 5469 | `{"screen":[951.1,487.9],"viewAngleDeg":0.1,"distance":2.8}` |
| 96 | move-drag-free (drag libero pannello→volume (PIR/1)) | Hold2 crimp | PIR/1 | OK | - | 1275 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":1312.67,"positionErrorMm":0,"normalErrorDeg":0}` |
| 97 | move-click:up (click sul volume fino al bordo della faccia: arresto atteso) | Hold2 crimp | PIR/1 | OK | - | 4699 | `{"status":"applied","requested":45,"applied":45,"movedMm":450,"results":["applied"]}` |
| 98 | aim | - | - | OK | - | 9306 | `{"screen":[956.9,487.7],"viewAngleDeg":0.2,"distance":3.001}` |
| 99 | move-drag-free (drag libero volume→pannello) | Hold11 horn | VERT-BASSO | OK | - | 1259 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":508.34,"positionErrorMm":0,"normalErrorDeg":0}` |
| 100 | detach | Hold6 foot | - | OK | - | 6586 | `{"status":"applied","message":"Presa sganciata."}` |
| 101 | attach (aggancio SOPRA la jug (1.5 cm dal suo centro): rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 3948 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.3207,1.091,-0.1924],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraD...` |
| 102 | attach (aggancio con punto di contatto COINCIDENTE con la jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 2739 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.3357,1.091,-0.1924],"faceId":"PLACCA-BASSA","viewAngleDeg":0,"cameraDis...` |
| 103 | attach (riaggancio accanto alla jug (separata)) | Hold6 foot | PLACCA-BASSA | OK | - | 3957 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.2135,1.091,-0.1924],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2,"shadowVi...` |
| 104 | move-drag-free (drag del piede SOPRA la jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1130 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"movedMm":0,"positionErrorMm":102.2,"normal...` |
| 105 | move-click:left (click verso la jug vicina: arresto atteso al contatto) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 467 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":8,"applied":3,"movedMm":39.36,"results":["applied","blocked:h...` |
| 106 | move-click:right (separazione a click) | Hold6 foot | - | OK | - | 690 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 107 | move-drag-free (jug trascinata su un punto libero T) | Hold1 jug | PLACCA-BASSA | OK | - | 1286 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":443.08,"positionErrorMm":0,"normalErrorDeg":0}` |
| 108 | move-drag-free (piede trascinato sullo stesso punto T (stesso pixel) occupato dalla jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1271 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"movedMm":0,"positionErrorMm":545.7,"normal...` |
| 109 | move-drag-free (jug trascinata su un punto libero T) | Hold1 jug | PLACCA-BASSA | OK | - | 1302 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":319.93,"positionErrorMm":0,"normalErrorDeg":0}` |
| 110 | move-drag-free (piede trascinato sullo stesso punto T (stesso pixel) occupato dalla jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1284 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"movedMm":0,"positionErrorMm":721.6,"normal...` |
| 111 | move-drag-free (jug trascinata su un punto libero T) | Hold1 jug | PLACCA-BASSA | OK | - | 1335 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":827.49,"positionErrorMm":0,"normalErrorDeg":0}` |
| 112 | move-drag-free (piede trascinato sullo stesso punto T (stesso pixel) occupato dalla jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | OK | - | 1247 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":486.66,"positionErrorMm":0,"normalErrorDeg":0}` |
| 113 | move-click:left (presa inglobata: click left) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 148 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":1,"applied":0,"movedMm":0,"results":["blocked:hold-collision"...` |
| 114 | move-click:right (presa inglobata: click right) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 136 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":1,"applied":0,"movedMm":0,"results":["blocked:hold-collision"...` |
| 115 | rotate-click:clockwise (presa inglobata: rotazione) | Hold6 foot | PLACCA-BASSA | OK | - | 274 | `{"status":"applied","requested":1,"applied":1,"twistDeltaDeg":-1}` |
| 116 | detach (recupero della presa inglobata con Sgancia (ancora selezionata)) | Hold6 foot | - | OK | - | 137 | `{"status":"applied","message":"Presa sganciata."}` |
| 117 | attach (piede riportato alla posizione di partenza) | Hold6 foot | PLACCA-BASSA | OK | - | 3513 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4539,0.115,-0.0203],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.016,"shad...` |
| 118 | detach | Hold15 foot | - | OK | - | 4795 | `{"status":"applied","message":"Presa sganciata."}` |
| 119 | attach (aggancio a ~7 mm dal bordo sinistro libero della placca) | Hold15 foot | PLACCA-BASSA | OK | - | 5578 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.7574,0.69,-0.1217],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":1.8,"shadowV...` |
| 120 | detach | Hold15 foot | - | OK | - | 146 | `{"status":"applied","message":"Presa sganciata."}` |
| 121 | attach (piede sul "tetto" orizzontale del prisma (normale verso l'alto)) | Hold15 foot | PRI/3 | OK | - | 7986 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2947,1.7,-0.8837],"faceId":"PRI/3","viewAngleDeg":11.5,"cameraDistance":1.81,"shadowVisible"...` |
| 122 | focus | Hold18 foot | - | OK | - | 5110 | `{"screen":[951,487.7],"viewAngleDeg":0.1,"distance":1.5}` |
| 123 | detach | Hold18 foot | - | OK | - | 282 | `{"status":"applied","message":"Presa sganciata."}` |
| 124 | attach (riaggancio su TRI/2 (faccia inferiore sinistra)) | Hold18 foot | TRI/2 | OK | - | 12830 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.2802,3.0244,-0.366],"faceId":"TRI/2","viewAngleDeg":0.1,"cameraDistance":1.799,"shadowVisib...` |
| 125 | remove | Hold16 crimp | - | OK | - | 494 | `{"feedback":"Hold16 riportata nel catalogo."}` |
| 126 | use | Hold16 crimp | - | OK | - | 415 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.95,1.6562]}` |
| 127 | attach (riuso: tacca sotto il prisma (faccia inferiore, normale verso il basso)) | Hold16 crimp | PRI/2 | OK | - | 8692 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2497,0.6,-0.8301],"faceId":"PRI/2","viewAngleDeg":11.5,"cameraDistance":1.801,"shadowVisible...` |
| 128 | use (secondo esemplare dello stesso modello (Hold1 gia in scena)) | Hold1 jug | - | KO | not-in-catalog | 15 | `{"feedback":"Presa agganciata."}` |
| 129 | details | Hold14 foot | - | OK | - | 11961 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\scre...` |
| 130 | details | Hold7 macro | - | OK | - | 6503 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\scre...` |
| 131 | detach | Hold20 sloper | - | OK | - | 10688 | `{"status":"applied","message":"Presa sganciata."}` |
| 132 | select | Hold20 sloper | - | OK | - | 12 | `{"already":true}` |
| 133 | menu:Aggancia | - | - | OK | - | 129 | `{"mode":"attach-targeting"}` |
| 134 | escape | - | - | OK | - | 116 | `{}` |
| 135 | attach (riaggancio dopo Escape) | Hold20 sloper | VERT-ALTO | OK | - | 2348 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2436,3.74,-0.7667],"faceId":"VERT-ALTO","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVisib...` |
| 136 | focus | Hold17 jug | - | OK | - | 3190 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":1.5}` |
| 137 | move-click:left | Hold17 jug | - | OK | - | 466 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 138 | escape | - | - | OK | - | 116 | `{}` |
| 139 | focus | Hold14 foot | - | OK | - | 11304 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.195}` |
| 140 | select | Hold14 foot | - | OK | - | 155 | `{"attempt":0}` |
| 141 | zoom | - | - | OK | - | 660 | `{"camera":[-0.491,0.192,0.394]}` |
| 142 | pan | - | - | OK | - | 379 | `{}` |
| 143 | escape | - | - | OK | - | 153 | `{}` |
| 144 | aim (inquadratura complessiva) | - | - | OK | - | 10100 | `{"screen":[951.5,487.7],"viewAngleDeg":0.1,"distance":6.5}` |
| 145 | generate-image | - | - | OK | - | 1473 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\screenshot...` |
| 146 | aim | - | - | OK | - | 3042 | `{"screen":[951.4,487.8],"viewAngleDeg":0.1,"distance":5.497}` |
| 147 | generate-image | - | - | OK | - | 970 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\screenshot...` |

## Errori console / rete

Nessuno.

## Screenshot

- [screenshots/01-parete-caricata.png](screenshots/01-parete-caricata.png) — Parete appena caricata (vista iniziale)
- [screenshots/02-via-a-partenza.png](screenshots/02-via-a-partenza.png) — Via A: partenza e piedi sulla placca bassa
- [screenshots/03-via-a-piramide.png](screenshots/03-via-a-piramide.png) — Via A: prese sulla piramide PIR
- [screenshots/04-via-a-macro.png](screenshots/04-via-a-macro.png) — Via A: macro appena agganciato (popup con presa grande)
- [screenshots/05-via-a-insieme.png](screenshots/05-via-a-insieme.png) — Via A completata: vista d'insieme
- [screenshots/06-via-b-spigolo.png](screenshots/06-via-b-spigolo.png) — Via B: prese ai due lati dello spigolo
- [screenshots/07-via-b-prisma.png](screenshots/07-via-b-prisma.png) — Via B: horn e dual sul prisma PRI
- [screenshots/08-via-b-tri.png](screenshots/08-via-b-tri.png) — Via B: prese sulla piramide triangolare TRI
- [screenshots/09-vie-complete.png](screenshots/09-vie-complete.png) — Due vie complete: vista frontale d'insieme
- [screenshots/10-selezione-piede-da-lontano.png](screenshots/10-selezione-piede-da-lontano.png) — Piede piccolo selezionato dalla vista d'insieme
- [screenshots/11-vista-destra.png](screenshots/11-vista-destra.png) — Camera in asse col pannello verticale (lato destro dello spigolo)
- [screenshots/12-vista-da-destra-radente.png](screenshots/12-vista-da-destra-radente.png) — Orbit di 55 gradi verso destra: faccia laterale del prisma
- [screenshots/13-fronte-Hold6.png](screenshots/13-fronte-Hold6.png) — Hold6 (foot) di fronte da 0.7 m
- [screenshots/14-profilo-Hold6.png](screenshots/14-profilo-Hold6.png) — Hold6 (foot) di profilo (camera a 80 gradi dalla normale)
- [screenshots/15-fronte-Hold10.png](screenshots/15-fronte-Hold10.png) — Hold10 (flat) di fronte da 0.7 m
- [screenshots/16-profilo-Hold10.png](screenshots/16-profilo-Hold10.png) — Hold10 (flat) di profilo (camera a 80 gradi dalla normale)
- [screenshots/17-fronte-Hold7.png](screenshots/17-fronte-Hold7.png) — Hold7 (macro) di fronte da 1.2 m
- [screenshots/18-profilo-Hold7.png](screenshots/18-profilo-Hold7.png) — Hold7 (macro) di profilo (camera a 80 gradi dalla normale)
- [screenshots/19-fronte-Hold11.png](screenshots/19-fronte-Hold11.png) — Hold11 (horn) di fronte da 0.8 m
- [screenshots/20-profilo-Hold11.png](screenshots/20-profilo-Hold11.png) — Hold11 (horn) di profilo (camera a 80 gradi dalla normale)
- [screenshots/21-fronte-Hold13.png](screenshots/21-fronte-Hold13.png) — Hold13 (duotex) di fronte da 0.8 m
- [screenshots/22-profilo-Hold13.png](screenshots/22-profilo-Hold13.png) — Hold13 (duotex) di profilo (camera a 80 gradi dalla normale)
- [screenshots/23-popup-piede.png](screenshots/23-popup-piede.png) — Popup su piede piccolo (Hold14) da 1 m
- [screenshots/24-frecce-piede.png](screenshots/24-frecce-piede.png) — Frecce Sposta su piede piccolo
- [screenshots/25-ko1-move-click_down-Hold14.png](screenshots/25-ko1-move-click_down-Hold14.png) — KO move-click:down Hold14 click verso il pavimento fino al bordo inferiore: no-surface (rifiuto atteso)
- [screenshots/26-ruota-piede.png](screenshots/26-ruota-piede.png) — Maniglie Ruota su piede piccolo
- [screenshots/27-sposta-jug.png](screenshots/27-sposta-jug.png) — Hold1 dopo click, drag freccia e drag libero
- [screenshots/28-popup-macro.png](screenshots/28-popup-macro.png) — Popup su macro (Hold7) da 2 m
- [screenshots/29-ruota-macro.png](screenshots/29-ruota-macro.png) — Macro ruotato (click + drag)
- [screenshots/30-frecce-macro.png](screenshots/30-frecce-macro.png) — Frecce Sposta sul macro
- [screenshots/31-ko2-move-click_up-Hold9.png](screenshots/31-ko2-move-click_up-Hold9.png) — KO move-click:up Hold9 listello a click verso il bordo alto della parete: no-surface (rifiuto atteso)
- [screenshots/32-listello-bordo-alto.png](screenshots/32-listello-bordo-alto.png) — Listello spinto a click fino al bordo alto: meta presa oltre il bordo
- [screenshots/33-spigolo-prima.png](screenshots/33-spigolo-prima.png) — Spigolo inquadrato in asse prima degli spostamenti
- [screenshots/34-ko3-move-click_right-Hold4.png](screenshots/34-ko3-move-click_right-Hold4.png) — KO move-click:right Hold4 click verso lo spigolo: arresto atteso al cambio di superficie: normal-limit (rifiuto atteso)
- [screenshots/35-spigolo-click.png](screenshots/35-spigolo-click.png) — Hold4 dopo i click verso lo spigolo: il centro arriva sul filo
- [screenshots/36-spigolo-drag.png](screenshots/36-spigolo-drag.png) — Hold4 trascinata oltre lo spigolo sul pannello verticale
- [screenshots/37-spigolo-rilascio-sul-filo.png](screenshots/37-spigolo-rilascio-sul-filo.png) — Hold4 rilasciata sul filo dello spigolo
- [screenshots/38-angolo-parete.png](screenshots/38-angolo-parete.png) — Pinza di 26 cm rilasciata sull'angolo del pannello: accettata o rifiutata?
- [screenshots/39-drag-pannello-volume.png](screenshots/39-drag-pannello-volume.png) — Hold2 trascinata dalla placca alla faccia destra della piramide
- [screenshots/40-click-bordo-volume.png](screenshots/40-click-bordo-volume.png) — Hold2 dopo i click verso lo spigolo fra due facce del volume
- [screenshots/41-drag-volume-pannello.png](screenshots/41-drag-volume-pannello.png) — Horn trascinato dal prisma al pannello verticale
- [screenshots/42-dopo-sgancia.png](screenshots/42-dopo-sgancia.png) — Hold6 sganciata: presa libera davanti alla parete
- [screenshots/43-ko4-attach-Hold6.png](screenshots/43-ko4-attach-Hold6.png) — KO attach Hold6 aggancio SOPRA la jug (1.5 cm dal suo centro): rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/44-sovrapposte-aggancio.png](screenshots/44-sovrapposte-aggancio.png) — Dopo il tentativo di agganciare Hold6 sopra Hold1 (1.5 cm dal centro)
- [screenshots/45-ko5-attach-Hold6.png](screenshots/45-ko5-attach-Hold6.png) — KO attach Hold6 aggancio con punto di contatto COINCIDENTE con la jug: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/46-ko6-move-drag-free-Hold6.png](screenshots/46-ko6-move-drag-free-Hold6.png) — KO move-drag-free Hold6 drag del piede SOPRA la jug: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/47-sovrapposte-drag.png](screenshots/47-sovrapposte-drag.png) — Dopo il tentativo di trascinare Hold6 sopra Hold1
- [screenshots/48-ko7-move-click_left-Hold6.png](screenshots/48-ko7-move-click_left-Hold6.png) — KO move-click:left Hold6 click verso la jug vicina: arresto atteso al contatto: hold-collision (rifiuto atteso)
- [screenshots/49-vicine-click.png](screenshots/49-vicine-click.png) — Hold6 avvicinata a click fino al contatto con Hold1
- [screenshots/50-vicine-separate.png](screenshots/50-vicine-separate.png) — Hold6 e Hold1 separate
- [screenshots/51-ko8-move-drag-free-Hold6.png](screenshots/51-ko8-move-drag-free-Hold6.png) — KO move-drag-free Hold6 piede trascinato sullo stesso punto T (stesso pixel) occupato dalla jug: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/52-ko9-move-drag-free-Hold6.png](screenshots/52-ko9-move-drag-free-Hold6.png) — KO move-drag-free Hold6 piede trascinato sullo stesso punto T (stesso pixel) occupato dalla jug: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/53-sovrapposte-stesso-pixel.png](screenshots/53-sovrapposte-stesso-pixel.png) — DIFETTO: piede Hold6 trascinato dentro la jug Hold1 (non visibile)
- [screenshots/54-ko10-move-click_left-Hold6.png](screenshots/54-ko10-move-click_left-Hold6.png) — KO move-click:left Hold6 presa inglobata: click left: hold-collision
- [screenshots/55-ko11-move-click_right-Hold6.png](screenshots/55-ko11-move-click_right-Hold6.png) — KO move-click:right Hold6 presa inglobata: click right: hold-collision
- [screenshots/56-aggancio-bordo-sinistro.png](screenshots/56-aggancio-bordo-sinistro.png) — Piede agganciato sul bordo sinistro libero
- [screenshots/57-piede-tetto-prisma.png](screenshots/57-piede-tetto-prisma.png) — Piede sulla faccia superiore orizzontale del prisma
- [screenshots/58-dopo-rimuovi.png](screenshots/58-dopo-rimuovi.png) — Hold16 rimossa: torna nel catalogo
- [screenshots/59-riuso-sotto-prisma.png](screenshots/59-riuso-sotto-prisma.png) — Tacca sulla faccia inferiore del prisma (vista dal basso)
- [screenshots/60-ko12-use-Hold1.png](screenshots/60-ko12-use-Hold1.png) — KO use Hold1 secondo esemplare dello stesso modello (Hold1 gia in scena): not-in-catalog (rifiuto atteso)
- [screenshots/63-aggancio-in-corso.png](screenshots/63-aggancio-in-corso.png) — Modalita aggancio attiva (shadow gialla sotto il puntatore) prima di Escape
- [screenshots/64-zoom-massimo-piede.png](screenshots/64-zoom-massimo-piede.png) — Zoom massimo su piede piccolo con popup
- [screenshots/65-finale-fronte.png](screenshots/65-finale-fronte.png) — Stato finale: vista frontale
- [screenshots/guida-fronte.jpg](screenshots/guida-fronte.jpg) — JPG esportato: vista frontale
- [screenshots/66-finale-destra.png](screenshots/66-finale-destra.png) — Stato finale: vista dal lato destro
- [screenshots/guida-destra.jpg](screenshots/guida-destra.jpg) — JPG esportato: vista lato destro

## Analisi

File accodato automaticamente a `REPORT.md` da `scenario.mjs` a ogni esecuzione. Le righe citate (`#n`) sono quelle della tabella "Azioni" dell'esecuzione del 2026-12-09 14:19–14:27 UTC (147 azioni, 135 riuscite, 0 errori console/rete, 452 s).

### Riaprire la parete a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-1-placca-spigolo --frontend 5191 --backend 5091
# poi aprire http://127.0.0.1:5191  (Ctrl+C per fermare)
# rieseguire lo scenario:  node .\wall-1-placca-spigolo\scenario.mjs
```

### Parete e fonti

- 4 pannelli espliciti: `PLACCA-BASSA` (appoggiata 10°, 2,2 m al piede, 0–2,3 m), `PLACCA-ALTA` (appoggiata 4°, 2,3–3,9 m), `VERT-BASSO` (verticale, 1,9 m, ruotato di 50° in pianta = spigolo convesso), `VERT-ALTO` (strapiombo 5°). Ingombro 3,53 × 3,90 × 1,52 m, 63 triangoli.
- 3 volumi: `PIR` piramide 0,9 × 0,9 × 0,3 m ruotata 15° sulla placca bassa; `PRI` prisma 0,7 × 1,1 × 0,3 m sul verticale basso (facce laterali, "tetto" orizzontale e faccia inferiore); `TRI` piramide triangolare da 1 m sulla placca alta.
- Fonti (2 ricerche web, 2026-12-09): EN 12572-2 (altezza massima dei muri boulder 4,5 m, 4,0 m se si può stare in piedi in cima: la parete da 3,9 m rientra) — https://standards.iteh.ai/catalog/standards/cen/f7c22aae-f66b-42f4-b12e-1ead2f70378f/en-12572-2-2008 ; moduli basati sul foglio di compensato 4×8 ft = 1,22 × 2,44 m (larghezze 2,2 m e 1,9 m ≈ 1,5–2 fogli) — https://www.rei.com/learn/expert-advice/build-home-climbing-wall.html . Le ricerche NON hanno restituito fonti per l'inclinazione delle placche (5–10°) né per le dimensioni dei volumi: sono valori di esperienza; il riferimento "Nicros Large Pyramid 36×36×12 in" nel commento dello scenario viene dall'agente precedente e non è stato verificato.

### Esito visivo (screenshot aperti)

- `14-profilo-Hold6`, `16-profilo-Hold10`, `18-profilo-Hold7`, `20-profilo-Hold11`, `22-profilo-Hold13`, `59-riuso-sotto-prisma`: le prese appoggiano col retro sulla superficie, non affondate né sospese né capovolte, anche su facce di volume laterali (normale quasi a 90° dal fronte), sul "tetto" orizzontale e sulla faccia inferiore del prisma. La presa `flat` da 4 mm e la `dual` (2 nodi, scala 0,001) si comportano come le altre.
- `09-vie-complete`, `guida-fronte.jpg`, `guida-destra.jpg` (2560 × 1630): JPG leggibili, senza popup/maniglie; i piedi da 3 cm nella vista d'insieme sono ~6 px (visibili solo sapendo dove guardare).
- `24-frecce-piede`, `30-frecce-macro`, `38-angolo-parete`: frecce e popup utilizzabili sia col piede da 2,8 cm sia col macro da 50 cm; la freccia ↑ si sovrappone sempre al pulsante "Sgancia" (vedi L3).
- Collider: 20/20 `Ready` (generatorVersion 2), nessun `colliderFailureReason`.

### Classificazione dei 12 KO

| # | Azione | Motivo | Classe |
|---|---|---|---|
| 69 | 30 click ↓ del piede verso il pavimento | `no-surface` dopo 25 | (a) arresto corretto al bordo; ma vedi L1 (il centro arriva a y=0,000) |
| 84 | 15 click ↑ del listello verso il bordo alto | `no-surface` dopo 11 | (a) + L1 (contatto a y=3,898 su bordo 3,9) |
| 87 | 25 click → della pinza verso lo spigolo | `normal-limit` dopo 16 | (a) per progetto + L2 |
| 101, 102 | aggancio del piede sopra la jug (1,5 cm dal centro; ~0,01 mm dal centro) | `hold-collision`, penetrazione 14,1 / 14,6 mm | (a) rifiuto atteso |
| 104 | drag del piede sopra la jug | `hold-collision` | (a) rifiuto atteso |
| 105 | 8 click ← verso la jug | `hold-collision` dopo 3 (39 mm) | (a) arresto al contatto |
| 108, 110 | drag del piede sullo stesso punto della jug (tentativi 1 e 2) | `hold-collision`, 14,6 mm | (a) rifiuto atteso |
| 112 | idem, tentativo 3 | **accettato** (`committed`) | (c) D1 |
| 113, 114 | click ← / → del piede inglobato | `hold-collision`, 0 mm | (c) conseguenza di D1 |
| 128 | `Utilizza` di Hold1 già in scena | `not-in-catalog` (kit) | (a) una sola istanza per modello: scelta confermata |

Errori di scenario/kit (b) trovati nelle due esecuzioni precedenti e corretti: mira su un punto coperto dal volume `PIR`, mira sul filo dello spigolo (auto-occlusione), drag verso l'angolo con bersaglio fuori inquadratura, selezione di un piede con la camera rimasta in vista dall'alto. Vedi "Bug del kit".

### Difetti e limiti dell'applicazione (tipo c)

**D1 — ALTA — Due prese con lo stesso punto di contatto vengono accettate sovrapposte; la presa piccola sparisce dentro la grande e resta bloccata.**
- Repro minimo (senza `Utilizza` in mezzo, camera ferma): agganciare la jug Hold1 e un piede (Hold6 o Hold14) sulla placca; `Sposta` + drag libero della jug su un punto T; `Sposta` + drag libero del piede rilasciando sullo **stesso pixel** T. Esito instabile: accettato 4 volte su 6 in una prova dedicata, al 3° tentativo su 3 in questa esecuzione (#112), 1 volta anche con `Aggancia` (esecuzione precedente, differenza fra i due contatti ~5·10⁻⁹ m). Con 1e-7 m o più di distanza il rifiuto è sempre corretto (penetrazione 14,6 mm).
- Evidenza (#112): `lastActionResult = {"status":"committed","message":"Spostamento applicato."}`; `lastPoseDiagnostic = {"position":[-1.647458438039372,0.9199999799256535,-0.1622207527142736],"blocker":null,"penetrationMeters":0,"colliderHandle":1.5e-323 (jug),"toleranceMeters":0.001}`; contatti Hold6 e Hold1 identici bit per bit. Screenshot `53-sovrapposte-stesso-pixel`: il piede non si vede (è dentro la jug).
- Conseguenze: ogni click di spostamento è bloccato con `hold-collision` e 0 mm (#113, #114: "Movimento arrestato al contatto con un'altra presa"); la rotazione a click invece passa; deselezionata, la presa inglobata non è più selezionabile col click (la jug la copre). Si recupera solo con `Sgancia`/`Rimuovi` finché è selezionata, oppure spostando la jug.
- Causa nel codice: `source/frontend/src/physics/physicsWorld.ts:216-274` (`poseClearance`). Con traslazione relativa nulla (`relative`, riga 236) la query `contactShape` sugli hull normalizzati (righe 237-240) restituisce distanza ≈ 0 invece della penetrazione reale: il diagnostico riporta il collider della jug con `penetrationMeters: 0`, quindi `margin = 0 + 1 mm ≥ 0` e `validatePose` (righe 188-213) dà `valid`. Il controllo di coerenza con `intersectsShape` (righe 243-247) scatta solo se `contactDistance > 2e-6` o `< -2e-6`, quindi una distanza esattamente 0 con intersezione vera non viene né bloccata né marcata `uncertain`. I commit che si fidano di questo esito: `scene/wallScene.ts:918-923` (aggancio) e `1179-1181` (drag). Il blocco successivo viene da `maximumValidPoseFraction` (`physicsWorld.ts:362-380`) che sugli intervalli intermedi misura correttamente la penetrazione. Non ho strumentato Rapier: il meccanismo interno (GJK/EPA degenere con origini coincidenti) è un'ipotesi, i fatti sono distanza 0 riportata e posa accettata.

**L1 — MEDIA — Nessun controllo di appoggio: una presa può sporgere per metà (o quasi tutta) oltre il bordo libero della parete, sotto il pavimento o a cavallo di uno spigolo.**
- Repro: (i) `Sposta` + click ↑ sul listello da 48 cm fino all'arresto: contatto a y=3,898 su bordo 3,9 → metà listello nel vuoto (`32-listello-bordo-alto`). (ii) click ↓ sul piede: contatto a y=0,000. (iii) drag libero della pinza da 26 cm sull'angolo basso destro di `VERT-BASSO`: `committed`, contatto [1,647, 0,018, -1,444], cioè ~11 cm di presa sotto quota 0 e oltre il bordo laterale (`38-angolo-parete`). (iv) aggancio del piede a 7 mm dal bordo sinistro: `applied`. (v) rilascio sul filo dello spigolo e 45 click sul volume `PIR`: presa a cavallo di due facce (`37`, `40`).
- `lastActionResult` sempre `applied`/`committed`, `lastPoseDiagnostic.blocker = null`.
- Causa: la validazione misura solo la compenetrazione (`physicsWorld.ts:188-213`); il click riproietta soltanto il punto centrale con un raggio (`wallScene.ts:1005-1008`), il drag usa il solo punto sotto il puntatore (`1138-1148`, `1179`), l'aggancio la superficie dominante del mirino (`915-918`). Su uno spigolo convesso la parte sporgente è in aria, quindi non c'è collisione da rilevare. Può essere una scelta (prese a sbalzo esistono), ma mezzo listello fuori parete o una presa sotto il pavimento non sono montabili.

**L2 — MEDIA (usabilità) — Le frecce non attraversano spigoli né raccordi fra facce.**
- Repro: `Sposta` + click → sulla pinza Hold4 verso lo spigolo: dopo 16 click `{"status":"blocked","message":"Cambio di inclinazione raggiunto.","reason":"normal-limit"}` col centro a 4 mm dal filo. Stesso arresto fra facce di un volume e fra pannello e volume.
- Causa: `wallScene.ts:1013-1015` (soglia 5° rispetto alla normale d'aggancio) e `1010` (`surface-gap`). Comportamento voluto; il drag libero invece attraversa spigolo, pannello→volume e volume→pannello senza problemi (#88, #96, #99). Il messaggio però non suggerisce di usare il drag, e la presa resta col centro sul filo (vedi L1).

**L3 — BASSA (usabilità) — La freccia ↑ copre il 43% del pulsante "Sgancia" (e l'8% di "Ruota") in modalità Sposta, con qualunque presa.**
- Misurato nel DOM su piede, pinza e macro (note "Overlay" sopra); visibile in `24-frecce-piede`, `30-frecce-macro`. Il centro dei pulsanti resta cliccabile, ma un click impreciso sulla freccia può sganciare la presa.
- Causa: popup posto a `top − altezza − 8 px` (`interaction/holdOverlay.ts:124-129`) e freccia ↑ a `−metà altezza − 2.5rem` dallo stesso bordo (`style.css:56`): occupano la stessa fascia verticale.

### Usabilità dal punto di vista del tracciatore

- Aggancio: 27 agganci riusciti su 27 validi, su tutti i pannelli e su tutte le facce dei volumi (anche tetto e faccia inferiore del prisma), in 2–6 s ciascuno; la shadow gialla aiuta. Gli unici rifiuti sono le sovrapposizioni volute.
- Prese piccole: un piede da 3 cm si seleziona anche dalla vista d'insieme a 6,5 m; lo zoom minimo è 0,195 m (5% della dimensione massima, `wallScene.ts:1975`), sufficiente.
- Spostamento a click: passo 1 cm, preciso ma lento per tratti lunghi (25 click per 25 cm); per cambiare faccia serve il drag libero (L2).
- Rotazione a click e drag: sempre applicate, maniglie mai sovrapposte al popup.
- Escape: durante `Aggancia` la presa resta libera e deselezionata; durante `Sposta` lo spostamento già fatto resta (20 mm): coerente ma non è un "annulla".
- `Sgancia`/riaggancia, `Rimuovi`/riuso, `Dettagli` (piede e macro): tutto regolare.
- Messaggi di esito: compaiono solo come riga piccola nel pannello sinistro, lontano dal punto in cui si sta lavorando.

### Bug / limiti del kit (aggirati nello scenario, kit non modificato)

1. `select()` (e quindi `detach`, `moveStep`, …) non ri-inquadra la presa se la sua proiezione è "in vista" ma la presa è di taglio o coperta: `select-failed`. Aggirato con `focusHold` prima dell'azione.
2. `moveDragFree` ri-inquadra la presa e poi fallisce con `target-offscreen` (dettaglio vuoto) se il bersaglio è lontano; non prova a inquadrare entrambi. Aggirato con un `aimAt` a metà strada da più lontano.
3. `aimAt` su un punto esattamente sul filo di uno spigolo dà `target-occluded` (auto-occlusione con la faccia adiacente). Aggirato sollevando il punto di 3 cm lungo la normale.
4. `report.mjs` conta come KO anche i rifiuti attesi (non esiste il concetto di "atteso") e la tabella "Motivi di rifiuto" ha colonne poco sensate (`0/n`).
