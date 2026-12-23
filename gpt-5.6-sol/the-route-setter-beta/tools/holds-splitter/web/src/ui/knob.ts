/**
 * Potenziometro (manopola rotante) per un valore intero: trascinamento verticale o orizzontale, rotella (Maiusc = passi
 * da 5), tastiera (frecce ±1, Pagina su/giù ±10, Inizio/Fine), clic sulle tacche della scala. Corsa di 270°, 0 in
 * basso a sinistra. Accessibile come <code>role="slider"</code>.
 */

/** Ampiezza della corsa e angolo del minimo (gradi, 0 = in alto, senso orario positivo). */
export const KNOB_SWEEP_DEG = 270;
export const KNOB_START_DEG = -135;

/** Pixel di trascinamento per un'unità. */
export const KNOB_PIXELS_PER_STEP = 2.5;

/** Angolo dell'indice per un valore. */
export function knobAngle(value: number, min: number, max: number): number {
  const fraction = max > min ? (Math.max(min, Math.min(max, value)) - min) / (max - min) : 0;
  return KNOB_START_DEG + KNOB_SWEEP_DEG * fraction;
}

/** Valore intero per un angolo (gradi, 0 in alto); nella zona morta in basso va all'estremo più vicino. */
export function knobValueFromAngle(angleDeg: number, min: number, max: number): number {
  let angle = ((((angleDeg + 180) % 360) + 360) % 360) - 180; // in [−180, 180)
  if (angle < KNOB_START_DEG || angle > KNOB_START_DEG + KNOB_SWEEP_DEG) angle = angle < 0 ? KNOB_START_DEG : KNOB_START_DEG + KNOB_SWEEP_DEG;
  return Math.round(min + ((angle - KNOB_START_DEG) / KNOB_SWEEP_DEG) * (max - min));
}

/** Angolo (gradi, 0 in alto, orario) del punto (dx, dy) rispetto al centro, con y dello schermo verso il basso. */
export function pointerAngle(dx: number, dy: number): number {
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}

/** Valore dopo un trascinamento di (dx, dy) pixel dal valore di partenza (su e destra aumentano). */
export function knobValueFromDrag(start: number, dx: number, dy: number, min: number, max: number, fine = false): number {
  const steps = (dx - dy) / (KNOB_PIXELS_PER_STEP * (fine ? 4 : 1));
  return clampInt(start + steps, min, max);
}

/** Valore dopo una mossa della rotella (deltaY negativo = su = aumenta). */
export function knobValueFromWheel(value: number, deltaY: number, min: number, max: number, coarse = false): number {
  if (deltaY === 0) return value;
  return clampInt(value + (deltaY < 0 ? 1 : -1) * (coarse ? 5 : 1), min, max);
}

