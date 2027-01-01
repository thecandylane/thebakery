// A button that acts on its second press (no confirm()); it goes back after a few seconds, on blur, or when reset() is called.
const CONFIRM_MS = 4000;
export function twice(btn: HTMLElement, ask: string, act: () => void): () => void {
  const was = btn.textContent ?? '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reset = () => {
    clearTimeout(timer); timer = undefined;
    if (btn.dataset.confirm) { btn.removeAttribute('data-confirm'); btn.textContent = was; }
  };
  btn.addEventListener('click', () => {
    if (!btn.dataset.confirm) { btn.setAttribute('data-confirm', '1'); btn.textContent = ask; timer = setTimeout(reset, CONFIRM_MS); return; }
    reset(); act();
  });
  btn.addEventListener('blur', reset);
  return reset;
}
