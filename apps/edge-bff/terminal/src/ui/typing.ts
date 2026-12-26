/* Whether a key was pressed while the person writes: in a field, a list or an editor (a contenteditable box: the alert's message).
   A shortcut of the page never runs then (check round agents_20261226-all-r1 B2-F1: Alt+T, Alt+H, Alt+R in the alert's message armed a
   drawing or reset the view, and the letter was lost: three handlers asked for the fields alone). tests/data/typing.test.ts
   fails when a key handler asks for the fields without the editor. Pure: no DOM beyond the target it is given. */
export const typingIn = (target: EventTarget | null | undefined): boolean => { const t = target as HTMLElement | null | undefined;
  return !!t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName ?? '') || t.isContentEditable === true) };
