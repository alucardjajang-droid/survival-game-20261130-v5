// Ember Isle bootstrap: parse ?shot= and ?seed=, run the loop, wire the keys.

import { Game } from './game.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const seed = parseInt(params.get('seed') || '1', 10) || 1;
const shot = params.get('shot');

const game = new Game(seed);
const renderer = new Renderer(canvas);
const input = new Input(canvas);

if (shot) {
  applyShot(game, shot);
  // A shot state is a still: advance the world a touch so flames, clouds
  // and the wolf poses settle, then freeze the frame for the screenshot.
  for (let i = 0; i < 30; i++) game.update(1 / 60, input.consume());
  game.mode = shot === 'start' ? 'title' : shot === 'end' ? 'over' : 'playing';
} else {
  game.mode = 'title';
}

input.onConfirm = () => {
  if (game.mode === 'title') {
    game.sounds.ensure();
    game.start();
  } else if (game.mode === 'over') {
    game.restart();
  }
};
input.onPause = () => game.togglePause();
input.onRestart = () => {
  if (game.mode === 'over' || game.mode === 'paused') game.restart();
};
input.onAnyKey = () => game.sounds.ensure();
canvas.addEventListener('mousedown', () => {
  if (game.mode === 'title') {
    game.sounds.ensure();
    game.start();
  }
});

function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000 || 0.016);
  frame.last = now;
  if (!shot) {
    game.update(dt, input.consume());
  } else if (game.mode === 'playing') {
    // Keep a shot's mid-game frame alive: flames flicker, wolves pace.
    game.update(0, input.consume());
  }
  renderer.draw(game, input);
  requestAnimationFrame(frame);
}

function fit() {
  renderer.resize();
}

window.addEventListener('resize', fit);
fit();
requestAnimationFrame(frame);
