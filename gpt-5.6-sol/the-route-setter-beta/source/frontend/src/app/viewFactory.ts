import { mountEditorView } from '../editor/editorView';
import { mountHomeView } from '../registry/homeView';
import { mountNewRouteView } from '../registry/newRouteView';
import { createRegistryPage, link } from '../registry/registryPage';
import { mountRouteRedirectView } from '../registry/routeRedirectView';
import { mountZonesView } from '../registry/zonesView';
import { mountZoneView } from '../registry/zoneView';
import type { AppRoute } from './router';
import type { AppView, ViewContext } from './view';

/** Monta la vista associata alla destinazione richiesta. */
export function createView(root: HTMLElement, route: AppRoute, context: ViewContext): AppView {
  switch (route.view) {
    case 'home': return mountHomeView(root, context);
    case 'zones': return mountZonesView(root, context);
    case 'zone': return mountZoneView(root, route.zoneId, context);
    case 'new-route': return mountNewRouteView(root, route.zoneId, context);
    case 'route': return mountRouteRedirectView(root, route.routeId, context);
    case 'editor': return mountEditorView(root, { routeId: route.routeId, revision: route.revision }, context);
    case 'not-found': return mountNotFoundView(root);
  }
}

/** Pagina per indirizzi non riconosciuti. */
function mountNotFoundView(root: HTMLElement): AppView {
  const page = createRegistryPage(root, { view: 'not-found', title: 'Pagina non trovata' });
  page.content.append(link('Torna alla pagina iniziale', { view: 'home' }, 'button-link'));
  return { dispose: () => undefined, notify: (message) => page.show(message, 'error') };
}
