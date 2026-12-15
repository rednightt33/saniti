/* A field's value refused in place: marked invalid with its message, the message bubble shown only while the field still
   has the focus, so a value read when the user moved on (change fires on Tab or a click elsewhere) never takes the focus
   back (re-check agents_20261215-mcap-r1 R2-N1: a market-cap Min refused on Tab pulled the focus back from the Max, and
   the Max typed next landed in the Min; the builder's and the universe's other number fields did the same). */
export function refuse(el: HTMLInputElement | HTMLSelectElement, message: string) {
  el.setCustomValidity(message);
  if (document.activeElement === el) el.reportValidity();
}
