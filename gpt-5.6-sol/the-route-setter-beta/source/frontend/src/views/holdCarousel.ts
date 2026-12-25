import { createElement } from '../app/dom';
import { holdDisplayName, type HoldManifest } from '../api/holdApi';
import { optionLabel, type HoldOptions, type HoldSet } from '../api/holdSetApi';
import { usageLabel, type HoldUsage } from '../api/holdUsageApi';
import { versionedPreviewUrl } from '../holds/previewVersions';

/** Comandi del carosello verso la vista che lo ospita. */
export interface HoldCarouselCallbacks {
  /** Apre il dettaglio 3D della presa scelta. */
  openHold(hold: HoldManifest): void;
  /** Ricarica le prese dopo un errore. */
  retry(): void;
}

/** Spostamento minimo (px) oltre il quale un trascinamento col mouse non e piu un clic. */
const DRAG_THRESHOLD_PX = 5;

/**
 * Carosello orizzontale delle miniature di un set: scroll-snap nativo (trackpad e touch), frecce
 * che compaiono solo con contenuto in overflow, trascinamento col mouse e frecce della tastiera.
 */
export class HoldCarousel {
  readonly element: HTMLElement;
  private readonly track: HTMLUListElement;
  private readonly previous: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly resizeObserver: ResizeObserver | null;
  private suppressClick = false;

