# Report scenario: smoke

- Root: `C:\Sviluppo\DEV.TEST-the-route-setter-beta-improvement-main-app\gpt-5.6-sol\the-route-setter-beta\test-walls\wall-0-smoke`
- Eseguito: 2026-12-09T21:52:31.878Z → 2026-12-09T21:54:47.374Z
- Azioni: 35/35 riuscite; errori console/rete: 0
- Parete: 7 facce, 41 triangoli, dimensioni 6.00 × 3.00 × 1.03 m

## Tassi di successo

### Per azione

| Azione | Successi | Motivi di rifiuto |
|---|---|---|
| open | 1/1 (100%) | - |
| use | 5/5 (100%) | - |
| attach | 5/5 (100%) | - |
| focus | 6/6 (100%) | - |
| orbit | 4/4 (100%) | - |
| move-click | 2/2 (100%) | - |
| move-drag-arrow | 1/1 (100%) | - |
| move-drag-free | 2/2 (100%) | - |
| aim | 2/2 (100%) | - |
| rotate-click | 1/1 (100%) | - |
| rotate-drag | 1/1 (100%) | - |
| details | 1/1 (100%) | - |
| detach | 1/1 (100%) | - |
| remove | 1/1 (100%) | - |
| escape | 1/1 (100%) | - |
| generate-image | 1/1 (100%) | - |

### Per tipo di presa (azioni utente)

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| jug | 6/6 (100%) | - |
| crimp | 4/4 (100%) | - |
| sloper | 2/2 (100%) | - |
| foot | 3/3 (100%) | - |
| pinch | 5/5 (100%) | - |

### Aggancio per tipo di presa

| Tipo | Successi | Motivi di rifiuto |
|---|---|---|
| jug | 1/1 (100%) | - |
| crimp | 1/1 (100%) | - |
| sloper | 1/1 (100%) | - |
| foot | 1/1 (100%) | - |
| pinch | 1/1 (100%) | - |

### Per pannello / volume

| Superficie | Successi | Motivi di rifiuto |
|---|---|---|
| panel V | 2/2 (100%) | - |
| panel S | 3/3 (100%) | - |
| volume-face PIR | 1/1 (100%) | - |

## Note

- Collider: Hold1=Ready, Hold2=Ready, Hold3=Ready, Hold4=Ready, Hold5=Ready

## Prese

| Id | Tipo | Difficile | Dimensioni (m) |
|---|---|---|---|
| Hold1 | jug | no | 0.1303 × 0.0845 × 0.0624 |
| Hold2 | crimp | no | 0.107 × 0.0594 × 0.0445 |
| Hold3 | sloper | no | 0.2151 × 0.1593 × 0.0446 |
| Hold4 | foot | no | 0.0278 × 0.0271 × 0.0136 |
| Hold5 | pinch | no | 0.0684 × 0.2336 × 0.0519 |

## Azioni

