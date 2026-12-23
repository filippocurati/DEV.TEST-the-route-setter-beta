import './style.css';
import { AppShell } from './app/appShell';
import { createView } from './app/viewFactory';

/** Avvia la shell applicativa: router ad hash fra anagrafica vie ed editor 3D, anagrafica dei set di prese e tracciatura con un set. */
function bootstrap(): void {
  const app = document.querySelector<HTMLElement>('#app');
  if (!app) {
    throw new Error('Contenitore applicativo non disponibile.');
  }
  new AppShell(app, createView).start();
}

bootstrap();
