export function getActiveDocument(): Document {
  if (typeof window === 'undefined') {
    throw new Error('Document unavailable');
  }
  return window.document;
}

export function clearElement(el: HTMLElement): void {
  if (typeof el.empty === 'function') {
    el.empty();
  } else if (typeof el.replaceChildren === 'function') {
    el.replaceChildren();
  } else {
    el.textContent = '';
  }
}
