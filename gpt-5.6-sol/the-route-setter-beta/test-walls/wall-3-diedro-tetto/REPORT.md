# Report scenario: wall-3-diedro-tetto

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-3-diedro-tetto`
- Eseguito: 2026-12-09T21:54:50.035Z → 2026-12-09T22:06:21.012Z
- Azioni: 120/129 riuscite; errori console/rete: 0
- Parete: 16 facce, 53 triangoli, dimensioni 3.31 × 3.32 × 1.57 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| aim | 15/15 (100%) | - |
| use | 21/22 (95%) | not-in-catalog×1 |
| attach | 23/26 (88%) | hold-collision×2, wall-collision×1 |
| escape | 7/7 (100%) | - |
| focus | 13/13 (100%) | - |
| move-click | 5/8 (63%) | wall-collision×3 |
| move-drag-arrow | 3/3 (100%) | - |
| move-drag-free | 5/6 (83%) | hold-collision×1 |
| rotate-click | 4/4 (100%) | - |
| rotate-drag | 2/2 (100%) | - |
| orbit | 9/9 (100%) | - |
| select | 1/1 (100%) | - |
| detach | 2/2 (100%) | - |
| remove | 1/1 (100%) | - |
| menu | 1/1 (100%) | - |
| escape-mid-drag | 1/1 (100%) | - |
| details | 2/3 (67%) | select-failed×1 |
| zoom | 2/2 (100%) | - |
| generate-image | 2/2 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 14/15 (93%) | hold-collision×1 |
| jug | 13/15 (87%) | wall-collision×1, not-in-catalog×1 |
| pinch | 8/8 (100%) | - |
| sloper | 4/6 (67%) | hold-collision×2 |
| crimp | 9/10 (90%) | wall-collision×1 |
| pocket | 2/2 (100%) | - |
| rail | 3/3 (100%) | - |
| blob | 3/3 (100%) | - |
| duotex | 2/2 (100%) | - |
| dual | 2/3 (67%) | select-failed×1 |
| horn | 3/3 (100%) | - |
| flat | 2/2 (100%) | - |
| macro | 4/6 (67%) | wall-collision×2 |

### Aggancio per tipo di presa

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 5/5 (100%) | - |
| jug | 4/4 (100%) | - |
| pinch | 1/1 (100%) | - |
| sloper | 2/4 (50%) | hold-collision×2 |
| crimp | 3/3 (100%) | - |
| pocket | 1/1 (100%) | - |
| rail | 1/1 (100%) | - |
| blob | 1/1 (100%) | - |
| duotex | 1/1 (100%) | - |
| dual | 1/1 (100%) | - |
| horn | 1/1 (100%) | - |
| flat | 1/1 (100%) | - |
| macro | 1/2 (50%) | wall-collision×1 |

### Per pannello / volume

| Superficie | Successi | Motivi di rifiuto |
|---|---|---|
| panel SX | 6/8 (75%) | wall-collision×2 |
| panel DX | 10/14 (71%) | hold-collision×3, wall-collision×1 |
| volume-face VSPIG | 2/2 (100%) | - |
| panel TETTO | 9/10 (90%) | wall-collision×1 |
| volume-face VSOTTO | 3/3 (100%) | - |
| volume-face VTETTO | 2/2 (100%) | - |
| panel LABBRO | 2/2 (100%) | - |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| hold-collision | 0/3 (0%) | hold-collision×3 |
| wall-collision | 0/4 (0%) | wall-collision×4 |
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |
| select-failed | 0/1 (0%) | select-failed×1 |

## Note

- Parete: 16 facce; SX tilt 3.4 gradi (2.40 m), DX tilt 2.89 gradi (1.90 m), TETTO tilt 85 gradi, LABBRO tilt 0; angolo interno 100.1 gradi; avvisi kit: nessuno
- Avvio stack (backend + Vite + collider): 4237 ms. Collider Ready 20/20.
- Punto frontale app: 0,1.66,0.379; centro parete 0,1.66,0.783; tolleranze mm {"wall":5,"holds":1}; triangoli TriMesh 53.
- Sovrapposizione Hold18 sopra Hold1: hold-collision {"last":{"status":"invalid-target","message":"Collisione con un'altra presa.","reason":"hold-collision"},"pose":{"blocker":"hold","penetrationMm":63.26,"toleranceMm":1,"uncertain":false}}
- Hold18 a 8 cm da Hold1: hold-collision {"blocker":"hold","penetrationMm":63.26,"toleranceMm":1,"uncertain":false}
- Macro Hold7 a 17 cm dallo spigolo interno (SX 0.93,0.83): wall-collision {"last":{"status":"invalid-target","message":"Collisione con la parete.","reason":"wall-collision"},"pose":{"blocker":"wall","penetrationMm":38.05,"toleranceMm":5,"uncertain":false}}
- Macro a click verso lo spigolo: applicati 30/40 passi, motivo wall-collision, distanza finale contatto-spigolo 0.271 m; {"last":{"status":"blocked","message":"Movimento arrestato al contatto con la parete.","reason":"wall-collision"},"pose":{"blocker":"wall","penetrationMm":5,"toleranceMm":5,"uncertain":false}}
- Overlay [macro Hold7, modalita Sposta, 2 m]: pulsanti 6, maniglie up/left/right/down; sovrapposizioni nessuna; fuori dal canvas nessuno.
- Tacca Hold2 a click verso lo spigolo: applicati 22/35, motivo wall-collision; {"last":{"status":"blocked","message":"Movimento arrestato al contatto con la parete.","reason":"wall-collision"},"pose":{"blocker":"wall","penetrationMm":5,"toleranceMm":5,"uncertain":false}}
- Drag freccia Hold2 oltre lo spigolo: ok; normale prima -0.706,-0.05,0.706 dopo 0.495,0.504,0.707 => faccia di arrivo VSPIG/2 (ha cambiato superficie); spostamento 511 mm; {"status":"committed","message":"Spostamento applicato.","pixels":170,"previewActive":true,"shadowVisible":true,"movedMm":510.63}
- Drag Hold2 DX→SX: ok {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2.7,"movedMm":955.08,"positionErrorMm":0.3,"normalErrorDeg":0}
- Drag Hold9 DX→TETTO: ok {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":4.5,"movedMm":398.74,"positionErrorMm":0.4,"normalErrorDeg":0}
- Drag Hold8 DX→VSOTTO/2: ok {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":3.1,"movedMm":767.5,"positionErrorMm":0.7,"normalErrorDeg":0}
- Drag Hold14 sopra Hold1: hold-collision; rollback 0.00 mm dal punto iniziale; {"last":{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","reason":"hold-collision"},"pose":{"blocker":"hold","penetrationMm":11.02,"toleranceMm":1,"uncertain":false}}
- Hold16 sul tetto a click verso la piramide: applicati 0/4, motivo wall-collision, messaggio "Movimento arrestato al contatto con la parete."; {"last":{"status":"blocked","message":"Movimento arrestato al contatto con la parete.","reason":"wall-collision"},"pose":{"blocker":"wall","penetrationMm":5,"toleranceMm":5,"uncertain":false}}
- Overlay [piede Hold6, modalita Sposta, 3 m]: pulsanti 6, maniglie up/left/right/down; sovrapposizioni nessuna; fuori dal canvas nessuno.
- Sgancio Hold16: ok; la presa libera finisce a 0.188,2.045,0.72, cioe 0.50 m dal punto di contatto lungo la normale 0.001,-0.996,0.087 (quota 2.05 m); visibile senza muovere la camera: true.
- Sgancio Hold2: ok; la presa libera finisce a 0.44,0.572,0.562, cioe 0.50 m dal punto di contatto lungo la normale 0.573,-0.059,0.818 (quota 0.57 m); visibile senza muovere la camera: true.
- Catalogo dopo le azioni: 1 prese disponibili; card Hold1 presente: false.
- Dopo Escape in aggancio: Hold19 in scena true, stato detached, modalita idle.
- Zoom massimo verso l'interno del diedro: distanza camera-target 2.207 m (minimo app dopo DEC-030 = 0.05 m; prima era il 5% della dimensione massima = 0.166 m); camera -1.495,1.25,1.357.
- Stato finale: 20 prese in scena, 20 agganciate, libere: nessuna.
- Orientamento delle prese (up = +Y locale in coordinate mondo; angolo = scostamento dal riferimento; retro = angolo fra +Z locale e normale):
-   Hold6 foot su SX [aggancio]: normale [0.573,-0.059,0.818], up [0.034,0.998,0.049], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold14 foot su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0.01 gradi, twist 0 gradi
-   Hold1 jug su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold4 pinch su SX [aggancio]: normale [0.573,-0.059,0.818], up [0.034,0.998,0.049], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold3 sloper su VSPIG/1 [aggancio]: normale [0.95,-0.047,0.31], up [0.045,0.999,0.015], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold2 crimp su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold15 foot su VSPIG/0 [aggancio]: normale [0.458,-0.603,0.653], up [0.346,0.798,0.494], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold5 pocket su SX [aggancio]: normale [0.573,-0.059,0.818], up [0.034,0.998,0.049], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold9 rail su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold16 jug su TETTO [aggancio]: normale [0.001,-0.996,0.087], up [0.01,0.087,0.996], 5.6 gradi da "verso il labbro", retro 0 gradi, twist 0 gradi
-   Hold19 foot su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold8 blob su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold17 crimp su VSOTTO/1 [aggancio]: normale [-0.492,-0.718,0.492], up [-0.508,0.696,0.508], 0 gradi da "alto lungo la superficie", retro 0.01 gradi, twist 0 gradi
-   Hold18 sloper su VSOTTO/0 [aggancio]: normale [-0.541,0.645,0.541], up [0.456,0.764,-0.456], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold20 jug su TETTO [aggancio]: normale [0.001,-0.996,0.087], up [0.01,0.087,0.996], 5.6 gradi da "verso il labbro", retro 0 gradi, twist 0 gradi
-   Hold13 duotex su VTETTO/1 [aggancio]: normale [0.248,-0.756,0.605], up [0.287,0.654,0.7], 0 gradi da "alto lungo la superficie", retro 0.01 gradi, twist 0 gradi
-   Hold12 dual su VTETTO/3 [aggancio]: normale [-0.246,-0.85,-0.465], up [-0.398,0.526,-0.751], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold11 horn su TETTO [aggancio]: normale [0.001,-0.996,0.087], up [0.01,0.087,0.996], 5.6 gradi da "verso il labbro", retro 0 gradi, twist 0 gradi
-   Hold10 flat su LABBRO [aggancio]: normale [0.01,0,1], up [0,1,0], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold7 macro su SX [aggancio]: normale [0.573,-0.059,0.818], up [0.034,0.998,0.049], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold2 crimp su VSPIG/2 [drag freccia oltre lo spigolo]: normale [0.495,0.504,0.707], up [0.06,0.792,-0.607], 23.4 gradi da "alto lungo la superficie", retro 0 gradi, twist -23.4 gradi
-   Hold2 crimp su DX [drag di ritorno SX→DX]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold2 crimp su SX [drag DX→SX]: normale [0.573,-0.059,0.818], up [-0.041,0.994,0.101], 5.3 gradi da "alto lungo la superficie", retro 0 gradi, twist 5.3 gradi
-   Hold9 rail su TETTO [drag DX→TETTO]: normale [0.001,-0.996,0.087], up [-0.665,0.064,0.744], 36.7 gradi da "verso il labbro", retro 0 gradi, twist 42.3 gradi
-   Hold8 blob su VSOTTO/2 [drag DX→VSOTTO/2]: normale [0.707,0,0.707], up [-0.036,0.999,0.036], 2.9 gradi da "alto lungo la superficie", retro 0 gradi, twist 2.9 gradi
-   Hold20 jug su TETTO [dopo rotate-drag -90 e drag freccia]: normale [0.001,-0.996,0.087], up [-1,0,0.01], 84.4 gradi da "verso il labbro", retro 0.02 gradi, twist 90 gradi
-   Hold16 jug su LABBRO [riaggancio]: normale [0.01,0,1], up [0,1,0], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold2 crimp su DX [riaggancio]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold19 foot su DX [riuso]: normale [-0.706,-0.05,0.706], up [-0.036,0.999,0.036], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi

## Prese

| Id | Tipo | Difficile | Dimensioni (m) |
|---|---|---|---|
| Hold1 | jug | no | 0.1774 × 0.081 × 0.0667 |
| Hold2 | crimp | no | 0.1185 × 0.0403 × 0.0216 |
| Hold3 | sloper | no | 0.2198 × 0.1943 × 0.0529 |
| Hold4 | pinch | no | 0.0613 × 0.2665 × 0.0546 |
| Hold5 | pocket | no | 0.145 × 0.145 × 0.048 |
| Hold6 | foot | no | 0.0285 × 0.0278 × 0.0132 |
| Hold7 | macro | no | 0.5237 × 0.3984 × 0.1018 |
| Hold8 | blob | no | 0.1385 × 0.1301 × 0.0666 |
| Hold9 | rail | no | 0.3557 × 0.0427 × 0.0322 |
| Hold10 | flat | si | 0.1283 × 0.1026 × 0.0051 |
| Hold11 | horn | si | 0.0628 × 0.1014 × 0.1792 |
| Hold12 | dual | si | 0.1985 × 0.0902 × 0.0418 |
| Hold13 | duotex | si | 0.1334 × 0.1035 × 0.0512 |
| Hold14 | foot | no | 0.0324 × 0.0316 × 0.011 |
| Hold15 | foot | no | 0.0339 × 0.0331 × 0.0105 |
| Hold16 | jug | no | 0.129 × 0.0943 × 0.0536 |
| Hold17 | crimp | no | 0.109 × 0.0461 × 0.0269 |
| Hold18 | sloper | no | 0.1848 × 0.1473 × 0.0633 |
| Hold19 | foot | no | 0.03 × 0.0293 × 0.0089 |
| Hold20 | jug | no | 0.1338 × 0.0911 × 0.0582 |

## Azioni

| # | Azione | Presa | Superficie | Esito | Motivo | ms | Dettaglio |
|---|---|---|---|---|---|---|---|
| 1 | open | - | - | OK | - | 970 | `{"triMeshTriangles":53,"wallCenter":[0,1.66,0.783],"wallMaxDimension":3.319,"catalogCount":20}` |
| 2 | aim | - | - | OK | - | 2477 | `{"screen":[952,488],"viewAngleDeg":0.1,"distance":4.2}` |
| 3 | use | Hold6 foot | - | OK | - | 397 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.5822,1.5417,1.7487],"inView":true,"menuVisible":true,"cameraToHoldM":2.52}` |
| 4 | attach (A piede sx basso) | Hold6 foot | SX | OK | - | 3880 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.0434,0.2522,0.2659],"faceId":"SX","viewAngleDeg":0.1,"cameraDistance":1.67,"shadowVisible":...` |
| 5 | use | Hold14 foot | - | OK | - | 456 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.3398,0.2143,0.812],"inView":true,"menuVisible":true,"cameraToHoldM":1.002}` |
| 6 | attach (A piede dx basso) | Hold14 foot | DX | OK | - | 5674 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5792,0.3533,0.2941],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.664,"shadowVisible":...` |
| 7 | use | Hold1 jug | - | OK | - | 453 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.1105,0.3198,0.7655],"inView":true,"menuVisible":true,"cameraToHoldM":0.998}` |
| 8 | attach (A partenza dx) | Hold1 jug | DX | OK | - | 5459 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7141,1.0143,0.4761],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVisible":tr...` |
| 9 | use | Hold4 pinch | - | OK | - | 511 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.0932,0.9697,1.0982],"inView":true,"menuVisible":true,"cameraToHoldM":1.32}` |
| 10 | attach (A pinza sx centro) | Hold4 pinch | SX | OK | - | 6265 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.7702,1.1546,0.8402],"faceId":"SX","viewAngleDeg":0.1,"cameraDistance":2.223,"shadowVisible"...` |
| 11 | use | Hold3 sloper | - | OK | - | 478 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.2587,1.1018,1.5658],"inView":true,"menuVisible":true,"cameraToHoldM":1.334}` |
| 12 | attach (A svaso su volume (faccia verso lo spigolo)) | Hold3 sloper | VSPIG/1 | OK | - | 10267 | `{"status":"applied","message":"Presa agganciata.","requested":[0.1571,1.4141,0.3382],"faceId":"VSPIG/1","viewAngleDeg":31.5,"cameraDistance":1.594,"shadowVis...` |
| 13 | use | Hold2 crimp | - | OK | - | 429 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.5694,1.3938,0.8263],"inView":true,"menuVisible":true,"cameraToHoldM":0.955}` |
| 14 | attach (A tacca dx vicino allo spigolo interno) | Hold2 crimp | DX | OK | - | 5111 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5129,1.5611,0.3139],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.8,"shadowVisible":tr...` |
| 15 | use | Hold15 foot | - | OK | - | 443 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.0051,1.5247,0.8232],"inView":true,"menuVisible":true,"cameraToHoldM":1.08}` |
| 16 | attach (A piede su faccia strapiombante del volume) | Hold15 foot | VSPIG/0 | OK | - | 4468 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0178,0.9434,0.3833],"faceId":"VSPIG/0","viewAngleDeg":0,"cameraDistance":1.399,"shadowVisibl...` |
| 17 | use | Hold5 pocket | - | OK | - | 511 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.2743,0.6061,0.7488],"inView":true,"menuVisible":true,"cameraToHoldM":0.839}` |
| 18 | attach (A buco sx alto) | Hold5 pocket | SX | OK | - | 7321 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.6711,2.1758,0.8449],"faceId":"SX","viewAngleDeg":0.1,"cameraDistance":2.197,"shadowVisible"...` |
| 19 | use | Hold9 rail | - | OK | - | 415 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.167,2.1231,1.5627],"inView":true,"menuVisible":true,"cameraToHoldM":1.318}` |
| 20 | attach (A listello dx sotto il tetto) | Hold9 rail | DX | OK | - | 5757 | `{"status":"applied","message":"Presa agganciata.","requested":[0.6478,2.2769,0.4998],"faceId":"DX","viewAngleDeg":0,"cameraDistance":1.8,"shadowVisible":true...` |
| 21 | use | Hold16 jug | - | OK | - | 406 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.1392,2.2409,1.0084],"inView":true,"menuVisible":true,"cameraToHoldM":1.08}` |
| 22 | attach (A uscita: maniglia sul tetto vicino allo spigolo) | Hold16 jug | TETTO | OK | - | 7342 | `{"status":"applied","message":"Presa agganciata.","requested":[0.1876,2.5478,0.7274],"faceId":"TETTO","viewAngleDeg":6.4,"cameraDistance":1.798,"shadowVisibl...` |
| 23 | aim | - | - | OK | - | 5940 | `{"screen":[952,487.3],"viewAngleDeg":0.1,"distance":4}` |
| 24 | escape | - | - | OK | - | 128 | `{}` |
| 25 | use | Hold19 foot | - | OK | - | 474 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.4923,1.4532,1.6868],"inView":true,"menuVisible":true,"cameraToHoldM":2.4}` |
| 26 | attach (B piede dx) | Hold19 foot | DX | OK | - | 7698 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2511,0.5167,0.9777],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.598,"shadowVisible":...` |
| 27 | use | Hold8 blob | - | OK | - | 558 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.8011,0.4861,1.4308],"inView":true,"menuVisible":true,"cameraToHoldM":0.959}` |
| 28 | attach (B blob dx) | Hold8 blob | DX | OK | - | 5274 | `{"status":"applied","message":"Presa agganciata.","requested":[1.3188,1.1653,1.0915],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVisible":tr...` |
| 29 | use | Hold17 crimp | - | OK | - | 458 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.6979,1.1206,1.7136],"inView":true,"menuVisible":true,"cameraToHoldM":1.32}` |
| 30 | attach (B tacca in rovescio sotto il prisma) | Hold17 crimp | VSOTTO/1 | OK | - | 8014 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9571,1.7931,0.9728],"faceId":"VSOTTO/1","viewAngleDeg":0.1,"cameraDistance":1.493,"shadowVis...` |
| 31 | use | Hold18 sloper | - | OK | - | 404 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.6628,1.3649,1.2671],"inView":true,"menuVisible":true,"cameraToHoldM":0.896}` |
| 32 | attach (ATTESO RIFIUTO: stesso punto di Hold1) | Hold18 sloper | DX | KO | hold-collision | 6160 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[0.7141,1.0143,0.4761],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1....` |
| 33 | escape | - | - | OK | - | 131 | `{}` |
| 34 | attach (ATTESO RIFIUTO: 8 cm a lato di Hold1) | Hold18 sloper | DX | KO | hold-collision | 2804 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[0.7706,1.0143,0.5326],"faceId":"DX","viewAngleDeg":0,"cameraDistance":1.79...` |
| 35 | attach (B svaso sulla mensola del prisma) | Hold18 sloper | VSOTTO/0 | OK | - | 75124 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9464,2.0927,0.9835],"faceId":"VSOTTO/0","viewAngleDeg":25.2,"cameraDistance":1.565,"shadowVi...` |
| 36 | use | Hold20 jug | - | OK | - | 574 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.7342,2.3486,1.5139],"inView":true,"menuVisible":true,"cameraToHoldM":0.939}` |
| 37 | attach (B maniglia sul tetto lato dx) | Hold20 jug | TETTO | OK | - | 9502 | `{"status":"applied","message":"Presa agganciata.","requested":[0.8502,2.592,1.2261],"faceId":"TETTO","viewAngleDeg":6.5,"cameraDistance":1.7,"shadowVisible":...` |
| 38 | use | Hold13 duotex | - | OK | - | 474 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.8516,1.9256,1.3616],"inView":true,"menuVisible":true,"cameraToHoldM":1.02}` |
| 39 | attach (B duotex su piramide del tetto (faccia verso +Z)) | Hold13 duotex | VTETTO/1 | OK | - | 9428 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0941,2.5402,1.3987],"faceId":"VTETTO/1","viewAngleDeg":0,"cameraDistance":1.304,"shadowVisib...` |
| 40 | use | Hold12 dual | - | OK | - | 453 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.2237,2.1461,1.7151],"inView":true,"menuVisible":true,"cameraToHoldM":0.783}` |
| 41 | attach (B dual su piramide del tetto (faccia verso lo spigolo, normale con Z<0)) | Hold12 dual | VTETTO/3 | OK | - | 18065 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0821,2.5004,0.9436],"faceId":"VTETTO/3","viewAngleDeg":0.1,"cameraDistance":0.896,"shadowVis...` |
| 42 | use | Hold11 horn | - | OK | - | 521 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.0065,2.196,0.7765],"inView":true,"menuVisible":true,"cameraToHoldM":0.538}` |
| 43 | attach (B corno sul tetto vicino al labbro) | Hold11 horn | TETTO | OK | - | 15125 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5553,2.6099,1.4339],"faceId":"TETTO","viewAngleDeg":6.5,"cameraDistance":1.699,"shadowVisibl...` |
| 44 | use | Hold10 flat | - | OK | - | 461 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.5567,1.9441,1.569],"inView":true,"menuVisible":true,"cameraToHoldM":1.019}` |
| 45 | attach (B piatta sul labbro) | Hold10 flat | LABBRO | OK | - | 4632 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0009,2.8295,1.5486],"faceId":"LABBRO","viewAngleDeg":0,"cameraDistance":1.8,"shadowVisible":...` |
| 46 | use | Hold7 macro | - | OK | - | 461 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.0086,2.8294,2.2686],"inView":true,"menuVisible":true,"cameraToHoldM":1.08}` |
| 47 | attach (ATTESO RIFIUTO: macro a 17 cm dallo spigolo interno) | Hold7 macro | SX | KO | wall-collision | 13102 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[0.1742,2.0819,0.2463],"faceId":"SX","viewAngleDeg":0,"cameraDistance":1.998,"sh...` |
| 48 | escape | - | - | OK | - | 113 | `{}` |
| 49 | attach (macro separata dallo spigolo (58 cm)) | Hold7 macro | SX | OK | - | 4678 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.16,2.1241,0.4833],"faceId":"SX","viewAngleDeg":0.1,"cameraDistance":2.008,"shadowVisible":t...` |
| 50 | aim | - | - | OK | - | 4436 | `{"screen":[951.8,487.4],"viewAngleDeg":0.1,"distance":4.001}` |
| 51 | escape | - | - | OK | - | 122 | `{}` |
| 52 | focus | Hold4 pinch | - | OK | - | 4737 | `{"screen":[950.3,489],"viewAngleDeg":0.2,"distance":1.401}` |
| 53 | move-click:right | Hold4 pinch | - | OK | - | 809 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 54 | move-click:up | Hold4 pinch | - | OK | - | 352 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 55 | move-drag-arrow:left | Hold4 pinch | - | OK | - | 974 | `{"status":"committed","message":"Spostamento applicato.","pixels":80,"previewActive":true,"shadowVisible":true,"movedMm":104.29}` |
| 56 | move-drag-free | Hold4 pinch | - | OK | - | 1164 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.4,"movedMm":134.09}` |
| 57 | rotate-click:clockwise | Hold4 pinch | - | OK | - | 1510 | `{"status":"applied","requested":10,"applied":10,"twistDeltaDeg":-10}` |
| 58 | rotate-drag | Hold4 pinch | - | OK | - | 1315 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":60,"previewDeg":-59.99999999999999,"twistDeltaDeg":-60}` |
| 59 | focus | Hold7 macro | - | OK | - | 7933 | `{"screen":[952.2,487.5],"viewAngleDeg":0,"distance":2.014}` |
| 60 | move-click:right (ATTESO ARRESTO: macro a click verso lo spigolo interno) | Hold7 macro | SX | KO | wall-collision | 4152 | `{"status":"blocked","message":"Movimento arrestato al contatto con la parete.","requested":40,"applied":30,"movedMm":304.67,"results":["applied","blocked:wal...` |
| 61 | move-click:left (separo la macro dallo spigolo) | Hold7 macro | SX | OK | - | 847 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 62 | aim | - | - | OK | - | 5070 | `{"screen":[952,487.6],"viewAngleDeg":0.1,"distance":2.6}` |
| 63 | move-click:left (ATTESO ARRESTO: tacca a click verso lo spigolo interno) | Hold2 crimp | DX | KO | wall-collision | 3213 | `{"status":"blocked","message":"Movimento arrestato al contatto con la parete.","requested":35,"applied":22,"movedMm":229.81,"results":["applied","blocked:wal...` |
| 64 | move-drag-arrow:left (drag della freccia sinistra oltre lo spigolo interno (DX→SX)) | Hold2 crimp | - | OK | - | 1254 | `{"status":"committed","message":"Spostamento applicato.","pixels":170,"previewActive":true,"shadowVisible":true,"movedMm":510.63}` |
| 65 | move-drag-free (drag libero di ritorno su DX vicino allo spigolo) | Hold2 crimp | DX | OK | - | 1458 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":3.8,"movedMm":534.65,"positionErrorMm":0.3,"normalErrorDeg":0}` |
| 66 | aim | - | - | OK | - | 2514 | `{"screen":[949.1,488],"viewAngleDeg":0.2,"distance":2.6}` |
| 67 | move-drag-free (drag libero attraverso lo spigolo DX→SX) | Hold2 crimp | SX | OK | - | 1437 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2.7,"movedMm":955.08,"positionErrorMm":0.3,"normalErrorDeg":0}` |
| 68 | aim | - | - | OK | - | 7440 | `{"screen":[952,488.2],"viewAngleDeg":0.1,"distance":1.693}` |
| 69 | move-drag-free (drag libero parete→tetto) | Hold9 rail | TETTO | OK | - | 1941 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":4.5,"movedMm":398.74,"positionErrorMm":0.4,"normalErrorDeg":0}` |
| 70 | aim | - | - | OK | - | 11591 | `{"screen":[952.5,487.6],"viewAngleDeg":0,"distance":2.4}` |
| 71 | move-drag-free (drag libero pannello→volume) | Hold8 blob | VSOTTO/2 | OK | - | 1420 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":3.1,"movedMm":767.5,"positionErrorMm":0.7,"normalErrorDeg":0}` |
| 72 | aim | - | - | OK | - | 3777 | `{"screen":[951.1,487.8],"viewAngleDeg":0.1,"distance":2.001}` |
| 73 | move-drag-free (ATTESO RIFIUTO: piede trascinato sopra Hold1) | Hold14 foot | DX | KO | hold-collision | 1418 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"grabOffsetPx":1.2,"movedMm":0,"positionErr...` |
| 74 | focus | Hold16 jug | - | OK | - | 7820 | `{"screen":[952,485],"viewAngleDeg":6.4,"distance":1.4}` |
| 75 | rotate-click:counterclockwise | Hold16 jug | TETTO | OK | - | 3118 | `{"status":"applied","requested":15,"applied":15,"twistDeltaDeg":15}` |
| 76 | move-click:up (ATTESO ARRESTO: maniglia sul tetto a click contro la piramide VTETTO) | Hold16 jug | TETTO | KO | wall-collision | 533 | `{"status":"blocked","message":"Movimento arrestato al contatto con la parete.","requested":4,"applied":0,"movedMm":8.34,"results":["blocked:wall-collision"],...` |
| 77 | move-click:down (tetto: click in direzione libera) | Hold16 jug | TETTO | OK | - | 1189 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 78 | focus | Hold20 jug | - | OK | - | 13302 | `{"screen":[952,487.8],"viewAngleDeg":6.5,"distance":1.398}` |
| 79 | rotate-drag | Hold20 jug | TETTO | OK | - | 2778 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-90,"previewDeg":90,"twistDeltaDeg":90}` |
| 80 | move-drag-arrow:left | Hold20 jug | TETTO | OK | - | 1485 | `{"status":"committed","message":"Spostamento applicato.","pixels":60,"previewActive":true,"shadowVisible":true,"movedMm":78.03}` |
| 81 | rotate-click:clockwise (corno sul tetto) | Hold11 horn | TETTO | OK | - | 3495 | `{"status":"applied","requested":20,"applied":20,"twistDeltaDeg":-20}` |
| 82 | focus | Hold1 jug | - | OK | - | 9803 | `{"screen":[950.2,488.6],"viewAngleDeg":0.2,"distance":0.601}` |
| 83 | orbit | - | - | OK | - | 863 | `{"camera":[1.038,0.985,0.98]}` |
| 84 | focus | Hold3 sloper | - | OK | - | 7941 | `{"screen":[951.6,487.7],"viewAngleDeg":0.1,"distance":0.6}` |
| 85 | orbit | - | - | OK | - | 833 | `{"camera":[0.128,1.386,0.935]}` |
| 86 | focus | Hold16 jug | - | OK | - | 20454 | `{"screen":[952,489.4],"viewAngleDeg":6.6,"distance":0.587}` |
| 87 | orbit | - | - | OK | - | 1088 | `{"camera":[0.193,2.549,1.273]}` |
| 88 | focus | Hold11 horn | - | OK | - | 12582 | `{"screen":[952,488.4],"viewAngleDeg":6.5,"distance":0.6}` |
| 89 | orbit | - | - | OK | - | 707 | `{"camera":[0.561,2.605,2.035]}` |
| 90 | focus | Hold10 flat | - | OK | - | 8839 | `{"screen":[953.2,487.7],"viewAngleDeg":0,"distance":0.599}` |
| 91 | orbit | - | - | OK | - | 941 | `{"camera":[0.596,2.829,1.624]}` |
| 92 | focus | Hold12 dual | - | OK | - | 78053 | `{"screen":[972.2,469],"viewAngleDeg":1.4,"distance":0.523}` |
| 93 | orbit | - | - | OK | - | 567 | `{"camera":[-0.214,2.942,0.364]}` |
| 94 | focus | Hold17 crimp | - | OK | - | 21244 | `{"screen":[952,490.8],"viewAngleDeg":0.2,"distance":0.608}` |
| 95 | orbit | - | - | OK | - | 609 | `{"camera":[0.561,1.835,1.369]}` |
| 96 | aim | - | - | OK | - | 11001 | `{"screen":[952,487.1],"viewAngleDeg":0.1,"distance":2.994}` |
| 97 | select | Hold6 foot | - | OK | - | 173 | `{"attempt":0}` |
| 98 | move-click:up | Hold6 foot | - | OK | - | 399 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 99 | focus | Hold6 foot | - | OK | - | 2459 | `{"screen":[952,491.2],"viewAngleDeg":0.2,"distance":0.504}` |
| 100 | rotate-click:clockwise | Hold6 foot | - | OK | - | 887 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":-5}` |
| 101 | escape | - | - | OK | - | 193 | `{}` |
| 102 | detach (sgancio (tetto → labbro)) | Hold16 jug | - | OK | - | 19514 | `{"status":"applied","message":"Presa sganciata."}` |
| 103 | aim | - | - | OK | - | 3849 | `{"screen":[952,487.4],"viewAngleDeg":0.1,"distance":4.2}` |
| 104 | attach (riaggancio (tetto → labbro)) | Hold16 jug | LABBRO | OK | - | 4582 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9276,2.9695,1.5394],"faceId":"LABBRO","viewAngleDeg":0.1,"cameraDistance":1.802,"shadowVisib...` |
| 105 | detach (sgancio (diedro basso → DX vicino allo spigolo)) | Hold2 crimp | - | OK | - | 6359 | `{"status":"applied","message":"Presa sganciata."}` |
| 106 | aim | - | - | OK | - | 4020 | `{"screen":[952,487.5],"viewAngleDeg":0.1,"distance":3.968}` |
| 107 | attach (riaggancio (diedro basso → DX vicino allo spigolo)) | Hold2 crimp | DX | OK | - | 3515 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4724,1.3075,0.2554],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.8,"shadowVisible":tr...` |
| 108 | remove | Hold19 foot | - | OK | - | 11514 | `{"feedback":"Hold19 riportata nel catalogo."}` |
| 109 | use (ATTESO RIFIUTO: secondo esemplare dello stesso modello gia in scena) | Hold1 jug | - | KO | not-in-catalog | 36 | `{"feedback":"Hold19 riportata nel catalogo."}` |
| 110 | use | Hold19 foot | - | OK | - | 468 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.5447,0.466,1.6836],"inView":true,"menuVisible":true,"cameraToHoldM":1.5}` |
| 111 | menu:Aggancia | - | - | OK | - | 157 | `{"mode":"attach-targeting"}` |
| 112 | escape (Escape durante il targeting di aggancio) | - | - | OK | - | 180 | `{}` |
| 113 | attach (piede riusato dopo Rimuovi) | Hold19 foot | DX | OK | - | 4084 | `{"status":"applied","message":"Presa agganciata.","requested":[1.4659,0.3123,1.1779],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.6,"shadowVisible":tr...` |
| 114 | focus | Hold1 jug | - | OK | - | 5800 | `{"screen":[951.7,487.8],"viewAngleDeg":0.1,"distance":1.5}` |
| 115 | escape-mid-drag (Escape a meta drag: posa invariata attesa) | Hold1 jug | DX | OK | - | 1701 | `{"previewDuring":true,"movedMm":0,"modeAfterEscape":"idle","mode":"idle","selected":null,"orbitControlsEnabled":true,"previewObjects":0}` |
| 116 | details | Hold7 macro | - | OK | - | 7861 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screen...` |
| 117 | details | Hold12 dual | - | KO | select-failed | 11558 | `{"selected":null}` |
| 118 | details | Hold6 foot | - | OK | - | 8151 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screen...` |
| 119 | escape | - | - | OK | - | 160 | `{}` |
| 120 | aim | - | - | OK | - | 4564 | `{"screen":[951.9,487.5],"viewAngleDeg":0.1,"distance":3.5}` |
| 121 | orbit | - | - | OK | - | 790 | `{"camera":[2.563,1.249,2.771]}` |
| 122 | orbit | - | - | OK | - | 816 | `{"camera":[-2.555,1.249,2.101]}` |
| 123 | zoom | - | - | OK | - | 425 | `{"camera":[-1.495,1.25,1.357]}` |
| 124 | zoom | - | - | OK | - | 394 | `{"camera":[-2.555,1.249,2.101]}` |
| 125 | aim | - | - | OK | - | 9612 | `{"screen":[952,488.3],"viewAngleDeg":0.1,"distance":2.196}` |
| 126 | aim | - | - | OK | - | 4626 | `{"screen":[952.1,487.4],"viewAngleDeg":0,"distance":4.598}` |
| 127 | generate-image (export frontale nel diedro) | - | - | OK | - | 1832 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screenshots\...` |
| 128 | aim | - | - | OK | - | 10123 | `{"screen":[952,487.8],"viewAngleDeg":0,"distance":2.699}` |
| 129 | generate-image (export dal basso verso il tetto) | - | - | OK | - | 977 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screenshots\...` |

