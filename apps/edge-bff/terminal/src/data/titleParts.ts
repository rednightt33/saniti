/* A legend title in the parts a narrow row gives up in turn (ERRORS M1410): the family (what stands before the name's last
   " · ": "Trade Flow", "Buy VWAP · Rolling"), the indicator's own word with the mark before it (" · Net Ratio"), and its settings
   in brackets (" (5D)"). A name without " · " is its own word. The three together are the title, to the letter. */
export function titleParts(title: string): [string, string, string] {
  const at = title.indexOf(' ('), name = at < 0 ? title : title.slice(0, at), cut = name.lastIndexOf(' · ');
  return [cut < 0 ? '' : name.slice(0, cut), cut < 0 ? name : name.slice(cut), at < 0 ? '' : title.slice(at)];
}
