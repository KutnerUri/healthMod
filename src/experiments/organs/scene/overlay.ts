import {
  ConstantAlphaFactor, CustomBlending, FramebufferTexture, Mesh, OneMinusConstantAlphaFactor, OrthographicCamera, PlaneGeometry, ShaderMaterial, Vector2,
  type WebGLRenderer,
} from 'three';

/** Mixes two pictures of the scene, so that a whole body can turn see-through as one thing. */
export class Overlay {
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

  constructor(private readonly renderer: WebGLRenderer) {
    this.sheet.frustumCulled = false;
  }

  /** Keeps a copy of what was just drawn. It never leaves the graphics card. */
  keep() {
    this.renderer.getDrawingBufferSize(this.size);
    const { x: width, y: height } = this.size;
    if (this.picture?.image.width !== width || this.picture.image.height !== height) {
      this.picture?.dispose();
      this.picture = new FramebufferTexture(width, height);
      this.sheet.material.uniforms.picture.value = this.picture;
    }
    this.renderer.copyFramebufferToTexture(this.picture);
  }

  /** Draws the copy over the current picture. */
  draw(opacity: number) {
    this.sheet.material.blendAlpha = opacity;
    this.renderer.autoClear = false;
    this.renderer.render(this.sheet, this.camera);
    this.renderer.autoClear = true;
  }
}
