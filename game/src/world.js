// The island of Ember Isle: terrain, trees, rocks, berry bushes, flowers and
// grass, all placed by the seeded RNG so one seed always builds one island.

import { makeRng, rngRange, rngInt, clamp, dist } from './rng.js';

export const WORLD_W = 1800;
export const WORLD_H = 1300;

export const RIVER_WIDTH = 90;

// The river winds down the west of the island, from the north shore to the
// south shore. Its centre drifts in a slow sine so it reads as a natural
// watercourse, not a straight canal.
export function riverCenterX(cx, rx, cy, y) {
  return cx - rx + 180 + 46 * Math.sin((y - cy) * 0.0045 + 1.2);
}

// True when (x, y) lies in the river or on its banks: nothing is planted
// there, so the river always runs clear from shore to shore.
export function inRiverBand(cx, rx, cy, x, y) {
  return Math.abs(x - riverCenterX(cx, rx, cy, y)) < RIVER_WIDTH / 2 + 30;
}

export function buildWorld(seed) {
  const rng = makeRng(seed);
  const cx = WORLD_W / 2;
  const cy = WORLD_H / 2;
  const rx = 820;
  const ry = 580;

  const trees = [];
  const rocks = [];
  const bushes = [];
  const flowers = [];
  const tufts = [];
  const shells = [];
  // Upgrade materials, found by exploring the island — never bought:
  // iron veins on the rocky north-west ridge, flint nodules along the
  // beach, and ancient hardwood trees deep in the outer forest.
  const veins = [];
  const flints = [];
  const ancients = [];
  const mushrooms = [];
  const starfish = [];

  function onLand(x, y, margin) {
    const nx = (x - cx) / (rx - (margin || 0));
    const ny = (y - cy) / (ry - (margin || 0));
    return nx * nx + ny * ny < 1;
  }

  function inRiver(x, y) {
    return inRiverBand(cx, rx, cy, x, y);
  }

  function scatter(count, minGap, place) {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 40) {
      tries++;
      const x = rngRange(rng, 90, WORLD_W - 90);
      const y = rngRange(rng, 90, WORLD_H - 90);
      if (!onLand(x, y, 70)) continue;
      if (dist(x, y, cx, cy) < 120) continue;
      if (inRiver(x, y)) continue;
      let ok = true;
      for (const t of trees) if (dist(x, y, t.x, t.y) < minGap) { ok = false; break; }
      if (ok) for (const r of rocks) if (dist(x, y, r.x, r.y) < minGap) { ok = false; break; }
      if (ok) for (const b of bushes) if (dist(x, y, b.x, b.y) < minGap) { ok = false; break; }
      if (!ok) continue;
      place(x, y);
      placed++;
    }
  }

  // Scatter with an extra zone test (zone returns true for allowed spots).
  // Material nodes only need a small gap from ordinary nodes (55) and a
  // larger one from each other (gapSelf), so a full set always fits.
  function scatterZone(count, gapSelf, zone, place) {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 300) {
      tries++;
      const x = rngRange(rng, 90, WORLD_W - 90);
      const y = rngRange(rng, 90, WORLD_H - 90);
      if (!onLand(x, y, 60)) continue;
      if (!zone(x, y)) continue;
      if (inRiver(x, y)) continue;
      let ok = true;
      for (const list of [trees, rocks, bushes]) {
        for (const n of list) if (dist(x, y, n.x, n.y) < 55) { ok = false; break; }
        if (!ok) break;
      }
      if (!ok) continue;
      for (const list of [veins, flints, ancients]) {
        for (const n of list) if (dist(x, y, n.x, n.y) < gapSelf) { ok = false; break; }
        if (!ok) break;
      }
      if (!ok) continue;
      place(x, y);
      placed++;
    }
  }

  scatter(26, 70, (x, y) => trees.push({ kind: 'tree', x, y, hp: 3, size: rngRange(rng, 0.85, 1.25), sway: rngRange(rng, 0, 6.28), variant: rngInt(rng, 0, 2) }));
  scatter(14, 80, (x, y) => rocks.push({ kind: 'rock', x, y, hp: 3, size: rngRange(rng, 0.8, 1.3), shade: rngInt(rng, 0, 2) }));
  scatter(12, 90, (x, y) => bushes.push({ kind: 'bush', x, y, hp: 2, berries: rngInt(rng, 2, 4), size: rngRange(rng, 0.9, 1.2) }));

  // Iron veins: grey boulders shot through with rust-orange ore, clustered
  // on the rocky north-west ridge of the island.
  scatterZone(7, 90, (x, y) => x < cx - 120 && y < cy - 60,
    (x, y) => veins.push({ kind: 'vein', x, y, hp: 3, size: rngRange(rng, 0.9, 1.25) }));
  // Flint nodules: small pale shards half-buried in the sand ring.
  scatterZone(6, 80, (x, y) => {
    const f = islandFactor({ cx, cy, rx, ry }, x, y);
    return f > 0.68 && f < 0.98;
  }, (x, y) => flints.push({ kind: 'flint', x, y, hp: 2, size: rngRange(rng, 0.8, 1.2) }));
  // Ancient hardwood trees: huge dark trunks with golden crowns, deep in
  // the outer forest ring, far from the landing clearing.
  scatterZone(5, 110, (x, y) => {
    const f = islandFactor({ cx, cy, rx, ry }, x, y);
    return f > 0.42;
  }, (x, y) => ancients.push({ kind: 'ancient', x, y, hp: 3, size: rngRange(rng, 1.0, 1.25), sway: rngRange(rng, 0, 6.28) }));

  for (let i = 0; i < 40; i++) {
    const x = rngRange(rng, 80, WORLD_W - 80);
    const y = rngRange(rng, 80, WORLD_H - 80);
    if (onLand(x, y, 40)) flowers.push({ x, y, color: rngInt(rng, 0, 3), phase: rngRange(rng, 0, 6.28) });
  }
  for (let i = 0; i < 160; i++) {
    const x = rngRange(rng, 60, WORLD_W - 60);
    const y = rngRange(rng, 60, WORLD_H - 60);
    if (onLand(x, y, 30)) tufts.push({ x, y, lean: rngRange(rng, -0.4, 0.4) });
  }
  for (let i = 0; i < 10; i++) {
    const a = rngRange(rng, 0, 6.283);
    const x = cx + Math.cos(a) * rngRange(rng, rx - 40, rx + 10);
    const y = cy + Math.sin(a) * rngRange(rng, ry - 30, ry + 10);
    shells.push({ x: clamp(x, 40, WORLD_W - 40), y: clamp(y, 40, WORLD_H - 40), tint: rngInt(rng, 0, 2) });
  }
  for (let i = 0; i < 14; i++) {
    const x = rngRange(rng, 80, WORLD_W - 80);
    const y = rngRange(rng, 80, WORLD_H - 80);
    if (onLand(x, y, 40)) mushrooms.push({ x, y, size: rngRange(rng, 0.7, 1.2), tint: rngInt(rng, 0, 1) });
  }
  for (let i = 0; i < 8; i++) {
    const a = rngRange(rng, 0, 6.283);
    const x = cx + Math.cos(a) * rngRange(rng, rx - 10, rx + 30);
    const y = cy + Math.sin(a) * rngRange(rng, ry - 10, ry + 26);
    starfish.push({ x: clamp(x, 40, WORLD_W - 40), y: clamp(y, 40, WORLD_H - 40), rot: rngRange(rng, 0, 6.28), tint: rngInt(rng, 0, 1) });
  }

  const clouds = [];
  for (let i = 0; i < 7; i++) {
    clouds.push({ x: rngRange(rng, 0, WORLD_W), y: rngRange(rng, 40, 420), s: rngRange(rng, 0.7, 1.5), v: rngRange(rng, 4, 10) });
  }

  // The footbridge crosses the river south of camp; the windmill stands
  // on the rise just north-east of camp, low enough to fit in frame with
  // the camp in view and clear of the night moon's corner.
  const bridgeX = riverCenterX(cx, rx, cy, cy + 140);
  const bridgeY = cy + 140;
  const windmill = { x: cx + 140, y: cy - 60 };
  const paths = [
    // Camp → bridge → west beach: the path crosses the river on the bridge.
    [[cx - 20, cy + 80], [650, 760], [420, 790], [bridgeX, bridgeY], [200, 800], [130, 790]],
    // Camp → garden, south-east.
    [[cx + 40, cy + 140], [cx + 220, cy + 260], [cx + 420, cy + 320], [cx + 560, cy + 420]],
    // Camp → north-west ridge, where the iron is.
    [[cx - 80, cy - 30], [cx - 260, cy - 120], [cx - 420, cy - 220], [cx - 560, cy - 300]],
  ];

  return { cx, cy, rx, ry, trees, rocks, bushes, flowers, tufts, shells, clouds, veins, flints, ancients, mushrooms, starfish, rng, paths, river: { width: RIVER_WIDTH }, bridge: { x: bridgeX, y: bridgeY }, windmill };
}

export function islandFactor(world, x, y) {
  const nx = (x - world.cx) / world.rx;
  const ny = (y - world.cy) / world.ry;
  return nx * nx + ny * ny;
}

export function nearestNode(nodes, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const n of nodes) {
    const d = dist(x, y, n.x, n.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}
