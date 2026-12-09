# Report scenario: wall-1-placca-spigolo: due vie su placca, spigolo e volumi

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-1-placca-spigolo`
- Eseguito: 2026-12-09T21:54:49.720Z → 2026-12-09T22:04:09.559Z
- Azioni: 135/151 riuscite; errori console/rete: 0
- Parete: 15 facce, 63 triangoli, dimensioni 3.53 × 3.90 × 1.52 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| use | 21/22 (95%) | not-in-catalog×1 |
| attach | 28/35 (80%) | hold-collision×7 |
| escape | 11/11 (100%) | - |
| aim | 14/14 (100%) | - |
| select | 5/5 (100%) | - |
| orbit | 1/1 (100%) | - |
| focus | 12/12 (100%) | - |
| move-click | 10/14 (71%) | no-surface×2, normal-limit×1, hold-collision×1 |
| rotate-click | 2/2 (100%) | - |
| move-drag-arrow | 1/1 (100%) | - |
| move-drag-free | 11/15 (73%) | hold-collision×4 |
| rotate-drag | 3/3 (100%) | - |
| detach | 7/7 (100%) | - |
| remove | 1/1 (100%) | - |
| details | 2/2 (100%) | - |
| menu | 1/1 (100%) | - |
| zoom | 1/1 (100%) | - |
| pan | 1/1 (100%) | - |
| generate-image | 2/2 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| foot | 24/37 (65%) | no-surface×1, hold-collision×12 |
| jug | 14/15 (93%) | not-in-catalog×1 |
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
| foot | 9/16 (56%) | hold-collision×7 |
| jug | 3/3 (100%) | - |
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
| panel PLACCA-BASSA | 12/26 (46%) | no-surface×1, normal-limit×1, hold-collision×12 |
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
| hold-collision | 0/12 (0%) | hold-collision×12 |
| not-in-catalog | 0/1 (0%) | not-in-catalog×1 |

## Note

- Avvio stack (backend + collider di 20 prese + Vite): 4531 ms. Collider Ready: 20/20.
- Tolleranze attive (mm): {"wall":5,"holds":1}; parete nel browser: 63 triangoli; apertura pagina fino a "Parete pronta": 851 ms.
- Overlay [piede Hold14, popup in idle]: pulsanti 6, maniglie nessuna; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Overlay [piede Hold14, modalita Sposta]: pulsanti 6, maniglie up/left/right/down; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Dopo i click verso il pavimento: Hold14 (foot, 0.0277×0.027×0.0102 m) attached, contatto -0.492, 0.000, -0.000, normale 0.00, 0.17, 0.98.
- Overlay [piede Hold14, modalita Ruota]: pulsanti 6, maniglie counterclockwise/clockwise; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Overlay [macro Hold7, modalita Ruota]: pulsanti 6, maniglie counterclockwise/clockwise; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Overlay [macro Hold7, modalita Sposta]: pulsanti 6, maniglie up/left/right/down; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Bordo alto della placca a y=3.9: Hold9 (rail, 0.4831×0.0589×0.0447 m) attached, contatto -0.589, 3.898, -0.517, normale 0.00, 0.07, 1.00.
- Dopo i click verso lo spigolo (filo a x=0.572 alla stessa quota circa): Hold4 (pinch, 0.0773×0.2304×0.067 m) attached, contatto 0.568, 0.933, -0.164, normale 0.00, 0.17, 0.98.
- Overlay [pinza Hold4, modalita Sposta]: pulsanti 6, maniglie up/left/right/down; sovrapposizioni: nessuna; pulsanti col centro coperto: nessuno; elementi fuori dal canvas: nessuno.
- Rilascio sul filo dello spigolo: Hold4 (pinch, 0.0773×0.2304×0.067 m) attached, contatto 0.504, 0.459, -0.081, normale 0.77, 0.00, 0.64.
- Rilascio sull'angolo libero (pavimento y=0): Hold19 (pinch, 0.0631×0.2637×0.0551 m) attached, contatto 1.647, 0.018, -1.444, normale 0.77, 0.00, 0.64.
- Dopo i click verso il bordo della faccia PIR/1: Hold2 (crimp, 0.1147×0.0556×0.0572 m) attached, contatto -0.479, 1.770, -0.276, normale 0.54, 0.29, 0.79.
- Drag coincidente su T=-1.620,1.426,-0.251: esito hold-collision; distanza fra contatto jug e posa candidata del piede 0.000 mm; penetrazione misurata 14.62 mm.
- Drag coincidente su T=-1.519,1.725,-0.304: esito hold-collision; distanza fra contatto jug e posa candidata del piede 0.193 mm; penetrazione misurata 14.62 mm.
- Drag coincidente su T=-1.647,0.920,-0.162: esito hold-collision; distanza fra contatto jug e posa candidata del piede 0.366 mm; penetrazione misurata 14.62 mm.
- Contatto coincidente con Aggancia sullo stesso pixel (5 tentativi): 1: hold-collision, camera invariata=true, distanza contatti 0.000 µm, penetrazione 14.07 mm, motivo app hold-collision | 2: hold-collision, camera invariata=false, distanza contatti 0.056 µm, penetrazione 14.62 mm, motivo app hold-collision | 3: hold-collision, camera invariata=false, distanza contatti 0.056 µm, penetrazione 14.62 mm, motivo app hold-collision | 4: hold-collision, camera invariata=false, distanza contatti 0.056 µm, penetrazione 14.62 mm, motivo app hold-collision | 5: hold-collision, camera invariata=false, distanza contatti 0.056 µm, penetrazione 14.62 mm, motivo app hold-collision
- Aggancio sul bordo sinistro (bordo a x=-1.764): Hold15 (foot, 0.0323×0.0315×0.0102 m) attached, contatto -1.757, 0.690, -0.122, normale 0.00, 0.17, 0.98.
- Escape durante Aggancia: Hold20 resta detached, modalita idle, selezione null.
- Escape in modalita Sposta: Hold17 conserva lo spostamento gia applicato (20.0 mm).
- Zoom massimo richiesto 0.05 m su Hold14: distanza camera-target ottenuta 0.050 m, camera-contatto 0.050 m (dimensione massima parete 3.90 m).
- Stato finale: 20 prese in scena, 20 agganciate; libere: nessuna.
- Durata totale (stack + scenario): 560 s.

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
| 1 | open | - | - | OK | - | 851 | `{"triMeshTriangles":63,"wallCenter":[0,1.95,-0.694],"wallMaxDimension":3.9,"catalogCount":20}` |
| 2 | use | Hold6 foot | - | OK | - | 432 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,2.0567,1.6513],"inView":true,"menuVisible":true,"cameraToHoldM":4.518}` |
| 3 | attach (piede in basso a 12 cm dal pavimento) | Hold6 foot | PLACCA-BASSA | OK | - | 5466 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4539,0.115,-0.0203],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.2,"shadow...` |
| 4 | use | Hold14 foot | - | OK | - | 404 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.4531,0.2678,0.8464],"inView":true,"menuVisible":true,"cameraToHoldM":1.32}` |
| 5 | attach (piede basso) | Hold14 foot | PLACCA-BASSA | OK | - | 7123 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.5318,0.276,-0.0487],"faceId":"PLACCA-BASSA","viewAngleDeg":0,"cameraDistance":2.2,"shadowVi...` |
| 6 | use | Hold1 jug | - | OK | - | 449 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.5324,0.4285,0.8178],"inView":true,"menuVisible":true,"cameraToHoldM":1.32}` |
| 7 | attach (partenza (jug)) | Hold1 jug | PLACCA-BASSA | OK | - | 5595 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4128,0.966,-0.1703],"faceId":"PLACCA-BASSA","viewAngleDeg":0.3,"cameraDistance":2.223,"shad...` |
| 8 | use | Hold10 flat | - | OK | - | 458 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.4043,1.1217,0.7051],"inView":true,"menuVisible":true,"cameraToHoldM":1.334}` |
| 9 | attach (flat sulla faccia sinistra della piramide) | Hold10 flat | PIR/3 | OK | - | 3547 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.0761,1.2661,-0.1319],"faceId":"PIR/3","viewAngleDeg":0,"cameraDistance":2.203,"shadowVisibl...` |
| 10 | use | Hold3 sloper | - | OK | - | 440 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.5479,1.2689,0.6123],"inView":true,"menuVisible":true,"cameraToHoldM":1.322}` |
| 11 | attach (sloper sulla faccia alta della piramide) | Hold3 sloper | PIR/2 | OK | - | 8835 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.7983,1.6147,-0.1933],"faceId":"PIR/2","viewAngleDeg":0,"cameraDistance":2.193,"shadowVisibl...` |
| 12 | use | Hold15 foot | - | OK | - | 466 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.9236,2.2044,0.444],"inView":true,"menuVisible":true,"cameraToHoldM":1.316}` |
| 13 | attach (piede sulla faccia bassa (strapiombante) della piramide) | Hold15 foot | PIR/0 | OK | - | 7306 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.7222,0.9925,-0.0836],"faceId":"PIR/0","viewAngleDeg":0,"cameraDistance":2.199,"shadowVisibl...` |
| 14 | use | Hold2 crimp | - | OK | - | 510 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.5958,0.6557,0.7192],"inView":true,"menuVisible":true,"cameraToHoldM":1.32}` |
| 15 | attach (tacca vicino al cambio di pendenza e al bordo sinistro) | Hold2 crimp | PLACCA-BASSA | OK | - | 4397 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.5136,2.07,-0.365],"faceId":"PLACCA-BASSA","viewAngleDeg":0.2,"cameraDistance":2.219,"shadow...` |
| 16 | use | Hold5 pocket | - | OK | - | 479 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.5077,2.225,0.509],"inView":true,"menuVisible":true,"cameraToHoldM":1.331}` |
| 17 | attach (buco sopra il cambio di pendenza) | Hold5 pocket | PLACCA-ALTA | OK | - | 4368 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.1902,2.7,-0.4335],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":2.197,"shadowV...` |
| 18 | use | Hold7 macro | - | OK | - | 454 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.189,2.7613,0.4431],"inView":true,"menuVisible":true,"cameraToHoldM":1.318}` |
| 19 | attach (macro sulla placca alta) | Hold7 macro | PLACCA-ALTA | OK | - | 4266 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.0863,3.292,-0.4749],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":3,"shadowVis...` |
| 20 | use | Hold9 rail | - | OK | - | 395 | `{"spawnCandidateIndex":0,"selected":true,"position":[-1.0852,3.3752,0.7223],"inView":true,"menuVisible":true,"cameraToHoldM":1.8}` |
| 21 | attach (listello di uscita a ~11 cm dal bordo alto) | Hold9 rail | PLACCA-ALTA | OK | - | 3862 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.5893,3.788,-0.5096],"faceId":"PLACCA-ALTA","viewAngleDeg":0.1,"cameraDistance":2.199,"shado...` |
| 22 | escape | - | - | OK | - | 126 | `{}` |
| 23 | aim (inquadratura complessiva) | - | - | OK | - | 7215 | `{"screen":[951.4,487.3],"viewAngleDeg":0.1,"distance":6.502}` |
| 24 | use | Hold18 foot | - | OK | - | 471 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.2325,1.9574,1.6549],"inView":true,"menuVisible":true,"cameraToHoldM":4.532}` |
| 25 | attach (piede basso sul verticale, vicino allo spigolo) | Hold18 foot | VERT-BASSO | OK | - | 5694 | `{"status":"applied","message":"Presa agganciata.","requested":[0.6033,0.161,-0.1996],"faceId":"VERT-BASSO","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVis...` |
| 26 | use | Hold4 pinch | - | OK | - | 483 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.2779,0.1639,0.3654],"inView":true,"menuVisible":true,"cameraToHoldM":1.32}` |
| 27 | attach (pinza sulla placca a ~16 cm dallo spigolo) | Hold4 pinch | PLACCA-BASSA | OK | - | 4159 | `{"status":"applied","message":"Presa agganciata.","requested":[0.4083,0.92,-0.1622],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.202,"shadow...` |
| 28 | use | Hold19 pinch | - | OK | - | 434 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.4091,1.073,0.7053],"inView":true,"menuVisible":true,"cameraToHoldM":1.321}` |
| 29 | attach (pinza sul verticale a ~12 cm dallo spigolo) | Hold19 pinch | VERT-BASSO | OK | - | 4852 | `{"status":"applied","message":"Presa agganciata.","requested":[0.7315,1.38,-0.3524],"faceId":"VERT-BASSO","viewAngleDeg":0.1,"cameraDistance":2.201,"shadowVi...` |
| 30 | use | Hold11 horn | - | OK | - | 512 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.4062,1.38,0.2128],"inView":true,"menuVisible":true,"cameraToHoldM":1.32}` |
| 31 | attach (horn sulla faccia destra del prisma (faccia laterale, normale quasi a 90 gradi dal fronte)) | Hold11 horn | PRI/0 | OK | - | 6130 | `{"status":"applied","message":"Presa agganciata.","requested":[1.4435,1.04,-0.9677],"faceId":"PRI/0","viewAngleDeg":0.1,"cameraDistance":2.194,"shadowVisible...` |
| 32 | use | Hold12 dual | - | OK | - | 429 | `{"spawnCandidateIndex":0,"selected":true,"position":[2.3071,1.04,-1.1251],"inView":true,"menuVisible":true,"cameraToHoldM":1.317}` |
| 33 | attach (dual sulla faccia sinistra del prisma) | Hold12 dual | PRI/1 | OK | - | 3446 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2186,1.15,-0.6996],"faceId":"PRI/1","viewAngleDeg":0,"cameraDistance":2.198,"shadowVisible":...` |
| 34 | use | Hold8 blob | - | OK | - | 438 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.466,1.15,0.1442],"inView":true,"menuVisible":true,"cameraToHoldM":1.319}` |
| 35 | attach (blob in alto a destra del verticale basso) | Hold8 blob | VERT-BASSO | OK | - | 5412 | `{"status":"applied","message":"Presa agganciata.","requested":[1.4899,1.978,-1.2563],"faceId":"VERT-BASSO","viewAngleDeg":0.1,"cameraDistance":2.198,"shadowV...` |
| 36 | use | Hold13 duotex | - | OK | - | 439 | `{"spawnCandidateIndex":0,"selected":true,"position":[2.1643,1.978,-0.6922],"inView":true,"menuVisible":true,"cameraToHoldM":1.319}` |
| 37 | attach (duotex sulla faccia superiore (molto appoggiata) della piramide triangolare) | Hold13 duotex | TRI/1 | OK | - | 14420 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.0637,3.2489,-0.3817],"faceId":"TRI/1","viewAngleDeg":0.1,"cameraDistance":2.142,"shadowVisi...` |
| 38 | use | Hold16 crimp | - | OK | - | 442 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.0637,3.942,0.122],"inView":true,"menuVisible":true,"cameraToHoldM":1.285}` |
| 39 | attach (tacca sulla faccia inferiore destra (strapiombante) di TRI) | Hold16 crimp | TRI/0 | OK | - | 4370 | `{"status":"applied","message":"Presa agganciata.","requested":[0.0229,2.9496,-0.3608],"faceId":"TRI/0","viewAngleDeg":0.1,"cameraDistance":2.188,"shadowVisib...` |
| 40 | use | Hold17 jug | - | OK | - | 481 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.606,2.6532,0.2205],"inView":true,"menuVisible":true,"cameraToHoldM":1.313}` |
| 41 | attach (jug sul leggero strapiombo) | Hold17 jug | VERT-ALTO | OK | - | 14461 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2627,3.02,-0.8875],"faceId":"VERT-ALTO","viewAngleDeg":0.1,"cameraDistance":2.202,"shadowVis...` |
| 42 | use | Hold20 sloper | - | OK | - | 580 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.932,2.9437,-0.3201],"inView":true,"menuVisible":true,"cameraToHoldM":1.321}` |
| 43 | attach (sloper di uscita a ~13 cm dal bordo alto) | Hold20 sloper | VERT-ALTO | OK | - | 4704 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2481,3.772,-0.7678],"faceId":"VERT-ALTO","viewAngleDeg":0.1,"cameraDistance":2.202,"shadowVi...` |
| 44 | escape | - | - | OK | - | 198 | `{}` |
| 45 | aim (inquadratura complessiva) | - | - | OK | - | 6859 | `{"screen":[952,487.2],"viewAngleDeg":0.1,"distance":6.5}` |
| 46 | select (selezione di un piede di 3 cm dalla vista d'insieme (6.5 m)) | Hold18 foot | - | OK | - | 181 | `{"attempt":0}` |
| 47 | escape | - | - | OK | - | 177 | `{}` |
| 48 | aim | - | - | OK | - | 3945 | `{"screen":[951.4,488],"viewAngleDeg":0.1,"distance":4.996}` |
| 49 | orbit | - | - | OK | - | 679 | `{"camera":[0.763,1.374,4.023]}` |
| 50 | focus | Hold6 foot | - | OK | - | 9054 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.7}` |
| 51 | escape | - | - | OK | - | 160 | `{}` |
| 52 | aim (profilo Hold6) | - | - | OK | - | 817 | `{"screen":[946.3,486.8],"viewAngleDeg":0.3,"distance":0.699}` |
| 53 | focus | Hold10 flat | - | OK | - | 7768 | `{"screen":[956.1,487.6],"viewAngleDeg":0.2,"distance":0.707}` |
| 54 | escape | - | - | OK | - | 178 | `{}` |
| 55 | aim (profilo Hold10) | - | - | OK | - | 885 | `{"screen":[957.5,487.7],"viewAngleDeg":0.3,"distance":0.698}` |
| 56 | focus | Hold7 macro | - | OK | - | 8223 | `{"screen":[952.1,487.4],"viewAngleDeg":0.1,"distance":1.2}` |
| 57 | escape | - | - | OK | - | 180 | `{}` |
| 58 | aim (profilo Hold7) | - | - | OK | - | 920 | `{"screen":[948.8,487.2],"viewAngleDeg":0.1,"distance":1.199}` |
| 59 | focus | Hold11 horn | - | OK | - | 8011 | `{"screen":[952,488.1],"viewAngleDeg":0.1,"distance":0.8}` |
| 60 | escape | - | - | OK | - | 198 | `{}` |
| 61 | aim (profilo Hold11) | - | - | OK | - | 1825 | `{"screen":[952.4,487.7],"viewAngleDeg":0.1,"distance":0.801}` |
| 62 | focus | Hold13 duotex | - | OK | - | 27392 | `{"screen":[952,488.1],"viewAngleDeg":0,"distance":0.803}` |
| 63 | escape | - | - | OK | - | 201 | `{}` |
| 64 | aim (profilo Hold13) | - | - | OK | - | 3934 | `{"screen":[952,487.8],"viewAngleDeg":0.1,"distance":0.8}` |
| 65 | focus | Hold14 foot | - | OK | - | 12142 | `{"screen":[952,487.6],"viewAngleDeg":0.1,"distance":1}` |
| 66 | select | Hold14 foot | - | OK | - | 172 | `{"attempt":0}` |
| 67 | move-click:right | Hold14 foot | - | OK | - | 689 | `{"status":"applied","requested":4,"applied":4,"movedMm":40,"results":["applied"]}` |
| 68 | move-click:down | Hold14 foot | - | OK | - | 418 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 69 | move-click:down (click verso il pavimento fino al bordo inferiore) | Hold14 foot | PLACCA-BASSA | KO | no-surface | 2937 | `{"status":"blocked","message":"Limite della superficie raggiunto.","requested":30,"applied":25,"movedMm":250,"results":["applied","blocked:no-surface"],"pose...` |
| 70 | move-click:up | Hold14 foot | - | OK | - | 1378 | `{"status":"applied","requested":12,"applied":12,"movedMm":120,"results":["applied"]}` |
| 71 | rotate-click:clockwise | Hold14 foot | - | OK | - | 828 | `{"status":"applied","requested":5,"applied":5,"twistDeltaDeg":-5}` |
| 72 | focus | Hold1 jug | - | OK | - | 6745 | `{"screen":[949,487.6],"viewAngleDeg":0.2,"distance":1.489}` |
| 73 | move-click:right | Hold1 jug | - | OK | - | 1265 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 74 | move-click:up | Hold1 jug | - | OK | - | 488 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 75 | move-drag-arrow:left | Hold1 jug | - | OK | - | 1226 | `{"status":"committed","message":"Spostamento applicato.","pixels":90,"previewActive":true,"shadowVisible":true,"movedMm":124.7}` |
| 76 | move-drag-free | Hold1 jug | - | OK | - | 1309 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.4,"movedMm":180.51}` |
| 77 | focus | Hold7 macro | - | OK | - | 6336 | `{"screen":[952,487.5],"viewAngleDeg":0.1,"distance":2}` |
| 78 | select | Hold7 macro | - | OK | - | 173 | `{"attempt":0}` |
| 79 | rotate-click:counterclockwise | Hold7 macro | - | OK | - | 1006 | `{"status":"applied","requested":8,"applied":8,"twistDeltaDeg":8}` |
| 80 | rotate-drag | Hold7 macro | - | OK | - | 996 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":45,"previewDeg":-45,"twistDeltaDeg":-45}` |
| 81 | move-click:left | Hold7 macro | - | OK | - | 807 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 82 | focus | Hold9 rail | - | OK | - | 3655 | `{"screen":[951.4,488],"viewAngleDeg":0.1,"distance":1.599}` |
| 83 | rotate-drag | Hold9 rail | - | OK | - | 1297 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":-30,"previewDeg":29.999999999999996,"twistDeltaDeg":30}` |
| 84 | move-click:up (listello a click verso il bordo alto della parete) | Hold9 rail | PLACCA-ALTA | KO | no-surface | 1446 | `{"status":"blocked","message":"Limite della superficie raggiunto.","requested":15,"applied":11,"movedMm":110,"results":["applied","blocked:no-surface"],"pose...` |
| 85 | move-click:down | Hold9 rail | - | OK | - | 1015 | `{"status":"applied","requested":9,"applied":9,"movedMm":90,"results":["applied"]}` |
| 86 | aim (inquadratura in asse con lo spigolo) | - | - | OK | - | 7090 | `{"screen":[948.6,488.1],"viewAngleDeg":0.2,"distance":2.523}` |
| 87 | move-click:right (click verso lo spigolo: arresto atteso al cambio di superficie) | Hold4 pinch | PLACCA-BASSA | KO | normal-limit | 2358 | `{"status":"blocked","message":"Cambio di inclinazione raggiunto: per passare su un'altra faccia usa il trascinamento.","requested":25,"applied":16,"movedMm":...` |
| 88 | move-drag-free (drag libero attraverso lo spigolo placca→verticale) | Hold4 pinch | VERT-BASSO | OK | - | 1466 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":1.8,"movedMm":244.24,"positionErrorMm":0.6,"normalErrorDeg":0}` |
| 89 | move-drag-free (drag libero con rilascio esattamente SUL filo dello spigolo) | Hold4 pinch | VERT-BASSO | OK | - | 1579 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2,"movedMm":406.88,"positionErrorMm":0.7,"normalErrorDeg":25.36}` |
| 90 | rotate-drag | Hold4 pinch | - | OK | - | 1901 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":90,"previewDeg":-90,"twistDeltaDeg":-90}` |
| 91 | move-drag-free (ritorno sul pannello verticale) | Hold4 pinch | VERT-BASSO | OK | - | 1398 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2,"movedMm":375.29,"positionErrorMm":0.9,"normalErrorDeg":0}` |
| 92 | aim | - | - | OK | - | 6208 | `{"screen":[951.9,487.5],"viewAngleDeg":0.1,"distance":4.034}` |
| 93 | move-drag-free (drag libero sull'ANGOLO libero in basso a destra (a ~1.5 cm dai bordi)) | Hold19 pinch | VERT-BASSO | OK | - | 1384 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.8,"movedMm":1970.95,"positionErrorMm":0.3,"normalErrorDeg":0}` |
| 94 | move-drag-free (rientro dall'angolo) | Hold19 pinch | VERT-BASSO | OK | - | 1228 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.6,"movedMm":558.95,"positionErrorMm":1,"normalErrorDeg":0}` |
| 95 | aim | - | - | OK | - | 7943 | `{"screen":[951.1,488.2],"viewAngleDeg":0.1,"distance":2.8}` |
| 96 | move-drag-free (drag libero pannello→volume (PIR/1)) | Hold2 crimp | PIR/1 | OK | - | 1710 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.6,"movedMm":1312.85,"positionErrorMm":0.4,"normalErrorDeg":0}` |
| 97 | move-click:up (click sul volume fino al bordo della faccia: arresto atteso) | Hold2 crimp | PIR/1 | OK | - | 5665 | `{"status":"applied","requested":45,"applied":45,"movedMm":450,"results":["applied"]}` |
| 98 | aim | - | - | OK | - | 12817 | `{"screen":[956.9,487.7],"viewAngleDeg":0.2,"distance":3.001}` |
| 99 | move-drag-free (drag libero volume→pannello) | Hold11 horn | VERT-BASSO | OK | - | 1305 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":2.7,"movedMm":508.74,"positionErrorMm":0.6,"normalErrorDeg":0}` |
| 100 | detach | Hold6 foot | - | OK | - | 7384 | `{"status":"applied","message":"Presa sganciata."}` |
| 101 | attach (aggancio SOPRA la jug (1.5 cm dal suo centro): rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 5036 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.3201,1.0905,-0.1923],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"camera...` |
| 102 | attach (aggancio con punto di contatto COINCIDENTE con la jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 3901 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.3351,1.0905,-0.1923],"faceId":"PLACCA-BASSA","viewAngleDeg":0,"cameraDi...` |
| 103 | attach (riaggancio accanto alla jug (separata)) | Hold6 foot | PLACCA-BASSA | OK | - | 6380 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.2129,1.0905,-0.1923],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2,"shadowV...` |
| 104 | move-drag-free (drag del piede SOPRA la jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1760 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"grabOffsetPx":0,"movedMm":0,"positionError...` |
| 105 | move-click:left (click verso la jug vicina: arresto atteso al contatto) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 640 | `{"status":"blocked","message":"Movimento arrestato al contatto con un'altra presa.","requested":8,"applied":3,"movedMm":39.36,"results":["applied","blocked:h...` |
| 106 | move-click:right (separazione a click) | Hold6 foot | - | OK | - | 911 | `{"status":"applied","requested":6,"applied":6,"movedMm":60,"results":["applied"]}` |
| 107 | move-drag-free (jug trascinata su un punto libero T) | Hold1 jug | PLACCA-BASSA | OK | - | 1955 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.3,"movedMm":443.48,"positionErrorMm":0.4,"normalErrorDeg":0}` |
| 108 | move-drag-free (piede trascinato sullo stesso punto T occupato dalla jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1564 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"grabOffsetPx":0.1,"movedMm":0,"positionErr...` |
| 109 | move-drag-free (jug trascinata su un punto libero T) | Hold1 jug | PLACCA-BASSA | OK | - | 1778 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":1.4,"movedMm":320.11,"positionErrorMm":0.2,"normalErrorDeg":0}` |
| 110 | move-drag-free (piede trascinato sullo stesso punto T occupato dalla jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1541 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"grabOffsetPx":0.1,"movedMm":0,"positionErr...` |
| 111 | move-drag-free (jug trascinata su un punto libero T) | Hold1 jug | PLACCA-BASSA | OK | - | 1474 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":33.8,"movedMm":827.32,"positionErrorMm":0.1,"normalErrorDeg":0}` |
| 112 | move-drag-free (piede trascinato sullo stesso punto T occupato dalla jug: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1559 | `{"status":"invalid-endpoint","message":"Collisione con un'altra presa. Movimento annullato.","shadowVisible":true,"grabOffsetPx":0.1,"movedMm":0,"positionErr...` |
| 113 | detach | Hold1 jug | - | OK | - | 633 | `{"status":"applied","message":"Presa sganciata."}` |
| 114 | attach (jug agganciata su T0 (poi camera ferma)) | Hold1 jug | PLACCA-BASSA | OK | - | 4560 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.5198,1.656,-0.292],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.01,"shadow...` |
| 115 | detach | Hold6 foot | - | OK | - | 347 | `{"status":"applied","message":"Presa sganciata."}` |
| 116 | attach (aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 1/5: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1261 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.5198,1.656,-0.292],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDi...` |
| 117 | attach (aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 2/5: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1632 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.5198,1.656,-0.292],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDi...` |
| 118 | attach (aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 3/5: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1219 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.5198,1.656,-0.292],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDi...` |
| 119 | attach (aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 4/5: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1260 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.5198,1.656,-0.292],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDi...` |
| 120 | attach (aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 5/5: rifiuto atteso) | Hold6 foot | PLACCA-BASSA | KO | hold-collision | 1299 | `{"status":"invalid-target","message":"Collisione con un'altra presa.","requested":[-1.5198,1.656,-0.292],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDi...` |
| 121 | attach (piede riportato alla posizione di partenza) | Hold6 foot | PLACCA-BASSA | OK | - | 5852 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.4539,0.115,-0.0203],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":2.002,"shad...` |
| 122 | detach | Hold15 foot | - | OK | - | 7265 | `{"status":"applied","message":"Presa sganciata."}` |
| 123 | attach (aggancio a ~7 mm dal bordo sinistro libero della placca) | Hold15 foot | PLACCA-BASSA | OK | - | 8062 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.7574,0.69,-0.1217],"faceId":"PLACCA-BASSA","viewAngleDeg":0.1,"cameraDistance":1.8,"shadowV...` |
| 124 | detach | Hold15 foot | - | OK | - | 210 | `{"status":"applied","message":"Presa sganciata."}` |
| 125 | attach (piede sul "tetto" orizzontale del prisma (normale verso l'alto)) | Hold15 foot | PRI/3 | OK | - | 13896 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2947,1.7,-0.8837],"faceId":"PRI/3","viewAngleDeg":11.5,"cameraDistance":1.81,"shadowVisible"...` |
| 126 | focus | Hold18 foot | - | OK | - | 7494 | `{"screen":[951,487.9],"viewAngleDeg":0.1,"distance":1.5}` |
| 127 | detach | Hold18 foot | - | OK | - | 337 | `{"status":"applied","message":"Presa sganciata."}` |
| 128 | attach (riaggancio su TRI/2 (faccia inferiore sinistra)) | Hold18 foot | TRI/2 | OK | - | 15825 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.2802,3.0244,-0.366],"faceId":"TRI/2","viewAngleDeg":0.1,"cameraDistance":1.799,"shadowVisib...` |
| 129 | remove | Hold16 crimp | - | OK | - | 9346 | `{"feedback":"Hold16 riportata nel catalogo."}` |
| 130 | use | Hold16 crimp | - | OK | - | 522 | `{"spawnCandidateIndex":0,"selected":true,"position":[0.6889,2.6105,0.3037],"inView":true,"menuVisible":true,"cameraToHoldM":1.5}` |
| 131 | attach (riuso: tacca sotto il prisma (faccia inferiore, normale verso il basso)) | Hold16 crimp | PRI/2 | OK | - | 13026 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2497,0.6,-0.8301],"faceId":"PRI/2","viewAngleDeg":11.5,"cameraDistance":1.799,"shadowVisible...` |
| 132 | use (secondo esemplare dello stesso modello (Hold1 gia in scena)) | Hold1 jug | - | KO | not-in-catalog | 22 | `{"feedback":"Presa agganciata."}` |
| 133 | details | Hold14 foot | - | OK | - | 12187 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\scre...` |
| 134 | details | Hold7 macro | - | OK | - | 5956 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\scre...` |
| 135 | detach | Hold20 sloper | - | OK | - | 14544 | `{"status":"applied","message":"Presa sganciata."}` |
| 136 | select | Hold20 sloper | - | OK | - | 20 | `{"already":true}` |
| 137 | menu:Aggancia | - | - | OK | - | 172 | `{"mode":"attach-targeting"}` |
| 138 | escape | - | - | OK | - | 141 | `{}` |
| 139 | attach (riaggancio dopo Escape) | Hold20 sloper | VERT-ALTO | OK | - | 3760 | `{"status":"applied","message":"Presa agganciata.","requested":[1.2436,3.74,-0.7667],"faceId":"VERT-ALTO","viewAngleDeg":0.1,"cameraDistance":2.2,"shadowVisib...` |
| 140 | focus | Hold17 jug | - | OK | - | 3972 | `{"screen":[951.9,488.1],"viewAngleDeg":0.1,"distance":1.5}` |
| 141 | move-click:left | Hold17 jug | - | OK | - | 540 | `{"status":"applied","requested":2,"applied":2,"movedMm":20,"results":["applied"]}` |
| 142 | escape | - | - | OK | - | 126 | `{}` |
| 143 | focus | Hold14 foot | - | OK | - | 13906 | `{"screen":[951.9,487.8],"viewAngleDeg":0.1,"distance":0.05}` |
| 144 | select | Hold14 foot | - | OK | - | 194 | `{"attempt":0}` |
| 145 | zoom | - | - | OK | - | 773 | `{"camera":[-0.492,0.137,0.086]}` |
| 146 | pan | - | - | OK | - | 690 | `{}` |
| 147 | escape | - | - | OK | - | 276 | `{}` |
| 148 | aim (inquadratura complessiva) | - | - | OK | - | 18887 | `{"screen":[952,487],"viewAngleDeg":0.1,"distance":6.5}` |
| 149 | generate-image | - | - | OK | - | 1666 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\screenshot...` |
| 150 | aim | - | - | OK | - | 3651 | `{"screen":[951.4,487.9],"viewAngleDeg":0.1,"distance":5.497}` |
| 151 | generate-image | - | - | OK | - | 1229 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-1-placca-spigolo\\screenshot...` |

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
- [screenshots/51-ko8-move-drag-free-Hold6.png](screenshots/51-ko8-move-drag-free-Hold6.png) — KO move-drag-free Hold6 piede trascinato sullo stesso punto T occupato dalla jug: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/52-ko9-move-drag-free-Hold6.png](screenshots/52-ko9-move-drag-free-Hold6.png) — KO move-drag-free Hold6 piede trascinato sullo stesso punto T occupato dalla jug: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/53-ko10-move-drag-free-Hold6.png](screenshots/53-ko10-move-drag-free-Hold6.png) — KO move-drag-free Hold6 piede trascinato sullo stesso punto T occupato dalla jug: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/54-ko11-attach-Hold6.png](screenshots/54-ko11-attach-Hold6.png) — KO attach Hold6 aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 1/5: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/55-ko12-attach-Hold6.png](screenshots/55-ko12-attach-Hold6.png) — KO attach Hold6 aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 2/5: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/56-ko13-attach-Hold6.png](screenshots/56-ko13-attach-Hold6.png) — KO attach Hold6 aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 3/5: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/57-ko14-attach-Hold6.png](screenshots/57-ko14-attach-Hold6.png) — KO attach Hold6 aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 4/5: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/58-ko15-attach-Hold6.png](screenshots/58-ko15-attach-Hold6.png) — KO attach Hold6 aggancio con contatto COINCIDENTE (stesso pixel, stessa camera) 5/5: rifiuto atteso: hold-collision (rifiuto atteso)
- [screenshots/59-coincidente-aggancio-5x.png](screenshots/59-coincidente-aggancio-5x.png) — Dopo 5 tentativi di agganciare Hold6 sullo stesso punto di Hold1
- [screenshots/60-aggancio-bordo-sinistro.png](screenshots/60-aggancio-bordo-sinistro.png) — Piede agganciato sul bordo sinistro libero
- [screenshots/61-piede-tetto-prisma.png](screenshots/61-piede-tetto-prisma.png) — Piede sulla faccia superiore orizzontale del prisma
- [screenshots/62-dopo-rimuovi.png](screenshots/62-dopo-rimuovi.png) — Hold16 rimossa: torna nel catalogo
- [screenshots/63-riuso-sotto-prisma.png](screenshots/63-riuso-sotto-prisma.png) — Tacca sulla faccia inferiore del prisma (vista dal basso)
- [screenshots/64-ko16-use-Hold1.png](screenshots/64-ko16-use-Hold1.png) — KO use Hold1 secondo esemplare dello stesso modello (Hold1 gia in scena): not-in-catalog (rifiuto atteso)
- [screenshots/67-aggancio-in-corso.png](screenshots/67-aggancio-in-corso.png) — Modalita aggancio attiva (shadow gialla sotto il puntatore) prima di Escape
- [screenshots/68-zoom-massimo-piede.png](screenshots/68-zoom-massimo-piede.png) — Zoom massimo su piede piccolo con popup
- [screenshots/69-finale-fronte.png](screenshots/69-finale-fronte.png) — Stato finale: vista frontale
- [screenshots/guida-fronte.jpg](screenshots/guida-fronte.jpg) — JPG esportato: vista frontale
- [screenshots/70-finale-destra.png](screenshots/70-finale-destra.png) — Stato finale: vista dal lato destro
- [screenshots/guida-destra.jpg](screenshots/guida-destra.jpg) — JPG esportato: vista lato destro

