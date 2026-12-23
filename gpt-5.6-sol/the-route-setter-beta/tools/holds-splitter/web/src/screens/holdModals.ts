/**
 * Parti comuni dei modali della presa ("Riporta dalla foto", "Leviga", "Gomma"): contesto passato dal dettaglio,
 * caricamento del modello nel visualizzatore del modale, riga delle messe a punto in attesa di "Rigenera la presa".
 */
import { api } from '../api/client';
import type { HoldSummary, ZonesInfo } from '../api/types';
import { escapeHtml } from '../dom';
import { HoldViewer, loadHoldModel, type LoadedHold } from '../holds/viewer';
import { Modal, pendingRebuildText } from '../ui/modal';

/** Contesto di un modale aperto dal dettaglio della presa. */
export interface HoldModalContext {
  sessionId: string;
  hold: HoldSummary;
  /** "Prese lucide" attivo nella sessione. */
  glossyEnabled: boolean;
  /** Zone salvate della presa (lette dal dettaglio), se note. */
  zonesInfo: ZonesInfo | null;
  /** Vero se nel pannello "Finitura" ci sono zone non salvate. */
  zonesDirty: boolean;
  /** Vero se c'è un lavoro in corso sulla sessione (le modifiche sono rifiutate dal server). */
  busy: () => boolean;
  /** Da chiamare dopo aver avviato un lavoro (la barra dei lavori si aggiorna subito). */
  jobStarted?: () => void;
  /**
   * Da chiamare dopo una modifica salvata sul server: il dettaglio si aggiorna (riepilogo, modello, anteprima) e
   * restituisce il riepilogo nuovo della presa.
   */
  changed: (what: ChangeKind) => Promise<HoldSummary | null>;
}

/** Cosa è cambiato: solo le messe a punto (riepilogo), oppure l'aspetto o la forma mostrata (modello e anteprima). */
export type ChangeKind = 'pending' | 'appearance' | 'shape' | 'zones' | 'photos';

/** Riga di stato del modale: messe a punto in attesa di "Rigenera la presa" (senza duplicare la barra del dettaglio). */
export function renderPendingStatus(modal: Modal, hold: HoldSummary, extra = ''): void {
  const count = hold.pendingChanges ? Math.max(1, hold.pendingChangeList?.length ?? 0) : 0;
  const list = hold.pendingChangeList ?? [];
  modal.status.innerHTML = `
    <span class="pending-chip" data-pending="${count > 0}" title="${escapeHtml(list.join('\n'))}">${escapeHtml(pendingRebuildText(count))}</span>
    ${count > 0 ? '<span class="hint">Si applicano con «Rigenera la presa» nella barra del dettaglio, dopo aver chiuso questa finestra.</span>' : ''}
    ${extra}`;
}

/** Visualizzatore 3D del modale con il modello della presa (caricato di nuovo: il modale ha la sua copia). */
export async function openModalViewer(container: HTMLElement, sessionId: string, hold: HoldSummary): Promise<{ viewer: HoldViewer; model: LoadedHold }> {
  const model = await loadHoldModel(api.holdModelUrl(sessionId, hold.id, hold.version));
  const viewer = new HoldViewer(container);
  viewer.show(model);
  return { viewer, model };
}

/** Intestazione di una sezione del pannello dei comandi con l'etichetta di quando vale. */
export function sectionHead(title: string, effect: 'immediate' | 'rebuild' | 'info', badge: string): string {
  return `<div class="modal-section-head"><h3>${escapeHtml(title)}</h3><span class="effect-chip" data-effect="${effect}">${escapeHtml(badge)}</span></div>`;
}
