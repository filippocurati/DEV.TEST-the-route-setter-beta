# Report scenario: wall-2-strapiombo-board

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-2-strapiombo-board`
- Eseguito: 2026-12-09T09:22:27.200Z → 2026-12-09T09:31:13.781Z
- Azioni: 101/124 riuscite; errori console/rete: 0
- Parete: 15 facce, 64 triangoli, dimensioni 3.60 × 3.49 × 2.31 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| aim | 17/20 (85%) | target-occluded×3 |
| use | 21/22 (95%) | not-in-catalog×1 |
| attach | 21/28 (75%) | menu-hidden×3, wall-collision×2, hold-collision×1, select-failed×1 |
| focus | 9/11 (82%) | not-attached×2 |
| move-click | 4/8 (50%) | path-unresolved×2, not-attached×2 |
| move-drag-arrow | 1/1 (100%) | - |
| move-drag-free | 5/7 (71%) | not-attached×2 |
| rotate-click | 2/3 (67%) | select-failed×1 |
| rotate-drag | 2/3 (67%) | not-attached×1 |
| escape-mid-drag | 0/1 (0%) | not-attached×1 |
| select | 1/1 (100%) | - |
| menu | 2/2 (100%) | - |
| escape | 3/3 (100%) | - |
| detach | 3/3 (100%) | - |
| remove | 1/1 (100%) | - |
| details | 2/3 (67%) | select-failed×1 |
| zoom | 2/2 (100%) | - |
| orbit | 1/1 (100%) | - |
| pan | 1/1 (100%) | - |
| generate-image | 2/2 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 9/17 (53%) | menu-hidden×2, path-unresolved×1, not-attached×5 |
| jug | 11/12 (92%) | not-in-catalog×1 |
| sloper | 5/9 (56%) | menu-hidden×1, wall-collision×1, select-failed×1, not-attached×1 |
| crimp | 5/6 (83%) | path-unresolved×1 |
| pinch | 6/6 (100%) | - |
| horn | 5/5 (100%) | - |
| pocket | 2/2 (100%) | - |
| rail | 3/3 (100%) | - |
| macro | 5/5 (100%) | - |
| dual | 2/3 (67%) | select-failed×1 |
| duotex | 2/2 (100%) | - |
| flat | 2/2 (100%) | - |
| blob | 5/8 (63%) | hold-collision×1, wall-collision×1, select-failed×1 |

### Aggancio per tipo di presa

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 2/4 (50%) | menu-hidden×2 |
| jug | 3/3 (100%) | - |
| sloper | 2/4 (50%) | menu-hidden×1, wall-collision×1 |
| crimp | 2/2 (100%) | - |
| pinch | 2/2 (100%) | - |
| horn | 2/2 (100%) | - |
| pocket | 1/1 (100%) | - |
| rail | 1/1 (100%) | - |
| macro | 1/1 (100%) | - |
| dual | 1/1 (100%) | - |
| duotex | 1/1 (100%) | - |
| flat | 1/1 (100%) | - |
| blob | 2/5 (40%) | hold-collision×1, wall-collision×1, select-failed×1 |

### Per pannello / volume

| Superficie | Successi | Motivi di rifiuto |
|---|---|---|
| panel B | 17/21 (81%) | wall-collision×2, path-unresolved×1, hold-collision×1 |
| volume-face W | 2/2 (100%) | - |
| volume-face R | 3/3 (100%) | - |
| volume-face P | 4/5 (80%) | path-unresolved×1 |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| target-occluded | 0/3 (0%) | target-occluded×3 |
| menu-hidden | 0/3 (0%) | menu-hidden×3 |
| wall-collision | 0/2 (0%) | wall-collision×2 |
| path-unresolved | 0/2 (0%) | path-unresolved×2 |
| not-attached | 0/8 (0%) | not-attached×8 |
| select-failed | 0/3 (0%) | select-failed×3 |
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |
| hold-collision | 0/1 (0%) | hold-collision×1 |

## Note

- Facce parete: B/0 (panel, tilt 0°, 1.44 m²); B/1 (panel, tilt 40°, 12.24 m²); B/2 (panel, tilt 15°, 1.80 m²); W/0 (volume-face, tilt 63.63°, 0.79 m²); W/1 (volume-face, tilt -50°, 0.32 m²); W/2 (volume-face, tilt 0°, 0.14 m²); W/3 (volume-face, tilt 0°, 0.14 m²); P/0 (volume-face, tilt 78.66°, 0.32 m²); P/1 (volume-face, tilt 30.13°, 0.32 m²); P/2 (volume-face, tilt 1.34°, 0.32 m²); P/3 (volume-face, tilt 30.13°, 0.32 m²); R/0 (volume-face, tilt -16.31°, 0.59 m²); R/1 (volume-face, tilt 83.69°, 0.59 m²); R/2 (volume-face, tilt 0°, 0.13 m²); R/3 (volume-face, tilt 0°, 0.13 m²)
- Avvio stack (backend + collider + Vite): 2666 ms
- Collider: Hold1=Ready, Hold2=Ready, Hold3=Ready, Hold4=Ready, Hold5=Ready, Hold6=Ready, Hold7=Ready, Hold8=Ready, Hold9=Ready, Hold10=Ready, Hold11=Ready, Hold12=Ready, Hold13=Ready, Hold14=Ready, Hold15=Ready, Hold16=Ready, Hold17=Ready, Hold18=Ready, Hold19=Ready, Hold20=Ready
- Apertura pagina fino a "Parete pronta": 3485 ms
- Aggancio rifiutato: Hold2 (foot) su B/0 @[-0.54,0.24,0] → menu-hidden {}
- Aggancio rifiutato: Hold9 (sloper) su W/0 @[-1.008,1.069,0.79] → menu-hidden {}
- Aggancio rifiutato: Hold4 (foot) su B/1 @[1.08,0.478,0.066] → menu-hidden {}
- Click "su" del piede dal kicker verso lo strapiombo: applicati 19/25, esito path-unresolved (Movimento arrestato: impossibile verificare un tratto del percorso.)
- Click "su" di Hold8 sulla faccia P/2: applicati 19/30, esito path-unresolved (Movimento arrestato: impossibile verificare un tratto del percorso.) {"blocker":null,"penetrationMm":5,"toleranceMm":5,"uncertain":false}
- Listello sul labbro convesso 40°/15°: accettato {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":265.5,"positionErrorMm":0,"normalErrorDeg":0}
- Sovrapposizione Hold2→Hold1 con drag: not-attached {}; posa ripristinata: true
- Click di Hold2 verso Hold1 (partenza a 8 cm): applicati undefined/8, esito not-attached ()
- Sgancio Hold19 (sloper) da [0.65,1.36,0.98] normale [0,-0.98,0.2]: libera in [0.65,0.87,1.08], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Sgancio Hold16 (horn) da [-0.72,2.17,1.78] normale [0,-0.99,-0.11]: libera in [-0.72,1.68,1.73], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Sgancio Hold5 (jug) da [-0.56,1.21,0.83] normale [1,0,0]: libera in [-0.06,1.21,0.83], spostata di 0.5 m, in vista=true, coperta dalla parete=false
- Aggancio di Hold13 (blob) sopra Hold20: hold-collision {"blocker":"hold","penetrationMm":57.9,"toleranceMm":1,"uncertain":false}
- Blob sul raccordo concavo kicker/board: wall-collision {"blocker":"wall","penetrationMm":42.51,"toleranceMm":5,"uncertain":false}
- Blob sulla mensola W/1: select-failed {"selected":null}
- Stato finale: Hold1=attached, Hold2=detached, Hold5=attached, Hold9=detached, Hold7=attached, Hold10=attached, Hold16=attached, Hold11=attached, Hold14=attached, Hold3=attached, Hold4=detached, Hold6=attached, Hold12=attached, Hold17=attached, Hold19=attached, Hold8=attached, Hold18=attached, Hold15=attached, Hold20=attached, Hold13=attached
- Tolleranze attive (mm): {"wall":5,"holds":1}
- Orientamento delle prese agganciate (rollDeg = inclinazione dell'asse laterale della presa rispetto all'orizzontale; upErrDeg = angolo fra "alto" della presa e direzione di salita sulla superficie): Hold1 foot su B/0 n=[0,0,1] roll=0° upErr=0°; Hold5 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold7 crimp su W/3 n=[1,0,0] roll=0° upErr=0°; Hold10 pinch su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold16 horn su R/1 n=[0,-0.994,-0.11] roll=0° upErr=180°; Hold11 pocket su R/0 n=[0,0.281,0.96] roll=0° upErr=0°; Hold14 rail su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold3 foot su B/0 n=[0,0,1] roll=0° upErr=0°; Hold6 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold12 macro su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold17 dual su P/3 n=[-0.625,-0.502,0.598] roll=-11.3° upErr=13.1°; Hold19 sloper su P/0 n=[0,-0.98,0.197] roll=0° upErr=0°; Hold8 crimp su P/2 n=[0,-0.023,1] roll=0° upErr=0°; Hold18 duotex su P/1 n=[0.625,-0.502,0.598] roll=11.3° upErr=13.1°; Hold15 flat su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold20 pinch su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold13 blob su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold19 sloper su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°; Hold16 horn su B/2 n=[0,-0.259,0.966] roll=0° upErr=0°; Hold5 jug su B/1 n=[0,-0.643,0.766] roll=0° upErr=0°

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
| 1 | open | - | - | OK | - | 785 | `{"triMeshTriangles":64,"wallCenter":[0,1.744,1.157],"wallMaxDimension":3.6,"catalogCount":20}` |
| 2 | aim (profilo parete) | - | - | KO | target-occluded | 2172 | `{"viewAngleDeg":0.1,"distance":6.337,"inView":true,"occluded":true}` |
| 3 | aim (vista dal basso) | - | - | OK | - | 817 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":5}` |
| 4 | use | Hold1 foot | - | OK | - | 362 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 5 | attach | Hold1 foot | B/0 | OK | - | 3990 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.08,0.2,0],"faceId":"B/0","viewAngleDeg":0.2,"cameraDistance":1.207,"shadowVisible":true,"co...` |
| 6 | use | Hold2 foot | - | OK | - | 383 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.7438,3.1275]}` |
| 7 | attach | Hold2 foot | - | KO | menu-hidden | 1732 | `{}` |
| 8 | use | Hold5 jug | - | OK | - | 417 | `{"spawnCandidateIndex":1,"selected":true,"position":[0,2.0438,3.1275]}` |
| 9 | attach | Hold5 jug | B/1 | OK | - | 6631 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.288,0.7125,0.2623],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":1.796,"shadowVisible"...` |
| 10 | use | Hold9 sloper | - | OK | - | 395 | `{"spawnCandidateIndex":1,"selected":true,"position":[0,2.0438,3.1275]}` |
| 11 | attach | Hold9 sloper | - | KO | menu-hidden | 1782 | `{}` |
| 12 | attach (ripiego) | Hold9 sloper | B/1 | KO | wall-collision | 6920 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[-1.512,0.9209,0.4371],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.805,"s...` |
| 13 | use | Hold7 crimp | - | OK | - | 375 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.7438,3.1275]}` |
| 14 | attach | Hold7 crimp | W/3 | OK | - | 6840 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.558,1.2085,0.8307],"faceId":"W/3","viewAngleDeg":0,"cameraDistance":1.387,"shadowVisible":t...` |
| 15 | use | Hold10 pinch | - | OK | - | 367 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.7438,3.1275]}` |
| 16 | attach | Hold10 pinch | B/1 | OK | - | 8393 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.548,1.8325,1.202],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.802,"shadowVisible":tr...` |
| 17 | use | Hold16 horn | - | OK | - | 379 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.7438,3.1275]}` |
| 18 | attach | Hold16 horn | R/1 | OK | - | 7111 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.72,2.172,1.7806],"faceId":"R/1","viewAngleDeg":5.2,"cameraDistance":1.801,"shadowVisible":t...` |
| 19 | use | Hold11 pocket | - | OK | - | 425 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.7438,3.1275]}` |
| 20 | attach | Hold11 pocket | R/0 | OK | - | 3979 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.61,2.4018,1.9735],"faceId":"R/0","viewAngleDeg":0.1,"cameraDistance":1.799,"shadowVisible":...` |
| 21 | use | Hold14 rail | - | OK | - | 383 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.7438,3.1275]}` |
| 22 | attach | Hold14 rail | B/2 | OK | - | 3910 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.72,3.246,2.2502],"faceId":"B/2","viewAngleDeg":0.1,"cameraDistance":2.004,"shadowVisible":t...` |
| 23 | aim (insieme problema A) | - | - | OK | - | 12783 | `{"screen":[951.9,487.7],"viewAngleDeg":0,"distance":4.004}` |
| 24 | use | Hold3 foot | - | OK | - | 360 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.7438,3.1275]}` |
| 25 | attach | Hold3 foot | B/0 | OK | - | 5565 | `{"status":"applied","message":"Presa agganciata.","requested":[0.72,0.16,0],"faceId":"B/0","viewAngleDeg":0,"cameraDistance":1.203,"shadowVisible":true,"cont...` |
| 26 | use | Hold4 foot | - | OK | - | 391 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.7438,3.1275]}` |
| 27 | attach | Hold4 foot | - | KO | menu-hidden | 1784 | `{}` |
| 28 | use | Hold6 jug | - | OK | - | 371 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 29 | attach | Hold6 jug | B/1 | OK | - | 7203 | `{"status":"applied","message":"Presa agganciata.","requested":[0.36,0.7907,0.3278],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.81,"shadowVisible":true...` |
| 30 | use | Hold12 macro | - | OK | - | 396 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 31 | attach | Hold12 macro | B/1 | OK | - | 8553 | `{"status":"applied","message":"Presa agganciata.","requested":[1.296,1.0251,0.5245],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":2.189,"shadowVisible":tr...` |
| 32 | use | Hold17 dual | - | OK | - | 370 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 33 | attach | Hold17 dual | P/3 | OK | - | 8177 | `{"status":"applied","message":"Presa agganciata.","requested":[0.3147,1.6166,1.1949],"faceId":"P/3","viewAngleDeg":0,"cameraDistance":1.801,"shadowVisible":t...` |
| 34 | use | Hold19 sloper | - | OK | - | 413 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 35 | attach | Hold19 sloper | P/0 | OK | - | 6002 | `{"status":"applied","message":"Presa agganciata.","requested":[0.648,1.3612,0.9806],"faceId":"P/0","viewAngleDeg":0.4,"cameraDistance":1.801,"shadowVisible":...` |
| 36 | use | Hold8 crimp | - | OK | - | 429 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 37 | attach | Hold8 crimp | P/2 | OK | - | 5323 | `{"status":"applied","message":"Presa agganciata.","requested":[0.648,1.8719,1.4091],"faceId":"P/2","viewAngleDeg":0.1,"cameraDistance":1.8,"shadowVisible":tr...` |
| 38 | use | Hold18 duotex | - | OK | - | 442 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 39 | attach | Hold18 duotex | P/1 | OK | - | 7743 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9813,1.6166,1.1949],"faceId":"P/1","viewAngleDeg":0,"cameraDistance":1.889,"shadowVisible":t...` |
| 40 | use | Hold15 flat | - | OK | - | 429 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 41 | attach | Hold15 flat | B/1 | OK | - | 9559 | `{"status":"applied","message":"Presa agganciata.","requested":[0,2.0148,1.355],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.805,"shadowVisible":true,"c...` |
| 42 | use | Hold20 pinch | - | OK | - | 574 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 43 | attach | Hold20 pinch | B/1 | OK | - | 7842 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9,2.7441,1.9669],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.797,"shadowVisible":true...` |
| 44 | use | Hold13 blob | - | OK | - | 495 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 45 | attach | Hold13 blob | B/2 | OK | - | 4753 | `{"status":"applied","message":"Presa agganciata.","requested":[0.72,3.4392,2.3019],"faceId":"B/2","viewAngleDeg":0.1,"cameraDistance":2.005,"shadowVisible":t...` |
| 46 | aim (insieme problema B) | - | - | KO | target-occluded | 16008 | `{"viewAngleDeg":0,"distance":4.001,"inView":true,"occluded":true}` |
| 47 | aim (insieme dal basso) | - | - | OK | - | 8941 | `{"screen":[948.9,485.7],"viewAngleDeg":0.2,"distance":5.496}` |
| 48 | aim (profilo Hold1) | - | - | OK | - | 6097 | `{"screen":[950,487.7],"viewAngleDeg":0.2,"distance":0.698}` |
| 49 | aim (profilo Hold5) | - | - | OK | - | 5192 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.707}` |
| 50 | aim (profilo Hold16) | - | - | OK | - | 14811 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":0.711}` |
| 51 | aim (profilo Hold19) | - | - | OK | - | 11574 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.7}` |
| 52 | aim (profilo Hold15) | - | - | OK | - | 2233 | `{"screen":[952.2,487.9],"viewAngleDeg":0.1,"distance":0.684}` |
| 53 | aim (profilo Hold12) | - | - | OK | - | 12154 | `{"screen":[947.9,487.2],"viewAngleDeg":0.3,"distance":1.1}` |
| 54 | aim (profilo Hold17) | - | - | OK | - | 8379 | `{"screen":[951.6,487.7],"viewAngleDeg":0.1,"distance":0.711}` |
| 55 | focus | Hold5 jug | - | OK | - | 12419 | `{"screen":[951.9,487.7],"viewAngleDeg":0,"distance":1.503}` |
| 56 | move-click:right | Hold5 jug | - | OK | - | 1306 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 57 | move-click:up | Hold5 jug | - | OK | - | 462 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 58 | move-drag-arrow:left | Hold5 jug | - | OK | - | 1364 | `{"status":"committed","message":"Spostamento applicato.","pixels":90,"previewActive":true,"shadowVisible":true,"movedMm":125.85}` |
| 59 | move-drag-free | Hold5 jug | - | OK | - | 1588 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":182.01}` |
| 60 | focus | Hold1 foot | - | OK | - | 5146 | `{"screen":[949.2,487.8],"viewAngleDeg":0.2,"distance":1.002}` |
| 61 | move-click:right | Hold1 foot | - | OK | - | 686 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 62 | move-click:up (click fino al raccordo kicker→board) | Hold1 foot | B/0 | KO | path-unresolved | 2995 | `{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","requested":25,"applied":19,"movedMm":198.02,"results":["...` |
| 63 | aim (profilo Hold1) | - | - | OK | - | 3718 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.5}` |
| 64 | aim (vista raccordo) | - | - | OK | - | 5489 | `{"screen":[949.9,487.7],"viewAngleDeg":0.2,"distance":2.202}` |
| 65 | move-drag-free (drag kicker→strapiombo) | Hold3 foot | B/1 | OK | - | 1460 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":449.17,"positionErrorMm":0,"normalErrorDeg":0}` |
| 66 | aim (vista cuneo di tre quarti) | - | - | OK | - | 8545 | `{"screen":[951.8,487.6],"viewAngleDeg":0.1,"distance":2.597}` |
| 67 | move-drag-free (drag volume→pannello) | Hold7 crimp | B/1 | OK | - | 1588 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":435.89,"positionErrorMm":0,"normalErrorDeg":0}` |
| 68 | move-drag-free (drag pannello→volume) | Hold5 jug | W/3 | OK | - | 1719 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":718.16,"positionErrorMm":0,"normalErrorDeg":0}` |
| 69 | focus | Hold8 crimp | - | OK | - | 11979 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":1.3}` |
| 70 | move-click:up (click fino al bordo della faccia del volume) | Hold8 crimp | P/2 | KO | path-unresolved | 3596 | `{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","requested":30,"applied":19,"movedMm":193.46,"results":["...` |
| 71 | focus | Hold14 rail | - | OK | - | 10386 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.999}` |
| 72 | move-drag-free (drag sul labbro convesso) | Hold14 rail | B/1 | OK | - | 1402 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":265.5,"positionErrorMm":0,"normalErrorDeg":0}` |
| 73 | aim (profilo Hold14) | - | - | OK | - | 4141 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":0.899}` |
| 74 | focus | Hold10 pinch | - | OK | - | 8159 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.403}` |
| 75 | rotate-click:clockwise | Hold10 pinch | - | OK | - | 1665 | `{"status":"applied","requested":10,"applied":10,"twistDeltaDeg":-10}` |
| 76 | rotate-drag | Hold10 pinch | - | OK | - | 1523 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":80,"previewDeg":-80,"twistDeltaDeg":-80}` |
| 77 | focus | Hold9 sloper | - | KO | not-attached | 20 | `{}` |
| 78 | rotate-click:counterclockwise | Hold9 sloper | - | KO | select-failed | 1460 | `{"selected":"Hold10"}` |
| 79 | rotate-drag | Hold9 sloper | - | KO | not-attached | 590 | `{}` |
| 80 | focus | Hold12 macro | - | OK | - | 14890 | `{"screen":[951.9,487.7],"viewAngleDeg":0,"distance":2.197}` |
| 81 | rotate-drag | Hold12 macro | - | OK | - | 1496 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":45,"previewDeg":-45,"twistDeltaDeg":-45}` |
| 82 | move-click:left | Hold12 macro | - | OK | - | 597 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 83 | rotate-click:clockwise | Hold16 horn | R/1 | OK | - | 11249 | `{"status":"applied","requested":3,"applied":3,"twistDeltaDeg":-3}` |
| 84 | focus | Hold2 foot | - | KO | not-attached | 20 | `{}` |
| 85 | move-drag-free (drag SOPRA Hold1 (atteso rifiuto)) | Hold2 foot | - | KO | not-attached | 929 | `{}` |
| 86 | move-drag-free (drag a 8 cm da Hold1) | Hold2 foot | - | KO | not-attached | 28 | `{}` |
| 87 | move-click:left (click verso Hold1 (atteso arresto)) | Hold2 foot | - | KO | not-attached | 29 | `{}` |
| 88 | move-click:right (separazione) | Hold2 foot | - | KO | not-attached | 29 | `{}` |
| 89 | escape-mid-drag | Hold2 foot | - | KO | not-attached | 28 | `{}` |
| 90 | select | Hold6 jug | - | OK | - | 166 | `{"attempt":0}` |
| 91 | menu:Ruota | - | - | OK | - | 157 | `{"mode":"rotating"}` |
| 92 | escape | - | - | OK | - | 122 | `{}` |
| 93 | focus | Hold19 sloper | - | OK | - | 8206 | `{"screen":[952,487.8],"viewAngleDeg":0.2,"distance":2.004}` |
| 94 | detach | Hold19 sloper | - | OK | - | 348 | `{"status":"applied","message":"Presa sganciata."}` |
| 95 | attach (riaggancio altrove) | Hold19 sloper | B/1 | OK | - | 14684 | `{"status":"applied","message":"Presa agganciata.","requested":[0,2.6399,1.8795],"faceId":"B/1","viewAngleDeg":0.1,"cameraDistance":1.803,"shadowVisible":true...` |
| 96 | focus | Hold16 horn | - | OK | - | 4726 | `{"screen":[952,488.6],"viewAngleDeg":5.2,"distance":2.004}` |
| 97 | detach | Hold16 horn | - | OK | - | 298 | `{"status":"applied","message":"Presa sganciata."}` |
| 98 | menu:Aggancia | - | - | OK | - | 149 | `{"mode":"attach-targeting"}` |
| 99 | escape (Escape durante il targeting) | - | - | OK | - | 166 | `{}` |
| 100 | attach (riaggancio altrove) | Hold16 horn | B/2 | OK | - | 6187 | `{"status":"applied","message":"Presa agganciata.","requested":[0,3.246,2.2502],"faceId":"B/2","viewAngleDeg":0.2,"cameraDistance":1.8,"shadowVisible":true,"c...` |
| 101 | focus | Hold5 jug | - | OK | - | 13566 | `{"screen":[954.5,487.7],"viewAngleDeg":0.1,"distance":2}` |
| 102 | detach | Hold5 jug | - | OK | - | 403 | `{"status":"applied","message":"Presa sganciata."}` |
| 103 | attach (riaggancio altrove) | Hold5 jug | B/1 | OK | - | 12585 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.288,0.7125,0.2623],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.8,"shadowVisible":tru...` |
| 104 | use (secondo esemplare di una presa già in scena (atteso: non possibile)) | Hold6 jug | - | KO | not-in-catalog | 22 | `{"feedback":"Presa agganciata."}` |
| 105 | remove | Hold13 blob | - | OK | - | 6641 | `{"feedback":"Hold13 riportata nel catalogo."}` |
| 106 | use (riuso dopo Rimuovi) | Hold13 blob | - | OK | - | 500 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.4438,3.1275]}` |
| 107 | attach (aggancio SOPRA Hold20 (atteso rifiuto)) | Hold13 blob | B/1 | KO | hold-collision | 8733 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[0.9,2.7441,1.9669],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.789,...` |
| 108 | attach (aggancio sul raccordo concavo kicker/board) | Hold13 blob | B/1 | KO | wall-collision | 9228 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[0,0.4,0],"faceId":"B/1","viewAngleDeg":0,"cameraDistance":1.498,"shadowVisible"...` |
| 109 | attach (mensola del cuneo) | Hold13 blob | - | KO | select-failed | 1227 | `{"selected":null}` |
| 110 | attach (ripiego) | Hold13 blob | B/2 | OK | - | 6175 | `{"status":"applied","message":"Presa agganciata.","requested":[0.72,3.246,2.2502],"faceId":"B/2","viewAngleDeg":0,"cameraDistance":1.999,"shadowVisible":true...` |
| 111 | details | Hold12 macro | - | OK | - | 16452 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\sc...` |
| 112 | details | Hold1 foot | - | OK | - | 5316 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\sc...` |
| 113 | details | Hold17 dual | - | KO | select-failed | 9773 | `{"selected":null}` |
| 114 | escape | - | - | OK | - | 143 | `{}` |
| 115 | aim (camera sotto lo strapiombo) | - | - | OK | - | 5695 | `{"screen":[952,487.8],"viewAngleDeg":0,"distance":2.999}` |
| 116 | zoom | - | - | OK | - | 288 | `{"camera":[0,-0.828,1.302]}` |
| 117 | zoom | - | - | OK | - | 371 | `{"camera":[0,-2.08,1.616]}` |
| 118 | orbit | - | - | OK | - | 544 | `{"camera":[0.735,-2.08,1.192]}` |
| 119 | pan | - | - | OK | - | 355 | `{}` |
| 120 | aim (profilo finale) | - | - | KO | target-occluded | 2540 | `{"viewAngleDeg":0,"distance":6.001,"inView":true,"occluded":true}` |
| 121 | aim (inquadratura frontale) | - | - | OK | - | 1483 | `{"screen":[953.4,487.7],"viewAngleDeg":0,"distance":6.5}` |
| 122 | generate-image (frontale) | - | - | OK | - | 1102 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\screensh...` |
| 123 | aim (inquadratura dal basso) | - | - | OK | - | 4057 | `{"screen":[956.9,490.8],"viewAngleDeg":0.3,"distance":5.498}` |
| 124 | generate-image (dal basso) | - | - | OK | - | 867 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-2-strapiombo-board\\screensh...` |

