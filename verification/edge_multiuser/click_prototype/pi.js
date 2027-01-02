/* What a press on a closed thing opens: the two designs the user approved and sent (2027-01-02: "pakai yang ini"), verification/paywall/final_1_guest_v11.html and final_2_user_free_v11.html, as they are, each in a frame of its own.
   Behind it the page stays where it is, blurred and dark: one layer over the page (9 px; deploy_prompt_v1.md), for a frame cannot blur what is outside it. The designs tell what the person does with the event `edge-gate`. */
const PI = (d, o) => {
  const h = d.createElement('div'), dark = d.documentElement.classList.contains('dark') || d.documentElement.dataset.theme === 'dark'; h.dataset.box = 1;
  h.innerHTML = `<style>[data-box]{position:fixed;inset:0;z-index:9999;background:rgba(15,17,22,${dark ? .58 : .38});-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px)}[data-box] iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent;color-scheme:normal}@supports not (backdrop-filter:blur(1px)){[data-box]{background:rgba(15,17,22,.62)}}</style><iframe title="${o.who === 'guest' ? 'Create account or sign in' : 'EDGE plans'}"></iframe>`;
  const f = h.querySelector('iframe'); let did = '';
  f.srcdoc = o.html.replace('<head>', () => `<head><script>Object.defineProperty(window,'localStorage',{value:{getItem:()=>'${dark ? 'dark' : 'light'}',setItem(){}}})<\/script>`).replace('</head>', () => '<style>html{background:transparent}body{background:transparent}body:has(#full:not([hidden])){background:var(--bg)}.ov,.dark .ov{background:none;-webkit-backdrop-filter:none;backdrop-filter:none}</style></head>');
  f.addEventListener('load', () => { const w = f.contentWindow; w.focus(); if (w.matchMedia('(min-width:761px)').matches) w.document.querySelector('.dlg input')?.focus({ preventScroll: true });
    w.addEventListener('edge-gate', e => { const { action: a } = e.detail; if (a === 'signin' || a === 'verify') did = 'in'; if (a === 'close') o.close(did) }) });
  (d.querySelector('.app') || d.body).append(h);
};
