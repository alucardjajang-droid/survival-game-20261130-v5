// Ember Isle game state: days, hunger, gathering, crafting, wolves and score.
// One full day lasts DAY_LEN seconds; night is the last NIGHT_LEN of it.

import { makeRng, rngRange, rngInt, clamp, dist } from './rng.js';
import { buildWorld, nearestNode, islandFactor, WORLD_W, WORLD_H } from './world.js';
import { makePlayer, makeWolf, makeBear, updatePlayer, updateWolf, updateBear, wolfBite, bearBite, torchLit } from './entities.js';
import { SoundBank } from './audio.js';

export const DAY_LEN = 120;
export const NIGHT_LEN = 48;
export const GATHER_RANGE = 78;
export const FIRE_COST = { wood: 5, stone: 3 };
export const SHELTER_COST = { wood: 10, stone: 5 };
export const PLOT_COST = { wood: 4 };

// Axe tiers. Damage is per swing against wolves; gather multiplies the
// wood/stone per hit and shortens the gather cooldown. Upgrades are forged
// at a campfire and always cost materials found by exploring the island.
export const AXE_TIERS = [
  null,
  { name: 'Stone Axe', dmg: 1, gather: 1, cd: 0.42 },
  { name: 'Iron Axe', dmg: 2, gather: 1.5, cd: 0.30, cost: { iron: 3, flint: 2, wood: 4 } },
  { name: 'Ember Axe', dmg: 3, gather: 2, cd: 0.22, cost: { iron: 5, flint: 3, hardwood: 2, wood: 6 } },
];

// Shelter tiers. Heal is HP restored by sleeping; hungerCost is the hunger
// a night's sleep costs; safe is the radius wolves will not enter at night.
export const SHELTER_TIERS = [
  null,
  { name: 'Lean-to', heal: 30, hungerCost: 15, safe: 0 },
  { name: 'Cabin', heal: 55, hungerCost: 10, safe: 120, cost: { iron: 4, hardwood: 2, wood: 8, stone: 4 } },
  { name: 'Fortified Lodge', heal: 80, hungerCost: 5, safe: 200, cost: { iron: 6, hardwood: 4, wood: 12, stone: 6 } },
];

export const PLOT_GROW_TIME = 40; // seconds of game time per growth stage
export const PLOT_YIELD = 4; // berries harvested from a ripe plot

// V5 torches: lit at a campfire, a torch holds wolves ~150 px off the
// player while it burns, then gutters out. Wood and flint become light.
export const TORCH_COST = { wood: 1, flint: 1 };
export const TORCH_BURN = 90; // seconds of game time per torch
export const TORCH_MAX = 3; // torches carried at most
export const TORCH_REPEL = 150;

export function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(', ');
}

export function canPay(p, cost) {
  return Object.entries(cost).every(([k, v]) => p[k] >= v);
}

export function pay(p, cost) {
  for (const [k, v] of Object.entries(cost)) p[k] -= v;
}

export class Game {
  constructor(seed) {
    this.seed = seed || 1;
    this.rng = makeRng(this.seed);
    this.world = buildWorld(this.seed);
    this.player = makePlayer(this.world.cx, this.world.cy + 40);
    this.sounds = new SoundBank();
    this.mode = 'title'; // title | playing | paused | over
    this.day = 1;
    this.clock = 8; // seconds into the day
    this.score = 0;
    this.kills = 0;
    this.gathered = 0;
    this.wolves = [];
    this.bears = []; // V5: the second night threat, from night 2 on
    this.bearsDriven = 0;
    this.fires = [];
    this.shelters = [];
    this.plots = []; // garden plots: {x, y, stage 0-4, t}
    this.plotsBuilt = 0;
    this.harvests = 0;
    this.floats = [];
    this.particles = [];
    this.messages = [];
    this.found = { iron: false, flint: false, hardwood: false };
    this.rain = 0;
    this.rainTimer = rngRange(this.rng, 30, 70);
    this.spawnedTonight = 0;
    this.wolvesTonight = 0;
    this.bearsTonight = 0;
    this.bearsSpawnedTonight = 0;
    this.time = 0;
    this.shot = null;
    this.deaths = 0;
    this.nightAnnounced = false;
    this.dawnAnnounced = false;
  }

