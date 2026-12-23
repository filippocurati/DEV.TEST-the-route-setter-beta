import { mountEditorView } from '../editor/editorView';
import { mountNewRouteView } from '../registry/newRouteView';
import { mountRouteRedirectView } from '../registry/routeRedirectView';
import { mountZonesView } from '../registry/zonesView';
import { mountZoneView } from '../registry/zoneView';
import { mountHomeView } from '../views/homeView';
import { mountSetDetailView } from '../views/setDetailView';
import { mountSetRegistryView } from '../views/setRegistryView';
import { mountTracingSetPicker } from '../views/tracingSetPicker';
import { mountTracingWorkspace } from '../views/tracingWorkspace';
import type { AppRoute } from './router';
import type { AppView, ViewContext } from './view';

/** Monta la vista associata alla destinazione richiesta. */
export function createView(root: HTMLElement, route: AppRoute, context: ViewContext): AppView {
  switch (route.view) {
    case 'home': return pageView(mountHomeView(root, context));
    case 'zones': return mountZonesView(root, context);
    case 'zone': return mountZoneView(root, route.zoneId, context);
    case 'new-route': return mountNewRouteView(root, route.zoneId, context);
    case 'route': return mountRouteRedirectView(root, route.routeId, context);
    case 'editor': return mountEditorView(root, { routeId: route.routeId, revision: route.revision }, context);
    case 'registry': return pageView(mountSetRegistryView(root, context));
    case 'set-detail': return pageView(mountSetDetailView(root, route.setId, context));
    case 'tracing-picker': return pageView(mountTracingSetPicker(root, context));
    case 'workspace': return mountWorkspaceView(root, route.setId);
    // La shell porta gli indirizzi sconosciuti alla home prima di montare una vista.
    case 'not-found': return pageView(mountHomeView(root, context));
  }
}

/** Adatta una vista dei set di prese, che restituisce la propria funzione di smontaggio, al contratto della shell. */
function pageView(unmount: (() => void) | void): AppView {
  return { dispose: () => unmount?.() };
}

/**
 * Lo spazio di lavoro della tracciatura con un set vive per l'intera pagina: la shell ricarica la pagina per
 * uscirne, quindi non c'e nulla da rilasciare. Gli errori globali intercettati dalla shell compaiono nel
 * pannello del catalogo, come gli altri errori dello spazio di lavoro.
 */
function mountWorkspaceView(root: HTMLElement, setId: string): AppView {
  void mountTracingWorkspace(root, setId);
  return {
    dispose: () => undefined,
    notify: (message) => {
      const feedback = root.querySelector<HTMLElement>('[data-catalog-feedback]');
      if (feedback) feedback.textContent = message;
    },
  };
}
