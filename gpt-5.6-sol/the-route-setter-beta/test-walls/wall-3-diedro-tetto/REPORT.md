# Report scenario: wall-3-diedro-tetto

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-3-diedro-tetto`
- Eseguito: 2026-12-09T14:09:20.886Z → 2026-12-09T14:20:16.552Z
- Azioni: 121/129 riuscite; errori console/rete: 0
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
| move-click | 5/8 (63%) | path-unresolved×3 |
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
| details | 3/3 (100%) | - |
| zoom | 2/2 (100%) | - |
| generate-image | 2/2 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 14/15 (93%) | hold-collision×1 |
| jug | 13/15 (87%) | path-unresolved×1, not-in-catalog×1 |
| pinch | 8/8 (100%) | - |
| sloper | 4/6 (67%) | hold-collision×2 |
| crimp | 9/10 (90%) | path-unresolved×1 |
| pocket | 2/2 (100%) | - |
| rail | 3/3 (100%) | - |
| blob | 3/3 (100%) | - |
| duotex | 2/2 (100%) | - |
| dual | 3/3 (100%) | - |
| horn | 3/3 (100%) | - |
| flat | 2/2 (100%) | - |
| macro | 4/6 (67%) | wall-collision×1, path-unresolved×1 |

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
| panel SX | 6/8 (75%) | wall-collision×1, path-unresolved×1 |
| panel DX | 10/14 (71%) | hold-collision×3, path-unresolved×1 |
| volume-face VSPIG | 2/2 (100%) | - |
| panel TETTO | 9/10 (90%) | path-unresolved×1 |
| volume-face VSOTTO | 3/3 (100%) | - |
| volume-face VTETTO | 2/2 (100%) | - |
| panel LABBRO | 2/2 (100%) | - |

### Motivi di rifiuto

| Motivo | Successi | Motivi di rifiuto |
|---|---|---|
| hold-collision | 0/3 (0%) | hold-collision×3 |
| wall-collision | 0/1 (0%) | wall-collision×1 |
| path-unresolved | 0/3 (0%) | path-unresolved×3 |
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |

## Note

- Parete: 16 facce; SX tilt 3.4 gradi (2.40 m), DX tilt 2.89 gradi (1.90 m), TETTO tilt 85 gradi, LABBRO tilt 0; angolo interno 100.1 gradi; avvisi kit: nessuno
- Avvio stack (backend + Vite + collider): 3763 ms. Collider Ready 20/20.
- Punto frontale app: 0,1.66,0.379; centro parete 0,1.66,0.783; tolleranze mm {"wall":5,"holds":1}; triangoli TriMesh 53.
- Sovrapposizione Hold18 sopra Hold1: hold-collision {"last":{"status":"invalid-target","message":"Collisione con un'altra presa.","reason":"hold-collision"},"pose":{"blocker":"hold","penetrationMm":63.26,"toleranceMm":1,"uncertain":false}}
- Hold18 a 8 cm da Hold1: hold-collision {"blocker":"hold","penetrationMm":63.26,"toleranceMm":1,"uncertain":false}
- Macro Hold7 a 17 cm dallo spigolo interno (SX 0.93,0.83): wall-collision {"last":{"status":"invalid-target","message":"Collisione con la parete.","reason":"wall-collision"},"pose":{"blocker":"wall","penetrationMm":38.03,"toleranceMm":5,"uncertain":false}}
- Macro a click verso lo spigolo: applicati 30/40 passi, motivo path-unresolved, distanza finale contatto-spigolo 0.271 m; {"last":{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","reason":"path-unresolved"},"pose":{"blocker":null,"penetrationMm":5,"toleranceMm":5,"uncertain":false}}
- Tacca Hold2 a click verso lo spigolo: applicati 23/35, motivo path-unresolved; {"last":{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","reason":"path-unresolved"},"pose":{"blocker":null,"penetrationMm":5,"toleranceMm":5,"uncertain":false}}
- Drag freccia Hold2 oltre lo spigolo: ok; normale prima -0.706,-0.05,0.706 dopo 0.495,0.504,0.707 => faccia di arrivo VSPIG/2 (ha cambiato superficie); spostamento 511 mm; {"status":"committed","message":"Spostamento applicato.","pixels":170,"previewActive":true,"shadowVisible":true,"movedMm":510.79}
- Drag Hold2 DX→SX: ok {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":955.1,"positionErrorMm":0,"normalErrorDeg":0}
- Drag Hold9 DX→TETTO: ok {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":399.02,"positionErrorMm":0,"normalErrorDeg":0}
- Drag Hold8 DX→VSOTTO/2: ok {"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":768.23,"positionErrorMm":0,"normalErrorDeg":0}
- Drag Hold14 sopra Hold1: hold-collision; rollback 0.00 mm dal punto iniziale; {"last":{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","reason":"hold-collision"},"pose":{"blocker":"hold","penetrationMm":11.02,"toleranceMm":1,"uncertain":false}}
- Hold16 sul tetto a click verso la piramide: applicati 0/4, motivo path-unresolved, messaggio "Movimento arrestato: impossibile verificare un tratto del percorso."; {"last":{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","reason":"path-unresolved"},"pose":{"blocker":null,"penetrationMm":5,"toleranceMm":5,"uncertain":false}}
- Sgancio Hold16: ok; la presa libera finisce a 0.188,2.045,0.719, cioe 0.50 m dal punto di contatto lungo la normale 0.001,-0.996,0.087 (quota 2.05 m); visibile senza muovere la camera: true.
- Sgancio Hold2: ok; la presa libera finisce a 0.44,0.573,0.562, cioe 0.50 m dal punto di contatto lungo la normale 0.573,-0.059,0.818 (quota 0.57 m); visibile senza muovere la camera: true.
- Catalogo dopo le azioni: 1 prese disponibili; card Hold1 presente: false.
- Dopo Escape in aggancio: Hold19 in scena true, stato detached, modalita idle.
- Zoom massimo verso l'interno del diedro: distanza camera-target 2.207 m (minimo app = 5% della dimensione massima = 0.166 m); camera -1.495,1.25,1.357.
- Stato finale: 20 prese in scena, 20 agganciate, libere: nessuna.
- Orientamento delle prese (up = +Y locale in coordinate mondo; angolo = scostamento dal riferimento; retro = angolo fra +Z locale e normale):
-   Hold6 foot su SX [aggancio]: normale [0.573,-0.059,0.818], up [0.019,0.998,0.059], 1.1 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold14 foot su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold1 jug su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold4 pinch su SX [aggancio]: normale [0.573,-0.059,0.818], up [0.019,0.998,0.059], 1.1 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold3 sloper su VSPIG/1 [aggancio]: normale [0.95,-0.047,0.31], up [0.034,0.998,0.047], 2 gradi da "alto lungo la superficie", retro 0.01 gradi, twist 0 gradi
-   Hold2 crimp su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold15 foot su VSPIG/0 [aggancio]: normale [0.458,-0.603,0.653], up [0.167,0.78,0.603], 12.1 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold5 pocket su SX [aggancio]: normale [0.573,-0.059,0.818], up [0.019,0.998,0.059], 1.1 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold9 rail su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold16 jug su TETTO [aggancio]: normale [0.001,-0.996,0.087], up [0.001,0.087,0.996], 5.1 gradi da "verso il labbro", retro 0 gradi, twist 0 gradi
-   Hold19 foot su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold8 blob su DX [aggancio]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold17 crimp su VSOTTO/1 [aggancio]: normale [-0.492,-0.718,0.492], up [-0.237,0.654,0.718], 19.9 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold18 sloper su VSOTTO/0 [aggancio]: normale [-0.541,0.645,0.541], up [0.226,0.73,-0.645], 17.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold20 jug su TETTO [aggancio]: normale [0.001,-0.996,0.087], up [0.001,0.087,0.996], 5.1 gradi da "verso il labbro", retro 0 gradi, twist 0 gradi
-   Hold13 duotex su VTETTO/1 [aggancio]: normale [0.248,-0.756,0.605], up [0.117,0.644,0.756], 10.3 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold12 dual su VTETTO/3 [aggancio]: normale [-0.246,-0.85,-0.465], up [-0.392,-0.351,0.85], 131.9 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold11 horn su TETTO [aggancio]: normale [0.001,-0.996,0.087], up [0.001,0.087,0.996], 5.1 gradi da "verso il labbro", retro 0 gradi, twist 0 gradi
-   Hold10 flat su LABBRO [aggancio]: normale [0.01,0,1], up [0,1,0], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold7 macro su SX [aggancio]: normale [0.573,-0.059,0.818], up [0.019,0.998,0.059], 1.1 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold2 crimp su VSPIG/2 [drag freccia oltre lo spigolo]: normale [0.495,0.504,0.707], up [0.078,0.785,-0.615], 24.6 gradi da "alto lungo la superficie", retro 0 gradi, twist -14.9 gradi
-   Hold2 crimp su DX [drag di ritorno SX→DX]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold2 crimp su SX [drag DX→SX]: normale [0.573,-0.059,0.818], up [-0.024,0.996,0.089], 4.1 gradi da "alto lungo la superficie", retro 0 gradi, twist 3 gradi
-   Hold9 rail su TETTO [drag DX→TETTO]: normale [0.001,-0.996,0.087], up [-0.65,0.066,0.757], 35.5 gradi da "verso il labbro", retro 0.01 gradi, twist 40.6 gradi
-   Hold8 blob su VSOTTO/2 [drag DX→VSOTTO/2]: normale [0.707,0,0.707], up [-0.021,1,0.021], 1.7 gradi da "alto lungo la superficie", retro 0 gradi, twist 1.7 gradi
-   Hold20 jug su TETTO [dopo rotate-drag -90 e drag freccia]: normale [0.001,-0.996,0.087], up [-1,-0.001,0.001], 84.9 gradi da "verso il labbro", retro 0.01 gradi, twist 90 gradi
-   Hold16 jug su LABBRO [riaggancio]: normale [0.01,0,1], up [0,1,0], 0 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold2 crimp su DX [riaggancio]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi
-   Hold19 foot su DX [riuso]: normale [-0.706,-0.05,0.706], up [-0.021,0.999,0.05], 1.2 gradi da "alto lungo la superficie", retro 0 gradi, twist 0 gradi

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
| 1 | open | - | - | OK | - | 1098 | `{"triMeshTriangles":53,"wallCenter":[0,1.66,0.783],"wallMaxDimension":3.319,"catalogCount":20}` |
| 2 | aim | - | - | OK | - | 3708 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":4.2}` |
| 3 | use | Hold6 foot | - | OK | - | 513 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 4 | attach (A piede sx basso) | Hold6 foot | SX | OK | - | 4227 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.0434,0.2522,0.2659],"faceId":"SX","viewAngleDeg":0.1,"cameraDistance":1.67,"shadowVisible":...` |
| 5 | use | Hold14 foot | - | OK | - | 611 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 6 | attach (A piede dx basso) | Hold14 foot | DX | OK | - | 6015 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5792,0.3533,0.2941],"faceId":"DX","viewAngleDeg":0,"cameraDistance":1.6,"shadowVisible":true...` |
| 7 | use | Hold1 jug | - | OK | - | 385 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 8 | attach (A partenza dx) | Hold1 jug | DX | OK | - | 5682 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7141,1.0143,0.4761],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":2.289,"shadowVisible":...` |
| 9 | use | Hold4 pinch | - | OK | - | 437 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 10 | attach (A pinza sx centro) | Hold4 pinch | SX | OK | - | 7011 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.7702,1.1546,0.8402],"faceId":"SX","viewAngleDeg":0.2,"cameraDistance":2.202,"shadowVisible"...` |
| 11 | use | Hold3 sloper | - | OK | - | 505 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 12 | attach (A svaso su volume (faccia verso lo spigolo)) | Hold3 sloper | VSPIG/1 | OK | - | 7014 | `{"status":"applied","message":"Presa agganciata.","requested":[0.1571,1.4141,0.3382],"faceId":"VSPIG/1","viewAngleDeg":31.2,"cameraDistance":1.603,"shadowVis...` |
| 13 | use | Hold2 crimp | - | OK | - | 408 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 14 | attach (A tacca dx vicino allo spigolo interno) | Hold2 crimp | DX | OK | - | 5424 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5129,1.5611,0.3139],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.795,"shadowVisible":...` |
| 15 | use | Hold15 foot | - | OK | - | 444 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 16 | attach (A piede su faccia strapiombante del volume) | Hold15 foot | VSPIG/0 | OK | - | 5325 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0178,0.9434,0.3833],"faceId":"VSPIG/0","viewAngleDeg":0.2,"cameraDistance":1.4,"shadowVisibl...` |
| 17 | use | Hold5 pocket | - | OK | - | 427 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 18 | attach (A buco sx alto) | Hold5 pocket | SX | OK | - | 6021 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.6711,2.1758,0.8449],"faceId":"SX","viewAngleDeg":0.1,"cameraDistance":2.202,"shadowVisible"...` |
| 19 | use | Hold9 rail | - | OK | - | 405 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 20 | attach (A listello dx sotto il tetto) | Hold9 rail | DX | OK | - | 6044 | `{"status":"applied","message":"Presa agganciata.","requested":[0.6478,2.2769,0.4998],"faceId":"DX","viewAngleDeg":0,"cameraDistance":1.803,"shadowVisible":tr...` |
| 21 | use | Hold16 jug | - | OK | - | 448 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 22 | attach (A uscita: maniglia sul tetto vicino allo spigolo) | Hold16 jug | TETTO | OK | - | 6904 | `{"status":"applied","message":"Presa agganciata.","requested":[0.1876,2.5478,0.7274],"faceId":"TETTO","viewAngleDeg":6.3,"cameraDistance":1.7,"shadowVisible"...` |
| 23 | aim | - | - | OK | - | 5251 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":4}` |
| 24 | escape | - | - | OK | - | 110 | `{}` |
| 25 | use | Hold19 foot | - | OK | - | 449 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 26 | attach (B piede dx) | Hold19 foot | DX | OK | - | 9171 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2511,0.5167,0.9777],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.598,"shadowVisible":...` |
| 27 | use | Hold8 blob | - | OK | - | 774 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 28 | attach (B blob dx) | Hold8 blob | DX | OK | - | 6399 | `{"status":"applied","message":"Presa agganciata.","requested":[1.3188,1.1653,1.0915],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":2.296,"shadowVisible":...` |
| 29 | use | Hold17 crimp | - | OK | - | 523 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 30 | attach (B tacca in rovescio sotto il prisma) | Hold17 crimp | VSOTTO/1 | OK | - | 12387 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9571,1.7931,0.9728],"faceId":"VSOTTO/1","viewAngleDeg":0,"cameraDistance":1.497,"shadowVisib...` |
| 31 | use | Hold18 sloper | - | OK | - | 514 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 32 | attach (ATTESO RIFIUTO: stesso punto di Hold1) | Hold18 sloper | DX | KO | hold-collision | 6417 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[0.7141,1.0143,0.4761],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1....` |
| 33 | escape | - | - | OK | - | 138 | `{}` |
| 34 | attach (ATTESO RIFIUTO: 8 cm a lato di Hold1) | Hold18 sloper | DX | KO | hold-collision | 6416 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[0.7706,1.0143,0.5326],"faceId":"DX","viewAngleDeg":0,"cameraDistance":1.80...` |
| 35 | attach (B svaso sulla mensola del prisma) | Hold18 sloper | VSOTTO/0 | OK | - | 12847 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9464,2.0927,0.9835],"faceId":"VSOTTO/0","viewAngleDeg":25.3,"cameraDistance":1.499,"shadowVi...` |
| 36 | use | Hold20 jug | - | OK | - | 405 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 37 | attach (B maniglia sul tetto lato dx) | Hold20 jug | TETTO | OK | - | 6969 | `{"status":"applied","message":"Presa agganciata.","requested":[0.8502,2.592,1.2261],"faceId":"TETTO","viewAngleDeg":6.3,"cameraDistance":1.7,"shadowVisible":...` |
| 38 | use | Hold13 duotex | - | OK | - | 401 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 39 | attach (B duotex su piramide del tetto (faccia verso +Z)) | Hold13 duotex | VTETTO/1 | OK | - | 10433 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0941,2.5402,1.3987],"faceId":"VTETTO/1","viewAngleDeg":0,"cameraDistance":1.302,"shadowVisib...` |
| 40 | use | Hold12 dual | - | OK | - | 430 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 41 | attach (B dual su piramide del tetto (faccia verso lo spigolo, normale con Z<0)) | Hold12 dual | VTETTO/3 | OK | - | 13512 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0821,2.5004,0.9436],"faceId":"VTETTO/3","viewAngleDeg":0,"cameraDistance":0.896,"shadowVisib...` |
| 42 | use | Hold11 horn | - | OK | - | 466 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 43 | attach (B corno sul tetto vicino al labbro) | Hold11 horn | TETTO | OK | - | 8714 | `{"status":"applied","message":"Presa agganciata.","requested":[0.5553,2.6099,1.4339],"faceId":"TETTO","viewAngleDeg":6.2,"cameraDistance":1.7,"shadowVisible"...` |
| 44 | use | Hold10 flat | - | OK | - | 433 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 45 | attach (B piatta sul labbro) | Hold10 flat | LABBRO | OK | - | 5523 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0009,2.8295,1.5486],"faceId":"LABBRO","viewAngleDeg":0,"cameraDistance":1.8,"shadowVisible":...` |
| 46 | use | Hold7 macro | - | OK | - | 462 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 47 | attach (ATTESO RIFIUTO: macro a 17 cm dallo spigolo interno) | Hold7 macro | SX | KO | wall-collision | 8403 | `{"status":"invalid-target","message":"Collisione con la parete.","requested":[0.1742,2.0819,0.2463],"faceId":"SX","viewAngleDeg":0,"cameraDistance":2.001,"sh...` |
| 48 | escape | - | - | OK | - | 121 | `{}` |
| 49 | attach (macro separata dallo spigolo (58 cm)) | Hold7 macro | SX | OK | - | 5049 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.16,2.1241,0.4833],"faceId":"SX","viewAngleDeg":0.1,"cameraDistance":2.002,"shadowVisible":t...` |
| 50 | aim | - | - | OK | - | 5904 | `{"screen":[951.8,487.7],"viewAngleDeg":0.1,"distance":4.001}` |
| 51 | escape | - | - | OK | - | 130 | `{}` |
| 52 | focus | Hold4 pinch | - | OK | - | 5353 | `{"screen":[950.3,487.6],"viewAngleDeg":0.1,"distance":1.401}` |
| 53 | move-click:right | Hold4 pinch | - | OK | - | 1151 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 54 | move-click:up | Hold4 pinch | - | OK | - | 485 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 55 | move-drag-arrow:left | Hold4 pinch | - | OK | - | 1281 | `{"status":"committed","message":"Spostamento applicato.","pixels":80,"previewActive":true,"shadowVisible":true,"movedMm":104.29}` |
| 56 | move-drag-free | Hold4 pinch | - | OK | - | 1410 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":133.97}` |
| 57 | rotate-click:clockwise | Hold4 pinch | - | OK | - | 1648 | `{"status":"applied","requested":10,"applied":10,"twistDeltaDeg":-10}` |
| 58 | rotate-drag | Hold4 pinch | - | OK | - | 1366 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":60,"previewDeg":-59.999999999999986,"twistDeltaDeg":-60}` |
| 59 | focus | Hold7 macro | - | OK | - | 8917 | `{"screen":[952.2,487.8],"viewAngleDeg":0,"distance":2.014}` |
| 60 | move-click:right (ATTESO ARRESTO: macro a click verso lo spigolo interno) | Hold7 macro | SX | KO | path-unresolved | 5178 | `{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","requested":40,"applied":30,"movedMm":304.53,"results":["...` |
| 61 | move-click:left (separo la macro dallo spigolo) | Hold7 macro | SX | OK | - | 856 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 62 | aim | - | - | OK | - | 4909 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":2.6}` |
| 63 | move-click:left (ATTESO ARRESTO: tacca a click verso lo spigolo interno) | Hold2 crimp | DX | KO | path-unresolved | 3423 | `{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","requested":35,"applied":23,"movedMm":230.06,"results":["...` |
| 64 | move-drag-arrow:left (drag della freccia sinistra oltre lo spigolo interno (DX→SX)) | Hold2 crimp | - | OK | - | 1080 | `{"status":"committed","message":"Spostamento applicato.","pixels":170,"previewActive":true,"shadowVisible":true,"movedMm":510.79}` |
| 65 | move-drag-free (drag libero di ritorno su DX vicino allo spigolo) | Hold2 crimp | DX | OK | - | 1231 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":534.8,"positionErrorMm":0,"normalErrorDeg":0}` |
| 66 | aim | - | - | OK | - | 2023 | `{"screen":[949.1,488],"viewAngleDeg":0.2,"distance":2.6}` |
| 67 | move-drag-free (drag libero attraverso lo spigolo DX→SX) | Hold2 crimp | SX | OK | - | 1192 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":955.1,"positionErrorMm":0,"normalErrorDeg":0}` |
| 68 | aim | - | - | OK | - | 8309 | `{"screen":[952,487.8],"viewAngleDeg":0,"distance":1.693}` |
| 69 | move-drag-free (drag libero parete→tetto) | Hold9 rail | TETTO | OK | - | 2901 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":399.02,"positionErrorMm":0,"normalErrorDeg":0}` |
| 70 | aim | - | - | OK | - | 15338 | `{"screen":[952.5,487.8],"viewAngleDeg":0,"distance":2.4}` |
| 71 | move-drag-free (drag libero pannello→volume) | Hold8 blob | VSOTTO/2 | OK | - | 2347 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"movedMm":768.23,"positionErrorMm":0,"normalErrorDeg":0}` |
| 72 | aim | - | - | OK | - | 7482 | `{"screen":[951.1,487.7],"viewAngleDeg":0.1,"distance":2.001}` |
| 73 | move-drag-free (ATTESO RIFIUTO: piede trascinato sopra Hold1) | Hold14 foot | DX | KO | hold-collision | 2176 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"movedMm":0,"positionErrorMm":698.7,"normal...` |
| 74 | focus | Hold16 jug | - | OK | - | 8830 | `{"screen":[952,484.7],"viewAngleDeg":6.3,"distance":1.4}` |
| 75 | rotate-click:counterclockwise | Hold16 jug | TETTO | OK | - | 3170 | `{"status":"applied","requested":15,"applied":15,"twistDeltaDeg":15}` |
| 76 | move-click:up (ATTESO ARRESTO: maniglia sul tetto a click contro la piramide VTETTO) | Hold16 jug | TETTO | KO | path-unresolved | 401 | `{"status":"blocked","message":"Movimento arrestato: impossibile verificare un tratto del percorso.","requested":4,"applied":0,"movedMm":8.02,"results":["bloc...` |
| 77 | move-click:down (tetto: click in direzione libera) | Hold16 jug | TETTO | OK | - | 1325 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 78 | focus | Hold20 jug | - | OK | - | 13127 | `{"screen":[952,487.8],"viewAngleDeg":6.5,"distance":1.398}` |
| 79 | rotate-drag | Hold20 jug | TETTO | OK | - | 3725 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-90,"previewDeg":90,"twistDeltaDeg":90}` |
| 80 | move-drag-arrow:left | Hold20 jug | TETTO | OK | - | 2003 | `{"status":"committed","message":"Spostamento applicato.","pixels":60,"previewActive":true,"shadowVisible":true,"movedMm":78.03}` |
| 81 | rotate-click:clockwise (corno sul tetto) | Hold11 horn | TETTO | OK | - | 6890 | `{"status":"applied","requested":20,"applied":20,"twistDeltaDeg":-20}` |
| 82 | focus | Hold1 jug | - | OK | - | 12408 | `{"screen":[950.2,487.6],"viewAngleDeg":0.1,"distance":0.601}` |
| 83 | orbit | - | - | OK | - | 999 | `{"camera":[1.038,0.984,0.98]}` |
| 84 | focus | Hold3 sloper | - | OK | - | 10195 | `{"screen":[951.6,487.7],"viewAngleDeg":0.1,"distance":0.6}` |
| 85 | orbit | - | - | OK | - | 1387 | `{"camera":[0.128,1.386,0.935]}` |
| 86 | focus | Hold16 jug | - | OK | - | 25515 | `{"screen":[952,489.4],"viewAngleDeg":6.6,"distance":0.587}` |
| 87 | orbit | - | - | OK | - | 948 | `{"camera":[0.193,2.549,1.272]}` |
| 88 | focus | Hold11 horn | - | OK | - | 10763 | `{"screen":[952,488.2],"viewAngleDeg":6.5,"distance":0.6}` |
| 89 | orbit | - | - | OK | - | 649 | `{"camera":[0.561,2.606,2.035]}` |
| 90 | focus | Hold10 flat | - | OK | - | 8452 | `{"screen":[953.2,487.7],"viewAngleDeg":0,"distance":0.599}` |
| 91 | orbit | - | - | OK | - | 941 | `{"camera":[0.596,2.829,1.624]}` |
| 92 | focus | Hold12 dual | - | OK | - | 68735 | `{"screen":[971,469],"viewAngleDeg":1.4,"distance":0.521}` |
| 93 | orbit | - | - | OK | - | 919 | `{"camera":[-0.213,2.938,0.368]}` |
| 94 | focus | Hold17 crimp | - | OK | - | 22875 | `{"screen":[952,490.4],"viewAngleDeg":0.2,"distance":0.607}` |
| 95 | orbit | - | - | OK | - | 558 | `{"camera":[0.561,1.835,1.368]}` |
| 96 | aim | - | - | OK | - | 14163 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":2.994}` |
| 97 | select | Hold6 foot | - | OK | - | 225 | `{"attempt":0}` |
| 98 | move-click:up | Hold6 foot | - | OK | - | 579 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 99 | focus | Hold6 foot | - | OK | - | 2766 | `{"screen":[952,487.5],"viewAngleDeg":0.1,"distance":0.504}` |
| 100 | rotate-click:clockwise | Hold6 foot | - | OK | - | 942 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":-5}` |
| 101 | escape | - | - | OK | - | 134 | `{}` |
| 102 | detach (sgancio (tetto → labbro)) | Hold16 jug | - | OK | - | 22896 | `{"status":"applied","message":"Presa sganciata."}` |
| 103 | aim | - | - | OK | - | 5416 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":4.2}` |
| 104 | attach (riaggancio (tetto → labbro)) | Hold16 jug | LABBRO | OK | - | 5157 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9276,2.9695,1.5394],"faceId":"LABBRO","viewAngleDeg":0,"cameraDistance":1.802,"shadowVisible...` |
| 105 | detach (sgancio (diedro basso → DX vicino allo spigolo)) | Hold2 crimp | - | OK | - | 7307 | `{"status":"applied","message":"Presa sganciata."}` |
| 106 | aim | - | - | OK | - | 4627 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":3.968}` |
| 107 | attach (riaggancio (diedro basso → DX vicino allo spigolo)) | Hold2 crimp | DX | OK | - | 5027 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4724,1.3075,0.2554],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.8,"shadowVisible":tr...` |
| 108 | remove | Hold19 foot | - | OK | - | 15181 | `{"feedback":"Hold19 riportata nel catalogo."}` |
| 109 | use (ATTESO RIFIUTO: secondo esemplare dello stesso modello gia in scena) | Hold1 jug | - | KO | not-in-catalog | 20 | `{"feedback":"Hold19 riportata nel catalogo."}` |
| 110 | use | Hold19 foot | - | OK | - | 481 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.6597,2.3789]}` |
| 111 | menu:Aggancia | - | - | OK | - | 1344 | `{"mode":"attach-targeting"}` |
| 112 | escape (Escape durante il targeting di aggancio) | - | - | OK | - | 126 | `{}` |
| 113 | attach (piede riusato dopo Rimuovi) | Hold19 foot | DX | OK | - | 4990 | `{"status":"applied","message":"Presa agganciata.","requested":[1.4659,0.3123,1.1779],"faceId":"DX","viewAngleDeg":0.1,"cameraDistance":1.6,"shadowVisible":tr...` |
| 114 | focus | Hold1 jug | - | OK | - | 5986 | `{"screen":[951.7,487.7],"viewAngleDeg":0.1,"distance":1.5}` |
| 115 | escape-mid-drag (Escape a meta drag: posa invariata attesa) | Hold1 jug | DX | OK | - | 1707 | `{"previewDuring":true,"movedMm":0,"modeAfterEscape":"idle","mode":"idle","selected":null,"orbitControlsEnabled":true,"previewObjects":0}` |
| 116 | details | Hold7 macro | - | OK | - | 7941 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screen...` |
| 117 | details | Hold12 dual | - | OK | - | 1360 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screen...` |
| 118 | details | Hold6 foot | - | OK | - | 5397 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screen...` |
| 119 | escape | - | - | OK | - | 180 | `{}` |
| 120 | aim | - | - | OK | - | 4485 | `{"screen":[951.9,487.7],"viewAngleDeg":0.1,"distance":3.5}` |
| 121 | orbit | - | - | OK | - | 836 | `{"camera":[2.563,1.25,2.771]}` |
| 122 | orbit | - | - | OK | - | 752 | `{"camera":[-2.555,1.25,2.101]}` |
| 123 | zoom | - | - | OK | - | 400 | `{"camera":[-1.495,1.25,1.357]}` |
| 124 | zoom | - | - | OK | - | 428 | `{"camera":[-2.555,1.25,2.101]}` |
| 125 | aim | - | - | OK | - | 10619 | `{"screen":[952,487.8],"viewAngleDeg":0,"distance":2.196}` |
| 126 | aim | - | - | OK | - | 4646 | `{"screen":[952.1,487.7],"viewAngleDeg":0,"distance":4.598}` |
| 127 | generate-image (export frontale nel diedro) | - | - | OK | - | 1802 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screenshots\...` |
| 128 | aim | - | - | OK | - | 10931 | `{"screen":[952,487.8],"viewAngleDeg":0,"distance":2.699}` |
| 129 | generate-image (export dal basso verso il tetto) | - | - | OK | - | 1337 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-3-diedro-tetto\\screenshots\...` |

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
- [screenshots/55-camera-faccia-sx.png](screenshots/55-camera-faccia-sx.png) — Orbita di 45 gradi: faccia sinistra di fronte
- [screenshots/56-camera-faccia-dx.png](screenshots/56-camera-faccia-dx.png) — Orbita opposta: faccia destra di fronte
- [screenshots/57-camera-zoom-dentro.png](screenshots/57-camera-zoom-dentro.png) — Zoom al massimo dentro il diedro
- [screenshots/58-camera-tetto-dal-basso.png](screenshots/58-camera-tetto-dal-basso.png) — Tetto visto dal basso
- [screenshots/59-insieme-finale.png](screenshots/59-insieme-finale.png) — Vista d'insieme finale (prima dell'export frontale)
- [screenshots/guida-frontale.jpg](screenshots/guida-frontale.jpg) — JPG esportato: frontale nel diedro
- [screenshots/guida-tetto.jpg](screenshots/guida-tetto.jpg) — JPG esportato: dal basso verso il tetto

## Analisi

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