| # | Azione | Presa | Superficie | Esito | Motivo | ms | Dettaglio |
|---|---|---|---|---|---|---|---|
| 1 | open | - | - | OK | - | 509 | `{"triMeshTriangles":41,"wallCenter":[0,1.5,0.513],"wallMaxDimension":6,"catalogCount":5}` |
| 2 | use | Hold1 jug | - | OK | - | 414 | `{"spawnCandidateIndex":0,"selected":true,"position":[0,1.5924,2.5444],"inView":true,"menuVisible":true,"cameraToHoldM":8.528}` |
| 3 | attach | Hold1 jug | V/0 | OK | - | 4045 | `{"status":"applied","message":"Presa agganciata.","requested":[-2.4,0.9,0],"faceId":"V/0","viewAngleDeg":0.2,"cameraDistance":2.501,"shadowVisible":true,"con...` |
| 4 | use | Hold2 crimp | - | OK | - | 407 | `{"spawnCandidateIndex":0,"selected":true,"position":[-2.3942,0.9056,1.0005],"inView":true,"menuVisible":true,"cameraToHoldM":1.501}` |
| 5 | attach | Hold2 crimp | S/0 | OK | - | 8890 | `{"status":"applied","message":"Presa agganciata.","requested":[1.5,1.4095,0.513],"faceId":"S/0","viewAngleDeg":0.1,"cameraDistance":2.499,"shadowVisible":tru...` |
| 6 | use | Hold3 sloper | - | OK | - | 393 | `{"spawnCandidateIndex":0,"selected":true,"position":[1.5009,1.0684,1.4528],"inView":true,"menuVisible":true,"cameraToHoldM":1.5}` |
| 7 | attach | Hold3 sloper | PIR/1 | OK | - | 6315 | `{"status":"applied","message":"Presa agganciata.","requested":[-1.15,1.75,0.12],"faceId":"PIR/1","viewAngleDeg":0.1,"cameraDistance":2.516,"shadowVisible":tr...` |
| 8 | use | Hold4 foot | - | OK | - | 386 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.5185,1.75,0.9038],"inView":true,"menuVisible":true,"cameraToHoldM":1.51}` |
| 9 | attach | Hold4 foot | V/0 | OK | - | 4058 | `{"status":"applied","message":"Presa agganciata.","requested":[-0.6,0.75,0],"faceId":"V/0","viewAngleDeg":0.1,"cameraDistance":2.501,"shadowVisible":true,"co...` |
| 10 | use | Hold5 pinch | - | OK | - | 401 | `{"spawnCandidateIndex":0,"selected":true,"position":[-0.5991,0.75,1.0006],"inView":true,"menuVisible":true,"cameraToHoldM":1.501}` |
| 11 | attach | Hold5 pinch | S/0 | OK | - | 7594 | `{"status":"applied","message":"Presa agganciata.","requested":[0.9,2.1143,0.7695],"faceId":"S/0","viewAngleDeg":0,"cameraDistance":2.5,"shadowVisible":true,"...` |
| 12 | focus | Hold1 jug | - | OK | - | 8135 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.8}` |
| 13 | orbit | - | - | OK | - | 618 | `{"camera":[-1.612,0.9,0.139]}` |
| 14 | focus | Hold2 crimp | - | OK | - | 9371 | `{"screen":[952,489.5],"viewAngleDeg":0.1,"distance":0.8}` |
| 15 | orbit | - | - | OK | - | 710 | `{"camera":[2.241,1.137,0.644]}` |
| 16 | focus | Hold3 sloper | - | OK | - | 11798 | `{"screen":[952,487.7],"viewAngleDeg":0.1,"distance":0.802}` |
| 17 | orbit | - | - | OK | - | 579 | `{"camera":[-1.564,1.75,0.806]}` |
| 18 | focus | Hold5 pinch | - | OK | - | 15223 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":0.8}` |
| 19 | orbit | - | - | OK | - | 652 | `{"camera":[0.161,1.841,0.902]}` |
| 20 | focus | Hold1 jug | - | OK | - | 14088 | `{"screen":[951.3,487.4],"viewAngleDeg":0.1,"distance":1.499}` |
| 21 | move-click:right | Hold1 jug | - | OK | - | 879 | `{"status":"applied","requested":5,"applied":5,"movedMm":50,"results":["applied"]}` |
| 22 | move-click:up | Hold1 jug | - | OK | - | 345 | `{"status":"applied","requested":3,"applied":3,"movedMm":30,"results":["applied"]}` |
| 23 | move-drag-arrow:left | Hold1 jug | - | OK | - | 841 | `{"status":"committed","message":"Spostamento applicato.","pixels":90,"previewActive":true,"shadowVisible":true,"movedMm":125.56}` |
| 24 | move-drag-free | Hold1 jug | - | OK | - | 993 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.4,"movedMm":187.05}` |
| 25 | aim | - | - | OK | - | 7905 | `{"screen":[954.5,487.4],"viewAngleDeg":0.1,"distance":4.001}` |
| 26 | move-drag-free (cambio pannello V→S) | Hold4 foot | S/0 | OK | - | 1047 | `{"status":"committed","message":"Spostamento applicato.","shadowVisible":true,"grabOffsetPx":0.5,"movedMm":1098.22,"positionErrorMm":1.4,"normalErrorDeg":0}` |
| 27 | focus | Hold5 pinch | - | OK | - | 4814 | `{"screen":[952,487.7],"viewAngleDeg":0,"distance":1.59}` |
| 28 | rotate-click:clockwise | Hold5 pinch | - | OK | - | 1187 | `{"status":"applied","requested":10,"applied":10,"twistDeltaDeg":-10}` |
| 29 | rotate-drag | Hold5 pinch | - | OK | - | 946 | `{"status":"committed","message":"Rotazione applicata.","requestedDeg":60,"previewDeg":-59.99999999999999,"twistDeltaDeg":-60}` |
| 30 | details | Hold5 pinch | - | OK | - | 887 | `{"screenshot":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-0-smoke\\screenshots\\...` |
| 31 | detach | Hold2 crimp | - | OK | - | 7261 | `{"status":"applied","message":"Presa sganciata."}` |
| 32 | remove | Hold2 crimp | - | OK | - | 282 | `{"feedback":"Hold2 riportata nel catalogo."}` |
| 33 | escape | - | - | OK | - | 104 | `{}` |
| 34 | aim | - | - | OK | - | 6174 | `{"screen":[950.6,487.2],"viewAngleDeg":0.1,"distance":8}` |
| 35 | generate-image | - | - | OK | - | 960 | `{"path":"C:\\Sviluppo\\DEV.TEST-the-route-setter-beta-improvement-main-app\\gpt-5.6-sol\\the-route-setter-beta\\test-walls\\wall-0-smoke\\screenshots\\guida....` |

## Errori console / rete

Nessuno.

## Screenshot

- [screenshots/01-parete-caricata.png](screenshots/01-parete-caricata.png) — Parete appena caricata
- [screenshots/02-aggancio-Hold1.png](screenshots/02-aggancio-Hold1.png) — Hold1 agganciata su V/0
- [screenshots/03-aggancio-Hold2.png](screenshots/03-aggancio-Hold2.png) — Hold2 agganciata su S/0
- [screenshots/04-aggancio-Hold3.png](screenshots/04-aggancio-Hold3.png) — Hold3 agganciata su PIR/1
- [screenshots/05-aggancio-Hold4.png](screenshots/05-aggancio-Hold4.png) — Hold4 agganciata su V/0
- [screenshots/06-aggancio-Hold5.png](screenshots/06-aggancio-Hold5.png) — Hold5 agganciata su S/0
- [screenshots/07-fronte-Hold1.png](screenshots/07-fronte-Hold1.png) — Hold1 vista di fronte da 0.8 m
- [screenshots/08-profilo-Hold1.png](screenshots/08-profilo-Hold1.png) — Hold1 vista di profilo
- [screenshots/09-fronte-Hold2.png](screenshots/09-fronte-Hold2.png) — Hold2 vista di fronte da 0.8 m
- [screenshots/10-profilo-Hold2.png](screenshots/10-profilo-Hold2.png) — Hold2 vista di profilo
- [screenshots/11-fronte-Hold3.png](screenshots/11-fronte-Hold3.png) — Hold3 vista di fronte da 0.8 m
- [screenshots/12-profilo-Hold3.png](screenshots/12-profilo-Hold3.png) — Hold3 vista di profilo
- [screenshots/13-fronte-Hold5.png](screenshots/13-fronte-Hold5.png) — Hold5 vista di fronte da 0.8 m
- [screenshots/14-profilo-Hold5.png](screenshots/14-profilo-Hold5.png) — Hold5 vista di profilo
- [screenshots/15-dopo-sposta.png](screenshots/15-dopo-sposta.png) — Hold1 dopo click, drag freccia e drag libero
- [screenshots/16-drag-fra-pannelli.png](screenshots/16-drag-fra-pannelli.png) — Hold4 trascinata dal verticale allo strapiombo
- [screenshots/17-dopo-ruota.png](screenshots/17-dopo-ruota.png) — Hold5 ruotata
- [screenshots/19-dopo-sgancia.png](screenshots/19-dopo-sgancia.png) — Hold2 sganciata
- [screenshots/guida.jpg](screenshots/guida.jpg) — JPG prodotto da Genera immagine
- [screenshots/20-finale.png](screenshots/20-finale.png) — Stato finale
