import type * as THREE from 'three';

/**
 * The hall without a graphics card (docs/05-design.md 16.5, M24): one full picture at a time, faded in
 * over the last one. The browser draws it in the background and hands it over when it is done, so the
 * page never waits for it: no frozen scroll, no late tap.
 */
export class Film {
  readonly sheets: HTMLCanvasElement[];
  private top = 0;
  private shot: { done: WebGLSync; pixels: WebGLBuffer; width: number; height: number; key: string } | null =
    null;
  /** What the picture on screen shows. */
  shown = '';

  constructor(
    private readonly gl: WebGL2RenderingContext,
    room: HTMLElement,
  ) {
    this.sheets = [0, 1].map(() => {
      const sheet = document.createElement('canvas');
      sheet.className = 'film';
      room.append(sheet);
      return sheet;
    });
  }

  get busy(): boolean {
    return this.shot !== null;
  }

  /** Draws a picture and asks for it back, without waiting. */
  take(renderer: THREE.WebGLRenderer, key: string, draw: () => void): void {
    const { gl } = this;
    const width = renderer.domElement.width;
    const height = renderer.domElement.height;
    const pixels = gl.createBuffer();
    draw();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pixels);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, width * height * 4, gl.STREAM_READ);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (done !== null && pixels !== null) this.shot = { done, pixels, width, height, key };
  }

  /** Puts the picture up once it is there. Says whether it is. */
  develop(calm: boolean): boolean {
    const { gl, shot } = this;
    if (shot === null) return false;
    if (gl.clientWaitSync(shot.done, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
    const { width, height } = shot;
    const row = width * 4;
    const read = new Uint8Array(row * height);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, shot.pixels);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, read);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.forget();

    // The graphics side counts rows from the bottom.
    const image = new ImageData(width, height);
    for (let y = 0; y < height; y++) {
      image.data.set(read.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    }
    const under = this.sheets[this.top]!;
    this.top = 1 - this.top;
    const over = this.sheets[this.top]!;
    if (over.width !== width || over.height !== height) {
      over.width = width;
      over.height = height;
    }
    over.getContext('2d', { alpha: false })?.putImageData(image, 0, 0);
    over.style.zIndex = '1';
    under.style.zIndex = '0';
    if (!calm && this.shown !== '') {
      over.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    }
    this.shown = shot.key;
    return true;
  }

  private forget(): void {
    if (this.shot === null) return;
    this.gl.deleteBuffer(this.shot.pixels);
    this.gl.deleteSync(this.shot.done);
    this.shot = null;
  }

  dispose(): void {
    this.forget();
    for (const sheet of this.sheets) sheet.remove();
  }
}
