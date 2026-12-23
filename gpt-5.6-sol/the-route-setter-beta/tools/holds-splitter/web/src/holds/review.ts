import type { HoldPatch, HoldStatus, HoldSummary, LocalCorrection, ReconstructionSettings } from '../api/types';
import { formatNumber } from '../format';
import type { Built } from '../identify/requests';

/** Limiti dei ritocchi, gli stessi di <code>HoldCatalog.Limits</code> sul server. */
export const LIMITS = {
  minCutHeightMm: 0.5,
  maxCutHeightMm: 10,
  maxSmoothingIterations: 50,
  minTargetTriangles: 15_000,
  maxTargetTriangles: 30_000,
  minRadiusMm: 0.5,
  maxRadiusMm: 40,
  maxCorrections: 40,
} as const;

/** Soglie degli indicatori di qualità della griglia. */
export const QUALITY = {
  /** Oltre questa frazione di superficie ricostruita la presa va guardata. */
  reconstructedAreaRatio: 0.15,
  /** Oltre questa frazione di celle senza dati la presa va guardata. */
  noDataFraction: 0.1,
} as const;

const statusLabels: Record<HoldStatus, string> = {
  valid: 'valida',
  toReview: 'da rivedere',
  discarded: 'scartata',
};

/** Stato di una presa in italiano. */
export function describeStatus(hold: Pick<HoldSummary, 'status' | 'extracted' | 'hasReconstruction'>): string {
  if (!hold.extracted) return 'da estrarre';
  if (!hold.hasReconstruction || !hold.status) return 'da ricostruire';
  return statusLabels[hold.status];
}

/** Filtri della griglia delle prese. */
export type HoldFilter = 'all' | HoldStatus | 'pending';

export const FILTERS: { value: HoldFilter; label: string }[] = [
  { value: 'all', label: 'Tutte' },
  { value: 'valid', label: 'Valide' },
  { value: 'toReview', label: 'Da rivedere' },
  { value: 'discarded', label: 'Scartate' },
  { value: 'pending', label: 'Da estrarre o ricostruire' },
];

/** Presa da (ri)estrarre o (ri)costruire: regione cambiata, mai ricostruita o con ritocchi non applicati. */
export function isPending(hold: HoldSummary): boolean {
  return !hold.extracted || !hold.upToDate || !hold.hasReconstruction || hold.pendingChanges;
}

/** Prese che soddisfano il filtro. */
export function filterHolds(holds: readonly HoldSummary[], filter: HoldFilter): HoldSummary[] {
  switch (filter) {
    case 'all':
      return [...holds];
    case 'pending':
      return holds.filter(isPending);
    default:
      return holds.filter((hold) => hold.hasReconstruction && hold.upToDate && hold.status === filter);
  }
}

/** Numero di prese per filtro. */
export function countByFilter(holds: readonly HoldSummary[]): Record<HoldFilter, number> {
  const result = {} as Record<HoldFilter, number>;
  for (const { value } of FILTERS) {
    result[value] = filterHolds(holds, value).length;
  }
  return result;
}

/** Indicatore di qualità mostrato sulla scheda di una presa. */
export interface QualityIndicator {
  level: 'info' | 'warning';
  text: string;
}

/**
 * Indicatori di qualità (§6.8): superficie ricostruita, controlli non superati, celle senza dati, contatto con il bordo
 * del pannello, bordi aperti, modifiche non ancora applicate.
 */
