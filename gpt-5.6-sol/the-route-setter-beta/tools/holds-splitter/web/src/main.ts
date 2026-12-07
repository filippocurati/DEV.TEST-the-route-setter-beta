import './style.css';
import { required } from './dom';
import { JobBar } from './jobBar';
import { parseRoute, routeHash } from './router';
import { showIdentifyScreen } from './screens/identifyScreen';
import { showNewSessionScreen } from './screens/newSessionScreen';
import { showSessionsScreen } from './screens/sessionsScreen';

/** Avvia l'interfaccia: barra del lavoro in ogni schermata e navigazione tra Sessioni, Nuova sessione, Identificazione. */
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
    const route = parseRoute(window.location.hash);
    switch (route.screen) {
      case 'sessions':
        dispose = showSessionsScreen(content);
        break;
      case 'new':
        dispose = showNewSessionScreen(content, (sessionId) => {
          void jobBar.refresh();
          window.location.hash = routeHash({ screen: 'identify', sessionId });
        });
        break;
      case 'identify':
        dispose = showIdentifyScreen(content, route.sessionId, () => void jobBar.refresh());
        break;
    }
  };
  window.addEventListener('hashchange', render);
  render();
}

bootstrap();