## Errori console / rete

Nessuno.

## Screenshot

- [screenshots/01-parete-caricata.png](screenshots/01-parete-caricata.png) — Parete appena caricata (inquadratura iniziale dell'app)
- [screenshots/02-insieme-vuota.png](screenshots/02-insieme-vuota.png) — Vista d'insieme del diedro vuoto
- [screenshots/03-A-piede-sx.png](screenshots/03-A-piede-sx.png) — Hold6 (foot) su SX: agganciata
- [screenshots/04-A-jug-dx.png](screenshots/04-A-jug-dx.png) — Hold1 (jug) su DX: agganciata
- [screenshots/05-A-svaso-volume-spigolo.png](screenshots/05-A-svaso-volume-spigolo.png) — Hold3 (sloper) su VSPIG/1: agganciata
- [screenshots/06-A-listello-sotto-tetto.png](screenshots/06-A-listello-sotto-tetto.png) — Hold9 (rail) su DX: agganciata
- [screenshots/07-A-jug-tetto.png](screenshots/07-A-jug-tetto.png) — Hold16 (jug) su TETTO: agganciata
- [screenshots/08-via-A.png](screenshots/08-via-A.png) — Via A completa (opposizione nel diedro)
- [screenshots/09-B-tacca-rovescio-prisma.png](screenshots/09-B-tacca-rovescio-prisma.png) — Hold17 (crimp) su VSOTTO/1: agganciata
- [screenshots/10-rifiuto-sovrapposizione.png](screenshots/10-rifiuto-sovrapposizione.png) — Hold18 sullo stesso punto di Hold1: rifiuto hold-collision (shadow rossa attesa)
- [screenshots/11-B-svaso-mensola-prisma.png](screenshots/11-B-svaso-mensola-prisma.png) — Hold18 sulla faccia superiore del prisma: ok
- [screenshots/12-B-duotex-volume-tetto.png](screenshots/12-B-duotex-volume-tetto.png) — Hold13 (duotex) su VTETTO/1: agganciata
- [screenshots/13-B-dual-volume-tetto-retro.png](screenshots/13-B-dual-volume-tetto-retro.png) — Hold12 (dual) su VTETTO/3: agganciata
- [screenshots/14-B-corno-tetto.png](screenshots/14-B-corno-tetto.png) — Hold11 (horn) su TETTO: agganciata
- [screenshots/15-B-piatta-labbro.png](screenshots/15-B-piatta-labbro.png) — Hold10 (flat) su LABBRO: agganciata
- [screenshots/16-rifiuto-macro-spigolo.png](screenshots/16-rifiuto-macro-spigolo.png) — Macro a 17 cm dallo spigolo interno: rifiuto wall-collision
- [screenshots/17-macro-sx-alto.png](screenshots/17-macro-sx-alto.png) — Macro su SX a 58 cm dallo spigolo: ok (popup con presa grande)
- [screenshots/18-vie-A-B.png](screenshots/18-vie-A-B.png) — Le due vie dopo la prima stesura
- [screenshots/19-messa-a-punto-pinza.png](screenshots/19-messa-a-punto-pinza.png) — Hold4 (pinza) dopo click, drag e rotazione: maniglie di rotazione visibili
- [screenshots/20-macro-contro-spigolo.png](screenshots/20-macro-contro-spigolo.png) — Macro spinta a click verso lo spigolo interno: arresto contro la faccia destra
- [screenshots/21-tacca-allo-spigolo.png](screenshots/21-tacca-allo-spigolo.png) — Hold2 spinta a click fino allo spigolo interno
- [screenshots/22-drag-freccia-oltre-spigolo.png](screenshots/22-drag-freccia-oltre-spigolo.png) — Hold2 dopo il drag della freccia sinistra oltre lo spigolo interno: finita su VSPIG/2
- [screenshots/23-drag-attraverso-spigolo.png](screenshots/23-drag-attraverso-spigolo.png) — Hold2 trascinata da DX a SX attraverso lo spigolo: ok
- [screenshots/24-drag-parete-tetto.png](screenshots/24-drag-parete-tetto.png) — Hold9 (listello) trascinata da DX al tetto: ok
- [screenshots/25-drag-pannello-volume.png](screenshots/25-drag-pannello-volume.png) — Hold8 (blob) trascinata da DX al fianco del prisma: ok
- [screenshots/26-rifiuto-drag-su-presa.png](screenshots/26-rifiuto-drag-su-presa.png) — Piede trascinato sopra la maniglia: rifiuto hold-collision
- [screenshots/27-tetto-ruota-click.png](screenshots/27-tetto-ruota-click.png) — Hold16 sul tetto dal basso: rotazione e spostamento a click
- [screenshots/28-tetto-ruota-drag.png](screenshots/28-tetto-ruota-drag.png) — Hold20 sul tetto dopo rotazione con drag
- [screenshots/29-fronte-Hold1.png](screenshots/29-fronte-Hold1.png) — Hold1 (jug) di fronte da 0.6 m
- [screenshots/30-profilo-Hold1.png](screenshots/30-profilo-Hold1.png) — Hold1 (jug) di profilo: il retro deve poggiare sulla superficie
- [screenshots/31-fronte-Hold3.png](screenshots/31-fronte-Hold3.png) — Hold3 (sloper) di fronte da 0.6 m
- [screenshots/32-profilo-Hold3.png](screenshots/32-profilo-Hold3.png) — Hold3 (sloper) di profilo: il retro deve poggiare sulla superficie
- [screenshots/33-fronte-Hold16.png](screenshots/33-fronte-Hold16.png) — Hold16 (jug) di fronte da 0.6 m
- [screenshots/34-profilo-Hold16.png](screenshots/34-profilo-Hold16.png) — Hold16 (jug) di profilo: il retro deve poggiare sulla superficie
- [screenshots/35-fronte-Hold11.png](screenshots/35-fronte-Hold11.png) — Hold11 (horn) di fronte da 0.6 m
- [screenshots/36-profilo-Hold11.png](screenshots/36-profilo-Hold11.png) — Hold11 (horn) di profilo: il retro deve poggiare sulla superficie
- [screenshots/37-fronte-Hold10.png](screenshots/37-fronte-Hold10.png) — Hold10 (flat) di fronte da 0.6 m
- [screenshots/38-profilo-Hold10.png](screenshots/38-profilo-Hold10.png) — Hold10 (flat) di profilo: il retro deve poggiare sulla superficie
- [screenshots/39-fronte-Hold12.png](screenshots/39-fronte-Hold12.png) — Hold12 (dual) di fronte da 0.6 m
- [screenshots/40-profilo-Hold12.png](screenshots/40-profilo-Hold12.png) — Hold12 (dual) di profilo: il retro deve poggiare sulla superficie
- [screenshots/41-fronte-Hold17.png](screenshots/41-fronte-Hold17.png) — Hold17 (crimp) di fronte da 0.6 m
- [screenshots/42-profilo-Hold17.png](screenshots/42-profilo-Hold17.png) — Hold17 (crimp) di profilo: il retro deve poggiare sulla superficie
- [screenshots/43-piede-lontano-popup.png](screenshots/43-piede-lontano-popup.png) — Piede Hold6 selezionato da 3 m: popup
- [screenshots/44-piede-lontano-frecce.png](screenshots/44-piede-lontano-frecce.png) — Piede Hold6 in Sposta da 3 m: frecce
- [screenshots/45-piede-vicino-ruota.png](screenshots/45-piede-vicino-ruota.png) — Piede Hold6 in Ruota da 0.5 m
- [screenshots/46-sganciata-Hold16.png](screenshots/46-sganciata-Hold16.png) — Hold16 sganciata (tetto → labbro): posizione della presa libera
- [screenshots/47-riagganciata-Hold16.png](screenshots/47-riagganciata-Hold16.png) — Hold16 riagganciata su LABBRO: ok
- [screenshots/48-sganciata-Hold2.png](screenshots/48-sganciata-Hold2.png) — Hold2 sganciata (diedro basso → DX vicino allo spigolo): posizione della presa libera
- [screenshots/49-riagganciata-Hold2.png](screenshots/49-riagganciata-Hold2.png) — Hold2 riagganciata su DX: ok
- [screenshots/50-catalogo-senza-doppioni.png](screenshots/50-catalogo-senza-doppioni.png) — Catalogo: le prese in scena non sono piu disponibili (un solo esemplare per modello)
- [screenshots/51-escape-a-meta-drag.png](screenshots/51-escape-a-meta-drag.png) — Drag della freccia in corso (shadow gialla) un attimo prima di Escape
- [screenshots/54-camera-faccia-sx.png](screenshots/54-camera-faccia-sx.png) — Orbita di 45 gradi: faccia sinistra di fronte
- [screenshots/55-camera-faccia-dx.png](screenshots/55-camera-faccia-dx.png) — Orbita opposta: faccia destra di fronte
- [screenshots/56-camera-zoom-dentro.png](screenshots/56-camera-zoom-dentro.png) — Zoom al massimo dentro il diedro
- [screenshots/57-camera-tetto-dal-basso.png](screenshots/57-camera-tetto-dal-basso.png) — Tetto visto dal basso
- [screenshots/58-insieme-finale.png](screenshots/58-insieme-finale.png) — Vista d'insieme finale (prima dell'export frontale)
- [screenshots/guida-frontale.jpg](screenshots/guida-frontale.jpg) — JPG esportato: frontale nel diedro
- [screenshots/guida-tetto.jpg](screenshots/guida-tetto.jpg) — JPG esportato: dal basso verso il tetto

