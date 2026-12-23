/**
 * Logica pura del modale "Riporta dalla foto": tipi di riporto disponibili, descrizioni e stati dei riporti, corpo
 * della richiesta, coppie di punti dell'allineamento manuale.
 */
import type {
  HoldPhotoInfo,
  NewPhotoTransfer,
  PhotoColorScope,
  PhotoInfo,
  PhotoManualPoint,
  PhotoShapeKind,
  PhotoStatus,
  PhotoTransferItem,
  PhotoTransferKind,
  PhotoTransferList,
  PhotoTransferState,
} from '../api/types';
import { formatNumber } from '../format';
import type { Built } from '../identify/requests';
import { polygonArea, polygonSelfIntersects } from './geometry';

/** Margine dallo spigolo predefinito e massimo delle forme dalla foto (come <code>PhotoShapeSetting</code>). */
export const DEFAULT_EDGE_MARGIN_MM = 1;
export const MAX_EDGE_MARGIN_MM = 10;

/** Disponibilità di un tipo di riporto, con il motivo se non disponibile. */
export interface KindAvailability {
  kind: PhotoTransferKind;
  label: string;
  available: boolean;
  reason: string | null;
  /** Quando vale: subito o con "Rigenera la presa". */
  effect: 'immediate' | 'rebuild';
}

/**
 * Tipi di riporto in ordine: zona (servono "prese lucide" e nessuna zona non salvata nel dettaglio), colore, forma.
 * Il colore e la forma valgono sempre.
 */
export function transferKinds(glossyEnabled: boolean, zonesDirty: boolean): KindAvailability[] {
  return [
    {
      kind: 'zona',
      label: 'Zona lucido / grip',
      available: glossyEnabled && !zonesDirty,
      reason: !glossyEnabled
        ? 'Le zone grip e lucido richiedono "Prese lucide" (casella nell\'intestazione della schermata Prese).'
        : zonesDirty
          ? 'Nel pannello "Finitura" ci sono zone non salvate: salvale o scartale prima di riportare una zona dalla foto.'
          : null,
      effect: 'immediate',
    },
    { kind: 'colore', label: 'Colore', available: true, reason: null, effect: 'immediate' },
    { kind: 'forma', label: 'Forma (faccia piana o curva)', available: true, reason: null, effect: 'rebuild' },
  ];
}

/** Ambiti del colore disponibili: la zona lucida solo con le zone in uso. */
export function colorScopes(zonesUsed: boolean): { value: PhotoColorScope; label: string; available: boolean; reason: string | null }[] {
  return [
    { value: 'selezione', label: 'solo i triangoli sotto il contorno', available: true, reason: null },
    { value: 'zonaGrip', label: zonesUsed ? 'tutta la zona grip' : 'tutta la presa (finitura unica)', available: true, reason: null },
    {
      value: 'zonaLucida',
      label: 'tutta la zona lucida',
      available: zonesUsed,
      reason: zonesUsed ? null : 'Serve una zona lucida salvata (e "Prese lucide" attivo).',
    },
  ];
}

const stateLabels: Record<PhotoTransferState, string> = {
  applicato: 'applicato',
  daRiapplicare: 'da riapplicare',
  applicata: 'applicata',
  nonApplicata: 'non applicata',
  daRigenerare: 'da applicare con "Rigenera la presa"',
};

/** Stato di un riporto in italiano. */
export function describeTransferState(state: PhotoTransferState): string {
  return stateLabels[state] ?? state;
}

/** Livello dello stato: ok, da fare, problema. */
export function transferStateLevel(item: Pick<PhotoTransferItem, 'state' | 'kind' | 'scope'>): 'ok' | 'todo' | 'error' {
  switch (item.state) {
    case 'applicato':
    case 'applicata':
      return 'ok';
    case 'daRigenerare':
      return 'todo';
    case 'nonApplicata':
      return 'error';
    case 'daRiapplicare':
      return item.kind === 'colore' && item.scope === 'selezione' ? 'error' : 'todo';
  }
}

