// Controllo geometrico a secco della parete (nessuno stack): node check-wall.mjs
import { buildWall } from '../kit/wall-builder.mjs';
import { diedroTettoSpec } from './wall-def.mjs';

for (const [label, options] of [['asimmetrica (usata)', {}], ['simmetrica 50/50', { leftAngle: 50, rightAngle: 50, leftWidth: 2.1, rightWidth: 2.1 }]]) {
  const { spec } = diedroTettoSpec(options);
  const wall = buildWall(spec);
  console.log(`== ${label}: bounds size ${wall.bounds.size.map((v) => v.toFixed(3))} center ${wall.bounds.center.map((v) => v.toFixed(3))} warnings ${JSON.stringify(wall.warnings)}`);
  for (const face of wall.faces) {
    console.log(`${face.id.padEnd(10)} ${face.kind.padEnd(12)} tilt ${String(face.tiltDeg).padStart(7)}  n ${face.normal.map((v) => v.toFixed(3))}  area ${face.area.toFixed(2)}  w ${face.width.toFixed(2)} h ${face.height.toFixed(2)}  c ${face.center.map((v) => v.toFixed(2))}`);
  }
  const sx = wall.face('SX'); const dx = wall.face('DX');
  console.log('angolo interno diedro (gradi):', (180 - (Math.acos(sx.normal[0] * dx.normal[0] + sx.normal[1] * dx.normal[1] + sx.normal[2] * dx.normal[2]) * 180) / Math.PI).toFixed(1));
}
