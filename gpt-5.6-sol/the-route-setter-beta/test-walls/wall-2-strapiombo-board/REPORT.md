# Report scenario: wall-2-strapiombo-board

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-2-strapiombo-board`
- Eseguito: 2026-12-09T21:54:49.917Z → 2026-12-09T22:06:29.445Z
- Azioni: 123/130 riuscite; errori console/rete: 0
- Parete: 15 facce, 64 triangoli, dimensioni 3.60 × 3.49 × 2.31 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| aim | 24/24 (100%) | - |
| use | 22/23 (96%) | not-in-catalog×1 |
| attach | 25/27 (93%) | hold-collision×1, wall-collision×1 |
| focus | 12/12 (100%) | - |
| move-click | 5/8 (63%) | normal-limit×1, wall-collision×1, hold-collision×1 |
| move-drag-arrow | 1/1 (100%) | - |
| move-drag-free | 6/7 (86%) | hold-collision×1 |
| rotate-click | 3/3 (100%) | - |
| rotate-drag | 3/3 (100%) | - |
| escape-mid-drag | 1/1 (100%) | - |
| select | 1/1 (100%) | - |
| menu | 2/2 (100%) | - |
| escape | 3/3 (100%) | - |
| detach | 3/3 (100%) | - |
| remove | 2/2 (100%) | - |
| details | 3/3 (100%) | - |
| zoom | 2/2 (100%) | - |
| orbit | 1/1 (100%) | - |
| pan | 1/1 (100%) | - |
| generate-image | 2/2 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 17/20 (85%) | normal-limit×1, hold-collision×2 |
| jug | 11/12 (92%) | not-in-catalog×1 |
| sloper | 8/8 (100%) | - |
| crimp | 5/6 (83%) | wall-collision×1 |
| pinch | 6/6 (100%) | - |
| horn | 5/5 (100%) | - |
| pocket | 2/2 (100%) | - |
| rail | 3/3 (100%) | - |
| macro | 5/5 (100%) | - |
| dual | 3/3 (100%) | - |
| duotex | 2/2 (100%) | - |
| flat | 2/2 (100%) | - |
| blob | 5/7 (71%) | hold-collision×1, wall-collision×1 |

### Aggancio per tipo di presa

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 5/5 (100%) | - |
| jug | 3/3 (100%) | - |
| sloper | 3/3 (100%) | - |
| crimp | 2/2 (100%) | - |
| pinch | 2/2 (100%) | - |
| horn | 2/2 (100%) | - |
| pocket | 1/1 (100%) | - |
| rail | 1/1 (100%) | - |
| macro | 1/1 (100%) | - |
| dual | 1/1 (100%) | - |
| duotex | 1/1 (100%) | - |
| flat | 1/1 (100%) | - |
| blob | 2/4 (50%) | hold-collision×1, wall-collision×1 |

### Per pannello / volume

| Superficie | Successi | Motivi di rifiuto |
|---|---|---|
| panel B | 18/21 (86%) | normal-limit×1, hold-collision×1, wall-collision×1 |
| volume-face W | 4/4 (100%) | - |
| volume-face R | 4/4 (100%) | - |
| volume-face P | 4/5 (80%) | wall-collision×1 |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| normal-limit | 0/1 (0%) | normal-limit×1 |
| wall-collision | 0/2 (0%) | wall-collision×2 |
| hold-collision | 0/3 (0%) | hold-collision×3 |
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |

## Note

- Fonti proporzioni: MoonBoard 40° = 2440 × 3174 mm, kickboard 370 mm (https://moonclimbing.com/media/moonboard-pdf/How-to-build-a-MoonBoard_v2.2.pdf, https://eu.moonclimbing.com/choose-your-moonboard); Kilter Board 12x12 = 3,66 × 3,66 m + kickboard 0,46–0,91 m, 0–70° (https://settercloset.com/pages/kb-board-sizes, https://kiltergrips.com/pages/the-kilter-board). Parete di test: 3,6 m di larghezza, kicker 0,40 m verticale, pannello 3,4 m a 40°, fascia 0,5 m a 15°, 3 volumi (cuneo 0,9×0,8×0,35; piramide 1,0×1,0×0,4; prisma 1,1×0,6×0,45).
- Facce parete: B/0 (panel, tilt 0°, 1.44 m²); B/1 (panel, tilt 40°, 12.24 m²); B/2 (panel, tilt 15°, 1.80 m²); W/0 (volume-face, tilt 63.63°, 0.79 m²); W/1 (volume-face, tilt -50°, 0.32 m²); W/2 (volume-face, tilt 0°, 0.14 m²); W/3 (volume-face, tilt 0°, 0.14 m²); P/0 (volume-face, tilt 78.66°, 0.32 m²); P/1 (volume-face, tilt 30.13°, 0.32 m²); P/2 (volume-face, tilt 1.34°, 0.32 m²); P/3 (volume-face, tilt 30.13°, 0.32 m²); R/0 (volume-face, tilt -16.31°, 0.59 m²); R/1 (volume-face, tilt 83.69°, 0.59 m²); R/2 (volume-face, tilt 0°, 0.13 m²); R/3 (volume-face, tilt 0°, 0.13 m²)
- Avvio stack (backend + collider + Vite): 4057 ms
- Collider: Hold1=Ready, Hold2=Ready, Hold3=Ready, Hold4=Ready, Hold5=Ready, Hold6=Ready, Hold7=Ready, Hold8=Ready, Hold9=Ready, Hold10=Ready, Hold11=Ready, Hold12=Ready, Hold13=Ready, Hold14=Ready, Hold15=Ready, Hold16=Ready, Hold17=Ready, Hold18=Ready, Hold19=Ready, Hold20=Ready
- Apertura pagina fino a "Parete pronta": 5088 ms
- Sovrapposizione maniglie/popup per Hold5 (jug): nessuna; elemento in primo piano al centro delle maniglie: up→up, left→left, right→right, down→down; maniglia 32px, popup 361×38px
- Sovrapposizione maniglie/popup per Hold1 (foot): nessuna; elemento in primo piano al centro delle maniglie: up→up, left→left, right→right, down→down; maniglia 32px, popup 361×38px
- Click "su" del piede dal kicker verso lo strapiombo: applicati 19/25, esito normal-limit (Cambio di inclinazione raggiunto: per passare su un'altra faccia usa il trascinamento.) {"blocker":null,"penetrationMm":0,"toleranceMm":5,"uncertain":false}; contatto finale [-1.06,0.39,0]
- Click "su" di Hold8 sulla faccia P/2: applicati 19/30, esito wall-collision (Movimento arrestato al contatto con la parete.) {"blocker":"wall","penetrationMm":5,"toleranceMm":5,"uncertain":false}
- Listello sul labbro convesso 40°/15°: accettato {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0,"movedMm":265.98,"positionErrorMm":0.5,"normalErrorDeg":0}
- Sovrapposizione maniglie/popup per Hold10 (pinch): nessuna; elemento in primo piano al centro delle maniglie: counterclockwise→counterclockwise, clockwise→clockwise; maniglia 32px, popup 361×38px
- Sovrapposizione maniglie/popup per Hold12 (macro): nessuna; elemento in primo piano al centro delle maniglie: up→up, left→left, right→right, down→down; maniglia 32px, popup 361×38px
- Frecce del macro Hold12 ruotato (modalita moving): distanza dal contatto up 234 px, left 248 px, right 239 px, down 232 px; semiassi del macro a schermo 148 px (larghezza) / 96 px (altezza).
- Sovrapposizione Hold2→Hold1 con drag: hold-collision {"blocker":"hold","penetrationMm":8.42,"toleranceMm":1,"uncertain":false}; posa ripristinata: true
- Click di Hold2 verso Hold1 (partenza a 8 cm): applicati 6/8, esito hold-collision (Movimento arrestato al contatto con un'altra presa.); distanza finale fra i punti di contatto 22.5 mm; lastPoseDiagnostic {"blocker":"hold","penetrationMm":0,"toleranceMm":1,"uncertain":false}
- Sgancio Hold19 (sloper) da [0.65,1.36,0.98] normale [0,-0.98,0.2]: libera in [0.65,0.87,1.08], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Sgancio Hold16 (horn) da [-0.72,2.17,1.78] normale [0,-0.99,-0.11]: libera in [-0.72,1.68,1.73], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Sgancio Hold5 (jug) da [-0.56,1.21,0.83] normale [1,0,0]: libera in [-0.06,1.21,0.83], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Aggancio di Hold13 (blob) sopra Hold20: hold-collision {"blocker":"hold","penetrationMm":57.9,"toleranceMm":1,"uncertain":false}
- Blob sul raccordo concavo kicker/board: wall-collision {"blocker":"wall","penetrationMm":42.51,"toleranceMm":5,"uncertain":false}
- Stato finale: Hold1=attached, Hold5=attached, Hold9=attached, Hold7=attached, Hold10=attached, Hold16=attached, Hold11=attached, Hold14=attached, Hold3=attached, Hold4=attached, Hold6=attached, Hold12=attached, Hold17=attached, Hold19=attached, Hold8=attached, Hold18=attached, Hold15=attached, Hold20=attached, Hold13=attached, Hold2=attached
- Prese libere fuori vista dopo Utilizza/Sgancia/rifiuto (2): Hold13 (dopo aggancio rifiutato): presa in [0.72,3.18,3.27], camera in [0.9,1.59,3.34], davanti alla camera=true, selezionata=false, popup visibile=false | Hold13 (prima della mensola): presa in [0.72,3.18,3.27], camera in [0,-0.56,1.15], davanti alla camera=true, selezionata=false, popup visibile=false
- Tolleranze attive (mm): {"wall":5,"holds":1}
- Orientamento delle prese agganciate (rollDeg = inclinazione dell'asse laterale della presa rispetto all'orizzontale; upErrDeg = angolo fra "alto" della presa e direzione di salita sulla superficie): Hold1 foot su B/0 n=[0,0,1] roll=0° upErr=0°; Hold2 foot su B/0 n=[0,0,1] roll=0° upErr=0°; Hold5 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold9 sloper su W/0 n=[0,-0.896,0.444] roll=0° upErr=0°; Hold7 crimp su W/3 n=[1,0,0] roll=0° upErr=0°; Hold10 pinch su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold16 horn su R/1 n=[0,-0.994,-0.11] roll=0° upErr=0°; Hold11 pocket su R/0 n=[0,0.281,0.96] roll=0° upErr=0°; Hold14 rail su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold3 foot su B/0 n=[0,0,1] roll=0° upErr=0°; Hold4 foot su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold6 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold12 macro su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold17 dual su P/3 n=[-0.625,-0.502,0.598] roll=0° upErr=0°; Hold19 sloper su P/0 n=[0,-0.98,0.197] roll=0° upErr=0°; Hold8 crimp su P/2 n=[0,-0.023,1] roll=0° upErr=0°; Hold18 duotex su P/1 n=[0.625,-0.502,0.598] roll=0° upErr=0°; Hold15 flat su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold20 pinch su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold13 blob su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold19 sloper su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold16 horn su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold5 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold13 blob su W/1 n=[0,0.766,0.643] roll=0° upErr=0°; Hold2 foot su R/2 n=[1,0,0] roll=0° upErr=0°

## Prese

| Id | Tipo | Difficile | Dimensioni (m) |
|---|---|---|---|
| Hold1 | foot | no | 0.02 × 0.0195 × 0.0084 |
| Hold2 | foot | no | 0.0244 × 0.0238 × 0.0145 |
| Hold3 | foot | no | 0.0396 × 0.0386 × 0.0111 |
| Hold4 | foot | no | 0.0321 × 0.0313 × 0.0087 |
| Hold5 | jug | no | 0.1587 × 0.0913 × 0.0518 |
| Hold6 | jug | no | 0.1772 × 0.09 × 0.0621 |
| Hold7 | crimp | no | 0.1129 × 0.0411 × 0.0315 |
| Hold8 | crimp | no | 0.1307 × 0.0559 × 0.0206 |
| Hold9 | sloper | no | 0.1814 × 0.1578 × 0.0671 |
| Hold10 | pinch | no | 0.0624 × 0.2139 × 0.0512 |
| Hold11 | pocket | no | 0.1533 × 0.1533 × 0.0494 |
| Hold12 | macro | no | 0.5762 × 0.3743 × 0.12 |
| Hold13 | blob | no | 0.1135 × 0.1333 × 0.0579 |
| Hold14 | rail | no | 0.4093 × 0.0458 × 0.0543 |
| Hold15 | flat | si | 0.108 × 0.0864 × 0.0059 |
| Hold16 | horn | si | 0.0793 × 0.0987 × 0.1802 |
| Hold17 | dual | si | 0.1939 × 0.0791 × 0.0343 |
| Hold18 | duotex | si | 0.1423 × 0.1043 × 0.0464 |
| Hold19 | sloper | no | 0.1447 × 0.1703 × 0.0692 |
| Hold20 | pinch | no | 0.0778 × 0.2231 × 0.0622 |

## Azioni

| # | Azione | Presa | Superficie | Esito | Motivo | ms | Dettaglio |
|---|---|---|---|---|---|---|---|
| 1 | open | - | - | OK | - | 745 | `{"triMeshTriangles":64,"wallCenter":[0,1.744,1.157],"wallMaxDimension":3.6,"catalogCount":20}` |
| 2 | aim (profilo parete) | - | - | OK | - | 2680 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":6.34}` |
| 3 | aim (vista dal basso) | - | - | OK | - | 5580 | `{"screen":[951.9,487.9],"viewAngleDeg":0,"distance":5.007}` |
| 4 | use | Hold1 foot | - | OK | - | 492 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.0016,0.4173,2.6253],"inView":true,"menuVisible":true,"cameraToHoldM":3.007}` |
| 5 | attach | Hold1 foot | B/0 | OK | - | 5075 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.08,0.2,0],"faceId":"B/0","viewAngleDeg":0.2,"cameraDistance":1.254,"shadowVisible":true,"co...` |
| 6 | use | Hold2 foot | - | OK | - | 469 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.0778,0.2026,0.5015],"inView":true,"menuVisible":true,"cameraToHoldM":0.752}` |
| 7 | attach | Hold2 foot | B/0 | OK | - | 6295 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.54,0.24,0],"faceId":"B/0","viewAngleDeg":0,"cameraDistance":1.246,"shadowVisible":true,"con...` |
| 8 | use | Hold5 jug | - | OK | - | 405 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.5399,0.24,0.4985],"inView":true,"menuVisible":true,"cameraToHoldM":0.748}` |
| 9 | attach | Hold5 jug | B/1 | OK | - | 6889 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.288,0.7125,0.2623],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.796,"shadowVisible":t...` |
| 10 | use | Hold9 sloper | - | OK | - | 494 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.2874,0.2505,0.8122],"inView":true,"menuVisible":true,"cameraToHoldM":1.077}` |
| 11 | attach | Hold9 sloper | W/0 | OK | - | 14649 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.008,1.0689,0.7897],"faceId":"W/0","viewAngleDeg":0,"cameraDistance":1.778,"shadowVisible":t...` |
| 12 | use | Hold7 crimp | - | OK | - | 503 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.008,0.4319,1.1061],"inView":true,"menuVisible":true,"cameraToHoldM":1.067}` |
| 13 | attach | Hold7 crimp | W/3 | OK | - | 4613 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.558,1.2085,0.8307],"faceId":"W/3","viewAngleDeg":0.1,"cameraDistance":1.4,"shadowVisible":t...` |
| 14 | use | Hold10 pinch | - | OK | - | 454 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.002,1.2088,0.8302],"inView":true,"menuVisible":true,"cameraToHoldM":0.84}` |
| 15 | attach | Hold10 pinch | B/1 | OK | - | 12103 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.548,1.8325,1.202],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":1.795,"shadowVisible":...` |
| 16 | use | Hold16 horn | - | OK | - | 387 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.5472,1.3705,1.7518],"inView":true,"menuVisible":true,"cameraToHoldM":1.077}` |
| 17 | attach | Hold16 horn | R/1 | OK | - | 9072 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.72,2.172,1.7806],"faceId":"R/1","viewAngleDeg":5.2,"cameraDistance":1.785,"shadowVisible":t...` |
| 18 | use | Hold11 pocket | - | OK | - | 467 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.72,1.4725,1.6381],"inView":true,"menuVisible":true,"cameraToHoldM":1.071}` |
| 19 | attach | Hold11 pocket | R/0 | OK | - | 4177 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.61,2.4018,1.9735],"faceId":"R/0","viewAngleDeg":0.1,"cameraDistance":1.762,"shadowVisible":...` |
| 20 | use | Hold14 rail | - | OK | - | 427 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.6079,2.6001,2.6496],"inView":true,"menuVisible":true,"cameraToHoldM":1.057}` |
| 21 | attach | Hold14 rail | B/2 | OK | - | 4804 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.72,3.246,2.2502],"faceId":"B/2","viewAngleDeg":0.2,"cameraDistance":1.998,"shadowVisible":t...` |
| 22 | aim (insieme problema A) | - | - | OK | - | 16316 | `{"screen":[951.9,487.3],"viewAngleDeg":0,"distance":4.004}` |
| 23 | use | Hold3 foot | - | OK | - | 469 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.5106,0.7024,2.2816],"inView":true,"menuVisible":true,"cameraToHoldM":2.402}` |
| 24 | attach | Hold3 foot | B/0 | OK | - | 9116 | `{"status":"applied","message":"Presa agganciata.","requested":[0.72,0.16,0],"faceId":"B/0","viewAngleDeg":0.1,"cameraDistance":1.2,"shadowVisible":true,"cont...` |
| 25 | use | Hold4 foot | - | OK | - | 433 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.7196,0.1619,0.48],"inView":true,"menuVisible":true,"cameraToHoldM":0.72}` |
| 26 | attach | Hold4 foot | B/1 | OK | - | 4189 | `{"status":"applied","message":"Presa agganciata.","requested":[1.08,0.4781,0.0656],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":1.17,"shadowVisible":tr...` |
| 27 | use | Hold6 jug | - | OK | - | 430 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.0818,0.1765,0.4237],"inView":true,"menuVisible":true,"cameraToHoldM":0.702}` |
| 28 | attach | Hold6 jug | B/1 | OK | - | 13059 | `{"status":"applied","message":"Presa agganciata.","requested":[0.36,0.7907,0.3278],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.794,"shadowVisible":tru...` |
| 29 | use | Hold12 macro | - | OK | - | 471 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.3607,0.329,0.8771],"inView":true,"menuVisible":true,"cameraToHoldM":1.076}` |
| 30 | attach | Hold12 macro | B/1 | OK | - | 14987 | `{"status":"applied","message":"Presa agganciata.","requested":[1.296,1.0251,0.5245],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":2.201,"shadowVisible":tr...` |
| 31 | use | Hold17 dual | - | OK | - | 480 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.2966,0.4589,1.1988],"inView":true,"menuVisible":true,"cameraToHoldM":1.321}` |
| 32 | attach | Hold17 dual | P/3 | OK | - | 8617 | `{"status":"applied","message":"Presa agganciata.","requested":[0.3147,1.6166,1.1949],"faceId":"P/3","viewAngleDeg":0,"cameraDistance":1.802,"shadowVisible":t...` |
| 33 | use | Hold19 sloper | - | OK | - | 603 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.1352,1.255,1.6265],"inView":true,"menuVisible":true,"cameraToHoldM":1.081}` |
| 34 | attach | Hold19 sloper | P/0 | OK | - | 6030 | `{"status":"applied","message":"Presa agganciata.","requested":[0.648,1.3612,0.9806],"faceId":"P/0","viewAngleDeg":0.2,"cameraDistance":1.796,"shadowVisible":...` |
| 35 | use | Hold8 crimp | - | OK | - | 438 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.648,0.6573,1.1239],"inView":true,"menuVisible":true,"cameraToHoldM":1.077}` |
| 36 | attach | Hold8 crimp | P/2 | OK | - | 3849 | `{"status":"applied","message":"Presa agganciata.","requested":[0.648,1.8719,1.4091],"faceId":"P/2","viewAngleDeg":0.1,"cameraDistance":1.79,"shadowVisible":t...` |
| 37 | use | Hold18 duotex | - | OK | - | 439 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.6486,1.8552,2.125],"inView":true,"menuVisible":true,"cameraToHoldM":1.074}` |
| 38 | attach | Hold18 duotex | P/1 | OK | - | 9118 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9813,1.6166,1.1949],"faceId":"P/1","viewAngleDeg":0,"cameraDistance":1.787,"shadowVisible":t...` |
| 39 | use | Hold15 flat | - | OK | - | 476 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.4283,1.2578,1.622],"inView":true,"menuVisible":true,"cameraToHoldM":1.072}` |
| 40 | attach | Hold15 flat | B/1 | OK | - | 13814 | `{"status":"applied","message":"Presa agganciata.","requested":[0,2.0148,1.355],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.809,"shadowVisible":true,"c...` |
| 41 | use | Hold20 pinch | - | OK | - | 461 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.0007,1.5495,1.9093],"inView":true,"menuVisible":true,"cameraToHoldM":1.086}` |
| 42 | attach | Hold20 pinch | B/1 | OK | - | 7915 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9,2.7441,1.9669],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.779,"shadowVisible":true...` |
| 43 | use | Hold13 blob | - | OK | - | 473 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.9007,2.2865,2.5121],"inView":true,"menuVisible":true,"cameraToHoldM":1.068}` |
| 44 | attach | Hold13 blob | B/2 | OK | - | 4452 | `{"status":"applied","message":"Presa agganciata.","requested":[0.72,3.4392,2.3019],"faceId":"B/2","viewAngleDeg":0.2,"cameraDistance":1.998,"shadowVisible":t...` |
| 45 | aim (insieme problema B) | - | - | OK | - | 18195 | `{"screen":[952,487.4],"viewAngleDeg":0,"distance":3.998}` |
| 46 | aim (insieme dal basso) | - | - | OK | - | 9898 | `{"screen":[952,487.5],"viewAngleDeg":0,"distance":5.495}` |
| 47 | aim (profilo Hold1) | - | - | OK | - | 6648 | `{"screen":[949.9,492.8],"viewAngleDeg":0.3,"distance":0.698}` |
| 48 | aim (profilo Hold5) | - | - | OK | - | 4926 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.708}` |
| 49 | aim (profilo Hold9) | - | - | OK | - | 10207 | `{"screen":[949.4,487.2],"viewAngleDeg":0.2,"distance":0.708}` |
| 50 | aim (profilo Hold16) | - | - | OK | - | 11621 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.708}` |
| 51 | aim (profilo Hold19) | - | - | OK | - | 10602 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.7}` |
| 52 | aim (profilo Hold15) | - | - | OK | - | 2087 | `{"screen":[952.2,487.9],"viewAngleDeg":0.1,"distance":0.684}` |
| 53 | aim (profilo Hold12) | - | - | OK | - | 12851 | `{"screen":[947.9,487.4],"viewAngleDeg":0.3,"distance":1.1}` |
| 54 | aim (profilo Hold17) | - | - | OK | - | 8711 | `{"screen":[951.6,488.2],"viewAngleDeg":0.1,"distance":0.711}` |
| 55 | focus | Hold5 jug | - | OK | - | 12178 | `{"screen":[951.9,487.3],"viewAngleDeg":0.1,"distance":1.503}` |
| 56 | move-click:right | Hold5 jug | - | OK | - | 990 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 57 | move-click:up | Hold5 jug | - | OK | - | 403 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 58 | move-drag-arrow:left | Hold5 jug | - | OK | - | 1021 | `{"status":"committed","message":"Spostamento applicato.","pixels":90,"previewActive":true,"shadowVisible":true,"movedMm":125.85}` |
| 59 | move-drag-free | Hold5 jug | - | OK | - | 1475 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.4,"movedMm":182.17}` |
| 60 | focus | Hold1 foot | - | OK | - | 5178 | `{"screen":[949.2,488.1],"viewAngleDeg":0.2,"distance":1.002}` |
| 61 | move-click:right | Hold1 foot | - | OK | - | 548 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 62 | move-click:up (click fino al raccordo kicker→board) | Hold1 foot | B/0 | KO | normal-limit | 2158 | `{"status":"blocked","message":"Cambio di inclinazione raggiunto: per passare su un'altra faccia usa il trascinamento.","requested":25,"applied":19,"movedMm":...` |
| 63 | aim (profilo Hold1) | - | - | OK | - | 3534 | `{"screen":[955.8,487.7],"viewAngleDeg":0.2,"distance":0.498}` |
| 64 | aim (vista raccordo) | - | - | OK | - | 5384 | `{"screen":[952.1,487.5],"viewAngleDeg":0,"distance":2.209}` |
| 65 | move-drag-free (drag kicker→strapiombo) | Hold3 foot | B/1 | OK | - | 1472 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.8,"movedMm":448.55,"positionErrorMm":0.7,"normalErrorDeg":0}` |
| 66 | aim (vista cuneo di tre quarti) | - | - | OK | - | 10113 | `{"screen":[951.8,487.6],"viewAngleDeg":0.1,"distance":2.597}` |
| 67 | move-drag-free (drag volume→pannello) | Hold7 crimp | B/1 | OK | - | 1970 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2.8,"movedMm":435.49,"positionErrorMm":0.6,"normalErrorDeg":0}` |
| 68 | move-drag-free (drag pannello→volume) | Hold5 jug | W/3 | OK | - | 1934 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":3,"movedMm":718.37,"positionErrorMm":0.9,"normalErrorDeg":0}` |
| 69 | focus | Hold8 crimp | - | OK | - | 11549 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":1.3}` |
| 70 | move-click:up (click fino al bordo della faccia del volume) | Hold8 crimp | P/2 | KO | wall-collision | 2769 | `{"status":"blocked","message":"Movimento arrestato al contatto con la parete.","requested":30,"applied":19,"movedMm":193.46,"results":["applied","blocked:wal...` |
| 71 | focus | Hold14 rail | - | OK | - | 12114 | `{"screen":[952,487.5],"viewAngleDeg":0.1,"distance":1.999}` |
| 72 | move-drag-free (drag sul labbro convesso) | Hold14 rail | B/1 | OK | - | 2134 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0,"movedMm":265.98,"positionErrorMm":0.5,"normalErrorDeg":0}` |
| 73 | aim (profilo Hold14) | - | - | OK | - | 4941 | `{"screen":[951.9,488.6],"viewAngleDeg":0.1,"distance":0.899}` |
| 74 | focus | Hold10 pinch | - | OK | - | 9952 | `{"screen":[952,487.4],"viewAngleDeg":0,"distance":1.403}` |
| 75 | rotate-click:clockwise | Hold10 pinch | - | OK | - | 1731 | `{"status":"applied","requested":10,"applied":10,"twistDeltaDeg":-10}` |
| 76 | rotate-drag | Hold10 pinch | - | OK | - | 1929 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":80,"previewDeg":-80,"twistDeltaDeg":-80}` |
| 77 | focus | Hold9 sloper | - | OK | - | 13059 | `{"screen":[952,487.8],"viewAngleDeg":0,"distance":1.416}` |
| 78 | rotate-click:counterclockwise | Hold9 sloper | - | OK | - | 1097 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":5}` |
| 79 | rotate-drag | Hold9 sloper | - | OK | - | 1614 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-60,"previewDeg":59.99999999999999,"twistDeltaDeg":60}` |
| 80 | focus | Hold12 macro | - | OK | - | 20630 | `{"screen":[951.5,487.4],"viewAngleDeg":0.1,"distance":2.093}` |
| 81 | rotate-drag | Hold12 macro | - | OK | - | 1773 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":45,"previewDeg":-45,"twistDeltaDeg":-45}` |
| 82 | move-click:left | Hold12 macro | - | OK | - | 635 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 83 | rotate-click:clockwise | Hold16 horn | R/1 | OK | - | 13868 | `{"status":"applied","requested":3,"applied":3,"twistDeltaDeg":-3}` |
| 84 | focus | Hold2 foot | - | OK | - | 6197 | `{"screen":[952.2,488.5],"viewAngleDeg":0.1,"distance":1.201}` |
| 85 | move-drag-free (drag SOPRA Hold1 (atteso rifiuto)) | Hold2 foot | - | KO | hold-collision | 1805 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"grabOffsetPx":0,"movedMm":0,"positionError...` |
| 86 | move-drag-free (drag a 8 cm da Hold1) | Hold2 foot | - | OK | - | 1307 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0,"movedMm":460.17,"positionErrorMm":0.3,"normalErrorDeg":0}` |
| 87 | move-click:left (click verso Hold1 (atteso arresto)) | Hold2 foot | - | KO | hold-collision | 1016 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":8,"applied":6,"movedMm":63.5,"results":["applied","blocked:ho...` |
| 88 | move-click:right (separazione) | Hold2 foot | - | OK | - | 874 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 89 | escape-mid-drag | Hold2 foot | - | OK | - | 1290 | `{"previewDuringDrag":true,"modeAfterEscape":"idle","modeAfterRelease":"idle","selectedAfter":null,"previewAfter":false,"poseUnchanged":true,"orbitEnabled":true}` |
| 90 | select | Hold6 jug | - | OK | - | 11781 | `{"attempt":1}` |
| 91 | menu:Ruota | - | - | OK | - | 161 | `{"mode":"rotating"}` |
| 92 | escape | - | - | OK | - | 123 | `{}` |
| 93 | focus | Hold19 sloper | - | OK | - | 10808 | `{"screen":[952,487.9],"viewAngleDeg":0.2,"distance":1.999}` |
| 94 | detach | Hold19 sloper | - | OK | - | 354 | `{"status":"applied","message":"Presa sganciata."}` |
| 95 | attach (riaggancio altrove) | Hold19 sloper | B/1 | OK | - | 15457 | `{"status":"applied","message":"Presa agganciata.","requested":[0,2.6399,1.8795],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":1.803,"shadowVisible":true...` |
| 96 | focus | Hold16 horn | - | OK | - | 4488 | `{"screen":[952,488.5],"viewAngleDeg":5.2,"distance":2.004}` |
| 97 | detach | Hold16 horn | - | OK | - | 310 | `{"status":"applied","message":"Presa sganciata."}` |
| 98 | menu:Aggancia | - | - | OK | - | 131 | `{"mode":"attach-targeting"}` |
| 99 | escape (Escape durante il targeting) | - | - | OK | - | 165 | `{}` |
| 100 | attach (riaggancio altrove) | Hold16 horn | B/2 | OK | - | 6812 | `{"status":"applied","message":"Presa agganciata.","requested":[0,3.246,2.2502],"faceId":"B/2","viewAngleDeg":0.2,"cameraDistance":1.8,"shadowVisible":true,"c...` |
| 101 | focus | Hold5 jug | - | OK | - | 16154 | `{"screen":[954.5,487.7],"viewAngleDeg":0.1,"distance":2}` |
| 102 | detach | Hold5 jug | - | OK | - | 276 | `{"status":"applied","message":"Presa sganciata."}` |
| 103 | attach (riaggancio altrove) | Hold5 jug | B/1 | OK | - | 10876 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.288,0.7125,0.2623],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.8,"shadowVisible":tru...` |
| 104 | use (secondo esemplare di una presa già in scena (atteso: non possibile)) | Hold6 jug | - | KO | not-in-catalog | 17 | `{"feedback":"Presa agganciata."}` |
| 105 | remove | Hold13 blob | - | OK | - | 6820 | `{"feedback":"Hold13 riportata nel catalogo."}` |
| 106 | use (riuso dopo Rimuovi) | Hold13 blob | - | OK | - | 482 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.7237,3.1784,3.2705],"inView":true,"menuVisible":true,"cameraToHoldM":1.505}` |
| 107 | attach (aggancio SOPRA Hold20 (atteso rifiuto)) | Hold13 blob | B/1 | KO | hold-collision | 10165 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[0.9,2.7441,1.9669],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.799,...` |
| 108 | aim (ricerca di Hold13 libera fuori vista (dopo aggancio rifiutato)) | - | - | OK | - | 3662 | `{"screen":[952.1,487.5],"viewAngleDeg":0,"distance":2.86}` |
| 109 | attach (aggancio sul raccordo concavo kicker/board) | Hold13 blob | B/1 | KO | wall-collision | 11927 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[0,0.4,0],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":1.498,"shadowVisibl...` |
| 110 | aim (ricerca di Hold13 libera fuori vista (prima della mensola)) | - | - | OK | - | 9670 | `{"screen":[952.6,487.4],"viewAngleDeg":0,"distance":3}` |
| 111 | attach (mensola del cuneo) | Hold13 blob | W/1 | OK | - | 17244 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.008,1.3753,1.0468],"faceId":"W/1","viewAngleDeg":22,"cameraDistance":1.497,"shadowVisible":...` |
| 112 | aim (profilo Hold13) | - | - | OK | - | 2128 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.7}` |
| 113 | remove (Rimuovi presa agganciata) | Hold2 foot | - | OK | - | 7205 | `{"feedback":"Hold2 riportata nel catalogo."}` |
| 114 | use | Hold2 foot | - | OK | - | 456 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.9826,0.3735,0.9999],"inView":true,"menuVisible":true,"cameraToHoldM":1.5}` |
| 115 | attach (riuso sul fianco del prisma) | Hold2 foot | R/2 | OK | - | 8386 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.17,2.3351,1.8196],"faceId":"R/2","viewAngleDeg":0.1,"cameraDistance":1.4,"shadowVisible":tr...` |
| 116 | details | Hold12 macro | - | OK | - | 19184 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\sc...` |
| 117 | details | Hold1 foot | - | OK | - | 6813 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\sc...` |
| 118 | focus | Hold17 dual | - | OK | - | 11186 | `{"screen":[951.8,488.1],"viewAngleDeg":0.1,"distance":1.581}` |
| 119 | details | Hold17 dual | - | OK | - | 1153 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\sc...` |
| 120 | escape | - | - | OK | - | 177 | `{}` |
| 121 | aim (camera sotto lo strapiombo) | - | - | OK | - | 8190 | `{"screen":[952,487.4],"viewAngleDeg":0,"distance":2.998}` |
| 122 | zoom | - | - | OK | - | 382 | `{"camera":[0,-0.828,1.301]}` |
| 123 | zoom | - | - | OK | - | 472 | `{"camera":[0,-2.08,1.614]}` |
| 124 | orbit | - | - | OK | - | 733 | `{"camera":[0.735,-2.08,1.19]}` |
| 125 | pan | - | - | OK | - | 524 | `{}` |
| 126 | aim (profilo finale) | - | - | OK | - | 3668 | `{"screen":[952.4,487.4],"viewAngleDeg":0,"distance":6.001}` |
| 127 | aim (inquadratura frontale) | - | - | OK | - | 1809 | `{"screen":[953.4,487.8],"viewAngleDeg":0,"distance":6.5}` |
| 128 | generate-image (frontale) | - | - | OK | - | 1478 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\screensh...` |
| 129 | aim (inquadratura dal basso) | - | - | OK | - | 4293 | `{"screen":[957,491],"viewAngleDeg":0.3,"distance":5.498}` |
| 130 | generate-image (dal basso) | - | - | OK | - | 960 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\screensh...` |

## Errori console / rete

Nessuno.

## Screenshot

- [screenshots/01-parete-caricata.png](screenshots/01-parete-caricata.png) — Parete appena caricata (inquadratura iniziale dell'app)
- [screenshots/02-parete-profilo.png](screenshots/02-parete-profilo.png) — Parete di profilo: kicker, 40°, fascia a 15°, volumi
- [screenshots/03-parete-dal-basso.png](screenshots/03-parete-dal-basso.png) — Parete vista dal basso, perpendicolare alla board
- [screenshots/04-aggancio-Hold1-B_0.png](screenshots/04-aggancio-Hold1-B_0.png) — Hold1 (foot) su B/0: agganciata
- [screenshots/05-aggancio-Hold2-B_0.png](screenshots/05-aggancio-Hold2-B_0.png) — Hold2 (foot) su B/0: agganciata
- [screenshots/06-aggancio-Hold5-B_1.png](screenshots/06-aggancio-Hold5-B_1.png) — Hold5 (jug) su B/1: agganciata
- [screenshots/07-aggancio-Hold9-W_0.png](screenshots/07-aggancio-Hold9-W_0.png) — Hold9 (sloper) su W/0: agganciata
- [screenshots/08-aggancio-Hold7-W_3.png](screenshots/08-aggancio-Hold7-W_3.png) — Hold7 (crimp) su W/3: agganciata
- [screenshots/09-aggancio-Hold10-B_1.png](screenshots/09-aggancio-Hold10-B_1.png) — Hold10 (pinch) su B/1: agganciata
- [screenshots/10-aggancio-Hold16-R_1.png](screenshots/10-aggancio-Hold16-R_1.png) — Hold16 (horn) su R/1: agganciata
- [screenshots/11-aggancio-Hold11-R_0.png](screenshots/11-aggancio-Hold11-R_0.png) — Hold11 (pocket) su R/0: agganciata
- [screenshots/12-aggancio-Hold14-B_2.png](screenshots/12-aggancio-Hold14-B_2.png) — Hold14 (rail) su B/2: agganciata
- [screenshots/13-problema-A.png](screenshots/13-problema-A.png) — Problema A (metà sinistra) completo
- [screenshots/14-aggancio-Hold3-B_0.png](screenshots/14-aggancio-Hold3-B_0.png) — Hold3 (foot) su B/0: agganciata
- [screenshots/15-aggancio-Hold4-B_1.png](screenshots/15-aggancio-Hold4-B_1.png) — Hold4 (foot) su B/1: agganciata
- [screenshots/16-aggancio-Hold6-B_1.png](screenshots/16-aggancio-Hold6-B_1.png) — Hold6 (jug) su B/1: agganciata
- [screenshots/17-aggancio-Hold12-B_1.png](screenshots/17-aggancio-Hold12-B_1.png) — Hold12 (macro) su B/1: agganciata
- [screenshots/18-aggancio-Hold17-P_3.png](screenshots/18-aggancio-Hold17-P_3.png) — Hold17 (dual) su P/3: agganciata
- [screenshots/19-aggancio-Hold19-P_0.png](screenshots/19-aggancio-Hold19-P_0.png) — Hold19 (sloper) su P/0: agganciata
- [screenshots/20-aggancio-Hold8-P_2.png](screenshots/20-aggancio-Hold8-P_2.png) — Hold8 (crimp) su P/2: agganciata
- [screenshots/21-aggancio-Hold18-P_1.png](screenshots/21-aggancio-Hold18-P_1.png) — Hold18 (duotex) su P/1: agganciata
- [screenshots/22-aggancio-Hold15-B_1.png](screenshots/22-aggancio-Hold15-B_1.png) — Hold15 (flat) su B/1: agganciata
- [screenshots/23-aggancio-Hold20-B_1.png](screenshots/23-aggancio-Hold20-B_1.png) — Hold20 (pinch) su B/1: agganciata
- [screenshots/24-aggancio-Hold13-B_2.png](screenshots/24-aggancio-Hold13-B_2.png) — Hold13 (blob) su B/2: agganciata
- [screenshots/25-problema-B.png](screenshots/25-problema-B.png) — Problema B (metà destra) completo
- [screenshots/26-tracciatura-dal-basso.png](screenshots/26-tracciatura-dal-basso.png) — Le due tracciature viste perpendicolarmente alla board
- [screenshots/27-profilo-Hold1.png](screenshots/27-profilo-Hold1.png) — Hold1 (foot) di profilo, normale [0,0,1]
- [screenshots/28-profilo-Hold5.png](screenshots/28-profilo-Hold5.png) — Hold5 (jug) di profilo, normale [0,-0.64,0.77]
- [screenshots/29-profilo-Hold9.png](screenshots/29-profilo-Hold9.png) — Hold9 (sloper) di profilo, normale [0,-0.9,0.44]
- [screenshots/30-profilo-Hold16.png](screenshots/30-profilo-Hold16.png) — Hold16 (horn) di profilo, normale [0,-0.99,-0.11]
- [screenshots/31-profilo-Hold19.png](screenshots/31-profilo-Hold19.png) — Hold19 (sloper) di profilo, normale [0,-0.98,0.2]
- [screenshots/32-profilo-Hold15.png](screenshots/32-profilo-Hold15.png) — Hold15 (flat) di profilo, normale [0,-0.64,0.77]
- [screenshots/33-profilo-Hold12.png](screenshots/33-profilo-Hold12.png) — Hold12 (macro) di profilo, normale [0,-0.64,0.77]
- [screenshots/34-profilo-Hold17.png](screenshots/34-profilo-Hold17.png) — Hold17 (dual) di profilo, normale [-0.62,-0.5,0.6]
- [screenshots/35-sposta-frecce-jug.png](screenshots/35-sposta-frecce-jug.png) — Hold5 (jug) in modalità Sposta sullo strapiombo: frecce e popup
- [screenshots/36-sposta-frecce-piede.png](screenshots/36-sposta-frecce-piede.png) — Hold1 (piede) in modalità Sposta sul kicker
- [screenshots/37-piede-al-raccordo.png](screenshots/37-piede-al-raccordo.png) — Hold1 dopo i click verso l'alto: fermo al raccordo kicker/board
- [screenshots/38-profilo-Hold1.png](screenshots/38-profilo-Hold1.png) — Hold1 (foot) di profilo, normale [0,0,1]
- [screenshots/39-drag-kicker-strapiombo.png](screenshots/39-drag-kicker-strapiombo.png) — Hold3 (piede) trascinato dal kicker allo strapiombo
- [screenshots/40-drag-volume-pannello.png](screenshots/40-drag-volume-pannello.png) — Hold7 (crimp) trascinato dal fianco del cuneo al pannello
- [screenshots/41-drag-pannello-volume.png](screenshots/41-drag-pannello-volume.png) — Hold5 (jug) trascinato dal pannello al fianco del cuneo: ok
- [screenshots/42-volume-bordo.png](screenshots/42-volume-bordo.png) — Hold8 (crimp) spinto a click verso il bordo della faccia alta della piramide
- [screenshots/43-profilo-Hold14.png](screenshots/43-profilo-Hold14.png) — Hold14 (rail) di profilo, normale [0,-0.64,0.77]
- [screenshots/44-ruota-pinza.png](screenshots/44-ruota-pinza.png) — Hold10 (pinza) ruotata: maniglie di rotazione
- [screenshots/45-ruota-sotto-cuneo.png](screenshots/45-ruota-sotto-cuneo.png) — Hold9 (sloper) ruotata sulla faccia del cuneo rivolta in basso
- [screenshots/46-macro-maniglie.png](screenshots/46-macro-maniglie.png) — Hold12 (macro): popup e frecce con una presa grande
- [screenshots/47-ruota-oltre-tetto.png](screenshots/47-ruota-oltre-tetto.png) — Hold16 (horn) in rotazione sulla faccia oltre l'orizzontale
- [screenshots/48-sovrapposizione-rifiutata.png](screenshots/48-sovrapposizione-rifiutata.png) — Dopo il tentativo di trascinare Hold2 sopra Hold1
- [screenshots/49-prese-a-contatto.png](screenshots/49-prese-a-contatto.png) — Hold2 portata a click contro Hold1
- [screenshots/50-sgancio-Hold19.png](screenshots/50-sgancio-Hold19.png) — Hold19 appena sganciata (stessa inquadratura)
- [screenshots/51-sgancio-Hold16.png](screenshots/51-sgancio-Hold16.png) — Hold16 appena sganciata (stessa inquadratura)
- [screenshots/52-sgancio-Hold5.png](screenshots/52-sgancio-Hold5.png) — Hold5 appena sganciata (stessa inquadratura)
- [screenshots/53-dopo-riagganci.png](screenshots/53-dopo-riagganci.png) — Dopo sgancia/riaggancia
- [screenshots/54-aggancio-su-presa.png](screenshots/54-aggancio-su-presa.png) — Tentativo di agganciare il blob sopra la pinza
- [screenshots/55-raccordo-concavo.png](screenshots/55-raccordo-concavo.png) — Blob sul raccordo kicker/board: wall-collision
- [screenshots/56-profilo-Hold13.png](screenshots/56-profilo-Hold13.png) — Hold13 (blob) di profilo, normale [0,0.77,0.64]
- [screenshots/57-aggancio-Hold2-R_2.png](screenshots/57-aggancio-Hold2-R_2.png) — Hold2 (foot) su R/2: agganciata
- [screenshots/61-camera-da-sotto.png](screenshots/61-camera-da-sotto.png) — Camera sotto lo strapiombo che guarda verso l'alto
- [screenshots/62-camera-zoom-avanti.png](screenshots/62-camera-zoom-avanti.png) — Zoom in avanti da sotto
- [screenshots/63-profilo-finale.png](screenshots/63-profilo-finale.png) — Tracciatura di profilo
- [screenshots/64-export-frontale-schermo.png](screenshots/64-export-frontale-schermo.png) — Schermo al momento dell'export frontale
- [screenshots/guida-frontale.jpg](screenshots/guida-frontale.jpg) — JPG Genera immagine — frontale
- [screenshots/guida-dal-basso.jpg](screenshots/guida-dal-basso.jpg) — JPG Genera immagine — dal basso, perpendicolare alla board
- [screenshots/65-finale.png](screenshots/65-finale.png) — Stato finale

## Esito dopo le correzioni (2026-12-09)

Riesecuzione di `scenario.mjs` contro l'app con le correzioni `DEC-030`/`DEC-031` (backend `api-publish-2`). Due esecuzioni complete; quella di riferimento (`REPORT.md`, `results.json`, `screenshots/`) è la seconda. Lo storico è in `results-prima.json`, `REPORT-prima.md`, `screenshots-prima/`.

### Numeri prima/dopo

| | Prima | Dopo (esec. 1) | Dopo (esec. 2, riferimento) |
|---|---|---|---|
| Azioni | 152 | 130 | 130 |
| Riuscite | 145 | 123 | 123 |
| Esiti KO | 7 | 7 | 7 |
| Rifiuti per motivo | hold-collision 3, path-unresolved 2, wall-collision 1, not-in-catalog 1 | hold-collision 3, wall-collision 2, normal-limit 1, not-in-catalog 1 | uguale all'esec. 1 |
| Errori console/rete | 0 | 0 | 0 |
| Durata totale | 947 s | 759 s | 700 s |
| Ricerca della presa libera fuori vista (`bringFree`) | 24 mire, 167 s | 2 mire, 14 s | 2 mire, 13 s |
| `Utilizza` riusciti con presa in vista e popup visibile | non misurato (22 su 22 fuori vista) | 22/22 | 22/22 |

Le 22 azioni in meno sono le mire di ricerca che non servono più. Le 2 rimaste non riguardano `Utilizza`: dopo l'aggancio rifiutato di Hold13 il kit preme Escape, la presa viene deselezionata e resta dov'era nata mentre la camera si è spostata. Il tempo totale scende di 247 s.

### Difetti della prima analisi

| Id | Difetto | Stato | Evidenza (esecuzione 2) |
|---|---|---|---|
| 1 | `Utilizza`: presa fuori vista, senza popup | **RISOLTO** | 22 `Utilizza` su 22 con presa in vista (`inView`) e popup visibile; nessuna ricerca dopo `Utilizza`. |
| 2 | La freccia "su" copre `Sgancia` | **RISOLTO** | Misura DOM su jug, piede, pinza in Ruota e macro: "nessuna" sovrapposizione; ogni maniglia è in primo piano sul proprio centro. Visivo: `46-macro-maniglie`. |
| 3 | Arresto a click contro un raccordo riportato come `path-unresolved` | **RISOLTO** | Hold8 su P/2: 19/30 passi, `wall-collision`, "Movimento arrestato al contatto con la parete.", `blocker: wall`. Hold1 dal kicker al 40°: 19/25 passi, ora `normal-limit` con "…per passare su un'altra faccia usa il trascinamento." (prima `path-unresolved`). |
| 4 | `lastPoseDiagnostic` non descrive l'arresto contro una presa | **RISOLTO** | Hold2 verso Hold1: 6/8 passi, `hold-collision`, diagnostica `blocker: "hold"` (prima `null`). Distanza finale fra i contatti 22,5 mm, come prima. |
| 5 | Prese inclinate sulle facce oblique (P/1, P/3 ±11,3°) | **RISOLTO** | Roll 0° e upErr 0° su tutti i 25 agganci, compresi P/1 (Hold18) e P/3 (Hold17). Visivo: `34-profilo-Hold17` (dual dritta sulla faccia obliqua). |
| 6 | Frecce lontane dal macro ruotato | **NON RISOLTO** (non affrontato) | Macro Hold12 ruotato di 45°: frecce a 232–248 px dal contatto, semiassi del macro a schermo 148 × 96 px. Le frecce stanno circa 85–140 px oltre il bordo della presa (`46-macro-maniglie`). La causa resta il riquadro a schermo allineato agli assi (`interaction/holdOverlay.ts:376-382`). |
| 7 | Le frecce non cambiano pannello | **LIMITE NOTO**, messaggio migliorato | Vedi 3: arresto `normal-limit` con suggerimento del trascinamento; i 4 drag liberi fra facce sono tutti `committed` (errore ≤ 0,5 mm). |
| — | Prese di 2–4 cm poco visibili nel JPG | **LIMITE NOTO NON AFFRONTATO** | `guida-frontale.jpg` e `guida-dal-basso.jpg`: piedi di pochi pixel. |

### Verifica visiva

- `46-macro-maniglie`: popup sopra, freccia ↑ sotto il popup, frecce sinistra/destra lontane dal macro (difetto 6).
- `34-profilo-Hold17`: presa a due corpi appoggiata sulla faccia obliqua della piramide, senza rollio.
- Gli sganci sotto lo strapiombo restano in vista: la nota "Sgancio" riporta `in vista=true` per Hold19, Hold16 e Hold5.

### Modifiche allo scenario

Nessuna correzione necessaria. È stata aggiunta una misura delle frecce del macro ruotato (distanza dal contatto e semiassi a schermo) per il difetto 6. `bringFree` è rimasto: ora serve da misura (si attiva solo se la presa è fuori vista).


## Analisi originale (prima delle correzioni, storico)

Riferita all'esecuzione del 2026-12-09 (14:07–14:22 UTC, backend `api-publish-2`, collider `generatorVersion` 2): 152 azioni, 145 riuscite, 0 errori console/rete, 15 min 52 s. Le sezioni sopra sono rigenerate a ogni esecuzione; questa sezione è scritta a mano (file `ANALISI.md`, accodato da `scenario.mjs`) e i numeri vanno riverificati se lo scenario viene rieseguito con un'app diversa.

### Riaprire la parete a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-2-strapiombo-board --frontend 5192 --backend 5092
# poi aprire http://127.0.0.1:5192  (Ctrl+C per fermare)
# rieseguire lo scenario: node .\wall-2-strapiombo-board\scenario.mjs   (~16 minuti)
```