## Esito dopo le correzioni (2026-12-09)

Riesecuzione di `scenario.mjs` contro l'app con le correzioni `DEC-030`/`DEC-031` (backend `api-publish-2`). Due esecuzioni complete; quella di riferimento (`REPORT.md`, `results.json`, `screenshots/`) è la seconda. Lo storico è in `results-prima.json`, `REPORT-prima.md`, `screenshots-prima/`.

### Numeri prima/dopo

| | Prima | Dopo (esec. 1) | Dopo (esec. 2, riferimento) |
|---|---|---|---|
| Azioni | 129 | 129 | 129 |
| Riuscite | 121 | 120 | 120 |
| Esiti KO | 8 | 9 | 9 |
| Rifiuti per motivo | path-unresolved 3, hold-collision 3, wall-collision 1, not-in-catalog 1 | wall-collision 4, hold-collision 3, not-in-catalog 1, select-failed 1 | uguale all'esec. 1 |
| Errori console/rete | 0 | 0 | 0 |
| Durata totale | 656 s | 763 s | 691 s |
| `Utilizza` riusciti con presa in vista e popup visibile | non misurato | 21/21 | 21/21 |

Su questa parete la ricerca della presa non era misurata come azione separata: la faceva il kit dentro `select`/`clickMenu`. Il tempo totale è salito di 35 s, per lo più in `attach` (253 s contro 187 s per 26 agganci). Il motivo non è stato isolato.