const scopeLabels: Record<PhotoColorScope, string> = {
  selezione: 'sui triangoli scelti',
  zonaGrip: 'zona grip',
  zonaLucida: 'zona lucida',
};

/** Descrizione breve di un riporto, ad esempio "r3 · colore #a05030 (dalla foto) sui triangoli scelti". */
export function describeTransfer(item: PhotoTransferItem): string {
  const head = `${item.id} · `;
  switch (item.kind) {
    case 'zona':
      return `${head}zona ${item.zone ?? '?'}`;
    case 'colore': {
      const hex = item.colorSrgb ? `#${item.colorSrgb.map((c) => c.toString(16).padStart(2, '0')).join('')}` : '';
      return `${head}colore ${hex} (${item.colorSource === 'utente' ? 'indicato' : 'dalla foto'}) ${scopeLabels[item.scope ?? 'selezione']}`;
    }
    case 'forma':
      return `${head}forma ${item.shape === 'curva' ? 'curva' : 'piana'}, margine ${formatNumber(item.edgeMarginMm ?? DEFAULT_EDGE_MARGIN_MM, 1)} mm`;
  }
}

/** Dettagli dell'applicazione (triangoli, area, nascosti, radenti, avvisi) o delle metriche della forma. */
export function transferDetails(item: PhotoTransferItem): string[] {
  const lines: string[] = [];
  const result = item.result;
  if (result) {
    lines.push(`${formatNumber(result.triangleCount)} triangoli, ${formatNumber(result.areaMm2, 0)} mm²`);
    if (result.hiddenTriangles > 0 || result.grazingTriangles > 0) {
      lines.push(`esclusi: ${formatNumber(result.hiddenTriangles)} nascosti, ${formatNumber(result.grazingTriangles)} radenti`);
    }
    lines.push(...result.warnings);
  }
  if (item.kind === 'forma' && item.metrics) {
    const m = item.metrics;
    if (m.areaMm2 != null) lines.push(`area ${formatNumber(m.areaMm2, 0)} mm²${m.fitRmsMm != null ? `, scarto del piano ${formatNumber(m.fitRmsMm, 2)} mm` : ''}`);
    if (m.message) lines.push(m.message);
    lines.push(...m.warnings);
  }
  if (item.kind === 'colore' && item.sampled && item.colorSource === 'foto') {
    lines.push(`campionato su ${formatNumber(item.sampled.usedPixels)} pixel${item.sampled.wellLitOnly ? ' ben illuminati' : ''}`);
  }
  return lines;
}

/** Riepilogo dei riporti da rifare e del blocco dell'export. */
export function transferAlerts(list: Pick<PhotoTransferList, 'toReapply' | 'staleColors' | 'shapesPending'>): { level: 'warning' | 'error'; text: string }[] {
  const alerts: { level: 'warning' | 'error'; text: string }[] = [];
  if (list.staleColors.length > 0) {
    alerts.push({
      level: 'error',
      text: `I colori sui triangoli scelti ${list.staleColors.join(', ')} valgono per una ricostruzione precedente: finché non premi "Riapplica" la presa è esclusa dall'export.`,
    });
  }
  const others = list.toReapply.filter((id) => !list.staleColors.includes(id));
  if (others.length > 0) {
    alerts.push({ level: 'warning', text: `Riporti da riapplicare dopo la rigenerazione: ${others.join(', ')} ("Riapplica").` });
  }
  if (list.shapesPending) {
    alerts.push({ level: 'warning', text: 'Le forme dalla foto sono messe a punto: si applicano con "Rigenera la presa" nella barra in alto.' });
  }
  return alerts;
}

/** Scelte del riporto in corso. */
export interface TransferChoice {
  kind: PhotoTransferKind;
  zone: 'grip' | 'lucido';
  scope: PhotoColorScope;
  /** Colore indicato dall'utente (sRGB 0–255); null = campionato dalla foto. */
  color: number[] | null;
  shape: PhotoShapeKind;
  edgeMarginMm: number;
}

