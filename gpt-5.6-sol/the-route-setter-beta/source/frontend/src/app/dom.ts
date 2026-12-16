/** Opzioni di creazione di un elemento: i testi entrano solo come textContent o attributi. */
export interface ElementOptions {
  readonly className?: string;
  readonly text?: string;
  readonly attrs?: Readonly<Record<string, string>>;
  readonly dataset?: Readonly<Record<string, string>>;
}

/** Crea un elemento DOM senza mai interpretare testo come HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElementOptions = {},
  children: ReadonlyArray<Node | string | null | undefined | false> = [],
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (options.className) element.className = options.className;
  if (options.text !== undefined) element.textContent = options.text;
  for (const [name, value] of Object.entries(options.attrs ?? {})) element.setAttribute(name, value);
  for (const [name, value] of Object.entries(options.dataset ?? {})) element.dataset[name] = value;
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    element.append(child);
  }
  return element;
}

/** Crea un pulsante con etichetta testuale e gestore del click. */
export function button(
  label: string,
  onClick: (event: MouseEvent) => void,
  options: ElementOptions & { readonly variant?: 'primary' | 'secondary' | 'danger'; readonly disabled?: boolean; readonly title?: string } = {},
): HTMLButtonElement {
  const variant = options.variant ?? 'primary';
  const element = el('button', {
    ...options,
    className: [variant === 'primary' ? '' : variant, options.className ?? ''].filter(Boolean).join(' '),
    text: label,
    attrs: { type: 'button', ...options.attrs },
  });
  element.disabled = options.disabled ?? false;
  if (options.title) element.title = options.title;
  element.addEventListener('click', onClick);
  return element;
}

/** Restituisce un elemento obbligatorio oppure interrompe in modo esplicito. */
export function requiredElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Elemento applicativo non disponibile: ${selector}`);
  }
  return element;
}

/** Formatta un istante ISO in data e ora locali leggibili. */
export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Crea un'immagine da un percorso API gia validato, con testo alternativo e caricamento pigro. */
export function apiImage(url: string, alt: string): HTMLImageElement {
  const image = el('img', { attrs: { alt, loading: 'lazy', decoding: 'async' } });
  image.src = url;
  return image;
}

/** Testo plurale semplice per conteggi italiani. */
export function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}