### Parete e fonti

Colonna unica larga 3,6 m: kicker verticale 0,40 m (B/0), pannello 3,4 m a 40° (B/1), fascia sommitale 0,5 m a 15° (B/2); ingombro 3,60 × 3,49 × 2,31 m, 15 facce, 64 triangoli. Tre volumi sul 40°: cuneo W 0,9×0,8×0,35 (faccia grande a 64° rivolta in basso, mensola sopra), piramide P 1,0×1,0×0,4 (faccia bassa a 79°), prisma R 1,1×0,6×0,45 (faccia bassa oltre l'orizzontale, 96°, faccia alta appoggiata).
Fonti (2 ricerche web): MoonBoard 40° = 2440 × 3174 mm, kickboard 370 mm (moonclimbing.com, "How to build a MoonBoard v2.2"; eu.moonclimbing.com/choose-your-moonboard); Kilter Board 12x12 = 3,66 × 3,66 m più kickboard esposto 0,46–0,91 m, telai 0–70° (settercloset.com/pages/kb-board-sizes; kiltergrips.com/pages/the-kilter-board). Sulle dimensioni dei volumi da spray wall la ricerca non ha dato fonti: le misure dei volumi sono una scelta del test.

### Cosa si vede negli screenshot

- Appoggio: in tutti i profili (27–34, 38, 43, 56) le prese toccano la superficie col retro, senza affondare né restare sospese; errore di posizione e di normale dei 25 agganci riusciti = 0 mm / 0°. Vale anche per la piatta da 6 mm (32), per il corno sulla faccia oltre l'orizzontale (30), per lo sloper sotto il cuneo (29) e sotto la piramide (31), per il blob sulla mensola (56).
- "Alto" della presa: sulle facce con normale nel piano verticale (kicker, 40°, 15°, W/0, W/1, P/0, P/2, R/0) l'asse laterale resta orizzontale (roll 0°) e l'alto segue la salita. Sulla faccia R/1 oltre l'orizzontale l'alto punta verso l'esterno: è la continuazione coerente dell'orientamento sul 40° (il valore `upErr=180°` nelle note è un limite della metrica dello scenario, non un capovolgimento). Sulle facce oblique della piramide (P/1, P/3) la presa nasce ruotata di ±11,3° rispetto all'orizzontale (vedi limite 5).
- Popup e frecce: la freccia "su" copre sempre il 43% del pulsante `Sgancia` (36, 38, 46; vedi difetto 2). Con il piede da 2 cm le quattro frecce restano distinte e cliccabili (36). Con il macro ruotato le frecce sinistra/destra stanno a circa 140 px dal bordo visibile della presa (46).
- Sgancia sotto lo strapiombo (50–52): la presa si stacca di 0,5 m lungo la normale (quindi verso il basso sotto piramide e prisma), resta selezionata, in vista e col popup; non finisce dietro la parete.
- JPG (2560 × 1630): parete, volumi e prese leggibili sia frontale sia dal basso; i piedi da 2–4 cm sono punti di pochi pixel; nessuna annotazione o evidenziazione dei due problemi.

### Classificazione dei 7 esiti non riusciti

| # | Azione | Motivo | Classe |
|---|---|---|---|
| 82 | Hold1, click "su" dal kicker al raccordo (19/25) | `path-unresolved` | (a) arresto corretto, (c) messaggio fuorviante: difetto 3 |
| 90 | Hold8, click "su" fino al bordo alto di P/2 (19/30) | `path-unresolved` | come sopra |
| 105 | Hold2 trascinata sopra Hold1 | `hold-collision` (8,43 mm > 1 mm) | (a) atteso; posa ripristinata |
| 107 | Hold2 a click verso Hold1 (6/8) | `hold-collision` | (a) atteso; ferma a 22,5 mm fra i centri, poi separata |
| 124 | `Utilizza` di Hold6 già in scena | `not-in-catalog` (kit) | (a) una sola istanza per modello, scelta confermata |
| 128 | Hold13 agganciata sopra Hold20 | `hold-collision` (57,9 mm) | (a) atteso |
| 130 | Hold13 a cavallo del raccordo concavo kicker/40° | `wall-collision` (43,19 mm > 5 mm) | (a) corretto |

### Difetti e limiti dell'app (tipo c)

1. **ALTA (usabilità) — la presa presa con `Utilizza` compare fuori vista, senza popup.** 22 `Utilizza` su 22 (più 2 casi dopo un aggancio rifiutato): presa selezionata ma non inquadrata, popup assente, in 6 casi dietro la camera. Il feedback dice solo "HoldN aggiunta alla scena." (screenshot `05` dell'esecuzione precedente; nota "Prese libere fuori vista"). Repro: avvicinarsi al kicker, `Utilizza` su una presa qualsiasi. Causa: la posizione iniziale è fissa, `puntoFrontale + 2 m` lungo +Z, indipendente dalla camera (`scene/wallScene.ts:1513-1524`, `scene/spawnCandidates.ts`); il popup è nascosto se il bounding box della presa è fuori schermo (`interaction/holdOverlay.ts:120`). Nel test la ricerca della presa è costata 167 s su 948 s totali.
2. **MEDIA — la freccia "su" di `Sposta` copre il pulsante `Sgancia`.** Misurato su piede, jug e macro: `up∩Sgancia = 25×27 px` (43% del pulsante), `up∩Ruota = 4×27 px`. La freccia è in primo piano: un click sulla metà destra di `Sgancia` sposta la presa di 1 cm. Causa: popup posto a `top − altezza − 8 px` (`holdOverlay.ts:129`) e freccia "su" a `top − 2.5rem` (`style.css:56`): stessa fascia, stesso centro. Le maniglie di `Ruota` non si sovrappongono.
3. **MEDIA-BASSA — messaggio sbagliato all'arresto contro un raccordo.** Con le frecce a click, contro il raccordo concavo kicker/40° e contro il bordo alto della faccia P/2 l'app dice "Movimento arrestato: impossibile verificare un tratto del percorso." (`reason: path-unresolved`, `lastPoseDiagnostic`: `blocker null`, penetrazione 5 mm = tolleranza 5 mm, `uncertain false`). È un normale contatto con la parete. Causa probabile: `physics/physicsWorld.ts:377` marca `unresolved` quando il margine è esattamente al limite di tolleranza, e `wallScene.ts:1446` lo traduce in quel messaggio.
4. **BASSA — `lastPoseDiagnostic` non descrive l'arresto a click contro un'altra presa**: `reason hold-collision` ma diagnostica `blocker null, penetrazione 0` (resta quella dell'ultima posa valida).
5. **BASSA (usabilità) — sulle facce oblique dei volumi la presa nasce inclinata** (P/1 e P/3: roll ±11,3°, 13,1° dalla linea di salita). Causa: rotazione minima da +Z alla normale (`physics/snapMath.ts:47-52`). Si corregge con `Ruota`.
6. **BASSA (usabilità) — frecce lontane dalle prese grandi ruotate**: posizionate sul bounding box allineato agli assi mondo (`wallScene.ts:1825-1842`); col macro ruotato di 45° stanno a ~140 px dal bordo.
7. **LIMITE — le frecce non cambiano pannello** (`normal-limit` oltre 5°, `wallScene.ts:1013`): dal kicker al 40°, da pannello a volume e sul labbro 40°/15° si passa solo col drag libero, che ha funzionato in tutti e 4 i casi (errore 0 mm). L'interfaccia non lo suggerisce.

### Usabilità dal punto di vista del tracciatore

- Il flusso reale è: `Utilizza` → cercare la presa → `Aggancia` → tornare al punto → click. La ricerca è il costo principale (limite 1).
- Aggancio preciso e prevedibile su tutte le superfici provate, comprese le facce rivolte in basso e i fianchi piccoli dei volumi (W/3, R/2 da 0,13 m²).
- Rifiuti chiari e reversibili: sovrapposizioni e raccordo concavo rifiutati col motivo giusto, presa rimasta dov'era. `Escape` a metà drag e durante il targeting riporta tutto allo stato precedente.
- Rotazione a click (1°) e a drag regolari anche sotto il cuneo e oltre l'orizzontale; nessun rifiuto.
- `Rimuovi` e riuso funzionano (Hold13, Hold2); `Dettagli` funziona per macro, piede e presa a due corpi.
- La presa a due corpi (dual) si seleziona solo cliccando su uno dei due corpi, non nel vuoto fra i due: comportamento naturale.

### Kit: problemi incontrati e aggirati nello scenario

- `user-sim.mjs` `clickMenu`/`attachAt`: se la presa libera è fuori vista lo zoom indietro non basta e l'azione fallisce con `menu-hidden` (3 falsi rifiuti nell'esecuzione dell'agente precedente). Aggirato con `bringFree` nello scenario.
- `user-sim.mjs` `select`: clicca sul punto di contatto, che per la presa `dual` cade nel vuoto fra i due corpi (`select-failed`). Aggirato cliccando su un corpo.
- `wall-builder.mjs:38`: `tiltDeg = asin(-ny)` satura a 90°: la faccia R/1 (96,3°) risulta 83,69°.
- `aimAt` su un punto della superficie visto di taglio o sotto un volume dà `target-occluded`: nello scenario i punti delle viste d'insieme sono sollevati dalla superficie.

### Non coperto

Faccia W/2 (simmetrica di W/3) e R/3 (simmetrica di R/2); pavimento e bordi laterali della parete; prese con collider `Failed` (tutte e 20 `Ready`, nessun `colliderFailureReason`).
