// The island of Ember Isle: terrain, trees, rocks, berry bushes, flowers and
// grass, all placed by the seeded RNG so one seed always builds one island.

import { makeRng, rngRange, rngInt, clamp, dist } from './rng.js';

export const WORLD_W = 1800;
export const WORLD_H = 1300;

export const RIVER_WIDTH = 90;

// The bridge deck sits this far above the bridge sprite's feet: that is
// the walkway level, where the player actually crosses.
export const DECK_DY = 68;

// The river winds down the west of the island, from the north shore to the
// south shore. Two sines with different periods make the meander irregular
// (wide sweeping bends with smaller wiggles inside them), and the centreline
// is clamped so the water always stays inside the island.
export function riverCenterX(cx, rx, cy, y) {
  const t = y - cy;
  const raw = 225 + 58 * Math.sin(t * 0.0016 + 1.2) + 24 * Math.sin(t * 0.0041 + 0.4);
  return cx - rx + Math.min(Math.max(raw, 175), 320);
}

// Width of the water at a given y: broad slow pools alternate with
// narrower, faster stretches, so no two parts of the river look alike.
export function riverWidthAt(y) {
  return 92 + 26 * Math.sin(y * 0.013 + 1.7) + 14 * Math.sin(y * 0.031 + 0.5);
}

// True when (x, y) lies in the river or on its banks: nothing is planted
// there, so the river always runs clear from shore to shore.
export function inRiverBand(cx, rx, cy, x, y) {
  return Math.abs(x - riverCenterX(cx, rx, cy, y)) < riverWidthAt(y) / 2 + 30;
}

// True when (x, y) is in the water itself (not just on its banks).
export function inRiverWater(cx, rx, cy, x, y) {
  return Math.abs(x - riverCenterX(cx, rx, cy, y)) < riverWidthAt(y) / 2 + 4;
}

// True when (x, y) is on the bridge deck: the only way across the water.
export function onBridge(bridge, x, y) {
  return Math.abs(x - bridge.x) < 95 && Math.abs(y - bridge.deckY) < 16;
}

// True when (x, y) is in the water and NOT on the bridge: the water blocks
// the player here.
export function riverBlocks(world, x, y) {
  return inRiverWater(world.cx, world.rx, world.cy, x, y) && !onBridge(world.bridge, x, y);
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
      // Most nodes land near a grove centre, so the wood grows in
      // clusters with open clearings between them.
      const [x, y] = grovePoint();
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

  // Groves: most trees, rocks and bushes grow in loose clusters with open
  // clearings between them, the way a real wood reads — not a uniform grid.
  const groves = [];
  for (let i = 0; i < 5; i++) {
    let gx = cx, gy = cy, tries = 0;
    do {
      gx = rngRange(rng, 220, WORLD_W - 220);
      gy = rngRange(rng, 220, WORLD_H - 220);
      tries++;
    } while (tries < 20 && (!onLand(gx, gy, 120) || dist(gx, gy, cx, cy) < 180 || inRiver(gx, gy)));
    groves.push({ x: gx, y: gy });
  }
  function grovePoint() {
    if (rngRange(rng, 0, 1) < 0.62) {
      const gv = groves[rngInt(rng, 0, groves.length - 1)];
      return [gv.x + rngRange(rng, -170, 170), gv.y + rngRange(rng, -140, 140)];
    }
    return [rngRange(rng, 90, WORLD_W - 90), rngRange(rng, 90, WORLD_H - 90)];
  }

  scatter(26, 70, (x, y) => trees.push({ kind: 'tree', x, y, hp: 3, size: rngRange(rng, 0.8, 1.35), sway: rngRange(rng, 0, 6.28), variant: rngInt(rng, 0, 2) }));
  scatter(14, 80, (x, y) => rocks.push({ kind: 'rock', x, y, hp: 3, size: rngRange(rng, 0.75, 1.4), shade: rngInt(rng, 0, 2) }));
  scatter(12, 90, (x, y) => bushes.push({ kind: 'bush', x, y, hp: 2, berries: rngInt(rng, 2, 4), size: rngRange(rng, 0.85, 1.3) }));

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
    if (onLand(x, y, 40) && !inRiver(x, y)) flowers.push({ x, y, color: rngInt(rng, 0, 3), phase: rngRange(rng, 0, 6.28) });
  }
  for (let i = 0; i < 160; i++) {
    const x = rngRange(rng, 60, WORLD_W - 60);
    const y = rngRange(rng, 60, WORLD_H - 60);
    if (onLand(x, y, 30) && !inRiver(x, y)) tufts.push({ x, y, lean: rngRange(rng, -0.4, 0.4) });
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
    if (onLand(x, y, 40) && !inRiver(x, y)) mushrooms.push({ x, y, size: rngRange(rng, 0.7, 1.2), tint: rngInt(rng, 0, 1) });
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
  // The bridge deck sits DECK_DY above the sprite's feet: that is the
  // walkway level, where the player actually crosses.
  const deckY = bridgeY - DECK_DY;
  const windmill = { x: cx + 140, y: cy - 60 };
  // The dirt track never crosses the water: it stops at the river's banks
  // and resumes on the other side, so the bridge deck is the only crossing.
  const bankE = bridgeX + riverWidthAt(bridgeY) / 2 + 24;
  const bankW = bridgeX - riverWidthAt(bridgeY) / 2 - 24;
  const paths = [
    // Camp → east bank: the track ends at the bridge's east end.
    [[cx - 20, cy + 80], [cx - 170, cy + 105], [bankE + 130, deckY + 8], [bankE, deckY]],
    // West bank → west beach: the track resumes at the bridge's west end.
    [[bankW, deckY], [bankW - 90, deckY + 6], [200, 800], [130, 790]],
    // Camp → garden, south-east, winding through the meadow.
    [[cx + 40, cy + 140], [cx + 180, cy + 205], [cx + 290, cy + 295], [cx + 420, cy + 320], [cx + 560, cy + 420]],
    // Camp → north-west ridge, where the iron is, winding between groves.
    // It stays east of the river: the west bank is reached only via the
    // bridge, so no track ever cuts the water.
    [[cx - 80, cy - 30], [cx - 210, cy - 85], [cx - 330, cy - 170], [cx - 400, cy - 260], [cx - 420, cy - 330]],
  ];

  return { cx, cy, rx, ry, trees, rocks, bushes, flowers, tufts, shells, clouds, veins, flints, ancients, mushrooms, starfish, rng, paths, river: { width: RIVER_WIDTH }, bridge: { x: bridgeX, y: bridgeY, deckY }, windmill };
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
