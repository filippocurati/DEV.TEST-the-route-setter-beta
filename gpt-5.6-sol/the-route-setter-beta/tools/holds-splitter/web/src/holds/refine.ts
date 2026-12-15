import type {
  GlossyFillIslands,
  GlossyFillMode,
  GlossyFillSurface,
  GlossyFillSettings,
  HoldPatch,
  HoldSummary,
  JobInfo,
  ReconstructionSettings,
  ZonesState,
} from '../api/types';
import { formatNumber } from '../format';
import type { Built } from '../identify/requests';
import { parseDecimal } from './review';

/**
 * Logica pura del dettaglio di una presa nella schermata Prese: pannelli per competenza, stato della forma (messe a
 * punto da applicare con "Rigenera la presa"), avvisi prima e dopo la rigenerazione, zona lucida come superficie tesa,
 * proposte delle zone.
 */

/** Pannelli del dettaglio, in ordine di flusso di lavoro. */
export type PanelId = 'hold' | 'shape' | 'finish' | 'output';

/** Come si applica ciò che si cambia in un pannello. */
export type PanelEffect = 'info' | 'rebuild' | 'immediate';

export interface PanelSpec {
  id: PanelId;
  title: string;
  effect: PanelEffect;
  /** Etichetta breve accanto al titolo. */
  badge: string;
  /** Testo di aiuto breve sotto il titolo. */
  help: string;
}

export const PANELS: readonly PanelSpec[] = [
  {
    id: 'hold',
    title: '1. Presa',
    effect: 'info',
    badge: 'nome e stato',
    help: 'Nome, stato per l\'export, misure e indicatori di qualità dell\'ultima ricostruzione.',
  },
  {
    id: 'shape',
    title: '2. Forma (ricostruzione)',
    effect: 'rebuild',
    badge: 'richiede "Rigenera la presa"',
    help: 'Ogni valore si salva subito ma cambia la forma solo con "Rigenera la presa", in alto.',
  },
  {
    id: 'finish',
    title: '3. Finitura (zone grip e lucido)',
    effect: 'immediate',
    badge: 'si applica subito',
    help: 'Zone e levigatura della zona lucida lavorano sulla forma attuale, senza ricostruire: si vedono subito e valgono dopo "Salva le zone".',
  },
  {
    id: 'output',
    title: '4. Anteprima ed export',
    effect: 'info',
    badge: 'controllo finale',
    help: 'Anteprima della presa come verrà esportata e motivo se è esclusa dall\'export.',
  },
];

/** Pannelli aperti all'apertura di una presa: la presa sempre, la forma se ci sono messe a punto, la finitura se le zone sono da rifare. */
export function defaultOpenPanels(hold: HoldSummary, glossyEnabled: boolean): Set<PanelId> {
  const open = new Set<PanelId>(['hold']);
  if (!hold.hasReconstruction || hold.pendingChanges || !hold.upToDate) open.add('shape');
  if (glossyEnabled && hold.zones?.state === 'stale') open.add('finish');
  return open;
}

/** Stato della forma mostrato nella barra in alto del dettaglio. */
export interface ShapeState {
  kind: 'extract' | 'never' | 'pending' | 'current' | 'failed' | 'running' | 'discarded';
  /** Titolo breve. */
  title: string;
  /** Spiegazione o elenco delle messe a punto da applicare. */
  changes: string[];
  /** "Rigenera la presa" evidenziato (c'è qualcosa da applicare). */
  emphasize: boolean;
  canRebuild: boolean;
  canRevert: boolean;
}

