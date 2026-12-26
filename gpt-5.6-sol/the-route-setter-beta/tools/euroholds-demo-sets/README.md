# euroholds-demo-sets

Genera nove set dimostrativi (47 prese) ispirati a prodotti Euroholds, con zone lucide e zone in grip. Solo per demo: le forme
sono ricostruite dalle foto del sito, senza logo, e non sono adatte alla produzione. Forme e marchi sono di Euroholds.

| Set | Prese | Finitura | Scala |
|---|---|---|---|
| 4Drops A, 4Drops B | 4 + 4 | bianco lucido, cupola nera in grip | misure pubblicate |
| Ridges A Dualtex | 3 | bianco lucido, zona blu in grip | misure pubblicate |
| Hulks 1 Dualtex | 4 | giallo lucido, conca in grip | misure pubblicate |
| Silex Dualtex | 9 | rosso lucido e grip | stimata dal peso |
| Cutlass Dualtex | 8 | bianco lucido, rosso in grip | stimata dal peso |
| Ridges B, Hulks 2 | 4 + 4 | solo grip | misure pubblicate |
| Pleiades Sisters | 7 | solo grip | stimata dal peso |

- `sets.json`: nome, descrizione, colori e parametri di ogni set.
- `tracce.json`, `tracce-2.json`: contorni, creste, profili e fori ricalcati dalle foto (pixel), con le misure in mm se pubblicate.
- `build.py`: genera GLB, `hold.json` e `set.json`. Richiede Python con `numpy scipy pillow shapely manifold3d`.
- `thumbnails.mjs`: crea le miniature con il codice dell'applicazione; richiede il frontend avviato su `127.0.0.1:5173`.

```powershell
python build.py <cartella di uscita> [idSet ...]
node thumbnails.mjs <percorso assoluto di source/frontend> <cartella di uscita>
```

Copiare poi le cartelle dei set in `hold-sets/` (non versionata) e riavviare il backend, che genera i collider.
Per cambiare un colore basta modificare `colors` in `sets.json` e rigenerare il set.
Le prese lucide usano rugosita 0,1: l'applicazione aggiunge i riflessi ai materiali sotto 0,4 (`glossEnvironment.ts`).
