/* EXEC-CHART-PATTERNS: the page of a sideways gallery (one file, pictures inside, nothing sent anywhere): a picture, the answer
   buttons (keys 1 to 9), a note, and the text to paste into the chat. sideways_eye.ts and sideways_gallery.ts write it. */
export interface PageItem { id: string; tf: string; /** bars of the box */ n: number; /** the side it broke to, 0 none yet */ d: number; /** the picture, JPEG base64 */ a: string; /** a line under the heading */ note?: string }
/** the answers. F since gallery SE2: on SE1 the user typed "lower TF" under nine accepted boxes */
export const BUTTONS: [string, string][] = [['Y', 'Benar, kotaknya pas'], ['F', 'Benar, tapi Lower TF'], ['A', 'Sideways, tapi kotak mulai terlalu awal'], ['L', 'Sideways, tapi garisnya kurang pas'], ['M', 'Bukan sideways: miring atau melengkung'], ['C', 'Ini Continuation'], ['N', 'Bukan sideways, alasan lain'], ['R', 'Ragu']];
export const TF: Record<string, string> = { '1d': 'harian', '4h': '4 jam', '1h': '1 jam' };
export function page(tag: string, title: string, intro: string, items: PageItem[], buttons = BUTTONS, tail = '', ask = 'Apakah ini sideways channel yang benar?', name = 'Sideways'): string {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Galeri ${name} (${tag})</title>
<style>body{font:14px/1.5 Inter,system-ui,sans-serif;margin:0;background:#fafafa;color:#1a1a1a}main{max-width:760px;margin:0 auto;padding:20px 16px 60px}
h1{font-size:20px;margin:0 0 4px}p{color:#5f5f5f;margin:4px 0 12px}.card{background:#fff;border:1px solid #e6e6e6;border-radius:10px;padding:12px}
img{width:100%;display:block;border-radius:6px;margin-top:8px}.row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.ans{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:8px}
button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #d0d0d0;background:#fff;cursor:pointer;min-height:44px;text-align:left}button.on{background:#1a1a1a;color:#fff;border-color:#1a1a1a}button:disabled{opacity:.4}.grow{flex:1}
textarea{width:100%;box-sizing:border-box;height:90px;margin-top:8px;font:12px ui-monospace,monospace;border:1px solid #d0d0d0;border-radius:8px;padding:8px}.done{background:#eefaf3;border-color:#9ad3b0}
kbd{font:11px ui-monospace,monospace;border:1px solid #ccc;border-radius:4px;padding:0 4px;margin-left:6px}</style></head><body><main>
<h1>${title}</h1><p>${intro}</p>
<div class="card"><div id="hd" style="font-weight:600"></div><div id="sb" style="color:#5f5f5f;font-size:13px"></div><img id="im" alt="gambar pola"><div style="margin-top:10px;font-weight:600">${ask}</div>
<div class="ans">${buttons.map(([v, t], n) => `<button data-v="${v}" class="b">${t}<kbd>${n + 1}</kbd></button>`).join('')}</div>
<input id="nt" aria-label="Catatan" placeholder="Catatan (boleh kosong)" style="width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:10px;border:1px solid #d0d0d0;border-radius:8px;min-height:44px">
<div class="row"><button id="pv">← Sebelumnya</button><span class="grow"></span><button id="nx">Berikutnya →</button></div></div>
<div class="card" id="fin" style="margin-top:14px"><b id="ft"></b><textarea id="ta" readonly aria-label="Jawaban"></textarea><div class="row"><button id="cp">Salin semua jawaban</button><span id="msg" style="align-self:center;color:#5f5f5f"></span></div></div>${tail}
<script>const ITEMS=${JSON.stringify(items)},KEY='cp-sw-${tag}',TAG='${tag}';let A={},N={},i=0;const $=id=>document.getElementById(id),B=[...document.querySelectorAll('.b')];
try{A=JSON.parse(localStorage.getItem(KEY)||'{}');N=JSON.parse(localStorage.getItem(KEY+'-n')||'{}')}catch(e){}
function text(){return TAG+' '+ITEMS.filter(x=>A[x.id]).map(x=>x.id+'='+A[x.id]).join(' ')+ITEMS.filter(x=>N[x.id]).map(x=>'\\n'+x.id+': '+N[x.id]).join('')}
function show(){const it=ITEMS[i];$('hd').textContent=(i+1)+' / '+ITEMS.length+' · '+it.tf+' · '+it.n+' candle · '+(it.d===0?'belum tembus':'tembus ke '+(it.d===1?'atas':'bawah'));$('sb').textContent=it.note||'';$('im').src='data:image/jpeg;base64,'+it.a;for(const b of B)b.classList.toggle('on',A[it.id]===b.dataset.v);
 $('nt').value=N[it.id]||'';$('pv').disabled=i===0;$('nx').disabled=i===ITEMS.length-1;$('ta').value=text();const all=ITEMS.every(x=>A[x.id]);$('fin').classList.toggle('done',all);$('ft').textContent=all?'Selesai. Salin teks ini lalu tempel ke chat:':'Jawaban Anda (terisi sendiri)'}
function ans(v){A[ITEMS[i].id]=v;try{localStorage.setItem(KEY,JSON.stringify(A))}catch(e){}if(i<ITEMS.length-1){i++;show();scrollTo(0,0)}else{show();$('fin').scrollIntoView({behavior:'smooth'})}}
for(const b of B)b.onclick=()=>ans(b.dataset.v);$('pv').onclick=()=>{if(i>0){i--;show()}};$('nx').onclick=()=>{if(i<ITEMS.length-1){i++;show()}};
$('nt').oninput=()=>{const v=$('nt').value.trim();if(v)N[ITEMS[i].id]=v;else delete N[ITEMS[i].id];try{localStorage.setItem(KEY+'-n',JSON.stringify(N))}catch(e){}$('ta').value=text()};
document.addEventListener('keydown',e=>{if(e.target===$('nt'))return;const b=B[Number(e.key)-1];if(b)b.click()});
$('cp').onclick=async()=>{$('ta').focus();$('ta').select();try{await navigator.clipboard.writeText($('ta').value);$('msg').textContent='Tersalin.'}catch(e){$('msg').textContent='Teks sudah terpilih: tekan Ctrl+C / Cmd+C.'}};
const first=ITEMS.findIndex(x=>!A[x.id]);i=first<0?ITEMS.length-1:first;show();</script></main></body></html>`;
}
