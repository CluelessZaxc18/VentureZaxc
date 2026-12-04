import Phaser from 'phaser';

/** Design resolution: the art is authored for a 960x540 view. */
export const VIEW_W = 960;
export const VIEW_H = 540;

export interface ViewInfo {
  zoom: number;
  /** Visible world size with the 540-unit art height filling the viewport. */
  width: number;
  height: number;
  /** Camera scroll that keeps the 960x540 playfield centred. */
  scrollX: number;
  scrollY: number;
  /** World x/y of the viewport's top-left corner. */
  left: number;
  top: number;
}

/**
 * Full-bleed view instead of letterboxing: the canvas covers the window and the
 * camera zooms so 540 world units always equal the window height. Any extra
 * width the screen has shows more of the same background art; the playfield
 * itself stays 960 wide and centred, so walls, spawns and combat are unchanged.
 *
 * Screens narrower than 16:9 (4:3 tablets) would have to crop that playfield, so
 * they get a centred 16:9 viewport instead: the old letterbox, but done by the
 * camera rather than by shrinking the canvas.
 *
 * Phaser derives the world view from `scroll + width/2 - width/(2 * zoom)`, which
 * is why `scrollX` only depends on the viewport width, not the zoom.
 */
export function fitView(cam: Phaser.Cameras.Scene2D.Camera): ViewInfo {
  const canvasW = Math.max(1, cam.scene.scale.width);
  const canvasH = Math.max(1, cam.scene.scale.height);
  const targetAspect = VIEW_W / VIEW_H;
  const wide = canvasW / canvasH >= targetAspect;

  const vw = canvasW;
  const vh = wide ? canvasH : Math.round(canvasW / targetAspect);
  const vy = Math.round((canvasH - vh) / 2);
  cam.setViewport(0, vy, vw, vh);

  const zoom = Math.max(0.1, vh / VIEW_H);
  cam.setZoom(zoom);

  const scrollX = VIEW_W / 2 - vw / 2;
  const scrollY = VIEW_H / 2 - vh / 2;
  cam.setScroll(scrollX, scrollY);

  const width = vw / zoom;
  const height = vh / zoom;
  return {
    zoom,
    width,
    height,
    scrollX,
    scrollY,
    left: VIEW_W / 2 - width / 2,
    top: VIEW_H / 2 - height / 2,
  };
}
