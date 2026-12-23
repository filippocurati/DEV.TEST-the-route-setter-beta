#!/usr/bin/env node
// Sorgente dei "Set prese" dimostrativi: scrive demo-sets/sets.json e demo-sets/<setId>/<nome>.spec.json.
// Il manifest porta anche l'anagrafica: nome del set e, per ogni presa, nome leggibile e tipologia (CATALOG_TYPES);
// l'ancoraggio lo ricava build-demo-sets.js dai fori reali della spec.
// Uso (dalla cartella tools/hold-generator): node demo-sets/genera-spec.js
// Dopo aver modificato questo file rigenera le spec e poi i modelli con: npm run build:demo-sets
//
// Convenzioni delle spec (vedi README): misure in mm, [u, v] normalizzati -1..1 sull'ingombro in pianta,
// v verso l'alto sulla parete, +Z fuori dalla parete; amount delle feature = frazione di size.z.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- helper
const size = (x, y, z) => ({ x, y, z });
const ellipse = () => ({ type: 'ellipse' });
const superellipse = (exponent) => ({ type: 'superellipse', exponent });
const egg = (taper) => ({ type: 'egg', taper });
const spline = (points) => ({ type: 'spline', points });
const dent = (center, radius, amount, profile = 'smooth', angle) => ({ type: 'dent', center, radius, ...(angle ? { angle } : {}), amount, profile });
/**
 * Tasca/presa profonda: labbro netto poco profondo (dish) più un incavo morbido che la approfondisce.
 * Un solo dish molto profondo ha pareti quasi verticali che in anteprima risultano rigate e seghettate.
 */
