/**
 * Logica pura del modale "Leviga": bozza delle quattro levigature (presa, ricostruzione, "liscia qui", zona lucida)
 * rispetto al quadro unico salvato, corpo del PATCH con le sole parti cambiate, elenco leggibile delle modifiche,
 * testi del potenziometro.
 */
import type { BrushStrokeInput, LocalCorrection, SmoothingOverview, SmoothingPatch } from '../api/types';
import type { BrushStroke } from './strokes';
import { formatNumber } from '../format';
import { HOLD_SMOOTHING_MAX_LEVEL, edgeAngleDeg, smoothingScaleMm } from './holdSmoothing';
import type { KnobText } from '../ui/knob';

/** Bozza modificabile nel modale. I tratti salvati hanno l'id (<code>m&lt;n&gt;</code>), quelli nuovi no. */
export interface SmoothingDraft {
  level: number;
  edgeSensitivity: number;
  strokes: BrushStroke[];
  reconIterations: number;
  localSmooth: { center: number[]; radiusMm: number }[];
  glossyIterations: number;
  glossyStrength: 'normale' | 'forte';
}

/** Bozza uguale al quadro salvato. */
export function draftFrom(overview: SmoothingOverview): SmoothingDraft {
  return {
    level: overview.hold.level,
    edgeSensitivity: overview.hold.edgeSensitivity,
    strokes: overview.hold.strokes.map((stroke) => ({ ...stroke, points: stroke.points.map((p) => [...p]) })),
    reconIterations: overview.reconstruction.iterations,
    localSmooth: overview.localSmooth.corrections.map((item) => ({ center: [...item.center], radiusMm: item.radiusMm })),
    glossyIterations: overview.glossy.iterations,
    glossyStrength: overview.glossy.strength,
  };
}

function sameCorrections(a: readonly { center: readonly number[]; radiusMm: number }[], b: readonly { center: readonly number[]; radiusMm: number }[]): boolean {
  return a.length === b.length && a.every((item, k) => item.radiusMm === b[k].radiusMm && item.center.every((value, c) => value === b[k].center[c]));
}

/** Tratti tolti (id salvati non più nella bozza) e aggiunti (senza id). */
export function strokeChanges(saved: readonly BrushStroke[], draft: readonly BrushStroke[]): { remove: string[]; add: BrushStrokeInput[] } {
  const kept = new Set(draft.filter((stroke) => stroke.id).map((stroke) => stroke.id!));
  return {
    remove: saved.filter((stroke) => stroke.id && !kept.has(stroke.id)).map((stroke) => stroke.id!),
    add: draft
      .filter((stroke) => !stroke.id)
      .map((stroke) => ({ kind: stroke.kind === 'proteggi' ? 'proteggi' : 'leviga', radiusMm: stroke.radiusMm, points: stroke.points.map((p) => [...p]) })),
  };
}

/** Corpo del PATCH con le sole parti cambiate (vuoto se nulla cambia). */
export function draftPatch(overview: SmoothingOverview, draft: SmoothingDraft): SmoothingPatch {
  const patch: SmoothingPatch = {};
  const hold: NonNullable<SmoothingPatch['hold']> = {};
  if (draft.level !== overview.hold.level) hold.level = draft.level;
  if (draft.edgeSensitivity !== overview.hold.edgeSensitivity) hold.edgeSensitivity = draft.edgeSensitivity;
  const strokes = strokeChanges(overview.hold.strokes, draft.strokes);
  if (strokes.remove.length > 0 || strokes.add.length > 0) {
    hold.strokes = {};
    if (strokes.remove.length > 0) hold.strokes.remove = strokes.remove;
    if (strokes.add.length > 0) hold.strokes.add = strokes.add;
  }
  if (Object.keys(hold).length > 0) patch.hold = hold;
  if (draft.reconIterations !== overview.reconstruction.iterations) patch.reconstruction = { iterations: draft.reconIterations };
  if (!sameCorrections(draft.localSmooth, overview.localSmooth.corrections)) patch.localSmooth = draft.localSmooth.map((item) => ({ center: [...item.center], radiusMm: item.radiusMm }));
  if (overview.glossy.available && (draft.glossyIterations !== overview.glossy.iterations || draft.glossyStrength !== overview.glossy.strength)) {
    patch.glossy = {};
    if (draft.glossyIterations !== overview.glossy.iterations) patch.glossy.iterations = draft.glossyIterations;
    if (draft.glossyStrength !== overview.glossy.strength) patch.glossy.strength = draft.glossyStrength;
  }
  return patch;
}

