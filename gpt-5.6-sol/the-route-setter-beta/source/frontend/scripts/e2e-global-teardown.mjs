import { removeRouteStorage } from './e2e-route-storage.mjs';

/** Rimuove l'archivio vie temporaneo al termine della suite E2E o di benchmark. */
export default function globalTeardown() {
  removeRouteStorage(process.env);
}
