// Elenchi chiusi dell'anagrafica prese usati dai set dimostrativi.
// Unico punto del tool: devono restare allineati a HoldCatalogOptions del backend
// (source/backend/src/TheRouteSetter.Api/Services/HoldSets/HoldCatalogOptions.cs), esposto da GET /api/hold-options.

/** Codici delle tipologie di presa, nell'ordine del backend. */
export const HOLD_TYPES = [
  'maniglione', 'tacca', 'lista', 'svaso', 'pinza', 'rovescio', 'laterale',
  'buco', 'monodito', 'bidito', 'corno', 'appoggio', 'macro', 'volume',
];

/** Codici degli ancoraggi, nell'ordine del backend. */
export const ANCHORINGS = ['viti', 'bullone', 'viti-e-bullone'];

/** Fori a vite della spec (vedi src/holes.js): viti passanti, viti cieche e inserti filettati. */
const SCREW_HOLES = new Set(['screw', 'blindScrew', 'insert']);

/**
 * Ancoraggio ricavato dai fori reali della spec: solo bulloni -> bullone, solo fori a vite -> viti, entrambi -> viti-e-bullone.
 * Restituisce null se la spec non ha fori riconosciuti.
 */
export function anchoringFromHoles(holes = []) {
  const bolt = holes.some((h) => h.type === 'bolt');
  const screw = holes.some((h) => SCREW_HOLES.has(h.type));
  if (bolt && screw) return 'viti-e-bullone';
  if (bolt) return 'bullone';
  if (screw) return 'viti';
  return null;
}
