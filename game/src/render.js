// Canvas drawing for Ember Isle V4: the same warm, cozy dusk-farm look,
// now with the island, the survivor, the wolves and the buildings drawn
// from 21 original rendered sprites in the reference's 3D-flat style, a
// winding river with a footbridge, a windmill, and a soft blur at the top
// and bottom edges of the world. Everything stands in a tilted top-down
// 2.5D view: drawables are sorted by their feet, so the player can walk
// behind a tree and in front of the river. The HUD and the title, pause
// and game-over screens stay parchment-and-wood, drawn by this code.

import { clamp, dist } from './rng.js';
import { WORLD_W, WORLD_H, islandFactor, riverCenterX, RIVER_WIDTH } from './world.js';
import { DAY_LEN, NIGHT_LEN, AXE_TIERS, SHELTER_TIERS, PLOT_GROW_TIME } from './game.js';
import { torchLit } from './entities.js';
import { loadSprites, drawSprite, waterPattern } from './sprites.js';

const AXE_COLORS = ['#b0bec5', '#b0bec5', '#e8eef2', '#ff7043'];
const AXE_GLOW = ['', '', '', 'rgba(255,112,67,0.5)'];

const VIEW_W = 1280;
const VIEW_H = 720;
const FLOWER_COLORS = ['#ff8fb3', '#ffd166', '#c9a7ff', '#ffffff'];

// Parchment-and-wood UI palette, after the reference's cozy panels.
const PARCH = '#f7e9c9';
const PARCH_DARK = '#e8d5a4';
const WOOD = '#8a6b46';
const WOOD_DARK = '#6d4c41';
const INK = '#4a3423';
const AMBER = '#ffb347';

