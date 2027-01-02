const WIKILINK_STRIP_REGEX = /\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g;
const WIKILINK_PARSE_REGEX = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

export function stripWikilinks(text: string): string {
  if (typeof text !== 'string' || !text) return '';
  if (!text.includes('[[')) return text;
  return text.replace(WIKILINK_STRIP_REGEX, '$1');
}

export function renderWikilinksToDom(text: string, targetEl: HTMLElement): void {
  targetEl.replaceChildren();
  if (typeof text !== 'string' || !text) return;
  if (!text.includes('[[')) {
    targetEl.appendChild(activeDocument.createTextNode(text));
    return;
  }
  WIKILINK_PARSE_REGEX.lastIndex = 0;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = WIKILINK_PARSE_REGEX.exec(text)) !== null) {
    if (match.index > lastIdx) {
      targetEl.appendChild(activeDocument.createTextNode(text.slice(lastIdx, match.index)));
    }
    const target = match[1].trim();
    const alias = match[2] ? match[2].trim() : target;
    const a = createEl('a');
    a.className = 'internal-link timeline-internal-link';
    a.setAttribute('data-href', target);
    a.setAttribute('href', target);
    a.textContent = alias;
    targetEl.appendChild(a);
    lastIdx = WIKILINK_PARSE_REGEX.lastIndex;
  }

  if (lastIdx < text.length) {
    targetEl.appendChild(activeDocument.createTextNode(text.slice(lastIdx)));
  }
}
