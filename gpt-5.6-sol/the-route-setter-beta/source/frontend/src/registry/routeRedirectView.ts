import { fetchRoute } from '../api/routeApi';
import { editorRevisionOf } from '../app/statusRules';
import type { AppView, ViewContext } from '../app/view';
import { createRegistryPage, placeholderText } from './registryPage';

/**
 * Indirizzo di una via (`#/vie/{id}`): non c'e piu una pagina di dettaglio, dati e azioni di stato
 * stanno nel pannello laterale dell'editor. La vista apre l'editor sulla revisione aperta, o su quella
 * che determina lo stato della via, sostituendo la voce della cronologia.
 */
export function mountRouteRedirectView(container: HTMLElement, routeId: string, context: ViewContext): AppView {
  const page = createRegistryPage(container, {
    view: 'route',
    title: 'Via',
    breadcrumbs: [{ label: 'Tracciatura', route: { view: 'zones' } }, { label: 'Via' }],
  });
  const controller = new AbortController();
  let disposed = false;
  page.content.replaceChildren(placeholderText('Apertura della via...'));
  // Il messaggio lasciato da chi ha navigato qui prosegue verso l'editor.
  const flash = context.takeFlash() ?? undefined;

  void (async () => {
    try {
      const route = await fetchRoute(routeId, controller.signal);
      if (disposed) return;
      context.navigate({ view: 'editor', routeId: route.id, revision: editorRevisionOf(route) }, { replace: true, flash });
    } catch (error) {
      if (disposed) return;
      page.title.textContent = 'Via non disponibile';
      page.content.replaceChildren(placeholderText('La via richiesta non e disponibile.'));
      page.show(context.reporter.report(error, 'Route', 'Impossibile caricare la via.'), 'error');
    }
  })();

  return {
    dispose: () => {
      disposed = true;
      controller.abort();
    },
    notify: (message) => page.show(message, 'error'),
  };
}
