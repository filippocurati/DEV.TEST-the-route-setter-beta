type Environment = Record<string, string | undefined>;

/** Crea (una volta per esecuzione) la cartella temporanea dell'archivio vie dei test E2E. */
export function prepareRouteStorage(environment: Environment): string;
/** Elimina la cartella temporanea creata da prepareRouteStorage. */
export function removeRouteStorage(environment: Environment): void;
