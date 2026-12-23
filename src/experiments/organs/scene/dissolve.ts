import {
  ConstantAlphaFactor, CustomBlending, FramebufferTexture, Mesh, OneMinusConstantAlphaFactor, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector2,
  type WebGLRenderer,
} from 'three';
import { smoothstep } from '../anatomy/shape';
import { DISSOLVE_MS } from './transition';

/** A copy of the last picture that is drawn over the new one and fades away. It never leaves the graphics card. */
export class Dissolve {
  private picture?: FramebufferTexture;
  private readonly size = new Vector2();
  private readonly camera = new OrthographicCamera();
  private readonly sheet = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { picture: { value: null } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D picture; varying vec2 at; void main() { gl_FragColor = texture2D(picture, at); }',
    depthTest: false,
    depthWrite: false,
    transparent: true,
    // A true mix of both pictures, also where one of them is clear.
    blending: CustomBlending,
    blendSrc: ConstantAlphaFactor,
    blendDst: OneMinusConstantAlphaFactor,
  }));
  private start?: number;

  constructor(private readonly renderer: WebGLRenderer) {
    this.sheet.frustumCulled = false;
  }

  get active() { return this.start !== undefined; }

  /** Call right after drawing. Keeps what is on screen, which may itself be halfway through a dissolve. */
  begin(now: number) {
    this.renderer.getDrawingBufferSize(this.size);
    const { x: width, y: height } = this.size;
    if (this.picture?.image.width !== width || this.picture.image.height !== height) {
      this.picture?.dispose();
      this.picture = new FramebufferTexture(width, height);
      this.sheet.material.uniforms.picture.value = this.picture;
    }
    this.renderer.copyFramebufferToTexture(this.picture);
    this.start = now;
  }

  /** Call right after drawing the new picture. */
  draw(now: number) {
    if (this.start === undefined) return;
    const t = Math.max(0, (now - this.start) / DISSOLVE_MS);
    if (t >= 1) {
      this.start = undefined;
      return;
    }
    this.sheet.material.blendAlpha = 1 - smoothstep(0, 1, t);
    this.renderer.autoClear = false;
    this.renderer.render(this.sheet, this.camera);
    this.renderer.autoClear = true;
  }
}
