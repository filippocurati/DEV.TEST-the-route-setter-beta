/** Testo sicuro da inserire in un modello HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Elemento obbligatorio dentro un contenitore. */
export function required<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Elemento mancante: ${selector}`);
  }
  return element;
}

/** Mostra un messaggio in un elemento di stato, come errore o come informazione. */
export function showMessage(element: HTMLElement, text: string, kind: 'error' | 'info' = 'info'): void {
  element.textContent = text;
  element.dataset.kind = kind;
  element.hidden = text.length === 0;
}

/** Testo di un errore qualsiasi. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
