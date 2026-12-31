const SVG_NS = 'http://www.w3.org/2000/svg';

export function createSvgIcon(
  doc: Document,
  attrs: Record<string, string>,
  children: Array<{ tag: string; attrs: Record<string, string> }>
): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('xmlns', SVG_NS);
  for (const [k, v] of Object.entries(attrs)) {
    svg.setAttribute(k, v);
  }
  for (const child of children) {
    const el = doc.createElementNS(SVG_NS, child.tag);
    for (const [k, v] of Object.entries(child.attrs)) {
      el.setAttribute(k, v);
    }
    svg.appendChild(el);
  }
  return svg;
}

export function setButtonIcon(btn: HTMLElement, iconEl: Node): void {
  btn.replaceChildren(iconEl);
}
