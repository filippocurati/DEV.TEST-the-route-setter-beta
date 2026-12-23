import type { RevisionStatus, RevisionSummary, RouteDetail } from '../api/routeApi';

/**
 * Etichette mostrate all'utente per gli stati di revisione. Lo stato `Smontata` del backend
 * (revisione sostituita in parete o via smontata) si presenta come `Storica`: resta solo consultabile.
 */
export const STATUS_LABELS: Readonly<Record<RevisionStatus, string>> = Object.freeze({
  InCorso: 'In corso',
  Completata: 'Completata',
  Montata: 'Montata',
  Smontata: 'Storica',
});

/** Azione disponibile o motivo per cui non lo e. */
export interface ActionRule {
  readonly allowed: boolean;
  /** Spiegazione per l'utente quando l'azione non e disponibile. */
  readonly reason: string | null;
}

/** Azioni di stato e di gestione disponibili per una singola revisione. */
export interface RevisionActions {
  /** Apertura nell'editor modificabile (solo revisione in corso). */
  readonly edit: boolean;
  /** Passaggio a Completata: richiede l'editor per il controllo di compenetrazione. */
  readonly complete: boolean;
  readonly reopen: ActionRule;
  readonly mount: ActionRule;
  readonly unmount: ActionRule;
  readonly remove: ActionRule;
}

/** Azioni a livello di via. */
export interface RouteActions {
  readonly createRevision: ActionRule;
  readonly remove: ActionRule;
}

const ALLOWED: ActionRule = Object.freeze({ allowed: true, reason: null });

/** Costruisce una regola negata con la relativa spiegazione. */
function denied(reason: string): ActionRule {
  return { allowed: false, reason };
}

/** Indica se lo stato rappresenta una revisione ancora aperta (modificabile o riapribile). */
export function isOpenStatus(status: RevisionStatus): boolean {
  return status === 'InCorso' || status === 'Completata';
}

/** Indica se una revisione e modificabile nell'editor. */
export function isEditableStatus(status: RevisionStatus): boolean {
  return status === 'InCorso';
}

/** Revisione aperta della via, se esiste (al massimo una per le regole del backend). */
export function openRevisionOf(route: Pick<RouteDetail, 'revisions'>): RevisionSummary | null {
  return route.revisions.find((revision) => isOpenStatus(revision.status)) ?? null;
}

/** Regole delle azioni di una revisione, coerenti con le transizioni ammesse dal backend. */
export function revisionActions(route: Pick<RouteDetail, 'revisions'>, revision: RevisionSummary): RevisionActions {
  const open = openRevisionOf(route);
  const firstRevision = revision.number === 1;
  return {
    edit: revision.status === 'InCorso',
    complete: revision.status === 'InCorso',
    reopen: revision.status === 'Completata' ? ALLOWED : denied('Si puo riaprire solo una revisione completata.'),
    mount: revision.status === 'Completata' ? ALLOWED : denied('Si puo montare solo una revisione completata.'),
    unmount: revision.status !== 'Montata'
      ? denied('Si puo smontare solo la revisione montata.')
      : open
        ? denied(`La revisione ${open.number} e ancora aperta: eliminala prima di smontare la via.`)
        : ALLOWED,
    remove: !isOpenStatus(revision.status)
      ? denied('Le revisioni montate o smontate restano nello storico.')
      : firstRevision
        ? denied('La prima revisione non si elimina: elimina eventualmente l\'intera via.')
        : ALLOWED,
  };
}

/** Regole delle azioni sulla via. */
export function routeActions(route: Pick<RouteDetail, 'revisions'>): RouteActions {
  const mounted = route.revisions.some((revision) => revision.status === 'Montata');
  const everMounted = route.revisions.some((revision) => revision.status === 'Montata' || revision.status === 'Smontata');
  const open = openRevisionOf(route);
  return {
    createRevision: !mounted
      ? denied(everMounted
        ? 'La via e smontata: resta solo come storico.'
        : 'Una nuova revisione si crea solo da una via montata.')
      : open
        ? denied(`La revisione ${open.number} e gia aperta.`)
        : ALLOWED,
    remove: everMounted ? denied('Una via gia montata resta nello storico e non puo essere eliminata.') : ALLOWED,
  };
}

/**
 * Revisione da aprire nell'editor dalla scheda di una via: quella aperta (in corso o completata)
 * se esiste, altrimenti quella che determina lo stato della via (montata o ultima).
 */
export function editorRevisionOf(route: { readonly openRevision: { readonly number: number } | null; readonly currentRevision: number }): number {
  return route.openRevision?.number ?? route.currentRevision;
}

/**
 * Regola di "Nuova revisione" sulla scheda della via, dai soli dati del sommario: ammessa per una via
 * montata senza revisioni aperte, come `routeActions(...).createRevision` sul dettaglio.
 */
export function cardNewRevisionRule(route: {
  readonly status: RevisionStatus;
  readonly openRevision: { readonly number: number } | null;
}): ActionRule {
  if (route.openRevision) return denied(`La revisione ${route.openRevision.number} e gia aperta: continua a lavorare su quella.`);
  if (route.status === 'Smontata') return denied('La via e smontata: resta solo come storico.');
  if (route.status !== 'Montata') return denied('Una nuova revisione si crea solo da una via montata.');
  return ALLOWED;
}

/** Etichetta del numero della catena, oppure null se la via non lo indica. */
export function chainLabel(chainNumber: string): string | null {
  const value = chainNumber.trim();
  return value ? `Catena ${value}` : null;
}

/** Una via smontata (nessuna revisione montata o aperta) appartiene allo storico della zona. */
export function isHistorical(route: { readonly status: RevisionStatus; readonly openRevision: unknown }): boolean {
  return route.status === 'Smontata' && !route.openRevision;
}