  isNight() {
    return this.clock > DAY_LEN - NIGHT_LEN;
  }

  daylight() {
    // 1 at noon, 0 at deep night.
    const t = this.clock / DAY_LEN;
    if (t < 0.55) return 1;
    if (t < 0.68) return 1 - (t - 0.55) / 0.13;
    if (t < 0.92) return 0;
    return (t - 0.92) / 0.08;
  }

  start() {
    this.mode = 'playing';
    this.sounds.ensure();
    this.sounds.dawn();
    this.say('Day 1 — gather wood, stone and berries before dark.');
    this.say('Seek iron on the north-west ridge, flint on the beach, hardwood in the deep forest.');
  }

  say(text) {
    this.messages.unshift({ text, t: 5 });
    if (this.messages.length > 4) this.messages.pop();
  }

  float(x, y, text, color) {
    this.floats.push({ x, y, text, color: color || '#fff', t: 1.1 });
  }

  // Deterministic particles: velocities come from a fixed golden-angle fan,
  // never from the RNG, so one seed always bursts the same way.
  burst(x, y, n, colors, speed, life, size, grav) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + this.particles.length * 0.7;
      const v = speed * (0.5 + (i % 3) * 0.25);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3,
        life: life * (0.7 + (i % 4) * 0.1), maxLife: life,
        color: colors[i % colors.length], size: size * (0.8 + (i % 3) * 0.2),
        grav: grav || 0,
      });
    }
    if (this.particles.length > 220) this.particles.splice(0, this.particles.length - 220);
  }

  togglePause() {
    if (this.mode === 'playing') this.mode = 'paused';
    else if (this.mode === 'paused') this.mode = 'playing';
  }

  gameOver() {
    this.mode = 'over';
    this.deaths++;
    this.sounds.gameOver();
  }

  restart() {
    const seed = this.seed;
    const shot = this.shot;
    const fresh = new Game(seed);
    fresh.shot = shot;
    this.world = fresh.world;
    this.player = fresh.player;
    this.day = 1;
    this.clock = 8;
    this.score = 0;
    this.kills = 0;
    this.gathered = 0;
    this.wolves = [];
    this.bears = [];
    this.bearsDriven = 0;
    this.fires = [];
    this.shelters = [];
    this.plots = [];
    this.plotsBuilt = 0;
    this.harvests = 0;
    this.floats = [];
    this.particles = [];
    this.messages = [];
    this.found = { iron: false, flint: false, hardwood: false };
    this.rain = 0;
    this.spawnedTonight = 0;
    this.wolvesTonight = 0;
    this.bearsTonight = 0;
    this.bearsSpawnedTonight = 0;
    this.mode = 'playing';
    this.nightAnnounced = false;
    this.dawnAnnounced = false;
    this.say('Day 1 — gather wood, stone and berries before dark.');
  }

  nearestShelter() {
    let best = null;
    let bestD = 90;
    for (const s of this.shelters) {
      const d = dist(this.player.x, this.player.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  sleep() {
    const s = this.nearestShelter();
    if (!s) return;
    const tier = SHELTER_TIERS[s.tier];
    this.sounds.sleep();
    this.day++;
    this.clock = 8;
    this.player.hp = clamp(this.player.hp + tier.heal, 0, 100);
    this.player.hunger = clamp(this.player.hunger - tier.hungerCost, 0, 100);
    this.wolves = [];
    this.bears = [];
    this.spawnedTonight = 0;
    this.bearsSpawnedTonight = 0;
    this.score += 50;
    this.say(`You slept safely in your ${tier.name}. Day ${this.day} dawns — the island is yours again.`);
    this.sounds.dawn();
  }

  eatBerries() {
    const p = this.player;
    if (p.berries <= 0) {
      this.say('No berries to eat — pick some from the bushes.');
      return;
    }
    p.berries--;
    p.hunger = clamp(p.hunger + 25, 0, 100);
    this.sounds.eat();
    this.float(p.x, p.y - 26, '+25 hunger', '#ffb347');
  }

  craftFire() {
    const p = this.player;
    if (p.wood < FIRE_COST.wood || p.stone < FIRE_COST.stone) {
      this.say(`A campfire needs ${FIRE_COST.wood} wood and ${FIRE_COST.stone} stone.`);
      return;
    }
    p.wood -= FIRE_COST.wood;
    p.stone -= FIRE_COST.stone;
    this.fires.push({ x: p.x + 34 * p.face, y: p.y + 10, lit: true, flick: 0 });
    this.score += 20;
    this.sounds.craft();
    this.float(p.x, p.y - 30, 'Campfire built!', '#ffb347');
    this.say('Campfire lit — wolves keep their distance from its light.');
  }

  craftTorch() {
    const p = this.player;
    if (!this.nearestFire()) {
      this.say('Stand by a campfire and press 7 to light a torch (1 wood, 1 flint).');
      return;
    }
    if (p.torches >= TORCH_MAX) {
      this.say(`You already carry ${TORCH_MAX} torches — light one when the dark comes.`);
      return;
    }
    if (!canPay(p, TORCH_COST)) {
      this.say(`A torch needs ${costText(TORCH_COST)} — you have ${p.wood} wood, ${p.flint} flint.`);
      return;
    }
    pay(p, TORCH_COST);
    p.torches++;
    if (p.torchTimer <= 0) p.torchTimer = TORCH_BURN;
    this.score += 10;
    this.sounds.craft();
    this.float(p.x, p.y - 30, 'Torch lit!', '#ffb347');
    this.say('Torch lit — wolves keep 150 steps off while it burns. It gutters out in time.');
  }

  craftShelter() {
    const p = this.player;
    if (p.wood < SHELTER_COST.wood || p.stone < SHELTER_COST.stone) {
      this.say(`A shelter needs ${SHELTER_COST.wood} wood and ${SHELTER_COST.stone} stone.`);
      return;
    }
    p.wood -= SHELTER_COST.wood;
    p.stone -= SHELTER_COST.stone;
    this.shelters.push({ x: p.x + 40 * p.face, y: p.y + 8, tier: 1 });
    this.score += 40;
    this.sounds.craft();
    this.float(p.x, p.y - 30, 'Shelter built!', '#ffb347');
    this.say('Shelter built — press E beside it at night to sleep till dawn.');
  }

  nearestFire() {
    let best = null;
    let bestD = 130;
    for (const f of this.fires) {
      const d = dist(this.player.x, this.player.y, f.x, f.y);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  forgeAxe() {
    const p = this.player;
    const tier = AXE_TIERS[p.axeTier];
    const next = AXE_TIERS[p.axeTier + 1];
    if (!next) {
      this.say('Your Ember Axe is the finest the island can forge.');
      return;
    }
    if (!this.nearestFire()) {
      this.say(`Stand by a campfire and press 4 to forge the ${next.name} (${costText(next.cost)}).`);
      return;
    }
    if (!canPay(p, next.cost)) {
      this.say(`${next.name} needs ${costText(next.cost)} — you have ${p.iron} iron, ${p.flint} flint, ${p.hardwood} hardwood, ${p.wood} wood.`);
      return;
    }
    pay(p, next.cost);
    p.axeTier++;
    this.score += 60;
    this.sounds.upgrade();
    const f = this.nearestFire();
    this.burst(f.x, f.y - 10, 18, ['#ffd166', '#ff9800', '#fff3c4'], 90, 0.9, 3.5, 60);
    this.float(p.x, p.y - 30, `${next.name} forged!`, '#ffd166');
    this.say(`${next.name} forged — ${next.dmg} damage, gathers ${next.gather}x as fast.`);
  }

  upgradeShelter() {
    const p = this.player;
    const s = this.nearestShelter();
    if (!s) {
      this.say('Stand beside a shelter and press 5 to upgrade it.');
      return;
    }
    const next = SHELTER_TIERS[s.tier + 1];
    if (!next) {
      this.say('Your Fortified Lodge is the sturdiest shelter on the isle.');
      return;
    }
    if (!canPay(p, next.cost)) {
      this.say(`${next.name} needs ${costText(next.cost)} — you have ${p.iron} iron, ${p.hardwood} hardwood, ${p.wood} wood, ${p.stone} stone.`);
      return;
    }
    pay(p, next.cost);
    s.tier++;
    this.score += 60;
    this.sounds.upgrade();
    this.burst(s.x, s.y - 20, 18, ['#ffd166', '#a1887f', '#fff3c4'], 80, 0.9, 3.5, 60);
    this.float(s.x, s.y - 44, `${next.name}!`, '#ffd166');
    this.say(`${next.name} raised — sleep heals +${next.heal} HP, wolves keep ${next.safe} steps away.`);
  }

  tillPlot() {
    const p = this.player;
    if (p.wood < PLOT_COST.wood) {
      this.say(`A garden plot needs ${PLOT_COST.wood} wood.`);
      return;
    }
    const x = p.x + 44 * p.face;
    const y = p.y + 14;
    if (islandFactor(this.world, x, y) > 0.9) {
      this.say('Too close to the water — till a plot on dry ground.');
      return;
    }
    for (const pl of this.plots) {
      if (dist(x, y, pl.x, pl.y) < 60) {
        this.say('A plot already grows here — press E beside it to tend it.');
        return;
      }
    }
    p.wood -= PLOT_COST.wood;
    this.plots.push({ x, y, stage: 0, t: 0 });
    this.plotsBuilt++;
    this.score += 15;
    this.sounds.dig();
    this.burst(x, y, 10, ['#8d6e63', '#6d4c41', '#a1887f'], 60, 0.7, 3, 120);
    this.float(x, y - 24, 'Plot tilled!', '#c98f4e');
    this.say('Plot tilled — press E beside it to plant a berry, and wait for it to grow.');
  }

  plotInteract(plot) {
    const p = this.player;
    if (plot.stage === 0) {
      if (p.berries <= 0) {
        this.say('No berries to plant — pick some from the bushes first.');
        return;
      }
      p.berries--;
      plot.stage = 1;
      plot.t = 0;
      this.sounds.plant();
      this.burst(plot.x, plot.y - 6, 8, ['#81c784', '#aed581', '#fff'], 50, 0.7, 2.5, 40);
      this.float(plot.x, plot.y - 24, 'Planted!', '#81c784');
      this.say('Berry planted — it grows through the day and night. Come back soon.');
      return;
    }
    if (plot.stage === 4) {
      plot.stage = 0;
      plot.t = 0;
      p.berries += PLOT_YIELD;
      this.gathered += PLOT_YIELD;
      this.harvests++;
      this.score += 5;
      this.sounds.harvest();
      this.burst(plot.x, plot.y - 10, 14, ['#ff6b81', '#ff8fb3', '#ffd166'], 80, 0.9, 3, 60);
      this.float(plot.x, plot.y - 28, `+${PLOT_YIELD} berries`, '#ff6b81');
      this.say('Harvest! Four fat berries — plant another and the garden feeds you.');
      return;
    }
    const names = ['', 'seed', 'sprout', 'growing bush'];
    this.say(`Still growing — a ${names[plot.stage]}. Ripe soon; it needs sun and one more stretch of time.`);
  }

  gather() {
    const p = this.player;
    if (p.gatherCd > 0) return;
    // Garden plots first: planting and harvesting.
    const plot = nearestNode(this.plots, p.x, p.y, GATHER_RANGE);
    if (plot) {
      p.gatherCd = 0.3;
      this.plotInteract(plot);
      return;
    }
    const tree = nearestNode(this.world.trees, p.x, p.y, GATHER_RANGE);
    const rock = nearestNode(this.world.rocks, p.x, p.y, GATHER_RANGE);
    const bush = nearestNode(this.world.bushes, p.x, p.y, GATHER_RANGE);
    const vein = nearestNode(this.world.veins, p.x, p.y, GATHER_RANGE);
    const flint = nearestNode(this.world.flints, p.x, p.y, GATHER_RANGE);
    const ancient = nearestNode(this.world.ancients, p.x, p.y, GATHER_RANGE);
    let node = null;
    let bestD = GATHER_RANGE;
    for (const cand of [tree, rock, bush, vein, flint, ancient]) {
      if (!cand) continue;
      const d = dist(p.x, p.y, cand.x, cand.y);
      if (d < bestD) { bestD = d; node = cand; }
    }
    if (!node) return;
    const tier = AXE_TIERS[p.axeTier];
    const yieldMul = Math.round(2 * tier.gather);
    p.gatherCd = tier.cd;
    node.hp--;
    this.gathered++;
    if (node.kind === 'tree') {
      p.wood += yieldMul;
      this.sounds.chop();
      this.burst(node.x, node.y - 20, 8, ['#c98f4e', '#8d6e63', '#a1887f'], 70, 0.6, 3, 160);
      this.float(node.x, node.y - 34, `+${yieldMul} wood`, '#c98f4e');
    } else if (node.kind === 'rock') {
      p.stone += yieldMul;
      this.sounds.rockHit();
      this.burst(node.x, node.y - 14, 8, ['#b0bec5', '#90a4ae', '#eceff1'], 70, 0.6, 3, 160);
      this.float(node.x, node.y - 30, `+${yieldMul} stone`, '#b8c4cc');
    } else if (node.kind === 'bush') {
      const take = Math.min(2, node.berries);
      node.berries -= take;
      p.berries += take;
      this.sounds.pickup();
      this.burst(node.x, node.y - 12, 6, ['#ff6b81', '#ff8fb3', '#fff'], 60, 0.7, 2.5, 60);
      this.float(node.x, node.y - 30, `+${take} berries`, '#ff6b81');
    } else if (node.kind === 'vein') {
      p.iron += 1;
      this.sounds.rockHit();
      this.burst(node.x, node.y - 14, 10, ['#ff8a50', '#ffb74d', '#eceff1'], 80, 0.8, 3, 120);
      this.float(node.x, node.y - 30, '+1 iron', '#ff8a50');
      if (!this.found.iron) {
        this.found.iron = true;
        this.sounds.rare();
        this.say('Iron ore! The rust-veined boulders on the north-west ridge hide more.');
      }
    } else if (node.kind === 'flint') {
      p.flint += 1;
      this.sounds.rockHit();
      this.burst(node.x, node.y - 10, 8, ['#eceff1', '#cfd8dc', '#fff'], 70, 0.7, 2.5, 120);
      this.float(node.x, node.y - 26, '+1 flint', '#eceff1');
      if (!this.found.flint) {
        this.found.flint = true;
        this.sounds.rare();
        this.say('Flint! Pale shards wash up along the beach — strike them from the sand.');
      }
    } else if (node.kind === 'ancient') {
      p.hardwood += 1;
      p.wood += 1;
      this.sounds.chop();
      this.burst(node.x, node.y - 30, 10, ['#ffd54f', '#ffb300', '#8d6e63'], 70, 0.8, 3, 140);
      this.float(node.x, node.y - 44, '+1 hardwood, +1 wood', '#ffd54f');
      if (!this.found.hardwood) {
        this.found.hardwood = true;
        this.sounds.rare();
        this.say('Hardwood! The golden-crowned ancients deep in the forest give more.');
      }
    }
    if (node.hp <= 0 || (node.kind === 'bush' && node.berries <= 0)) {
      const lists = {
        tree: this.world.trees, rock: this.world.rocks, bush: this.world.bushes,
        vein: this.world.veins, flint: this.world.flints, ancient: this.world.ancients,
      };
      const list = lists[node.kind];
      const i = list.indexOf(node);
      if (i >= 0) list.splice(i, 1);
      this.float(node.x, node.y - 50, node.kind === 'bush' ? 'Bush picked clean' : 'Cleared!', '#ffffff');
    }
  }

  swingAxe() {
    const p = this.player;
    if (p.swingCd > 0) return;
    p.swing = 0.28;
    p.swingCd = 0.45;
    this.sounds.swing();
    const tier = AXE_TIERS[p.axeTier];
    const reach = 72;
    const ax = p.x + Math.cos(p.face > 0 ? 0 : Math.PI) * 30;
    for (let i = this.wolves.length - 1; i >= 0; i--) {
      const w = this.wolves[i];
      if (dist(ax, p.y, w.x, w.y) < reach) {
        w.hp -= tier.dmg;
        w.flash = 0.25;
        w.x += (w.x - p.x) * 0.35;
        w.y += (w.y - p.y) * 0.35;
        this.sounds.wolfHit();
        this.burst(w.x, w.y - 10, 8, ['#ffd166', '#fff', '#ffeb3b'], 90, 0.5, 3, 80);
        this.float(w.x, w.y - 24, `Hit! -${tier.dmg}`, '#ffd166');
        if (w.hp <= 0) {
          this.wolves.splice(i, 1);
          this.kills++;
          this.score += 25;
          this.float(w.x, w.y - 40, 'Wolf driven off! +25', '#ffd166');
          this.say('A wolf yelps and flees into the dark.');
        }
      }
    }
    // V5: the same swing can catch a bear — tougher hide, bigger reward.
    for (let i = this.bears.length - 1; i >= 0; i--) {
      const b = this.bears[i];
      if (dist(ax, p.y, b.x, b.y) < reach + 14) {
        b.hp -= tier.dmg;
        b.flash = 0.25;
        b.x += (b.x - p.x) * 0.3;
        b.y += (b.y - p.y) * 0.3;
        this.sounds.wolfHit();
        this.burst(b.x, b.y - 14, 10, ['#ffd166', '#fff', '#ff8a50'], 100, 0.5, 3.5, 80);
        this.float(b.x, b.y - 30, `Hit! -${tier.dmg}`, '#ffd166');
        if (b.hp <= 0) {
          this.bears.splice(i, 1);
          this.bearsDriven++;
          this.score += 40;
          this.float(b.x, b.y - 48, 'Bear driven off! +40', '#ffd166');
          this.say('The bear roars and crashes away through the trees.');
        }
      }
    }
  }

  spawnWolves() {
    const night = this.isNight();
    if (!night) {
      this.spawnedTonight = 0;
      this.wolvesTonight = 0;
      return;
    }
    // V5 night escalation: each night after the first sends one more wolf,
    // up to six — night 1: 2, night 2: 3, night 3: 4, then 5, then 6.
    if (this.wolvesTonight === 0) this.wolvesTonight = Math.min(1 + this.day, 6);
    if (this.spawnedTonight >= this.wolvesTonight) return;
    if (this.wolves.length >= this.wolvesTonight) return;
    const a = rngRange(this.rng, 0, 6.283);
    const r = rngRange(this.rng, 420, 560);
    const x = clamp(this.player.x + Math.cos(a) * r, 60, WORLD_W - 60);
    const y = clamp(this.player.y + Math.sin(a) * r, 60, WORLD_H - 60);
    const w = makeWolf(x, y, 3);
    this.wolves.push(w);
    this.spawnedTonight++;
    if (!w.howled) {
      w.howled = true;
      this.sounds.howl();
    }
  }

  spawnBears() {
    // V5: from night 2 on, a bear lumbers out of the dark — one the
    // second night, more on later nights, at most three a night.
    const night = this.isNight();
    if (!night || this.day < 2) {
      this.bearsTonight = 0;
      this.bearsSpawnedTonight = 0;
      return;
    }
    if (this.bearsTonight === 0) this.bearsTonight = Math.min(this.day - 1, 3);
    if (this.bearsSpawnedTonight >= this.bearsTonight) return;
    if (this.bears.length >= this.bearsTonight) return;
    const a = rngRange(this.rng, 0, 6.283);
    const r = rngRange(this.rng, 480, 620);
    const x = clamp(this.player.x + Math.cos(a) * r, 60, WORLD_W - 60);
    const y = clamp(this.player.y + Math.sin(a) * r, 60, WORLD_H - 60);
    this.bears.push(makeBear(x, y));
    this.bearsSpawnedTonight++;
    if (this.bearsSpawnedTonight === 1) {
      this.sounds.howl();
      this.say('Something big moves in the dark — a bear! It does not fear fire.');
    }
  }

  update(dt, input) {
    this.time += dt;
    for (const c of this.world.clouds) {
      c.x += c.v * dt;
      if (c.x > WORLD_W + 120) c.x = -120;
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t -= dt;
      f.y -= 22 * dt;
      if (f.t <= 0) this.floats.splice(i, 1);
    }
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i];
      m.t -= dt;
      if (m.t <= 0) this.messages.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += pt.grav * dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    if (this.mode !== 'playing') return;

    this.clock += dt;
    if (this.clock >= DAY_LEN) {
      this.clock = 0;
      this.day++;
      this.dawnAnnounced = false;
      this.nightAnnounced = false;
      this.score += 100;
      this.sounds.dawn();
      this.say(`Day ${this.day} — you survived the night! +100`);
    }
    if (this.isNight() && !this.nightAnnounced) {
      this.nightAnnounced = true;
      this.sounds.dusk();
      this.say('Night falls — wolves hunt in the dark. Stay near your fire!');
    }

    this.rainTimer -= dt;
    if (this.rainTimer <= 0) {
      this.rain = this.rain > 0 ? 0 : rngRange(this.rng, 8, 20);
      this.rainTimer = this.rain > 0 ? this.rain : rngRange(this.rng, 45, 90);
      if (this.rain > 0) this.say('Rain rolls in over the island.');
    }

    const p = this.player;
    updatePlayer(p, input, dt, this.world);

    p.hunger -= dt * (100 / 240);
    if (p.hunger <= 0) {
      p.hunger = 0;
      p.hp -= dt * 2.2;
      if (rngInt(this.rng, 0, 600) === 0) this.say('You are starving! Eat berries (key 3).');
    } else if (p.hunger > 50 && !this.isNight()) {
      p.hp = clamp(p.hp + dt * 0.8, 0, 100);
    }
    let nearFire = false;
    for (const f of this.fires) {
      f.flick += dt * 9;
      if (dist(p.x, p.y, f.x, f.y) < 150) nearFire = true;
      // Fire embers rise on a fixed beat, so a run stays deterministic.
      if (Math.floor(this.time * 9) !== Math.floor((this.time - dt) * 9)) {
        this.particles.push({
          x: f.x + (Math.sin(f.flick * 1.7) * 10), y: f.y - 14,
          vx: Math.sin(f.flick * 2.3) * 8, vy: -46,
          life: 0.9, maxLife: 0.9,
          color: (Math.floor(f.flick) % 2 === 0) ? '#ffb347' : '#ff7043',
          size: 2.2, grav: -30,
        });
      }
    }
    if (nearFire && this.isNight()) p.hp = clamp(p.hp + dt * 1.5, 0, 100);

    // Crops grow through their stages on game time alone.
    for (const pl of this.plots) {
      if (pl.stage >= 1 && pl.stage < 4) {
        pl.t += dt;
        if (pl.t >= PLOT_GROW_TIME) {
          pl.stage++;
          pl.t = 0;
          this.burst(pl.x, pl.y - 8, 5, ['#81c784', '#aed581'], 40, 0.6, 2, 30);
        }
      }
    }

    if (input.gather) this.gather();
    if (input.swing) this.swingAxe();
    if (input.craftFire) this.craftFire();
    if (input.craftShelter) this.craftShelter();
    if (input.forge) this.forgeAxe();
    if (input.upgradeShelter) this.upgradeShelter();
    if (input.till) this.tillPlot();
    if (input.eat) this.eatBerries();
    if (input.torch) this.craftTorch();
    if (input.sleep) this.sleep();

    // V5: a lit torch burns down on game time, then gutters out; the next
    // torch in hand lights itself.
    if (torchLit(p)) {
      p.torchTimer -= dt;
      if (p.torchTimer <= 0) {
        p.torches--;
        if (p.torches > 0) {
          p.torchTimer = TORCH_BURN;
          this.say('Your torch gutters out — the next one catches light.');
        } else {
          p.torchTimer = 0;
          this.say('Your torch burns out. The dark feels closer now.');
        }
      }
    }

    this.spawnWolves();
    this.spawnBears();
    const night = this.isNight();
    for (const w of this.wolves) updateWolf(w, p, this.fires, this.shelters, dt, this.world, night);
    for (const w of this.wolves) {
      if (wolfBite(w, p)) {
        this.sounds.hurt();
        this.float(p.x, p.y - 30, '-8 HP', '#ff5a5a');
      }
    }
    for (const b of this.bears) updateBear(b, p, dt, this.world);
    for (const b of this.bears) {
      if (bearBite(b, p)) {
        this.sounds.hurt();
        this.float(p.x, p.y - 30, '-16 HP', '#ff5a5a');
        this.say('The bear swipes you — get clear or drive it off!');
      }
    }
    if (p.hp <= 0) {
      p.hp = 0;
      this.gameOver();
    }
  }
}