/** Corpo della richiesta di un nuovo riporto, con i controlli del server (contorno chiuso e valido, valori). */
export function buildTransferRequest(photoId: string | null, contour: readonly (readonly number[])[], closed: boolean, choice: TransferChoice): Built<NewPhotoTransfer> {
  if (!photoId) return { ok: false, error: 'Scegli una foto.' };
  if (contour.length < 3 || !closed) return { ok: false, error: 'Traccia e chiudi il contorno sulla foto.' };
  if (Math.abs(polygonArea(contour)) < 4) return { ok: false, error: 'Il contorno racchiude un\'area nulla.' };
  if (polygonSelfIntersects(contour)) return { ok: false, error: 'Il contorno si incrocia: correggi i vertici.' };
  const body: NewPhotoTransfer = { photoId, kind: choice.kind, contourPx: contour.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]) };
  if (choice.kind === 'zona') body.zone = choice.zone;
  if (choice.kind === 'colore') {
    body.scope = choice.scope;
    if (choice.color) {
      if (choice.color.length !== 3 || choice.color.some((c) => !Number.isInteger(c) || c < 0 || c > 255)) return { ok: false, error: 'Colore non valido.' };
      body.colorSrgb = [...choice.color];
    }
  }
  if (choice.kind === 'forma') {
    if (!Number.isFinite(choice.edgeMarginMm) || choice.edgeMarginMm < 0 || choice.edgeMarginMm > MAX_EDGE_MARGIN_MM) {
      return { ok: false, error: `Il margine dallo spigolo deve essere tra 0 e ${MAX_EDGE_MARGIN_MM} mm.` };
    }
    body.shape = choice.shape;
    body.edgeMarginMm = Math.round(choice.edgeMarginMm * 100) / 100;
  }
  return { ok: true, body };
}

/** Avvertenze da mostrare per il tipo scelto. */
export function transferWarnings(choice: Pick<TransferChoice, 'kind' | 'shape' | 'scope'>): string[] {
  if (choice.kind === 'forma') {
    return choice.shape === 'piana'
      ? ['"Faccia piana" appiattisce tutto ciò che sta dentro il contorno, fori e tacche compresi: traccia il contorno solo sulla faccia.', 'È una messa a punto: vale dopo "Rigenera la presa" (e le zone salvate andranno rifatte).']
      : ['"Curva" sostituisce i dati dentro il contorno con una superficie liscia che prosegue i bordi: anche qui i fori dentro il contorno spariscono.', 'È una messa a punto: vale dopo "Rigenera la presa".'];
  }
  if (choice.kind === 'colore') {
    return ['Il colore campionato porta con sé l\'esposizione e il bilanciamento del bianco della foto: se la foto è più scura o più calda del vero, lo sarà anche la presa. Puoi correggerlo indicando il colore a mano.'];
  }
  return ['La zona riscrive subito le zone grip e lucido salvate della presa (si sommano ai riporti di zona precedenti).'];
}

/** Stato di una foto in italiano. */
export function describePhotoStatus(status: PhotoStatus): string {
  return status === 'allineata' ? 'allineata' : status === 'fallita' ? 'allineamento non riuscito' : 'non allineata';
}

/** Riga di qualità di una foto allineata. */
export function describePhotoQuality(photo: PhotoInfo): string {
  const q = photo.quality;
  if (!q) return '';
  return `errore ${formatNumber(q.errorMm, 2)} mm (90%: ${formatNumber(q.errorP90Mm, 2)}), ${formatNumber(q.correspondences)} corrispondenze, ${formatNumber(q.mmPerPx, 2)} mm/px, inclinazione ${formatNumber(q.viewTiltDeg, 0)}°${photo.method === 'manuale' ? ', a mano' : ''}`;
}

/** Riga di una foto rispetto alla presa (frontalità, dettaglio, allineamento). */
export function describeHoldPhoto(photo: HoldPhotoInfo): string {
  const angle = (Math.acos(Math.max(-1, Math.min(1, photo.viewCos))) * 180) / Math.PI;
  const parts = [`${formatNumber(photo.mmPerPx, 2)} mm/px`, `vista a ${formatNumber(angle, 0)}° dalla perpendicolare`];
  if (photo.alignmentErrorMm != null) parts.push(`errore di allineamento ${formatNumber(photo.alignmentErrorMm, 2)} mm`);
  if (!photo.visible) parts.push(photo.inFront ? 'presa in parte fuori dalla foto' : 'presa dietro la fotocamera');
  return parts.join(' · ');
}

