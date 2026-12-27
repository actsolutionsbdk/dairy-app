// Hides the on-screen keyboard when the person taps outside a text box. Some phones, such as iPhones, don't do
// this by themselves. Buttons, links and lists are left alone: they decide where typing continues.
const KEEP = 'input, textarea, select, label, button, a, [role=option]';

export function hideKeyboardOnOutsideTap() {
  // A scroll ends in pointercancel instead of pointerup, so scrolling keeps the keyboard open.
  window.addEventListener('pointerup', (e) => {
    const box = document.activeElement;
    if (box?.matches('input, textarea') && !e.target.closest?.(KEEP)) box.blur();
  }, true);
}
