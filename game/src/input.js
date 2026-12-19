// Keyboard, mouse-drag and touch input, normalised to one control object the
// physics step consumes. ArrowUp pitches the nose down like a real stick;
// the title card says so, and mouse drag pulls the same way.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.drag = null;
    this.touchSteer = { x: 0, y: 0 };
    this.onAction = () => {};
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.onAction(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, y: e.clientY };
      this.onAction('PointerDown');
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.touchSteer.x = Math.max(-1, Math.min(1, (e.clientX - this.drag.x) / 140));
      this.touchSteer.y = Math.max(-1, Math.min(1, (e.clientY - this.drag.y) / 140));
    });
    window.addEventListener('pointerup', () => {
      this.drag = null;
      this.touchSteer.x = 0; this.touchSteer.y = 0;
    });
  }

  read() {
    const k = this.keys;
    const pitchKeys = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
    const rollKeys = (k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0);
    return {
      // Dragging down pulls the stick back: nose up, like the real thing.
      pitch: clampInput(pitchKeys + this.touchSteer.y),
      roll: clampInput(rollKeys - this.touchSteer.x),
      rudder: (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0),
      throttleDelta: (k.has('KeyW') || k.has('ShiftLeft') ? 1 : 0)
        - (k.has('KeyS') || k.has('ControlLeft') ? 1 : 0),
    };
  }
}

function clampInput(v) {
  return Math.max(-1, Math.min(1, v));
}
