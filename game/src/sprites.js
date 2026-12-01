// Ember Isle sprite loader (V5): the island, the survivor, the wolves and
// the buildings are drawn from 23 original images, rendered fresh for this
// entry in the cozy 3D-flat style of the reference the player sent, each
// isolated on a transparent background. This module loads them from
// game/assets/, measures each one's visible bounds once (so a sprite's
// feet anchor exactly on the ground point it is drawn at), and draws them
// scaled to a target height. Every reference stays inside game/; nothing
// loads over the network. If an image fails to load, drawSprite returns
// false and the caller falls back to a simple code-drawn shape.

const DEFS = {
  'player': { file: 'player.png', h: 64 },
  'wolf': { file: 'wolf.png', h: 56 },
  'bear': { file: 'bear.png', h: 92 }, // V5: bulkier than the wolf, brown
  'torch': { file: 'torch.png', h: 48 }, // V5: campfire flame on a post
  'campfire': { file: 'campfire.png', h: 70 },
  'shelter-lean-to': { file: 'shelter-lean-to.png', h: 90 },
  'shelter-cabin': { file: 'shelter-cabin.png', h: 110 },
  'shelter-lodge': { file: 'shelter-lodge.png', h: 130 },
  'oak-1': { file: 'oak-1.png', h: 150 },
  'oak-2': { file: 'oak-2.png', h: 150 },
  'hardwood-gold': { file: 'hardwood-gold.png', h: 170 },
  'rock-1': { file: 'rock-1.png', h: 60 },
  'rock-2': { file: 'rock-2.png', h: 60 },
  'iron-boulder': { file: 'iron-boulder.png', h: 64 },
  'flint-shard': { file: 'flint-shard.png', h: 40 },
  'grass': { file: 'grass.png', h: 36 },
  'berry-bush': { file: 'berry-bush.png', h: 64 },
  'plot-tilled': { file: 'plot-tilled.png', h: 64 },
  'crop-sprout': { file: 'crop-sprout.png', h: 36 },
  'crop-ripe': { file: 'crop-ripe.png', h: 44 },
  'bridge': { file: 'bridge.png', w: 200 },
  'windmill': { file: 'windmill.png', h: 220 },
  'water-tile': { file: 'water-tile.png', h: 256 },
};

const sprites = {};
let waterImage = null;
let loadingStarted = false;

function measureVisible(img) {
  // Trim transparent padding: find the bounding box of pixels with
  // meaningful alpha, so the sprite's feet sit on its ground point.
  try {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width;
    let y0 = c.height;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        if (data[(y * c.width + x) * 4 + 3] > 10) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  } catch {
    return null;
  }
}

export function loadSprites() {
  if (loadingStarted) return;
  loadingStarted = true;
  const jobs = Object.entries(DEFS).map(([name, def]) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const trim = measureVisible(img)
        || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
      sprites[name] = { img, trim, def };
      if (name === 'water-tile') waterImage = img;
      resolve();
    };
    img.onerror = () => resolve();
    img.src = new URL(`../assets/${def.file}`, import.meta.url).href;
  }));
  Promise.all(jobs).then(() => {
    window.__emberSpritesReady = true;
  });
}

export function spritesReady() {
  return window.__emberSpritesReady === true;
}

// Draw a sprite with its feet at (fx, fy). opts: h (target height),
// w (target width — overrides h), flip (mirror horizontally),
// sway (horizontal offset), rot (rotation around the feet),
// filter (canvas filter while drawing), alpha.
export function drawSprite(ctx, name, fx, fy, opts = {}) {
  const s = sprites[name];
  if (!s) return false;
  const aspect = s.trim.w / s.trim.h;
  let w;
  let h;
  if (opts.w) {
    w = opts.w;
    h = w / aspect;
  } else {
    h = opts.h || s.def.h || 64;
    w = h * aspect;
  }
  ctx.save();
  ctx.translate(fx + (opts.sway || 0), fy);
  if (opts.flip) ctx.scale(-1, 1);
  if (opts.rot) ctx.rotate(opts.rot);
  if (opts.filter) ctx.filter = opts.filter;
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.drawImage(s.img, s.trim.x, s.trim.y, s.trim.w, s.trim.h, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}

// The river's water texture, tiled. Null until the tile has loaded.
export function waterPattern(ctx) {
  if (!waterImage) return null;
  try {
    return ctx.createPattern(waterImage, 'repeat');
  } catch {
    return null;
  }
}
