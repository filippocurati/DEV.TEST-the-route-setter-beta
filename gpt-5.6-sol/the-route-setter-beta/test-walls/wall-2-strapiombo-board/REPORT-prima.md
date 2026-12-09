# Report scenario: wall-2-strapiombo-board

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-2-strapiombo-board`
- Eseguito: 2026-12-09T14:07:05.428Z → 2026-12-09T14:22:52.694Z
- Azioni: 145/152 riuscite; errori console/rete: 0
- Parete: 15 facce, 64 triangoli, dimensioni 3.60 × 3.49 × 2.31 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| aim | 46/46 (100%) | - |
| use | 22/23 (96%) | not-in-catalog×1 |
| attach | 25/27 (93%) | hold-collision×1, wall-collision×1 |
| focus | 12/12 (100%) | - |
| move-click | 5/8 (63%) | path-unresolved×2, hold-collision×1 |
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
| foot | 17/20 (85%) | path-unresolved×1, hold-collision×2 |
| jug | 11/12 (92%) | not-in-catalog×1 |
| sloper | 8/8 (100%) | - |
| crimp | 5/6 (83%) | path-unresolved×1 |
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
| panel B | 18/21 (86%) | path-unresolved×1, hold-collision×1, wall-collision×1 |
| volume-face W | 4/4 (100%) | - |
| volume-face R | 4/4 (100%) | - |
| volume-face P | 4/5 (80%) | path-unresolved×1 |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| path-unresolved | 0/2 (0%) | path-unresolved×2 |
| hold-collision | 0/3 (0%) | hold-collision×3 |
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |
| wall-collision | 0/1 (0%) | wall-collision×1 |

## Note

- Fonti proporzioni: MoonBoard 40° = 2440 × 3174 mm, kickboard 370 mm (https://moonclimbing.com/media/moonboard-pdf/How-to-build-a-MoonBoard_v2.2.pdf, https://eu.moonclimbing.com/choose-your-moonboard); Kilter Board 12x12 = 3,66 × 3,66 m + kickboard 0,46–0,91 m, 0–70° (https://settercloset.com/pages/kb-board-sizes, https://kiltergrips.com/pages/the-kilter-board). Parete di test: 3,6 m di larghezza, kicker 0,40 m verticale, pannello 3,4 m a 40°, fascia 0,5 m a 15°, 3 volumi (cuneo 0,9×0,8×0,35; piramide 1,0×1,0×0,4; prisma 1,1×0,6×0,45).
- Facce parete: B/0 (panel, tilt 0°, 1.44 m²); B/1 (panel, tilt 40°, 12.24 m²); B/2 (panel, tilt 15°, 1.80 m²); W/0 (volume-face, tilt 63.63°, 0.79 m²); W/1 (volume-face, tilt -50°, 0.32 m²); W/2 (volume-face, tilt 0°, 0.14 m²); W/3 (volume-face, tilt 0°, 0.14 m²); P/0 (volume-face, tilt 78.66°, 0.32 m²); P/1 (volume-face, tilt 30.13°, 0.32 m²); P/2 (volume-face, tilt 1.34°, 0.32 m²); P/3 (volume-face, tilt 30.13°, 0.32 m²); R/0 (volume-face, tilt -16.31°, 0.59 m²); R/1 (volume-face, tilt 83.69°, 0.59 m²); R/2 (volume-face, tilt 0°, 0.13 m²); R/3 (volume-face, tilt 0°, 0.13 m²)
- Avvio stack (backend + collider + Vite): 3759 ms
- Collider: Hold1=Ready, Hold2=Ready, Hold3=Ready, Hold4=Ready, Hold5=Ready, Hold6=Ready, Hold7=Ready, Hold8=Ready, Hold9=Ready, Hold10=Ready, Hold11=Ready, Hold12=Ready, Hold13=Ready, Hold14=Ready, Hold15=Ready, Hold16=Ready, Hold17=Ready, Hold18=Ready, Hold19=Ready, Hold20=Ready
- Apertura pagina fino a "Parete pronta": 6710 ms
- Sovrapposizione maniglie/popup per Hold5 (jug): up∩detach=25×27px (43% del pulsante); up∩rotate=4×27px (8% del pulsante); elemento in primo piano al centro delle maniglie: up→up, left→left, right→right, down→down; maniglia 32px, popup 361×38px
- Sovrapposizione maniglie/popup per Hold1 (foot): up∩detach=25×27px (43% del pulsante); up∩rotate=4×27px (8% del pulsante); elemento in primo piano al centro delle maniglie: up→up, left→left, right→right, down→down; maniglia 32px, popup 361×38px
- Click "su" del piede dal kicker verso lo strapiombo: applicati 19/25, esito path-unresolved (Movimento arrestato: impossibile verificare un tratto del percorso.) {"blocker":null,"penetrationMm":5,"toleranceMm":5,"uncertain":false}; contatto finale [-1.06,0.398,0]
- Click "su" di Hold8 sulla faccia P/2: applicati 19/30, esito path-unresolved (Movimento arrestato: impossibile verificare un tratto del percorso.) {"blocker":null,"penetrationMm":5,"toleranceMm":5,"uncertain":false}
- Listello sul labbro convesso 40°/15°: accettato {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":265.5,"positionErrorMm":0,"normalErrorDeg":0}
- Sovrapposizione maniglie/popup per Hold10 (pinch): nessuna; elemento in primo piano al centro delle maniglie: counterclockwise→counterclockwise, clockwise→clockwise; maniglia 32px, popup 361×38px
- Sovrapposizione maniglie/popup per Hold12 (macro): up∩detach=25×27px (43% del pulsante); up∩rotate=4×27px (8% del pulsante); elemento in primo piano al centro delle maniglie: up→up, left→left, right→right, down→down; maniglia 32px, popup 361×38px
- Sovrapposizione Hold2→Hold1 con drag: hold-collision {"blocker":"hold","penetrationMm":8.43,"toleranceMm":1,"uncertain":false}; posa ripristinata: true
- Click di Hold2 verso Hold1 (partenza a 8 cm): applicati 6/8, esito hold-collision (Movimento arrestato al contatto con un'altra presa.); distanza finale fra i punti di contatto 22.5 mm; lastPoseDiagnostic {"blocker":null,"penetrationMm":0,"toleranceMm":1,"uncertain":false}
- Sgancio Hold19 (sloper) da [0.65,1.36,0.98] normale [0,-0.98,0.2]: libera in [0.65,0.87,1.08], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Sgancio Hold16 (horn) da [-0.72,2.17,1.78] normale [0,-0.99,-0.11]: libera in [-0.72,1.68,1.73], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Sgancio Hold5 (jug) da [-0.56,1.21,0.83] normale [1,0,0]: libera in [-0.06,1.21,0.83], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Aggancio di Hold13 (blob) sopra Hold20: hold-collision {"blocker":"hold","penetrationMm":57.9,"toleranceMm":1,"uncertain":false}
- Blob sul raccordo concavo kicker/board: wall-collision {"blocker":"wall","penetrationMm":43.19,"toleranceMm":5,"uncertain":false}
- Stato finale: Hold1=attached, Hold5=attached, Hold9=attached, Hold7=attached, Hold10=attached, Hold16=attached, Hold11=attached, Hold14=attached, Hold3=attached, Hold4=attached, Hold6=attached, Hold12=attached, Hold17=attached, Hold19=attached, Hold8=attached, Hold18=attached, Hold15=attached, Hold20=attached, Hold13=attached, Hold2=attached
- Prese libere fuori vista dopo Utilizza/Sgancia/rifiuto (24): Hold1 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0,-1.52,4.93], davanti alla camera=true, selezionata=true, popup visibile=false | Hold2 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-1.08,0.2,1.25], davanti alla camera=false, selezionata=true, popup visibile=false | Hold5 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-0.54,0.24,1.2], davanti alla camera=false, selezionata=true, popup visibile=false | Hold9 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-0.29,-0.48,1.69], davanti alla camera=true, selezionata=true, popup visibile=false | Hold7 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-1.01,-0.55,1.59], davanti alla camera=true, selezionata=true, popup visibile=false | Hold10 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0.84,1.21,0.83], davanti alla camera=true, selezionata=true, popup visibile=false | Hold16 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-1.55,0.67,2.58], davanti alla camera=true, selezionata=true, popup visibile=false | Hold11 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-0.72,0.41,1.43], davanti alla camera=true, selezionata=true, popup visibile=false | Hold14 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-0.6,2.91,3.7], davanti alla camera=true, selezionata=true, popup visibile=false | Hold3 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0.07,-0.79,4.07], davanti alla camera=true, selezionata=true, popup visibile=false | Hold4 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0.72,0.16,1.2], davanti alla camera=false, selezionata=true, popup visibile=false | Hold6 (dopo Utilizza): presa in [0,1.74,3.13], camera in [1.08,0.02,1.17], davanti alla camera=false, selezionata=true, popup visibile=false | Hold12 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0.36,-0.42,1.77], davanti alla camera=true, selezionata=true, popup visibile=false | Hold17 (dopo Utilizza): presa in [0,1.74,3.13], camera in [1.3,-0.39,2.2], davanti alla camera=true, selezionata=true, popup visibile=false | Hold19 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-0.81,0.71,2.27], davanti alla camera=true, selezionata=true, popup visibile=false | Hold8 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0.65,-0.4,1.34], davanti alla camera=true, selezionata=true, popup visibile=false | Hold18 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0.65,1.83,3.3], davanti alla camera=true, selezionata=true, popup visibile=false | Hold15 (dopo Utilizza): presa in [0,1.74,3.13], camera in [2.17,0.66,2.32], davanti alla camera=true, selezionata=true, popup visibile=false | Hold20 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0,0.79,2.82], davanti alla camera=true, selezionata=true, popup visibile=false | Hold13 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0.9,1.54,3.4], davanti alla camera=true, selezionata=true, popup visibile=false | Hold13 (dopo Utilizza): presa in [0,1.74,3.13], camera in [0.72,2.79,4.72], davanti alla camera=true, selezionata=true, popup visibile=false | Hold13 (dopo aggancio rifiutato): presa in [0,1.74,3.13], camera in [0.9,1.54,3.4], davanti alla camera=true, selezionata=false, popup visibile=false | Hold13 (prima della mensola): presa in [0,1.74,3.13], camera in [0,-0.56,1.15], davanti alla camera=false, selezionata=false, popup visibile=false | Hold2 (dopo Utilizza): presa in [0,1.74,3.13], camera in [-0.98,0.38,2.5], davanti alla camera=false, selezionata=true, popup visibile=false
- Tolleranze attive (mm): {"wall":5,"holds":1}
- Orientamento delle prese agganciate (rollDeg = inclinazione dell'asse laterale della presa rispetto all'orizzontale; upErrDeg = angolo fra "alto" della presa e direzione di salita sulla superficie): Hold1 foot su B/0 n=[0,0,1] roll=0° upErr=0°; Hold2 foot su B/0 n=[0,0,1] roll=0° upErr=0°; Hold5 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold9 sloper su W/0 n=[0,-0.896,0.444] roll=0° upErr=0°; Hold7 crimp su W/3 n=[1,0,0] roll=0° upErr=0°; Hold10 pinch su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold16 horn su R/1 n=[0,-0.994,-0.11] roll=0° upErr=180°; Hold11 pocket su R/0 n=[0,0.281,0.96] roll=0° upErr=0°; Hold14 rail su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold3 foot su B/0 n=[0,0,1] roll=0° upErr=0°; Hold4 foot su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold6 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold12 macro su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold17 dual su P/3 n=[-0.625,-0.502,0.598] roll=-11.3° upErr=13.1°; Hold19 sloper su P/0 n=[0,-0.98,0.197] roll=0° upErr=0°; Hold8 crimp su P/2 n=[0,-0.023,1] roll=0° upErr=0°; Hold18 duotex su P/1 n=[0.625,-0.502,0.598] roll=11.3° upErr=13.1°; Hold15 flat su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold20 pinch su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold13 blob su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold19 sloper su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold16 horn su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold5 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold13 blob su W/1 n=[0,0.766,0.643] roll=0° upErr=0°; Hold2 foot su R/2 n=[1,0,0] roll=0° upErr=0°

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
| 1 | open | - | - | OK | - | 1127 | `{"triMeshTriangles":64,"wallCenter":[0,1.744,1.157],"wallMaxDimension":3.6,"catalogCount":20}` |
| 2 | aim (profilo parete) | - | - | OK | - | 3356 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":6.34}` |
| 3 | aim (vista dal basso) | - | - | OK | - | 5573 | `{"screen":[951.9,487.7],"viewAngleDeg":0,"distance":5.007}` |
| 4 | use | Hold1 foot | - | OK | - | 494 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 5 | aim (ricerca di Hold1 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 2408 | `{"screen":[952.5,487.7],"viewAngleDeg":0,"distance":3.136}` |
| 6 | attach | Hold1 foot | B/0 | OK | - | 5736 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.08,0.2,0],"faceId":"B/0","viewAngleDeg":0.2,"cameraDistance":1.253,"shadowVisible":true,"co...` |
| 7 | use | Hold2 foot | - | OK | - | 375 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 8 | aim (ricerca di Hold2 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 11755 | `{"screen":[951.2,487.7],"viewAngleDeg":0.1,"distance":3}` |
| 9 | attach | Hold2 foot | B/0 | OK | - | 4683 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.54,0.24,0],"faceId":"B/0","viewAngleDeg":0.1,"cameraDistance":1.202,"shadowVisible":true,"c...` |
| 10 | use | Hold5 jug | - | OK | - | 363 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 11 | aim (ricerca di Hold5 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 8844 | `{"screen":[951,487.7],"viewAngleDeg":0.1,"distance":3}` |
| 12 | attach | Hold5 jug | B/1 | OK | - | 6634 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.288,0.7125,0.2623],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":1.863,"shadowVisible"...` |
| 13 | use | Hold9 sloper | - | OK | - | 397 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 14 | aim (ricerca di Hold9 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 5325 | `{"screen":[952.2,487.7],"viewAngleDeg":0,"distance":2.997}` |
| 15 | attach | Hold9 sloper | W/0 | OK | - | 9709 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.008,1.0689,0.7897],"faceId":"W/0","viewAngleDeg":0.1,"cameraDistance":1.804,"shadowVisible"...` |
| 16 | use | Hold7 crimp | - | OK | - | 367 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 17 | aim (ricerca di Hold7 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 9618 | `{"screen":[952.6,487.7],"viewAngleDeg":0,"distance":3}` |
| 18 | attach | Hold7 crimp | W/3 | OK | - | 10813 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.558,1.2085,0.8307],"faceId":"W/3","viewAngleDeg":0.1,"cameraDistance":1.399,"shadowVisible"...` |
| 19 | use | Hold10 pinch | - | OK | - | 413 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 20 | aim (ricerca di Hold10 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 5427 | `{"screen":[949.9,487.8],"viewAngleDeg":0.2,"distance":3.005}` |
| 21 | attach | Hold10 pinch | B/1 | OK | - | 9017 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.548,1.8325,1.202],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.801,"shadowVisible":tr...` |
| 22 | use | Hold16 horn | - | OK | - | 395 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 23 | aim (ricerca di Hold16 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 8916 | `{"screen":[953.5,487.7],"viewAngleDeg":0,"distance":2.826}` |
| 24 | attach | Hold16 horn | R/1 | OK | - | 11251 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.72,2.172,1.7806],"faceId":"R/1","viewAngleDeg":5,"cameraDistance":1.8,"shadowVisible":true,...` |
| 25 | use | Hold11 pocket | - | OK | - | 1184 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 26 | aim (ricerca di Hold11 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 7436 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":2.858}` |
| 27 | attach | Hold11 pocket | R/0 | OK | - | 5997 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.61,2.4018,1.9735],"faceId":"R/0","viewAngleDeg":0.3,"cameraDistance":1.802,"shadowVisible":...` |
| 28 | use | Hold14 rail | - | OK | - | 406 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 29 | aim (ricerca di Hold14 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 5481 | `{"screen":[952.5,487.7],"viewAngleDeg":0,"distance":2.861}` |
| 30 | attach | Hold14 rail | B/2 | OK | - | 6924 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.72,3.246,2.2502],"faceId":"B/2","viewAngleDeg":0.2,"cameraDistance":2,"shadowVisible":true,...` |
| 31 | aim (insieme problema A) | - | - | OK | - | 14764 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":4.002}` |
| 32 | use | Hold3 foot | - | OK | - | 513 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 33 | aim (ricerca di Hold3 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 4210 | `{"screen":[953.2,487.7],"viewAngleDeg":0,"distance":3.004}` |
| 34 | attach | Hold3 foot | B/0 | OK | - | 6180 | `{"status":"applied","message":"Presa agganciata.","requested":[0.72,0.16,0],"faceId":"B/0","viewAngleDeg":0,"cameraDistance":1.202,"shadowVisible":true,"cont...` |
| 35 | use | Hold4 foot | - | OK | - | 455 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 36 | aim (ricerca di Hold4 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 10096 | `{"screen":[953,487.7],"viewAngleDeg":0,"distance":3}` |
| 37 | attach | Hold4 foot | B/1 | OK | - | 69339 | `{"status":"applied","message":"Presa agganciata.","requested":[1.08,0.4781,0.0656],"faceId":"B/1","viewAngleDeg":17.7,"cameraDistance":1.199,"shadowVisible":...` |
| 38 | use | Hold6 jug | - | OK | - | 410 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 39 | aim (ricerca di Hold6 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 10857 | `{"screen":[950.7,487.7],"viewAngleDeg":0.1,"distance":3}` |
| 40 | attach | Hold6 jug | B/1 | OK | - | 12134 | `{"status":"applied","message":"Presa agganciata.","requested":[0.36,0.7907,0.3278],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.881,"shadowVisible":tru...` |
| 41 | use | Hold12 macro | - | OK | - | 415 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 42 | aim (ricerca di Hold12 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 6247 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":2.998}` |
| 43 | attach | Hold12 macro | B/1 | OK | - | 18352 | `{"status":"applied","message":"Presa agganciata.","requested":[1.296,1.0251,0.5245],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":2.193,"shadowVisible":...` |
| 44 | use | Hold17 dual | - | OK | - | 427 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 45 | aim (ricerca di Hold17 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 6540 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":3.002}` |
| 46 | attach | Hold17 dual | P/3 | OK | - | 9244 | `{"status":"applied","message":"Presa agganciata.","requested":[0.3147,1.6166,1.1949],"faceId":"P/3","viewAngleDeg":0.1,"cameraDistance":1.801,"shadowVisible"...` |
| 47 | use | Hold19 sloper | - | OK | - | 450 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 48 | aim (ricerca di Hold19 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 6716 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":3}` |
| 49 | attach | Hold19 sloper | P/0 | OK | - | 8860 | `{"status":"applied","message":"Presa agganciata.","requested":[0.648,1.3612,0.9806],"faceId":"P/0","viewAngleDeg":0.2,"cameraDistance":1.802,"shadowVisible":...` |
| 50 | use | Hold8 crimp | - | OK | - | 443 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 51 | aim (ricerca di Hold8 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 6756 | `{"screen":[952.6,487.7],"viewAngleDeg":0,"distance":3}` |
| 52 | attach | Hold8 crimp | P/2 | OK | - | 5936 | `{"status":"applied","message":"Presa agganciata.","requested":[0.648,1.8719,1.4091],"faceId":"P/2","viewAngleDeg":0,"cameraDistance":1.895,"shadowVisible":tr...` |
| 53 | use | Hold18 duotex | - | OK | - | 636 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 54 | aim (ricerca di Hold18 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 6148 | `{"screen":[953.2,487.7],"viewAngleDeg":0,"distance":2.995}` |
| 55 | attach | Hold18 duotex | P/1 | OK | - | 15385 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9813,1.6166,1.1949],"faceId":"P/1","viewAngleDeg":0.3,"cameraDistance":1.896,"shadowVisible"...` |
| 56 | use | Hold15 flat | - | OK | - | 503 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 57 | aim (ricerca di Hold15 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 6619 | `{"screen":[954,487.7],"viewAngleDeg":0.1,"distance":2.994}` |
| 58 | attach | Hold15 flat | B/1 | OK | - | 11147 | `{"status":"applied","message":"Presa agganciata.","requested":[0,2.0148,1.355],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.909,"shadowVisible":true,"c...` |
| 59 | use | Hold20 pinch | - | OK | - | 587 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 60 | aim (ricerca di Hold20 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 6081 | `{"screen":[952.5,487.7],"viewAngleDeg":0,"distance":2.999}` |
| 61 | attach | Hold20 pinch | B/1 | OK | - | 6044 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9,2.7441,1.9669],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.871,"shadowVisible":true...` |
| 62 | use | Hold13 blob | - | OK | - | 804 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 63 | aim (ricerca di Hold13 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 7904 | `{"screen":[952.4,487.7],"viewAngleDeg":0,"distance":2.996}` |
| 64 | attach | Hold13 blob | B/2 | OK | - | 5732 | `{"status":"applied","message":"Presa agganciata.","requested":[0.72,3.4392,2.3019],"faceId":"B/2","viewAngleDeg":0.1,"cameraDistance":1.994,"shadowVisible":t...` |
| 65 | aim (insieme problema B) | - | - | OK | - | 19532 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":3.998}` |
| 66 | aim (insieme dal basso) | - | - | OK | - | 13318 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":5.495}` |
| 67 | aim (profilo Hold1) | - | - | OK | - | 8923 | `{"screen":[949.9,487.7],"viewAngleDeg":0.2,"distance":0.698}` |
| 68 | aim (profilo Hold5) | - | - | OK | - | 6999 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.708}` |
| 69 | aim (profilo Hold9) | - | - | OK | - | 12477 | `{"screen":[949.4,487.2],"viewAngleDeg":0.2,"distance":0.708}` |
| 70 | aim (profilo Hold16) | - | - | OK | - | 18458 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.708}` |
| 71 | aim (profilo Hold19) | - | - | OK | - | 13572 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.7}` |
| 72 | aim (profilo Hold15) | - | - | OK | - | 2572 | `{"screen":[952.2,487.9],"viewAngleDeg":0.1,"distance":0.684}` |
| 73 | aim (profilo Hold12) | - | - | OK | - | 15402 | `{"screen":[947.9,487.2],"viewAngleDeg":0.3,"distance":1.1}` |
| 74 | aim (profilo Hold17) | - | - | OK | - | 12503 | `{"screen":[951.6,487.7],"viewAngleDeg":0.1,"distance":0.711}` |
| 75 | focus | Hold5 jug | - | OK | - | 13035 | `{"screen":[951.9,487.7],"viewAngleDeg":0,"distance":1.503}` |
| 76 | move-click:right | Hold5 jug | - | OK | - | 1380 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 77 | move-click:up | Hold5 jug | - | OK | - | 576 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 78 | move-drag-arrow:left | Hold5 jug | - | OK | - | 1574 | `{"status":"committed","message":"Spostamento applicato.","pixels":90,"previewActive":true,"shadowVisible":true,"movedMm":125.85}` |
| 79 | move-drag-free | Hold5 jug | - | OK | - | 1664 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":182.01}` |
| 80 | focus | Hold1 foot | - | OK | - | 4830 | `{"screen":[949.2,487.8],"viewAngleDeg":0.2,"distance":1.002}` |
| 81 | move-click:right | Hold1 foot | - | OK | - | 726 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 82 | move-click:up (click fino al raccordo kicker→board) | Hold1 foot | B/0 | KO | path-unresolved | 3057 | `{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","requested":25,"applied":19,"movedMm":198.02,"results":["...` |
| 83 | aim (profilo Hold1) | - | - | OK | - | 4608 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.5}` |
| 84 | aim (vista raccordo) | - | - | OK | - | 6023 | `{"screen":[949.9,487.7],"viewAngleDeg":0.2,"distance":2.202}` |
| 85 | move-drag-free (drag kicker→strapiombo) | Hold3 foot | B/1 | OK | - | 1416 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":449.17,"positionErrorMm":0,"normalErrorDeg":0}` |
| 86 | aim (vista cuneo di tre quarti) | - | - | OK | - | 11419 | `{"screen":[951.8,487.6],"viewAngleDeg":0.1,"distance":2.597}` |
| 87 | move-drag-free (drag volume→pannello) | Hold7 crimp | B/1 | OK | - | 2402 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":435.89,"positionErrorMm":0,"normalErrorDeg":0}` |
| 88 | move-drag-free (drag pannello→volume) | Hold5 jug | W/3 | OK | - | 2017 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":718.16,"positionErrorMm":0,"normalErrorDeg":0}` |
| 89 | focus | Hold8 crimp | - | OK | - | 13851 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":1.3}` |
| 90 | move-click:up (click fino al bordo della faccia del volume) | Hold8 crimp | P/2 | KO | path-unresolved | 3547 | `{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","requested":30,"applied":19,"movedMm":193.46,"results":["...` |
| 91 | focus | Hold14 rail | - | OK | - | 11879 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.999}` |
| 92 | move-drag-free (drag sul labbro convesso) | Hold14 rail | B/1 | OK | - | 1738 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":265.5,"positionErrorMm":0,"normalErrorDeg":0}` |
| 93 | aim (profilo Hold14) | - | - | OK | - | 4508 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":0.899}` |
| 94 | focus | Hold10 pinch | - | OK | - | 10295 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.403}` |
| 95 | rotate-click:clockwise | Hold10 pinch | - | OK | - | 1618 | `{"status":"applied","requested":10,"applied":10,"twistDeltaDeg":-10}` |
| 96 | rotate-drag | Hold10 pinch | - | OK | - | 1872 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":80,"previewDeg":-80,"twistDeltaDeg":-80}` |
| 97 | focus | Hold9 sloper | - | OK | - | 11172 | `{"screen":[952,487.8],"viewAngleDeg":0,"distance":1.416}` |
| 98 | rotate-click:counterclockwise | Hold9 sloper | - | OK | - | 927 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":5}` |
| 99 | rotate-drag | Hold9 sloper | - | OK | - | 1483 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-60,"previewDeg":59.99999999999999,"twistDeltaDeg":60}` |
| 100 | focus | Hold12 macro | - | OK | - | 16875 | `{"screen":[951.5,487.4],"viewAngleDeg":0.1,"distance":2.093}` |
| 101 | rotate-drag | Hold12 macro | - | OK | - | 1523 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":45,"previewDeg":-45,"twistDeltaDeg":-45}` |
| 102 | move-click:left | Hold12 macro | - | OK | - | 578 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 103 | rotate-click:clockwise | Hold16 horn | R/1 | OK | - | 11291 | `{"status":"applied","requested":3,"applied":3,"twistDeltaDeg":-3}` |
| 104 | focus | Hold2 foot | - | OK | - | 5379 | `{"screen":[952.2,487.7],"viewAngleDeg":0,"distance":1.201}` |
| 105 | move-drag-free (drag SOPRA Hold1 (atteso rifiuto)) | Hold2 foot | - | KO | hold-collision | 1816 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"movedMm":0,"positionErrorMm":543.5,"normal...` |
| 106 | move-drag-free (drag a 8 cm da Hold1) | Hold2 foot | - | OK | - | 1170 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":462.66,"positionErrorMm":0,"normalErrorDeg":0}` |
| 107 | move-click:left (click verso Hold1 (atteso arresto)) | Hold2 foot | - | KO | hold-collision | 1020 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":8,"applied":6,"movedMm":63.17,"results":["applied","blocked:h...` |
| 108 | move-click:right (separazione) | Hold2 foot | - | OK | - | 991 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 109 | escape-mid-drag | Hold2 foot | - | OK | - | 1073 | `{"previewDuringDrag":true,"modeAfterEscape":"idle","modeAfterRelease":"idle","selectedAfter":null,"previewAfter":false,"poseUnchanged":true,"orbitEnabled":true}` |
| 110 | select | Hold6 jug | - | OK | - | 11090 | `{"attempt":1}` |
| 111 | menu:Ruota | - | - | OK | - | 162 | `{"mode":"rotating"}` |
| 112 | escape | - | - | OK | - | 145 | `{}` |
| 113 | focus | Hold19 sloper | - | OK | - | 8868 | `{"screen":[952,487.8],"viewAngleDeg":0.2,"distance":1.999}` |
| 114 | detach | Hold19 sloper | - | OK | - | 348 | `{"status":"applied","message":"Presa sganciata."}` |
| 115 | attach (riaggancio altrove) | Hold19 sloper | B/1 | OK | - | 11480 | `{"status":"applied","message":"Presa agganciata.","requested":[0,2.6399,1.8795],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":1.803,"shadowVisible":true...` |
| 116 | focus | Hold16 horn | - | OK | - | 5496 | `{"screen":[952,488.6],"viewAngleDeg":5.2,"distance":2.003}` |
| 117 | detach | Hold16 horn | - | OK | - | 335 | `{"status":"applied","message":"Presa sganciata."}` |
| 118 | menu:Aggancia | - | - | OK | - | 205 | `{"mode":"attach-targeting"}` |
| 119 | escape (Escape durante il targeting) | - | - | OK | - | 160 | `{}` |
| 120 | attach (riaggancio altrove) | Hold16 horn | B/2 | OK | - | 6986 | `{"status":"applied","message":"Presa agganciata.","requested":[0,3.246,2.2502],"faceId":"B/2","viewAngleDeg":0.2,"cameraDistance":1.8,"shadowVisible":true,"c...` |
| 121 | focus | Hold5 jug | - | OK | - | 13690 | `{"screen":[954.5,487.7],"viewAngleDeg":0.1,"distance":2}` |
| 122 | detach | Hold5 jug | - | OK | - | 333 | `{"status":"applied","message":"Presa sganciata."}` |
| 123 | attach (riaggancio altrove) | Hold5 jug | B/1 | OK | - | 11471 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.288,0.7125,0.2623],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.8,"shadowVisible":tru...` |
| 124 | use (secondo esemplare di una presa già in scena (atteso: non possibile)) | Hold6 jug | - | KO | not-in-catalog | 24 | `{"feedback":"Presa agganciata."}` |
| 125 | remove | Hold13 blob | - | OK | - | 6810 | `{"feedback":"Hold13 riportata nel catalogo."}` |
| 126 | use (riuso dopo Rimuovi) | Hold13 blob | - | OK | - | 414 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 127 | aim (ricerca di Hold13 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 4551 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":3}` |
| 128 | attach (aggancio SOPRA Hold20 (atteso rifiuto)) | Hold13 blob | B/1 | KO | hold-collision | 3866 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[0.9,2.7441,1.9669],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.872,...` |
| 129 | aim (ricerca di Hold13 libera fuori vista (dopo aggancio rifiutato)) | - | - | OK | - | 5323 | `{"screen":[952.4,487.7],"viewAngleDeg":0,"distance":2.998}` |
| 130 | attach (aggancio sul raccordo concavo kicker/board) | Hold13 blob | B/1 | KO | wall-collision | 12387 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[0,0.4,0],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.498,"shadowVisible"...` |
| 131 | aim (ricerca di Hold13 libera fuori vista (prima della mensola)) | - | - | OK | - | 5715 | `{"screen":[952.8,487.7],"viewAngleDeg":0,"distance":3}` |
| 132 | attach (mensola del cuneo) | Hold13 blob | W/1 | OK | - | 17573 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.008,1.3753,1.0468],"faceId":"W/1","viewAngleDeg":22,"cameraDistance":1.498,"shadowVisible":...` |
| 133 | aim (profilo Hold13) | - | - | OK | - | 1922 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.7}` |
| 134 | remove (Rimuovi presa agganciata) | Hold2 foot | - | OK | - | 7328 | `{"feedback":"Hold2 riportata nel catalogo."}` |
| 135 | use | Hold2 foot | - | OK | - | 417 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 136 | aim (ricerca di Hold2 libera fuori vista (dopo Utilizza)) | - | - | OK | - | 8197 | `{"screen":[952.3,487.7],"viewAngleDeg":0,"distance":3}` |
| 137 | attach (riuso sul fianco del prisma) | Hold2 foot | R/2 | OK | - | 9826 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.17,2.3351,1.8196],"faceId":"R/2","viewAngleDeg":0.1,"cameraDistance":1.4,"shadowVisible":tr...` |
| 138 | details | Hold12 macro | - | OK | - | 19708 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\sc...` |
| 139 | details | Hold1 foot | - | OK | - | 5765 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\sc...` |
| 140 | focus | Hold17 dual | - | OK | - | 10242 | `{"screen":[951.8,487.6],"viewAngleDeg":0.1,"distance":1.582}` |
| 141 | details | Hold17 dual | - | OK | - | 1045 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\sc...` |
| 142 | escape | - | - | OK | - | 133 | `{}` |
| 143 | aim (camera sotto lo strapiombo) | - | - | OK | - | 7412 | `{"screen":[952,487.8],"viewAngleDeg":0,"distance":2.998}` |
| 144 | zoom | - | - | OK | - | 365 | `{"camera":[0,-0.828,1.302]}` |
| 145 | zoom | - | - | OK | - | 400 | `{"camera":[0,-2.079,1.616]}` |
| 146 | orbit | - | - | OK | - | 691 | `{"camera":[0.735,-2.079,1.192]}` |
| 147 | pan | - | - | OK | - | 419 | `{}` |
| 148 | aim (profilo finale) | - | - | OK | - | 3455 | `{"screen":[952.4,487.7],"viewAngleDeg":0,"distance":6.001}` |
| 149 | aim (inquadratura frontale) | - | - | OK | - | 1965 | `{"screen":[953.4,487.8],"viewAngleDeg":0,"distance":6.5}` |
| 150 | generate-image (frontale) | - | - | OK | - | 1463 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\screensh...` |
| 151 | aim (inquadratura dal basso) | - | - | OK | - | 4608 | `{"screen":[957.1,490.9],"viewAngleDeg":0.3,"distance":5.498}` |
| 152 | generate-image (dal basso) | - | - | OK | - | 1040 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\screensh...` |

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

## Analisi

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
