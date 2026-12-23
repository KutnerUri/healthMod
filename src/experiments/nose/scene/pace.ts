import type { WebGLRenderer } from 'three';

/** Frames later than this look jerky, in ms. A little more than 60 frames a second. */
const LATE_MS = 20;
const LOWEST = 0.5;
/** Pictures further apart than this are not part of one movement. */
const PAUSE_MS = 100;

/**
 * Keeps movement smooth on graphics cards that cannot keep up. When frames come late, moving pictures
 * are drawn with fewer pixels. As soon as nothing moves, the picture is drawn once more, fully sharp.
 */
export class Pace {
  private readonly full: number;
  /** How dense moving pictures are, from 0.5 to 1. What one movement needed is kept for the next. */
  private density = 1;
  private current = 1;
  private last = -Infinity;
  private recent: number[] = [];
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly renderer: WebGLRenderer, private readonly redraw: () => void) {
    this.full = renderer.getPixelRatio();
  }

  /** Call before drawing a new picture. */
  before(now: number) {
    const gap = now - this.last;
    this.last = now;
    const isMoving = gap < PAUSE_MS;
    if (isMoving) this.watch(gap);
    else this.recent = [];
    this.use(isMoving ? this.density : 1);
    clearTimeout(this.timer);
    if (this.current < 1) this.timer = setTimeout(this.redraw, PAUSE_MS * 1.5);
  }

  private watch(gap: number) {
    this.recent.push(gap);
    if (this.recent.length < 5) return;
    const mean = this.recent.reduce((a, b) => a + b) / this.recent.length;
    if (mean > LATE_MS) this.density = Math.max(LOWEST, this.density * 0.8);
    this.recent = [];
  }

  private use(density: number) {
    if (density === this.current) return;
    this.current = density;
    this.renderer.setPixelRatio(this.full * density);
  }
}
