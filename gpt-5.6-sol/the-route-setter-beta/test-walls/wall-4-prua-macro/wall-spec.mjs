// Geometria della parete "prua a piu facce con macro-volumi".
// Tre facce (L sinistra, F frontale, R destra) x tre bande (le prime due sono la prua, la terza sale fino a 15 m), definite con `panels` a vertici espliciti:
// a ogni quota i quattro punti A (esterno sx), B (spigolo sx), C (spigolo dx), D (esterno dx) stanno su tre
// rette orizzontali con direzione fissa per faccia, quindi ogni quad e planare e gli spigoli combaciano esattamente.
const rad = (deg) => (deg * Math.PI) / 180;

export const PROW = {
  levels: [0, 1.7, 3.7, 15],      // quote (m): pavimento, cambio pendenza, fine prua, sommita della parete
  planL: 45,                      // gradi di cui la faccia sinistra arretra in pianta (spigolo convesso)
  planR: 35,                      // idem per la faccia destra
  tiltF: [15, 25, 5],             // frontale: strapiombo, due bande; sopra la prua 5 gradi fino alla sommita
  tiltL: [-6, 12, 0],             // sinistra: banda bassa appoggiata, alta leggermente strapiombante, poi verticale
  tiltR: [28, 28, 5],             // destra: strapiombo ~30 sulle due bande, poi 5 gradi
  frontWidth: 1.3,                // larghezza frontale alla base
  widthL: [1.15, 1.15, 1.05, 1.05], // larghezza faccia sinistra alle quattro quote
  widthR: [1.0, 1.0, 0.9, 0.9],
};

export function prowSpec() {
  const p = PROW;
  const hL = [Math.cos(rad(p.planL)), 0, Math.sin(rad(p.planL))];     // direzione sx->dx lungo L
  const hR = [Math.cos(rad(-p.planR)), 0, Math.sin(rad(-p.planR))];   // direzione sx->dx lungo R
  let B = [0, 0, 0];
  let C = [p.frontWidth, 0, 0];
  const rows = [];
  for (let k = 0; k < p.levels.length; k += 1) {
    if (k > 0) {
      const dy = p.levels[k] - p.levels[k - 1];
      const dz = dy * Math.tan(rad(p.tiltF[k - 1]));                   // avanzamento della frontale
      // Lo spigolo deve stare anche nel piano della faccia laterale con la pendenza voluta.
      const dxB = (Math.cos(rad(p.planL)) * dz - dy * Math.tan(rad(p.tiltL[k - 1]))) / Math.sin(rad(p.planL));
      const dxC = (dy * Math.tan(rad(p.tiltR[k - 1])) - Math.cos(rad(p.planR)) * dz) / Math.sin(rad(p.planR));
      B = [B[0] + dxB, p.levels[k], B[2] + dz];
      C = [C[0] + dxC, p.levels[k], C[2] + dz];
    }
    const A = [B[0] - hL[0] * p.widthL[k], B[1], B[2] - hL[2] * p.widthL[k]];
    const D = [C[0] + hR[0] * p.widthR[k], C[1], C[2] + hR[2] * p.widthR[k]];
    rows.push({ A, B, C, D });
  }
  const quad = (id, left, right, k, color) => ({ id, vertices: [rows[k][left], rows[k][right], rows[k + 1][right], rows[k + 1][left]], color });
  return {
    name: 'wall-4-prua-macro',
    maxEdge: 1,
    panels: [
      quad('L/0', 'A', 'B', 0, '#7f9c8a'), quad('L/1', 'A', 'B', 1, '#8fb09a'),
      quad('F/0', 'B', 'C', 0, '#8d99a6'), quad('F/1', 'B', 'C', 1, '#a3adb8'),
      quad('R/0', 'C', 'D', 0, '#a3927c'), quad('R/1', 'C', 'D', 1, '#b5a48e'),
      quad('L/2', 'A', 'B', 2, '#9fb8a6'), quad('F/2', 'B', 'C', 2, '#b3bcc6'), quad('R/2', 'C', 'D', 2, '#c2b39e'),
    ],
    volumes: [
      // Cuneo grande in basso sulla frontale (rampa che sale verso l'alto).
      { id: 'CUNEO', type: 'wedge', on: 'F/0', u: 0.36, v: 0.42, size: [0.8, 0.9, 0.35], color: '#d9773c' },
      // Semisfera sfaccettata (8 spicchi x 3 anelli) sulla banda alta della frontale.
      { id: 'DOME', type: 'dome', on: 'F/1', u: 0.5, v: 0.5, size: [1.0, 1.0, 0.34], segments: 8, rings: 3, color: '#3c9bd9' },
      // Box sulla faccia destra, a cavallo dello spigolo F|R (sporge ~12 cm oltre lo spigolo, nel vuoto davanti alla frontale).
      { id: 'BOX', type: 'box', on: 'R/0', u: 0.28, v: 0.62, size: [0.8, 0.55, 0.28], color: '#d9c03c' },
    ],
  };
}

export const HOLD_TYPES_404 = [
  'macro', 'macro', 'macro', 'jug', 'jug', 'crimp', 'crimp', 'sloper', 'pinch', 'pocket',
  'foot', 'foot', 'foot', 'blob', 'rail', 'flat', 'horn', 'dual', 'duotex', 'sloper',
];
