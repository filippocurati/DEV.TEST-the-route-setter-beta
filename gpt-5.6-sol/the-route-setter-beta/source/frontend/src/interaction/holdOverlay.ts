import type {
  InteractionSnapshot,
  MoveDirection,
  RotationDirection,
  SceneActionResult,
} from './interactionTypes';

/** Comandi delegati alla scena: l'overlay gestisce i gesti, non lo stato fisico. */
export interface HoldOverlayActions {
  /** Apre il dettaglio del modello selezionato. */
  details(): void;
  /** Attiva il bersaglio per scegliere un punto di aggancio. */
  attach(): SceneActionResult;
  /** Cerca una posa libera davanti alla parete per la presa agganciata. */
  detach(): SceneActionResult;
  /** Abilita i controlli di traslazione della presa agganciata. */
  moveMode(): SceneActionResult;
  /** Richiede un passo di traslazione tangente alla superficie. */
  move(direction: MoveDirection): SceneActionResult;
  /** Abilita i controlli di rotazione attorno alla normale locale. */
  rotateMode(): SceneActionResult;
  /** Richiede passi angolari nel verso indicato, soggetti ai limiti fisici. */
  rotate(direction: RotationDirection, steps?: number): SceneActionResult;
  /** Avvia un'anteprima di movimento associata al puntatore e all'eventuale asse. */
  beginMoveDrag(direction: MoveDirection | 'free', point: { x: number; y: number }, pointerId: number): SceneActionResult;
  /** Aggiorna il candidato visivo senza spostare il corpo fisico. */
  updateMoveDrag(point: { x: number; y: number }, pointerId: number): void;
  /** Valida il candidato al rilascio del puntatore e conclude il movimento. */
  commitMoveDrag(pointerId: number): SceneActionResult;
  /** Avvia l'anteprima angolare mantenendo la posa fisica iniziale. */
  beginRotationDrag(point: { x: number; y: number }, pointerId: number): SceneActionResult;
  /** Aggiorna l'angolo candidato dal movimento del puntatore. */
  updateRotationDrag(point: { x: number; y: number }, pointerId: number): void;
  /** Valida l'orientamento candidato e conclude il gesto di rotazione. */
  commitRotationDrag(pointerId: number): SceneActionResult;
  /** Scarta l'anteprima senza applicare la trasformazione candidata. */
  cancelTransformDrag(): void;
  /** Rimuove la selezione dalla scena e la restituisce al catalogo. */
  remove(): void;
  /** Termina la modalita di interazione corrente. */
  cancel(): void;
  /** Sospende o ripristina i controlli camera durante i gesti dell'overlay. */
  setOrbitEnabled(enabled: boolean): void;
  /** Mostra l'esito dell'azione nel feedback applicativo. */
  feedback(result: SceneActionResult): void;
}

/** Overlay DOM unico per popup, hint e gizmo della hold selezionata. */
export class HoldOverlay {
  private readonly root: HTMLDivElement;
  private readonly menu: HTMLDivElement;
  private readonly hint: HTMLParagraphElement;
  private readonly moveHandles: HTMLDivElement;
  private readonly rotationHandles: HTMLDivElement;
  private readonly dragIndicator: HTMLDivElement;
  private readonly buttons = new Map<string, HTMLButtonElement>();
  private movePointer: {
    id: number;
    startX: number;
    startY: number;
    dragging: boolean;
    direction: MoveDirection;
    element: HTMLElement;
  } | null = null;
  private rotationPointer: {
    id: number;
    startX: number;
    startY: number;
    dragged: boolean;
    direction: RotationDirection;
    element: HTMLElement;
  } | null = null;
  private moveFrame: number | null = null;
  private pendingMovePoint: { x: number; y: number } | null = null;
  private rotationFrame: number | null = null;
  private pendingRotationPoint: { x: number; y: number } | null = null;