/** Valore dopo un tasto; null se il tasto non è della manopola. */
export function knobValueFromKey(value: number, key: string, min: number, max: number): number | null {
  switch (key) {
    case 'ArrowUp':
    case 'ArrowRight':
      return clampInt(value + 1, min, max);
    case 'ArrowDown':
    case 'ArrowLeft':
      return clampInt(value - 1, min, max);
    case 'PageUp':
      return clampInt(value + 10, min, max);
    case 'PageDown':
      return clampInt(value - 10, min, max);
    case 'Home':
      return min;
    case 'End':
      return max;
    default:
      return null;
  }
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Testi del valore: principale (grande) e secondario (scala). */
export interface KnobText {
  main: string;
  sub: string;
  /** Testo per i lettori di schermo. */
  aria: string;
}

export interface KnobOptions {
  min: number;
  max: number;
  value: number;
  label: string;
  /** Tacche della scala con l'etichetta (ad es. 25 → "4 mm"). */
  ticks: { value: number; label: string }[];
  format: (value: number) => KnobText;
}

/** Arco SVG da un angolo a un altro (gradi, 0 in alto), raggio r, centro (c, c). */
function arcPath(c: number, r: number, from: number, to: number): string {
  const point = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return [c + r * Math.sin(rad), c - r * Math.cos(rad)];
  };
  const [x0, y0] = point(from);
  const [x1, y1] = point(to);
  const large = Math.abs(to - from) > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

const SIZE = 168;

/** Manopola nel contenitore indicato. */
export class Knob {
  private value: number;
  private readonly element: HTMLElement;
  private readonly dial: SVGSVGElement;
  private drag: { x: number; y: number; start: number } | null = null;
  private disabled = false;

  /** A ogni cambio (trascinamento compreso). */
  onInput: ((value: number) => void) | null = null;

  constructor(
    container: HTMLElement,
    private readonly options: KnobOptions,
  ) {
    this.value = options.value;
    const c = SIZE / 2;
    const ticks = options.ticks
      .map((tick) => {
        const angle = knobAngle(tick.value, options.min, options.max);
        const rad = (angle * Math.PI) / 180;
        const x = c + (c - 10) * Math.sin(rad);
        const y = c - (c - 10) * Math.cos(rad);
        const x1 = c + (c - 26) * Math.sin(rad);
        const y1 = c - (c - 26) * Math.cos(rad);
        const x2 = c + (c - 20) * Math.sin(rad);
        const y2 = c - (c - 20) * Math.cos(rad);
        return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="knob-tick"/>
          <text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="knob-tick-label" data-tick="${tick.value}">${tick.label}</text>`;
      })
      .join('');
    container.innerHTML = `
      <div class="knob" tabindex="0" role="slider" aria-label="${options.label}" aria-valuemin="${options.min}" aria-valuemax="${options.max}">
        <svg viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}" aria-hidden="true">
          <path class="knob-track" d="${arcPath(c, c - 34, KNOB_START_DEG, KNOB_START_DEG + KNOB_SWEEP_DEG)}"/>
          <path class="knob-fill" data-fill d=""/>
          <circle class="knob-body" cx="${c}" cy="${c}" r="${c - 42}"/>
          <line class="knob-pointer" data-pointer x1="${c}" y1="${42 + 18}" x2="${c}" y2="${42 + 5}"/>
          ${ticks}
        </svg>
        <div class="knob-value"><strong data-main></strong><span data-sub></span></div>
      </div>`;
    this.element = container.querySelector<HTMLElement>('.knob')!;
    this.dial = this.element.querySelector('svg')!;
    this.bind();
    this.render();
  }

  get current(): number {
    return this.value;
  }

  /** Imposta il valore senza chiamare <code>onInput</code>. */
  set(value: number): void {
    this.value = clampInt(value, this.options.min, this.options.max);
    this.render();
  }

  setDisabled(disabled: boolean): void {
    this.disabled = disabled;
    this.element.classList.toggle('disabled', disabled);
    this.element.setAttribute('aria-disabled', String(disabled));
    this.element.tabIndex = disabled ? -1 : 0;
  }

  private change(value: number): void {
    const next = clampInt(value, this.options.min, this.options.max);
    if (next === this.value) return;
    this.value = next;
    this.render();
    this.onInput?.(next);
  }

  private render(): void {
    const c = SIZE / 2;
    const angle = knobAngle(this.value, this.options.min, this.options.max);
    const fill = this.dial.querySelector<SVGPathElement>('[data-fill]')!;
    fill.setAttribute('d', this.value > this.options.min ? arcPath(c, c - 34, KNOB_START_DEG, angle) : '');
    this.dial.querySelector<SVGLineElement>('[data-pointer]')!.setAttribute('transform', `rotate(${angle} ${c} ${c})`);
    const text = this.options.format(this.value);
    this.element.querySelector<HTMLElement>('[data-main]')!.textContent = text.main;
    this.element.querySelector<HTMLElement>('[data-sub]')!.textContent = text.sub;
    this.element.setAttribute('aria-valuenow', String(this.value));
    this.element.setAttribute('aria-valuetext', text.aria);
  }

  private bind(): void {
    const element = this.element;
    element.addEventListener('pointerdown', (event) => {
      if (this.disabled || event.button !== 0) return;
      const tick = (event.target as Element).closest?.('[data-tick]');
      if (tick) {
        this.change(Number(tick.getAttribute('data-tick')));
        return;
      }
      element.focus();
      element.setPointerCapture(event.pointerId);
      this.drag = { x: event.clientX, y: event.clientY, start: this.value };
      event.preventDefault();
    });
    element.addEventListener('pointermove', (event) => {
      if (!this.drag) return;
      this.change(knobValueFromDrag(this.drag.start, event.clientX - this.drag.x, event.clientY - this.drag.y, this.options.min, this.options.max, event.shiftKey));
    });
    const end = (event: PointerEvent) => {
      if (!this.drag) return;
      this.drag = null;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    };
    element.addEventListener('pointerup', end);
    element.addEventListener('pointercancel', end);
    element.addEventListener(
      'wheel',
      (event) => {
        if (this.disabled) return;
        event.preventDefault();
        this.change(knobValueFromWheel(this.value, event.deltaY, this.options.min, this.options.max, event.shiftKey));
      },
      { passive: false },
    );
    element.addEventListener('keydown', (event) => {
      if (this.disabled) return;
      const next = knobValueFromKey(this.value, event.key, this.options.min, this.options.max);
      if (next === null) return;
      event.preventDefault();
      event.stopPropagation();
      this.change(next);
    });
  }
}