## Errori console / rete

Nessuno.

## Screenshot

- [screenshots/01-parete-caricata.png](screenshots/01-parete-caricata.png) — Parete appena caricata (inquadratura iniziale dell'app)
- [screenshots/02-parete-profilo.png](screenshots/02-parete-profilo.png) — Parete di profilo: kicker, 40°, fascia a 15°, volumi
- [screenshots/03-parete-dal-basso.png](screenshots/03-parete-dal-basso.png) — Parete vista dal basso, perpendicolare alla board
- [screenshots/04-aggancio-Hold1-B_0.png](screenshots/04-aggancio-Hold1-B_0.png) — Hold1 (foot) su B/0: agganciata
- [screenshots/05-aggancio-Hold2-B_0-RIFIUTO.png](screenshots/05-aggancio-Hold2-B_0-RIFIUTO.png) — Hold2 (foot) su B/0: RIFIUTO menu-hidden
- [screenshots/06-aggancio-Hold5-B_1.png](screenshots/06-aggancio-Hold5-B_1.png) — Hold5 (jug) su B/1: agganciata
- [screenshots/07-aggancio-Hold9-W_0-RIFIUTO.png](screenshots/07-aggancio-Hold9-W_0-RIFIUTO.png) — Hold9 (sloper) su W/0: RIFIUTO menu-hidden
- [screenshots/08-aggancio-Hold7-W_3.png](screenshots/08-aggancio-Hold7-W_3.png) — Hold7 (crimp) su W/3: agganciata
- [screenshots/09-aggancio-Hold10-B_1.png](screenshots/09-aggancio-Hold10-B_1.png) — Hold10 (pinch) su B/1: agganciata
- [screenshots/10-aggancio-Hold16-R_1.png](screenshots/10-aggancio-Hold16-R_1.png) — Hold16 (horn) su R/1: agganciata
- [screenshots/11-aggancio-Hold11-R_0.png](screenshots/11-aggancio-Hold11-R_0.png) — Hold11 (pocket) su R/0: agganciata
- [screenshots/12-aggancio-Hold14-B_2.png](screenshots/12-aggancio-Hold14-B_2.png) — Hold14 (rail) su B/2: agganciata
- [screenshots/13-problema-A.png](screenshots/13-problema-A.png) — Problema A (metà sinistra) completo
- [screenshots/14-aggancio-Hold3-B_0.png](screenshots/14-aggancio-Hold3-B_0.png) — Hold3 (foot) su B/0: agganciata
- [screenshots/15-aggancio-Hold4-B_1-RIFIUTO.png](screenshots/15-aggancio-Hold4-B_1-RIFIUTO.png) — Hold4 (foot) su B/1: RIFIUTO menu-hidden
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
- [screenshots/29-profilo-Hold16.png](screenshots/29-profilo-Hold16.png) — Hold16 (horn) di profilo, normale [0,-0.99,-0.11]
- [screenshots/30-profilo-Hold19.png](screenshots/30-profilo-Hold19.png) — Hold19 (sloper) di profilo, normale [0,-0.98,0.2]
- [screenshots/31-profilo-Hold15.png](screenshots/31-profilo-Hold15.png) — Hold15 (flat) di profilo, normale [0,-0.64,0.77]
- [screenshots/32-profilo-Hold12.png](screenshots/32-profilo-Hold12.png) — Hold12 (macro) di profilo, normale [0,-0.64,0.77]
- [screenshots/33-profilo-Hold17.png](screenshots/33-profilo-Hold17.png) — Hold17 (dual) di profilo, normale [-0.62,-0.5,0.6]
- [screenshots/34-sposta-frecce-jug.png](screenshots/34-sposta-frecce-jug.png) — Hold5 (jug) in modalità Sposta sullo strapiombo: frecce e popup
- [screenshots/35-sposta-frecce-piede.png](screenshots/35-sposta-frecce-piede.png) — Hold1 (piede) in modalità Sposta sul kicker
- [screenshots/36-piede-al-raccordo.png](screenshots/36-piede-al-raccordo.png) — Hold1 dopo i click verso l'alto: fermo al raccordo kicker/board
- [screenshots/37-profilo-Hold1.png](screenshots/37-profilo-Hold1.png) — Hold1 (foot) di profilo, normale [0,0,1]
- [screenshots/38-drag-kicker-strapiombo.png](screenshots/38-drag-kicker-strapiombo.png) — Hold3 (piede) trascinato dal kicker allo strapiombo
- [screenshots/39-drag-volume-pannello.png](screenshots/39-drag-volume-pannello.png) — Hold7 (crimp) trascinato dal fianco del cuneo al pannello
- [screenshots/40-drag-pannello-volume.png](screenshots/40-drag-pannello-volume.png) — Hold5 (jug) trascinato dal pannello al fianco del cuneo: ok
- [screenshots/41-volume-bordo.png](screenshots/41-volume-bordo.png) — Hold8 (crimp) spinto a click verso il bordo della faccia alta della piramide
- [screenshots/42-profilo-Hold14.png](screenshots/42-profilo-Hold14.png) — Hold14 (rail) di profilo, normale [0,-0.64,0.77]
- [screenshots/43-ruota-pinza.png](screenshots/43-ruota-pinza.png) — Hold10 (pinza) ruotata: maniglie di rotazione
- [screenshots/44-ruota-sotto-cuneo.png](screenshots/44-ruota-sotto-cuneo.png) — Hold9 (sloper) ruotata sulla faccia del cuneo rivolta in basso
- [screenshots/45-macro-maniglie.png](screenshots/45-macro-maniglie.png) — Hold12 (macro): popup e frecce con una presa grande
- [screenshots/46-ruota-oltre-tetto.png](screenshots/46-ruota-oltre-tetto.png) — Hold16 (horn) in rotazione sulla faccia oltre l'orizzontale
- [screenshots/47-sovrapposizione-rifiutata.png](screenshots/47-sovrapposizione-rifiutata.png) — Dopo il tentativo di trascinare Hold2 sopra Hold1
- [screenshots/48-prese-a-contatto.png](screenshots/48-prese-a-contatto.png) — Hold2 portata a click contro Hold1
- [screenshots/49-sgancio-Hold19.png](screenshots/49-sgancio-Hold19.png) — Hold19 appena sganciata (stessa inquadratura)
- [screenshots/50-sgancio-Hold16.png](screenshots/50-sgancio-Hold16.png) — Hold16 appena sganciata (stessa inquadratura)
- [screenshots/51-sgancio-Hold5.png](screenshots/51-sgancio-Hold5.png) — Hold5 appena sganciata (stessa inquadratura)
- [screenshots/52-dopo-riagganci.png](screenshots/52-dopo-riagganci.png) — Dopo sgancia/riaggancia
- [screenshots/53-aggancio-su-presa.png](screenshots/53-aggancio-su-presa.png) — Tentativo di agganciare il blob sopra la pinza
- [screenshots/54-raccordo-concavo.png](screenshots/54-raccordo-concavo.png) — Blob sul raccordo kicker/board: wall-collision
- [screenshots/57-camera-da-sotto.png](screenshots/57-camera-da-sotto.png) — Camera sotto lo strapiombo che guarda verso l'alto
- [screenshots/58-camera-zoom-avanti.png](screenshots/58-camera-zoom-avanti.png) — Zoom in avanti da sotto
- [screenshots/59-profilo-finale.png](screenshots/59-profilo-finale.png) — Tracciatura di profilo
- [screenshots/60-export-frontale-schermo.png](screenshots/60-export-frontale-schermo.png) — Schermo al momento dell'export frontale
- [screenshots/guida-frontale.jpg](screenshots/guida-frontale.jpg) — JPG Genera immagine — frontale
- [screenshots/guida-dal-basso.jpg](screenshots/guida-dal-basso.jpg) — JPG Genera immagine — dal basso, perpendicolare alla board
- [screenshots/61-finale.png](screenshots/61-finale.png) — Stato finale