/** Stato della forma di una presa (con <code>running</code> se c'è un lavoro in corso sulla sessione). */
export function shapeState(hold: HoldSummary, running: boolean): ShapeState {
  const changes = hold.pendingChangeList ?? [];
  if (running) {
    return { kind: 'running', title: 'Lavoro in corso sulla sessione…', changes: [], emphasize: false, canRebuild: false, canRevert: false };
  }
  if (!hold.upToDate) {
    return {
      kind: 'extract',
      title: 'Regione cambiata dopo l\'estrazione',
      changes: ['Usa "Conferma e dividi" in alto per estrarla e ricostruirla di nuovo.'],
      emphasize: false,
      canRebuild: false,
      canRevert: false,
    };
  }
  if (hold.status === 'discarded') {
    return {
      kind: 'discarded',
      title: 'Presa scartata',
      changes: ['Per rigenerarla cambia prima lo stato nel pannello "Presa".'],
      emphasize: false,
      canRebuild: false,
      canRevert: hold.pendingChanges,
    };
  }
  if (!hold.hasReconstruction) {
    const failed = hold.lastReconstruction != null;
    return {
      kind: failed ? 'failed' : 'never',
      title: failed ? 'Ricostruzione non riuscita' : 'Presa non ancora ricostruita',
      changes: failed && hold.lastReconstruction?.message ? [hold.lastReconstruction.message] : [],
      emphasize: true,
      canRebuild: true,
      canRevert: false,
    };
  }
  if (hold.pendingChanges) {
    return {
      kind: 'pending',
      title: `Messe a punto da applicare (${changes.length})`,
      changes,
      emphasize: true,
      canRebuild: true,
      canRevert: hold.reconstructedWith != null,
    };
  }
  return {
    kind: 'current',
    title: 'Forma aggiornata: nessuna messa a punto da applicare',
    changes: [],
    emphasize: false,
    canRebuild: true,
    canRevert: false,
  };
}

/**
 * Conferma da chiedere prima di rigenerare: le zone salvate sono legate alla forma attuale (impronta di
 * <code>recon.ply</code>) e non varranno più. <code>null</code> se non c'è nulla da perdere.
 */
export function rebuildConfirmation(hold: HoldSummary, zonesState: ZonesState | null | undefined, glossyEnabled: boolean): string | null {
  const state = zonesState ?? hold.zones?.state ?? 'none';
  if (state !== 'valid') return null;
  const used = glossyEnabled
    ? 'la presa sarà esclusa dall\'export finché non le rifai (pannello "Finitura") o le rimuovi'
    : 'quando riattivi "Prese lucide" andranno rifatte';
  return `Le zone grip e lucido salvate valgono solo per la forma attuale: dopo la rigenerazione non varranno più e ${used}. Rigenerare «${hold.name}»?`;
}

/** Cosa rifare dopo una rigenerazione riuscita. */
export function afterRebuildTodo(hold: HoldSummary, zonesWereValid: boolean, glossyEnabled: boolean): string[] {
  const todo: string[] = [];
  if (hold.zones?.state === 'stale' || zonesWereValid) {
    todo.push(
      glossyEnabled
        ? 'Rifai le zone grip e lucido nel pannello "Finitura" (o rimuovile): finché non lo fai la presa è esclusa dall\'export.'
        : 'Le zone salvate non valgono più: rifale dopo aver riattivato "Prese lucide".',
    );
  }
  if (hold.status === 'toReview' && !hold.statusSetByUser) todo.push('Controlla i motivi di "da rivedere" nel pannello "Presa".');
  if (hold.glossyFill?.applied && glossyEnabled && hold.zones?.state !== 'valid') {
    todo.push('La zona lucida è stata resa superficie tesa: "Lucido dalla zona riempita" propone le zone da lì.');
  }
  return todo;
}

/** Valori della zona lucida con i predefiniti del server (<code>GlossyFillSettings</code>). */
export const GLOSSY_FILL_DEFAULTS: GlossyFillSettings = {
  mode: 'auto',
  islands: 'coherent',
  coverageThreshold: 0.5,
  coverageWindowMm: 5,
  surface: 'membrane',
};

/** Limiti della zona lucida, gli stessi di <code>HoldCatalog.Limits</code>. */
export const GLOSSY_FILL_LIMITS = { minThreshold: 0.1, maxThreshold: 0.9, minWindowMm: 3, maxWindowMm: 15 } as const;

/** Parametri della zona lucida di una presa, con i predefiniti al posto di quelli mancanti. */
export function glossyFillValues(settings: ReconstructionSettings | null | undefined): GlossyFillSettings {
  return { ...GLOSSY_FILL_DEFAULTS, ...(settings?.glossyFill ?? {}) };
}

