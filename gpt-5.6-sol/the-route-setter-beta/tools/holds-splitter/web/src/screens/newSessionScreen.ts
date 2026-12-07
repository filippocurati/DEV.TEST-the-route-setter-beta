import { api } from '../api/client';
import type { FileSystemListing, GlbModelInfo } from '../api/types';
import { errorText, escapeHtml, required, showMessage } from '../dom';
import { formatBytes, formatNumber } from '../format';
import { routeHash } from '../router';

/** Valori predefiniti: il pannello dei modelli di esempio misura 1200 × 560 mm. */
const DEFAULT_LONG_MM = 1200;
const DEFAULT_SHORT_MM = 560;

/** Legge un numero da un campo; vuoto = <code>null</code>. */
export function readOptionalNumber(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  if (normalized.length === 0) {
    return null;
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : Number.NaN;
}

/**
 * Schermata Nuova sessione (§9.1): nome, GLB scelto navigando le cartelle del server o incollando il percorso,
 * riepilogo del file, lati del pannello, prese lucide, prese attese, parametri avanzati.
 */
export function showNewSessionScreen(root: HTMLElement, onStarted: (sessionId: string) => void): () => void {
  root.innerHTML = `
    <section class="screen narrow" aria-labelledby="new-title">
      <header class="screen-header">
        <div>
          <p class="eyebrow"><a href="${routeHash({ screen: 'sessions' })}">Sessioni</a></p>
          <h1 id="new-title">Nuova sessione</h1>
        </div>
      </header>
      <form class="form" data-form novalidate>
        <label>Nome della sessione <input name="name" required maxlength="100" placeholder="Pannello rosso" /></label>

        <fieldset>
          <legend>Modello GLB</legend>
          <div class="row">
            <input name="path" class="grow" placeholder="C:\\cartella\\modello.glb" spellcheck="false" />
            <button type="button" data-browse>Sfoglia…</button>
            <button type="button" data-inspect>Leggi</button>
          </div>
          <div class="browser" data-browser hidden>
            <div class="browser-path"><button type="button" data-up>↑ Su</button><span data-folder></span></div>
            <ul data-entries></ul>
          </div>
          <div class="summary" data-summary hidden></div>
        </fieldset>

        <fieldset>
          <legend>Pannello</legend>
          <div class="row">
            <label>Lato lungo (mm) <input name="long" inputmode="decimal" value="${DEFAULT_LONG_MM}" /></label>
            <label>Lato corto (mm) <input name="short" inputmode="decimal" value="${DEFAULT_SHORT_MM}" /></label>
            <label>Prese attese (facoltativo) <input name="expected" inputmode="numeric" placeholder="—" /></label>
          </div>
          <p class="question">Sono presenti prese lucide?
            <label class="inline"><input type="radio" name="glossy" value="no" checked /> No</label>
            <label class="inline"><input type="radio" name="glossy" value="yes" /> Sì</label>
          </p>
        </fieldset>

        <details>
          <summary>Parametri avanzati</summary>
          <div class="row">
            <label>Sporgenza minima (mm) <input name="minHeight" inputmode="decimal" value="4" /></label>
            <label>Area minima (mm²) <input name="minArea" inputmode="decimal" value="300" /></label>
            <label>Apertura (mm) <input name="opening" inputmode="decimal" value="1" /></label>
          </div>
          <div class="row">
            <label>Cella del raster (mm) <input name="cell" inputmode="decimal" placeholder="automatica (0,5)" /></label>
            <label>Scala dal lato
              <select name="scaleFrom"><option value="long">lungo</option><option value="short">corto</option></select>
            </label>
          </div>
          <p class="hint">Per il modello sintetico di prova serve una cella di 1,2 mm.</p>
        </details>

        <p class="message" data-message hidden></p>
        <div class="row end">
          <a class="button" href="${routeHash({ screen: 'sessions' })}">Annulla</a>
          <button type="submit" class="primary" data-submit>Crea e analizza</button>
        </div>
      </form>
    </section>`;

  const form = required<HTMLFormElement>(root, '[data-form]');
  const field = (name: string) => required<HTMLInputElement>(form, `[name="${name}"]`);
  const message = required<HTMLElement>(root, '[data-message]');
  const browser = required<HTMLElement>(root, '[data-browser]');
  const entries = required<HTMLElement>(root, '[data-entries]');
  const folder = required<HTMLElement>(root, '[data-folder]');
  const up = required<HTMLButtonElement>(root, '[data-up]');
  const summary = required<HTMLElement>(root, '[data-summary]');
  const submit = required<HTMLButtonElement>(root, '[data-submit]');
  let listing: FileSystemListing | null = null;
  let inspected: GlbModelInfo | null = null;

  async function browse(path: string | null): Promise<void> {
    try {
      listing = await api.listFolder(path);
      browser.hidden = false;
      folder.textContent = listing.path ?? 'Unità e cartelle';
      up.disabled = !listing.path;
      entries.innerHTML =
        listing.entries
          .map(
            (entry) => `<li><button type="button" class="entry" data-kind="${entry.kind}" data-path="${escapeHtml(entry.path)}">
              ${entry.kind === 'file' ? '📄' : '📁'} ${escapeHtml(entry.name)}${entry.sizeBytes != null ? ` <small>${formatBytes(entry.sizeBytes)}</small>` : ''}
            </button></li>`,
          )
          .join('') || '<li class="hint">Nessuna sottocartella né file .glb.</li>';
    } catch (error) {
      showMessage(message, errorText(error), 'error');
    }
  }

  async function inspect(): Promise<void> {
    const path = field('path').value.trim();
    inspected = null;
    summary.hidden = true;
    if (!path) {
      showMessage(message, 'Indica il percorso del file GLB.', 'error');
      return;
    }
    summary.hidden = false;
    summary.textContent = 'Lettura dell\'intestazione…';
    try {
      const { info } = await api.inspect(path);
      inspected = info;
      field('path').value = info.path;
      if (!field('name').value.trim()) {
        field('name').value = info.path.split(/[\\/]/).pop()?.replace(/\.glb$/i, '') ?? '';
      }
      summary.innerHTML = `
        <dl>
          <dt>Dimensione</dt><dd>${formatBytes(info.fileSizeBytes)}</dd>
          <dt>Vertici</dt><dd>${formatNumber(info.vertexCount)}</dd>
          <dt>Triangoli</dt><dd>${formatNumber(info.triangleCount)}</dd>
          <dt>Colore per vertice</dt><dd>${info.hasVertexColor ? `sì (${escapeHtml(info.colorFormat ?? '')})` : '<strong>no</strong>: il colore delle prese andrà assegnato a mano'}</dd>
          <dt>Texture</dt><dd>${escapeHtml(info.textureKind)}</dd>
        </dl>`;
      showMessage(message, '');
    } catch (error) {
      summary.hidden = true;
      showMessage(message, errorText(error), 'error');
    }
  }

  required<HTMLButtonElement>(root, '[data-browse]').addEventListener('click', () => {
    const current = field('path').value.trim();
    const parentOfFile = current.toLowerCase().endsWith('.glb') ? current.replace(/[\\/][^\\/]*$/, '') : current;
    void browse(parentOfFile || null);
  });
  required<HTMLButtonElement>(root, '[data-inspect]').addEventListener('click', () => void inspect());
  field('path').addEventListener('change', () => void inspect());
  up.addEventListener('click', () => void browse(listing?.parent ?? null));
  entries.addEventListener('click', (event) => {
    const entry = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-path]');
    if (!entry) {
      return;
    }
    if (entry.dataset.kind === 'file') {
      field('path').value = entry.dataset.path ?? '';
      browser.hidden = true;
      void inspect();
    } else {
      void browse(entry.dataset.path ?? null);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = field('name').value.trim();
    const longMm = readOptionalNumber(field('long').value);
    const shortMm = readOptionalNumber(field('short').value);
    const expected = readOptionalNumber(field('expected').value);
    const minHeight = readOptionalNumber(field('minHeight').value);
    const minArea = readOptionalNumber(field('minArea').value);
    const opening = readOptionalNumber(field('opening').value);
    const cell = readOptionalNumber(field('cell').value);
    const errors: string[] = [];
    if (!name) errors.push('Indica il nome della sessione.');
    if (!inspected) errors.push('Scegli un file GLB valido e leggine il riepilogo.');
    if (longMm === null || !(longMm > 0) || shortMm === null || !(shortMm > 0)) errors.push('I lati del pannello devono essere numeri positivi.');
    else if (shortMm > longMm) errors.push('Il lato corto non può superare il lato lungo.');
    if (expected !== null && !(Number.isInteger(expected) && expected >= 1)) errors.push('Le prese attese devono essere un numero intero positivo.');
    if ([minHeight, minArea].some((value) => value === null || !(value > 0)) || opening === null || !(opening >= 0)) errors.push('Parametri avanzati non validi.');
    if (cell !== null && !(cell >= 0.1 && cell <= 10)) errors.push('La cella deve essere tra 0,1 e 10 mm.');
    if (errors.length > 0) {
      showMessage(message, errors.join(' '), 'error');
      return;
    }
    submit.disabled = true;
    showMessage(message, 'Creazione della sessione…');
    try {
      const glossy = required<HTMLInputElement>(form, '[name="glossy"]:checked').value === 'yes';
      const result = await api.createSession({
        name,
        sourcePath: inspected!.path,
        panelLongMm: longMm,
        panelShortMm: shortMm,
        hasGlossyHolds: glossy,
        expectedHolds: expected,
        minHeightMm: minHeight,
        minAreaMm2: minArea,
        openingMm: opening,
        cellMm: cell,
        scaleFrom: required<HTMLSelectElement>(form, '[name="scaleFrom"]').value,
        analyze: true,
      });
      if (result.warning) {
        window.alert(result.warning);
      }
      onStarted(result.session.session.id);
    } catch (error) {
      submit.disabled = false;
      showMessage(message, errorText(error), 'error');
    }
  });

  return () => undefined;
}
