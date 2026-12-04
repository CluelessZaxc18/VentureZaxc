import Phaser from 'phaser';

interface DebugRendererInfo {
  UNMASKED_RENDERER_WEBGL: number;
}

/**
 * Dev-only FPS/GPU readout, enabled with `?fps`. Not part of the game UI: it exists
 * to tell phone builds apart (120 Hz uncapped vs. real GPU/JS load vs. a software
 * WebGL fallback) before tuning anything.
 */
export function installFpsOverlay(game: Phaser.Game): void {
  const el = document.createElement('div');
  el.id = 'vz-fps';
  el.style.cssText = [
    'position:fixed',
    'top:8px',
    'right:8px',
    'z-index:9999',
    'padding:4px 7px',
    'border-radius:5px',
    'background:rgba(0,0,0,0.72)',
    'color:#9dff9d',
    'font:11px/1.35 ui-monospace,Consolas,monospace',
    'white-space:pre',
    'text-align:right',
    'pointer-events:none',
    'text-shadow:0 1px 2px #000',
  ].join(';');
  document.body.appendChild(el);

  const canvas = game.canvas;
  const gl = (game.renderer as unknown as { gl?: WebGLRenderingContext }).gl;
  const kind = gl ? 'WEBGL' : 'CANVAS';
  let gpu = kind === 'WEBGL' ? 'unknown' : 'n/a';
  if (gl) {
    try {
      const info = gl.getExtension('WEBGL_debug_renderer_info') as DebugRendererInfo | null;
      gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    } catch {
      gpu = 'unavailable';
    }
  }
  if (gpu.length > 46) gpu = gpu.slice(0, 46) + '…';

  const samples: number[] = [];
  const render = (): void => {
    const fps = game.loop.actualFps;
    samples.push(fps);
    if (samples.length > 12) samples.shift();
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
    el.textContent = [
      `${fps.toFixed(1)} fps  (3s ${avg.toFixed(1)})`,
      `${kind} · ${gpu}`,
      `${canvas.width}x${canvas.height} → ${Math.round(canvas.clientWidth)}x${Math.round(canvas.clientHeight)} @${window.devicePixelRatio}x`,
    ].join('\n');
  };

  render();
  window.setInterval(render, 250);
}
