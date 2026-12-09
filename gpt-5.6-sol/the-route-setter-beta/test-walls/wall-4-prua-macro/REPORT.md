# Report scenario: wall-4-prua-macro

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-4-prua-macro`
- Eseguito: 2026-12-09T21:54:50.321Z → 2026-12-09T22:04:04.025Z
- Azioni: 120/128 riuscite; errori console/rete: 0
- Parete: 39 facce, 112 triangoli, dimensioni 4.30 × 3.70 × 2.20 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| orbit | 14/14 (100%) | - |
| use | 21/22 (95%) | not-in-catalog×1 |
| attach | 23/24 (96%) | wall-collision×1 |
| aim | 7/7 (100%) | - |
| escape | 8/8 (100%) | - |
| focus | 13/13 (100%) | - |
| select | 5/5 (100%) | - |
| menu | 5/5 (100%) | - |
| move-click | 2/6 (33%) | wall-collision×1, surface-gap×1, normal-limit×1, hold-collision×1 |
| move-drag-arrow | 2/2 (100%) | - |
| move-drag-free | 5/7 (71%) | wall-collision×1, hold-collision×1 |
| details | 2/2 (100%) | - |
| rotate-drag | 3/3 (100%) | - |
| rotate-click | 1/1 (100%) | - |
| detach | 2/2 (100%) | - |
| remove | 1/1 (100%) | - |
| zoom | 1/1 (100%) | - |
| pan | 1/1 (100%) | - |
| generate-image | 3/3 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| macro | 12/16 (75%) | not-in-catalog×1, wall-collision×3 |
| crimp | 6/6 (100%) | - |
| foot | 14/17 (82%) | normal-limit×1, hold-collision×2 |
| jug | 4/4 (100%) | - |
| blob | 2/2 (100%) | - |
| duotex | 2/2 (100%) | - |
| flat | 2/2 (100%) | - |
| pinch | 5/5 (100%) | - |
| dual | 2/2 (100%) | - |
| horn | 2/2 (100%) | - |
| rail | 4/4 (100%) | - |
| sloper | 8/9 (89%) | surface-gap×1 |
| pocket | 2/2 (100%) | - |

### Aggancio per tipo di presa

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| macro | 3/4 (75%) | wall-collision×1 |
| crimp | 3/3 (100%) | - |
| foot | 5/5 (100%) | - |
| jug | 2/2 (100%) | - |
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
| panel F/0 | 2/4 (50%) | wall-collision×2 |
| volume-face CUNEO | 5/5 (100%) | - |
| volume-face DOME | 6/7 (86%) | normal-limit×1 |
| volume-face BOX | 7/7 (100%) | - |
| panel L/0 | 6/9 (67%) | surface-gap×1, hold-collision×2 |
| panel L/1 | 2/2 (100%) | - |
| panel R/1 | 2/2 (100%) | - |
| panel R/0 | 1/2 (50%) | wall-collision×1 |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |
| wall-collision | 0/3 (0%) | wall-collision×3 |
| surface-gap | 0/1 (0%) | surface-gap×1 |
| normal-limit | 0/1 (0%) | normal-limit×1 |
| hold-collision | 0/2 (0%) | hold-collision×2 |

## Note

- Parete: L/0 tilt -6° n=[-0.7,0.1,0.7]; L/1 tilt 12° n=[-0.69,-0.21,0.69]; F/0 tilt 15° n=[0,-0.26,0.97]; F/1 tilt 25° n=[0,-0.42,0.91]; R/0 tilt 28° n=[0.51,-0.47,0.72]; R/1 tilt 28° n=[0.51,-0.47,0.72]
- wall.warnings: nessuno
- Avvio stack (backend + collider + Vite): 3706 ms. Collider: Hold1=Ready, Hold2=Ready, Hold3=Ready, Hold4=Ready, Hold5=Ready, Hold6=Ready, Hold7=Ready, Hold8=Ready, Hold9=Ready, Hold10=Ready, Hold11=Ready, Hold12=Ready, Hold13=Ready, Hold14=Ready, Hold15=Ready, Hold16=Ready, Hold17=Ready, Hold18=Ready, Hold19=Ready, Hold20=Ready
- Apertura pagina fino a "Parete pronta": 5463 ms (di cui attesa stato 942 ms).
- Feedback UI dopo macro contro cuneo: "Collisione con la parete."
- Overlay [macro popup 1.4 m] Hold1 a 1.4 m, modalita idle: popup box 795,226,361,38 ok; maniglie nessuna
- Overlay [macro frecce 1.4 m] Hold1 a 1.4 m, modalita moving: popup box 795,186,361,38 ok; maniglie up@960,232 left@679,464 right@1241,464 down@960,696
- Drag libero del macro dal bordo: {"status":"committed","grabOffsetMm":225,"jumpAfter7pxMm":9.1,"cursorTravelMm":57.9,"holdMovedMm":58.2,"extraJumpMm":0.3,"pxPerMeter":773,"message":"Spostamento applicato."} (ok)
- Overlay [macro popup 0.5 m] Hold1 a 0.5 m, modalita idle: popup box 902,83,361,38 ok; maniglie nessuna
- Overlay [macro frecce 0.5 m] Hold1 a 0.5 m, modalita moving: popup box 902,83,361,38 ok; maniglie up@936,129 left@312,495 right@1560,495 down@936,860
- Overlay [macro rotazione 0.5 m] Hold1 a 0.5 m, modalita rotating: popup box 902,83,361,38 ok; maniglie counterclockwise@868,473 clockwise@993,473
- Macro da 0.5 m: frecce problematiche=nessuna; rotazione problematiche=nessuna
- Hold2 macro verso il cuneo: 7/18 passi, 77.2 mm, motivo wall-collision, messaggio "Movimento arrestato al contatto con la parete." {"blocker":"wall","penetrationMm":5,"toleranceMm":5,"uncertain":false}; distanza libera teorica lungo il pannello fra bordo basso del macro e sommita del cuneo ≈ 69 mm
- Hold3 macro trascinato 18 cm sopra il box: rifiutato wall-collision {"blocker":"wall","penetrationMm":33.62,"toleranceMm":5,"uncertain":false}; feedback "Collisione con la parete. Movimento annullato."
- Hold20 click destra verso lo spigolo (distante ~138 mm): 14/20 passi, 140 mm, motivo surface-gap, messaggio "Cambio di superficie raggiunto: per passare su un'altra faccia usa il trascinamento."
- Hold20 drag freccia oltre lo spigolo: ok, 151.34 mm; normale finale [0,-0.26,0.97]
- Hold20 dopo F→L/1: rotazione dell'alto -7.3° (trasporto dell'orientamento fra facce)
- Hold8 svaso F/1→DOME/11: ok, errore 0.5 mm, normale 0°, alto -9.8°
- Overlay [piede popup 0.6 m] Hold13 a 0.63 m, modalita idle: popup box 767,423,361,38 ok; maniglie nessuna
- Overlay [piede frecce 0.6 m] Hold13 a 0.63 m, modalita moving: popup box 767,383,361,38 ok; maniglie up@931,429 left@883,475 right@979,475 down@931,521
- Hold13 piede a click verso la faccetta vicina: 12/25 passi, 120 mm, motivo normal-limit, messaggio "Cambio di inclinazione raggiunto: per passare su un'altra faccia usa il trascinamento."
- Overlay [pinza rotazione 1.2 m] Hold9 a 1.26 m, modalita rotating: popup box 768,319,361,38 ok; maniglie counterclockwise@867,472 clockwise@992,472
- Hold12 piede sul listello Hold15: rifiutato hold-collision {"blocker":"hold","penetrationMm":8.41,"toleranceMm":1,"uncertain":false}; feedback "Collisione con un'altra presa. Movimento annullato."
- Hold12 a click verso il listello: 2/8 passi, motivo hold-collision {"blocker":"hold","penetrationMm":1,"toleranceMm":1,"uncertain":false}
- Dopo Escape in Aggancia: modalita idle, Hold11 detached, selezione null
- Overlay [piede popup 7 m] Hold13 a 6.4 m, modalita idle: popup box 831,274,361,38 ok; maniglie nessuna
- Stato finale: 20 prese in scena, 20 agganciate; catalogo residuo 0
- Utilizza con presa nata fuori vista (popup assente): 0 volte su 21
- Aggancio: Hold1 macro → F/1 (tilt 25°, nz 0.91) u=0.3 v=0.14: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold2 macro → F/0 (tilt 15°, nz 0.97) u=0.74 v=0.42: KO wall-collision {"blocker":"wall","penetrationMm":28.38,"toleranceMm":5,"uncertain":false} [macro contro CUNEO (atteso rifiuto)]
- Aggancio: Hold2 macro → F/0 u=0.3 v=0.82 (secondo click senza uscire da Aggancia): OK, errore posizione 0 mm, alto 0°
- Aggancio: Hold6 crimp → CUNEO/0 (tilt 36.25°, nz 0.81) u=0.3 v=0.65: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold11 foot → CUNEO/0 (tilt 36.25°, nz 0.81) u=0.75 v=0.2: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold4 jug → CUNEO/1 (tilt -75°, nz 0.26) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto null°
- Aggancio: Hold7 crimp → CUNEO/2 (tilt 0°, nz 0) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold13 foot → DOME/9 (tilt -8.97°, nz 0.96) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold14 blob → DOME/12 (tilt 33.09°, nz 0.63) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold19 duotex → DOME/0 (tilt -10.45°, nz 0.46) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold16 flat → DOME/17 (tilt 14.63°, nz 0.96) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold9 pinch → BOX/0 (tilt 28°, nz 0.72) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold18 dual → BOX/4 (tilt 0°, nz 0.57) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold17 horn → BOX/3 (tilt -62°, nz 0.38) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold5 jug → F/1 (tilt 25°, nz 0.91) u=0.55 v=0.93: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold12 foot → L/0 (tilt -6°, nz 0.7) u=0.35 v=0.1: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold15 rail → L/0 (tilt -6°, nz 0.7) u=0.5 v=0.45: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold20 sloper → L/0 (tilt -6°, nz 0.7) u=0.88 v=0.75: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold10 pocket → L/1 (tilt 12°, nz 0.69) u=0.5 v=0.35: OK, errore posizione 25.9 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold8 sloper → F/1 (tilt 25°, nz 0.91) u=0.1 v=0.55: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold3 macro → R/1 (tilt 28°, nz 0.72) u=0.5 v=0.45: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold6 crimp → R/0 (tilt 28°, nz 0.72) u=0.7 v=0.2: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0° [riaggancio altrove (faccia destra, in basso)]
- Aggancio: Hold11 foot → CUNEO/3 (tilt 0°, nz 0) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0° [riuso dopo Rimuovi (fianco destro del cuneo, normale +X)]
- Aggancio: Hold12 foot → BOX/2 (tilt 0°, nz -0.57) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0° [riaggancio sul fianco del box che guarda indietro (nz<0)]
- Durata totale scenario (stack incluso): 554 s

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
| 1 | open | - | - | OK | - | 942 | `{"triMeshTriangles":112,"wallCenter":[0,1.85,0.287],"wallMaxDimension":4.298,"catalogCount":20}` |
| 2 | orbit | - | - | OK | - | 547 | `{"camera":[-5.342,2.194,5.634]}` |
| 3 | orbit | - | - | OK | - | 548 | `{"camera":[5.342,2.194,5.634]}` |
| 4 | orbit | - | - | OK | - | 459 | `{"camera":[0,2.194,7.845]}` |
| 5 | use | Hold1 macro | - | OK | - | 399 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.952,2.5286],"inView":true,"menuVisible":true,"cameraToHoldM":5.322}` |
| 6 | attach | Hold1 macro | F/1 | OK | - | 3231 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.118,1.98,0.5861],"faceId":"F/1","viewAngleDeg":0.1,"cameraDistance":2.603,"shadowVisible":t...` |
| 7 | use (riuso dello stesso modello gia in scena (atteso: non disponibile)) | Hold1 macro | - | KO | not-in-catalog | 28 | `{"feedback":"Presa agganciata."}` |
| 8 | use | Hold2 macro | - | OK | - | 424 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.1167,1.5428,1.5312],"inView":true,"menuVisible":true,"cameraToHoldM":1.562}` |
| 9 | attach (macro contro CUNEO (atteso rifiuto)) | Hold2 macro | F/0 | KO | wall-collision | 6224 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[-0.0088,0.714,0.1913],"faceId":"F/0","viewAngleDeg":0.1,"cameraDistance":2.4,"s...` |
| 10 | attach (secondo click nella stessa modalita Aggancia, punto libero) | Hold2 macro | F/0 | OK | - | 625 | `{"status":"applied","message":"Presa agganciata.","faceId":"F/0","positionErrorMm":0,"normalErrorDeg":0,"upRollDeg":0}` |
| 11 | use | Hold6 crimp | - | OK | - | 471 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.0051,0.4649,1.1185],"inView":true,"menuVisible":true,"cameraToHoldM":1.44}` |
| 12 | attach | Hold6 crimp | CUNEO/0 | OK | - | 9889 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.6975,0.7855,0.446],"faceId":"CUNEO/0","viewAngleDeg":0,"cameraDistance":1.801,"shadowVisibl...` |
| 13 | use | Hold11 foot | - | OK | - | 388 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.6969,0.3595,1.027],"inView":true,"menuVisible":true,"cameraToHoldM":1.081}` |
| 14 | attach | Hold11 foot | CUNEO/0 | OK | - | 8546 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.3375,0.4351,0.189],"faceId":"CUNEO/0","viewAngleDeg":0.1,"cameraDistance":1.497,"shadowVisi...` |
| 15 | use | Hold4 jug | - | OK | - | 490 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.3365,0.0808,0.672],"inView":true,"menuVisible":true,"cameraToHoldM":0.898}` |
| 16 | attach | Hold4 jug | CUNEO/1 | OK | - | 9236 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.5375,1.1034,0.4768],"faceId":"CUNEO/1","viewAngleDeg":0,"cameraDistance":1.51,"shadowVisibl...` |
| 17 | use | Hold7 crimp | - | OK | - | 478 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.5375,1.6866,0.6336],"inView":true,"menuVisible":true,"cameraToHoldM":0.906}` |
| 18 | attach | Hold7 crimp | CUNEO/2 | OK | - | 3729 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9375,0.8287,0.3428],"faceId":"CUNEO/2","viewAngleDeg":0,"cameraDistance":1.512,"shadowVisib...` |
| 19 | use | Hold13 foot | - | OK | - | 432 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.5423,0.8287,0.3432],"inView":true,"menuVisible":true,"cameraToHoldM":0.907}` |
| 20 | attach | Hold13 foot | DOME/9 | OK | - | 12668 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4651,2.866,1.2555],"faceId":"DOME/9","viewAngleDeg":0.2,"cameraDistance":1.516,"shadowVisibl...` |
| 21 | use | Hold14 blob | - | OK | - | 431 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.608,2.9614,1.8371],"inView":true,"menuVisible":true,"cameraToHoldM":0.91}` |
| 22 | attach | Hold14 blob | DOME/12 | OK | - | 6598 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0529,2.4924,1.0813],"faceId":"DOME/12","viewAngleDeg":0,"cameraDistance":1.52,"shadowVisible...` |
| 23 | use | Hold19 duotex | - | OK | - | 451 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.2797,2.1605,1.4671],"inView":true,"menuVisible":true,"cameraToHoldM":0.912}` |
| 24 | attach | Hold19 duotex | DOME/0 | OK | - | 8261 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7426,2.8136,1.0686],"faceId":"DOME/0","viewAngleDeg":0.1,"cameraDistance":1.601,"shadowVisib...` |
| 25 | use | Hold16 flat | - | OK | - | 449 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.2997,2.93,1.3617],"inView":true,"menuVisible":true,"cameraToHoldM":0.96}` |
| 26 | attach | Hold16 flat | DOME/17 | OK | - | 3922 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4033,2.6981,1.2626],"faceId":"DOME/17","viewAngleDeg":0.1,"cameraDistance":1.624,"shadowVisi...` |
| 27 | aim | - | - | OK | - | 1453 | `{"screen":[950.2,486.8],"viewAngleDeg":0.3,"distance":2.195}` |
| 28 | use | Hold9 pinch | - | OK | - | 418 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.407,2.5207,2.1222],"inView":true,"menuVisible":true,"cameraToHoldM":1.317}` |
| 29 | attach | Hold9 pinch | BOX/0 | OK | - | 13812 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9091,0.9225,0.3243],"faceId":"BOX/0","viewAngleDeg":0,"cameraDistance":1.8,"shadowVisible":t...` |
| 30 | use | Hold18 dual | - | OK | - | 464 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.2742,0.5848,0.8447],"inView":true,"menuVisible":true,"cameraToHoldM":1.08}` |
| 31 | attach | Hold18 dual | BOX/4 | OK | - | 3727 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5106,0.9883,0.4525],"faceId":"BOX/4","viewAngleDeg":0,"cameraDistance":1.6,"shadowVisible":t...` |
| 32 | use | Hold17 horn | - | OK | - | 427 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.0134,0.9884,0.8199],"inView":true,"menuVisible":true,"cameraToHoldM":0.96}` |
| 33 | attach | Hold17 horn | BOX/3 | OK | - | 6320 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9123,1.2311,0.3288],"faceId":"BOX/3","viewAngleDeg":0,"cameraDistance":1.59,"shadowVisible":...` |
| 34 | use | Hold5 jug | - | OK | - | 474 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.0838,1.7925,0.5738],"inView":true,"menuVisible":true,"cameraToHoldM":0.954}` |
| 35 | attach | Hold5 jug | F/1 | OK | - | 11230 | `{"status":"applied","message":"Presa agganciata.","requested":[0.6126,3.56,1.3228],"faceId":"F/1","viewAngleDeg":0.1,"cameraDistance":2.195,"shadowVisible":t...` |
| 36 | use | Hold12 foot | - | OK | - | 637 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.6137,3.1885,2.1183],"inView":true,"menuVisible":true,"cameraToHoldM":1.317}` |
| 37 | attach | Hold12 foot | L/0 | OK | - | 13445 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.7935,0.17,-0.483],"faceId":"L/0","viewAngleDeg":0.1,"cameraDistance":1.8,"shadowVisible":tr...` |
| 38 | use | Hold15 rail | - | OK | - | 632 | `{"spawnCandidateIndex":0,"selected":true,"position":[-2.2989,0.2456,0.0242],"inView":true,"menuVisible":true,"cameraToHoldM":1.08}` |
| 39 | attach | Hold15 rail | L/0 | OK | - | 8587 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4237,0.765,-0.2016],"faceId":"L/0","viewAngleDeg":0.1,"cameraDistance":2.201,"shadowVisible...` |
| 40 | use | Hold20 sloper | - | OK | - | 479 | `{"spawnCandidateIndex":0,"selected":true,"position":[-2.041,0.8569,0.4196],"inView":true,"menuVisible":true,"cameraToHoldM":1.321}` |
| 41 | attach | Hold20 sloper | L/0 | OK | - | 7676 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9022,1.275,0.2441],"faceId":"L/0","viewAngleDeg":0.1,"cameraDistance":2.199,"shadowVisible"...` |
| 42 | use | Hold10 pocket | - | OK | - | 423 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.518,1.3672,0.8653],"inView":true,"menuVisible":true,"cameraToHoldM":1.319}` |
| 43 | attach | Hold10 pocket | L/1 | OK | - | 4075 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9058,2.4,0.3877],"faceId":"L/1","viewAngleDeg":0.1,"cameraDistance":2.215,"shadowVisible":f...` |
| 44 | use | Hold8 sloper | - | OK | - | 423 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.5177,2.2157,1.0013],"inView":true,"menuVisible":true,"cameraToHoldM":1.329}` |
| 45 | attach | Hold8 sloper | F/1 | OK | - | 8952 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.2831,2.8,0.9685],"faceId":"F/1","viewAngleDeg":0,"cameraDistance":2.206,"shadowVisible":tru...` |
| 46 | use | Hold3 macro | - | OK | - | 615 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.2824,2.427,1.7682],"inView":true,"menuVisible":true,"cameraToHoldM":1.324}` |
| 47 | attach | Hold3 macro | R/1 | OK | - | 21946 | `{"status":"applied","message":"Presa agganciata.","requested":[1.5157,2.6,0.6013],"faceId":"R/1","viewAngleDeg":0.1,"cameraDistance":2.6,"shadowVisible":true...` |
| 48 | aim | - | - | OK | - | 7494 | `{"screen":[952,487.3],"viewAngleDeg":0.1,"distance":6.498}` |
| 49 | escape | - | - | OK | - | 161 | `{}` |
| 50 | focus | Hold1 macro | - | OK | - | 6668 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.3}` |
| 51 | orbit | - | - | OK | - | 711 | `{"camera":[1.041,1.43,0.792]}` |
| 52 | focus | Hold7 crimp | - | OK | - | 6143 | `{"screen":[952.1,488.4],"viewAngleDeg":0.1,"distance":0.7}` |
| 53 | orbit | - | - | OK | - | 800 | `{"camera":[-1.118,0.829,1.019]}` |
| 54 | focus | Hold19 duotex | - | OK | - | 18150 | `{"screen":[948,488.3],"viewAngleDeg":0.3,"distance":0.699}` |
| 55 | orbit | - | - | OK | - | 940 | `{"camera":[0.589,2.941,1.737]}` |
| 56 | focus | Hold20 sloper | - | OK | - | 13364 | `{"screen":[950.9,487.8],"viewAngleDeg":0.1,"distance":0.7}` |
| 57 | orbit | - | - | OK | - | 716 | `{"camera":[-0.502,1.348,0.815]}` |
| 58 | focus | Hold3 macro | - | OK | - | 19937 | `{"screen":[954.1,488.6],"viewAngleDeg":0.1,"distance":1.3}` |
| 59 | orbit | - | - | OK | - | 629 | `{"camera":[0.703,1.991,1.416]}` |
| 60 | focus | Hold4 jug | - | OK | - | 7876 | `{"screen":[952,488.3],"viewAngleDeg":0,"distance":0.701}` |
| 61 | orbit | - | - | OK | - | 690 | `{"camera":[-0.537,1.167,1.172]}` |
| 62 | focus | Hold1 macro | - | OK | - | 5357 | `{"screen":[952,487.3],"viewAngleDeg":0.1,"distance":1.401}` |
| 63 | select | Hold1 macro | - | OK | - | 169 | `{"attempt":0}` |
| 64 | menu:Sposta | - | - | OK | - | 157 | `{"mode":"moving"}` |
| 65 | move-click:right (macro passi da 1 cm) | Hold1 macro | F/1 | OK | - | 472 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 66 | move-click:up (macro passi da 1 cm) | Hold1 macro | F/1 | OK | - | 292 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 67 | move-drag-arrow:left | Hold1 macro | F/1 | OK | - | 1321 | `{"status":"committed","message":"Spostamento applicato.","pixels":80,"previewActive":true,"shadowVisible":true,"movedMm":104.29}` |
| 68 | move-drag-free:bordo (macro afferrato dal bordo) | Hold1 macro | F/1 | OK | - | 1426 | `{"status":"committed","grabOffsetMm":225,"jumpAfter7pxMm":9.1,"cursorTravelMm":57.9,"holdMovedMm":58.2,"extraJumpMm":0.3,"pxPerMeter":773,"message":"Spostame...` |
| 69 | escape | - | - | OK | - | 206 | `{}` |
| 70 | focus | Hold1 macro | - | OK | - | 4494 | `{"screen":[951.7,488.9],"viewAngleDeg":0.1,"distance":0.501}` |
| 71 | select | Hold1 macro | - | OK | - | 166 | `{"attempt":0}` |
| 72 | menu:Sposta | - | - | OK | - | 218 | `{"mode":"moving"}` |
| 73 | menu:Ruota | - | - | OK | - | 228 | `{"mode":"rotating"}` |
| 74 | details | Hold1 macro | - | OK | - | 1387 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screensh...` |
| 75 | escape | - | - | OK | - | 209 | `{}` |
| 76 | focus | Hold2 macro | - | OK | - | 6363 | `{"screen":[952,487.2],"viewAngleDeg":0.1,"distance":1.6}` |
| 77 | move-click:down (macro a passi da 1 cm contro il cuneo (atteso arresto)) | Hold2 macro | F/0 | KO | wall-collision | 1287 | `{"status":"blocked","message":"Movimento arrestato al contatto con la parete.","requested":18,"applied":7,"movedMm":77.18,"results":["applied","blocked:wall-...` |
| 78 | orbit | - | - | OK | - | 607 | `{"camera":[1.21,0.979,0.642]}` |
| 79 | aim | - | - | OK | - | 16469 | `{"screen":[951.9,487.2],"viewAngleDeg":0.1,"distance":3.807}` |
| 80 | move-drag-free (macro trascinato contro BOX (atteso rifiuto)) | Hold3 macro | R/0 | KO | wall-collision | 2115 | `{"status":"invalid-endpoint","message":"Collisione con la parete. Movimento annullato.","shadowVisible":true,"grabOffsetPx":0.5,"movedMm":0,"positionErrorMm"...` |
| 81 | rotate-drag (macro ruotato con drag) | Hold3 macro | R/1 | OK | - | 1430 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":45,"previewDeg":-45,"twistDeltaDeg":-45}` |
| 82 | focus | Hold20 sloper | - | OK | - | 6654 | `{"screen":[950.4,488.4],"viewAngleDeg":0.1,"distance":2.417}` |
| 83 | orbit | - | - | OK | - | 500 | `{"camera":[-1.84,1.529,2.458]}` |
| 84 | move-click:right (click verso lo spigolo L|F) | Hold20 sloper | L/0 | KO | surface-gap | 1997 | `{"status":"blocked","message":"Cambio di superficie raggiunto: per passare su un'altra faccia usa il trascinamento.","requested":20,"applied":14,"movedMm":14...` |
| 85 | move-drag-arrow:right (drag freccia oltre lo spigolo L→F) | Hold20 sloper | - | OK | - | 1157 | `{"status":"committed","message":"Spostamento applicato.","pixels":60,"previewActive":true,"shadowVisible":true,"movedMm":151.34}` |
| 86 | move-drag-free (drag libero L→F attraverso lo spigolo) | Hold20 sloper | F/0 | OK | - | 1242 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2.6,"movedMm":283.8,"positionErrorMm":0.5,"normalErrorDeg":0}` |
| 87 | move-drag-free (drag libero F→L (banda alta)) | Hold20 sloper | L/1 | OK | - | 1119 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2.6,"movedMm":406.32,"positionErrorMm":0.3,"normalErrorDeg":0}` |
| 88 | aim | - | - | OK | - | 8925 | `{"screen":[953.2,487.9],"viewAngleDeg":0,"distance":2.6}` |
| 89 | move-drag-free (drag libero pannello→semisfera) | Hold8 sloper | DOME/11 | OK | - | 2193 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":1,"movedMm":408.66,"positionErrorMm":0.5,"normalErrorDeg":0}` |
| 90 | focus | Hold13 foot | - | OK | - | 8549 | `{"screen":[947.6,490.6],"viewAngleDeg":0.3,"distance":0.634}` |
| 91 | select | Hold13 foot | - | OK | - | 194 | `{"attempt":0}` |
| 92 | menu:Sposta | - | - | OK | - | 201 | `{"mode":"moving"}` |
| 93 | move-click:left (click fra faccette della semisfera (27° fra le normali)) | Hold13 foot | DOME/9 | KO | normal-limit | 2485 | `{"status":"blocked","message":"Cambio di inclinazione raggiunto: per passare su un'altra faccia usa il trascinamento.","requested":25,"applied":12,"movedMm":...` |
| 94 | details | Hold13 foot | - | OK | - | 1523 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screensh...` |
| 95 | focus | Hold9 pinch | - | OK | - | 13481 | `{"screen":[950.6,487.6],"viewAngleDeg":0.1,"distance":1.265}` |
| 96 | rotate-click:clockwise | Hold9 pinch | BOX/0 | OK | - | 2048 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":-5}` |
| 97 | rotate-drag | Hold9 pinch | BOX/0 | OK | - | 3218 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":90,"previewDeg":-90,"twistDeltaDeg":-90}` |
| 98 | rotate-drag | Hold15 rail | L/0 | OK | - | 20617 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-30,"previewDeg":29.999999999999996,"twistDeltaDeg":30}` |
| 99 | focus | Hold15 rail | - | OK | - | 856 | `{"screen":[952,487.5],"viewAngleDeg":0.1,"distance":1.8}` |
| 100 | move-drag-free (piede trascinato sopra il listello (atteso rifiuto)) | Hold12 foot | L/0 | KO | hold-collision | 2228 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"grabOffsetPx":2.5,"movedMm":0,"positionErr...` |
| 101 | move-drag-free (piede 7 cm sotto il listello) | Hold12 foot | L/0 | OK | - | 1799 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2.5,"movedMm":703.43,"positionErrorMm":0.7,"normalErrorDeg":0}` |
| 102 | move-click:up (piede a click contro il listello (atteso arresto)) | Hold12 foot | L/0 | KO | hold-collision | 540 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":8,"applied":2,"movedMm":28.46,"results":["applied","blocked:h...` |
| 103 | escape:durante-drag (Escape durante un drag di freccia) | Hold9 pinch | BOX/0 | OK | - | 22862 | `{"previewDuringDrag":true,"modeAfterEscape":"idle","modeAfterRelease":"idle","selectedAfter":null,"movedMm":0,"previewObjects":0,"lastStatus":"cancelled"}` |
| 104 | detach | Hold6 crimp | - | OK | - | 24532 | `{"status":"applied","message":"Presa sganciata."}` |
| 105 | attach (riaggancio altrove (faccia destra, in basso)) | Hold6 crimp | R/0 | OK | - | 26637 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7227,0.34,-0.3104],"faceId":"R/0","viewAngleDeg":0.1,"cameraDistance":2,"shadowVisible":true...` |
| 106 | remove | Hold11 foot | - | OK | - | 511 | `{"feedback":"Hold11 riportata nel catalogo."}` |
| 107 | use | Hold11 foot | - | OK | - | 511 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.1249,-0.0331,0.2718],"inView":true,"menuVisible":true,"cameraToHoldM":1.2}` |
| 108 | menu:Aggancia | - | - | OK | - | 219 | `{"mode":"attach-targeting"}` |
| 109 | escape (Escape durante Aggancia) | - | - | OK | - | 178 | `{}` |
| 110 | aim (inquadratura per riselezionare Hold11 libera) | - | - | OK | - | 8636 | `{"screen":[952.2,487.2],"viewAngleDeg":0,"distance":7.001}` |
| 111 | attach (riuso dopo Rimuovi (fianco destro del cuneo, normale +X)) | Hold11 foot | CUNEO/3 | OK | - | 10549 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.1375,0.8287,0.3428],"faceId":"CUNEO/3","viewAngleDeg":38.6,"cameraDistance":1.5,"shadowVisi...` |
| 112 | detach | Hold12 foot | - | OK | - | 10065 | `{"status":"applied","message":"Presa sganciata."}` |
| 113 | attach (riaggancio sul fianco del box che guarda indietro (nz<0)) | Hold12 foot | BOX/2 | OK | - | 8715 | `{"status":"applied","message":"Presa agganciata.","requested":[1.1659,0.9883,-0.0064],"faceId":"BOX/2","viewAngleDeg":0,"cameraDistance":1.497,"shadowVisible...` |
| 114 | escape | - | - | OK | - | 163 | `{}` |
| 115 | aim | - | - | OK | - | 12238 | `{"screen":[952.1,487.2],"viewAngleDeg":0.1,"distance":7}` |
| 116 | select:piede-da-lontano (click singolo su piede da 2 cm a 7 m) | Hold13 foot | DOME/9 | OK | - | 387 | `{"selected":"Hold13","sizeOnScreenPx":3.5,"cameraDistance":6.4,"click":[1012,322]}` |
| 117 | escape | - | - | OK | - | 251 | `{}` |
| 118 | orbit (vista da destra: la faccia sinistra e nascosta dietro la prua) | - | - | OK | - | 1170 | `{"camera":[6.066,1.896,4.097]}` |
| 119 | select:presa-nascosta (click dove sta una presa nascosta dietro la prua (atteso: nessuna selezione di Hold15)) | Hold15 rail | L/0 | OK | - | 357 | `{"selected":null,"occludedByWall":true,"facing":false,"viewAngleDeg":104.2,"click":[948,628]}` |
| 120 | escape | - | - | OK | - | 301 | `{}` |
| 121 | zoom | - | - | OK | - | 461 | `{"camera":[5.201,1.897,3.597]}` |
| 122 | pan | - | - | OK | - | 650 | `{}` |
| 123 | aim | - | - | OK | - | 2994 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":5.996}` |
| 124 | generate-image (frontale) | - | - | OK | - | 2365 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screenshots\\g...` |
| 125 | orbit | - | - | OK | - | 884 | `{"camera":[-3.973,1.065,5.016]}` |
| 126 | generate-image (tre quarti da sinistra) | - | - | OK | - | 1766 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screenshots\\g...` |
| 127 | orbit | - | - | OK | - | 802 | `{"camera":[3.981,1.065,5.009]}` |
| 128 | generate-image (tre quarti da destra) | - | - | OK | - | 1226 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screenshots\\g...` |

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
- [screenshots/25-popup-macro-1m4.png](screenshots/25-popup-macro-1m4.png) — Popup di Hold1 (macro) da 1.4 m
- [screenshots/26-frecce-macro-1m4.png](screenshots/26-frecce-macro-1m4.png) — Frecce di spostamento di Hold1 (macro) da 1.4 m
- [screenshots/27-drag-macro-dal-bordo-inizio.png](screenshots/27-drag-macro-dal-bordo-inizio.png) — Hold1 afferrata a 225 mm dal centro, cursore mosso di 7 px: shadow candidata a 9.1 mm dalla posa
- [screenshots/28-drag-macro-dal-bordo-fine.png](screenshots/28-drag-macro-dal-bordo-fine.png) — Hold1 dopo il drag libero dal bordo
- [screenshots/29-popup-macro-0m5.png](screenshots/29-popup-macro-0m5.png) — Popup di Hold1 (macro) da 0.5 m: il macro riempie lo schermo
- [screenshots/30-frecce-macro-0m5.png](screenshots/30-frecce-macro-0m5.png) — Frecce di Hold1 (macro) da 0.5 m
- [screenshots/31-rotazione-macro-0m5.png](screenshots/31-rotazione-macro-0m5.png) — Maniglie di rotazione di Hold1 (macro) da 0.5 m
- [screenshots/32-dettagli-macro.png](screenshots/32-dettagli-macro.png) — Dettagli di Hold1 (macro)
- [screenshots/33-macro2-contro-cuneo-passi.png](screenshots/33-macro2-contro-cuneo-passi.png) — Hold2 (macro) dopo i passi verso il cuneo
- [screenshots/34-macro2-contro-cuneo-profilo.png](screenshots/34-macro2-contro-cuneo-profilo.png) — Hold2 (macro) e cuneo di profilo
- [screenshots/35-rifiuto-macro-contro-box.png](screenshots/35-rifiuto-macro-contro-box.png) — Hold3 (macro) dopo il drag verso il box
- [screenshots/36-macro3-ruotato.png](screenshots/36-macro3-ruotato.png) — Hold3 (macro) ruotato di 45° sulla faccia destra
- [screenshots/37-click-fino-allo-spigolo.png](screenshots/37-click-fino-allo-spigolo.png) — Hold20 portata a click verso lo spigolo L|F
- [screenshots/38-drag-freccia-oltre-spigolo.png](screenshots/38-drag-freccia-oltre-spigolo.png) — Hold20 dopo il drag della freccia oltre lo spigolo
- [screenshots/39-drag-libero-L-F.png](screenshots/39-drag-libero-L-F.png) — Hold20 trascinata sulla frontale vicino allo spigolo
- [screenshots/40-drag-libero-F-L.png](screenshots/40-drag-libero-F-L.png) — Hold20 riportata sulla faccia sinistra, banda alta
- [screenshots/41-drag-pannello-volume.png](screenshots/41-drag-pannello-volume.png) — Hold8 (svaso) trascinata dalla frontale alla semisfera
- [screenshots/42-popup-piede-0m6.png](screenshots/42-popup-piede-0m6.png) — Popup di Hold13 (piede 2 cm) da 0.6 m
- [screenshots/43-frecce-piede-0m6.png](screenshots/43-frecce-piede-0m6.png) — Frecce di Hold13 (piede 2 cm) da 0.6 m
- [screenshots/44-click-fra-faccette.png](screenshots/44-click-fra-faccette.png) — Hold13 dopo i click verso la faccetta adiacente
- [screenshots/45-dettagli-piede.png](screenshots/45-dettagli-piede.png) — Dettagli di Hold13 (piede 2 cm)
- [screenshots/46-pinza-ruotata.png](screenshots/46-pinza-ruotata.png) — Hold9 (pinza) ruotata sul box
- [screenshots/47-listello-ruotato.png](screenshots/47-listello-ruotato.png) — Hold15 (listello) ruotato sulla faccia appoggiata
- [screenshots/48-rifiuto-prese-sovrapposte.png](screenshots/48-rifiuto-prese-sovrapposte.png) — Hold12 (piede) dopo il drag sopra Hold15 (listello)
- [screenshots/49-prese-vicine.png](screenshots/49-prese-vicine.png) — Hold12 (piede) accostata a Hold15 (listello)
- [screenshots/50-dopo-sgancia.png](screenshots/50-dopo-sgancia.png) — Hold6 (tacca) sganciata: torna libera davanti alla parete
- [screenshots/51-piede-su-fianco-box.png](screenshots/51-piede-su-fianco-box.png) — Hold12 (piede) sul fianco destro del box (normale con Z negativa)
- [screenshots/52-selezione-piede-da-lontano.png](screenshots/52-selezione-piede-da-lontano.png) — Click su Hold13 (piede) da 7 m: selezionata, 3.5 px a schermo
- [screenshots/53-selezione-presa-nascosta.png](screenshots/53-selezione-presa-nascosta.png) — Vista da destra: click sulla posizione di Hold15 (nascosta): selezionata=null
- [screenshots/54-vista-laterale-zoom.png](screenshots/54-vista-laterale-zoom.png) — Faccia destra dopo zoom e pan
- [screenshots/guida-frontale.jpg](screenshots/guida-frontale.jpg) — JPG esportato, inquadratura frontale
- [screenshots/guida-tre-quarti-sx.jpg](screenshots/guida-tre-quarti-sx.jpg) — JPG esportato, tre quarti da sinistra
- [screenshots/guida-tre-quarti-dx.jpg](screenshots/guida-tre-quarti-dx.jpg) — JPG esportato, tre quarti da destra
- [screenshots/55-finale.png](screenshots/55-finale.png) — Stato finale (tre quarti da destra)

## Esito dopo le correzioni (2026-12-09)

Riesecuzione di `scenario.mjs` contro l'app con le correzioni `DEC-030`/`DEC-031` (backend `api-publish-2`). Due esecuzioni complete; quella di riferimento (`REPORT.md`, `results.json`, `screenshots/`) è la seconda. Lo storico è in `results-prima.json`, `REPORT-prima.md`, `screenshots-prima/`.

### Numeri prima/dopo

| | Prima | Dopo (esec. 1) | Dopo (esec. 2, riferimento) |
|---|---|---|---|
| Azioni | 147 | 128 | 128 |
| Riuscite | 138 | 120 | 120 |
| Esiti KO | 9 | 8 | 8 |
| Rifiuti per motivo | wall-collision 2, hold-collision 2, path-unresolved 1, surface-gap 1, normal-limit 1, not-in-catalog 1, selected-through-wall 1 | wall-collision 2, hold-collision 2, surface-gap 1, normal-limit 1, not-in-catalog 1, grab-failed 1 (kit) | wall-collision 3, hold-collision 2, surface-gap 1, normal-limit 1, not-in-catalog 1 |
| Errori console/rete | 0 | 0 | 0 |
| Durata totale | 595 s | 608 s | 554 s |
| Presa nata fuori vista dopo `Utilizza` | 19 su 21 (prima analisi), con 20 mire di recupero per 149 s | 0 su 21 | 0 su 21 (1 mira per 9 s, per riselezionare una presa libera dopo Escape) |

Le 19 azioni in meno sono le mire di recupero. Il tempo totale scende di 41 s, anche se gli agganci sono più lenti (219 s contro 147 s per 24 agganci; motivo non isolato).

### Difetti della prima analisi

| Id | Difetto | Stato | Evidenza (esecuzione 2) |
|---|---|---|---|
| D1 | Selezione di una presa nascosta dietro la parete | **RISOLTO** | Click sulla proiezione di Hold15 (coperta, 104° dalla normale): nessuna selezione (`selected: null`; prima `Hold15`). `53-selezione-presa-nascosta`: "Interazione annullata e presa deselezionata", nessun popup. |
| D2 | Drag libero del macro dal bordo: la presa salta sotto il cursore | **RISOLTO** | Presa afferrata a 225 mm dal centro. Dopo 7 px la shadow è a 9,1 mm, cioè 7 px a 773 px/m (prima 235 mm). Al rilascio il cursore ha percorso 57,9 mm e la presa 58,2 mm: scarto 0,3 mm (prima presa 279 mm contro cursore 58 mm). |
| D3 | `Utilizza` con camera vicina: presa fuori vista | **RISOLTO** | 21 `Utilizza` su 21 con presa in vista e popup visibile (prima 19 su 21 fuori vista). |
| D4 | Frecce fuori schermo col macro a 0,5 m | **RISOLTO** | Frecce `up@936,129 left@312,495 right@1560,495 down@936,860`, tutte dentro il canvas (x 304–1600) e cliccabili. Popup dentro lo schermo (`30-frecce-macro-0m5`). |
| D5 | La freccia "su" copre `Sgancia` | **RISOLTO** | Macro a 1,4 m: popup y 186–224, freccia ↑ col bordo superiore a y=232, nessuna sovrapposizione. Stesso esito col piede a 0,6 m (`43-frecce-piede-0m6`) e a 0,5 m. |
| D6 | I click non superano spigolo convesso e faccette | **LIMITE NOTO**, messaggio migliorato (PARZIALE) | `surface-gap` dopo 14/20 (140 mm) e `normal-limit` dopo 12/25 (120 mm), come prima. Ora il messaggio aggiunge "…per passare su un'altra faccia usa il trascinamento.". |
| D7 | "Alto" ruotato fino a 21,5° su facce girate e inclinate | **RISOLTO** | Rotazione dell'alto 0° in tutti i 23 agganci (L/0, L/1, R/0, R/1, BOX/0, BOX/2, BOX/3, BOX/4, DOME/0, DOME/9, DOME/12, DOME/17, CUNEO/0–3, F/0, F/1). Dopo un drag l'alto resta trasportato: F/1→DOME/11 -9,8°, L→F→L/1 -7,3° (per progetto). |
| D8 | Macro fermato dal volume riportato come `path-unresolved` | **RISOLTO** | 7/18 passi, 77,2 mm, `wall-collision`, "Movimento arrestato al contatto con la parete.", `blocker: wall`. |
| D9 | Drag di freccia oltre lo spigolo non proporzionale | **NON RISOLTO** (non affrontato) | 60 px → 150,4 mm (prima 150 mm). |
| — | Prese di 2 cm poco visibili nel JPG | **LIMITE NOTO NON AFFRONTATO** | Il piede Hold13 a 6,4 m occupa 3,5 px a schermo. |

### Nuovo difetto osservato: aggancio spostato di 25,9 mm quando il raggio centrale passa su un lato interno della mesh

- Hold10 (pocket) su L/1 `at(0.5, 0.35)`: `applied` con contatto [-0,9116, 2,378, 0,3753] invece di [-0,9058, 2,4, 0,3877]. Errore 25,9 mm, normale 0°, `shadowVisible: false` al momento del click. Visto in entrambe le esecuzioni (#43) e in 2 tentativi su 2 di una sonda isolata.
- Repro minimo: stack della parete 4, `Utilizza` Hold10, `Aggancia`, camera a ~2,2 m lungo la normale di L/1 puntata su `L/1.at(0.5,0.35)`. Sul pixel esatto del punto `targetVisible=false` e nessuna shadow; a ±1 px (e a +0,5 px) shadow visibile su L/1 a ≤ 1,6 mm dal punto. Il click sul pixel esatto aggancia lo stesso, ma 25,9 mm più in basso. `lastActionResult = {status: 'applied', message: 'Presa agganciata.'}`.
- Il punto richiesto sta **esattamente** su un lato condiviso da due triangoli della parete (distanza minima da un lato 0,0000 mm, calcolata sulla mesh del kit).
- Causa nel codice, letto in sola lettura (ipotesi su Rapier non strumentata): `physics/physicsWorld.ts:126-143` (`castRayToWall`, `castRayAndGetNormal` sul TriMesh) non trova intersezione per un raggio che passa sul lato condiviso. `scene/wallScene.ts:877-900` (`updateAttachTarget`) nasconde allora la shadow. `commitAttachTarget` (`wallScene.ts:907-951`) campiona comunque il cerchio attorno al pixel (righe 913-931) e aggancia sulla superficie dominante fra i campioni periferici, cioè a 25,9 mm dal punto indicato, senza feedback. Nella prima tornata lo stesso bersaglio aveva errore 0 mm, con camera quasi uguale (2,207 m): **non è dimostrato che sia una regressione**, potrebbe dipendere dal pixel esatto.
- Gravità: bassa-media. Il tracciatore vede la shadow sparire sotto il cursore, ma il click aggancia lo stesso in un punto diverso.

### Verifica visiva

- `30-frecce-macro-0m5`: col macro che riempie lo schermo popup in alto e frecce ai bordi, tutto dentro.
- `43-frecce-piede-0m6`: frecce raccolte attorno al piede da 2 cm, popup separato sopra.
- `53-selezione-presa-nascosta`: nessuna selezione attraverso la prua.
- `12-insieme-dopo-tracciatura`: prese appoggiate su pannelli, cuneo, semisfera e box.

### Modifiche allo scenario

- Drag del macro Hold3 contro il box: prima si mirava solo il bordo alto di R/0, con il contatto del macro fuori inquadratura. Col drag a offset conservato il rilascio sarebbe caduto fuori dal canvas (esec. 1: `grab-failed`), quindi ora si mira il punto medio fra contatto e bersaglio da 3,8 m. Esec. 2: rifiuto atteso `wall-collision`, penetrazione 33,62 mm.
- Nelle note degli arresti a click è stato aggiunto il messaggio dell'app.


## Analisi originale (prima delle correzioni, storico)

(Sezione scritta a mano in `ANALISI.md`; `scenario.mjs` la accoda al report generato dal kit a ogni esecuzione.
Numeri riferiti alla terza esecuzione completa: 147 azioni, 138 riuscite, 9 rifiuti, 0 errori console/rete, 595 s.)

### Parete e fonti

- Prua convessa a tre facce x due bande (cambio pendenza a 1,70 m, sommita a 3,70 m), ingombro 4,30 x 3,70 x 2,20 m, 39 facce / 112 triangoli.
  Frontale F strapiombante 15° (bassa) e 25° (alta); laterale sinistra L arretrata di 45° in pianta, -6° (appoggiata) sotto e +12° sopra;
  laterale destra R arretrata di 35°, strapiombo 28° su entrambe le bande. Gli spigoli L|F e F|R combaciano esattamente (pannelli a vertici espliciti)
  e risultano inclinati lateralmente, come in una prua reale con facce di pendenza diversa.
- Volumi: CUNEO (wedge 80x90x35 cm, in basso sulla frontale), DOME (semisfera sfaccettata 8x3, diametro 1 m, sporgenza 34 cm, banda alta della frontale),
  BOX (80x55x28 cm sulla laterale destra, a cavallo dello spigolo F|R).
- Fonti web (2 ricerche, usate solo per verificare la plausibilita delle proporzioni, la parete non e stata rifatta):
  - altezza dei blocchi da gara fino a 4,5 m: https://en.wikipedia.org/wiki/Competition_climbing ; requisiti IFSC (4-5 profili diversi, macro e volumi): https://images.ifsc-climbing.org/ifsc/image/private/t_q_good/prd/zyoowsp9iiywlszflw99.pdf
  - altezza minima consigliata 3 m per sale boulder e inclinazioni 15°-60° dei pannelli da allenamento (Walltopia): https://walltopia.com/products/training-boards ; strapiombi fissi 25°/40° (MoonBoard) citati in https://www.climbingbusinessjournal.com/prefabricated-climbing-walls-for-training-boards/
  - Le ricerche non hanno restituito misure normate per volumi/macro: le dimensioni (volumi 80-100 cm, macro 36-53 cm) sono valori d'uso comune non verificati su fonte.

### Cosa si vede negli screenshot

- Appoggio: nei profili (`15`, `17`, `19`, `21`, `23`, `25`) le prese poggiano col retro sulla superficie, senza affondare ne restare sospese, anche su mensola del cuneo,
  faccette della semisfera, fianchi del box (compreso `BOX/2` con normale rivolta all'indietro) e strapiombo a 28°. Errore di posizione e di normale all'aggancio: 0 mm / 0° su 23 agganci.
- "Alto" della presa: coerente (0°) sulla frontale e sulle facce verticali; ruotato senza che l'utente lo chieda sulle facce insieme girate in pianta e inclinate:
  L/0 +2,5°, L/1 -5°, R e BOX/0 +9°, DOME/0 -6,3°, DOME/12 -12,6°, BOX/3 (mensola) -21,5°. Dopo un drag F/1→DOME/11 -9,8°, dopo L→F→L/1 -4,8°. Mai capovolta.
- Popup: sempre dentro lo schermo (viene riallineato al bordo), anche col macro a 0,5 m (`30`).
- Frecce di spostamento: col macro a 1,4 m e col piede a 0,6 m sono raggiungibili ma la freccia "su" copre il 43% del pulsante `Sgancia` (`27`, `44`);
  col macro a 0,5 m tutte e quattro sono fuori schermo (`31`). Le maniglie di rotazione restano al centro e utilizzabili (`32`).
- JPG (`guida-frontale.jpg`, `guida-tre-quarti-*.jpg`, 2560x1630): leggibili, senza overlay; i piedi da 2 cm sono pochi pixel e quasi invisibili.

### Classificazione dei 9 rifiuti

| # | Azione | Motivo | Classe |
|---|---|---|---|
| 7 | Utilizza di Hold1 gia in scena | not-in-catalog | (a) corretto (una istanza per modello) |
| 10 | Aggancio macro Hold2 a 5 cm dentro il fianco del cuneo | wall-collision (penetrazione 28,4 mm, tolleranza 5) | (a) corretto; il secondo click nella stessa modalita su un punto libero riesce |
| 95 | Macro Hold2 a passi da 1 cm verso il cuneo: 7/18 passi, 77 mm | path-unresolved | arresto corretto (a), messaggio sbagliato (c, D8) |
| 98 | Drag libero del macro Hold3 sopra il box | wall-collision (34,8 mm) | (a) corretto, posa invariata |
| 102 | Click freccia verso lo spigolo convesso L\|F: 14/20 passi | surface-gap | (c) limite, D6 |
| 111 | Click freccia fra faccette della semisfera: 12/25 passi | normal-limit | (c) limite, D6 |
| 118 | Drag del piede sopra il listello | hold-collision (8,4 mm, tolleranza 1) | (a) corretto |
| 120 | Piede a click contro il listello: 2/8 passi | hold-collision | (a) corretto, messaggio corretto |
| 138 | Click sulla posizione di Hold15 nascosta dietro la prua | selected-through-wall | (c) difetto, D1 |

Errori di scenario corretti durante la ripresa (classe b): nella prima esecuzione il macro Hold2 era a fianco del cuneo (scendeva 18/18 passi senza toccarlo:
la frontale e un parallelogramma inclinato) e l'inquadratura per la presa nascosta la lasciava fuori schermo; nella seconda il drag di freccia oltre lo spigolo finiva sul macro spostato.

### Difetti e limiti di usabilita dell'app (classe c)

| Id | Gravita | Cosa succede | Repro minimo | Evidenza | Causa nel codice |
|---|---|---|---|---|---|
| D1 | Alta | Una presa nascosta dietro la parete viene selezionata cliccando sulla parete che la copre | Presa su L/0, vista da destra (faccia L non visibile), click sul punto dello schermo dove si proietta | azione 138: `selected: Hold15, occludedByWall: true, viewAngleDeg: 104`; `54-selezione-presa-nascosta.png` (popup sopra la frontale) | `scene/wallScene.ts:809-813`: il raycast del click interseca solo gli oggetti presa, la parete non fa da occlusore |
| D2 | Alta | Nel drag libero la presa salta con l'origine sotto il cursore: afferrando un macro dal bordo lo scarto e pari alla distanza di presa | `Sposta` su macro, premere a 22 cm dal centro e muovere di 7 px | azione 86: presa a 225 mm dal centro, dopo 7 px shadow a 235 mm; cursore 58 mm, presa 279 mm (`28-drag-macro-dal-bordo-inizio.png`) | `scene/wallScene.ts:1136` (`target = point`) e `:1142`: il candidato e il punto sotto il cursore, nessun offset di presa viene memorizzato |
| D3 | Media | `Utilizza` con camera vicina alla parete: la presa nasce fuori vista, nessun popup, solo il testo "HoldN aggiunta alla scena" | Zoomare a ~2 m da un pannello, `Utilizza` | 19 volte su 21; `05-utilizza-presa-fuori-vista.png` | `scene/wallScene.ts:1514`: spawn fisso a punto frontale + 2 m, indipendente dalla camera; `interaction/holdOverlay.ts:120`: popup solo se la presa e nello schermo |
| D4 | Media | Frecce di spostamento fuori schermo quando la presa riempie la vista (macro da vicino) | Macro, camera a 0,5 m, `Sposta` | overlay: `up@1053,-226 left@-202,439 right@2308,439 down@1053,1104`; `31-frecce-macro-0m5.png` | `interaction/holdOverlay.ts:274-281` + `style.css:56-59`: frecce poste fuori dal bounding box a schermo, senza limite alla viewport (il popup invece e limitato, `holdOverlay.ts:128-129`) |
| D5 | Media | La freccia "su" si sovrappone al popup e copre il 43% di `Sgancia` (8% di `Ruota`), con qualunque presa | `Sposta` su una presa qualsiasi | overlay macro 1,4 m e piede 0,6 m; `27-frecce-macro-1m4.png`, `44-frecce-piede-0m6.png` | `interaction/holdOverlay.ts:129` (popup a `top - altezza - 8`) e `style.css:56` (freccia su a `top - 2.5rem`): stessa fascia sopra la presa |
| D6 | Media | I click freccia non superano ne uno spigolo convesso ne il cambio di faccetta di un volume; drag di freccia e drag libero invece si | Presa a 14 cm dallo spigolo L\|F, click destra; piede su DOME/9, click sinistra | azione 102 `surface-gap` "Cambio di superficie raggiunto" dopo 140 mm; azione 111 `normal-limit` "Cambio di inclinazione raggiunto" dopo 120 mm; `lastPoseDiagnostic.blocker: null` | `scene/wallScene.ts:1006-1010` (raggio di 4 cm lungo la normale corrente, scarto > 5 mm) e `:1013` (normale oltre 5° da quella di aggancio) |
| D7 | Bassa | "Alto" della presa ruotato fino a 21,5° su facce girate e inclinate, senza indicazione del valore | Aggancio su BOX/3, R/1, faccette laterali della semisfera | valori nella sezione precedente | `physics/snapMath.ts:47-52`: rotazione minima da +Z alla normale, non allineata alla verticale del mondo |
| D8 | Bassa | Macro fermato dal volume a passi: messaggio "impossibile verificare un tratto del percorso" invece di "arrestato al contatto con la parete" | Macro sopra il cuneo, click giu ripetuti | azione 95: `path-unresolved`, `lastPoseDiagnostic {blocker: null, penetrationMm: 5, toleranceMm: 5}`; 77 mm percorsi contro ~69 mm liberi stimati | `physics/physicsWorld.ts:376-377` (al limite di tolleranza `unresolved = true`) + `scene/wallScene.ts:1446` |
| D9 | Bassa | Drag di freccia oltre lo spigolo: spostamento non proporzionale ai pixel | Presa sullo spigolo L\|F, drag freccia destra | 60 px → 150 mm (questa esecuzione), 170 px → 448 mm (prima esecuzione) | `scene/wallScene.ts:1130-1138`: il punto a schermo viene proiettato sulla faccia vista di scorcio |

### Usabilita dal punto di vista del tracciatore

- Funziona bene: aggancio preciso su ogni faccia, anche strette o rivolte all'indietro; rifiuti con messaggio chiaro e posa invariata; secondo click nella stessa modalita `Aggancia`;
  `Sgancia` lascia la presa 50 cm davanti al punto dov'era (`51-dopo-sgancia.png`); Escape a meta drag annulla senza residui; selezione con un click di un piede da 2 cm a 6,4 m (3,5 px);
  rotazione a click (1°) e drag; rimuovi e riusa.
- Faticoso: lavorando da vicino, a ogni `Utilizza` bisogna allontanarsi per ritrovare la presa (D3); coi macro il posizionamento fine col drag libero non e possibile senza salto (D2)
  e da vicino restano solo le maniglie di rotazione (D4); sui volumi sfaccettati i click da 1 cm sono confinati alla faccetta (D6).
- `Dettagli` mostra solo l'anteprima 3D, senza dimensioni della presa (`33-dettagli-macro.png`, `46-dettagli-piede.png`).

### Limiti del kit incontrati (aggirati nello scenario, kit non modificato)

- `attachAt`/`selectHold` falliscono con `menu-hidden` / `select-failed` se la presa libera non e nell'inquadratura (conseguenza di D3): lo scenario usa un wrapper `use()` che torna a una vista d'insieme.
- `attachAt(..., { escapeOnFail: true })` deseleziona la presa rifiutata, e il tentativo successivo fallisce con `select-failed` se e fuori vista: usato `escapeOnFail: false` e un secondo click manuale.
- `face.at(u, v)` su pannelli a parallelogramma inclinato: `u` non corrisponde a una x costante (fonte dell'errore di scenario su Hold2).
- La tabella "Motivi di rifiuto" del report ha intestazioni di colonna ereditate (Successi 0/1).

### Riaprire la parete a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-4-prua-macro --frontend 5194 --backend 5094
# poi aprire http://127.0.0.1:5194  (Ctrl+C per fermare)
```

Rieseguire lo scenario da zero: `node .\wall-4-prua-macro\scenario.mjs` (circa 10 minuti).