// A pure hash of tile coordinates: deterministic speckles with no RNG state.
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0;
    this.camY = 0;
    // The island is composed on an offscreen canvas the size of the world,
    // then blitted through the camera window. That makes the soft-blur
    // bands at the top and bottom edges cheap: they re-draw the same
    // offscreen image through a blur filter instead of re-rendering.
    this.worldCanvas = document.createElement('canvas');
    this.worldCanvas.width = WORLD_W;
    this.worldCanvas.height = WORLD_H;
    this.worldCtx = this.worldCanvas.getContext('2d');
    this.bandCanvas = document.createElement('canvas');
    this.bandCanvas.width = VIEW_W;
    this.bandCanvas.height = 120;
    loadSprites();
  }

  resize() {
    const wrap = this.canvas.parentElement;
    const scale = Math.min(wrap.clientWidth / VIEW_W, wrap.clientHeight / VIEW_H);
    this.canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
    this.canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
  }

  draw(game, input) {
    const ctx = this.ctx;
    const g = game;
    const p = g.player;
    this.camX = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    this.camY = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
    // Compose the whole island in world coordinates on the offscreen
    // canvas, then copy the camera window to the screen.
    const w = this.worldCtx;
    w.clearRect(0, 0, WORLD_W, WORLD_H);
    this.drawGround(w, g);
    this.drawDrawables(w, g);
    this.drawFloats(w, g);
    this.drawParticles(w, g);
    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.drawImage(this.worldCanvas, this.camX, this.camY, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
    // Soft blur at the top and bottom edges of the world, like the
    // reference: the world fades out of focus there, the HUD stays crisp.
    this.drawBlurBand(ctx, 0, 120);
    this.drawBlurBand(ctx, 600, 120);
    this.drawLight(ctx, g);
    this.drawRain(ctx, g);
    this.drawVignette(ctx);
    this.drawHud(ctx, g);
    if (g.mode === 'title') this.drawTitle(ctx, g);
    if (g.mode === 'paused') this.drawPaused(ctx, g);
    if (g.mode === 'over') this.drawGameOver(ctx, g);
    ctx.restore();
  }

  drawBlurBand(ctx, bandY, bandH) {
    const b = this.bandCanvas;
    if (b.height !== bandH) b.height = bandH;
    const bctx = b.getContext('2d');
    bctx.clearRect(0, 0, VIEW_W, bandH);
    bctx.filter = 'blur(3px)';
    bctx.drawImage(this.worldCanvas, this.camX, this.camY + bandY, VIEW_W, bandH, 0, 0, VIEW_W, bandH);
    bctx.filter = 'none';
    // Feather the blurred copy so it fades into the sharp world at the
    // band's inner edge: opaque at the screen edge, clear inside.
    bctx.globalCompositeOperation = 'destination-in';
    const grad = bctx.createLinearGradient(0, 0, 0, bandH);
    if (bandY === 0) {
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,1)');
    }
    bctx.fillStyle = grad;
    bctx.fillRect(0, 0, VIEW_W, bandH);
    bctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(b, 0, bandY);
  }

  softShadow(ctx, x, y, rx, ry) {
    ctx.fillStyle = 'rgba(20,30,15,0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawGround(ctx, g) {
    const w = g.world;
    // Sea: the offscreen canvas is the whole island, so the sea fills it.
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, '#2a6b7a');
    grad.addColorStop(1, '#17455c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    // Wave arcs lapping the island rim.
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047 + 0.3;
      const px = w.cx + Math.cos(a) * (w.rx + 55);
      const py = w.cy + Math.sin(a) * (w.ry + 42);
      ctx.beginPath();
      ctx.arc(px, py, 18 + i * 3, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    // Warm sand rim, then deep moss-green grass with darker patches.
    ctx.fillStyle = '#e6cf9c';
    ctx.beginPath();
    ctx.ellipse(w.cx, w.cy, w.rx + 26, w.ry + 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6fa055';
    ctx.beginPath();
    ctx.ellipse(w.cx, w.cy, w.rx, w.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5d8f43';
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const x = w.cx + Math.cos(a) * w.rx * 0.86;
      const y = w.cy + Math.sin(a) * w.ry * 0.86;
      ctx.beginPath();
      ctx.ellipse(x, y, 90, 60, a, 0, Math.PI * 2);
      ctx.fill();
    }
    // Deterministic ground speckle: darker and lighter blades and pebbles.
    for (let gx = 80; gx < WORLD_W - 60; gx += 46) {
      for (let gy = 80; gy < WORLD_H - 60; gy += 40) {
        const h = hash2(gx, gy);
        if (h < 0.62) continue;
        if (!this.onGrass(w, gx, gy)) continue;
        ctx.fillStyle = h < 0.82 ? 'rgba(70,120,50,0.5)' : 'rgba(150,190,100,0.45)';
        ctx.beginPath();
        ctx.arc(gx + (h - 0.5) * 20, gy + (hash2(gy, gx) - 0.5) * 16, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // The river: sandy banks first, then the water itself, clipped to the
    // island so it runs into the sea at both ends.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w.cx, w.cy, w.rx + 26, w.ry + 22, 0, 0, Math.PI * 2);
    ctx.clip();
    const riverPts = [];
    for (let y = w.cy - w.ry - 40; y <= w.cy + w.ry + 40; y += 20) {
      riverPts.push([riverCenterX(w.cx, w.rx, w.cy, y), y]);
    }
    const riverPath = () => {
      ctx.beginPath();
      ctx.moveTo(riverPts[0][0], riverPts[0][1]);
      for (const [x, y] of riverPts) ctx.lineTo(x, y);
    };
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#d9c48f';
    ctx.lineWidth = RIVER_WIDTH + 18;
    riverPath();
    ctx.stroke();
    const water = waterPattern(ctx);
    ctx.strokeStyle = water || '#3f8fb5';
    ctx.lineWidth = RIVER_WIDTH;
    riverPath();
    ctx.stroke();
    // Sunlit ripples down the middle of the river.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = w.cy - w.ry + 120 + i * 130;
      const x = riverCenterX(w.cx, w.rx, w.cy, y);
      ctx.beginPath();
      ctx.arc(x, y, 12 + (i % 3) * 4, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.restore();
    // Winding dirt paths, like the trodden tracks of the reference farm.
    for (const path of w.paths) this.drawPath(ctx, w, path);
    // Grass tufts: the rendered grass sprite, flipped by the tuft's lean.
    for (const t of w.tufts) {
      if (!drawSprite(ctx, 'grass', t.x, t.y, { h: 36, flip: t.lean < 0 })) {
        ctx.strokeStyle = '#4e7d35';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(t.x + t.lean * 6, t.y - 9);
        ctx.moveTo(t.x + 4, t.y);
        ctx.lineTo(t.x + 4 + t.lean * 6, t.y - 7);
        ctx.stroke();
      }
    }
    for (const f of w.flowers) {
      ctx.fillStyle = FLOWER_COLORS[f.color];
      ctx.beginPath();
      ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8d0';
      ctx.beginPath();
      ctx.arc(f.x, f.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of w.shells) {
      ctx.fillStyle = ['#ffd9c0', '#ffc4d6', '#fff3c4'][s.tint];
      ctx.beginPath();
      ctx.arc(s.x, s.y, 5, 0, Math.PI);
      ctx.fill();
    }
    // Wave foam lapping the sand: arcs along the beach rim, drifting with
    // the game's own clock so the shore always looks alive.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.sin(g.time * 0.35 + i) * 0.05;
      const pulse = Math.sin(g.time * 0.9 + i * 1.7) * 5;
      const x = w.cx + Math.cos(a) * (w.rx + 8 + pulse);
      const y = w.cy + Math.sin(a) * (w.ry + 6 + pulse * 0.7);
      ctx.beginPath();
      ctx.arc(x, y, 16 + (i % 3) * 5, a - 0.5, a + 0.5);
      ctx.stroke();
    }
    for (const m of w.mushrooms) {
      this.softShadow(ctx, m.x, m.y + 2, 7 * m.size, 3 * m.size);
      ctx.fillStyle = '#fff8e1';
      ctx.fillRect(m.x - 1.5, m.y - 6 * m.size, 3, 7 * m.size);
      ctx.fillStyle = m.tint === 0 ? '#e53935' : '#fb8c00';
      ctx.beginPath();
      ctx.arc(m.x, m.y - 6 * m.size, 6 * m.size, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(m.x - 2 * m.size, m.y - 8 * m.size, 1.2, 0, Math.PI * 2);
      ctx.arc(m.x + 2 * m.size, m.y - 7 * m.size, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of w.starfish) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.fillStyle = s.tint === 0 ? '#ff8a65' : '#ffd54f';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const a2 = a + Math.PI / 5;
        ctx.lineTo(Math.cos(a) * 7, Math.sin(a) * 7);
        ctx.lineTo(Math.cos(a2) * 3, Math.sin(a2) * 3);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const c of w.clouds) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, 70 * c.s, 22 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + 40 * c.s, c.y + 6, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - 42 * c.s, c.y + 8, 40 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  onGrass(w, x, y) {
    const nx = (x - w.cx) / w.rx;
    const ny = (y - w.cy) / w.ry;
    return nx * nx + ny * ny < 0.92;
  }

  drawPath(ctx, w, pts) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(155,122,76,0.85)';
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2;
      const my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(194,161,115,0.9)';
    ctx.lineWidth = 20;
    ctx.stroke();
    // Trodden speckles along the path.
    for (let i = 0; i < pts.length - 1; i++) {
      for (let t = 0; t < 1; t += 0.12) {
        const h = hash2(i * 31 + Math.floor(t * 100), 7);
        const x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t + (h - 0.5) * 18;
        const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t + (hash2(7, i * 31 + Math.floor(t * 100)) - 0.5) * 14;
        ctx.fillStyle = 'rgba(125,98,66,0.55)';
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Every thing that stands on the island — trees, rocks, bushes, material
  // nodes, plots, shelters, fires, wolves, the player, the windmill and
  // the bridge — is drawn in one list sorted by its feet, so things lower
  // on the screen stand in front of things higher up: the player can walk
  // behind a tree and in front of the river.
  drawDrawables(ctx, g) {
    const w = g.world;
    const p = g.player;
    const items = [];
    for (const t of w.trees) {
      items.push({ y: t.y, draw: () => {
        const sway = Math.sin(g.time * 0.8 + t.sway) * 2;
        this.softShadow(ctx, t.x, t.y + 2, 24 * t.size, 7 * t.size);
        const name = t.variant === 1 ? 'oak-2' : 'oak-1';
        if (!drawSprite(ctx, name, t.x, t.y, { h: 150 * t.size, sway, flip: t.variant === 2 })) {
          this.fallbackBlob(ctx, t.x, t.y, 48 * t.size, 60 * t.size, '#2e7d32');
        }
        this.drawHpPips(ctx, t.x, t.y - 150 * t.size - 6, t.hp, 3);
      } });
    }
    for (const r of w.rocks) {
      items.push({ y: r.y, draw: () => {
        this.softShadow(ctx, r.x, r.y + 2, 26 * r.size, 8 * r.size);
        const name = r.shade === 2 ? 'rock-2' : 'rock-1';
        if (!drawSprite(ctx, name, r.x, r.y, { h: 60 * r.size, flip: r.shade === 1 })) {
          this.fallbackBlob(ctx, r.x, r.y, 52 * r.size, 38 * r.size, '#8d99a5');
        }
        this.drawHpPips(ctx, r.x, r.y - 60 * r.size - 6, r.hp, 3);
      } });
    }
    for (const b of w.bushes) {
      items.push({ y: b.y, draw: () => {
        this.softShadow(ctx, b.x, b.y + 2, 24 * b.size, 7 * b.size);
        if (!drawSprite(ctx, 'berry-bush', b.x, b.y, { h: 64 * b.size })) {
          this.fallbackBlob(ctx, b.x, b.y, 48 * b.size, 28 * b.size, '#2f7d32');
        }
      } });
    }
    // Iron veins: rust-veined boulders on the north-west ridge.
    for (const v of w.veins) {
      items.push({ y: v.y, draw: () => {
        this.softShadow(ctx, v.x, v.y + 2, 26 * v.size, 8 * v.size);
        if (!drawSprite(ctx, 'iron-boulder', v.x, v.y, { h: 64 * v.size })) {
          this.fallbackBlob(ctx, v.x, v.y, 52 * v.size, 40 * v.size, '#7e8a94');
        }
        this.drawHpPips(ctx, v.x, v.y - 64 * v.size - 6, v.hp, 3);
        ctx.fillStyle = '#ff8a50';
        ctx.font = 'bold 11px Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('IRON', v.x, v.y + 18);
      } });
    }
    // Flint nodules: pale shards half-buried in the sand.
    for (const f of w.flints) {
      items.push({ y: f.y, draw: () => {
        this.softShadow(ctx, f.x, f.y + 2, 16 * f.size, 5 * f.size);
        if (!drawSprite(ctx, 'flint-shard', f.x, f.y, { h: 40 * f.size })) {
          this.fallbackBlob(ctx, f.x, f.y, 32 * f.size, 20 * f.size, '#eceff1');
        }
        this.drawHpPips(ctx, f.x, f.y - 40 * f.size - 6, f.hp, 2);
        ctx.fillStyle = '#eceff1';
        ctx.font = 'bold 11px Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('FLINT', f.x, f.y + 18);
      } });
    }
    // Ancient hardwood trees: huge dark trunks, golden crowns.
    for (const a of w.ancients) {
      items.push({ y: a.y, draw: () => {
        const sway = Math.sin(g.time * 0.6 + a.sway) * 2;
        this.softShadow(ctx, a.x, a.y + 2, 32 * a.size, 9 * a.size);
        if (!drawSprite(ctx, 'hardwood-gold', a.x, a.y, { h: 170 * a.size, sway })) {
          this.fallbackBlob(ctx, a.x, a.y, 60 * a.size, 80 * a.size, '#ffb300');
        }
        this.drawHpPips(ctx, a.x, a.y - 170 * a.size - 6, a.hp, 3);
        ctx.fillStyle = '#ffd54f';
        ctx.font = 'bold 11px Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('HARDWOOD', a.x, a.y + 18);
      } });
    }
    for (const pl of g.plots) {
      items.push({ y: pl.y, draw: () => this.drawPlot(ctx, g, pl) });
    }
    for (const s of g.shelters) {
      items.push({ y: s.y, draw: () => this.drawShelter(ctx, g, s) });
    }
    for (const f of g.fires) {
      items.push({ y: f.y, draw: () => this.drawFire(ctx, g, f) });
    }
    for (const wlf of g.wolves) {
      items.push({ y: wlf.y, draw: () => this.drawWolfAt(ctx, g, wlf) });
    }
    for (const br of g.bears) {
      items.push({ y: br.y, draw: () => this.drawBearAt(ctx, g, br) });
    }
    items.push({ y: p.y, draw: () => this.drawPlayerAt(ctx, g) });
    // The windmill on its rise, and the footbridge over the river.
    items.push({ y: w.windmill.y, draw: () => {
      this.softShadow(ctx, w.windmill.x, w.windmill.y + 2, 60, 12);
      if (!drawSprite(ctx, 'windmill', w.windmill.x, w.windmill.y, { h: 220 })) {
        this.fallbackBlob(ctx, w.windmill.x, w.windmill.y, 80, 110, '#8d6e63');
      }
    } });
    items.push({ y: w.bridge.y, draw: () => {
      if (!drawSprite(ctx, 'bridge', w.bridge.x, w.bridge.y, { w: 200 })) {
        ctx.fillStyle = '#8d6e63';
        ctx.fillRect(w.bridge.x - 100, w.bridge.y - 12, 200, 24);
      }
    } });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
  }

  // A plain shape when a sprite has not loaded, so the game still reads.
  fallbackBlob(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y - h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlot(ctx, g, pl) {
    // A fenced garden bed, like the reference's tidy plots, with the crop
    // growing on it. Labels sit clear of the sprite: ripe above the crop,
    // plant below the bed.
    this.softShadow(ctx, pl.x, pl.y + 2, 38, 8);
    if (!drawSprite(ctx, 'plot-tilled', pl.x, pl.y, { h: 64 })) {
      this.fallbackBlob(ctx, pl.x, pl.y, 72, 30, '#5d4037');
    }
    if (pl.stage === 1) {
      drawSprite(ctx, 'crop-sprout', pl.x, pl.y - 4, { h: 18 });
    } else if (pl.stage === 2) {
      drawSprite(ctx, 'crop-sprout', pl.x, pl.y - 4, { h: 30 });
    } else if (pl.stage === 3) {
      drawSprite(ctx, 'crop-ripe', pl.x, pl.y - 4, { h: 36 });
    } else if (pl.stage === 4) {
      drawSprite(ctx, 'crop-ripe', pl.x, pl.y - 4, { h: 44 });
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RIPE — press E', pl.x, pl.y - 52);
    } else {
      ctx.fillStyle = '#d7ccc8';
      ctx.font = 'bold 11px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('press E to plant', pl.x, pl.y + 22);
    }
  }

  drawShelter(ctx, g, s) {
    const tier = SHELTER_TIERS[s.tier];
    // An upgraded shelter's safe radius, drawn faintly at night so the
    // player can see the ground the wolves will not enter.
    if (tier.safe > 0 && g.isNight()) {
      ctx.strokeStyle = 'rgba(255,213,79,0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, tier.safe, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const name = s.tier === 1 ? 'shelter-lean-to' : s.tier === 2 ? 'shelter-cabin' : 'shelter-lodge';
    const h = s.tier === 1 ? 90 : s.tier === 2 ? 110 : 130;
    this.softShadow(ctx, s.x, s.y + 2, h * 0.32, 8);
    if (!drawSprite(ctx, name, s.x, s.y, { h })) {
      this.fallbackBlob(ctx, s.x, s.y, h * 0.8, h * 0.7, '#8d6e63');
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${tier.name}  •  Lv${s.tier}`, s.x, s.y + 18);
  }

  drawFire(ctx, g, f) {
    this.softShadow(ctx, f.x, f.y + 2, 24, 7);
    const h = 70 * (1 + Math.sin(f.flick) * 0.03);
    if (!drawSprite(ctx, 'campfire', f.x, f.y, { h })) {
      this.fallbackBlob(ctx, f.x, f.y, 30, 30, '#ff9800');
    }
  }

  drawBearAt(ctx, g, b) {
    // V5: the bear is bulkier and brown — bigger than any wolf, with four
    // health pips, so it reads as the second threat at a glance.
    const flash = b.flash > 0;
    const bob = Math.sin(b.phase) * 1.5;
    this.softShadow(ctx, b.x, b.y + 2, 34, 9);
    if (!drawSprite(ctx, 'bear', b.x, b.y + bob, { h: 92, flip: b.vx < 0, filter: flash ? 'brightness(2.2)' : undefined })) {
      this.fallbackBlob(ctx, b.x, b.y + bob, 70, 44, '#6d4c41');
    }
    ctx.fillStyle = '#2c3e50';
    for (let i = 0; i < b.hp; i++) {
      ctx.fillRect(b.x - 18 + i * 10, b.y - 100 + bob, 8, 3);
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BEAR', b.x, b.y + 18);
  }

  drawWolfAt(ctx, g, w) {
    const flash = w.flash > 0;
    const bob = Math.sin(w.phase) * 2;
    this.softShadow(ctx, w.x, w.y + 2, 20, 6);
    if (!drawSprite(ctx, 'wolf', w.x, w.y + bob, { h: 56, flip: w.vx < 0, filter: flash ? 'brightness(2.2)' : undefined })) {
      this.fallbackBlob(ctx, w.x, w.y + bob, 44, 24, '#5d6d7e');
    }
    // Health pips above the wolf, so a hit reads at once.
    ctx.fillStyle = '#2c3e50';
    for (let i = 0; i < w.hp; i++) {
      ctx.fillRect(w.x - 12 + i * 9, w.y - 66 + bob, 7, 3);
    }
  }

  drawPlayerAt(ctx, g) {
    const p = g.player;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2.5 : Math.sin(g.time * 2) * 1;
    // The Ember Axe glows.
    if (p.axeTier === 3) {
      ctx.fillStyle = AXE_GLOW[3];
      ctx.beginPath();
      ctx.arc(p.x, p.y - 8 + bob, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    this.softShadow(ctx, p.x, p.y + 2, 16, 6);
    const hurt = p.hurtCd > 0 && Math.floor(g.time * 12) % 2 === 0;
    const rot = p.swing > 0 ? (p.face > 0 ? -0.3 : 0.3) * (p.swing / 0.28) : 0;
    if (!drawSprite(ctx, 'player', p.x, p.y + bob, { h: 64, rot, alpha: hurt ? 0.45 : undefined })) {
      this.fallbackBlob(ctx, p.x, p.y + bob, 26, 30, '#2e7d32');
    }
    // V5: a lit torch rides in the player's hand, flame flickering.
    if (torchLit(p)) {
      const flick = Math.sin(g.time * 11) * 2;
      drawSprite(ctx, 'torch', p.x + 22 * p.face, p.y + 2 + flick * 0.3, { h: 44, rot: p.face * 0.12 });
    }
  }


  drawParticles(ctx, g) {
    // Particles live in world coordinates on the offscreen canvas: the
    // camera translate is already applied by the blit, so no subtraction.
    for (const pt of g.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawHpPips(ctx, x, y, hp, max) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x - 13, y - 3, 26, 6);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(x - 12, y - 2, 24 * (hp / max), 4);
  }




  drawFloats(ctx, g) {
    // Floats live in world coordinates on the offscreen canvas: the
    // camera translate is already applied by the blit, so no subtraction.
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.textAlign = 'center';
    for (const f of g.floats) {
      ctx.globalAlpha = clamp(f.t, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  drawLight(ctx, g) {
    const light = g.daylight();
    const night = 1 - light;
    if (night <= 0.02 && g.fires.length === 0 && g.shelters.length === 0) return;
    ctx.save();
    if (night > 0.02) {
      // Dawn glows amber, dusk turns violet, deep night is cold blue.
      const tint = g.clock < 10 ? '80,40,10' : g.isNight() ? '8,12,38' : '30,20,60';
      ctx.fillStyle = `rgba(${tint},${(night * 0.55).toFixed(3)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    for (const f of g.fires) {
      const fx = f.x - this.camX;
      const fy = f.y - this.camY;
      const r = 230 + Math.sin(f.flick) * 14;
      const grad = ctx.createRadialGradient(fx, fy, 10, fx, fy, r);
      grad.addColorStop(0, 'rgba(255,190,80,0.60)');
      grad.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(fx - r, fy - r, r * 2, r * 2);
    }
    // V5: a lit torch carries its own warm pool of light around the player.
    if (torchLit(g.player)) {
      const px = g.player.x - this.camX;
      const py = g.player.y - this.camY;
      const r = 150 + Math.sin(g.time * 9) * 8;
      const grad = ctx.createRadialGradient(px, py, 8, px, py, r);
      grad.addColorStop(0, 'rgba(255,190,80,0.55)');
      grad.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }
    // Warm lamp pools around shelters after dark, wider for better tiers.
    if (night > 0.25) {
      for (const s of g.shelters) {
        const sx = s.x - this.camX;
        const sy = s.y - this.camY;
        const r = 110 + s.tier * 40;
        const grad = ctx.createRadialGradient(sx, sy, 8, sx, sy, r);
        grad.addColorStop(0, 'rgba(255,205,110,0.34)');
        grad.addColorStop(1, 'rgba(255,205,110,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      }
    }
    if (g.isNight()) {
      // A pale moon hangs over the island at night.
      const mx = VIEW_W - 110;
      const my = 150;
      const glow = ctx.createRadialGradient(mx, my, 4, mx, my, 60);
      glow.addColorStop(0, 'rgba(240,244,255,0.5)');
      glow.addColorStop(1, 'rgba(240,244,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(mx - 60, my - 60, 120, 120);
      ctx.fillStyle = '#f4f6ff';
      ctx.beginPath();
      ctx.arc(mx, my, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(180,190,210,0.6)';
      ctx.beginPath();
      ctx.arc(mx - 8, my - 5, 5, 0, Math.PI * 2);
      ctx.arc(mx + 9, my + 8, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawRain(ctx, g) {
    if (g.rain <= 0) return;
    ctx.save();
    ctx.fillStyle = 'rgba(150,180,220,0.05)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let i = 0; i < 110; i++) {
      const speed = 520 + (i % 3) * 90;
      const x = (i * 173 + g.time * 320) % (VIEW_W + 60) - 30;
      const y = (i * 97 + g.time * speed) % (VIEW_H + 60) - 30;
      ctx.strokeStyle = `rgba(185,212,255,${0.35 + (i % 3) * 0.15})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 15 + (i % 3) * 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawVignette(ctx) {
    const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 300, VIEW_W / 2, VIEW_H / 2, 760);
    grad.addColorStop(0, 'rgba(8,18,28,0)');
    grad.addColorStop(1, 'rgba(8,18,28,0.30)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  clockText(g) {
    // A day runs 6:00 AM to midnight across DAY_LEN seconds of game time.
    const mins = 360 + g.clock * 9;
    const h24 = Math.floor(mins / 60) % 24;
    const m = Math.floor(mins % 60);
    const ampm = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }

  bar(ctx, x, y, w, h, frac, color, label) {
    ctx.fillStyle = WOOD_DARK;
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 4);
  }

  hotbarIcon(ctx, kind, cx, cy, p) {
    ctx.save();
    ctx.translate(cx, cy);
    if (kind === 'axe') {
      ctx.strokeStyle = '#8d6e63';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-8, 10);
      ctx.lineTo(8, -6);
      ctx.stroke();
      ctx.fillStyle = AXE_COLORS[p.axeTier];
      ctx.beginPath();
      ctx.moveTo(8, -14);
      ctx.lineTo(18, -6);
      ctx.lineTo(8, 0);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'fire') {
      ctx.fillStyle = '#ff9800';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.quadraticCurveTo(10, -2, 6, 8);
      ctx.quadraticCurveTo(0, 12, -6, 8);
      ctx.quadraticCurveTo(-10, -2, 0, -14);
      ctx.fill();
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.quadraticCurveTo(5, 2, 3, 8);
      ctx.quadraticCurveTo(0, 10, -3, 8);
      ctx.quadraticCurveTo(-5, 2, 0, -6);
      ctx.fill();
    } else if (kind === 'house') {
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(-10, -2, 20, 14);
      ctx.fillStyle = '#795548';
      ctx.beginPath();
      ctx.moveTo(-13, -2);
      ctx.lineTo(0, -14);
      ctx.lineTo(13, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(-3, 4, 6, 8);
    } else if (kind === 'berries') {
      ctx.fillStyle = '#ff5a76';
      ctx.beginPath();
      ctx.arc(-6, 2, 5, 0, Math.PI * 2);
      ctx.arc(6, 2, 5, 0, Math.PI * 2);
      ctx.arc(0, -6, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2e7d32';
      ctx.fillRect(-1, -12, 2, 5);
    } else if (kind === 'forge') {
      ctx.fillStyle = '#78909c';
      ctx.beginPath();
      ctx.moveTo(-12, -8);
      ctx.lineTo(12, -8);
      ctx.lineTo(8, -2);
      ctx.lineTo(4, -2);
      ctx.lineTo(4, 8);
      ctx.lineTo(-4, 8);
      ctx.lineTo(-4, -2);
      ctx.lineTo(-8, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#546e7a';
      ctx.fillRect(-8, 8, 16, 4);
    } else if (kind === 'upgrade') {
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(-10, 0, 20, 12);
      ctx.fillStyle = '#795548';
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(0, -10);
      ctx.lineTo(13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(6, -10);
      ctx.lineTo(2, -10);
      ctx.lineTo(2, -4);
      ctx.lineTo(-2, -4);
      ctx.lineTo(-2, -10);
      ctx.lineTo(-6, -10);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'plot') {
      ctx.strokeStyle = '#2e7d32';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.lineTo(0, -2);
      ctx.stroke();
      ctx.fillStyle = '#66bb6a';
      ctx.beginPath();
      ctx.ellipse(-6, -4, 6, 3.5, -0.5, 0, Math.PI * 2);
      ctx.ellipse(6, -4, 6, 3.5, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(-12, 10, 24, 3);
    } else if (kind === 'torch') {
      // V5: a lit torch — flame over a short post, like the torch sprite.
      ctx.strokeStyle = '#6d4c41';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(0, -2);
      ctx.stroke();
      ctx.fillStyle = '#ff9800';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.quadraticCurveTo(8, -6, 5, 2);
      ctx.quadraticCurveTo(0, 6, -5, 2);
      ctx.quadraticCurveTo(-8, -6, 0, -16);
      ctx.fill();
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.quadraticCurveTo(4, -2, 3, 3);
      ctx.quadraticCurveTo(0, 5, -3, 3);
      ctx.quadraticCurveTo(-4, -2, 0, -8);
      ctx.fill();
    } else if (kind === 'wood') {
      ctx.fillStyle = '#8d6e63';
      ctx.beginPath();
      ctx.arc(-4, 4, 7, 0, Math.PI * 2);
      ctx.arc(6, -2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c98f4e';
      ctx.beginPath();
      ctx.arc(-4, 4, 4.5, 0, Math.PI * 2);
      ctx.arc(6, -2, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#8d99a5';
      ctx.beginPath();
      ctx.ellipse(0, 2, 11, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.ellipse(-3, -1, 4, 2.5, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawHud(ctx, g) {
    const p = g.player;
    ctx.save();
    // Warm dark wood top bar, parchment text.
    ctx.fillStyle = 'rgba(43,32,20,0.78)';
    ctx.fillRect(0, 0, VIEW_W, 64);
    ctx.fillStyle = PARCH;
    ctx.font = 'bold 20px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('EMBER ISLE', 14, 26);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = '#ffd166';
    const phase = g.isNight() ? 'NIGHT — wolves hunt' : 'DAY — gather & build';
    ctx.fillText(`Day ${g.day}  •  ${phase}`, 14, 46);
    const dayFrac = g.clock / DAY_LEN;
    ctx.fillStyle = WOOD_DARK;
    ctx.fillRect(198, 32, 154, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(200, 34, 150, 8);
    ctx.fillStyle = g.isNight() ? '#7c4dff' : '#ffd54f';
    ctx.fillRect(200, 34, 150 * dayFrac, 8);
    ctx.fillStyle = '#fff';
    ctx.font = '11px Verdana, sans-serif';
    ctx.fillText(g.isNight() ? 'night' : 'day', 356, 42);

    this.bar(ctx, 420, 12, 170, 18, p.hp / 100, '#e53935', `HP ${Math.ceil(p.hp)}`);
    this.bar(ctx, 420, 36, 170, 18, p.hunger / 100, '#fb8c00', `Hunger ${Math.ceil(p.hunger)}`);

    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(`Score ${g.score}`, 620, 26);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = '#cfd8dc';
    ctx.fillText(`Wolves driven off: ${g.kills}   Bears: ${g.bearsDriven}   Gathered: ${g.gathered}`, 620, 46);

    // Day + clock panel, top right — parchment, like the reference.
    ctx.fillStyle = PARCH;
    ctx.strokeStyle = WOOD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(1050, 8, 216, 48, 8);
    ctx.fill();
    ctx.stroke();
    if (g.isNight()) {
      ctx.fillStyle = '#eceff1';
      ctx.beginPath();
      ctx.arc(1078, 32, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(160,170,190,0.7)';
      ctx.beginPath();
      ctx.arc(1073, 28, 3, 0, Math.PI * 2);
      ctx.arc(1083, 37, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffb300';
      ctx.beginPath();
      ctx.arc(1078, 32, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffb300';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(1078 + Math.cos(a) * 15, 32 + Math.sin(a) * 15);
        ctx.lineTo(1078 + Math.cos(a) * 19, 32 + Math.sin(a) * 19);
        ctx.stroke();
      }
    }
    ctx.fillStyle = INK;
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Day ${g.day}`, 1102, 28);
    ctx.font = '15px Verdana, sans-serif';
    ctx.fillText(this.clockText(g), 1102, 48);

    // Second strip: found materials, gear tiers and the next upgrade.
    // Shown only while playing, so it never crowds the title or end cards.
    if (g.mode === 'playing' || g.mode === 'paused') {
    ctx.fillStyle = 'rgba(247,233,201,0.95)';
    ctx.fillRect(0, 64, VIEW_W, 24);
    const axe = AXE_TIERS[p.axeTier];
    const shelterTier = g.shelters.length > 0
      ? Math.max(...g.shelters.map((s) => s.tier))
      : 1;
    const shelterName = SHELTER_TIERS[shelterTier].name;
    ctx.fillStyle = '#8a4b1f';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Axe: ${axe.name} (Lv${p.axeTier})   •   Shelter: ${shelterName} (Lv${shelterTier})`, 14, 81);
    const mats = [
      ['Iron', p.iron, '#ff8a50'],
      ['Flint', p.flint, '#eceff1'],
      ['Hardwood', p.hardwood, '#ffd54f'],
      ['Torches', p.torches, '#ffb347'],
    ];
    let mx = 420;
    for (const [label, n, color] of mats) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(mx, 76, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.font = '13px Verdana, sans-serif';
      ctx.fillText(`${label} ${n}`, mx + 9, 81);
      mx += 96;
    }
    const nextAxe = AXE_TIERS[p.axeTier + 1];
    const nextShelter = SHELTER_TIERS[shelterTier + 1];
    let hint = '';
    if (torchLit(p)) hint = `Torch burning — ${Math.ceil(p.torchTimer)}s left, wolves keep off`;
    else if (nextAxe) hint = `Next axe: ${nextAxe.name} (${Object.entries(nextAxe.cost).map(([k, v]) => `${v} ${k}`).join(', ')}) — key 4 at fire`;
    else if (nextShelter) hint = `Next shelter: ${nextShelter.name} (${Object.entries(nextShelter.cost).map(([k, v]) => `${v} ${k}`).join(', ')}) — key 5`;
    else hint = 'Gear fully forged — the isle is yours.';
    ctx.fillStyle = '#6d4c41';
    ctx.font = '13px Verdana, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(hint, VIEW_W - 14, 81);
    ctx.textAlign = 'left';
    }

    // Hotbar: wooden-framed parchment slots with the tools and stores.
    const slots = [
      { kind: 'axe', key: '', sub: `Lv${p.axeTier}` },
      { kind: 'fire', key: '1', sub: '' },
      { kind: 'house', key: '2', sub: '' },
      { kind: 'berries', key: '3', sub: `${p.berries}` },
      { kind: 'forge', key: '4', sub: '' },
      { kind: 'upgrade', key: '5', sub: '' },
      { kind: 'plot', key: '6', sub: '' },
      { kind: 'torch', key: '7', sub: `${p.torches}` },
      { kind: 'wood', key: '', sub: `${p.wood}` },
      { kind: 'stone', key: '', sub: `${p.stone}` },
    ];
    const slotSize = 56;
    const slotGap = 8;
    const barW = slots.length * slotSize + (slots.length - 1) * slotGap;
    const barX = (VIEW_W - barW) / 2;
    const barY = 622;
    for (let i = 0; i < slots.length; i++) {
      const sx = barX + i * (slotSize + slotGap);
      ctx.fillStyle = PARCH;
      ctx.strokeStyle = WOOD;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(sx, barY, slotSize, slotSize, 8);
      ctx.fill();
      ctx.stroke();
      this.hotbarIcon(ctx, slots[i].kind, sx + slotSize / 2, barY + 26, p);
      if (slots[i].key) {
        ctx.fillStyle = '#8a4b1f';
        ctx.font = 'bold 12px Verdana, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(slots[i].key, sx + 6, barY + 14);
      }
      if (slots[i].sub) {
        ctx.fillStyle = INK;
        ctx.font = 'bold 12px Verdana, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(slots[i].sub, sx + slotSize - 5, barY + slotSize - 6);
      }
    }

    ctx.fillStyle = 'rgba(43,32,20,0.78)';
    ctx.fillRect(0, VIEW_H - 26, VIEW_W, 26);
    ctx.fillStyle = '#eceff1';
    ctx.font = '12px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD move  •  E gather / plant / harvest  •  Click near a wolf: swing axe  •  1 campfire  •  2 shelter  •  4 forge axe at fire  •  5 upgrade shelter  •  6 till plot  •  7 light a torch at fire  •  3 eat berries  •  P pause', 12, VIEW_H - 9);

    ctx.textAlign = 'left';
    ctx.font = '14px Verdana, sans-serif';
    let my = 110;
    for (const m of g.messages) {
      ctx.globalAlpha = clamp(m.t, 0, 1);
      ctx.fillStyle = 'rgba(247,233,201,0.92)';
      const wdt = ctx.measureText(m.text).width + 18;
      ctx.fillRect(12, my - 16, wdt, 22);
      ctx.strokeStyle = WOOD;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(12, my - 16, wdt, 22);
      ctx.fillStyle = INK;
      ctx.fillText(m.text, 21, my);
      my += 26;
    }
    ctx.globalAlpha = 1;
    const shelter = g.nearestShelter();
    if (shelter && g.isNight()) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Press E beside your shelter to sleep till dawn', VIEW_W / 2, 606);
    }
    ctx.restore();
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = PARCH;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = WOOD;
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = PARCH_DARK;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
  }

  drawMiniPine(ctx, x, y, s) {
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(x - 2 * s, y - 2 * s, 4 * s, 8 * s);
    ctx.fillStyle = '#1b5e20';
    for (let l = 0; l < 3; l++) {
      const ly = y - 4 * s - l * 7 * s;
      const lw = (13 - l * 3.5) * s;
      ctx.beginPath();
      ctx.moveTo(x, ly - 8 * s);
      ctx.lineTo(x - lw, ly + 4 * s);
      ctx.lineTo(x + lw, ly + 4 * s);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawTitle(ctx, g) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,15,25,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.panel(ctx, 270, 66, 740, 574);
    this.drawMiniPine(ctx, 310, 130, 1.4);
    this.drawMiniPine(ctx, 970, 130, 1.4);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a4b1f';
    ctx.font = 'bold 56px Verdana, sans-serif';
    ctx.fillText('EMBER ISLE', VIEW_W / 2, 148);
    ctx.fillStyle = INK;
    ctx.font = 'bold 22px Verdana, sans-serif';
    ctx.fillText('Survive the Night', VIEW_W / 2, 186);
    ctx.font = '16px Verdana, sans-serif';
    ctx.fillStyle = INK;
    const lines = [
      'You wake alone on a small island. By day, gather wood,',
      'stone and berries. Build a campfire and a shelter.',
      'When night falls the wolves come out — stay in the light,',
      'keep your belly full, and live to see another dawn.',
      '',
      'WASD / arrows — move      E or click — gather, plant, harvest',
      'Click near a wolf — swing your axe',
      '1 — campfire    2 — shelter    3 — eat berries',
      '4 — forge a better axe at a campfire    5 — upgrade shelter',
      '6 — till a garden plot (4 wood), E to plant & harvest',
      '7 — light a torch at a campfire (1 wood, 1 flint): wolves keep off',
      'E beside a shelter at night — sleep till dawn      P — pause',
      '',
      'Seek upgrade materials: iron on the north-west ridge,',
      'flint on the beach, hardwood from golden ancients.',
      'From the second night, bears prowl too — bigger, tougher,',
      'and unafraid of fire. Each night sends one more wolf.',
    ];
    let y = 224;
    for (const line of lines) {
      ctx.fillText(line, VIEW_W / 2, y);
      y += 21;
    }
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 20px Verdana, sans-serif';
    ctx.fillText('Press ENTER or click to begin', VIEW_W / 2, 606);
    ctx.restore();
  }

  drawPaused(ctx, g) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,15,25,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.panel(ctx, 440, 250, 400, 200);
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.font = 'bold 34px Verdana, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, 320);
    ctx.font = '16px Verdana, sans-serif';
    ctx.fillText('Press P to keep surviving', VIEW_W / 2, 360);
    ctx.fillText(`Day ${g.day}  •  Score ${g.score}`, VIEW_W / 2, 392);
    ctx.fillStyle = '#b45309';
    ctx.fillText(`${AXE_TIERS[g.player.axeTier].name}  •  Iron ${g.player.iron}  Flint ${g.player.flint}  Hardwood ${g.player.hardwood}`, VIEW_W / 2, 420);
    ctx.restore();
  }

  drawGameOver(ctx, g) {
    ctx.save();
    ctx.fillStyle = 'rgba(20,5,8,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    this.panel(ctx, 330, 120, 620, 470);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c0392b';
    ctx.font = 'bold 48px Verdana, sans-serif';
    ctx.fillText('THE ISLE CLAIMS YOU', VIEW_W / 2, 200);
    ctx.fillStyle = INK;
    ctx.font = '20px Verdana, sans-serif';
    ctx.fillText(`You survived ${g.day - 1} night${g.day - 1 === 1 ? '' : 's'} on Ember Isle.`, VIEW_W / 2, 252);
    ctx.font = '18px Verdana, sans-serif';
    ctx.fillStyle = INK;
    ctx.fillText(`Final score: ${g.score}`, VIEW_W / 2, 290);
    ctx.fillText(`Wolves: ${g.kills}    •    Bears: ${g.bearsDriven}    •    Gathered: ${g.gathered}`, VIEW_W / 2, 322);
    ctx.fillText(`Wood ${g.player.wood}   Stone ${g.player.stone}   Berries ${g.player.berries}`, VIEW_W / 2, 354);
    const shelterTier = g.shelters.length > 0
      ? Math.max(...g.shelters.map((s) => s.tier))
      : 1;
    ctx.fillStyle = '#b45309';
    ctx.fillText(`Axe: ${AXE_TIERS[g.player.axeTier].name}   •   Shelter: ${SHELTER_TIERS[shelterTier].name}`, VIEW_W / 2, 386);
    ctx.fillStyle = INK;
    ctx.fillText(`Iron ${g.player.iron}   Flint ${g.player.flint}   Hardwood ${g.player.hardwood}   •   Plots tilled: ${g.plotsBuilt}   Harvests: ${g.harvests}`, VIEW_W / 2, 418);
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 20px Verdana, sans-serif';
    ctx.fillText('Press R to try again', VIEW_W / 2, 478);
    ctx.font = '15px Verdana, sans-serif';
    ctx.fillStyle = '#6d4c41';
    ctx.fillText('Gather by day. Forge, build, plant. Eat. Endure the night.', VIEW_W / 2, 512);
    ctx.restore();
  }
}
