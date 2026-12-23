// Definizione della parete "diedro con tetto" (solo `panels` con vertici espliciti: giunzioni esatte).
// Coordinate in metri, Y in alto, l'arrampicatore sta su +Z. Lo spigolo interno parte dall'origine.
const rad = (deg) => (deg * Math.PI) / 180;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => mul(a, 1 / Math.hypot(...a));

/**
 * @param {object} [o]
 * @param {number} [o.leftAngle=55]  gradi fra la faccia sinistra e l'asse +Z (in pianta)
 * @param {number} [o.rightAngle=45] gradi fra la faccia destra e l'asse +Z (in pianta) -> diedro interno = somma
 * @param {number} [o.leftWidth=2.4] [o.rightWidth=1.9] larghezze delle due facce
 * @param {number} [o.height=2.5]    quota dello spigolo interno sotto il tetto
 * @param {number} [o.lean=0.18]     di quanto lo spigolo interno avanza verso l'esterno in `height` (strapiombo leggero)
 * @param {number} [o.roofRise=5]    gradi di cui il tetto sale verso l'esterno (tetto a 90-roofRise gradi di strapiombo)
 * @param {number} [o.lipHeight=0.7] altezza del labbro verticale
 * @param {number} [o.wallTop=15]   quota della sommita: sopra il labbro una parete verticale arriva fin qui
 * @param {boolean} [o.volumes=true]
 */
export function diedroTettoSpec(o = {}) {
  const { leftAngle = 55, rightAngle = 45, leftWidth = 2.4, rightWidth = 1.9, height = 2.5, lean = 0.18, roofRise = 5, lipHeight = 0.7, wallTop = 15, volumes = true } = o;
  const C0 = [0, 0, 0];
  const A0 = mul([-Math.sin(rad(leftAngle)), 0, Math.cos(rad(leftAngle))], leftWidth);   // estremo esterno faccia sinistra
  const B0 = mul([Math.sin(rad(rightAngle)), 0, Math.cos(rad(rightAngle))], rightWidth); // estremo esterno faccia destra
  const ab = sub(B0, A0);
  const out = norm([-ab[2], 0, ab[0]]);                 // orizzontale, perpendicolare alla corda A-B, verso l'esterno (+Z)
  const w = add([0, height, 0], mul(out, lean));        // direzione "in su" comune alle due facce (spigolo interno inclinato)
  const C1 = add(C0, w);
  const k = Math.tan(rad(roofRise));
  // Il bordo alto esterno di ogni faccia sta sul piano del tetto: y = C1.y + k * ((p - C1) . out)
  const top = (P0) => {
    const t = (height + k * (dot(sub(P0, C1), out))) / (height - k * lean);
    return add(P0, mul(w, t));
  };
  const A1 = top(A0);
  const B1 = top(B0);
  const up = [0, lipHeight, 0];
  const L1 = add(A1, up);
  const R1 = add(B1, up);
  const spec = {
    name: 'wall-3-diedro-tetto',
    maxEdge: 1,
    panels: [
      { id: 'SX', vertices: [A0, C0, C1, A1], color: '#8d99a6' },                 // faccia sinistra del diedro
      { id: 'DX', vertices: [C0, B0, B1, C1], color: '#a3927c' },                 // faccia destra del diedro
      { id: 'TETTO', vertices: [C1, B1, A1], color: '#7f9c8a' },                  // tetto triangolare (normale verso il basso)
      { id: 'LABBRO', vertices: [A1, B1, R1, L1], color: '#9a86a8' },             // fascia verticale sopra il tetto
      // parete verticale sopra il labbro, nello stesso piano, fino a wallTop (sommita orizzontale)
      { id: 'SOMMITA', vertices: [L1, R1, [R1[0], wallTop, R1[2]], [L1[0], wallTop, L1[2]]], color: '#a8a386' },
    ],
    volumes: volumes ? [
      // piramide accanto allo spigolo interno, sulla faccia sinistra (bordo a ~13 cm dallo spigolo)
      { id: 'VSPIG', type: 'pyramid', on: 'SX', u: 0.78, v: 0.5, size: [0.8, 0.9, 0.3], color: '#d9773c' },
      // prisma orizzontale sotto il margine del tetto, sulla faccia destra (faccia superiore = mensola, inferiore = rovescio)
      { id: 'VSOTTO', type: 'prism', on: 'DX', u: 0.55, v: 0.76, size: [0.6, 0.9, 0.28], rotation: 90, color: '#3c9bd9' },
      // piramide appesa al tetto
      { id: 'VTETTO', type: 'pyramid', on: 'TETTO', u: 0.36, v: 0.36, size: [0.6, 0.6, 0.22], rotation: 20, color: '#d9c03c' },
    ] : [],
  };
  return { spec, points: { A0, B0, C0, A1, B1, C1, out } };
}
