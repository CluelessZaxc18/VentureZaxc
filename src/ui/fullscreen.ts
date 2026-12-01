// Fullscreen + orientation lock. Both need a user gesture; browsers that refuse
// just reject the promise and we carry on.
export async function requestFullscreenLandscape(): Promise<void> {
  try {
    const de = document.documentElement;
    if (!document.fullscreenElement && de.requestFullscreen) {
      await de.requestFullscreen({ navigationUI: 'hide' });
    }
  } catch {
    /* not allowed */
  }
  try {
    const so = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
    await so?.lock?.('landscape');
  } catch {
    /* not supported */
  }
}
