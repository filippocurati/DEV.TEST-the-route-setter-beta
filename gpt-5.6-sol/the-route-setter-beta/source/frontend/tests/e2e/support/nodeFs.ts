/**
 * Accesso minimo al file system di Node per i test E2E (lettura della fixture dei set e dei GLB).
 * Il progetto non include i tipi di Node: il modulo viene ottenuto con `process.getBuiltinModule`
 * (Node 22) e tipizzato solo per le funzioni usate dai test.
 */
interface NodeFileSystem {
  readFileSync(path: string): Uint8Array;
  readFileSync(path: string, encoding: 'utf8'): string;
  existsSync(path: string): boolean;
  readdirSync(path: string): string[];
}

/** Modulo `node:fs` del processo che esegue i test. */
export const fileSystem = (globalThis as unknown as {
  process: { getBuiltinModule(id: 'node:fs'): NodeFileSystem };
}).process.getBuiltinModule('node:fs');
