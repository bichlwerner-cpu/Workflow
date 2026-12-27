/**
 * Umgebung der Stadt: Gelände, Straßen, Fluss, Brücken, Höfe, Parks, Wahrzeichen und Umland. Setzt die Bausteine aus
 * `environment/` zusammen, hält bewegte Teile in Gang und zeigt die Stadtprojekte aus dem Spielzustand.
 */
import * as THREE from 'three';
import { makeRng } from '../sim/rng.js';
import { createMaterials, SURF } from './environment/materials.js';
import { createLayout } from './environment/layout.js';
import { Ground, buildStreets } from './environment/ground.js';
import { Kit } from './environment/kit.js';
import { createCountryside, buildTerrain } from './environment/terrain.js';
import { buildWater, buildQuays, buildBoats } from './environment/river.js';
import { buildBridges } from './environment/bridges.js';
import { createScatter } from './environment/scatter.js';
import { createTrees } from './environment/trees.js';
import { createProps } from './environment/props.js';
import { buildBlocks } from './environment/blocks.js';
import { buildCathedralSquare } from './environment/cathedral.js';
import { railRoute, buildStation } from './environment/station.js';
import { buildFairground } from './environment/fairground.js';
import { furnishStreets } from './environment/streetscape.js';
import { buildCountryside, HILL } from './environment/countryside.js';
import { buildOutskirts } from './environment/outskirts.js';
import { createGlowMap } from './environment/glow.js';
import { createProjects } from './environment/projects.js';

/** Anteil der gestreuten Dinge und Reichweite der feinen Netze je Bildgüte. */
const DENSITY = { low: [{ forest: 0.35, tree: 0.6, prop: 0.5 }, 0], medium: [{ forest: 0.6, tree: 0.92, prop: 0.88 }, 0.6], high: [{}, 1] };

export function createSurroundings(ctx) {
  const { plan, env, camera } = ctx, group = new THREE.Group(), mats = createMaterials(env), { shared } = mats, layout = createLayout(plan), rng = makeRng(1);
  const ground = new Ground(plan.heightAt), big = new Kit(), small = new Kit(), rural = new Kit(), glass = new Kit(), scatter = createScatter(), trees = createTrees(mats, env, scatter), props = createProps(mats, scatter);
  const x = { g: ground, k: big, d: small, glass, trees, props, scatter, layout, rng, reserved: new Set(['-1,-1', '5,8', '6,8', '7,8', '8,8']) }, block = (kind) => plan.blocks.find((b) => b.kind === kind);
  group.name = 'umgebung';

  // Straßennetz, Gelände, Fluss
  const { strips, bends } = buildStreets(ground, layout); bends.forEach((b, i) => shared.uBends.value[i].set(b.x, b.z, b.r));
  const land = createCountryside(layout), route = railRoute(layout); land.track = route.filter((p) => layout.outside(p.x, p.z) > 0);
  group.add(buildTerrain(layout, land, mats, env, ctx.quality), buildWater(layout, land, mats, env));
  buildQuays(big, small, ground, layout, SURF); buildBoats(big, layout, rng);
  buildBridges(big, small, layout).forEach((p, i) => shared.uPiers.value[i].set(...p));

  // Wahrzeichen zuerst: sie belegen Flächen, die alles Weitere meidet
  buildCathedralSquare(x, block('cathedral'));
  const rail = buildStation(x, block('station'), route), fair = buildFairground(x, block('fairground'), mats);
  buildBlocks(x, x.reserved); furnishStreets(x, strips); buildCountryside({ ...x, k: rural }, land); buildOutskirts(x, rural, land);

  // Stadtprojekte: Plätze, Bepflanzung und Bauteile auf Abruf
  const glow = createGlowMap(plan, shared), projects = createProjects(x, mats, { rail: route, fair, glow });

  // Zusammenfassen und in die Szene
  const mesh = (kit, material, name, cast, receive = true) => { const m = new THREE.Mesh(kit.build(), material); m.name = name; m.castShadow = cast; m.receiveShadow = receive; group.add(m); return m; };
  mesh(ground, mats.ground, 'boden', false); mesh(rail, mats.ground, 'gleise', false); mesh(big, mats.paint, 'bauten', true); mesh(rural, mats.paint, 'umland', false); mesh(glass, mats.glass, 'glas', false, false).renderOrder = 2;
  const fine = mesh(small, mats.paint, 'zierat', false); props.build(); trees.build(); group.add(fair.group, scatter.group);

  const c = block('cathedral').center, s = block('station').center, beams = [{ x: c.x, z: c.z, r: 46, power: 0.32 }, { x: s.x, z: s.z, r: 50, power: 0.4 }, { x: fair.center.x, z: fair.center.z, r: 44, power: 0.55, color: '255,120,90' }];
  shared.uFlood.value[0].set(c.x, c.z, 48, 78); shared.uFlood.value[1].set(s.x - 22, s.z + 14, 30, 34); shared.uFlood.value[2].set(HILL.x, HILL.z, 40, 120);
  glow.base = () => [...props.lamps.filter((l) => scatter.isShown(l.tag)).map((l) => ({ x: l.x, z: l.z, r: l.y > 6 ? 15 : 13, power: l.y > 6 ? 0.62 : 0.8 })), ...beams]; glow.paint([]); group.add(projects.group);
  const setQuality = (q) => { scatter.setQuality(...DENSITY[q] ?? DENSITY.high); fine.visible = q !== 'low'; };
  setQuality(ctx.quality); scatter.update(null);

  return {
    group,
    update(dt) { shared.uLeaf.value = env.leaf; scatter.update(camera); fair.update(dt); projects.update(dt); },
    /** Stand der Stadtprojekte; gebaut wird nur, was sich geändert hat. */
    setProjects(list) { projects.set(list); scatter.update(null); }, // alles einblenden: die Kamera tastet danach die Höhen ab
    setQuality,
  };
}
