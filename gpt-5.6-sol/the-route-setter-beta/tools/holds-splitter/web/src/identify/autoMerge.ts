import type { RegionInfo, RegionOperationResponse, RegionsDocument } from '../api/types';
import { formatNumber, type Notice } from '../format';

/** Testo dell'avviso per una regione unita automaticamente attraverso un buco senza dati. */
export function describeAutoMerge(region: RegionInfo): string | null {
  const merge = region.autoMerge;
  if (!merge) return null;
  return (
    `Regione ${region.id} unita automaticamente da ${merge.parts} parti attraverso un buco senza dati di ` +
    `${formatNumber(merge.holeAreaMm2)} mm² (presa lucida): da verificare; se non è una sola presa, dividila.`
  );
}

/**
 * Avvisi dell'identificazione consapevole dei buchi: una riga per ogni regione unita automaticamente e,
 * se l'impostazione "prese lucide" non corrisponde a quella usata dall'ultima identificazione, l'invito a ricalcolare.
 */
export function autoMergeNotices(regions: RegionsDocument, hasGlossyHolds: boolean): Notice[] {
  const notices: Notice[] = [];
  for (const region of regions.regions) {
    const text = describeAutoMerge(region);
    if (text) notices.push({ level: 'warning', text });
  }
  const merged = regions.mergeGlossyHoles ?? false;
  if (hasGlossyHolds && !merged) {
    notices.push({
      level: 'info',
      text: 'Le regioni sono state identificate senza "prese lucide": "Ricalcola" unisce le prese spezzate da buchi senza dati (sostituisce le modifiche manuali).',
    });
  } else if (!hasGlossyHolds && merged) {
    notices.push({
      level: 'info',
      text: 'Le regioni sono state identificate con "prese lucide", ora disattivate: "Ricalcola" per identificarle senza unire i buchi.',
    });
  }
  return notices;
}

/** Messaggio dopo un'operazione sulle regioni: l'operazione e gli eventuali avvisi del server. */
export function operationMessage(response: Pick<RegionOperationResponse, 'operation' | 'notices'>): { text: string; hasNotices: boolean } {
  const notices = response.notices ?? [];
  return { text: [`Fatto: ${response.operation}.`, ...notices].join(' '), hasNotices: notices.length > 0 };
}
