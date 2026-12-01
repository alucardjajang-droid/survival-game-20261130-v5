// Keyboard and mouse input for Ember Isle.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.up = false;
    this.down = false;
    this.left = false;
    this.right = false;
    this.gather = false;
    this.swing = false;
    this.craftFire = false;
    this.craftShelter = false;
    this.forge = false;
    this.upgradeShelter = false;
    this.till = false;
    this.eat = false;
    this.torch = false;
    this.sleep = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.onConfirm = null;
    this.onPause = null;
    this.onRestart = null;
    this.onAnyKey = null;
    this._bind();
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') this.up = true;
      else if (k === 'arrowdown' || k === 's') this.down = true;
      else if (k === 'arrowleft' || k === 'a') this.left = true;
      else if (k === 'arrowright' || k === 'd') this.right = true;
      else if (k === 'e') { this.gather = true; this.sleep = true; }
      else if (k === '1') this.craftFire = true;
      else if (k === '2') this.craftShelter = true;
      else if (k === '3') this.eat = true;
      else if (k === '4') this.forge = true;
      else if (k === '5') this.upgradeShelter = true;
      else if (k === '6') this.till = true;
      else if (k === '7') this.torch = true;
      else if (k === 'p' || k === 'escape') { if (this.onPause) this.onPause(); }
      else if (k === 'r') { if (this.onRestart) this.onRestart(); }
      else if (k === 'enter' || k === ' ') { if (this.onConfirm) this.onConfirm(); }
      if (this.onAnyKey) this.onAnyKey();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') this.up = false;
      else if (k === 'arrowdown' || k === 's') this.down = false;
      else if (k === 'arrowleft' || k === 'a') this.left = false;
      else if (k === 'arrowright' || k === 'd') this.right = false;
    });
    this.canvas.addEventListener('mousemove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) * (this.canvas.width / r.width);
      this.mouseY = (e.clientY - r.top) * (this.canvas.height / r.height);
    });
    this.canvas.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
      if (e.button === 0) {
        this.gather = true;
        this.swing = true;
      }
      if (this.onAnyKey) this.onAnyKey();
    });
    window.addEventListener('mouseup', () => { this.mouseDown = false; });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // One-frame actions are consumed by the game loop each tick.
  consume() {
    const out = {
      up: this.up, down: this.down, left: this.left, right: this.right,
      gather: this.gather, swing: this.swing,
      craftFire: this.craftFire, craftShelter: this.craftShelter,
      forge: this.forge, upgradeShelter: this.upgradeShelter, till: this.till,
      eat: this.eat, torch: this.torch, sleep: this.sleep,
      mouseX: this.mouseX, mouseY: this.mouseY,
    };
    this.gather = false;
    this.swing = false;
    this.craftFire = false;
    this.craftShelter = false;
    this.forge = false;
    this.upgradeShelter = false;
    this.till = false;
    this.eat = false;
    this.torch = false;
    this.sleep = false;
    return out;
  }
}
