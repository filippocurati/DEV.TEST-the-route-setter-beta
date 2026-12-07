import type { JobInfo, PanelDocument, RegionsDocument, StageState } from './api/types';

/** Numero in formato italiano con le cifre decimali indicate. */
export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Dimensione di un file in MB o GB. */
export function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${formatNumber(mb / 1024, 2)} GB` : `${formatNumber(mb, 1)} MB`;
}

/** Data e ora locali. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
}

const stageLabels: Record<StageState, string> = {
  notRun: 'non eseguita',
  running: 'in corso',
  completed: 'completata',
  stale: 'da rieseguire',
  failed: 'non riuscita',
  interrupted: 'interrotta',
};

/** Stato di uno stadio in italiano. */
export function describeStage(state: StageState | undefined): string {
  return state ? stageLabels[state] : stageLabels.notRun;
}

/** Testo della barra del lavoro. */
export function describeJob(job: JobInfo): string {
  const percent = `${Math.round(job.fraction * 100)}%`;
  switch (job.state) {
    case 'running':
      return `${job.description}: ${job.message} (${percent})`;
    case 'completed':
      return `${job.description}: completato.`;
    case 'canceled':
      return `${job.description}: annullato. Si può rilanciare.`;
    case 'failed':
      return `${job.description}: non riuscito. ${job.error ?? ''}`.trim();
  }
}

/** Avviso mostrato nell'Identificazione. */
export interface Notice {
  level: 'info' | 'warning';
  text: string;
}

const sideNames: Record<string, string> = {
  latoLungoDichiarato: 'dal lato lungo dichiarato',
  latoCortoDichiarato: 'dal lato corto dichiarato',
  misuraUtente: 'dalla misura tra due punti',
};

/**
 * Avvisi dell'Identificazione (§9.1): scala usata e alternativa, proporzione, dati oltre il bordo del rettangolo,
 * confronto con il numero di prese atteso, avvisi della sessione (sorgente cambiato, lavoro interrotto).
 */
export function buildNotices(panel: PanelDocument, regions: RegionsDocument, sessionWarnings: readonly string[]): Notice[] {
  const notices: Notice[] = sessionWarnings.map((text) => ({ level: 'warning', text }));
  const used = sideNames[panel.scaleSource] ?? panel.scaleSource;
  const alternative = sideNames[panel.alternativeScaleSource] ?? panel.alternativeScaleSource;
  const difference = panel.alternativeScaleDifferencePercent;
  notices.push({
    level: Math.abs(difference) > 1 ? 'warning' : 'info',
    text:
      `Scala ${used}: ${formatNumber(panel.mmPerUnit, 4)} mm per unità; pannello ${formatNumber(panel.longMm, 1)} × ${formatNumber(panel.shortMm, 1)} mm ` +
      `(dichiarato ${formatNumber(panel.declaredLongMm, 0)} × ${formatNumber(panel.declaredShortMm, 0)}). ` +
      `Scala alternativa ${alternative}: ${formatNumber(panel.alternativeMmPerUnit, 4)} (${difference >= 0 ? '+' : ''}${formatNumber(difference, 1)}%).`,
  });
  for (const warning of panel.warnings) {
    notices.push({ level: warning.startsWith('Rettangolo del pannello indicato') || warning.startsWith('Scala dalla misura') ? 'info' : 'warning', text: warning });
  }
  const count = regions.regions.length;
  if (regions.expectedHolds != null) {
    notices.push({
      level: count === regions.expectedHolds ? 'info' : 'warning',
      text: regions.expectedComparison ?? `Regioni trovate: ${count}; prese attese: ${regions.expectedHolds}.`,
    });
  } else {
    notices.push({ level: 'info', text: `Regioni trovate: ${count}.` });
  }
  const touching = regions.regions.filter((region) => region.touchesBorder).map((region) => region.id);
  if (touching.length > 0) {
    notices.push({ level: 'warning', text: `Regioni che toccano il bordo del rettangolo (presa forse tagliata): ${touching.join(', ')}.` });
  }
  return notices;
}
