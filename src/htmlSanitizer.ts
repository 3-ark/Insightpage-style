export type HtmlSanitizer = (html: string) => DocumentFragment;

let sanitizer: HtmlSanitizer | undefined;

export function setHtmlSanitizer(value: HtmlSanitizer): void {
  sanitizer = value;
}

export function getHtmlSanitizer(): HtmlSanitizer | undefined {
  return sanitizer;
}