/** Voci della scelta del modo, con il valore effettivo del predefinito della sessione. */
export function glossyFillModeOptions(sessionGlossy: boolean): { value: GlossyFillMode; label: string }[] {
  return [
    { value: 'auto', label: `Predefinito della sessione (${sessionGlossy ? 'acceso: "Prese lucide" attivo' : 'spento: "Prese lucide" non attivo'})` },
    { value: 'on', label: 'Acceso per questa presa' },
    { value: 'off', label: 'Spento per questa presa' },
  ];
}

export const GLOSSY_FILL_ISLANDS: { value: GlossyFillIslands; label: string; help: string }[] = [
  { value: 'coherent', label: 'tieni le isole coerenti', help: 'conserva i dati alla quota giusta (qualche piccola ammaccatura)' },
  { value: 'discard', label: 'scarta tutte le isole', help: 'fascia più liscia, ma può arrotondare le testate' },
  { value: 'keep', label: 'tieni tutte le isole', help: 'rispetta tutti i dati, bozzi compresi' },
];

/** Forma della superficie che sostituisce la zona lucida. */
export const GLOSSY_FILL_SURFACES: { value: GlossyFillSurface; label: string; help: string }[] = [
  { value: 'membrane', label: 'piana o tesa', help: 'per fasce piane o rigate: la superficie più tesa tra i bordi (appiattisce una calotta)' },
  { value: 'biharmonic', label: 'curva o bombata', help: 'per zone tonde o bombate: prosegue la pendenza dei bordi ben scansionati' },
];

/** Testi dei campi della zona lucida. */
export interface GlossyFillForm {
  mode: string;
  islands: string;
  surface: string;
  coverageThreshold: string;
  coverageWindowMm: string;
}

/**
 * Corpo del PATCH della zona lucida: solo i valori cambiati rispetto a quelli attuali, controllati con gli stessi
 * limiti del server.
 */
export function glossyFillPatch(form: GlossyFillForm, current: ReconstructionSettings | null | undefined): Built<HoldPatch> {
  const values = glossyFillValues(current);
  if (!['auto', 'on', 'off'].includes(form.mode)) return { ok: false, error: 'Zona lucida: scegli predefinito, acceso o spento.' };
  if (!GLOSSY_FILL_ISLANDS.some((item) => item.value === form.islands)) return { ok: false, error: 'Zona lucida: scelta delle isole non valida.' };
  if (!GLOSSY_FILL_SURFACES.some((item) => item.value === form.surface)) return { ok: false, error: 'Zona lucida: scelta della superficie non valida.' };
  const threshold = parseDecimal(form.coverageThreshold);
  const { minThreshold, maxThreshold, minWindowMm, maxWindowMm } = GLOSSY_FILL_LIMITS;
  if (threshold === null || Number.isNaN(threshold) || threshold < minThreshold || threshold > maxThreshold) {
    return { ok: false, error: `Zona lucida: la soglia di copertura deve essere tra ${formatNumber(minThreshold, 1)} e ${formatNumber(maxThreshold, 1)}.` };
  }
  const window = parseDecimal(form.coverageWindowMm);
  if (window === null || Number.isNaN(window) || window < minWindowMm || window > maxWindowMm) {
    return { ok: false, error: `Zona lucida: la finestra di copertura deve essere tra ${minWindowMm} e ${maxWindowMm} mm.` };
  }
  const patch: Partial<GlossyFillSettings> = {};
  if (form.mode !== values.mode) patch.mode = form.mode as GlossyFillMode;
  if (form.islands !== values.islands) patch.islands = form.islands as GlossyFillIslands;
  if (form.surface !== values.surface) patch.surface = form.surface as GlossyFillSurface;
  if (Math.abs(threshold - values.coverageThreshold) > 1e-9) patch.coverageThreshold = threshold;
  if (Math.abs(window - values.coverageWindowMm) > 1e-9) patch.coverageWindowMm = window;
  return { ok: true, body: Object.keys(patch).length > 0 ? { glossyFill: patch } : {} };
}

