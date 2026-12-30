/** The web addresses in some text, without the punctuation that follows them. */
export function findLinks(text: string): string[] {
  const found = text.match(/\bhttps?:\/\/[^\s<>"']+/gi) ?? []
  return [...new Set(found.map((url) => url.replace(/[.,;:!?)\]]+$/, '')))]
}
