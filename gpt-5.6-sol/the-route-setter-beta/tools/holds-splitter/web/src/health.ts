/** Risposta di <code>GET /api/health</code>. */
export interface HealthResponse {
  status: string;
  version: string;
}

/**
 * Testo da mostrare all'utente sullo stato del servizio.
 * @param health risposta del servizio, oppure <code>null</code> se non raggiungibile.
 */
export function describeHealth(health: HealthResponse | null): string {
  if (health === null) {
    return 'Servizio non raggiungibile: avvia HoldsSplitter.Api sulla porta 5090.';
  }
  return health.status === 'ok'
    ? `Servizio attivo, versione ${health.version}.`
    : `Servizio in stato inatteso: ${health.status}.`;
}
