import type { HoldSet } from '../api/holdSetApi';

/** Restituisce un elemento obbligatorio oppure interrompe la vista in modo esplicito. */
export function requiredElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Elemento applicativo non disponibile: ${selector}`);
  }
  return element;
}

/** Crea un elemento con classe e testo opzionali; il testo non viene mai interpretato come HTML. */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** Crea il campione colore di un set (decorativo: il colore e ripetuto come testo accessibile). */
export function createColorSwatch(color: string, size: 'small' | 'large' = 'small'): HTMLSpanElement {
  const swatch = createElement('span', `color-swatch color-swatch--${size}`);
  swatch.style.backgroundColor = color;
  swatch.dataset.swatchColor = color;
  swatch.setAttribute('aria-hidden', 'true');
  return swatch;
}

/** Testo descrittivo del numero di prese, al singolare o al plurale. */
export function holdCountLabel(count: number): string {
  return count === 1 ? '1 presa' : `${count} prese`;
}

/** Riga riassuntiva accessibile di un set: descrizione, colore e conteggio. */
export function holdSetSummary(set: HoldSet): string {
  return `${set.description}, colore ${set.color}, ${holdCountLabel(set.holdCount)}`;
}

/** Formatta la data di creazione di un set in italiano, tollerando valori non validi. */
export function formatSetDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}
