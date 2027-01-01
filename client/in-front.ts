// Tells the desk's server when its owner is at this page, so their phone keeps quiet (desk/phone-push.ts): once in 20 seconds while it is used and in front, and at once when they leave it.
// ponytail: a press inside a window page or a browser pane is not heard here; the next one on the desk is.
export function inFront(say: (there: boolean) => void): void {
  let at = 0;
  const here = () => !document.hidden && document.hasFocus();
  const used = () => { if (Date.now() - at > 20000 && here()) { at = Date.now(); say(true); } };
  for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel']) document.addEventListener(t, used, { capture: true, passive: true });
  const left = () => { setTimeout(() => { if (at && !here()) { at = 0; say(false); } }, 0); };   // the focus may only have gone into a frame of this page
  addEventListener('blur', left); document.addEventListener('visibilitychange', left);
}
