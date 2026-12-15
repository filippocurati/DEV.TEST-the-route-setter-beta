import './style.css';
import { startRouter, type Route, type ViewContext } from './app/router';
import { mountHomeView } from './views/homeView';
import { mountSetDetailView } from './views/setDetailView';
import { mountSetRegistryView } from './views/setRegistryView';
import { mountTracingSetPicker } from './views/tracingSetPicker';
import { mountTracingWorkspace } from './views/tracingWorkspace';

/** Monta la vista della rotta richiesta e restituisce l'eventuale funzione di smontaggio. */
function mountRoute(root: HTMLElement, route: Route, context: ViewContext): (() => void) | void {
  document.title = 'The Route Setter';
  document.documentElement.dataset.route = route.kind;
  let unmount: (() => void) | void;
  switch (route.kind) {
    case 'home': unmount = mountHomeView(root, context); break;
    case 'registry': unmount = mountSetRegistryView(root, context); break;
    case 'set-detail': unmount = mountSetDetailView(root, route.setId, context); break;
    case 'tracing-picker': unmount = mountTracingSetPicker(root, context); break;
    // Lo spazio di lavoro non si smonta: il router ricarica la pagina per uscirne.
    case 'workspace': void mountTracingWorkspace(root, route.setId); break;
  }
  return () => {
    // I dialog applicativi sono agganciati al body: vanno chiusi anche se la vista cambia con avanti/indietro.
    document.querySelectorAll<HTMLDialogElement>('dialog.app-dialog').forEach((dialog) => dialog.close());
    unmount?.();
  };
}

/** Punto di ingresso: avvia il router a hash sul contenitore applicativo. */
function bootstrap(): void {
  const app = document.querySelector<HTMLElement>('#app');
  if (!app) {
    throw new Error('Contenitore applicativo non disponibile.');
  }
  startRouter(app, mountRoute);
}

bootstrap();