export function qualityIndicators(hold: HoldSummary): QualityIndicator[] {
  const result: QualityIndicator[] = [];
  const glossyFill = hold.glossyFill?.applied ? hold.glossyFill : null;
  if (glossyFill && glossyFill.reconstructedAreaRatioOutsideFill != null) {
    // Zona lucida resa superficie tesa: è voluta, la soglia vale per la sola superficie inventata fuori dalla zona.
    const outside = glossyFill.reconstructedAreaRatioOutsideFill;
    result.push({
      level: outside > QUALITY.reconstructedAreaRatio ? 'warning' : 'info',
      text: `Ricostruita fuori dalla zona lucida ${formatNumber(outside * 100, 1)}%`,
    });
    result.push({ level: 'info', text: `Zona lucida tesa ${formatNumber((glossyFill.filledSurfaceAreaRatio ?? 0) * 100, 1)}%` });
  } else if (hold.reconstructedAreaRatio != null) {
    result.push({
      level: hold.reconstructedAreaRatio > QUALITY.reconstructedAreaRatio ? 'warning' : 'info',
      text: `Ricostruita ${formatNumber(hold.reconstructedAreaRatio * 100, 1)}%`,
    });
  }
  if (hold.failedChecks.length > 0) {
    result.push({ level: 'warning', text: `Controlli non superati: ${hold.failedChecks.join(', ')}` });
  }
  if (hold.noDataFraction > 0) {
    result.push({
      level: hold.noDataFraction > QUALITY.noDataFraction ? 'warning' : 'info',
      text: `Senza dati ${formatNumber(hold.noDataFraction * 100, 1)}%`,
    });
  }
  if (hold.touchesBorder) {
    result.push({ level: 'warning', text: 'Tocca il bordo del pannello' });
  }
  if (hold.openBoundaries && hold.openBoundaries.count > 0) {
    // Bordi aperti della superficie misurata lontani dalla base: il contorno esterno dell'estrazione ne conta già uno,
    // quindi è un'informazione, non un avviso; i problemi veri li segnalano i controlli e la superficie ricostruita.
    result.push({ level: 'info', text: `Bordi aperti della scansione: ${hold.openBoundaries.count}` });
  }
  if (hold.extracted && !hold.upToDate) {
    result.push({ level: 'warning', text: 'Regione cambiata: da estrarre di nuovo' });
  } else if (hold.pendingChanges) {
    result.push({ level: 'warning', text: 'Messe a punto da applicare: rigenera la presa' });
  }
  if (hold.autoMerge) {
    result.push({ level: 'warning', text: `Unita automaticamente (${hold.autoMerge.parts} parti): da verificare` });
  }
  return result;
}

/** Misure in millimetri, ad esempio "62,0 × 51,3 × 20,1 mm". */
export function describeSize(size: readonly number[] | null | undefined): string {
  return size && size.length === 3 ? `${size.map((value) => formatNumber(value, 1)).join(' × ')} mm` : '—';
}

/** Colore CSS da un colore sRGB 0–255. */
export function cssColor(srgb: readonly number[] | null | undefined): string {
  return srgb && srgb.length >= 3 ? `rgb(${srgb[0]}, ${srgb[1]}, ${srgb[2]})` : 'transparent';
}

/** Numero scritto dall'utente, con virgola o punto decimale; null se vuoto, NaN se non valido. */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(/\s/g, '').replace(',', '.');
  if (normalized.length === 0) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : Number.NaN;
}

/** Testo dei campi del ritocco parametrico. */
export interface SettingsForm {
  cutHeightMm: string;
  smoothingIterations: string;
  targetTriangles: string;
}

/**
 * Corpo del PATCH dei parametri di ricostruzione: solo i valori cambiati rispetto a quelli attuali, controllati con
 * gli stessi limiti del server.
 */
