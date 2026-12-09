# Improvement main app - esito (2026-12-09)

Branch `improvement-main-app`. Obiettivo: rendere l'applicazione usabile e consistente con molti tipi di prese e pareti, dopo la chiusura v0.0.1. Decisioni di riferimento: `DEC-030` e `DEC-031` in [open decisions](../sdd-specs/05-open-decisions-guidate.md); stato e limiti in [stato versione](../sdd-specs/06-stato-versione-v0.0.1.md).

## Metodo

Una sessione di supervisione ha coordinato agenti separati per: analisi del frontend, analisi di backend e pulizia, congruenza SDD/codice, costruzione del kit di test, quattro campagne di test su pareti nuove, correzioni backend, correzioni frontend, rimozione del codice legacy, allineamento delle specifiche, riesecuzione dei test. Ogni consegna e stata riverificata dal supervisore con le suite prima del commit.

## Interventi

| Area | Contenuto |
|---|---|
| Backend | Hull sulla sola scena di default; caricamento GLB senza validazione Strict; limite 2048 vertici; rifiuto di geometrie degeneri; `generatorVersion`; `colliderFailureReason`; warning di discovery; `no-cache` ed ETag |
| Frontend | Presa nuova nel campo visivo; collisione a contatto coincidente; motivo corretto all'arresto; nessuna selezione attraverso la parete; drag senza salto; popup e frecce senza sovrapposizioni; orientamento ancorato alla verticale; avvio con centro parete vuoto; zoom ravvicinato; controlli su pivot e scala con solo messaggio |
| Pulizia | 19 report storici non referenziati, script orfano, `source/backend/Data`, codice dello snap automatico e character controller con i relativi test |
| Specifiche | Requisiti, design tecnico, tracciabilita e stato versione allineati al codice; refuso `sdd_instructions.md` |
| Test | Kit in [test-walls](../test-walls/README.md) e quattro pareti con 20 prese procedurali ciascuna |

## Verifiche finali

| Suite | Chiusura v0.0.1 | Dopo gli interventi |
|---|---:|---:|
| Backend xUnit | 110 | 138 |
| Frontend Vitest | 447 | 539 |
| E2E Chromium | 57 | 59 |

Build frontend, gate documentale e gate di tracciabilita superati. Backend e Vitest rieseguiti dal supervisore; l'esito E2E e quello riportato dall'agente che ha eseguito la suite.

## Test sulle quattro pareti

Confronto prima/dopo, misure e comandi per riaprire le pareti in [ESITO-CONFRONTO](../test-walls/ESITO-CONFRONTO.md).

| Parete | Riuscite prima | Riuscite dopo |
|---|---:|---:|
| Placca con spigolo | 135/147 | 135/151 |
| Strapiombo tipo board | 145/152 | 123/130 |
| Diedro con tetto | 121/129 | 120/129 |
| Prua con macro | 138/147 | 120/128 |

I rifiuti residui sono in massima parte attesi (collisioni volute, riuso di un modello gia in scena). Zero errori console o di rete in tutte le esecuzioni.

## Punti aperti

| Punto | Stato |
|---|---|
| Frecce lontane da una presa grande ruotata (rettangolo allineato allo schermo) | Non risolto |
| Drag della freccia oltre uno spigolo: salto sulla faccia vista di scorcio | Non risolto |
| Aggancio con il raggio centrale esattamente su un lato condiviso fra due triangoli: la shadow sparisce e il commit usa i campioni periferici (scarto osservato 25,9 mm) | Difetto emerso nel rilancio, non corretto |
| Tempo di aggancio aumentato su tre pareti su quattro nel rilancio | Causa non isolata |
| Nessun controllo di appoggio oltre bordi e pavimento | Limite noto |
| Click da 1 cm che non attraversano spigoli e cambi di faccia | Limite noto, il messaggio suggerisce il trascinamento |
| Prese di 2-4 cm poco visibili nel JPG d'insieme | Limite noto |
| Una sola parete per installazione, nessun hot reload degli asset | Limite noto |
