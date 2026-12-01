// Deterministic screenshot states for Ember Isle, driven by ?shot=.
// start: title screen. play: a deep night on day 2 — wolves circling the
// glowing campfire, the player holding a lit torch, a bear closing in and
// the fortified lodge behind. farm: a tended garden, an upgraded axe and
// shelter, and the materials the island hides. end: the game-over screen
// after hard nights, over a bright morning farm.

import { makeWolf, makeBear } from './entities.js';

export function applyShot(game, shot) {
  game.shot = shot;
  if (shot === 'start') {
    game.mode = 'title';
    return;
  }
  if (shot === 'play') {
    game.mode = 'playing';
    game.day = 2;
    game.clock = 76; // early night: moon is up, the HUD says NIGHT, but the
    // fire and torch pools still light the wolves and the bear
    game.rain = 0;
    game.score = 420;
    game.gathered = 26;
    game.kills = 2;
    game.bearsDriven = 0;
    const p = game.player;
    // Clear of the big oak that hid the survivor in the first take: this
    // spot has 166 px to the nearest tree, and the river, the footbridge
    // and the windmill stay in frame with the fire glow.
    p.x = game.world.cx - 120;
    p.y = game.world.cy - 80;
    game.world.trees = game.world.trees.filter(
      (t) => Math.hypot(t.x - p.x, t.y - p.y) > 130,
    );
    p.hp = 78;
    p.hunger = 58;
    p.wood = 12;
    p.stone = 7;
    p.berries = 5;
    p.iron = 2;
    p.flint = 1;
    p.hardwood = 1;
    p.axeTier = 2;
    // V5: a lit torch in hand and a bear closing in from the east.
    p.torches = 1;
    p.torchTimer = 60;
    game.fires.push({ x: p.x + 90, y: p.y + 60, lit: true, flick: 0 });
    game.shelters.push({ x: p.x - 190, y: p.y + 110, tier: 3 });
    game.plots.push({ x: p.x - 40, y: p.y + 140, stage: 3, t: 10 });
    game.plots.push({ x: p.x + 50, y: p.y + 150, stage: 4, t: 0 });
    game.plotsBuilt = 2;
    const w = makeWolf(p.x + 120, p.y - 120, 3);
    w.state = 'hunt';
    game.wolves.push(w);
    const w2 = makeWolf(p.x - 160, p.y + 80, 3);
    w2.state = 'stalk';
    game.wolves.push(w2);
    const w3 = makeWolf(p.x + 80, p.y + 190, 3);
    w3.state = 'hunt';
    game.wolves.push(w3);
    const b = makeBear(p.x + 140, p.y + 40);
    b.state = 'hunt';
    game.bears.push(b);
    game.bearsTonight = 1;
    game.bearsSpawnedTonight = 1;
    game.say('Night 2 — a bear lumbers out of the dark. Your torch holds the wolves off!');
    game.say('Campfire built — wolves keep their distance from its light.');
    return;
  }
  if (shot === 'farm') {
    game.mode = 'playing';
    game.day = 3;
    game.clock = 40; // bright morning: the garden reads clearly
    game.score = 520;
    game.gathered = 48;
    game.kills = 3;
    game.harvests = 2;
    const p = game.player;
    // Just west of camp, so the river peeks in at the left edge and the
    // windmill stands over the garden.
    p.x = game.world.cx - 60;
    p.y = game.world.cy + 20;
    // Clear the one tree that would hide the gardener, so the player (and
    // the Ember Axe) reads in the shot. Shot states already stage the
    // fire, shelter, plots and wolves; this is the same staging.
    game.world.trees = game.world.trees.filter(
      (t) => Math.hypot(t.x - p.x, t.y - p.y) > 130,
    );
    p.hp = 94;
    p.hunger = 78;
    p.wood = 9;
    p.stone = 6;
    p.berries = 7;
    p.iron = 4;
    p.flint = 2;
    p.hardwood = 3;
    p.axeTier = 3;
    p.torches = 1; // a spare torch in the pack for tonight
    game.fires.push({ x: p.x + 90, y: p.y + 50, lit: true, flick: 0 });
    game.shelters.push({ x: p.x - 110, y: p.y + 70, tier: 3 });
    game.plots.push({ x: p.x - 60, y: p.y + 110, stage: 4, t: 0 });
    game.plots.push({ x: p.x + 10, y: p.y + 120, stage: 3, t: 22 });
    game.plots.push({ x: p.x + 80, y: p.y + 110, stage: 2, t: 5 });
    game.plots.push({ x: p.x + 140, y: p.y + 60, stage: 1, t: 30 });
    game.plotsBuilt = 4;
    // Stand beside the ripe plot, axe in hand, facing it — clear of the
    // tree that leans over the bed, so the gardener reads in the shot.
    p.x = 860;
    p.y = 830;
    p.face = -1;
    game.world.trees = game.world.trees.filter(
      (t) => Math.hypot(t.x - p.x, t.y - p.y) > 130,
    );
    game.say('Morning on day 3 — the garden is ripe. Press E to harvest!');
    game.say('Ember Axe forged — it gathers twice as fast and hits twice as hard.');
    return;
  }
  if (shot === 'end') {
    game.mode = 'over';
    game.day = 4;
    game.clock = 30; // bright morning: the farm shows through around the panel
    game.score = 890;
    game.gathered = 61;
    game.kills = 6;
    game.bearsDriven = 1;
    game.harvests = 3;
    game.plotsBuilt = 4;
    const p = game.player;
    // West of camp, so the staged farm sits in the strips of world left
    // visible around the game-over panel (left, right and bottom edges).
    p.x = game.world.cx - 300;
    p.y = game.world.cy + 100;
    p.hp = 0;
    p.hunger = 8;
    p.wood = 4;
    p.stone = 2;
    p.berries = 0;
    p.iron = 1;
    p.flint = 1;
    p.hardwood = 0;
    p.axeTier = 3;
    p.torches = 0;
    game.fires.push({ x: p.x + 540, y: p.y + 100, lit: true, flick: 0 });
    game.shelters.push({ x: p.x + 500, y: p.y - 40, tier: 3 });
    game.plots.push({ x: p.x - 420, y: p.y + 40, stage: 4, t: 0 });
    game.plots.push({ x: p.x - 380, y: p.y + 90, stage: 3, t: 22 });
    game.plots.push({ x: p.x - 300, y: p.y + 30, stage: 2, t: 5 });
    game.wolves.push(makeWolf(p.x + 480, p.y + 140, 3));
    const b = makeBear(p.x - 400, p.y + 160);
    game.bears.push(b);
    return;
  }
  game.mode = 'title';
}