/** Riga di stato della zona lucida: cosa farà la prossima ricostruzione e cosa ha fatto l'ultima. */
export function describeGlossyFill(hold: HoldSummary): string {
  const next = hold.glossyFillActive ? 'accesa nella prossima ricostruzione' : 'spenta nella prossima ricostruzione';
  const metrics = hold.glossyFill;
  let last = 'ultima ricostruzione senza il passo';
  if (metrics?.enabled) {
    last = metrics.applied
      ? `ultima ricostruzione: zona di ${formatNumber(metrics.areaMm2 ?? 0, 0)} mm² resa superficie tesa (${formatNumber((metrics.filledSurfaceAreaRatio ?? 0) * 100, 1)}% della superficie)`
      : 'ultima ricostruzione: passo acceso ma nessuna zona poco coperta trovata';
  } else if (!hold.hasReconstruction) {
    last = 'non ancora ricostruita';
  }
  return `Zona lucida come superficie tesa: ${next}; ${last}.`;
}

/** Una proposta delle zone (pulsante del pannello "Finitura"). */
export interface ZoneProposalSpec {
  action: 'from-filled' | 'propose' | 'from-reconstructed';
  label: string;
  title: string;
  primary: boolean;
}

/**
 * Proposte delle zone in ordine: con la zona riempita (attributo <code>_FILLED</code>) "Lucido dalla zona riempita" è
 * la primaria e le altre restano come alternative.
 */
export function zoneProposals(hasFilled: boolean): ZoneProposalSpec[] {
  const fromFilled: ZoneProposalSpec = {
    action: 'from-filled',
    label: 'Lucido dalla zona riempita',
    title: 'Lucido i triangoli sopra la zona resa superficie tesa dalla ricostruzione, grip gli altri e la base; modifica non salvata.',
    primary: true,
  };
  const others: ZoneProposalSpec[] = [
    {
      action: 'propose',
      label: 'Proponi zone (dai colori)',
      title: 'Divide i colori di scansione in due gruppi; non funziona dove la parte lucida non è scansionata.',
      primary: !hasFilled,
    },
    {
      action: 'from-reconstructed',
      label: 'Lucido dove manca la scansione',
      title: 'Lucido i triangoli ricostruiti (dove la scansione mancava), grip gli altri e la base; modifica annullabile da rifinire con pennello e riempimento.',
      primary: false,
    },
  ];
  return hasFilled ? [fromFilled, ...others] : others;
}

/** Situazione della presa rispetto all'export, con il motivo se è esclusa. */
export function exportStatus(hold: HoldSummary, glossyEnabled: boolean): { included: boolean; text: string } {
  if (hold.exportable) {
    const finish = glossyEnabled && hold.zones?.used ? 'con le zone grip e lucido' : 'a finitura unica';
    return { included: true, text: `Inclusa nel prossimo export, ${finish}.` };
  }
  if (!hold.extracted || !hold.upToDate) return { included: false, text: 'Esclusa: la regione è da estrarre di nuovo ("Conferma e dividi").' };
  if (!hold.hasReconstruction) return { included: false, text: 'Esclusa: la presa non è ricostruita.' };
  if (glossyEnabled && hold.zones?.state === 'stale') {
    return { included: false, text: 'Esclusa: le zone grip e lucido non valgono più per questa forma; rifalle o rimuovile nel pannello "Finitura".' };
  }
  if (hold.status === 'discarded') return { included: false, text: 'Esclusa: la presa è scartata.' };
  if (hold.status === 'toReview') return { included: false, text: 'Esclusa: è "da rivedere"; se va bene, scegli lo stato "valida" nel pannello "Presa".' };
  return { included: false, text: 'Esclusa dall\'export.' };
}

/** Testo dell'avanzamento di un lavoro di ricostruzione o estrazione nella barra della forma. */
export function describeShapeProgress(job: Pick<JobInfo, 'fraction' | 'message' | 'stage'> | null | undefined): string {
  if (!job) return '';
  const percent = Math.round(Math.max(0, Math.min(1, job.fraction)) * 100);
  return `${percent}%${job.message ? ` · ${job.message}` : ''}`;
}