## Esito dopo le correzioni (2026-12-09)

Riesecuzione di `scenario.mjs` contro l'app con le correzioni `DEC-030`/`DEC-031` (backend `api-publish-2`, 4 pareti in parallelo come nella prima tornata). Due esecuzioni complete: la prima con il kit adeguato, la seconda (quella di `REPORT.md`, `results.json`, `screenshots/`) dopo due ritocchi del kit nei soli rami di errore (`select`, `moveDragFree`). I risultati precedenti sono in `results-prima.json`, `REPORT-prima.md`, `screenshots-prima/`.

### Numeri prima/dopo

| | Prima | Dopo (esec. 1) | Dopo (esec. 2, riferimento) |
|---|---|---|---|
| Azioni | 147 | 151 | 151 |
| Riuscite | 135 | 135 | 135 |
| Esiti KO | 12 | 16 | 16 |
| Rifiuti per motivo | hold-collision 8, no-surface 2, normal-limit 1, not-in-catalog 1 | hold-collision 12, no-surface 2, normal-limit 1, not-in-catalog 1 | hold-collision 12, no-surface 2, normal-limit 1, not-in-catalog 1 |
| Errori console/rete | 0 | 0 | 0 |
| Durata totale | 452 s | 654 s | 560 s |
| `Utilizza` riusciti / con presa in vista e popup visibile | 21 / non misurato | 21 / 21 | 21 / 21 |

