/** A soft light on the gut wherever L cells are awake, made of overlapping round sprites. */
import { CanvasTexture, Color, Group, Sprite, SpriteMaterial } from 'three';
import { GUT_START, gutAt, type Layer, type LayerFrame } from '../../torso';
import { alongOf, awake } from './bits';
import { palette } from './colors';
import { LENGTH, lCells, type Moment } from './sim';

/** Meters along the small intestine, and on into the start of the colon. */
export const SPOTS = Array.from({ length: 110 }, (_, i) => (i / 109) * (LENGTH + 6));

function softDisc() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const pen = canvas.getContext('2d')!;
  const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.45, 'rgba(255,255,255,0.5)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

export function glowLayer(moment: () => Moment, drift: () => number): Layer {
  const map = softDisc();
  const object = new Group();
  const color = new Color(palette().awake);
  const sprites = SPOTS.map(() => {
    // Seen through the organs in front, so that no loop of gut hides it.
    const sprite = new Sprite(new SpriteMaterial({ map, color, transparent: true, depthTest: false, depthWrite: false }));
    sprite.renderOrder = 10;
    object.add(sprite);
    return sprite;
  });
  return {
    id: 'glow', object, moving: true,
    update({ pass, look, shown }: LayerFrame) {
      object.visible = pass === 'whole' && look.skin < 1;
      if (!object.visible) return;
      const now = moment(), t = drift();
      SPOTS.forEach((x, i) => {
        const along = Math.min(alongOf(x), GUT_START[GUT_START.length - 1]);
        const [px, py, pz, r] = gutAt(along);
        const lit = awake(now, x);
        // A slow wave runs down the lit parts, so that they look alive.
        const pulse = 1 + 0.22 * Math.sin(4 * t - i * 0.55);
        const sprite = sprites[i];
        sprite.position.set(px, py, pz);
        sprite.scale.setScalar(r * (2.4 + 2 * lit) * pulse);
        // Where the cells are is faintly marked even while they rest.
        sprite.material.opacity = shown * (0.035 * lCells(x) + 0.42 * lit * (0.45 + 0.55 * lCells(x)) * pulse);
      });
    },
  };
}