  /** Crea la struttura vuota del carosello per il set indicato. */
  constructor(private readonly set: HoldSet, private readonly callbacks: HoldCarouselCallbacks) {
    this.element = createElement('div', 'hold-carousel');
    this.element.dataset.holdCarousel = '';
    this.element.setAttribute('role', 'region');
    this.element.setAttribute('aria-roledescription', 'carosello');
    this.element.setAttribute('aria-label', `Prese del set ${set.name}`);
    this.previous = this.arrow('prev', 'Prese precedenti', '‹');
    this.next = this.arrow('next', 'Prese successive', '›');
    const viewport = createElement('div', 'carousel-viewport');
    this.track = createElement('ul', 'carousel-track');
    this.track.dataset.carouselTrack = '';
    this.track.tabIndex = 0;
    this.track.setAttribute('aria-label', `Miniature delle prese del set ${set.name}`);
    viewport.append(this.track);
    this.element.append(this.previous, viewport, this.next);

    this.previous.addEventListener('click', () => this.page(-1));
    this.next.addEventListener('click', () => this.page(1));
    this.track.addEventListener('scroll', () => this.updateArrows(), { passive: true });
    this.track.addEventListener('keydown', (event) => this.onKeyDown(event));
    this.enableMouseDrag();
    this.resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.updateArrows());
    this.resizeObserver?.observe(this.track);
  }

  /** Mostra card scheletro durante il caricamento. */
  showLoading(count: number): void {
    this.element.setAttribute('aria-busy', 'true');
    this.track.replaceChildren(...Array.from({ length: Math.max(1, Math.min(count, 8)) }, () => {
      const item = createElement('li', 'carousel-slide');
      item.setAttribute('aria-hidden', 'true');
      item.append(createElement('span', 'carousel-card carousel-card--skeleton'));
      return item;
    }));
    this.updateArrows();
  }

  /**
   * Mostra le miniature delle prese e la card finale verso il dettaglio del set.
   * `used` elenca le prese usate da vie completate o montate; null se la disponibilita non e nota.
   */
  showHolds(holds: readonly HoldManifest[], options: HoldOptions | null, used: ReadonlyMap<string, HoldUsage> | null): void {
    this.element.removeAttribute('aria-busy');
    if (holds.length === 0) {
      this.showEmpty();
      return;
    }
    const slides = holds.map((hold, index) => this.slide(hold, index, holds.length, options, used));
    slides.push(this.moreSlide('Aggiungi presa', 'Apri il set per gestire le prese'));
    this.track.replaceChildren(...slides);
    this.track.scrollLeft = 0;
    this.updateArrows();
  }

  /** Stato vuoto: invito ad aggiungere prese dal dettaglio del set. */
  showEmpty(): void {
    this.element.removeAttribute('aria-busy');
    const item = createElement('li', 'carousel-slide carousel-slide--empty');
    const box = createElement('div', 'carousel-empty');
    box.dataset.carouselEmpty = '';
    const link = createElement('a', 'button-link button-success', 'Aggiungi presa');
    link.href = `#/anagrafica/${this.set.id}`;
    link.dataset.carouselAddHold = '';
    box.append(
      createElement('span', 'carousel-empty-title', 'Nessuna presa nel set'),
      createElement('span', 'carousel-empty-text', 'Apri il set e aggiungi i modelli GLB delle prese.'),
      link,
    );
    item.append(box);
    this.track.replaceChildren(item);
    this.updateArrows();
  }

  /** Stato di errore con possibilita di riprovare. */
  showError(message: string): void {
    this.element.removeAttribute('aria-busy');
    const item = createElement('li', 'carousel-slide carousel-slide--empty');
    const box = createElement('div', 'carousel-empty carousel-empty--error');
    const retry = createElement('button', 'secondary', 'Riprova');
    retry.type = 'button';
    retry.dataset.carouselRetry = '';
    retry.addEventListener('click', () => this.callbacks.retry());
    box.append(createElement('span', 'carousel-empty-text', message), retry);
    item.append(box);
    this.track.replaceChildren(item);
    this.updateArrows();
  }

  /** Smette di osservare le dimensioni del carosello. */
  dispose(): void {
    this.resizeObserver?.disconnect();
  }

  /** Crea un pulsante freccia, nascosto finche non c'e overflow. */
  private arrow(direction: 'prev' | 'next', label: string, glyph: string): HTMLButtonElement {
    const button = createElement('button', `carousel-arrow carousel-arrow--${direction}`, glyph);
    button.type = 'button';
    button.hidden = true;
    button.dataset[direction === 'prev' ? 'carouselPrev' : 'carouselNext'] = '';
    button.setAttribute('aria-label', label);
    return button;
  }

  /** Crea la card di una presa. */
  private slide(
    hold: HoldManifest, index: number, total: number, options: HoldOptions | null, used: ReadonlyMap<string, HoldUsage> | null,
  ): HTMLLIElement {
    const name = holdDisplayName(hold);
    const typeLabel = optionLabel(options?.holdTypes, hold.type);
    const item = createElement('li', 'carousel-slide');
    item.setAttribute('aria-roledescription', 'slide');
    item.setAttribute('aria-label', `${index + 1} di ${total}`);
    const card = createElement('button', 'carousel-card');
    card.type = 'button';
    card.dataset.carouselHold = hold.id;
    const availability = used ? availabilityBadge(used.get(hold.id)) : null;
    if (used) card.dataset.holdUsed = String(used.has(hold.id));
    card.setAttribute('aria-label', [`Dettagli ${name}`, typeLabel, availability?.textContent].filter(Boolean).join(', '));
    const media = createElement('span', 'carousel-card-media');
    if (hold.previewUrl) {
      const image = createElement('img');
      image.src = versionedPreviewUrl(hold.previewUrl);
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.draggable = false;
      image.dataset.holdPreview = '';
      image.addEventListener('error', () => {
        image.replaceWith(createElement('span', 'carousel-card-placeholder', 'Anteprima non disponibile'));
      }, { once: true });
      media.append(image);
    } else {
      media.append(createElement('span', 'carousel-card-placeholder', 'Anteprima non disponibile'));
    }
    const body = createElement('span', 'carousel-card-body');
    const title = createElement('span', 'carousel-card-name', name);
    title.title = name;
    const type = createElement('span', 'carousel-card-type', typeLabel);
    type.dataset.holdType = hold.type ?? '';
    body.append(title, type);
    if (availability) body.append(availability);
    card.append(media, body);
    card.addEventListener('click', (event) => {
      if (this.suppressClick) {
        event.preventDefault();
        return;
      }
      this.callbacks.openHold(hold);
    });
    item.append(card);
    return item;
  }

  /** Card finale che porta al dettaglio del set. */
  private moreSlide(title: string, text: string): HTMLLIElement {
    const item = createElement('li', 'carousel-slide');
    const link = createElement('a', 'carousel-card carousel-card--more');
    link.href = `#/anagrafica/${this.set.id}`;
    link.dataset.carouselOpenSet = '';
    link.draggable = false;
    const plus = createElement('span', 'carousel-more-icon', '+');
    plus.setAttribute('aria-hidden', 'true');
    link.append(plus, createElement('span', 'carousel-more-title', title), createElement('span', 'carousel-more-text', text));
    item.append(link);
    return item;
  }

  /** Scorre di circa una pagina nella direzione indicata. */
  private page(direction: -1 | 1): void {
    this.track.scrollBy({ left: direction * Math.max(this.track.clientWidth * 0.85, 160), behavior: scrollBehavior() });
  }

  /** Mostra le frecce solo se il contenuto supera la larghezza e disabilita quella al limite. */
  private updateArrows(): void {
    const max = this.track.scrollWidth - this.track.clientWidth;
    const overflow = max > 2;
    const atStart = this.track.scrollLeft <= 2;
    const atEnd = this.track.scrollLeft >= max - 2;
    this.previous.hidden = !overflow;
    this.next.hidden = !overflow;
    this.previous.disabled = !overflow || atStart;
    this.next.disabled = !overflow || atEnd;
    this.element.dataset.overflow = String(overflow);
    this.element.dataset.atStart = String(atStart);
    this.element.dataset.atEnd = String(atEnd);
  }

  /** Frecce, Home e Fine scorrono la traccia quando ha il focus. */
  private onKeyDown(event: KeyboardEvent): void {
    const step = (this.track.querySelector<HTMLElement>('.carousel-slide')?.offsetWidth ?? 160) + 16;
    const moves: Record<string, () => void> = {
      ArrowRight: () => this.track.scrollBy({ left: step, behavior: scrollBehavior() }),
      ArrowLeft: () => this.track.scrollBy({ left: -step, behavior: scrollBehavior() }),
      Home: () => this.track.scrollTo({ left: 0, behavior: scrollBehavior() }),
      End: () => this.track.scrollTo({ left: this.track.scrollWidth, behavior: scrollBehavior() }),
    };
    const move = moves[event.key];
    if (!move || event.target !== this.track) return;
    event.preventDefault();
    move();
  }

  /** Trascinamento con il mouse: touch e trackpad usano lo scorrimento nativo. */
  private enableMouseDrag(): void {
    let startX = 0;
    let startScroll = 0;
    let pointerId: number | null = null;
    let dragging = false;
    this.track.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      pointerId = event.pointerId;
      startX = event.clientX;
      startScroll = this.track.scrollLeft;
      dragging = false;
      this.suppressClick = false;
    });
    this.track.addEventListener('pointermove', (event) => {
      if (event.pointerId !== pointerId) return;
      const delta = event.clientX - startX;
      if (!dragging && Math.abs(delta) > DRAG_THRESHOLD_PX) {
        dragging = true;
        this.track.setPointerCapture(event.pointerId);
        this.element.dataset.dragging = 'true';
      }
      if (dragging) this.track.scrollLeft = startScroll - delta;
    });
    /** Termina il trascinamento lasciando che lo scroll-snap riallinei la traccia. */
    const end = (event: PointerEvent): void => {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
      if (this.track.hasPointerCapture(event.pointerId)) this.track.releasePointerCapture(event.pointerId);
      delete this.element.dataset.dragging;
      if (dragging) {
        this.suppressClick = true;
        // Il click sintetico segue subito il pointerup: dopo un giro di eventi torna attivo.
        setTimeout(() => { this.suppressClick = false; }, 0);
      }
      dragging = false;
    };
    this.track.addEventListener('pointerup', end);
    this.track.addEventListener('pointercancel', end);
    this.track.addEventListener('click', (event) => {
      if (this.suppressClick) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
  }
}

/** Etichetta di disponibilita di una presa: libera, oppure in uso con il nome della via. */
export function availabilityBadge(usage: HoldUsage | undefined): HTMLElement {
  const badge = createElement('span', 'hold-availability', usage ? usageLabel(usage) : 'Disponibile');
  badge.dataset.holdAvailability = usage ? 'used' : 'available';
  if (usage) badge.title = `Via "${usage.routeName}", zona "${usage.zoneName}"`;
  return badge;
}

/** Scorrimento animato salvo preferenza per il movimento ridotto. */
function scrollBehavior(): ScrollBehavior {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