### Difetti della prima analisi

| Id | Difetto | Stato | Evidenza (esecuzione 2) |
|---|---|---|---|
| D1 | Arresto a click contro l'altra faccia o un volume riportato come `path-unresolved` | **RISOLTO** | 3 casi su 3 ora `wall-collision`, "Movimento arrestato al contatto con la parete.", `blocker: wall`, penetrazione 5 mm: macro verso lo spigolo 30/40 passi (si ferma a 0,271 m); tacca 22/35; maniglia sul tetto contro la piramide 0/4. |
| D2 | Orientamento sulle facce rivolte in basso (VTETTO/3 a 132°, VTETTO/1 a 10°, rovescio e mensola del prisma a 17–20°) | **RISOLTO** | All'aggancio "alto" a 0° dalla salita lungo la superficie su VTETTO/3 (Hold12), VTETTO/1 (Hold13), VSOTTO/1 (Hold17), VSOTTO/0 (Hold18), VSPIG/0 e VSPIG/1. Sul tetto quasi orizzontale l'alto punta a +Z (verso il labbro): 5,6° dal riferimento dello scenario, che è la bisettrice del diedro e non +Z. Visivo: `13-B-dual-volume-tetto-retro` (i due corpi dritti sulla faccia rovescia). |
| D3 | La freccia "su" copre `Sgancia` | **RISOLTO** | Misura DOM aggiunta: macro Hold7 in Sposta da 2 m e piede Hold6 in Sposta da 3 m, sovrapposizioni "nessuna", nulla fuori dal canvas (`20-macro-contro-spigolo`, `44-piede-lontano-frecce`). |
| D4 | Il drag della freccia non resta sulla superficie di partenza | **NON RISOLTO** (non affrontato) | Come prima: 170 px a sinistra, 511 mm di spostamento, la presa finisce su VSPIG/2 ruotata di 23,4°. |
| D5 | Orientamento dopo un drag diverso da quello dopo un aggancio | **LIMITE** invariato (per progetto: il drag trasporta l'orientamento) | Listello trascinato DX→TETTO: twist 42,3°, 36,7° dal riferimento; DX→SX 5,3°; DX→VSOTTO/2 2,9°. |
| — | Zoom verso l'interno del diedro "fermo a 2,2 m" | **NON MISURATO** dallo scenario | `zoom(-900)` dà ancora 2,207 m camera-target, ma la stessa rotella dà lo stesso valore prima e dopo: lo scenario non porta la camera al limite. Il limite di 0,05 m è misurato sulla parete 1 (0,050 m). |
| — | Prese di 2–4 cm poco visibili nel JPG | **LIMITE NOTO NON AFFRONTATO** | `guida-frontale.jpg`, `guida-tetto.jpg`: piedi di pochi pixel. |

### Nuovo KO: `details` di Hold12 → `select-failed` (#117)

In entrambe le esecuzioni il kit non riesce a selezionare la presa a due corpi Hold12 sulla faccia rovescia VTETTO/3 al momento di `Dettagli` (prima riusciva).

Una sonda breve (stack isolato, solo Hold12 agganciata su VTETTO/3) mostra che la presa **è selezionabile**. Inquadrata da 0,9 m, 9 punti di click su 27 attorno al contatto la selezionano; da 1,5 m, 12 su 27. `selectHold` del kit riesce al primo tentativo in entrambi i casi.

Probabile spiegazione, non dimostrata: con lo spawn nel campo visivo il punto di presa che l'app calcola alla nascita (`pickPointLocal`, `wallScene.ts:1605`) cade su un lato della presa che dopo l'aggancio sulla faccia rovescia resta coperto dalla piramide. Prima il click passava attraverso la parete, ora non più (correzione 3). Il resto viene dalla camera in cui si trova lo scenario in quel momento. **Non è stato riprodotto un difetto dell'app.**

### Verifica visiva

- `13-B-dual-volume-tetto-retro`: Hold12 dritta e appoggiata sulla faccia rovescia della piramide del tetto.
- `guida-tetto.jpg`: tetto dal basso leggibile, prese appoggiate e orientate verso il labbro, nessun overlay.

### Modifiche allo scenario

- Misura DOM delle sovrapposizioni maniglie/popup (`overlayProbe`), chiamata in due punti.
- Testo della nota sullo zoom aggiornato al nuovo minimo.


## Analisi originale (prima delle correzioni, storico)

(Sezione scritta a mano dopo aver guardato gli screenshot; `scenario.mjs` la riaccoda a `REPORT.md` a ogni esecuzione.)

### Riaprire la parete a mano

```powershell
cd C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls
$env:TRS_API_DIR = 'C:\Users\FCurati\AppData\Local\Temp\claude\s\369929955427\scratchpad\api-publish-2'
node .\kit\stack.mjs .\wall-3-diedro-tetto --frontend 5193 --backend 5093
# poi aprire http://127.0.0.1:5193   (Ctrl+C per fermare)
# rieseguire lo scenario:  node .\wall-3-diedro-tetto\scenario.mjs
```

### Parete

Definita in `wall-def.mjs` con soli `panels` a vertici espliciti (giunzioni esatte), ingombro 3,31 x 3,32 x 1,57 m, 16 facce, 53 triangoli:

- `SX` faccia sinistra del diedro: larga 2,40 m, alta 2,63 m, strapiombo 3,4 gradi.
- `DX` faccia destra: larga 1,90 m, alta 2,51 m, strapiombo 2,9 gradi. Angolo interno fra le due facce 100,1 gradi; lo spigolo interno avanza di 18 cm in 2,5 m.
- `TETTO` triangolare fra le due facce: strapiombo 85 gradi (sale di 5 gradi verso l'esterno), profondita massima circa 1,4 m, quota 2,5-2,6 m.
- `LABBRO` fascia verticale finale 3,31 x 0,70 m.
- Volumi: `VSPIG` piramide 0,8 x 0,9 x 0,3 m su SX a ~13 cm dallo spigolo interno; `VSOTTO` prisma 0,9 x 0,6 x 0,28 m su DX sotto il margine del tetto (mensola sopra, rovescio sotto, due testate triangolari); `VTETTO` piramide 0,6 x 0,6 x 0,22 m appesa al tetto.

Fonti per le proporzioni (2 ricerche web, nessuna con quote normative; i valori sono quindi una scelta plausibile, non una misura):
- tetto "quasi orizzontale" come angolo piu ripido di una sala: https://boulderingproject.com/blog/bouldering-walls-explained/
- profondita del tetto di circa 4 ft (1,2 m) riportata da un costruttore di home wall: https://www.mountainproject.com/forum/message/106901819
- volumi come grandi prismi/piramidi avvitati al pannello come una presa: https://blog.movementgyms.com/volumes-the-new-dimensions-of-indoor-climbing

### Sonda "simmetrico" (ipotesi NON confermata)

L'agente precedente sospettava che un diedro perfettamente simmetrico (spigolo interno esattamente sul centro X del bounding box) facesse fallire l'avvio, perche l'app cerca il "punto frontale" con un raggio lungo -Z dal centro (`wallScene.ts:1852-1865`) e il raggio cade sullo spigolo condiviso dai due pannelli. Rieseguita la sonda (diedro 50/50, facce da 2,10 m, senza volumi): avvio riuscito in 2,3 s, `wallFrontReference = [0, 1.659, 0.119]` (cioe esattamente sullo spigolo interno), nessun errore console. **Non e un difetto.** Sonda e cartella rimosse.

### Esito dell'esecuzione

Tre esecuzioni complete (126, 129 e 129 azioni; l'ultima dura 10 min 56 s). Le prime due hanno fatto emergere solo errori di scenario (tipo b), corretti:
- due mire "tetto dal basso" fallivano con `target-occluded` perche il centro del tetto e coperto dalla piramide `VTETTO`: ora si mira un punto 30 cm sotto il tetto;
- il drag pannello->volume finiva su `VSOTTO/1` a 136 mm dal bersaglio: la presa era fuori inquadratura, il kit (`select`) ha re-inquadrato da solo e il bersaglio sulla testata `VSOTTO/2` e finito di taglio. Ora la vista contiene presa e bersaglio: errore di posizione 0 mm.

Nell'ultima esecuzione tutti gli esiti KO sono rifiuti attesi; 0 errori console/rete; collider 20/20 `Ready` (nessun `colliderFailureReason`).

| Rifiuto | Dove | Classificazione |
|---|---|---|
| `hold-collision` x2 (aggancio) | svaso Hold18 sopra e a 8 cm dalla maniglia Hold1, penetrazione 63 mm, shadow rossa | (a) corretto |
| `wall-collision` (aggancio) | macro Hold7 a 17 cm dallo spigolo interno, penetrazione 38 mm nell'altra faccia | (a) corretto |
| `hold-collision` (drag libero) | piede Hold14 rilasciato sopra Hold1, ritorno al punto di partenza con scarto 0,00 mm | (a) corretto |
| `path-unresolved` x3 (click freccia) | macro verso lo spigolo (30 passi su 40, si ferma a 27 cm), tacca verso lo spigolo (23 su 35), maniglia sul tetto contro la piramide (0 su 4, avanza 8 mm) | arresto corretto, **motivo/messaggio sbagliati: difetto D1** |
| `not-in-catalog` | secondo `Utilizza` di Hold1 gia in scena | (a) scelta confermata (una istanza per modello) |

### Difetti e limiti dell'applicazione (tipo c)

**D1 - Media. L'arresto a click contro l'altra faccia del diedro o contro un volume viene comunicato come "impossibile verificare un tratto del percorso".**
- Repro minimo: agganciare una presa su `DX` a ~30 cm dallo spigolo interno, `Sposta`, cliccare la freccia verso lo spigolo finche si ferma. Stesso esito con la macro su `SX` e con una maniglia sul tetto accanto alla piramide.
- Evidenza: 3 casi su 3. `lastActionResult = { status: 'blocked', reason: 'path-unresolved', message: 'Movimento arrestato: impossibile verificare un tratto del percorso.' }`, `lastPoseDiagnostic = { blocker: null, penetrationMm: 5, toleranceMm: 5, uncertain: false }`. Screenshot `20-macro-contro-spigolo`, `21-tacca-allo-spigolo`, `27-tetto-ruota-click`.
- La presa si ferma nel punto giusto (penetrazione pari alla tolleranza parete di 5 mm): e sbagliato solo cio che l'app dice. Il tracciatore legge un messaggio da errore interno invece di "contatto con la parete", mentre lo stesso ostacolo in aggancio dice correttamente "Collisione con la parete".
- Causa probabile: `physicsWorld.ts:376-377`, la bisezione termina esattamente sul bordo della tolleranza e restituisce `unresolved: contact.margin >= -CONTACT_NUMERICAL_EPSILON`, vero proprio nel caso normale di contatto al limite; `wallScene.ts:1446` trasforma poi `unresolved` (o `blocker` nullo) in `path-unresolved`. Non verificato con un test unitario.

**D2 - Media. Sulle superfici rivolte verso il basso il "sopra" della presa dipende dall'orientamento della faccia rispetto all'asse Z del mondo, non dalla superficie.**
- Repro: agganciare due prese sulle facce opposte della piramide del tetto: `VTETTO/1` (rivolta al labbro) e `VTETTO/3` (rivolta allo spigolo interno).
- Evidenza (nota "Orientamento" del report): su `VTETTO/1` il +Y della presa sta a 10 gradi dalla direzione "in salita lungo la faccia"; su `VTETTO/3` a 132 gradi, cioe la presa nasce quasi capovolta. Sul tetto il "sopra" punta sempre verso +Z (verso il labbro), sulle due facce del diedro entro 1-2 gradi dalla verticale (coerente), sul rovescio e sulla mensola del prisma a 17-20 gradi.
- Causa: `snapMath.ts:48-53` (`orientationFromNormal`) usa `setFromUnitVectors(+Z, normale)`, la rotazione minima da +Z: non esiste un riferimento "alto" proiettato sulla superficie, quindi su normali con componente Z negativa o quasi verticali il risultato ruota liberamente.
- Effetto pratico: su tetti e volumi il tracciatore deve quasi sempre ruotare dopo l'aggancio; a click servono 1 grado per click (`holdCommands.ts:11`), quindi per 90-180 gradi resta solo il drag di rotazione (funziona, anche sul tetto: -90 gradi applicati esatti).

**D3 - Bassa/Media. La freccia "su" di `Sposta` copre il pulsante `Sgancia` del popup.**
- Repro: selezionare qualsiasi presa agganciata e premere `Sposta`.
- Evidenza: screenshot `20-macro-contro-spigolo`, `22-drag-freccia-oltre-spigolo`, `25-drag-pannello-volume`, `27-tetto-ruota-click`, `44-piede-lontano-frecce`: il cerchio della freccia sta sopra `Sgancia` con prese piccole, medie e col macro.
- Causa: il popup e posizionato a `top - altezza - 8 px` sopra il riquadro della presa (`holdOverlay.ts:129`), la freccia "su" a `-(mezza altezza) - 2.5rem` (`style.css:56`), cioe nella stessa fascia verticale e centrata come il popup.
- Rischio: click sulla freccia che cade su `Sgancia` o viceversa; `Sgancia` resta raggiungibile solo sui bordi.

**D4 - Bassa (limite). Il drag della freccia non resta sulla superficie di partenza.**
- Repro: tacca su `DX` vicino allo spigolo, `Sposta`, trascinare la freccia sinistra di 170 px oltre lo spigolo.
- Evidenza: `committed`, la presa si sposta di 511 mm e finisce sulla faccia superiore della piramide `VSPIG` (normale [0.495, 0.504, 0.707]), ruotata di 25 gradi rispetto all'alto; il click sulla stessa freccia invece si ferma allo spigolo.
- Causa: `wallScene.ts:1130-1138`, il drag della freccia proietta il puntatore sull'asse dello schermo e lancia un raggio dalla camera: atterra sulla prima superficie sotto il cursore. Il click (`wallScene.ts:1013`) rifiuta invece ogni cambio di inclinazione oltre 5 gradi. Due gesti sulla stessa maniglia con regole diverse. Utile per cambiare faccia, ma il tracciatore non lo puo prevedere; l'esito si vede solo dalla shadow gialla.

**D5 - Bassa (limite). Una presa trascinata su un'altra faccia arriva con un orientamento diverso da una presa agganciata li direttamente.**
- Evidenza: listello Hold9 trascinato da `DX` al tetto: twist 40,6 gradi, 35 gradi dal "verso il labbro"; una maniglia agganciata sullo stesso tetto: 5 gradi. Attraverso lo spigolo interno lo scarto e piccolo (3 gradi).
- Causa: `wallScene.ts:1145` trasporta l'orientamento con la rotazione minima fra le due normali (il listello resta parallelo allo spigolo di giunzione, comportamento geometricamente sensato), mentre l'aggancio riparte da `orientationFromNormal`. Non e un errore, ma il valore di twist non e confrontabile fra prese.

### Cosa funziona bene

- Appoggio: in tutti i 27 rilievi il retro della presa coincide con la normale della superficie (scarto massimo 0,01 gradi) e il contatto sta sul punto richiesto (errore 0 mm nei drag riusciti). Negli screenshot controllati (`30-profilo-Hold1`, `36-profilo-Hold11`, `38-profilo-Hold10`, viste d'insieme e JPG) nessuna presa appare affondata o sospesa: il corno pende dal tetto con la base appoggiata, la presa piatta da 5 mm resta visibile sul labbro. I profili sul tetto presi di taglio sono poco leggibili (vedi Kit), quindi li' il giudizio si basa soprattutto sui valori numerici.
- Collisioni: sovrapposizione fra prese e macro contro l'altra faccia del diedro rifiutate con messaggio chiaro e shadow rossa; dopo la separazione (macro a 58 cm dallo spigolo, svaso sulla mensola del prisma) l'aggancio riesce.
- Drag libero attraverso lo spigolo interno, da parete a tetto e da pannello a testata del volume: tutti applicati al primo tentativo.
- `Sgancia`: la presa libera finisce 50 cm davanti al punto di contatto lungo la normale (`wallScene.ts:970-972`): dal tetto scende a quota 2,05 m, nel diedro resta a quota 0,57 m. In entrambi i casi era visibile senza muovere la camera e il riaggancio e riuscito (tetto -> labbro, diedro -> DX).
- `Escape` durante il targeting lascia la presa libera in scena; `Escape` a meta drag della freccia: posa invariata (0 mm), modalita `idle`, orbita riattivata.
- `Rimuovi` e riuso, `Dettagli` (macro, presa a due corpi, piede), export.
- JPG: 2560 x 1630, senza popup ne maniglie, leggibili sia frontale sia dal basso; il tetto dal basso mostra bene piramide, corno, listello e labbro.

### Usabilita dal punto di vista del tracciatore

- Piedi da 3 cm: a 3 m sono un punto di 4-5 px (`43`, `44`); selezione e frecce funzionano perche le maniglie hanno dimensione fissa, ma la presa sparisce fra le quattro frecce e nel JPG d'insieme i piedi sono quasi invisibili.
- Col macro le frecce stanno a 40 cm l'una dall'altra sullo schermo, comunque utilizzabili.
- Passo di 1 cm e 1 grado per click: preciso ma lento; per avvicinare una presa di 30 cm servono 30 click.
- Lo zoom verso l'interno del diedro si ferma a 2,2 m dal target quando il target dell'orbita e rimasto lontano: per lavorare da vicino nell'angolo bisogna prima spostare il target (pan), cosa non evidente.
- Guardare il tetto dal basso richiede di portare la camera quasi sotto il pavimento; funziona, ma la vista iniziale dell'app mostra il tetto solo di scorcio.
- Le anteprime grandi nel catalogo (macro, piatta, corno) escono dal riquadro della card (`13`).

### Kit

- `user-sim.mjs` `select()` (righe 304-307): se la presa non e inquadrata sposta la camera di propria iniziativa, e l'azione successiva (`moveDragFree` verso un punto mondo) usa la nuova vista senza controllare che il bersaglio sia visibile o coperto. Aggirato nello scenario inquadrando presa e bersaglio insieme. Sarebbe utile che `moveDragFree` restituisse `target-occluded` come fa `attachAt`.
- `face.at(0.5, 0.5)` di un pannello puo cadere sotto un volume: `aimAt` risponde `target-occluded` (corretto), ma non c'e un modo diretto per chiedere "un punto libero della faccia".
- `orbit(0, polare)` per i profili delle prese sul tetto porta la camera dentro il volume vicino (`34-profilo-Hold16`): vista inutilizzabile, non e un problema dell'app.