const pocket = (center, radius, amount) => [
  dent(center, radius, r3(amount * 0.4), 'dish'),
  dent(center, radius.map((r) => r3(r * 0.95)), r3(amount * 0.6), 'smooth'),
];
const bump = (center, radius, amount, profile = 'smooth', angle) => ({ type: 'bump', center, radius, ...(angle ? { angle } : {}), amount, profile });
const ridge = (pathUV, width, amount, profile = 'smooth', taper) => ({ type: 'ridge', path: pathUV, width, amount, profile, ...(taper ? { taper } : {}) });
const groove = (pathUV, width, amount, profile = 'smooth', taper) => ({ type: 'groove', path: pathUV, width, amount, profile, ...(taper ? { taper } : {}) });
const bolt = (u, v) => ({ type: 'bolt', at: [u, v] });
const screw = (u, v) => ({ type: 'screw', at: [u, v] });
const bs = (u, v) => ({ type: 'blindScrew', at: [u, v] });
const insert = (u, v) => ({ type: 'insert', at: [u, v] });
const edgeBs = (i, j, t, inset) => ({ type: 'blindScrew', onEdge: [i, j], t, inset });
const r3 = (x) => Math.round(x * 1000) / 1000;
/** n viti cieche su un'ellisse di raggio relativo k (per contorni ellittici/superellittici). */
const ringBs = (n, k, start = 90, exp = 2) => Array.from({ length: n }, (_, i) => {
  const a = ((start + (360 * i) / n) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return bs(r3(k * Math.sign(c) * Math.abs(c) ** (2 / exp)), r3(k * Math.sign(s) * Math.abs(s) ** (2 / exp)));
});
/** Punti di controllo regolari a stella/lobi: raggi alternati r1, r2. */
const lobes = (n, r1, r2, start = 90) => Array.from({ length: 2 * n }, (_, i) => {
  const a = ((start + (180 * i) / n) * Math.PI) / 180, r = i % 2 ? r2 : r1;
  return [r3(r * Math.cos(a)), r3(r * Math.sin(a))];
});
/** Poligono regolare (vertici [u, v]) di raggio r, eventualmente spostato e a quota w. */
const ngon = (n, r, start = 0, [du, dv] = [0, 0], w) => Array.from({ length: n }, (_, i) => {
  const a = ((start + (360 * i) / n) * Math.PI) / 180;
  const p = [r3(du + r * Math.cos(a)), r3(dv + r * Math.sin(a))];
  return w === undefined ? p : [...p, w];
});

const organic = (o) => ({
  description: o.description,
  holdType: o.holdType,
  size: o.size,
  scale: 1,
  shape: {
    kind: 'organic',
    outline: o.outline,
    apex: o.apex ?? [0, 0],
    profile: o.profile,
    edgeHeight: o.edge,
    ...(o.flange ? { flangeWidth: o.flange } : {}),
    ...(o.tilt ? { tilt: o.tilt } : {}),
    ...(o.features?.length ? { features: o.features } : {}),
  },
  holes: o.holes,
});
const faceted = (o) => ({
  description: o.description,
  holdType: o.holdType,
  size: o.size,
  scale: 1,
  shape: { kind: 'faceted', base: o.base, top: o.top },
  holes: o.holes,
});

// ---------------------------------------------------------------- set
const SETS = [
  {
    id: 'set-giallo',
    name: 'Tecnico giallo',
    description: 'Giallo – tacche, liste e appoggi tecnici',
    color: '#F2C200',
    createdAt: '2026-12-01T09:00:00Z',
    holds: {
      'tacca-svasata': organic({
        description: 'Tacca ovale con bordo superiore svasato verso l\'interno, un bullone.', holdType: 'tacca',
        size: size(110, 62, 26), outline: ellipse(), apex: [0, 0.35], profile: { a: 2.6, b: 2.2 }, edge: 4, tilt: [0, 0.35],
        features: [dent([0, 0.78], [0.75, 0.32], 0.35, 'dish')],
        holes: [bolt(0, -0.2)],
      }),
      'tacca-a-mezzaluna': organic({
        description: 'Tacca a mezzaluna con bordo superiore leggermente concavo e solco per le dita.', holdType: 'tacca',
        size: size(150, 70, 28),
        outline: spline([[1, 0.8], [0.5, 0.5], [0, 0.42], [-0.5, 0.5], [-1, 0.8], [-0.8, 0.1], [-0.4, -0.6], [0, -1], [0.4, -0.6], [0.8, 0.1]]),
        apex: [0, 0.05], profile: { a: 2.4, b: 2 }, edge: 4, tilt: [0, 0.3],
        features: [groove([[-0.7, 0.5], [0, 0.28], [0.7, 0.5]], 0.15, 0.2)],
        holes: [bolt(0, -0.35)],
      }),
      'lista-lunga': organic({
        description: 'Lista lunga e stretta con spigolo superiore arrotondato e leggermente rovescio, un bullone e due viti.', holdType: 'lista',
        size: size(280, 52, 30), outline: superellipse(3), apex: [0, 0.3], profile: { a: 4, b: 2.5 }, edge: 5, tilt: [0, 0.25],
        features: [groove([[-0.85, 0.58], [0.85, 0.58]], 0.2, 0.25)],
        holes: [bolt(0, -0.15), screw(-0.82, -0.1), screw(0.82, -0.1)],
      }),
      'lista-ondulata': organic({
        description: 'Lista con il bordo superiore ondulato: tre tacche brevi in fila.', holdType: 'lista',
        size: size(240, 60, 26),
        outline: spline([[1, 0.15], [0.75, 0.6], [0.45, 0.9], [0.15, 0.62], [-0.15, 0.9], [-0.45, 0.62], [-0.75, 0.85], [-1, 0.15], [-0.8, -0.55], [-0.3, -0.8], [0.3, -0.85], [0.8, -0.6]]),
        apex: [0, -0.35], profile: { a: 3, b: 2 }, edge: 4, tilt: [0, 0.3],
        features: [ridge([[-0.85, -0.2], [0.85, -0.2]], 0.25, 0.1)],
        holes: [bolt(0, -0.3), screw(-0.72, -0.05), screw(0.72, -0.05)],
      }),
      'tacca-doppia': organic({
        description: 'Tacca larga con due incavi affiancati sul bordo superiore, per due mani.', holdType: 'tacca',
        size: size(140, 72, 30), outline: superellipse(2.4), apex: [0, 0.2], profile: { a: 2.4, b: 2 }, edge: 4, tilt: [0, 0.3],
        features: [dent([-0.45, 0.62], [0.38, 0.3], 0.35, 'dish'), dent([0.45, 0.62], [0.38, 0.3], 0.35, 'dish')],
        holes: [bolt(0, -0.25)],
      }),
      'regletta-a-gradino': organic({
        description: 'Regletta bassa e piatta con gradino netto lungo il bordo superiore.', holdType: 'tacca (regletta)',
        size: size(170, 48, 20), outline: superellipse(3), apex: [0, 0.2], profile: { a: 6, b: 4 }, edge: 6, tilt: [0, 0.15],
        features: [dent([0, 0.82], [1.2, 0.38], 0.3, 'mesa')],
        holes: [bolt(0, -0.25), screw(-0.75, -0.15), screw(0.75, -0.15)],
      }),
      'appoggio-ovale': organic({
        description: 'Microappoggio ovale per i piedi, una vite.', holdType: 'appoggio piede',
        size: size(62, 44, 15), outline: ellipse(), apex: [0, 0.2], profile: { a: 2.2, b: 2 }, edge: 3, tilt: [0, 0.2],
        features: [dent([0, 0.72], [0.6, 0.3], 0.15, 'dish')],
        holes: [screw(0, -0.15)],
      }),
      'appoggio-a-goccia': organic({
        description: 'Microappoggio a goccia, punta verso sinistra, una vite.', holdType: 'appoggio piede',
        size: size(75, 50, 18), outline: egg(0.4), apex: [0.25, 0], profile: { a: 2, b: 1.6 }, edge: 3,
        holes: [screw(0.2, 0)],
      }),
      'tacca-laterale': organic({
        description: 'Tacca verticale con incavo sul fianco destro, da usare in laterale.', holdType: 'tacca laterale',
        size: size(85, 125, 32), outline: ellipse(), apex: [0.35, 0], profile: { a: 2.6, b: 2 }, edge: 4, tilt: [0.45, 0],
        features: [dent([0.8, 0], [0.32, 0.7], 0.35, 'dish')],
        holes: [bolt(-0.3, 0)],
      }),
      'tacca-a-terrazze': organic({
        description: 'Tacca a più terrazze piatte sovrapposte, con spigoli netti.', holdType: 'tacca (gradini)',
        size: size(150, 95, 36), outline: superellipse(2.8), apex: [0, 0], profile: { a: 3, b: 2.5 }, edge: 5,
        features: [bump([0, -0.1], [0.85, 0.6], 0.25, 'mesa'), bump([0, -0.22], [0.55, 0.36], 0.25, 'mesa')],
        holes: [bolt(0, -0.25)],
      }),
      'pinzetta': organic({
        description: 'Piccola pinza verticale a fianchi ripidi con dorso arrotondato.', holdType: 'pinza piccola',
        size: size(68, 130, 40), outline: ellipse(), apex: [0, 0], profile: { a: 3, b: 1.8 }, edge: 4,
        features: [ridge([[0, -0.7], [0, 0.7]], 0.35, 0.15)],
        holes: [bolt(0, -0.1)],
      }),
      'tacca-a-cucchiaio': organic({
        description: 'Tacca a cucchiaio: incavo profondo e arrotondato sotto un labbro superiore.', holdType: 'tacca svasata (incut)',
        size: size(115, 90, 38), outline: egg(0.15), apex: [0, 0.05], profile: { a: 2.4, b: 1.8 }, edge: 4, tilt: [0, 0.3],
        features: [...pocket([0, 0.55], [0.6, 0.42], 0.55)],
        holes: [bolt(0, -0.45)],
      }),
      'monodito': organic({
        description: 'Buco profondo per un dito su un ciottolo squadrato.', holdType: 'monodito',
        size: size(85, 85, 36), outline: superellipse(2.4), apex: [0, 0], profile: { a: 2.2, b: 1.6 }, edge: 4,
        features: [...pocket([0, 0.25], [0.28, 0.28], 0.7)],
        holes: [bolt(0, -0.42)],
      }),
      'bidito': organic({
        description: 'Due buchi affiancati per due dita.', holdType: 'bidito',
        size: size(110, 78, 34), outline: superellipse(2.4), apex: [0, 0], profile: { a: 2.2, b: 1.6 }, edge: 4,
        features: [...pocket([-0.28, 0.3], [0.2, 0.28], 0.6), ...pocket([0.28, 0.3], [0.2, 0.28], 0.6)],
        holes: [bolt(0, -0.45)],
      }),
      'tacca-sfaccettata': faceted({
        description: 'Tacca a facce piane con spigolo superiore vivo, due viti.', holdType: 'tacca sfaccettata',
        size: size(150, 75, 40),
        base: [[-1, -1], [1, -1], [0.85, 0.6], [0.5, 1], [-0.5, 1], [-0.85, 0.6]],
        top: [[-0.55, 0.75, 1], [0.55, 0.75, 1], [-0.4, 0.3, 0.85], [0.4, 0.3, 0.85]],
        holes: [bs(-0.4, -0.35), bs(0.4, -0.35)],
      }),
    },
  },
  {
    id: 'set-rosso',
    name: 'Potenza rossa',
    description: 'Rosso – maniglioni, pinze e rovesci',
    color: '#D92B2B',
    createdAt: '2026-12-01T09:01:00Z',
    holds: {
      'maniglione-classico': organic({
        description: 'Maniglione con presa profonda sul lato alto, un bullone.', holdType: 'maniglione',
        size: size(190, 140, 78), outline: ellipse(), apex: [0, 0.2], profile: { a: 2.4, b: 1.6 }, edge: 6, tilt: [0, 0.3],
        features: [...pocket([0, 0.62], [0.62, 0.32], 0.55)],
        holes: [bolt(0, -0.4)],
      }),
      'maniglione-a-secchio': organic({
        description: 'Maniglione a secchio molto profondo, un bullone e due viti.', holdType: 'maniglione',
        size: size(230, 165, 95), outline: superellipse(2.6), apex: [0, 0.1], profile: { a: 2.6, b: 1.5 }, edge: 6, tilt: [0, 0.25],
        features: [...pocket([0, 0.5], [0.66, 0.4], 0.75)],
        holes: [bolt(0, -0.5), screw(-0.62, -0.45), screw(0.62, -0.45)],
      }),
      'maniglione-a-becco': organic({
        description: 'Maniglione a becco: largo in alto con labbro rilevato, si stringe verso il basso.', holdType: 'maniglione',
        size: size(200, 170, 90),
        outline: spline([[1, 0.6], [0.6, 1], [0, 1], [-0.6, 1], [-1, 0.6], [-0.7, 0], [-0.3, -0.7], [0, -1], [0.3, -0.7], [0.7, 0]]),
        apex: [0, 0.3], profile: { a: 2.2, b: 1.4 }, edge: 6, tilt: [0, 0.3],
        features: [...pocket([0, 0.76], [0.7, 0.25], 0.45), ridge([[-0.6, 0.47], [0.6, 0.47]], 0.12, 0.08)],
        holes: [bolt(0, -0.4)],
      }),
      'rovescio-largo': organic({
        description: 'Rovescio largo con presa profonda rivolta verso il basso.', holdType: 'rovescio',
        size: size(230, 120, 68), outline: superellipse(2.4), apex: [0, -0.1], profile: { a: 2.4, b: 1.6 }, edge: 6, tilt: [0, -0.35],
        features: [...pocket([0, -0.4], [0.5, 0.38], 0.5)],
        holes: [bolt(0, 0.42)],
      }),
      'rovescio-a-banana': organic({
        description: 'Rovescio curvo a banana con le punte rivolte in alto e incavo sul lato inferiore.', holdType: 'rovescio',
        size: size(270, 105, 60),
        outline: spline([[1, 0.8], [0.85, 1], [0.45, 0.55], [0, 0.4], [-0.45, 0.55], [-0.85, 1], [-1, 0.8], [-0.75, 0.1], [-0.35, -0.75], [0, -1], [0.35, -0.75], [0.75, 0.1]]),
        apex: [0, -0.3], profile: { a: 2.2, b: 1.5 }, edge: 5, tilt: [0, -0.2],
        features: [...pocket([0, -0.52], [0.45, 0.28], 0.4)],
        holes: [bolt(0, -0.05), screw(-0.72, 0.55), screw(0.72, 0.55)],
      }),
      'pinza-verticale': organic({
        description: 'Pinza alta e stretta con due scalini laterali per pollice e dita.', holdType: 'pinza',
        size: size(95, 220, 85), outline: ellipse(), apex: [0, 0.1], profile: { a: 3.2, b: 1.8 }, edge: 5,
        features: [ridge([[0, -0.75], [0, 0.75]], 0.3, 0.1), dent([-0.62, 0.2], [0.3, 0.4], 0.14), dent([0.62, 0.2], [0.3, 0.4], 0.14)],
        holes: [bolt(0, -0.3), screw(0, 0.7)],
      }),
      'pinza-a-pera': organic({
        description: 'Pinza a pera: testa stretta in alto e base larga e bombata.', holdType: 'pinza',
        size: size(130, 200, 80),
        outline: spline([[0, 1], [-0.35, 0.9], [-0.5, 0.55], [-0.45, 0.2], [-0.75, -0.2], [-1, -0.6], [-0.75, -0.95], [0, -1], [0.75, -0.95], [1, -0.6], [0.75, -0.2], [0.45, 0.2], [0.5, 0.55], [0.35, 0.9]]),
        apex: [0, -0.3], profile: { a: 2.6, b: 1.6 }, edge: 5,
        features: [bump([0, 0.6], [0.35, 0.3], 0.25)],
        holes: [bolt(0, -0.5)],
      }),
      'pinza-a-dente': organic({
        description: 'Pinza conica a dente, alta e appuntita.', holdType: 'pinza (dente)',
        size: size(100, 150, 105), outline: ellipse(), apex: [0, 0.15], profile: { a: 1.6, b: 1.2 }, edge: 5, tilt: [0, 0.2],
        features: [groove([[-0.5, -0.6], [-0.3, 0.5]], 0.1, 0.06), groove([[0.5, -0.6], [0.3, 0.5]], 0.1, 0.06)],
        holes: [bolt(0, -0.5)],
      }),
      'corno': organic({
        description: 'Corno sporgente con punta arrotondata, da prendere a pinza o a gancio.', holdType: 'corno',
        size: size(130, 140, 115), outline: egg(0.25), apex: [0.1, 0.4], profile: { a: 2, b: 1.2 }, edge: 5, tilt: [0, 0.4],
        features: [bump([0.1, 0.45], [0.4, 0.35], 0.25)],
        holes: [bolt(0.05, -0.5)],
      }),
      'maniglione-laterale': organic({
        description: 'Maniglione verticale con presa profonda sul fianco destro.', holdType: 'maniglione laterale',
        size: size(140, 200, 80), outline: ellipse(), apex: [-0.2, 0], profile: { a: 2.3, b: 1.6 }, edge: 6, tilt: [0.35, 0],
        features: [...pocket([0.62, 0], [0.32, 0.62], 0.55)],
        holes: [bolt(-0.45, 0)],
      }),
      'ansa-doppia': organic({
        description: 'Ansa larga con due prese profonde separate da un dorso centrale, due bulloni.', holdType: 'maniglione doppio',
        size: size(290, 150, 85), outline: superellipse(2.6), apex: [0, 0], profile: { a: 2.4, b: 1.6 }, edge: 6,
        features: [
          ...pocket([-0.55, 0.45], [0.35, 0.4], 0.55), ...pocket([0.55, 0.45], [0.35, 0.4], 0.55),
          ridge([[0, -0.6], [0, 0.7]], 0.18, 0.12),
        ],
        holes: [bolt(-0.45, -0.4), bolt(0.45, -0.4)],
      }),
      'mensola': organic({
        description: 'Mensola squadrata con piano superiore piatto e gradino netto.', holdType: 'maniglione (mensola)',
        size: size(220, 120, 72), outline: superellipse(3), apex: [0, 0.2], profile: { a: 3, b: 2 }, edge: 6, tilt: [0, 0.25],
        features: [bump([0, 0.05], [0.82, 0.72], 0.3, 'mesa')],
        holes: [bolt(0, -0.3)],
      }),
      'maniglione-a-tazza': organic({
        description: 'Maniglione tondo a tazza con conca centrale profonda.', holdType: 'maniglione (tazza)',
        size: size(175, 175, 88), outline: ellipse(), apex: [0, 0], profile: { a: 2.6, b: 1.6 }, edge: 6,
        features: [...pocket([0, 0.2], [0.42, 0.42], 0.7)],
        holes: [bolt(0, -0.62)],
      }),
      'pinza-a-clessidra': organic({
        description: 'Pinza a clessidra con vita stretta al centro e due lobi bombati.', holdType: 'pinza',
        size: size(130, 215, 75),
        outline: spline([[0, 1], [-0.6, 0.95], [-0.95, 0.7], [-0.65, 0.2], [-0.55, 0], [-0.65, -0.2], [-0.95, -0.7], [-0.6, -0.95], [0, -1], [0.6, -0.95], [0.95, -0.7], [0.65, -0.2], [0.55, 0], [0.65, 0.2], [0.95, 0.7], [0.6, 0.95]]),
        apex: [0, 0], profile: { a: 2.6, b: 1.6 }, edge: 5,
        features: [bump([0, 0.55], [0.6, 0.35], 0.25), bump([0, -0.55], [0.6, 0.35], 0.25)],
        holes: [bolt(0, 0)],
      }),
      'rovescio-a-tasca': organic({
        description: 'Rovescio con tasca profonda aperta verso il basso.', holdType: 'rovescio (tasca)',
        size: size(160, 135, 72), outline: ellipse(), apex: [0, -0.1], profile: { a: 2.4, b: 1.6 }, edge: 6, tilt: [0, -0.3],
        features: [...pocket([0, -0.45], [0.45, 0.3], 0.6)],
        holes: [bolt(0, 0.45)],
      }),
    },
  },
  {
    id: 'set-blu',
    name: 'Svasi blu',
    description: 'Blu – svasi, macro e forme tonde',
    color: '#2D6FD6',
    createdAt: '2026-12-01T09:02:00Z',
    holds: {
      'svaso-tondo': organic({
        description: 'Svaso rotondo a cupola bassa, un bullone.', holdType: 'svaso',
        size: size(200, 200, 68), outline: ellipse(), apex: [0, 0.15], profile: { a: 2, b: 1.4 }, edge: 6,
        holes: [bolt(0, -0.15)],
      }),
      'svaso-a-cupola-piatta': organic({
        description: 'Svaso squadrato a cupola piatta con fianchi arrotondati.', holdType: 'svaso',
        size: size(260, 210, 58), outline: superellipse(3), apex: [0, 0.1], profile: { a: 3.5, b: 2.2 }, edge: 6, tilt: [0, -0.1],
        holes: [bolt(0, 0), bs(-0.75, -0.45), bs(0.75, -0.45)],
      }),
      'svaso-a-goccia': organic({
        description: 'Svaso a goccia con la parte larga e alta a destra.', holdType: 'svaso',
        size: size(280, 180, 80), outline: egg(0.35), apex: [0.3, 0.1], profile: { a: 1.9, b: 1.4 }, edge: 6,
        holes: [bolt(0.25, 0), bs(-0.72, 0)],
      }),
      'svaso-inclinato': organic({
        description: 'Svaso asimmetrico con il punto alto in alto a sinistra e lunga pendenza verso destra.', holdType: 'svaso',
        size: size(240, 200, 95), outline: ellipse(), apex: [-0.3, 0.45], profile: { a: 1.8, b: 1.25 }, edge: 6, tilt: [-0.2, 0.25],
        holes: [bolt(-0.15, 0), bs(0.6, -0.45), bs(0.65, 0.4)],
      }),
      'mezza-sfera': organic({
        description: 'Mezza sfera liscia, un bullone al centro.', holdType: 'svaso (palla)',
        size: size(160, 160, 80), outline: ellipse(), apex: [0, 0], profile: { a: 2, b: 2 }, edge: 4,
        holes: [bolt(0, 0)],
      }),
      'svaso-con-catino': organic({
        description: 'Grande svaso con flangia perimetrale e catino concavo sul lato basso.', holdType: 'macro (svaso con catino)',
        size: size(300, 240, 90), outline: ellipse(), apex: [0, 0.3], profile: { a: 2, b: 1.5 }, edge: 12, flange: 12,
        features: [dent([0, -0.38], [0.55, 0.4], 0.35)],
        holes: [bolt(0, 0.35), ...ringBs(6, 0.93, 90)],
      }),
      'macro-ovale': organic({
        description: 'Macro ovale con flangia, dorso diagonale appena accennato e otto viti perimetrali.', holdType: 'macro',
        size: size(350, 240, 110), outline: superellipse(2.3), apex: [0, 0.15], profile: { a: 2.2, b: 1.5 }, edge: 10, flange: 14,
        features: [ridge([[-0.6, -0.2], [0.6, 0.35]], 0.25, 0.08)],
        holes: [bolt(0, -0.1), ...ringBs(8, 0.93, 22.5, 2.3)],
      }),
      'macro-a-nuvola': organic({
        description: 'Macro a nuvola con contorno a lobi e tre rigonfiamenti morbidi.', holdType: 'macro',
        size: size(340, 250, 100),
        outline: spline([[-1, 0], [-0.75, -0.7], [-0.35, -1], [0.1, -0.95], [0.55, -0.75], [0.9, -0.4], [1, 0.2], [0.85, 0.7], [0.45, 1], [0.15, 0.9], [-0.3, 1], [-0.55, 0.75], [-0.9, 0.5]]),
        apex: [0, 0.05], profile: { a: 2.2, b: 1.5 }, edge: 12, flange: 12,
        features: [bump([-0.45, 0.35], [0.35, 0.35], 0.18), bump([0.35, 0.45], [0.3, 0.3], 0.15), bump([0.1, -0.4], [0.35, 0.3], 0.12)],
        holes: [bolt(0, 0), bs(-0.94, 0), bs(-0.33, -0.94), bs(0.52, -0.7), bs(0.94, 0.19), bs(0.42, 0.94), bs(-0.28, 0.94)],
      }),
      'svaso-a-sella': organic({
        description: 'Svaso a sella: due dorsi tondi separati da un avvallamento centrale.', holdType: 'svaso',
        size: size(250, 160, 70), outline: ellipse(), apex: [0, 0], profile: { a: 2.4, b: 1.6 }, edge: 6,
        features: [groove([[0, -0.9], [0, 0.9]], 0.28, 0.25)],
        holes: [bolt(0, 0)],
      }),
      'ciottolo-piatto': organic({
        description: 'Ciottolo basso e liscio, quasi piatto.', holdType: 'svaso (ciottolo)',
        size: size(180, 120, 40), outline: ellipse(), apex: [0.1, 0.1], profile: { a: 2.6, b: 3 }, edge: 5, tilt: [0.1, 0],
        holes: [bolt(0, 0)],
      }),
      'svaso-a-fagiolo': organic({
        description: 'Svaso a fagiolo con rientranza sul bordo superiore.', holdType: 'svaso',
        size: size(250, 150, 75),
        outline: spline([[-1, 0.2], [-0.9, -0.55], [-0.45, -0.95], [0.2, -1], [0.75, -0.6], [1, 0.1], [0.9, 0.7], [0.5, 0.95], [0.1, 0.7], [-0.35, 1], [-0.8, 0.75]]),
        apex: [0, -0.05], profile: { a: 2.2, b: 1.5 }, edge: 6,
        holes: [bolt(0, -0.2), bs(-0.7, 0.05), bs(0.7, 0.05)],
      }),
      'svaso-a-fasce': organic({
        description: 'Svaso dual-texture: fascia centrale lucida a dorso, fasce alta e bassa ribassate con gradino netto.', holdType: 'svaso (dual-texture)',
        size: size(270, 210, 100), outline: ellipse(), apex: [0, 0.1], profile: { a: 2.3, b: 1.7 }, edge: 8,
        features: [
          dent([0, 0.66], [0.85, 0.38], 0.1, 'mesa'), dent([0, -0.66], [0.85, 0.38], 0.1, 'mesa'),
          ridge([[-0.75, 0], [0.75, 0.05]], 0.25, 0.05),
        ],
        holes: [bs(-0.4, 0.72), bs(0.4, 0.72), bs(-0.4, -0.72), bs(0.4, -0.72)],
      }),
      'pagnotta': organic({
        description: 'Svaso a pagnotta con due solchi diagonali sul dorso.', holdType: 'svaso',
        size: size(230, 150, 85), outline: superellipse(2.5), apex: [0, 0], profile: { a: 2.8, b: 1.8 }, edge: 6,
        features: [groove([[-0.6, -0.7], [-0.3, 0.7]], 0.08, 0.1), groove([[0.3, -0.7], [0.6, 0.7]], 0.08, 0.1)],
        holes: [bolt(0, 0)],
      }),
      'svaso-a-conchiglia': organic({
        description: 'Svaso a conchiglia con costolature a ventaglio verso il bordo superiore.', holdType: 'svaso',
        size: size(260, 200, 75),
        outline: spline([[-1, -0.3], [-0.5, -0.75], [0, -1], [0.5, -0.75], [1, -0.3], [0.9, 0.35], [0.55, 0.85], [0, 1], [-0.55, 0.85], [-0.9, 0.35]]),
        apex: [0, -0.5], profile: { a: 1.8, b: 1.3 }, edge: 6,
        features: [
          ridge([[0, -0.4], [-0.72, 0.4]], 0.07, 0.08, 'smooth', [0.2, 1]),
          ridge([[0, -0.4], [-0.36, 0.75]], 0.07, 0.08, 'smooth', [0.2, 1]),
          ridge([[0, -0.4], [0, 0.85]], 0.07, 0.08, 'smooth', [0.2, 1]),
          ridge([[0, -0.4], [0.36, 0.75]], 0.07, 0.08, 'smooth', [0.2, 1]),
          ridge([[0, -0.4], [0.72, 0.4]], 0.07, 0.08, 'smooth', [0.2, 1]),
        ],
        holes: [bolt(0, -0.55)],
      }),
      'bolla-doppia': organic({
        description: 'Doppia bolla a nocciolina, due bulloni.', holdType: 'svaso doppio',
        size: size(290, 165, 80),
        outline: spline([[-1, 0], [-0.85, -0.7], [-0.45, -0.95], [0, -0.6], [0.45, -0.95], [0.85, -0.7], [1, 0], [0.85, 0.7], [0.45, 0.95], [0, 0.6], [-0.45, 0.95], [-0.85, 0.7]]),
        apex: [0, 0], profile: { a: 2, b: 1.2 }, edge: 6,
        features: [bump([-0.45, 0.02], [0.45, 0.7], 0.6), bump([0.45, -0.02], [0.42, 0.65], 0.5)],
        holes: [bolt(-0.45, 0), bolt(0.45, 0)],
      }),
    },
  },
  {
    id: 'set-verde',
    name: 'Volumi verdi',
    description: 'Verde – volumi sfaccettati e forme miste',
    color: '#2FA84F',
    createdAt: '2026-12-01T09:03:00Z',
    holds: {
      'volumetto-piramide': faceted({
        description: 'Piccolo volume a piramide con il vertice appena spostato in alto, quattro viti.', holdType: 'volume sfaccettato',
        size: size(260, 240, 110),
        base: [[-1, -1], [1, -1], [1, 1], [-1, 1]], top: [[-0.1, 0.15, 1]],
        holes: [edgeBs(0, 1, 0.5, 25), edgeBs(1, 2, 0.5, 25), edgeBs(2, 3, 0.5, 25), edgeBs(3, 0, 0.5, 25)],
      }),
      'volumetto-tetraedro': faceted({
        description: 'Volume a tetraedro su base triangolare, alto e appuntito.', holdType: 'volume sfaccettato',
        size: size(220, 200, 120),
        base: [[-1, -1], [1, -1], [0, 1]], top: [[0.05, -0.3, 1]],
        holes: [edgeBs(0, 1, 0.5, 22), edgeBs(1, 2, 0.4, 22), edgeBs(2, 0, 0.6, 22)],
      }),
      'volumetto-cuneo': faceted({
        description: 'Cuneo: faccia grande inclinata che sale verso un bordo superiore alto.', holdType: 'volume sfaccettato',
        size: size(260, 180, 90),
        base: [[-1, -1], [1, -1], [1, 1], [-1, 1]], top: [[-0.9, 0.85, 1], [0.9, 0.85, 1]],
        holes: [bs(-0.5, -0.2), bs(0.5, -0.2)],
      }),
      'volumetto-tronco': faceted({
        description: 'Tronco di piramide esagonale con piano superiore spostato e due inserti.', holdType: 'volume sfaccettato con inserti',
        size: size(280, 250, 85),
        base: [[-1, 0], [-0.5, -1], [0.5, -1], [1, 0], [0.5, 1], [-0.5, 1]],
        top: [[-0.45, 0.05, 1], [-0.2, -0.4, 1], [0.25, -0.4, 1], [0.5, 0.05, 1], [0.25, 0.5, 1], [-0.2, 0.5, 1]],
        holes: [insert(-0.08, 0.05), insert(0.15, 0.05), edgeBs(1, 2, 0.5, 22), edgeBs(4, 5, 0.5, 22)],
      }),
      'volumetto-a-tetto': faceted({
        description: 'Volume a tetto a padiglione con colmo orizzontale.', holdType: 'volume sfaccettato',
        size: size(340, 200, 80),
        base: [[-1, -1], [1, -1], [1, 1], [-1, 1]], top: [[-0.45, 0.1, 1], [0.45, 0.1, 1]],
        holes: [edgeBs(0, 1, 0.3, 25), edgeBs(0, 1, 0.7, 25), edgeBs(2, 3, 0.3, 25), edgeBs(2, 3, 0.7, 25)],
      }),
      'scheggia': faceted({
        description: 'Scheggia irregolare con due punte a quote diverse.', holdType: 'volume sfaccettato',
        size: size(230, 140, 75),
        base: [[-1, -0.4], [-0.2, -1], [1, -0.6], [0.6, 1], [-0.6, 0.8]], top: [[0.25, -0.1, 1], [-0.35, 0.3, 0.75]],
        holes: [edgeBs(0, 1, 0.5, 18), edgeBs(2, 3, 0.5, 18), edgeBs(3, 4, 0.5, 18)],
      }),
      'mensola-sfaccettata': faceted({
        description: 'Mensola a facce piane con spigolo superiore orizzontale vivo.', holdType: 'presa sfaccettata',
        size: size(180, 100, 50),
        base: [[-1, -1], [1, -1], [1, 0.7], [0.6, 1], [-0.6, 1], [-1, 0.7]],
        top: [[-0.8, 0.8, 1], [0.8, 0.8, 1], [-0.6, -0.5, 0.45], [0.6, -0.5, 0.45]],
        holes: [bs(0, -0.75), bs(0, 0.3)],
      }),
      'gemma': faceted({
        description: 'Gemma ottagonale a due ordini di facce con un inserto in cima.', holdType: 'volume sfaccettato con inserto',
        size: size(240, 240, 90),
        base: ngon(8, 1, 22.5), top: [...ngon(8, 0.82, 0, [0, 0], 0.5), ...ngon(8, 0.42, 22.5, [0, 0], 1)],
        holes: [insert(0, 0), edgeBs(1, 2, 0.5, 18), edgeBs(5, 6, 0.5, 18)],
      }),
      'pinza-sfaccettata': faceted({
        description: 'Pinza verticale a facce piane con dorso a spigolo.', holdType: 'pinza sfaccettata',
        size: size(110, 230, 80),
        base: [[0, -1], [0.9, -0.6], [1, 0.5], [0, 1], [-1, 0.5], [-0.9, -0.6]], top: [[0.05, -0.6, 0.9], [0, 0.55, 1]],
        holes: [edgeBs(1, 2, 0.5, 18), edgeBs(4, 5, 0.5, 18)],
      }),
      'volumetto-asimmetrico': faceted({
        description: 'Volume pentagonale asimmetrico con due vertici a quote diverse.', holdType: 'volume sfaccettato',
        size: size(300, 240, 100),
        base: [[-1, -0.6], [0.1, -1], [1, -0.2], [0.7, 0.9], [-0.6, 1]], top: [[-0.3, 0.25, 1], [0.35, 0.05, 0.7]],
        holes: [edgeBs(0, 1, 0.5, 25), edgeBs(1, 2, 0.5, 25), edgeBs(3, 4, 0.5, 25)],
      }),
      'macro-roccia': organic({
        description: 'Macro a forma di roccia: tasca, bozzo, cresta e solco su un contorno irregolare.', holdType: 'macro (mista)',
        size: size(320, 230, 110),
        outline: spline([[-1, 0.1], [-0.85, -0.55], [-0.4, -0.95], [0.2, -1], [0.75, -0.75], [1, -0.15], [0.9, 0.5], [0.5, 0.9], [-0.1, 1], [-0.65, 0.75]]),
        apex: [-0.1, 0.1], profile: { a: 1.8, b: 1.3 }, edge: 8,
        features: [
          dent([0.4, 0.45], [0.3, 0.26], 0.35), bump([-0.5, -0.3], [0.3, 0.35], 0.2),
          ridge([[-0.6, 0.5], [0.1, 0.62]], 0.12, 0.12), groove([[0.2, -0.65], [0.65, -0.2]], 0.14, 0.12),
        ],
        holes: [bolt(-0.1, -0.1), bs(-0.9, 0.08), bs(-0.36, -0.85), bs(0.7, -0.66), bs(0.82, 0.42), bs(-0.1, 0.88)],
      }),
      'presa-a-onda': organic({
        description: 'Presa lunga con dorso ondulato a serpentina.', holdType: 'presa (onda)',
        size: size(300, 140, 70), outline: superellipse(2.6), apex: [0, 0], profile: { a: 2.6, b: 1.8 }, edge: 6,
        features: [ridge([[-0.85, -0.3], [-0.4, 0.3], [0, -0.2], [0.4, 0.35], [0.85, -0.25]], 0.18, 0.2)],
        holes: [bolt(0, 0.45), screw(-0.8, 0.3), screw(0.8, -0.45)],
      }),
      'presa-a-cresta': organic({
        description: 'Presa conica con cresta diagonale affilata, da usare come spigolo.', holdType: 'presa (cresta)',
        size: size(250, 150, 95), outline: ellipse(), apex: [0, 0], profile: { a: 2, b: 1.25 }, edge: 6,
        features: [ridge([[-0.85, -0.55], [0.85, 0.55]], 0.2, 0.22)],
        holes: [bolt(0.3, -0.3), bolt(-0.3, 0.3)],
      }),
      'volumetto-trapezio': faceted({
        description: 'Volume basso a trapezio con piano superiore e due inserti per altre prese.', holdType: 'volume sfaccettato con inserti',
        size: size(300, 200, 70),
        base: [[-1, -1], [1, -1], [0.6, 1], [-0.6, 1]],
        top: [[-0.55, -0.45, 1], [0.55, -0.45, 1], [0.3, 0.55, 1], [-0.3, 0.55, 1]],
        holes: [insert(-0.2, 0), insert(0.2, 0), edgeBs(0, 1, 0.25, 22), edgeBs(0, 1, 0.75, 22)],
      }),
      'presa-a-fiore': organic({
        description: 'Presa a fiore a cinque petali con bullone centrale.', holdType: 'presa (fiore)',
        size: size(220, 210, 60), outline: spline(lobes(5, 1, 0.6)), apex: [0, 0], profile: { a: 2, b: 1.4 }, edge: 5,
        holes: [bolt(0, 0)],
      }),
    },
  },
];

// ---------------------------------------------------------------- anagrafica
/**
 * Tipologia di catalogo di ogni presa (codici di src/catalog-options.js, allineati al backend), scelta
 * in base alla forma: deterministica e coerente con il campo descrittivo holdType della spec.
 */
const CATALOG_TYPES = {
  // set-giallo
  'tacca-svasata': 'tacca', 'tacca-a-mezzaluna': 'tacca', 'lista-lunga': 'lista', 'lista-ondulata': 'lista',
  'tacca-doppia': 'tacca', 'regletta-a-gradino': 'lista', 'appoggio-ovale': 'appoggio', 'appoggio-a-goccia': 'appoggio',
  'tacca-laterale': 'laterale', 'tacca-a-terrazze': 'tacca', pinzetta: 'pinza', 'tacca-a-cucchiaio': 'tacca',
  monodito: 'monodito', bidito: 'bidito', 'tacca-sfaccettata': 'tacca',
  // set-rosso
  'maniglione-classico': 'maniglione', 'maniglione-a-secchio': 'maniglione', 'maniglione-a-becco': 'maniglione',
  'rovescio-largo': 'rovescio', 'rovescio-a-banana': 'rovescio', 'pinza-verticale': 'pinza', 'pinza-a-pera': 'pinza',
  'pinza-a-dente': 'pinza', corno: 'corno', 'maniglione-laterale': 'laterale', 'ansa-doppia': 'maniglione',
  mensola: 'maniglione', 'maniglione-a-tazza': 'maniglione', 'pinza-a-clessidra': 'pinza', 'rovescio-a-tasca': 'buco',
  // set-blu
  'svaso-tondo': 'svaso', 'svaso-a-cupola-piatta': 'svaso', 'svaso-a-goccia': 'svaso', 'svaso-inclinato': 'svaso',
  'mezza-sfera': 'svaso', 'svaso-con-catino': 'macro', 'macro-ovale': 'macro', 'macro-a-nuvola': 'macro',
  'svaso-a-sella': 'svaso', 'ciottolo-piatto': 'svaso', 'svaso-a-fagiolo': 'svaso', 'svaso-a-fasce': 'svaso',
  pagnotta: 'svaso', 'svaso-a-conchiglia': 'svaso', 'bolla-doppia': 'svaso',
  // set-verde
  'volumetto-piramide': 'volume', 'volumetto-tetraedro': 'volume', 'volumetto-cuneo': 'volume', 'volumetto-tronco': 'volume',
  'volumetto-a-tetto': 'volume', scheggia: 'volume', 'mensola-sfaccettata': 'lista', gemma: 'volume',
  'pinza-sfaccettata': 'pinza', 'volumetto-asimmetrico': 'volume', 'macro-roccia': 'macro', 'presa-a-onda': 'svaso',
  'presa-a-cresta': 'corno', 'volumetto-trapezio': 'volume', 'presa-a-fiore': 'maniglione',
};

/** Nome leggibile dal nome file: trattini in spazi e iniziale maiuscola (tacca-svasata -> Tacca svasata). */
const displayName = (file) => file.charAt(0).toUpperCase() + file.slice(1).replace(/-/g, ' ');

// ---------------------------------------------------------------- scrittura
/** JSON leggibile: array di numeri (e array di array di numeri brevi) su una riga. */
function toJson(value, indent = '') {
  const inner = `${indent}  `;
  const flat = (v) => Array.isArray(v) && v.every((x) => typeof x === 'number' || (Array.isArray(x) && x.every((y) => typeof y === 'number')));
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    if (flat(value)) return JSON.stringify(value).replace(/,/g, ', ');
    return `[\n${value.map((v) => inner + toJson(v, inner)).join(',\n')}\n${indent}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length && keys.every((k) => ['type', 'at', 'onEdge', 't', 'inset'].includes(k))) return JSON.stringify(value).replace(/,/g, ', ').replace(/":/g, '": ');
    return `{\n${keys.map((k) => `${inner}${JSON.stringify(k)}: ${toJson(value[k], inner)}`).join(',\n')}\n${indent}}`;
  }
  return JSON.stringify(value);
}

const manifest = { sets: [] };
for (const s of SETS) {
  const dir = path.join(here, s.id);
  fs.mkdirSync(dir, { recursive: true });
  const names = Object.keys(s.holds);
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.spec.json') && !names.includes(f.replace(/\.spec\.json$/, ''))) fs.rmSync(path.join(dir, f));
  for (const name of names) {
    const { description, holdType, ...rest } = s.holds[name];
    const spec = { description, holdType, size: rest.size, scale: rest.scale, color: s.color, shape: rest.shape, holes: rest.holes };
    fs.writeFileSync(path.join(dir, `${name}.spec.json`), `${toJson(spec)}\n`, 'utf8');
  }
  const holds = names.map((file) => {
    if (!CATALOG_TYPES[file]) throw new Error(`${s.id}/${file}: manca la tipologia in CATALOG_TYPES`);
    return { file, name: displayName(file), type: CATALOG_TYPES[file] };
  });
  manifest.sets.push({ id: s.id, name: s.name, description: s.description, color: s.color, createdAt: s.createdAt, holds });
}
fs.writeFileSync(path.join(here, 'sets.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`scritte ${SETS.reduce((n, s) => n + Object.keys(s.holds).length, 0)} spec in ${SETS.length} set`);
