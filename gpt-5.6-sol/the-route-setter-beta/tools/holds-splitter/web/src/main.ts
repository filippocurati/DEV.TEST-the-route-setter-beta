import './style.css';
import { required } from './dom';
import { JobBar } from './jobBar';
import { parseRoute, routeHash } from './router';
import { showExportScreen } from './screens/exportScreen';
import { showHoldsScreen } from './screens/holdsScreen';
import { showIdentifyScreen } from './screens/identifyScreen';
import { showNewSessionScreen } from './screens/newSessionScreen';
import { showSessionsScreen } from './screens/sessionsScreen';

/** Avvia l'interfaccia: barra del lavoro in ogni schermata e navigazione tra Sessioni, Nuova sessione, Identificazione, Prese, Esporta. */
function bootstrap(): void {
  const app = required<HTMLElement>(document, '#app');
  app.innerHTML = `
    <div class="job-bar" data-job-bar role="status" aria-live="polite" hidden></div>
    <main class="content" data-content></main>`;
  const content = required<HTMLElement>(app, '[data-content]');
  const jobBar = new JobBar(required(app, '[data-job-bar]'));
  jobBar.start();

  let dispose: () => void = () => undefined;
  const render = () => {
    dispose();
    // Ogni schermata riceve un contenitore nuovo: i gestori di eventi che registra sul proprio contenitore
    // spariscono con lui e non ricevono più gli eventi della schermata successiva.
    const host = document.createElement('div');
    host.className = 'screen-host';
    content.replaceChildren(host);
    const route = parseRoute(window.location.hash);
    switch (route.screen) {
      case 'sessions':
        dispose = showSessionsScreen(host);
        break;
      case 'new':
        dispose = showNewSessionScreen(host, (sessionId) => {
          void jobBar.refresh();
          window.location.hash = routeHash({ screen: 'identify', sessionId });
        });
        break;
      case 'identify':
        dispose = showIdentifyScreen(host, route.sessionId, () => void jobBar.refresh());
        break;
      case 'holds':
        dispose = showHoldsScreen(host, route.sessionId, route.holdId, () => void jobBar.refresh());
        break;
      case 'export':
        dispose = showExportScreen(host, route.sessionId, () => void jobBar.refresh());
        break;
    }
  };
  window.addEventListener('hashchange', render);
  render();
}

bootstrap();