  /** Crea l'overlay, collega i controlli DOM e registra una sola volta i listener pointer. */
  constructor(private readonly container: HTMLElement, private readonly actions: HoldOverlayActions) {
    this.root = document.createElement('div');
    this.root.className = 'hold-overlay';
    this.root.dataset.holdOverlay = 'true';
    this.root.innerHTML = `
      <div class="hold-context-menu" role="toolbar" aria-label="Azioni presa selezionata" data-context-menu hidden>
        <button type="button" data-action="details">Dettagli</button>
        <button type="button" data-action="attach">Aggancia</button>
        <button type="button" data-action="detach">Sgancia</button>
        <button type="button" data-action="rotate">Ruota</button>
        <button type="button" data-action="move">Sposta</button>
        <button type="button" data-action="remove" class="danger">Rimuovi</button>
      </div>
      <div class="move-handles" data-move-handles hidden>
        <span data-move="up" aria-hidden="true">↑</span>
        <span data-move="left" aria-hidden="true">←</span>
        <span data-move="right" aria-hidden="true">→</span>
        <span data-move="down" aria-hidden="true">↓</span>
      </div>
      <div class="rotation-handles" data-rotation-handles hidden>
        <span data-rotate="counterclockwise" aria-hidden="true">↶</span>
        <span data-rotate="clockwise" aria-hidden="true">↷</span>
      </div>
      <div class="drag-indicator" data-drag-indicator hidden></div>
      <p class="interaction-hint" role="status" data-interaction-hint hidden>Premi Escape per terminare</p>
    `;
    container.append(this.root);
    this.menu = required<HTMLDivElement>(this.root, '[data-context-menu]');
    this.hint = required<HTMLParagraphElement>(this.root, '[data-interaction-hint]');
    this.moveHandles = required<HTMLDivElement>(this.root, '[data-move-handles]');
    this.rotationHandles = required<HTMLDivElement>(this.root, '[data-rotation-handles]');
    this.dragIndicator = required<HTMLDivElement>(this.root, '[data-drag-indicator]');
    this.root.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => this.buttons.set(button.dataset.action!, button));
    this.bindMenu();
    this.bindMoveHandles();
    this.bindRotationHandles();
  }

  /** Sincronizza visibilita, posizione e stato dei controlli con lo snapshot corrente della scena. */
  update(snapshot: InteractionSnapshot): void {
    const selected = snapshot.selected;
    const showMenu = Boolean(selected?.screenBounds.visible) && snapshot.mode !== 'attach-targeting' && !snapshot.exporting;
    this.menu.hidden = !showMenu;
    this.root.hidden = snapshot.exporting;
    // Le frecce vanno mostrate prima del layout: da nascoste non hanno dimensioni misurabili.
    this.moveHandles.hidden = snapshot.mode !== 'moving' || !selected?.screenBounds.visible || snapshot.exporting;
    this.rotationHandles.hidden = snapshot.mode !== 'rotating' || !selected?.screenBounds.visible || snapshot.exporting;
    if (selected && showMenu) {
      const detached = selected.physicalState === 'detached';
      this.buttons.get('attach')!.disabled = !detached;
      this.buttons.get('detach')!.disabled = detached;
      this.buttons.get('move')!.disabled = detached;
      this.buttons.get('rotate')!.disabled = detached;
      this.positionHandles(snapshot);
    }
    this.hint.hidden = snapshot.mode === 'idle' || snapshot.exporting;
    if (snapshot.mode !== 'moving') this.finishMove(false);
    if (snapshot.mode !== 'rotating') this.finishRotation();
    this.updateDragIndicator(snapshot);
  }

  /** Annulla le gesture locali e delega alla scena il rollback dell'eventuale preview 3D. */
  cancel(): void {
    this.finishMove(false);
    this.finishRotation();
    this.actions.cancelTransformDrag();
  }

  /** Collega le azioni semantiche del popup ai comandi forniti dal bootstrap applicativo. */
  private bindMenu(): void {
    this.buttons.get('details')!.addEventListener('click', () => this.actions.details());
    this.buttons.get('attach')!.addEventListener('click', () => this.report(this.actions.attach()));
    this.buttons.get('detach')!.addEventListener('click', () => this.report(this.actions.detach()));
    this.buttons.get('move')!.addEventListener('click', () => this.report(this.actions.moveMode()));
    this.buttons.get('rotate')!.addEventListener('click', () => this.report(this.actions.rotateMode()));
    this.buttons.get('remove')!.addEventListener('click', () => this.actions.remove());
  }

  /** Gestisce click e drag degli handle lineari, inclusi pointer capture e cancellazione. */
  private bindMoveHandles(): void {
    this.moveHandles.querySelectorAll<HTMLElement>('[data-move]').forEach((handle) => {
      handle.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        handle.setPointerCapture(event.pointerId);
        const direction = handle.dataset.move as MoveDirection;
        this.movePointer = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          dragging: false,
          direction,
          element: handle,
        };
      });
      handle.addEventListener('pointermove', (event) => {
        this.updateMovePointer(event);
      });
      handle.addEventListener('pointerup', (event) => {
        if (this.movePointer?.id !== event.pointerId) return;
        if (this.movePointer?.dragging) this.actions.updateMoveDrag(this.viewportPoint(event), event.pointerId);
        this.finishMove(true);
      });
      handle.addEventListener('pointercancel', () => this.finishMove(false));
      handle.addEventListener('lostpointercapture', () => this.finishMove(false));
    });
  }

  /** Gestisce click e drag degli handle angolari senza trasformare direttamente la hold reale. */
  private bindRotationHandles(): void {
    this.rotationHandles.querySelectorAll<HTMLElement>('[data-rotate]').forEach((handle) => {
      handle.addEventListener('pointerdown', (event) => {
        if (event.pointerType !== 'mouse' || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        handle.setPointerCapture(event.pointerId);
        this.rotationPointer = {
          id: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          dragged: false,
          direction: handle.dataset.rotate as RotationDirection,
          element: handle,
        };
      });
      handle.addEventListener('pointermove', (event) => {
        if (!this.rotationPointer || event.pointerId !== this.rotationPointer.id) return;
        if (!this.rotationPointer.dragged && Math.hypot(
          event.clientX - this.rotationPointer.startX,
          event.clientY - this.rotationPointer.startY,
        ) >= 4) {
          this.rotationPointer.dragged = true;
          this.report(this.actions.beginRotationDrag(this.viewportPointFromClient(
            this.rotationPointer.startX,
            this.rotationPointer.startY,
          ), event.pointerId));
        }
        if (this.rotationPointer.dragged) {
          this.pendingRotationPoint = this.viewportPoint(event);
          if (this.rotationFrame === null) {
            const pointerId = event.pointerId;
            this.rotationFrame = requestAnimationFrame(() => {
              this.rotationFrame = null;
              if (this.pendingRotationPoint) this.actions.updateRotationDrag(this.pendingRotationPoint, pointerId);
            });
          }
        }
      });
      handle.addEventListener('pointerup', (event) => {
        if (this.rotationPointer?.id !== event.pointerId) return;
        if (this.rotationPointer.dragged) {
          this.actions.updateRotationDrag(this.viewportPoint(event), event.pointerId);
          this.report(this.actions.commitRotationDrag(this.rotationPointer.id));
        }
        else this.report(this.actions.rotate(this.rotationPointer.direction));
        this.finishRotation(false);
      });
      handle.addEventListener('pointercancel', () => this.finishRotation(true));
      handle.addEventListener('lostpointercapture', () => this.finishRotation(true));
    });
  }

  /** Superata la soglia di 4 px avvia la preview e ne limita gli aggiornamenti a un RAF. */
  private updateMovePointer(event: PointerEvent): void {
    if (!this.movePointer || event.pointerId !== this.movePointer.id) return;
    const point = this.viewportPoint(event);
    if (!this.movePointer.dragging && Math.hypot(
      event.clientX - this.movePointer.startX,
      event.clientY - this.movePointer.startY,
    ) >= 4) {
      this.movePointer.dragging = true;
      this.report(this.actions.beginMoveDrag(
        this.movePointer.direction,
        this.viewportPointFromClient(this.movePointer.startX, this.movePointer.startY),
        event.pointerId,
      ));
    }
    if (!this.movePointer.dragging) return;
    this.pendingMovePoint = point;
    if (this.moveFrame === null) {
      const pointerId = event.pointerId;
      this.moveFrame = requestAnimationFrame(() => {
        this.moveFrame = null;
        if (this.pendingMovePoint) this.actions.updateMoveDrag(this.pendingMovePoint, pointerId);
      });
    }
  }

  /** Dispone popup e frecce su fasce distinte dentro il contenitore e centra la rotazione sul contatto. */
  private positionHandles(snapshot: InteractionSnapshot): void {
    const bounds = snapshot.selected!.screenBounds;
    const centerX = snapshot.selected!.contactScreenPoint?.x ?? (bounds.left + bounds.right) / 2;
    const centerY = snapshot.selected!.contactScreenPoint?.y ?? (bounds.top + bounds.bottom) / 2;
    const layout = layoutHoldControls(
      bounds,
      { width: this.container.clientWidth, height: this.container.clientHeight },
      { width: Math.max(this.menu.offsetWidth, 1), height: Math.max(this.menu.offsetHeight, 1) },
      snapshot.mode === 'moving',
      (this.moveHandles.firstElementChild as HTMLElement | null)?.offsetWidth,
    );
    this.menu.style.left = `${layout.menuLeft}px`;
    this.menu.style.top = `${layout.menuTop}px`;
    this.moveHandles.style.left = `${layout.centerX}px`;
    this.moveHandles.style.top = `${layout.centerY}px`;
    this.moveHandles.style.setProperty('--hold-half-width', `${layout.halfWidth}px`);
    this.moveHandles.style.setProperty('--hold-half-height', `${layout.halfHeight}px`);
    this.rotationHandles.style.left = `${centerX}px`;
    this.rotationHandles.style.top = `${centerY}px`;
  }

  /** Conclude il gesto lineare, applicando il click/commit richiesto oppure annullando la preview. */
  private finishMove(commit: boolean): void {
    if (!this.movePointer) return;
    const pointer = this.movePointer;
    this.movePointer = null;
    if (this.moveFrame !== null) cancelAnimationFrame(this.moveFrame);
    this.moveFrame = null;
    this.pendingMovePoint = null;
    if (pointer.element.hasPointerCapture(pointer.id)) pointer.element.releasePointerCapture(pointer.id);
    if (pointer.dragging) {
      if (commit) this.report(this.actions.commitMoveDrag(pointer.id));
      else this.actions.cancelTransformDrag();
    } else if (commit) {
      this.report(this.actions.move(pointer.direction));
    }
  }

  /** Rilascia pointer capture e frame pendenti della rotazione, con rollback quando richiesto. */
  private finishRotation(cancel = true): void {
    const pointer = this.rotationPointer;
    this.rotationPointer = null;
    if (this.rotationFrame !== null) cancelAnimationFrame(this.rotationFrame);
    this.rotationFrame = null;
    this.pendingRotationPoint = null;
    if (pointer?.element.hasPointerCapture(pointer.id)) pointer.element.releasePointerCapture(pointer.id);
    if (cancel && pointer?.dragged) this.actions.cancelTransformDrag();
  }

  /** Disegna l'indicatore DOM dalla presa al punto richiesto senza partecipare al picking 3D. */
  private updateDragIndicator(snapshot: InteractionSnapshot): void {
    const preview = snapshot.dragPreview;
    this.dragIndicator.hidden = !preview || snapshot.exporting;
    if (!preview) return;
    const dx = preview.requested.x - preview.start.x;
    const dy = preview.requested.y - preview.start.y;
    const length = Math.hypot(dx, dy);
    this.dragIndicator.style.left = `${preview.start.x}px`;
    this.dragIndicator.style.top = `${preview.start.y}px`;
    this.dragIndicator.style.width = `${length}px`;
    this.dragIndicator.style.rotate = `${Math.atan2(dy, dx)}rad`;
    this.dragIndicator.dataset.kind = preview.kind;
    this.dragIndicator.textContent = preview.angleDegrees === null ? '' : `${Math.round(preview.angleDegrees)}°`;
  }

  /** Converte un PointerEvent in coordinate CSS relative alla viewport della scena. */
  private viewportPoint(event: PointerEvent): { x: number; y: number } {
    return this.viewportPointFromClient(event.clientX, event.clientY);
  }

  /** Converte coordinate client assolute in coordinate locali della viewport. */
  private viewportPointFromClient(clientX: number, clientY: number): { x: number; y: number } {
    const bounds = this.container.getBoundingClientRect();
    return { x: clientX - bounds.left, y: clientY - bounds.top };
  }

  /** Propaga alla UI il risultato strutturato restituito da un comando scena. */
  private report(result: SceneActionResult): void {
    this.actions.feedback(result);
  }
}

