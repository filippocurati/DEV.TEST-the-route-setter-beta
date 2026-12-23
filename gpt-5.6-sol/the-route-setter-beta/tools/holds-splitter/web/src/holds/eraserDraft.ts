/**
 * Logica pura del modale "Gomma": bozza dei tratti rispetto a quelli salvati e a quelli dell'ultima ricostruzione,
 * annulla per singola operazione, corpo del PATCH, scala logaritmica del cursore del raggio.
 */
import type { BrushStrokesPatch } from '../api/types';
import { ERASER_LIMITS, type BrushStroke } from './strokes';

/** Stato di un tratto nel modale. */
export type EraserStrokeState = 'nuovo' | 'salvato' | 'applicato';

type Operation = { kind: 'add'; stroke: BrushStroke } | { kind: 'remove'; stroke: BrushStroke; index: number };

/** Tratti della gomma in modifica. I tratti salvati hanno l'id (<code>g&lt;n&gt;</code>), quelli nuovi no. */
export class EraserDraft {
  private strokes: BrushStroke[] = [];
  private saved: BrushStroke[] = [];
  private applied = new Set<string>();
  private history: Operation[] = [];

  constructor(saved: readonly BrushStroke[], applied: readonly BrushStroke[]) {
    this.reset(saved, applied);
  }

  /** Torna ai tratti salvati (dopo "Salva" o "Scarta"). */
  reset(saved: readonly BrushStroke[], applied: readonly BrushStroke[]): void {
    this.saved = saved.map((stroke) => ({ ...stroke, points: stroke.points.map((p) => [...p]) }));
    this.strokes = this.saved.map((stroke) => ({ ...stroke }));
    this.applied = new Set(applied.map((stroke) => stroke.id).filter((id): id is string => !!id));
    this.history = [];
  }

  /** Tratti nell'ordine, con lo stato e l'etichetta. */
  items(): { stroke: BrushStroke; state: EraserStrokeState; label: string }[] {
    return this.strokes.map((stroke) => {
      const state: EraserStrokeState = !stroke.id ? 'nuovo' : this.applied.has(stroke.id) ? 'applicato' : 'salvato';
      const label = state === 'nuovo' ? 'non salvato' : state === 'applicato' ? 'applicato' : 'in attesa di Rigenera';
      return { stroke, state, label };
    });
  }

  /** Tratti da mostrare nell'anteprima: quelli non ancora applicati dall'ultima ricostruzione. */
  previewStrokes(): BrushStroke[] {
    return this.strokes.filter((stroke) => !stroke.id || !this.applied.has(stroke.id));
  }

  /** Id dei tratti già applicati che la bozza toglie (le parti tornano solo con "Rigenera"). */
  removedApplied(): string[] {
    const kept = new Set(this.strokes.map((stroke) => stroke.id));
    return this.saved.filter((stroke) => stroke.id && this.applied.has(stroke.id) && !kept.has(stroke.id)).map((stroke) => stroke.id!);
  }

  /** Aggiunge un tratto; restituisce un messaggio se supera i limiti (e non lo aggiunge). */
  add(stroke: BrushStroke): string | null {
    if (this.strokes.length >= ERASER_LIMITS.maxStrokes) return `Al più ${ERASER_LIMITS.maxStrokes} tratti della gomma per presa.`;
    const total = this.strokes.reduce((sum, item) => sum + item.points.length, 0) + stroke.points.length;
    if (total > ERASER_LIMITS.maxTotalPoints) return `Troppi punti nei tratti (al più ${ERASER_LIMITS.maxTotalPoints}): togli qualche tratto.`;
    const copy = { radiusMm: stroke.radiusMm, points: stroke.points.slice(0, ERASER_LIMITS.maxPointsPerStroke).map((p) => [...p]) };
    this.strokes.push(copy);
    this.history.push({ kind: 'add', stroke: copy });
    return null;
  }

  /** Toglie il tratto in posizione <code>index</code>. */
  remove(index: number): void {
    const stroke = this.strokes[index];
    if (!stroke) return;
    this.strokes.splice(index, 1);
    this.history.push({ kind: 'remove', stroke, index });
  }

  /** Toglie tutti i tratti nuovi (non salvati). */
  clearNew(): void {
    for (let index = this.strokes.length - 1; index >= 0; index--) if (!this.strokes[index].id) this.remove(index);
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  /** Annulla l'ultima operazione (tratto aggiunto o tolto). Falso se non c'è niente da annullare. */
  undo(): boolean {
    const last = this.history.pop();
    if (!last) return false;
    if (last.kind === 'add') {
      const index = this.strokes.lastIndexOf(last.stroke);
      if (index >= 0) this.strokes.splice(index, 1);
    } else {
      this.strokes.splice(Math.min(last.index, this.strokes.length), 0, last.stroke);
    }
    return true;
  }

  /** Corpo del PATCH (<code>eraser</code>): tratti salvati tolti e tratti nuovi. */
  patch(): BrushStrokesPatch {
    const kept = new Set(this.strokes.map((stroke) => stroke.id).filter(Boolean));
    const patch: BrushStrokesPatch = {};
    const remove = this.saved.filter((stroke) => stroke.id && !kept.has(stroke.id)).map((stroke) => stroke.id!);
    const add = this.strokes.filter((stroke) => !stroke.id).map((stroke) => ({ radiusMm: stroke.radiusMm, points: stroke.points.map((p) => [...p]) }));
    if (remove.length > 0) patch.remove = remove;
    if (add.length > 0) patch.add = add;
    return patch;
  }

  /** Vero se la bozza differisce dai tratti salvati. */
  get dirty(): boolean {
    const patch = this.patch();
    return !!patch.add || !!patch.remove;
  }

  /** Modifiche non salvate in italiano. */
  changeText(): string {
    const patch = this.patch();
    const parts: string[] = [];
    if (patch.add) parts.push(patch.add.length === 1 ? '1 tratto nuovo' : `${patch.add.length} tratti nuovi`);
    if (patch.remove) parts.push(`tolti ${patch.remove.join(', ')}`);
    return parts.join(', ');
  }
}

/** Cursore del raggio (0–1000) → raggio in mm, su scala logaritmica tra i limiti della gomma. */
export function eraserRadiusFromSlider(position: number): number {
  const t = Math.min(1, Math.max(0, position / 1000));
  const value = ERASER_LIMITS.minRadiusMm * Math.pow(ERASER_LIMITS.maxRadiusMm / ERASER_LIMITS.minRadiusMm, t);
  return Math.round(value * 100) / 100;
}

/** Raggio in mm → posizione del cursore (0–1000). */
export function eraserSliderFromRadius(radiusMm: number): number {
  const r = Math.min(ERASER_LIMITS.maxRadiusMm, Math.max(ERASER_LIMITS.minRadiusMm, radiusMm));
  return Math.round((1000 * Math.log(r / ERASER_LIMITS.minRadiusMm)) / Math.log(ERASER_LIMITS.maxRadiusMm / ERASER_LIMITS.minRadiusMm));
}
