// Small wrapper over the Fullscreen API (Safari still uses webkit names).
// iPhone Safari has no fullscreen for pages, so callers must handle `fullscreenSupported() === false`.

export const fullscreenSupported = () =>
  Boolean(document.fullscreenEnabled || document.webkitFullscreenEnabled);

export const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);

export async function enterFullscreen() {
  const el = document.documentElement;
  if (el.requestFullscreen) return el.requestFullscreen({ navigationUI: "hide" });
  if (el.webkitRequestFullscreen) return el.webkitRequestFullscreen();
  throw new Error("Full screen is not supported on this browser");
}

export function exitFullscreen() {
  if (!isFullscreen()) return;
  const p = document.exitFullscreen?.() || document.webkitExitFullscreen?.();
  if (p?.catch) p.catch(() => {});
}

export function onFullscreenChange(fn) {
  document.addEventListener("fullscreenchange", fn);
  document.addEventListener("webkitfullscreenchange", fn);
  return () => {
    document.removeEventListener("fullscreenchange", fn);
    document.removeEventListener("webkitfullscreenchange", fn);
  };
}
