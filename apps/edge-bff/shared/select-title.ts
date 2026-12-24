/* A select shows its chosen text cut with "…" where the row has no room for its longest choice (KNOWN SLOP KS-01; two choices that
   differ in their last words then read the same, ERRORS M1025): the pointer or the keyboard on a select gives it the whole
   chosen text as its tooltip. A select that has a tooltip of its own keeps it. Import once per page. */
const put = (e: Event) => {
  const s = (e.target as Element | null)?.closest?.('select') as HTMLSelectElement | null; if (!s || (s.title && s.title !== s.dataset.chosen)) return;
  s.title = s.dataset.chosen = s.selectedOptions[0]?.text.trim() || '';
};
for (const k of ['pointerover', 'focusin', 'change'] as const) document.addEventListener(k, put, { passive: true });
export {};
