# Report scenario: wall-4-prua-macro

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-4-prua-macro`
- Eseguito: 2026-12-09T14:08:03.153Z → 2026-12-09T14:17:57.976Z
- Azioni: 138/147 riuscite; errori console/rete: 0
- Parete: 39 facce, 112 triangoli, dimensioni 4.30 × 3.70 × 2.20 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| orbit | 14/14 (100%) | - |
| use | 21/22 (95%) | not-in-catalog×1 |
| attach | 23/24 (96%) | wall-collision×1 |
| aim | 26/26 (100%) | - |
| escape | 8/8 (100%) | - |
| focus | 13/13 (100%) | - |
| select | 4/5 (80%) | selected-through-wall×1 |
| menu | 5/5 (100%) | - |
| move-click | 2/6 (33%) | path-unresolved×1, surface-gap×1, normal-limit×1, hold-collision×1 |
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
| macro | 12/16 (75%) | not-in-catalog×1, wall-collision×2, path-unresolved×1 |
| crimp | 6/6 (100%) | - |
| foot | 14/17 (82%) | normal-limit×1, hold-collision×2 |
| jug | 4/4 (100%) | - |
| blob | 2/2 (100%) | - |
| duotex | 2/2 (100%) | - |
| flat | 2/2 (100%) | - |
| pinch | 5/5 (100%) | - |
| dual | 2/2 (100%) | - |
| horn | 2/2 (100%) | - |
| rail | 3/4 (75%) | selected-through-wall×1 |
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
| panel F/0 | 2/4 (50%) | wall-collision×1, path-unresolved×1 |
| volume-face CUNEO | 5/5 (100%) | - |
| volume-face DOME | 6/7 (86%) | normal-limit×1 |
| volume-face BOX | 7/7 (100%) | - |
| panel L/0 | 5/9 (56%) | surface-gap×1, hold-collision×2, selected-through-wall×1 |
| panel L/1 | 2/2 (100%) | - |
| panel R/1 | 2/2 (100%) | - |
| panel R/0 | 1/2 (50%) | wall-collision×1 |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |
| wall-collision | 0/2 (0%) | wall-collision×2 |
| path-unresolved | 0/1 (0%) | path-unresolved×1 |
| surface-gap | 0/1 (0%) | surface-gap×1 |
| normal-limit | 0/1 (0%) | normal-limit×1 |
| hold-collision | 0/2 (0%) | hold-collision×2 |
| selected-through-wall | 0/1 (0%) | selected-through-wall×1 |

## Note

- Parete: L/0 tilt -6° n=[-0.7,0.1,0.7]; L/1 tilt 12° n=[-0.69,-0.21,0.69]; F/0 tilt 15° n=[0,-0.26,0.97]; F/1 tilt 25° n=[0,-0.42,0.91]; R/0 tilt 28° n=[0.51,-0.47,0.72]; R/1 tilt 28° n=[0.51,-0.47,0.72]
- wall.warnings: nessuno
- Avvio stack (backend + collider + Vite): 2685 ms. Collider: Hold1=Ready, Hold2=Ready, Hold3=Ready, Hold4=Ready, Hold5=Ready, Hold6=Ready, Hold7=Ready, Hold8=Ready, Hold9=Ready, Hold10=Ready, Hold11=Ready, Hold12=Ready, Hold13=Ready, Hold14=Ready, Hold15=Ready, Hold16=Ready, Hold17=Ready, Hold18=Ready, Hold19=Ready, Hold20=Ready
- Apertura pagina fino a "Parete pronta": 6209 ms (di cui attesa stato 781 ms).
- Dopo Utilizza Hold2: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-0.12,0.88,2.95], 2.58 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Feedback UI dopo macro contro cuneo: "Collisione con la parete."
- Dopo Utilizza Hold6: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-0.01,0.09,2.51], 2.42 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold11: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-0.7,-0.27,1.89], 1.82 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold4: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-0.34,-0.45,1.4], 1.52 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold7: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-0.54,2.65,0.89], 1.6 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold13: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-2.54,0.83,0.34], 1.6 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold14: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [0.81,3.1,2.69], 1.51 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold19: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-0.82,1.62,2.1], 1.59 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold16: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [2.13,3.1,1.81], 1.59 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold9: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [0.4,2.26,3.42], 2.2 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold18: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [1.82,0.08,1.62], 1.81 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold17: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-0.8,0.99,1.37], 1.61 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold5: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [1.34,2.64,0.94], 1.63 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold12: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [0.61,2.63,3.32], 2.18 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold15: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-3.06,0.36,0.79], 1.79 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold20: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-2.97,1,1.35], 2.19 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold10: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-2.45,1.51,1.79], 2.19 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Utilizza Hold8: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [-2.43,1.94,1.92], 2.17 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Overlay [macro popup 1.4 m] Hold1 a 1.4 m, modalita idle: popup box 795,226,361,38 ok; maniglie nessuna
- Overlay [macro frecce 1.4 m] Hold1 a 1.4 m, modalita moving: popup box 795,226,361,38 ok; maniglie up@960,232 left@679,464 right@1241,464 down@960,697 — SOVRAPPOSIZIONI maniglia/popup: up→Sgancia (43% del pulsante); up→Ruota (8% del pulsante)
- Drag libero del macro dal bordo: {"status":"committed","grabOffsetMm":225,"jumpAfter7pxMm":235,"cursorTravelMm":57.9,"holdMovedMm":279.2,"extraJumpMm":221.3,"pxPerMeter":773,"message":"Spostamento applicato."} (ok)
- Overlay [macro popup 0.5 m] Hold1 a 0.53 m, modalita idle: popup box 888,83,361,38 ok; maniglie nessuna
- Overlay [macro frecce 0.5 m] Hold1 a 0.53 m, modalita moving: popup box 888,83,361,38 ok; maniglie up@1053,-226 left@-202,439 right@2308,439 down@1053,1104 — PROBLEMI: up:fuori:coperta, left:fuori:coperta, right:fuori:coperta, down:fuori:coperta
- Overlay [macro rotazione 0.5 m] Hold1 a 0.53 m, modalita rotating: popup box 888,83,361,38 ok; maniglie counterclockwise@869,472 clockwise@994,472
- Macro da 0.5 m: frecce problematiche=up:fuori:coperta,left:fuori:coperta,right:fuori:coperta,down:fuori:coperta; rotazione problematiche=nessuna
- Hold2 macro verso il cuneo: 7/18 passi, 77.2 mm, motivo path-unresolved {"blocker":null,"penetrationMm":5,"toleranceMm":5,"uncertain":false}; distanza libera teorica lungo il pannello fra bordo basso del macro e sommita del cuneo ≈ 69 mm
- Hold3 macro trascinato 18 cm sopra il box: rifiutato wall-collision {"blocker":"wall","penetrationMm":34.81,"toleranceMm":5,"uncertain":false}; feedback "Collisione con la parete. Movimento annullato."
- Hold20 click destra verso lo spigolo (distante ~138 mm): 14/20 passi, 140 mm, motivo surface-gap
- Hold20 drag freccia oltre lo spigolo: ok, 150.37 mm; normale finale [0,-0.26,0.97]
- Hold20 dopo F→L/1: rotazione dell'alto -4.8° (trasporto dell'orientamento fra facce)
- Hold8 svaso F/1→DOME/11: ok, errore 0 mm, normale 0°, alto -9.8°
- Overlay [piede popup 0.6 m] Hold13 a 0.63 m, modalita idle: popup box 767,420,361,38 ok; maniglie nessuna
- Overlay [piede frecce 0.6 m] Hold13 a 0.63 m, modalita moving: popup box 767,420,361,38 ok; maniglie up@931,426 left@883,473 right@979,473 down@931,519 — SOVRAPPOSIZIONI maniglia/popup: up→Sgancia (43% del pulsante); up→Ruota (8% del pulsante)
- Hold13 piede a click verso la faccetta vicina: 12/25 passi, 120 mm, motivo normal-limit
- Overlay [pinza rotazione 1.2 m] Hold9 a 1.2 m, modalita rotating: popup box 770,315,361,38 ok; maniglie counterclockwise@869,472 clockwise@994,472
- Hold12 piede sul listello Hold15: rifiutato hold-collision {"blocker":"hold","penetrationMm":8.41,"toleranceMm":1,"uncertain":false}; feedback "Collisione con un'altra presa. Movimento annullato."
- Hold12 a click verso il listello: 2/8 passi, motivo hold-collision {"blocker":null,"penetrationMm":0,"toleranceMm":1,"uncertain":false}
- Dopo Utilizza Hold11: presa creata a [0,1.85,2.53] ma FUORI VISTA (camera a [1.73,-0.6,1.14], 2 m dal target): nessun popup; recupero con inquadratura d'insieme.
- Dopo Escape in Aggancia: modalita idle, Hold11 detached, selezione null
- Overlay [piede popup 7 m] Hold13 a 6.4 m, modalita idle: popup box 831,275,361,38 ok; maniglie nessuna
- Stato finale: 20 prese in scena, 20 agganciate; catalogo residuo 0
- Utilizza con presa nata fuori vista (popup assente): 19 volte su 21
- Aggancio: Hold1 macro → F/1 (tilt 25°, nz 0.91) u=0.3 v=0.14: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold2 macro → F/0 (tilt 15°, nz 0.97) u=0.74 v=0.42: KO wall-collision {"blocker":"wall","penetrationMm":28.38,"toleranceMm":5,"uncertain":false} [macro contro CUNEO (atteso rifiuto)]
- Aggancio: Hold2 macro → F/0 u=0.3 v=0.82 (secondo click senza uscire da Aggancia): OK, errore posizione 0 mm, alto 0°
- Aggancio: Hold6 crimp → CUNEO/0 (tilt 36.25°, nz 0.81) u=0.3 v=0.65: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold11 foot → CUNEO/0 (tilt 36.25°, nz 0.81) u=0.75 v=0.2: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0°
- Aggancio: Hold4 jug → CUNEO/1 (tilt -75°, nz 0.26) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto null°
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
- Aggancio: Hold6 crimp → R/0 (tilt 28°, nz 0.72) u=0.7 v=0.2: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 9° [riaggancio altrove (faccia destra, in basso)]
- Aggancio: Hold11 foot → CUNEO/3 (tilt 0°, nz 0) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0° [riuso dopo Rimuovi (fianco destro del cuneo, normale +X)]
- Aggancio: Hold12 foot → BOX/2 (tilt 0°, nz -0.57) u=0.5 v=0.5: OK, errore posizione 0 mm, normale 0°, rotazione dell'alto 0° [riaggancio sul fianco del box che guarda indietro (nz<0)]
- Durata totale scenario (stack incluso): 595 s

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
| 1 | open | - | - | OK | - | 781 | `{"triMeshTriangles":112,"wallCenter":[0,1.85,0.287],"wallMaxDimension":4.298,"catalogCount":20}` |
| 2 | orbit | - | - | OK | - | 586 | `{"camera":[-5.342,2.194,5.634]}` |
| 3 | orbit | - | - | OK | - | 533 | `{"camera":[5.342,2.194,5.634]}` |
| 4 | orbit | - | - | OK | - | 568 | `{"camera":[0,2.194,7.845]}` |
| 5 | use | Hold1 macro | - | OK | - | 375 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 6 | attach | Hold1 macro | F/1 | OK | - | 3359 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.118,1.98,0.5861],"faceId":"F/1","viewAngleDeg":0.1,"cameraDistance":2.603,"shadowVisible":t...` |
| 7 | use (riuso dello stesso modello gia in scena (atteso: non disponibile)) | Hold1 macro | - | KO | not-in-catalog | 9 | `{"feedback":"Presa agganciata."}` |
| 8 | use | Hold2 macro | - | OK | - | 377 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 9 | aim (recupero presa nata fuori vista) | - | - | OK | - | 3342 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":7}` |
| 10 | attach (macro contro CUNEO (atteso rifiuto)) | Hold2 macro | F/0 | KO | wall-collision | 3597 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[-0.0088,0.714,0.1913],"faceId":"F/0","viewAngleDeg":0.1,"cameraDistance":2.397,...` |
| 11 | attach (secondo click nella stessa modalita Aggancia, punto libero) | Hold2 macro | F/0 | OK | - | 464 | `{"status":"applied","message":"Presa agganciata.","faceId":"F/0","positionErrorMm":0,"normalErrorDeg":0,"upRollDeg":0}` |
| 12 | use | Hold6 crimp | - | OK | - | 372 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 13 | aim (recupero presa nata fuori vista) | - | - | OK | - | 2938 | `{"screen":[953.3,488.3],"viewAngleDeg":0,"distance":6.885}` |
| 14 | attach | Hold6 crimp | CUNEO/0 | OK | - | 3276 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.6975,0.7855,0.446],"faceId":"CUNEO/0","viewAngleDeg":0.1,"cameraDistance":1.79,"shadowVisib...` |
| 15 | use | Hold11 foot | - | OK | - | 390 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 16 | aim (recupero presa nata fuori vista) | - | - | OK | - | 6310 | `{"screen":[951.3,487.7],"viewAngleDeg":0.1,"distance":7.006}` |
| 17 | attach | Hold11 foot | CUNEO/0 | OK | - | 5803 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.3375,0.4351,0.189],"faceId":"CUNEO/0","viewAngleDeg":0,"cameraDistance":1.497,"shadowVisibl...` |
| 18 | use | Hold4 jug | - | OK | - | 389 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 19 | aim (recupero presa nata fuori vista) | - | - | OK | - | 5730 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":7}` |
| 20 | attach | Hold4 jug | CUNEO/1 | OK | - | 4935 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.5375,1.1034,0.4768],"faceId":"CUNEO/1","viewAngleDeg":0,"cameraDistance":1.6,"shadowVisible...` |
| 21 | use | Hold7 crimp | - | OK | - | 385 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 22 | aim (recupero presa nata fuori vista) | - | - | OK | - | 5996 | `{"screen":[951.8,487.7],"viewAngleDeg":0.1,"distance":7}` |
| 23 | attach | Hold7 crimp | CUNEO/2 | OK | - | 3433 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9375,0.8287,0.3428],"faceId":"CUNEO/2","viewAngleDeg":0,"cameraDistance":1.6,"shadowVisible...` |
| 24 | use | Hold13 foot | - | OK | - | 386 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 25 | aim (recupero presa nata fuori vista) | - | - | OK | - | 14270 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":7}` |
| 26 | attach | Hold13 foot | DOME/9 | OK | - | 4082 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4651,2.866,1.2555],"faceId":"DOME/9","viewAngleDeg":0.1,"cameraDistance":1.498,"shadowVisibl...` |
| 27 | use | Hold14 blob | - | OK | - | 391 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 28 | aim (recupero presa nata fuori vista) | - | - | OK | - | 5765 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":6.999}` |
| 29 | attach | Hold14 blob | DOME/12 | OK | - | 4505 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0529,2.4924,1.0813],"faceId":"DOME/12","viewAngleDeg":0,"cameraDistance":1.601,"shadowVisibl...` |
| 30 | use | Hold19 duotex | - | OK | - | 399 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 31 | aim (recupero presa nata fuori vista) | - | - | OK | - | 5465 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":7}` |
| 32 | attach | Hold19 duotex | DOME/0 | OK | - | 4620 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7426,2.8136,1.0686],"faceId":"DOME/0","viewAngleDeg":0,"cameraDistance":1.601,"shadowVisible...` |
| 33 | use | Hold16 flat | - | OK | - | 428 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 34 | aim (recupero presa nata fuori vista) | - | - | OK | - | 6506 | `{"screen":[951.6,487.7],"viewAngleDeg":0.1,"distance":6.998}` |
| 35 | attach | Hold16 flat | DOME/17 | OK | - | 4609 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4033,2.6981,1.2626],"faceId":"DOME/17","viewAngleDeg":0,"cameraDistance":1.6,"shadowVisible"...` |
| 36 | aim | - | - | OK | - | 1381 | `{"screen":[952,487.7],"viewAngleDeg":0.2,"distance":2.2}` |
| 37 | use | Hold9 pinch | - | OK | - | 405 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 38 | aim (recupero presa nata fuori vista) | - | - | OK | - | 5502 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":6.999}` |
| 39 | attach | Hold9 pinch | BOX/0 | OK | - | 7207 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9091,0.9225,0.3243],"faceId":"BOX/0","viewAngleDeg":0,"cameraDistance":1.796,"shadowVisible"...` |
| 40 | use | Hold18 dual | - | OK | - | 425 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 41 | aim (recupero presa nata fuori vista) | - | - | OK | - | 6206 | `{"screen":[952.2,487.7],"viewAngleDeg":0,"distance":7.001}` |
| 42 | attach | Hold18 dual | BOX/4 | OK | - | 4296 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5106,0.9883,0.4525],"faceId":"BOX/4","viewAngleDeg":0.1,"cameraDistance":1.599,"shadowVisibl...` |
| 43 | use | Hold17 horn | - | OK | - | 401 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 44 | aim (recupero presa nata fuori vista) | - | - | OK | - | 7357 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":7}` |
| 45 | attach | Hold17 horn | BOX/3 | OK | - | 6662 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9123,1.2311,0.3288],"faceId":"BOX/3","viewAngleDeg":0,"cameraDistance":1.598,"shadowVisible"...` |
| 46 | use | Hold5 jug | - | OK | - | 423 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 47 | aim (recupero presa nata fuori vista) | - | - | OK | - | 6029 | `{"screen":[952.3,487.7],"viewAngleDeg":0,"distance":7}` |
| 48 | attach | Hold5 jug | F/1 | OK | - | 4756 | `{"status":"applied","message":"Presa agganciata.","requested":[0.6126,3.56,1.3228],"faceId":"F/1","viewAngleDeg":0.1,"cameraDistance":2.206,"shadowVisible":t...` |
| 49 | use | Hold12 foot | - | OK | - | 465 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 50 | aim (recupero presa nata fuori vista) | - | - | OK | - | 7855 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":6.998}` |
| 51 | attach | Hold12 foot | L/0 | OK | - | 6039 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.7935,0.17,-0.483],"faceId":"L/0","viewAngleDeg":0.3,"cameraDistance":1.808,"shadowVisible":...` |
| 52 | use | Hold15 rail | - | OK | - | 723 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 53 | aim (recupero presa nata fuori vista) | - | - | OK | - | 14778 | `{"screen":[952.3,487.7],"viewAngleDeg":0,"distance":7}` |
| 54 | attach | Hold15 rail | L/0 | OK | - | 5155 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4237,0.765,-0.2016],"faceId":"L/0","viewAngleDeg":0.1,"cameraDistance":2.202,"shadowVisible...` |
| 55 | use | Hold20 sloper | - | OK | - | 466 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 56 | aim (recupero presa nata fuori vista) | - | - | OK | - | 16479 | `{"screen":[950.4,487.7],"viewAngleDeg":0.1,"distance":7.001}` |
| 57 | attach | Hold20 sloper | L/0 | OK | - | 4046 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9022,1.275,0.2441],"faceId":"L/0","viewAngleDeg":0.1,"cameraDistance":2.202,"shadowVisible"...` |
| 58 | use | Hold10 pocket | - | OK | - | 482 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 59 | aim (recupero presa nata fuori vista) | - | - | OK | - | 10323 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":7}` |
| 60 | attach | Hold10 pocket | L/1 | OK | - | 7145 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.9058,2.4,0.3877],"faceId":"L/1","viewAngleDeg":0.2,"cameraDistance":2.207,"shadowVisible":t...` |
| 61 | use | Hold8 sloper | - | OK | - | 454 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 62 | aim (recupero presa nata fuori vista) | - | - | OK | - | 11800 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":7}` |
| 63 | attach | Hold8 sloper | F/1 | OK | - | 7707 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.2831,2.8,0.9685],"faceId":"F/1","viewAngleDeg":0,"cameraDistance":2.201,"shadowVisible":tru...` |
| 64 | use | Hold3 macro | - | OK | - | 392 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 65 | attach | Hold3 macro | R/1 | OK | - | 17771 | `{"status":"applied","message":"Presa agganciata.","requested":[1.5157,2.6,0.6013],"faceId":"R/1","viewAngleDeg":0.1,"cameraDistance":2.6,"shadowVisible":true...` |
| 66 | aim | - | - | OK | - | 6660 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":6.498}` |
| 67 | escape | - | - | OK | - | 120 | `{}` |
| 68 | focus | Hold1 macro | - | OK | - | 5952 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.3}` |
| 69 | orbit | - | - | OK | - | 702 | `{"camera":[1.041,1.43,0.792]}` |
| 70 | focus | Hold7 crimp | - | OK | - | 5644 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":0.7}` |
| 71 | orbit | - | - | OK | - | 805 | `{"camera":[-1.118,0.829,1.019]}` |
| 72 | focus | Hold19 duotex | - | OK | - | 17602 | `{"screen":[948,488.3],"viewAngleDeg":0.3,"distance":0.699}` |
| 73 | orbit | - | - | OK | - | 804 | `{"camera":[0.589,2.941,1.737]}` |
| 74 | focus | Hold20 sloper | - | OK | - | 12968 | `{"screen":[950.9,487.8],"viewAngleDeg":0.1,"distance":0.7}` |
| 75 | orbit | - | - | OK | - | 750 | `{"camera":[-0.502,1.348,0.815]}` |
| 76 | focus | Hold3 macro | - | OK | - | 23248 | `{"screen":[954.1,488.7],"viewAngleDeg":0.1,"distance":1.3}` |
| 77 | orbit | - | - | OK | - | 884 | `{"camera":[0.703,1.991,1.416]}` |
| 78 | focus | Hold4 jug | - | OK | - | 10551 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.701}` |
| 79 | orbit | - | - | OK | - | 878 | `{"camera":[-0.537,1.167,1.172]}` |
| 80 | focus | Hold1 macro | - | OK | - | 5245 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.401}` |
| 81 | select | Hold1 macro | - | OK | - | 165 | `{"attempt":0}` |
| 82 | menu:Sposta | - | - | OK | - | 153 | `{"mode":"moving"}` |
| 83 | move-click:right (macro passi da 1 cm) | Hold1 macro | F/1 | OK | - | 437 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 84 | move-click:up (macro passi da 1 cm) | Hold1 macro | F/1 | OK | - | 312 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 85 | move-drag-arrow:left | Hold1 macro | F/1 | OK | - | 1296 | `{"status":"committed","message":"Spostamento applicato.","pixels":80,"previewActive":true,"shadowVisible":true,"movedMm":104.29}` |
| 86 | move-drag-free:bordo (macro afferrato dal bordo) | Hold1 macro | F/1 | OK | - | 1402 | `{"status":"committed","grabOffsetMm":225,"jumpAfter7pxMm":235,"cursorTravelMm":57.9,"holdMovedMm":279.2,"extraJumpMm":221.3,"pxPerMeter":773,"message":"Spost...` |
| 87 | escape | - | - | OK | - | 118 | `{}` |
| 88 | focus | Hold1 macro | - | OK | - | 4570 | `{"screen":[952.4,487.9],"viewAngleDeg":0,"distance":0.528}` |
| 89 | select | Hold1 macro | - | OK | - | 186 | `{"attempt":0}` |
| 90 | menu:Sposta | - | - | OK | - | 139 | `{"mode":"moving"}` |
| 91 | menu:Ruota | - | - | OK | - | 162 | `{"mode":"rotating"}` |
| 92 | details | Hold1 macro | - | OK | - | 1265 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screensh...` |
| 93 | escape | - | - | OK | - | 240 | `{}` |
| 94 | focus | Hold2 macro | - | OK | - | 9982 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":1.598}` |
| 95 | move-click:down (macro a passi da 1 cm contro il cuneo (atteso arresto)) | Hold2 macro | F/0 | KO | path-unresolved | 1428 | `{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","requested":18,"applied":7,"movedMm":77.18,"results":["ap...` |
| 96 | orbit | - | - | OK | - | 722 | `{"camera":[1.195,0.98,0.653]}` |
| 97 | aim | - | - | OK | - | 16078 | `{"screen":[951.5,487.5],"viewAngleDeg":0.1,"distance":3.41}` |
| 98 | move-drag-free (macro trascinato contro BOX (atteso rifiuto)) | Hold3 macro | R/0 | KO | wall-collision | 1595 | `{"status":"invalid-endpoint","message":"Collisione con la parete. Movimento annullato.","shadowVisible":true,"movedMm":0,"positionErrorMm":1323.9,"normalErro...` |
| 99 | rotate-drag (macro ruotato con drag) | Hold3 macro | R/1 | OK | - | 1310 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":45,"previewDeg":-45,"twistDeltaDeg":-45}` |
| 100 | focus | Hold20 sloper | - | OK | - | 5455 | `{"screen":[951.1,487.9],"viewAngleDeg":0.1,"distance":2.402}` |
| 101 | orbit | - | - | OK | - | 548 | `{"camera":[-1.834,1.526,2.444]}` |
| 102 | move-click:right (click verso lo spigolo L|F) | Hold20 sloper | L/0 | KO | surface-gap | 2103 | `{"status":"blocked","message":"Cambio di superficie raggiunto.","requested":20,"applied":14,"movedMm":140,"results":["applied","blocked:surface-gap"],"poseDi...` |
| 103 | move-drag-arrow:right (drag freccia oltre lo spigolo L→F) | Hold20 sloper | - | OK | - | 1243 | `{"status":"committed","message":"Spostamento applicato.","pixels":60,"previewActive":true,"shadowVisible":true,"movedMm":150.37}` |
| 104 | move-drag-free (drag libero L→F attraverso lo spigolo) | Hold20 sloper | F/0 | OK | - | 1407 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":284.54,"positionErrorMm":0,"normalErrorDeg":0}` |
| 105 | move-drag-free (drag libero F→L (banda alta)) | Hold20 sloper | L/1 | OK | - | 1348 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":406.13,"positionErrorMm":0,"normalErrorDeg":0}` |
| 106 | aim | - | - | OK | - | 10393 | `{"screen":[953.2,488],"viewAngleDeg":0,"distance":2.6}` |
| 107 | move-drag-free (drag libero pannello→semisfera) | Hold8 sloper | DOME/11 | OK | - | 1806 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":408.56,"positionErrorMm":0,"normalErrorDeg":0}` |
| 108 | focus | Hold13 foot | - | OK | - | 5274 | `{"screen":[947.6,488.4],"viewAngleDeg":0.3,"distance":0.634}` |
| 109 | select | Hold13 foot | - | OK | - | 158 | `{"attempt":0}` |
| 110 | menu:Sposta | - | - | OK | - | 154 | `{"mode":"moving"}` |
| 111 | move-click:left (click fra faccette della semisfera (27° fra le normali)) | Hold13 foot | DOME/9 | KO | normal-limit | 1480 | `{"status":"blocked","message":"Cambio di inclinazione raggiunto.","requested":25,"applied":12,"movedMm":120,"results":["applied","blocked:normal-limit"],"pos...` |
| 112 | details | Hold13 foot | - | OK | - | 1163 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screensh...` |
| 113 | focus | Hold9 pinch | - | OK | - | 13853 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.201}` |
| 114 | rotate-click:clockwise | Hold9 pinch | BOX/0 | OK | - | 1042 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":-5}` |
| 115 | rotate-drag | Hold9 pinch | BOX/0 | OK | - | 2419 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":90,"previewDeg":-90,"twistDeltaDeg":-90}` |
| 116 | rotate-drag | Hold15 rail | L/0 | OK | - | 13882 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-30,"previewDeg":29.999999999999996,"twistDeltaDeg":30}` |
| 117 | focus | Hold15 rail | - | OK | - | 471 | `{"screen":[952.7,487.7],"viewAngleDeg":0,"distance":1.8}` |
| 118 | move-drag-free (piede trascinato sopra il listello (atteso rifiuto)) | Hold12 foot | L/0 | KO | hold-collision | 1496 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"movedMm":0,"positionErrorMm":755,"normalEr...` |
| 119 | move-drag-free (piede 7 cm sotto il listello) | Hold12 foot | L/0 | OK | - | 1383 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":703.98,"positionErrorMm":0,"normalErrorDeg":0}` |
| 120 | move-click:up (piede a click contro il listello (atteso arresto)) | Hold12 foot | L/0 | KO | hold-collision | 434 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":8,"applied":2,"movedMm":25.23,"results":["applied","blocked:h...` |
| 121 | escape:durante-drag (Escape durante un drag di freccia) | Hold9 pinch | BOX/0 | OK | - | 17730 | `{"previewDuringDrag":true,"modeAfterEscape":"idle","modeAfterRelease":"idle","selectedAfter":null,"movedMm":0,"previewObjects":0,"lastStatus":"cancelled"}` |
| 122 | detach | Hold6 crimp | - | OK | - | 16849 | `{"status":"applied","message":"Presa sganciata."}` |
| 123 | attach (riaggancio altrove (faccia destra, in basso)) | Hold6 crimp | R/0 | OK | - | 17027 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7227,0.34,-0.3104],"faceId":"R/0","viewAngleDeg":0.1,"cameraDistance":2,"shadowVisible":true...` |
| 124 | remove | Hold11 foot | - | OK | - | 549 | `{"feedback":"Hold11 riportata nel catalogo."}` |
| 125 | use | Hold11 foot | - | OK | - | 573 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.85,2.5255]}` |
| 126 | aim (recupero presa nata fuori vista) | - | - | OK | - | 5974 | `{"screen":[952.2,487.7],"viewAngleDeg":0,"distance":7.001}` |
| 127 | menu:Aggancia | - | - | OK | - | 158 | `{"mode":"attach-targeting"}` |
| 128 | escape (Escape durante Aggancia) | - | - | OK | - | 184 | `{}` |
| 129 | aim (inquadratura per riselezionare Hold11 libera) | - | - | OK | - | 204 | `{"screen":[952.2,487.7],"viewAngleDeg":0,"distance":7.001}` |
| 130 | attach (riuso dopo Rimuovi (fianco destro del cuneo, normale +X)) | Hold11 foot | CUNEO/3 | OK | - | 8277 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.1375,0.8287,0.3428],"faceId":"CUNEO/3","viewAngleDeg":38.6,"cameraDistance":1.5,"shadowVisi...` |
| 131 | detach | Hold12 foot | - | OK | - | 366 | `{"status":"applied","message":"Presa sganciata."}` |
| 132 | attach (riaggancio sul fianco del box che guarda indietro (nz<0)) | Hold12 foot | BOX/2 | OK | - | 7753 | `{"status":"applied","message":"Presa agganciata.","requested":[1.1659,0.9883,-0.0064],"faceId":"BOX/2","viewAngleDeg":0,"cameraDistance":1.496,"shadowVisible...` |
| 133 | escape | - | - | OK | - | 131 | `{}` |
| 134 | aim | - | - | OK | - | 9958 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":7}` |
| 135 | select:piede-da-lontano (click singolo su piede da 2 cm a 7 m) | Hold13 foot | DOME/9 | OK | - | 246 | `{"selected":"Hold13","sizeOnScreenPx":3.5,"cameraDistance":6.4,"click":[1012,323]}` |
| 136 | escape | - | - | OK | - | 158 | `{}` |
| 137 | orbit (vista da destra: la faccia sinistra e nascosta dietro la prua) | - | - | OK | - | 621 | `{"camera":[6.066,1.9,4.097]}` |
| 138 | select:presa-nascosta (click dove sta una presa nascosta dietro la prua (atteso: nessuna selezione di Hold15)) | Hold15 rail | L/0 | KO | selected-through-wall | 205 | `{"selected":"Hold15","occludedByWall":true,"facing":false,"viewAngleDeg":104.2,"click":[948,629]}` |
| 139 | escape | - | - | OK | - | 158 | `{}` |
| 140 | zoom | - | - | OK | - | 293 | `{"camera":[5.201,1.9,3.597]}` |
| 141 | pan | - | - | OK | - | 469 | `{}` |
| 142 | aim | - | - | OK | - | 3458 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":5.997}` |
| 143 | generate-image (frontale) | - | - | OK | - | 3322 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screenshots\\g...` |
| 144 | orbit | - | - | OK | - | 856 | `{"camera":[-3.973,1.065,5.016]}` |
| 145 | generate-image (tre quarti da sinistra) | - | - | OK | - | 2128 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screenshots\\g...` |
| 146 | orbit | - | - | OK | - | 630 | `{"camera":[3.981,1.065,5.009]}` |
| 147 | generate-image (tre quarti da destra) | - | - | OK | - | 1365 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-4-prua-macro\\screenshots\\g...` |

## Errori console / rete

Nessuno.

## Screenshot

- [screenshots/01-parete-caricata.png](screenshots/01-parete-caricata.png) — Vista iniziale: prua con cuneo, semisfera e box
- [screenshots/02-parete-da-sinistra.png](screenshots/02-parete-da-sinistra.png) — Parete vista da sinistra (faccia L appoggiata/strapiombante)
- [screenshots/03-parete-da-destra.png](screenshots/03-parete-da-destra.png) — Parete vista da destra (faccia R strapiombante 28°, box a cavallo dello spigolo)
- [screenshots/04-macro1-frontale.png](screenshots/04-macro1-frontale.png) — Hold1 (macro 53x40 cm) sulla banda alta della frontale, sotto la semisfera
- [screenshots/05-utilizza-presa-fuori-vista.png](screenshots/05-utilizza-presa-fuori-vista.png) — Dopo Utilizza Hold2 con camera vicina alla parete: la presa nasce fuori vista e non compare alcun popup
- [screenshots/06-rifiuto-macro-contro-cuneo.png](screenshots/06-rifiuto-macro-contro-cuneo.png) — Hold2 macro a 12 cm dal fianco del cuneo: rifiutata (wall-collision)
- [screenshots/07-cuneo-lavorato.png](screenshots/07-cuneo-lavorato.png) — Cuneo: tacca e piede sulla rampa, maniglia sulla mensola, tacca sul fianco sinistro (normale -X)
- [screenshots/08-semisfera-lavorata.png](screenshots/08-semisfera-lavorata.png) — Semisfera: piede, blob, duotex e piatta sulle faccette
- [screenshots/09-box-lavorato.png](screenshots/09-box-lavorato.png) — Box a cavallo dello spigolo: pinza sul frontale, dual sul fianco verso la frontale, corno sulla mensola
- [screenshots/10-top-frontale.png](screenshots/10-top-frontale.png) — Hold5 (maniglia di top) in alto sulla frontale
- [screenshots/11-faccia-sinistra.png](screenshots/11-faccia-sinistra.png) — Faccia sinistra: piede basso, listello, svaso vicino allo spigolo, buco sulla banda alta
- [screenshots/12-macro3-faccia-destra.png](screenshots/12-macro3-faccia-destra.png) — Hold3 (macro 53x52 cm) sulla faccia destra strapiombante
- [screenshots/13-insieme-dopo-tracciatura.png](screenshots/13-insieme-dopo-tracciatura.png) — Vista d'insieme dopo la tracciatura dei due blocchi
- [screenshots/14-fronte-Hold1.png](screenshots/14-fronte-Hold1.png) — Hold1 (macro) vista lungo la normale
- [screenshots/15-profilo-Hold1.png](screenshots/15-profilo-Hold1.png) — Hold1 (macro) di profilo: appoggio sulla superficie
- [screenshots/16-fronte-Hold7.png](screenshots/16-fronte-Hold7.png) — Hold7 (crimp) vista lungo la normale
- [screenshots/17-profilo-Hold7.png](screenshots/17-profilo-Hold7.png) — Hold7 (crimp) di profilo: appoggio sulla superficie
- [screenshots/18-fronte-Hold19.png](screenshots/18-fronte-Hold19.png) — Hold19 (duotex) vista lungo la normale
- [screenshots/19-profilo-Hold19.png](screenshots/19-profilo-Hold19.png) — Hold19 (duotex) di profilo: appoggio sulla superficie
- [screenshots/20-fronte-Hold20.png](screenshots/20-fronte-Hold20.png) — Hold20 (sloper) vista lungo la normale
- [screenshots/21-profilo-Hold20.png](screenshots/21-profilo-Hold20.png) — Hold20 (sloper) di profilo: appoggio sulla superficie
- [screenshots/22-fronte-Hold3.png](screenshots/22-fronte-Hold3.png) — Hold3 (macro) vista lungo la normale
- [screenshots/23-profilo-Hold3.png](screenshots/23-profilo-Hold3.png) — Hold3 (macro) di profilo: appoggio sulla superficie
- [screenshots/24-fronte-Hold4.png](screenshots/24-fronte-Hold4.png) — Hold4 (jug) vista lungo la normale
- [screenshots/25-profilo-Hold4.png](screenshots/25-profilo-Hold4.png) — Hold4 (jug) di profilo: appoggio sulla superficie
- [screenshots/26-popup-macro-1m4.png](screenshots/26-popup-macro-1m4.png) — Popup di Hold1 (macro) da 1.4 m
- [screenshots/27-frecce-macro-1m4.png](screenshots/27-frecce-macro-1m4.png) — Frecce di spostamento di Hold1 (macro) da 1.4 m
- [screenshots/28-drag-macro-dal-bordo-inizio.png](screenshots/28-drag-macro-dal-bordo-inizio.png) — Hold1 afferrata a 225 mm dal centro, cursore mosso di 7 px: shadow candidata a 235 mm dalla posa
- [screenshots/29-drag-macro-dal-bordo-fine.png](screenshots/29-drag-macro-dal-bordo-fine.png) — Hold1 dopo il drag libero dal bordo
- [screenshots/30-popup-macro-0m5.png](screenshots/30-popup-macro-0m5.png) — Popup di Hold1 (macro) da 0.5 m: il macro riempie lo schermo
- [screenshots/31-frecce-macro-0m5.png](screenshots/31-frecce-macro-0m5.png) — Frecce di Hold1 (macro) da 0.5 m
- [screenshots/32-rotazione-macro-0m5.png](screenshots/32-rotazione-macro-0m5.png) — Maniglie di rotazione di Hold1 (macro) da 0.5 m
- [screenshots/33-dettagli-macro.png](screenshots/33-dettagli-macro.png) — Dettagli di Hold1 (macro)
- [screenshots/34-macro2-contro-cuneo-passi.png](screenshots/34-macro2-contro-cuneo-passi.png) — Hold2 (macro) dopo i passi verso il cuneo
- [screenshots/35-macro2-contro-cuneo-profilo.png](screenshots/35-macro2-contro-cuneo-profilo.png) — Hold2 (macro) e cuneo di profilo
- [screenshots/36-rifiuto-macro-contro-box.png](screenshots/36-rifiuto-macro-contro-box.png) — Hold3 (macro) dopo il drag verso il box
- [screenshots/37-macro3-ruotato.png](screenshots/37-macro3-ruotato.png) — Hold3 (macro) ruotato di 45° sulla faccia destra
- [screenshots/38-click-fino-allo-spigolo.png](screenshots/38-click-fino-allo-spigolo.png) — Hold20 portata a click verso lo spigolo L|F
- [screenshots/39-drag-freccia-oltre-spigolo.png](screenshots/39-drag-freccia-oltre-spigolo.png) — Hold20 dopo il drag della freccia oltre lo spigolo
- [screenshots/40-drag-libero-L-F.png](screenshots/40-drag-libero-L-F.png) — Hold20 trascinata sulla frontale vicino allo spigolo
- [screenshots/41-drag-libero-F-L.png](screenshots/41-drag-libero-F-L.png) — Hold20 riportata sulla faccia sinistra, banda alta
- [screenshots/42-drag-pannello-volume.png](screenshots/42-drag-pannello-volume.png) — Hold8 (svaso) trascinata dalla frontale alla semisfera
- [screenshots/43-popup-piede-0m6.png](screenshots/43-popup-piede-0m6.png) — Popup di Hold13 (piede 2 cm) da 0.6 m
- [screenshots/44-frecce-piede-0m6.png](screenshots/44-frecce-piede-0m6.png) — Frecce di Hold13 (piede 2 cm) da 0.6 m
- [screenshots/45-click-fra-faccette.png](screenshots/45-click-fra-faccette.png) — Hold13 dopo i click verso la faccetta adiacente
- [screenshots/46-dettagli-piede.png](screenshots/46-dettagli-piede.png) — Dettagli di Hold13 (piede 2 cm)
- [screenshots/47-pinza-ruotata.png](screenshots/47-pinza-ruotata.png) — Hold9 (pinza) ruotata sul box
- [screenshots/48-listello-ruotato.png](screenshots/48-listello-ruotato.png) — Hold15 (listello) ruotato sulla faccia appoggiata
- [screenshots/49-rifiuto-prese-sovrapposte.png](screenshots/49-rifiuto-prese-sovrapposte.png) — Hold12 (piede) dopo il drag sopra Hold15 (listello)
- [screenshots/50-prese-vicine.png](screenshots/50-prese-vicine.png) — Hold12 (piede) accostata a Hold15 (listello)
- [screenshots/51-dopo-sgancia.png](screenshots/51-dopo-sgancia.png) — Hold6 (tacca) sganciata: torna libera davanti alla parete
- [screenshots/52-piede-su-fianco-box.png](screenshots/52-piede-su-fianco-box.png) — Hold12 (piede) sul fianco destro del box (normale con Z negativa)
- [screenshots/53-selezione-piede-da-lontano.png](screenshots/53-selezione-piede-da-lontano.png) — Click su Hold13 (piede) da 7 m: selezionata, 3.5 px a schermo
- [screenshots/54-selezione-presa-nascosta.png](screenshots/54-selezione-presa-nascosta.png) — Vista da destra: click sulla posizione di Hold15 (nascosta): selezionata=Hold15
- [screenshots/55-vista-laterale-zoom.png](screenshots/55-vista-laterale-zoom.png) — Faccia destra dopo zoom e pan
- [screenshots/guida-frontale.jpg](screenshots/guida-frontale.jpg) — JPG esportato, inquadratura frontale
- [screenshots/guida-tre-quarti-sx.jpg](screenshots/guida-tre-quarti-sx.jpg) — JPG esportato, tre quarti da sinistra
- [screenshots/guida-tre-quarti-dx.jpg](screenshots/guida-tre-quarti-dx.jpg) — JPG esportato, tre quarti da destra
- [screenshots/56-finale.png](screenshots/56-finale.png) — Stato finale (tre quarti da destra)

## Analisi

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