const CONTROL_EDGE_PX = 8;
const DEFAULT_HANDLE_PX = 32;

/** Posizioni in pixel CSS del popup e del riquadro attorno a cui il CSS dispone le quattro frecce. */
export interface HoldControlsLayout {
  readonly menuLeft: number;
  readonly menuTop: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly halfWidth: number;
  readonly halfHeight: number;
}

/**
 * Limita il riquadro delle frecce al contenitore e, in modalita Sposta, riserva sopra la freccia "su"
 * una fascia per il popup: le due fasce non si sovrappongono per nessuna dimensione della presa.
 */
export function layoutHoldControls(
  bounds: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number },
  container: { readonly width: number; readonly height: number },
  menu: { readonly width: number; readonly height: number },
  moving: boolean,
  handleSize = DEFAULT_HANDLE_PX,
): HoldControlsLayout {
  /** Vincola il valore all'intervallo dando precedenza al limite inferiore. */
  const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));
  // Il CSS pone ogni freccia a 0.25 lati dal riquadro: l'ingombro esterno e di 1.25 lati.
  const reach = (handleSize || DEFAULT_HANDLE_PX) * 1.25 + CONTROL_EDGE_PX;
  const left = clamp(bounds.left, reach, container.width - reach);
  const right = clamp(bounds.right, left, container.width - reach);
  const top = clamp(bounds.top, reach + (moving ? menu.height + CONTROL_EDGE_PX : 0), container.height - reach);
  const bottom = clamp(bounds.bottom, top, container.height - reach);
  return {
    menuLeft: clamp((bounds.left + bounds.right) / 2 - menu.width / 2, CONTROL_EDGE_PX, container.width - menu.width - CONTROL_EDGE_PX),
    menuTop: moving
      ? top - reach - menu.height
      : clamp(bounds.top - menu.height - CONTROL_EDGE_PX, CONTROL_EDGE_PX, container.height - menu.height - CONTROL_EDGE_PX),
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
    halfWidth: (right - left) / 2,
    halfHeight: (bottom - top) / 2,
  };
}

/** Recupera un elemento obbligatorio dell'overlay e fallisce subito se il markup e incompleto. */
function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Overlay incompleto: ${selector}`);
  return element;
}
