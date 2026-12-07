import { REVISION } from 'three';
import { describeHealth, type HealthResponse } from './health';

const statusElement = document.querySelector<HTMLParagraphElement>('#status');

/** Interroga il servizio e mostra lo stato. Fase 0: nessuna schermata ancora implementata. */
async function showHealth(): Promise<void> {
  let health: HealthResponse | null = null;
  try {
    const response = await fetch('/api/health');
    if (response.ok) {
      health = (await response.json()) as HealthResponse;
    }
  } catch {
    health = null;
  }
  if (statusElement) {
    statusElement.textContent = `${describeHealth(health)} three.js r${REVISION}.`;
  }
}

void showHealth();