/** Modifiche non salvate, in italiano, con quando valgono. */
export function draftChanges(overview: SmoothingOverview, draft: SmoothingDraft): { text: string; applies: 'subito' | 'rigenera' }[] {
  const changes: { text: string; applies: 'subito' | 'rigenera' }[] = [];
  if (draft.level !== overview.hold.level) changes.push({ text: `levigatura della presa: ${overview.hold.level} → ${draft.level}`, applies: 'subito' });
  if (draft.edgeSensitivity !== overview.hold.edgeSensitivity) {
    changes.push({ text: `sensibilità degli spigoli: ${overview.hold.edgeSensitivity} → ${draft.edgeSensitivity}`, applies: 'subito' });
  }
  const strokes = strokeChanges(overview.hold.strokes, draft.strokes);
  if (strokes.add.length > 0) changes.push({ text: `area della levigatura: ${strokes.add.length} tratti nuovi`, applies: 'subito' });
  if (strokes.remove.length > 0) changes.push({ text: `area della levigatura: tolti ${strokes.remove.join(', ')}`, applies: 'subito' });
  if (draft.reconIterations !== overview.reconstruction.iterations) {
    changes.push({ text: `levigatura della ricostruzione: ${overview.reconstruction.iterations} → ${draft.reconIterations} iterazioni`, applies: 'rigenera' });
  }
  if (!sameCorrections(draft.localSmooth, overview.localSmooth.corrections)) {
    changes.push({ text: `"liscia qui": ${overview.localSmooth.corrections.length} → ${draft.localSmooth.length}`, applies: 'rigenera' });
  }
  if (overview.glossy.available && (draft.glossyIterations !== overview.glossy.iterations || draft.glossyStrength !== overview.glossy.strength)) {
    changes.push({
      text: `levigatura della zona lucida: ${overview.glossy.iterations} ${overview.glossy.strength} → ${draft.glossyIterations} ${draft.glossyStrength}`,
      applies: 'subito',
    });
  }
  return changes;
}

/** Testi del potenziometro: livello e scala in mm dei difetti tolti. */
export function smoothingKnobText(level: number): KnobText {
  if (level <= 0) return { main: '0', sub: 'spenta', aria: 'livello 0, levigatura spenta' };
  const scale = smoothingScaleMm(level);
  const digits = scale < 10 ? 1 : 0;
  return { main: String(level), sub: `difetti fino a ~${formatNumber(scale, digits)} mm`, aria: `livello ${level}, toglie i difetti fino a circa ${formatNumber(scale, digits)} millimetri` };
}

/** Tacche della scala del potenziometro (livello → mm). */
export const SMOOTHING_KNOB_TICKS = [0, 25, 50, 75, HOLD_SMOOTHING_MAX_LEVEL].map((value) => ({
  value,
  label: value === 0 ? '0' : `${formatNumber(smoothingScaleMm(value), 0)} mm`,
}));

/** Descrizione della sensibilità degli spigoli. */
export function describeSensitivity(sensitivity: number): string {
  return `${sensitivity} (pieghe oltre ~${formatNumber(edgeAngleDeg(sensitivity), 0)}° restano ferme)`;
}

/** Correzioni "liscia qui" della bozza come correzioni locali (per i segni sul modello). */
export function smoothMarkers(draft: Pick<SmoothingDraft, 'localSmooth'>): LocalCorrection[] {
  return draft.localSmooth.map((item) => ({ mode: 'smooth', center: [...item.center], radiusMm: item.radiusMm }));
}
