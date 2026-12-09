// Raccoglie gli esiti di uno scenario in `<root>/results.json` e `<root>/REPORT.md`.
import { writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * @param {object} options
 * @param {string} options.root root asset della parete
 * @param {string} options.scenario nome dello scenario
 * @param {object} [options.wall] risultato di buildWall/writeWall/loadWall (per raggruppare per pannello/volume)
 * @param {Array<object>} [options.holds] risultato di generateHolds/loadHolds (per raggruppare per tipo)
 */
export function createReport({ root, scenario, wall, holds = [] }) {
  const startedAt = new Date();
  const rows = [];
  const shots = [];
  const notes = [];
  const defects = [];
  const typeOf = (holdId) => holds.find((hold) => hold.id === holdId)?.type ?? null;
  const surfaceOf = (faceId) => {
    const face = faceId && wall?.faces.find((item) => item.id === faceId);
    return face ? { faceId, kind: face.kind, owner: face.owner, tiltDeg: face.tiltDeg } : null;
  };
  const report = {
    /**
     * Registra l'esito di un'azione di user-sim. `context` opzionale: { faceId, label }.
     * Restituisce l'esito stesso, cosi si puo scrivere `const r = report.add(await sim.attachAt(...), {...})`.
     */
    add(entry, context = {}) {
      const faceId = context.faceId ?? entry.detail?.faceId ?? null;
      rows.push({
        n: rows.length + 1, action: entry.action, holdId: entry.holdId, holdType: typeOf(entry.holdId),
        surface: surfaceOf(faceId), label: context.label ?? null,
        ok: entry.ok, reason: entry.reason, ms: entry.ms, detail: entry.detail, newErrors: entry.newErrors ?? [],
      });
      return entry;
    },
    /** Registra uno screenshot (percorso assoluto) con didascalia. */
    shot(path, caption = '') { shots.push({ path: relative(root, path).replaceAll('\\', '/'), caption }); return path; },
    /** Nota libera (osservazione dello scenario). */
    note(text) { notes.push(text); },
    /** Difetto o limite dell'APPLICAZIONE, con repro. */
    defect(title, repro) { defects.push({ title, repro }); },
    /** Scrive results.json e REPORT.md; `errors` = sim.errors. */
    finish({ errors = [] } = {}) {
      const group = (keyOf, filter = () => true) => {
        const map = new Map();
        for (const row of rows.filter(filter)) {
          const key = keyOf(row);
          if (key === null || key === undefined) continue;
          const item = map.get(key) ?? { key, total: 0, ok: 0, reasons: {} };
          item.total += 1;
          if (row.ok) item.ok += 1; else item.reasons[row.reason ?? '?'] = (item.reasons[row.reason ?? '?'] ?? 0) + 1;
          map.set(key, item);
        }
        return [...map.values()];
      };
      const isUserAction = (row) => !['open', 'aim', 'focus', 'orbit', 'zoom', 'pan', 'select'].includes(row.action);
      const summary = {
        actions: rows.length,
        ok: rows.filter((row) => row.ok).length,
        byAction: group((row) => row.action.split(':')[0]),
        byHoldType: group((row) => row.holdType, isUserAction),
        byHoldTypeAttach: group((row) => row.holdType, (row) => row.action === 'attach'),
        bySurface: group((row) => (row.surface ? `${row.surface.kind} ${row.surface.owner}` : null)),
        byFace: group((row) => row.surface?.faceId),
        reasons: group((row) => row.reason, (row) => !row.ok),
        errors: errors.length,
      };
      const results = {
        scenario, startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(),
        wall: wall ? { name: wall.name, faces: wall.faces.length, triangles: wall.triangles.length / 9, bounds: wall.bounds, warnings: wall.warnings } : null,
        holds, summary, actions: rows, errors, screenshots: shots, notes, defects,
      };
      writeFileSync(join(root, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);

      const rate = (item) => `${item.ok}/${item.total} (${Math.round((100 * item.ok) / item.total)}%)`;
      const reasons = (item) => Object.entries(item.reasons).map(([reason, count]) => `${reason}×${count}`).join(', ') || '-';
      const table = (title, items, label) => (items.length === 0 ? [] : [
        `### ${title}`, '', `| ${label} | Successi | Motivi di rifiuto |`, '|---|---|---|',
        ...items.map((item) => `| ${item.key} | ${rate(item)} | ${reasons(item)} |`), '',
      ]);
      const short = (detail) => {
        const text = JSON.stringify(detail ?? {});
        return (text.length > 160 ? `${text.slice(0, 157)}...` : text).replaceAll('|', '\\|');
      };
      const lines = [
        `# Report scenario: ${scenario}`, '',
        `- Root: \`${root}\``,
        `- Eseguito: ${startedAt.toISOString()} → ${results.finishedAt}`,
        `- Azioni: ${summary.ok}/${summary.actions} riuscite; errori console/rete: ${errors.length}`,
        ...(wall ? [`- Parete: ${wall.faces.length} facce, ${wall.triangles.length / 9} triangoli, dimensioni ${wall.bounds.size.map((value) => value.toFixed(2)).join(' × ')} m`] : []),
        ...(wall?.warnings.length ? wall.warnings.map((warning) => `- Avviso parete: ${warning}`) : []),
        '',
        '## Tassi di successo', '',
        ...table('Per azione', summary.byAction, 'Azione'),
        ...table('Per tipo di presa (azioni utente)', summary.byHoldType, 'Tipo'),
        ...table('Aggancio per tipo di presa', summary.byHoldTypeAttach, 'Tipo'),
        ...table('Per pannello / volume', summary.bySurface, 'Superficie'),
        ...table('Motivi di rifiuto', summary.reasons.map((item) => ({ ...item, ok: 0 })), 'Motivo'),
        ...(defects.length ? ['## Difetti / limiti dell\'applicazione', '', ...defects.flatMap((defect, index) => [`${index + 1}. **${defect.title}**`, `   - Repro: ${defect.repro}`]), ''] : []),
        ...(notes.length ? ['## Note', '', ...notes.map((note) => `- ${note}`), ''] : []),
        '## Prese', '', '| Id | Tipo | Difficile | Dimensioni (m) |', '|---|---|---|---|',
        ...holds.map((hold) => `| ${hold.id} | ${hold.type} | ${hold.hard ? 'si' : 'no'} | ${hold.size.join(' × ')} |`), '',
        '## Azioni', '', '| # | Azione | Presa | Superficie | Esito | Motivo | ms | Dettaglio |', '|---|---|---|---|---|---|---|---|',
        ...rows.map((row) => `| ${row.n} | ${row.action}${row.label ? ` (${row.label})` : ''} | ${row.holdId ? `${row.holdId} ${row.holdType ?? ''}` : '-'} | ${row.surface?.faceId ?? '-'} | ${row.ok ? 'OK' : 'KO'} | ${row.reason ?? '-'} | ${row.ms} | \`${short(row.detail)}\` |`),
        '',
        '## Errori console / rete', '',
        ...(errors.length ? errors.map((error) => `- \`${error.kind}\` ${error.at}: ${error.text.replaceAll('\n', ' ')}`) : ['Nessuno.']),
        '',
        '## Screenshot', '',
        ...(shots.length ? shots.map((shot) => `- [${shot.path}](${shot.path})${shot.caption ? ` — ${shot.caption}` : ''}`) : ['Nessuno.']),
        '',
      ];
      writeFileSync(join(root, 'REPORT.md'), lines.join('\n'));
      return results;
    },
  };
  return report;
}
