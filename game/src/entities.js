// The living things of Ember Isle: the survivor and the night wolves.

import { clamp, dist, angleTo } from './rng.js';
import { WORLD_W, WORLD_H, riverBlocks } from './world.js';

export function makePlayer(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    face: 1,
    walkPhase: 0,
    moving: false,
    hp: 100,
    hunger: 100,
    wood: 0,
    stone: 0,
    berries: 0,
    // Upgrade materials, found by exploring the island.
    iron: 0,
    flint: 0,
    hardwood: 0,
    // Torches (V5): lit at a campfire, they push wolves back while burning.
    torches: 0,      // torches carried (max 3)
    torchTimer: 0,   // seconds of burn left on the lit torch
    // Axe tiers: 1 Stone, 2 Iron, 3 Ember.
    axeTier: 1,
    swing: 0,
    swingCd: 0,
    gatherCd: 0,
    hurtCd: 0,
    regen: 0,
  };
}

export function makeWolf(x, y, hp) {
  return {
    x, y,
    vx: 0, vy: 0,
    hp: hp || 3,
    speed: 95,
    state: 'stalk',
    biteCd: 0,
    flash: 0,
    howled: false,
    phase: 0,
  };
}

// V5: the second night threat. A bear is bigger, slower and tougher than a
// wolf (4 HP, a bite twice as hard), and it is not kept out by campfire
// light — only an axe (or a lit torch in a wolf's case) turns it away.
export function makeBear(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    hp: 4,
    speed: 68,
    state: 'stalk',
    biteCd: 0,
    flash: 0,
    phase: 0,
    kind: 'bear',
  };
}

export function updatePlayer(p, input, dt, world) {
  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const len = Math.hypot(mx, my) || 1;
  const speed = 185;
  p.vx = (mx / len) * speed;
  p.vy = (my / len) * speed;
  p.moving = mx !== 0 || my !== 0;
  if (p.moving) {
    // The river blocks the player everywhere except on the bridge deck.
    // Axis-separated, so the player slides along the bank instead of
    // sticking to it. Only ENTERING the water is blocked: a player who is
    // already in the water (knocked in by a bite) can always walk out.
    const inWater = riverBlocks(world, p.x, p.y);
    const nx = p.x + p.vx * dt;
    if (!inWater && riverBlocks(world, nx, p.y)) p.vx = 0; else p.x = nx;
    const ny = p.y + p.vy * dt;
    if (!inWater && riverBlocks(world, p.x, ny)) p.vy = 0; else p.y = ny;
    p.walkPhase += dt * 11;
    if (mx !== 0) p.face = mx > 0 ? 1 : -1;
  }
  p.x = clamp(p.x, 70, WORLD_W - 70);
  p.y = clamp(p.y, 70, WORLD_H - 70);
  if (p.swing > 0) p.swing -= dt;
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.gatherCd > 0) p.gatherCd -= dt;
  if (p.hurtCd > 0) p.hurtCd -= dt;
}

const FIRE_KEEP_OUT = 170;
const TORCH_KEEP_OUT = 150; // a lit torch holds wolves this far from the player

export function torchLit(player) {
  return player.torches > 0 && player.torchTimer > 0;
}

export function updateWolf(w, player, fires, shelters, dt, world, night) {
  w.phase += dt * 6;
  if (w.flash > 0) w.flash -= dt;
  if (w.biteCd > 0) w.biteCd -= dt;
  const dPlayer = dist(w.x, w.y, player.x, player.y);
  let nearFire = null;
  for (const f of fires) {
    if (dist(w.x, w.y, f.x, f.y) < FIRE_KEEP_OUT) { nearFire = f; break; }
  }
  // An upgraded shelter projects a safe radius at night: wolves will not
  // step inside it, and circle just outside instead.
  let nearShelter = null;
  let shelterRadius = 0;
  for (const s of shelters || []) {
    const r = s.tier >= 3 ? 200 : s.tier === 2 ? 120 : 0;
    if (r > 0 && dist(w.x, w.y, s.x, s.y) < r + 30) { nearShelter = s; shelterRadius = r; break; }
  }
  let tx = player.x;
  let ty = player.y;
  // V5: wolves run a little faster once night has fallen.
  let speed = w.speed * (night ? 1.15 : 1);
  if (nearFire) {
    // A wolf will not step into campfire light: it circles just outside it,
    // even when the survivor stands beside the flames.
    const f = nearFire;
    const a = angleTo(f.x, f.y, w.x, w.y) + dt * 0.5;
    tx = f.x + Math.cos(a) * (FIRE_KEEP_OUT + 12);
    ty = f.y + Math.sin(a) * (FIRE_KEEP_OUT + 12);
    speed = w.speed * 0.7;
  } else if (nearShelter) {
    const s = nearShelter;
    const a = angleTo(s.x, s.y, w.x, w.y) + dt * 0.5;
    tx = s.x + Math.cos(a) * (shelterRadius + 14);
    ty = s.y + Math.sin(a) * (shelterRadius + 14);
    speed = w.speed * 0.7;
  } else if (torchLit(player) && dPlayer < TORCH_KEEP_OUT + 30) {
    // V5: a lit torch holds a wolf off the player — it circles just
    // outside the torch's light instead of closing in.
    const a = angleTo(player.x, player.y, w.x, w.y) + dt * 0.5;
    tx = player.x + Math.cos(a) * (TORCH_KEEP_OUT + 12);
    ty = player.y + Math.sin(a) * (TORCH_KEEP_OUT + 12);
    speed = w.speed * 0.7;
  }
  const a = angleTo(w.x, w.y, tx, ty);
  w.vx = Math.cos(a) * speed;
  w.vy = Math.sin(a) * speed;
  w.x += w.vx * dt;
  w.y += w.vy * dt;
  w.x = clamp(w.x, 40, WORLD_W - 40);
  w.y = clamp(w.y, 40, WORLD_H - 40);
  w.state = dPlayer < 240 ? 'hunt' : 'stalk';
}

export function updateBear(b, player, dt, world) {
  // A bear stalks the player straight through campfire light and torch
  // light alike — it is slow enough to outrun, but it does not flinch.
  b.phase += dt * 5;
  if (b.flash > 0) b.flash -= dt;
  if (b.biteCd > 0) b.biteCd -= dt;
  const a = angleTo(b.x, b.y, player.x, player.y);
  b.vx = Math.cos(a) * b.speed;
  b.vy = Math.sin(a) * b.speed;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.x = clamp(b.x, 40, WORLD_W - 40);
  b.y = clamp(b.y, 40, WORLD_H - 40);
  const dPlayer = dist(b.x, b.y, player.x, player.y);
  b.state = dPlayer < 280 ? 'hunt' : 'stalk';
}

export function bearBite(b, player) {
  if (b.biteCd > 0) return false;
  if (dist(b.x, b.y, player.x, player.y) > 44) return false;
  b.biteCd = 1.8;
  player.hp -= 16; // twice a wolf's bite
  player.hurtCd = 0.6;
  const a = angleTo(b.x, b.y, player.x, player.y);
  player.x += Math.cos(a) * 34;
  player.y += Math.sin(a) * 34;
  return true;
}

export function wolfBite(w, player) {
  if (w.biteCd > 0) return false;
  if (dist(w.x, w.y, player.x, player.y) > 34) return false;
  w.biteCd = 1.5;
  player.hp -= 8;
  player.hurtCd = 0.6;
  const a = angleTo(w.x, w.y, player.x, player.y);
  player.x += Math.cos(a) * 26;
  player.y += Math.sin(a) * 26;
  return true;
}
