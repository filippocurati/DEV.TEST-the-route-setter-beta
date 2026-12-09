# Report scenario: wall-4-prua-macro

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-4-prua-macro`
- Eseguito: 2026-12-09T09:24:17.812Z → 2026-12-09T09:29:17.317Z
- Azioni: 72/79 riuscite; errori console/rete: 0
- Parete: 39 facce, 112 triangoli, dimensioni 4.30 × 3.70 × 2.20 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| orbit | 10/10 (100%) | - |
| use | 20/21 (95%) | not-in-catalog×1 |
| attach | 18/21 (86%) | wall-collision×1, select-failed×1, menu-hidden×1 |
| escape | 3/3 (100%) | - |
| aim | 2/2 (100%) | - |
| focus | 8/10 (80%) | not-attached×2 |
| select | 2/2 (100%) | - |
| menu | 3/3 (100%) | - |
| move-click | 2/3 (67%) | select-failed×1 |
| move-drag-arrow | 1/1 (100%) | - |
| move-drag-free | 1/1 (100%) | - |
| details | 1/1 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| macro | 10/14 (71%) | not-in-catalog×1, wall-collision×1, select-failed×2 |
| crimp | 4/4 (100%) | - |
| foot | 6/6 (100%) | - |
| jug | 3/4 (75%) | menu-hidden×1 |
| blob | 2/2 (100%) | - |
| duotex | 2/2 (100%) | - |
| flat | 2/2 (100%) | - |
| pinch | 2/2 (100%) | - |
| dual | 2/2 (100%) | - |
| horn | 2/2 (100%) | - |
| rail | 2/2 (100%) | - |
| sloper | 4/4 (100%) | - |
| pocket | 2/2 (100%) | - |

### Aggancio per tipo di presa

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| macro | 2/4 (50%) | wall-collision×1, select-failed×1 |
| crimp | 2/2 (100%) | - |
| foot | 3/3 (100%) | - |
| jug | 1/2 (50%) | menu-hidden×1 |
| blob | 1/1 (100%) | - |
| duotex | 1/1 (100%) | - |
| flat | 1/1 (100%) | - |
| pinch | 1/1 (100%) | - |
| dual | 1/1 (100%) | - |
| horn | 1/1 (100%) | - |
| rail | 1/1 (100%) | - |
| sloper | 2/2 (100%) | - |
| pocket | 1/1 (100%) | - |

### Per pannello / volume

| Superficie | Successi | Motivi di rifiuto |
|---|---|---|
| panel F/1 | 7/7 (100%) | - |
| panel F/0 | 0/3 (0%) | wall-collision×1, select-failed×2 |
| volume-face CUNEO | 3/4 (75%) | menu-hidden×1 |
| volume-face DOME | 4/4 (100%) | - |
| volume-face BOX | 3/3 (100%) | - |
| panel L/0 | 3/3 (100%) | - |
| panel L/1 | 1/1 (100%) | - |
| panel R/1 | 1/1 (100%) | - |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |
| wall-collision | 0/1 (0%) | wall-collision×1 |
| select-failed | 0/2 (0%) | select-failed×2 |
| menu-hidden | 0/1 (0%) | menu-hidden×1 |
| not-attached | 0/2 (0%) | not-attached×2 |

## Note

- Parete: L/0 tilt -6° n=[-0.7,0.1,0.7]; L/1 tilt 12° n=[-0.69,-0.21,0.69]; F/0 tilt 15° n=[0,-0.26,0.97]; F/1 tilt 25° n=[0,-0.42,0.91]; R/0 tilt 28° n=[0.51,-0.47,0.72]; R/1 tilt 28° n=[0.51,-0.47,0.72]
- wall.warnings: nessuno
- Avvio stack (backend + collider + Vite): 3640 ms. Collider: Hold1=Ready, Hold2=Ready, Hold3=Ready, Hold4=Ready, Hold5=Ready, Hold6=Ready, Hold7=Ready, Hold8=Ready, Hold9=Ready, Hold10=Ready, Hold11=Ready, Hold12=Ready, Hold13=Ready, Hold14=Ready, Hold15=Ready, Hold16=Ready, Hold17=Ready, Hold18=Ready, Hold19=Ready, Hold20=Ready
- Apertura pagina fino a "Parete pronta": 6748 ms (di cui attesa stato 928 ms).
- Feedback UI dopo macro contro cuneo: "Collisione con la parete."
- Overlay [macro popup 1.4 m] Hold1 a 1.4 m, modalita idle: popup box 795,226,361,38 ok; maniglie nessuna
- Overlay [macro frecce 1.4 m] Hold1 a 1.4 m, modalita moving: popup box 795,226,361,38 ok; maniglie up@960,232 left@678,464 right@1241,464 down@960,697
- Drag libero del macro dal bordo: {"status":"committed","grabOffsetMm":225,"jumpAfter7pxMm":235,"cursorTravelMm":57.7,"holdMovedMm":279.1,"extraJumpMm":221.4,"pxPerMeter":774,"message":"Spostamento applicato."} (ok)
- Overlay [macro popup 0.5 m] Hold1 a 0.52 m, modalita moving: popup box 891,83,361,38 ok; maniglie up@1056,-234 left@-229,442 right@2340,442 down@1056,1118 — PROBLEMI: up:fuori:coperta, left:fuori:coperta, right:fuori:coperta, down:fuori:coperta
- Overlay [macro frecce 0.5 m] Hold1 a 0.52 m, modalita moving: popup box 891,83,361,38 ok; maniglie up@1056,-234 left@-229,442 right@2340,442 down@1056,1118 — PROBLEMI: up:fuori:coperta, left:fuori:coperta, right:fuori:coperta, down:fuori:coperta
- Overlay [macro rotazione 0.5 m] Hold1 a 0.52 m, modalita rotating: popup box 891,83,361,38 ok; maniglie counterclockwise@869,472 clockwise@994,472
- Macro da 0.5 m: frecce problematiche=up:fuori:coperta,left:fuori:coperta,right:fuori:coperta,down:fuori:coperta; rotazione problematiche=nessuna
- Aggancio: Hold1 macro → F/1 (tilt 25°, nz 0.91) u=0.3 v=0.14: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold2 macro → F/0 (tilt 15°, nz 0.97) u=0.74 v=0.42: KO wall-collision {"blocker":"wall","penetrationMm":28.38,"toleranceMm":5,"uncertain":false} [macro contro CUNEO (atteso rifiuto)]
- Aggancio: Hold2 macro → F/0 (tilt 15°, nz 0.97) u=0.6 v=0.82: KO select-failed ""
- Aggancio: Hold6 crimp → CUNEO/0 (tilt 36.25°, nz 0.81) u=0.3 v=0.65: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold11 foot → CUNEO/0 (tilt 36.25°, nz 0.81) u=0.75 v=0.2: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold4 jug → CUNEO/1 (tilt -75°, nz 0.26) u=0.5 v=0.5: KO menu-hidden ""
- Aggancio: Hold7 crimp → CUNEO/2 (tilt 0°, nz 0) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold13 foot → DOME/9 (tilt -8.97°, nz 0.96) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto -1°
- Aggancio: Hold14 blob → DOME/12 (tilt 33.09°, nz 0.63) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto -12.6°
- Aggancio: Hold19 duotex → DOME/0 (tilt -10.45°, nz 0.46) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto -6.3°
- Aggancio: Hold16 flat → DOME/17 (tilt 14.63°, nz 0.96) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0.6°
- Aggancio: Hold9 pinch → BOX/0 (tilt 28°, nz 0.72) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 9°
- Aggancio: Hold18 dual → BOX/4 (tilt 0°, nz 0.57) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold17 horn → BOX/3 (tilt -62°, nz 0.38) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto -21.5°
- Aggancio: Hold5 jug → F/1 (tilt 25°, nz 0.91) u=0.55 v=0.93: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold12 foot → L/0 (tilt -6°, nz 0.7) u=0.35 v=0.1: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 2.5°
- Aggancio: Hold15 rail → L/0 (tilt -6°, nz 0.7) u=0.5 v=0.45: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 2.5°
- Aggancio: Hold20 sloper → L/0 (tilt -6°, nz 0.7) u=0.88 v=0.75: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 2.5°
- Aggancio: Hold10 pocket → L/1 (tilt 12°, nz 0.69) u=0.5 v=0.35: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto -5°
- Aggancio: Hold8 sloper → F/1 (tilt 25°, nz 0.91) u=0.1 v=0.55: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold3 macro → R/1 (tilt 28°, nz 0.72) u=0.5 v=0.45: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 9°
- Durata totale scenario (stack incluso): 299 s

## Prese

| Id | Tipo | Difficile | Dimensioni (m) |
|---|---|---|---|
| Hold1 | macro | no | 0.527 × 0.405 × 0.1429 |
| Hold2 | macro | no | 0.3588 × 0.3691 × 0.1553 |
| Hold3 | macro | no | 0.5323 × 0.5224 × 0.1001 |
| Hold4 | jug | no | 0.1453 × 0.0907 × 0.0512 |
| Hold5 | jug | no | 0.1336 × 0.0819 × 0.0578 |
| Hold6 | crimp | no | 0.1127 × 0.0522 × 0.0486 |
| Hold7 | crimp | no | 0.0972 × 0.0587 × 0.0202 |
| Hold8 | sloper | no | 0.2168 × 0.1557 × 0.0678 |
| Hold9 | pinch | no | 0.076 × 0.2409 × 0.0672 |
| Hold10 | pocket | no | 0.1555 × 0.1555 × 0.0442 |
| Hold11 | foot | no | 0.0208 × 0.0203 × 0.0149 |
| Hold12 | foot | no | 0.0369 × 0.036 × 0.0084 |
| Hold13 | foot | no | 0.0203 × 0.0197 × 0.0148 |
| Hold14 | blob | no | 0.1359 × 0.1452 × 0.0523 |
| Hold15 | rail | no | 0.402 × 0.0446 × 0.0257 |
| Hold16 | flat | si | 0.1228 × 0.0982 × 0.0042 |
| Hold17 | horn | si | 0.0752 × 0.1083 × 0.1868 |
| Hold18 | dual | si | 0.2248 × 0.0838 × 0.0303 |
| Hold19 | duotex | si | 0.1501 × 0.1343 × 0.0508 |
| Hold20 | sloper | no | 0.1893 × 0.2034 × 0.0478 |

## Azioni

| # | Azione | Presa | Superficie | Esito | Motivo | ms | Dettaglio |
|---|---|---|---|---|---|---|---|
| 1 | open | - | - | OK | - | 928 | `{"triMeshTriangles":112,"wallCenter":[0,1.85,0.287],"wallMaxDimension":4.298,"catalogCount":20}` |
| 2 | orbit | - | - | OK | - | 636 | `{"camera":[-5.342,2.194,5.634]}` |
| 3 | orbit | - | - | OK | - | 507 | `{"camera":[5.342,2.194,5.634]}` |
| 4 | orbit | - | - | OK | - | 572 | `{"camera":[0,2.194,7.845]}` |
| 5 | use | Hold1 macro | - | OK | - | 433 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 6 | attach | Hold1 macro | F/1 | OK | - | 3828 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.118,1.98,0.5861],"faceId":"F/1","viewAngleDeg":0.1,"cameraDistance":2.603,"shadowVisible":t...` |
| 7 | use (riuso dello stesso modello gia in scena (atteso: non disponibile)) | Hold1 macro | - | KO | not-in-catalog | 10 | `{"feedback":"Presa agganciata."}` |
| 8 | use | Hold2 macro | - | OK | - | 408 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 9 | attach (macro contro CUNEO (atteso rifiuto)) | Hold2 macro | F/0 | KO | wall-collision | 6253 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[-0.0088,0.714,0.1913],"faceId":"F/0","viewAngleDeg":0.1,"cameraDistance":2.4,"s...` |
| 10 | escape | - | - | OK | - | 114 | `{}` |
| 11 | attach | Hold2 macro | F/0 | KO | select-failed | 1282 | `{"selected":null}` |
| 12 | use | Hold6 crimp | - | OK | - | 744 | `{"spawnCandidateIndex":1,"selected":true,"position":[0,2.15,2.5255]}` |
| 13 | attach | Hold6 crimp | CUNEO/0 | OK | - | 5862 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.6975,0.7855,0.446],"faceId":"CUNEO/0","viewAngleDeg":0,"cameraDistance":1.804,"shadowVisibl...` |
| 14 | use | Hold11 foot | - | OK | - | 4526 | `{"spawnCandidateIndex":1,"selected":true,"position":[0,2.15,2.5255]}` |
| 15 | attach | Hold11 foot | CUNEO/0 | OK | - | 8151 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.3375,0.4351,0.189],"faceId":"CUNEO/0","viewAngleDeg":0,"cameraDistance":1.495,"shadowVisibl...` |
| 16 | use | Hold4 jug | - | OK | - | 444 | `{"spawnCandidateIndex":1,"selected":true,"position":[0,2.15,2.5255]}` |
| 17 | attach | Hold4 jug | CUNEO/1 | KO | menu-hidden | 2003 | `{}` |
| 18 | use | Hold7 crimp | - | OK | - | 386 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 19 | attach | Hold7 crimp | CUNEO/2 | OK | - | 4479 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9375,0.8287,0.3428],"faceId":"CUNEO/2","viewAngleDeg":0,"cameraDistance":1.603,"shadowVisib...` |
| 20 | use | Hold13 foot | - | OK | - | 403 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 21 | attach | Hold13 foot | DOME/9 | OK | - | 15042 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4651,2.866,1.2555],"faceId":"DOME/9","viewAngleDeg":0,"cameraDistance":1.5,"shadowVisible":t...` |
| 22 | use | Hold14 blob | - | OK | - | 414 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 23 | attach | Hold14 blob | DOME/12 | OK | - | 7188 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0529,2.4924,1.0813],"faceId":"DOME/12","viewAngleDeg":0,"cameraDistance":1.662,"shadowVisibl...` |
| 24 | use | Hold19 duotex | - | OK | - | 427 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 25 | attach | Hold19 duotex | DOME/0 | OK | - | 5227 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7426,2.8136,1.0686],"faceId":"DOME/0","viewAngleDeg":0.1,"cameraDistance":1.594,"shadowVisib...` |
| 26 | use | Hold16 flat | - | OK | - | 394 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 27 | attach | Hold16 flat | DOME/17 | OK | - | 4808 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4033,2.6981,1.2626],"faceId":"DOME/17","viewAngleDeg":0.1,"cameraDistance":1.601,"shadowVisi...` |
| 28 | aim | - | - | OK | - | 1357 | `{"screen":[950.5,487],"viewAngleDeg":0.3,"distance":2.194}` |
| 29 | use | Hold9 pinch | - | OK | - | 407 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 30 | attach | Hold9 pinch | BOX/0 | OK | - | 13965 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9091,0.9225,0.3243],"faceId":"BOX/0","viewAngleDeg":0,"cameraDistance":1.802,"shadowVisible"...` |
| 31 | use | Hold18 dual | - | OK | - | 626 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 32 | attach | Hold18 dual | BOX/4 | OK | - | 5211 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5106,0.9883,0.4525],"faceId":"BOX/4","viewAngleDeg":0,"cameraDistance":1.598,"shadowVisible"...` |
| 33 | use | Hold17 horn | - | OK | - | 474 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 34 | attach | Hold17 horn | BOX/3 | OK | - | 7068 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9123,1.2311,0.3288],"faceId":"BOX/3","viewAngleDeg":0,"cameraDistance":1.599,"shadowVisible"...` |
| 35 | use | Hold5 jug | - | OK | - | 610 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 36 | attach | Hold5 jug | F/1 | OK | - | 8539 | `{"status":"applied","message":"Presa agganciata.","requested":[0.6126,3.56,1.3228],"faceId":"F/1","viewAngleDeg":0,"cameraDistance":2.202,"shadowVisible":tru...` |
| 37 | use | Hold12 foot | - | OK | - | 441 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 38 | attach | Hold12 foot | L/0 | OK | - | 9246 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.7935,0.17,-0.483],"faceId":"L/0","viewAngleDeg":0.2,"cameraDistance":1.88,"shadowVisible":t...` |
| 39 | use | Hold15 rail | - | OK | - | 407 | `{"spawnCandidateIndex":3,"selected":true,"position":[0,1.55,2.5255]}` |
| 40 | attach | Hold15 rail | L/0 | OK | - | 6538 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4237,0.765,-0.2016],"faceId":"L/0","viewAngleDeg":0.1,"cameraDistance":2.199,"shadowVisible...` |
| 41 | use | Hold20 sloper | - | OK | - | 782 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 42 | attach | Hold20 sloper | L/0 | OK | - | 6789 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9022,1.275,0.2441],"faceId":"L/0","viewAngleDeg":0.1,"cameraDistance":2.199,"shadowVisible"...` |
| 43 | use | Hold10 pocket | - | OK | - | 767 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 44 | attach | Hold10 pocket | L/1 | OK | - | 6053 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9058,2.4,0.3877],"faceId":"L/1","viewAngleDeg":0.1,"cameraDistance":2.201,"shadowVisible":t...` |
| 45 | use | Hold8 sloper | - | OK | - | 664 | `{"spawnCandidateIndex":2,"selected":true,"position":[0.3,1.85,2.5255]}` |
| 46 | attach | Hold8 sloper | F/1 | OK | - | 8772 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.2831,2.8,0.9685],"faceId":"F/1","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVisible":tru...` |
| 47 | use | Hold3 macro | - | OK | - | 430 | `{"spawnCandidateIndex":9,"selected":true,"position":[0,2.45,2.5255]}` |
| 48 | attach | Hold3 macro | R/1 | OK | - | 18646 | `{"status":"applied","message":"Presa agganciata.","requested":[1.5157,2.6,0.6013],"faceId":"R/1","viewAngleDeg":0.1,"cameraDistance":2.6,"shadowVisible":true...` |
| 49 | aim | - | - | OK | - | 6182 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":6.498}` |
| 50 | escape | - | - | OK | - | 119 | `{}` |
| 51 | focus | Hold1 macro | - | OK | - | 6331 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.3}` |
| 52 | orbit | - | - | OK | - | 795 | `{"camera":[1.041,1.43,0.792]}` |
| 53 | focus | Hold7 crimp | - | OK | - | 5748 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":0.7}` |
| 54 | orbit | - | - | OK | - | 783 | `{"camera":[-1.118,0.829,1.019]}` |
| 55 | focus | Hold19 duotex | - | OK | - | 15946 | `{"screen":[948,488.3],"viewAngleDeg":0.3,"distance":0.699}` |
| 56 | orbit | - | - | OK | - | 749 | `{"camera":[0.589,2.941,1.737]}` |
| 57 | focus | Hold20 sloper | - | OK | - | 12853 | `{"screen":[950.9,487.8],"viewAngleDeg":0.1,"distance":0.7}` |
| 58 | orbit | - | - | OK | - | 756 | `{"camera":[-0.502,1.348,0.815]}` |
| 59 | focus | Hold3 macro | - | OK | - | 19667 | `{"screen":[954.1,488.7],"viewAngleDeg":0.1,"distance":1.3}` |
| 60 | orbit | - | - | OK | - | 745 | `{"camera":[0.703,1.991,1.416]}` |
| 61 | focus | Hold4 jug | - | KO | not-attached | 19 | `{}` |
| 62 | orbit | - | - | OK | - | 752 | `{"camera":[1.514,1.301,0.603]}` |
| 63 | focus | Hold17 horn | - | OK | - | 13916 | `{"screen":[952,487.1],"viewAngleDeg":0.1,"distance":0.703}` |
| 64 | orbit | - | - | OK | - | 752 | `{"camera":[1.31,1.21,0.897]}` |
| 65 | focus | Hold1 macro | - | OK | - | 13086 | `{"screen":[951.6,487.6],"viewAngleDeg":0.1,"distance":1.398}` |
| 66 | select | Hold1 macro | - | OK | - | 202 | `{"attempt":0}` |
| 67 | menu:Sposta | - | - | OK | - | 187 | `{"mode":"moving"}` |
| 68 | move-click:right (macro passi da 1 cm) | Hold1 macro | F/1 | OK | - | 515 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 69 | move-click:up (macro passi da 1 cm) | Hold1 macro | F/1 | OK | - | 322 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 70 | move-drag-arrow:left | Hold1 macro | F/1 | OK | - | 1284 | `{"status":"committed","message":"Spostamento applicato.","pixels":80,"previewActive":true,"shadowVisible":true,"movedMm":104.05}` |
| 71 | move-drag-free:bordo (macro afferrato dal bordo) | Hold1 macro | F/1 | OK | - | 1471 | `{"status":"committed","grabOffsetMm":225,"jumpAfter7pxMm":235,"cursorTravelMm":57.7,"holdMovedMm":279.1,"extraJumpMm":221.4,"pxPerMeter":774,"message":"Spost...` |
| 72 | focus | Hold1 macro | - | OK | - | 4683 | `{"screen":[952.4,487.9],"viewAngleDeg":0,"distance":0.523}` |
| 73 | select | Hold1 macro | - | OK | - | 27 | `{"already":true}` |
| 74 | menu:Sposta | - | - | OK | - | 155 | `{"mode":"moving"}` |
| 75 | menu:Ruota | - | - | OK | - | 203 | `{"mode":"rotating"}` |
| 76 | details | Hold1 macro | - | OK | - | 1164 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screensh...` |
| 77 | escape | - | - | OK | - | 135 | `{}` |
| 78 | focus | Hold2 macro | - | KO | not-attached | 33 | `{}` |
| 79 | move-click:down (macro a passi da 1 cm contro il cuneo (atteso arresto)) | Hold2 macro | F/0 | KO | select-failed | 1507 | `{"selected":null}` |

## Errori console / rete

Nessuno.

## Screenshot

- [screenshots/01-parete-caricata.png](screenshots/01-parete-caricata.png) — Vista iniziale: prua con cuneo, semisfera e box
- [screenshots/02-parete-da-sinistra.png](screenshots/02-parete-da-sinistra.png) — Parete vista da sinistra (faccia L appoggiata/strapiombante)
- [screenshots/03-parete-da-destra.png](screenshots/03-parete-da-destra.png) — Parete vista da destra (faccia R strapiombante 28°, box a cavallo dello spigolo)
- [screenshots/04-macro1-frontale.png](screenshots/04-macro1-frontale.png) — Hold1 (macro 53x40 cm) sulla banda alta della frontale, sotto la semisfera
- [screenshots/05-rifiuto-macro-contro-cuneo.png](screenshots/05-rifiuto-macro-contro-cuneo.png) — Hold2 macro a 12 cm dal fianco del cuneo: rifiutata (wall-collision)
- [screenshots/06-cuneo-lavorato.png](screenshots/06-cuneo-lavorato.png) — Cuneo: tacca e piede sulla rampa, maniglia sulla mensola, tacca sul fianco sinistro (normale -X)
- [screenshots/07-semisfera-lavorata.png](screenshots/07-semisfera-lavorata.png) — Semisfera: piede, blob, duotex e piatta sulle faccette
- [screenshots/08-box-lavorato.png](screenshots/08-box-lavorato.png) — Box a cavallo dello spigolo: pinza sul frontale, dual sul fianco verso la frontale, corno sulla mensola
- [screenshots/09-top-frontale.png](screenshots/09-top-frontale.png) — Hold5 (maniglia di top) in alto sulla frontale
- [screenshots/10-faccia-sinistra.png](screenshots/10-faccia-sinistra.png) — Faccia sinistra: piede basso, listello, svaso vicino allo spigolo, buco sulla banda alta
- [screenshots/11-macro3-faccia-destra.png](screenshots/11-macro3-faccia-destra.png) — Hold3 (macro 53x52 cm) sulla faccia destra strapiombante
- [screenshots/12-insieme-dopo-tracciatura.png](screenshots/12-insieme-dopo-tracciatura.png) — Vista d'insieme dopo la tracciatura dei due blocchi
- [screenshots/13-fronte-Hold1.png](screenshots/13-fronte-Hold1.png) — Hold1 (macro) vista lungo la normale
- [screenshots/14-profilo-Hold1.png](screenshots/14-profilo-Hold1.png) — Hold1 (macro) di profilo: appoggio sulla superficie
- [screenshots/15-fronte-Hold7.png](screenshots/15-fronte-Hold7.png) — Hold7 (crimp) vista lungo la normale
- [screenshots/16-profilo-Hold7.png](screenshots/16-profilo-Hold7.png) — Hold7 (crimp) di profilo: appoggio sulla superficie
- [screenshots/17-fronte-Hold19.png](screenshots/17-fronte-Hold19.png) — Hold19 (duotex) vista lungo la normale
- [screenshots/18-profilo-Hold19.png](screenshots/18-profilo-Hold19.png) — Hold19 (duotex) di profilo: appoggio sulla superficie
- [screenshots/19-fronte-Hold20.png](screenshots/19-fronte-Hold20.png) — Hold20 (sloper) vista lungo la normale
- [screenshots/20-profilo-Hold20.png](screenshots/20-profilo-Hold20.png) — Hold20 (sloper) di profilo: appoggio sulla superficie
- [screenshots/21-fronte-Hold3.png](screenshots/21-fronte-Hold3.png) — Hold3 (macro) vista lungo la normale
- [screenshots/22-profilo-Hold3.png](screenshots/22-profilo-Hold3.png) — Hold3 (macro) di profilo: appoggio sulla superficie
- [screenshots/23-fronte-Hold4.png](screenshots/23-fronte-Hold4.png) — Hold4 (jug) vista lungo la normale
- [screenshots/24-profilo-Hold4.png](screenshots/24-profilo-Hold4.png) — Hold4 (jug) di profilo: appoggio sulla superficie
- [screenshots/25-fronte-Hold17.png](screenshots/25-fronte-Hold17.png) — Hold17 (horn) vista lungo la normale
- [screenshots/26-profilo-Hold17.png](screenshots/26-profilo-Hold17.png) — Hold17 (horn) di profilo: appoggio sulla superficie
- [screenshots/27-popup-macro-1m4.png](screenshots/27-popup-macro-1m4.png) — Popup di Hold1 (macro) da 1.4 m
- [screenshots/28-frecce-macro-1m4.png](screenshots/28-frecce-macro-1m4.png) — Frecce di spostamento di Hold1 (macro) da 1.4 m
- [screenshots/29-drag-macro-dal-bordo-inizio.png](screenshots/29-drag-macro-dal-bordo-inizio.png) — Hold1 afferrata a 225 mm dal centro, cursore mosso di 7 px: shadow candidata a 235 mm dalla posa
- [screenshots/30-drag-macro-dal-bordo-fine.png](screenshots/30-drag-macro-dal-bordo-fine.png) — Hold1 dopo il drag libero dal bordo
- [screenshots/31-popup-macro-0m5.png](screenshots/31-popup-macro-0m5.png) — Popup di Hold1 (macro) da 0.5 m: il macro riempie lo schermo
- [screenshots/32-frecce-macro-0m5.png](screenshots/32-frecce-macro-0m5.png) — Frecce di Hold1 (macro) da 0.5 m
- [screenshots/33-rotazione-macro-0m5.png](screenshots/33-rotazione-macro-0m5.png) — Maniglie di rotazione di Hold1 (macro) da 0.5 m
- [screenshots/34-dettagli-macro.png](screenshots/34-dettagli-macro.png) — Dettagli di Hold1 (macro)