/** Coppia di punti dell'allineamento manuale (uno dei due può mancare mentre la si crea). */
export interface ManualPair {
  photoPx: [number, number] | null;
  panelMm: [number, number] | null;
}

/**
 * Coppie di punti foto ↔ pannello: il clic sulla foto e quello sul pannello, in qualsiasi ordine, completano la coppia
 * in corso; poi se ne apre una nuova.
 */
export class ManualPairs {
  readonly pairs: ManualPair[] = [];

  constructor(initial: readonly PhotoManualPoint[] = []) {
    for (const point of initial) this.pairs.push({ photoPx: [point.photoPx[0], point.photoPx[1]], panelMm: [point.panelMm[0], point.panelMm[1]] });
  }

  /** Coppia in corso (incompleta), se c'è. */
  get open(): ManualPair | null {
    const last = this.pairs[this.pairs.length - 1];
    return last && (!last.photoPx || !last.panelMm) ? last : null;
  }

  /** Numero di coppie complete. */
  get complete(): number {
    return this.pairs.filter((pair) => pair.photoPx && pair.panelMm).length;
  }

  private target(side: 'photoPx' | 'panelMm'): ManualPair {
    const open = this.open;
    if (open && !open[side]) return open;
    const pair: ManualPair = { photoPx: null, panelMm: null };
    this.pairs.push(pair);
    return pair;
  }

  /** Punto sulla foto (pixel a piena risoluzione). */
  addPhoto(point: [number, number]): void {
    this.target('photoPx').photoPx = point;
  }

  /** Punto sul pannello (mm). */
  addPanel(point: [number, number]): void {
    this.target('panelMm').panelMm = point;
  }

  /** Toglie una coppia. */
  remove(index: number): void {
    this.pairs.splice(index, 1);
  }

  /** Testo del contatore, ad esempio "4 coppie (minimo 4, consigliate 6)". */
  counter(min: number, recommended: number): string {
    const n = this.complete;
    const open = this.open ? ' + 1 incompleta' : '';
    const verdict = n < min ? `mancano ${min - n} per avviare` : n < recommended ? `si può avviare; consigliate ${recommended}` : 'bene';
    return `${n} coppie${open} (minimo ${min}, consigliate ${recommended}): ${verdict}.`;
  }

  /** Corpo della richiesta (solo coppie complete); errore se sono meno del minimo. */
  body(min: number): Built<PhotoManualPoint[]> {
    const points = this.pairs
      .filter((pair) => pair.photoPx && pair.panelMm)
      .map((pair) => ({ photoPx: [round2(pair.photoPx![0]), round2(pair.photoPx![1])], panelMm: [round2(pair.panelMm![0]), round2(pair.panelMm![1])] }));
    if (points.length < min) return { ok: false, error: `Servono almeno ${min} coppie di punti complete (ne hai ${points.length}).` };
    return { ok: true, body: points };
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Colore sRGB 0–255 da "#rrggbb". */
export function parseHexColor(text: string): number[] | null {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(text.trim());
  return match ? [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)] : null;
}

/** "#rrggbb" da un colore sRGB 0–255. */
export function hexColor(srgb: readonly number[]): string {
  return `#${srgb
    .slice(0, 3)
    .map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Mediana per canale dei pixel RGBA (passo indicato) dentro una maschera; null se nessun pixel. */
export function medianColor(rgba: Uint8ClampedArray, inside: (pixel: number) => boolean, step = 1): number[] | null {
  const channels: number[][] = [[], [], []];
  for (let p = 0; p * 4 < rgba.length; p += step) {
    if (!inside(p) || rgba[p * 4 + 3] < 128) continue;
    for (let c = 0; c < 3; c++) channels[c].push(rgba[p * 4 + c]);
  }
  if (channels[0].length === 0) return null;
  return channels.map((values) => {
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  });
}