export function settingsPatch(form: SettingsForm, current: ReconstructionSettings): Built<HoldPatch> {
  const body: HoldPatch = {};
  const cut = parseDecimal(form.cutHeightMm);
  if (cut === null || Number.isNaN(cut) || cut < LIMITS.minCutHeightMm || cut > LIMITS.maxCutHeightMm) {
    return { ok: false, error: `L'altezza del taglio deve essere tra ${formatNumber(LIMITS.minCutHeightMm, 1)} e ${formatNumber(LIMITS.maxCutHeightMm, 1)} mm.` };
  }
  const smoothing = parseDecimal(form.smoothingIterations);
  if (smoothing === null || !Number.isInteger(smoothing) || smoothing < 0 || smoothing > LIMITS.maxSmoothingIterations) {
    return { ok: false, error: `Le iterazioni di levigatura devono essere un intero tra 0 e ${LIMITS.maxSmoothingIterations}.` };
  }
  const triangles = parseDecimal(form.targetTriangles.replace(/\./g, ''));
  if (triangles === null || !Number.isInteger(triangles) || triangles < LIMITS.minTargetTriangles || triangles > LIMITS.maxTargetTriangles) {
    return {
      ok: false,
      error: `Il numero di triangoli deve essere un intero tra ${formatNumber(LIMITS.minTargetTriangles)} e ${formatNumber(LIMITS.maxTargetTriangles)}.`,
    };
  }
  if (Math.abs(cut - current.cutHeightMm) > 1e-9) body.cutHeightMm = cut;
  if (smoothing !== current.smoothingIterations) body.smoothingIterations = smoothing;
  if (triangles !== current.targetTriangles) body.targetTriangles = triangles;
  return { ok: true, body };
}

/** Aggiunge una correzione locale nel punto indicato (mm della presa). */
export function addCorrection(
  list: readonly LocalCorrection[],
  mode: LocalCorrection['mode'],
  center: readonly number[] | null,
  radiusText: string,
): Built<LocalCorrection[]> {
  if (!center || center.length !== 3 || center.some((value) => !Number.isFinite(value))) {
    return { ok: false, error: 'Clic fuori dal modello: indica un punto sulla presa.' };
  }
  const radius = parseDecimal(radiusText);
  if (radius === null || Number.isNaN(radius) || radius < LIMITS.minRadiusMm || radius > LIMITS.maxRadiusMm) {
    return { ok: false, error: `Il raggio deve essere tra ${formatNumber(LIMITS.minRadiusMm, 1)} e ${formatNumber(LIMITS.maxRadiusMm, 0)} mm.` };
  }
  if (list.length >= LIMITS.maxCorrections) {
    return { ok: false, error: `Al più ${LIMITS.maxCorrections} correzioni locali per presa.` };
  }
  const round = (value: number) => Math.round(value * 100) / 100;
  return { ok: true, body: [...list, { mode, center: center.map(round), radiusMm: round(radius) }] };
}

/** Toglie una correzione locale. */
export function removeCorrection(list: readonly LocalCorrection[], index: number): LocalCorrection[] {
  return list.filter((_, position) => position !== index);
}

/** Descrizione di una correzione locale. */
export function describeCorrection(correction: LocalCorrection): string {
  const [x, y, z] = correction.center.map((value) => formatNumber(value, 1));
  return `${correction.mode === 'fill' ? 'Riempi' : 'Liscia'} in (${x}; ${y}; ${z}) mm, raggio ${formatNumber(correction.radiusMm, 1)} mm`;
}

/**
 * Chiave dell'anteprima per l'indirizzo della miniatura: cambia con la ricostruzione e con l'aspetto (zone in uso e loro
 * data di salvataggio) e con la levigatura della presa (solo se accesa: le prese che non la usano tengono la chiave di
 * sempre), così il browser non mostra un'anteprima vecchia dalla sua cache.
 */
export function previewKey(hold: Pick<HoldSummary, 'version' | 'zones'> & Partial<Pick<HoldSummary, 'shapeSmoothing'>>): string {
  const base = hold.zones?.used ? `${hold.version}-z${hold.zones.updatedAt}-l${hold.zones.glossySmoothingIterations ?? 0}${hold.zones.glossySmoothingStrength === 'forte' ? 'f' : ''}` : hold.version;
  const smoothing = hold.shapeSmoothing?.key;
  return smoothing ? `${base}-s${smoothing}` : base;
}

/** Prese esportabili senza anteprima aggiornata: l'interfaccia le genera prima dell'export. */
export function missingPreviews(holds: readonly HoldSummary[]): HoldSummary[] {
  return holds.filter((hold) => hold.exportable && !hold.hasPreview);
}