Le 4 azioni in più sono la nuova misura del contatto coincidente (5 `Aggancia` sullo stesso pixel con la camera ferma, più 1 riaggancio della jug e 1 sgancio) al posto dei 2 click e del recupero della presa inglobata, che non servono più. Tutti i 16 KO sono rifiuti attesi o arresti al bordo. La parete è più lenta di prima (+108 s nell'esecuzione 2): `attach` 209 s contro 170 s (35 agganci contro 29), `focus` 115 s contro 96 s. Qui la ricerca della presa appena inserita non pesava nemmeno prima (0 azioni di ricerca). Il motivo del rallentamento non è stato isolato.

### Difetti della prima analisi

| Id | Difetto | Stato | Evidenza (esecuzione 2) |
|---|---|---|---|
| D1 | Sovrapposizione accettata con contatto coincidente | **RISOLTO** | Drag del piede sullo stesso punto della jug: 3 rifiuti su 3 `hold-collision` (#108, #110, #112; la candidata dista 0,000 / 0,193 / 0,366 mm dal contatto della jug, penetrazione 14,62 mm). `Aggancia` sullo stesso pixel con la camera ferma: 5 rifiuti su 5 (#116–#120). Contatti identici bit per bit al 1° tentativo (0,000 µm), a 0,056 µm nei successivi; penetrazione 14,07–14,62 mm. Prima: accettato 1 volta su 3 nello scenario e 4 su 6 nella prova dedicata. Nelle due esecuzioni: 16 tentativi su 16 rifiutati. Non compaiono più i KO "presa inglobata" (#113, #114 di prima). |
| L1 | Nessun controllo di appoggio oltre bordi/pavimento/spigolo | **LIMITE NOTO NON AFFRONTATO**, invariato | Listello a click fino a y=3,898 su bordo 3,9 (`32-listello-bordo-alto`: metà presa nel vuoto); piede a y=0,000; pinza sull'angolo libero `committed` in [1,647, 0,018, -1,444]; piede a 7 mm dal bordo sinistro `applied`. |
| L2 | I click non attraversano spigoli e raccordi | **LIMITE NOTO**, messaggio migliorato (PARZIALE) | #87 `normal-limit` dopo 16/25 click, ora con il messaggio "Cambio di inclinazione raggiunto: per passare su un'altra faccia usa il trascinamento.". Il drag libero attraversa sempre (spigolo, pannello→volume, volume→pannello: tutti `committed`). |
| L3 | La freccia "su" copre il 43% di `Sgancia` | **RISOLTO** | Misura DOM in 6 stati (piede in idle/Sposta/Ruota, macro in Ruota/Sposta, pinza in Sposta): sovrapposizioni "nessuna", nessun centro di pulsante coperto, nessun elemento fuori dal canvas. Visivo: `24-frecce-piede`, `30-frecce-macro` (popup in una fascia separata sopra la freccia ↑). |
| — | Zoom minimo 0,195 m (5% della parete) | **RISOLTO** (correzione 8) | `focusHold` a 0,05 m: distanza camera-target 0,050 m. |
| — | Prese di 2–4 cm poco visibili nel JPG | **LIMITE NOTO NON AFFRONTATO**, invariato | `guida-fronte.jpg`: i piedi in basso sono punti di circa 10 px su 2560. |

### Verifica visiva (screenshot aperti)

- `30-frecce-macro`: popup sopra la freccia ↑, frecce attorno al macro, nessuna sovrapposizione.
- `32-listello-bordo-alto`: il listello sporge oltre il bordo alto (L1 confermato).
- `guida-fronte.jpg`: prese appoggiate, nessun overlay, piedi minuscoli.

### Modifiche allo scenario

- Drag coincidente: dopo ogni tentativo una nota con la distanza fra il contatto della jug e la posa candidata e con la penetrazione misurata. Con il drag a offset conservato "stesso pixel" non garantisce più contatti identici bit per bit.
- Nuovo blocco "contatto coincidente bit per bit": jug agganciata su T0, poi 5 `Aggancia` del piede sullo stesso pixel con `aim: false`.
- Zoom massimo richiesto 0,05 m invece di 0,15 m.

### Non coperto

Questa parete non misura l'orientamento all'aggancio né la selezione attraverso la parete (sono misurati sulle pareti 2, 3 e 4).


## Analisi originale (prima delle correzioni, storico)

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
