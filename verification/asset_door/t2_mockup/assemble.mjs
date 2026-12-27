/* scenes.json (build_scenes.mjs) -> one HTML file: EDGE's design system around the frozen scenes of the Terminal.
   Run: MOCK_OUT=<folder of scenes.json> [REPO_ROOT=...] node assemble.mjs [name.html] */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = process.env.REPO_ROOT || fileURLToPath(new URL('../../../', import.meta.url)), OUT = process.env.MOCK_OUT;
const DS = join(ROOT, '.claude/skills/edge-design-system/assets/');
const { sheet, scenes } = JSON.parse(readFileSync(join(OUT, 'scenes.json'), 'utf8'));
const inter = sheet.slice(0, sheet.indexOf('\n'));          // the @font-face of Inter (the first line of the sheet)
const enc = v => JSON.stringify(v).replace(/</g, '\\u003c');     // no tag can start inside the data
const DOCS = Object.fromEntries(scenes.map(s => [s.id, s.doc]));

const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>EDGE Terminal · Crypto (mock-up langkah 3)</title>
<style>${inter}</style>
<style>${readFileSync(DS + 'spec-v1.2.css', 'utf8')}</style>
<style>${readFileSync(DS + 'edge-canonical.css', 'utf8')}</style>
<style>
  body{margin:0;background:var(--bg);color:var(--text)}
  .wrap{max-width:1488px;margin:0 auto;padding:var(--s-6,24px) 24px 48px}
  .head{margin-bottom:16px}
  .lead{margin:0 0 20px;max-width:920px;color:var(--text-2);font-size:13px;line-height:1.55}
  .lead b{color:var(--text);font-weight:600}
  .scene{display:none;padding-top:16px}.scene.on{display:block}
  .bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin-bottom:12px;min-height:32px}
  .bar .lab{font-size:12px;color:var(--text-3);margin-right:-8px}
  .bar .grow{flex:1}
  .stage{position:relative;border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--surface)}
  .stage iframe{display:block;width:1440px;height:900px;border:0}
  .cap{margin:8px 2px 0;font-size:12px;color:var(--text-3)}
  .notes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:20px;align-items:start}
  .notes .card{padding:16px 18px}
  .notes h3{margin:0 0 10px;font-size:14px;font-weight:600}
  .notes ul{margin:0;padding-left:18px;font-size:13px;line-height:1.55;color:var(--text-2)}
  .notes li{margin:0 0 6px}.notes li:last-child{margin-bottom:0}
  .notes b{color:var(--text);font-weight:600}
  .notes code{font:500 12px/1 Inter,system-ui,sans-serif;padding:1px 6px;border-radius:6px;background:var(--sel);color:var(--text)}
  .ask{border-color:var(--text)}
  .how{margin-top:28px;padding:16px 18px}
  .how h3{margin:0 0 8px;font-size:14px;font-weight:600}
  .how p{margin:0;font-size:13px;line-height:1.55;color:var(--text-2);max-width:980px}
  @media (max-width:1100px){.notes{grid-template-columns:1fr}}
</style>
</head>
<body>
<div class="wrap">
  <header class="head">
    <div><h1>Terminal untuk crypto</h1><p>Mock-up langkah 3. Belum ada yang dibangun atau dipasang.</p></div>
    <div class="actions">
      <span class="pill warn"><span class="dot"></span>Mock-up · 25 Des 2026</span>
      <span class="pill">Candle Binance sampai 30 Nov 2026</span>
    </div>
  </header>
  <p class="lead">Setiap gambar di bawah adalah <b>halaman Terminal yang sebenarnya</b> (hasil build, dengan candle koin), lalu bagian yang diusulkan ditulis di atasnya; tidak ada yang digambar ulang. <b>Halaman saham tidak berubah</b>: Statistics di kiri, Flow Timeline di bawah, Broker activity di kanan. Teks di dalam gambar berbahasa Inggris seperti di EDGE.</p>

  <div class="tabs" role="tablist" aria-label="Bagian mock-up">
    <button role="tab" aria-selected="true" data-scene="search">1 · Pencarian</button>
    <button role="tab" aria-selected="false" data-scene="coin">2 · Halaman koin</button>
    <button role="tab" aria-selected="false" data-scene="menu">3 · Menu indikator</button>
  </div>

  <section class="scene on" data-scene="search">
    <div class="bar">
      <span class="lab">Pilihan pasar</span>
      <div class="seg" role="group" aria-label="Varian pilihan pasar"><button type="button" class="on" aria-pressed="true" data-variant="A">Varian A · pil</button><button type="button" aria-pressed="false" data-variant="B">Varian B · tab</button></div>
      <span class="lab">Coba</span>
      <button class="btn sm" type="button" data-try='{"market":"Crypto","query":""}'>Dibuka dari halaman koin</button>
      <button class="btn sm" type="button" data-try='{"market":"All","query":"link"}'>Ketik "link" di All</button>
      <button class="btn sm" type="button" data-try='{"market":"All","query":""}'>All</button>
      <span class="grow"></span>
      <button class="btn ghost sm" type="button" data-open="search">Buka ukuran penuh</button>
    </div>
    <div class="stage" data-doc="search"></div>
    <p class="cap">Bisa dicoba langsung di gambar: klik pilihan pasar, ketik di kolom pencarian, nyalakan "Group by sector".</p>
    <div class="notes">
      <div class="card"><h3>Yang berubah dari gambar sebelumnya</h3><ul>
        <li>Balok abu-abu berkolom sama lebar <b>dibuang</b>.</li>
        <li><b>Varian A</b>: pil selebar teksnya, memakai bentuk yang sama dengan tombol "Group by sector" di dialog ini (tinggi, garis tepi dan isi hitam saat terpilih sama).</li>
        <li><b>Varian B</b>: tab teks dengan garis bawah, menempel pada garis di bawah kolom pencarian.</li>
      </ul></div>
      <div class="card"><h3>Cara kerjanya</h3><ul>
        <li>Dibuka dari halaman koin: <code>Crypto</code> langsung terpilih. Dibuka dari halaman saham: <code>All</code>, seperti sekarang.</li>
        <li>Kode yang sama di dua pasar tampil sebagai dua baris; kolom kanan menyebut pasarnya (LINK saham dan LINK koin).</li>
        <li>"Group by sector" hanya tampil di <code>All</code> dan <code>IDX</code>. Koin belum punya kategori (langkah market cap dan kategori).</li>
        <li>Pilihan pasar diturunkan dari pasar yang ada di daftar, jadi kelas aset baru muncul tanpa mengubah halaman.</li>
      </ul></div>
      <div class="card ask"><h3>Yang saya perlukan dari Anda</h3><ul>
        <li>Pilih <b>Varian A</b> atau <b>Varian B</b>. Usulan saya: A, karena satu bahasa dengan tombol di sebelahnya.</li>
      </ul></div>
    </div>
  </section>

  <section class="scene" data-scene="coin">
    <div class="bar">
      <span class="lab">Koin</span>
      <div class="seg" role="group" aria-label="Koin yang ditampilkan"><button type="button" class="on" aria-pressed="true" data-coin="coin_pepe">PEPE (pembanding BTCUSDT)</button><button type="button" aria-pressed="false" data-coin="coin_btc">BTC</button></div>
      <span class="grow"></span>
      <button class="btn ghost sm" type="button" data-open="coin">Buka ukuran penuh</button>
    </div>
    <div class="stage" data-doc="coin_pepe"></div>
    <p class="cap">Panel Statistics bisa digulir di dalam gambar. Pada PEPE panel dibuka pada bagian Relative performance.</p>
    <div class="notes">
      <div class="card"><h3>Koin: cukup Statistics</h3><ul>
        <li><b>Statistics</b> di kiri tetap ada, enam bagiannya sama dengan saham.</li>
        <li><b>Flow Timeline</b> (bawah), <b>Broker activity</b> (kanan) dan tombol <b>Events</b> tidak ada, karena koin tidak punya data broker dan aksi korporasi. Chart memakai seluruh tinggi.</li>
        <li><b>Relative performance</b> membandingkan koin dengan <b>BTCUSDT</b>, bukan IHSG. Angkanya dihitung halaman dari candle PEPE dan BTC.</li>
      </ul></div>
      <div class="card"><h3>Lain-lain (sama dengan gambar sebelumnya)</h3><ul>
        <li>Tanda <code>USDT</code> di samping kode; timeframe <code>30M</code> ditambahkan.</li>
        <li>Baris atas chart: tanggal dan perubahan, tanpa Net dan Cumulative. Volume dalam satuan koin.</li>
        <li>Sumbu harga dilebarkan mengikuti harganya (0.00000359 terbaca utuh).</li>
        <li>Pada chart intraday jam memakai UTC.</li>
      </ul></div>
      <div class="card ask"><h3>Yang saya perlukan dari Anda</h3><ul>
        <li><b>BTC sendiri</b>: bagian Relative performance tidak ditampilkan (BTC terhadap dirinya sendiri). Setuju?</li>
        <li><b>Tombol Alert</b> saya redupkan dan tidak bisa diklik: alert untuk koin belum termasuk rencana. Setuju, atau disembunyikan saja?</li>
      </ul></div>
    </div>
  </section>

  <section class="scene" data-scene="menu">
    <div class="bar">
      <span class="lab">Menu indikator pada halaman koin</span>
      <span class="grow"></span>
      <button class="btn ghost sm" type="button" data-open="menu">Buka ukuran penuh</button>
    </div>
    <div class="stage" data-doc="menu"></div>
    <p class="cap">Kedua daftar bisa digulir di dalam gambar. Arahkan penunjuk ke baris Flow: penunjuk berubah menjadi tanda larangan dan baris tidak menyala.</p>
    <div class="notes">
      <div class="card"><h3>Indikator Flow: terlihat, redup, tidak bisa diklik</h3><ul>
        <li>Ke-49 indikator Flow tetap ada di daftar, dengan warna redup. Baris, tombol <b>Add</b> dan bintangnya tidak bisa diklik.</li>
        <li>Sembilan keluarga Flow di daftar kiri ikut redup dan tidak bisa diklik; hitungannya abu-abu.</li>
        <li>Keterangan <code>IDX stocks only</code> di judul kelompok menjelaskan alasannya.</li>
      </ul></div>
      <div class="card"><h3>Berlaku untuk apa</h3><ul>
        <li>Untuk setiap aset yang <b>tidak punya data broker</b>: crypto sekarang, kelas aset lain nanti. Aturannya dibaca dari data aset, bukan daftar "bila crypto".</li>
        <li><b>Obligasi</b> ikut aturan yang sama. Hari ini obligasi menyembunyikan indikator Flow; nanti menampilkannya redup.</li>
        <li>Indikator Flow yang sudah terpasang saat pindah dari saham ke koin diparkir, dan kembali saat pindah ke saham (aturan yang sudah ada).</li>
      </ul></div>
      <div class="card ask"><h3>Yang saya perlukan dari Anda</h3><ul>
        <li>Tampilan redupnya sudah sesuai?</li>
        <li>Obligasi ikut berubah dari "disembunyikan" menjadi "redup". Setuju?</li>
      </ul></div>
    </div>
  </section>

  <div class="card how">
    <h3>Cara membangunnya sesudah disetujui</h3>
    <p>Halaman koin dimuat dengan cara yang sama seperti Terminal sekarang (satu permintaan pembuka, file harga dari penyimpanan, bagian lama diambil hanya bila diminta), diukur terhadap anggaran kecepatan halaman, dengan geser dan zoom yang halus, dan diperiksa terhadap daftar cacat yang sudah dikenal sebelum dikirim. Sebelum dipasang, hasilnya dibandingkan satu per satu dengan mock-up ini.</p>
  </div>
</div>

<script id="docs" type="application/json">${enc({ docs:DOCS, sheet })}</script>
<script>
(function () {
  var DATA = JSON.parse(document.getElementById('docs').textContent), DOCS = DATA.docs, SHEET = DATA.sheet;
  var full = function (id) { return DOCS[id].replace('<!--SHEET-->', '<style>' + SHEET + '</style>') };
  var state = { variant:'A', market:'Crypto', query:'' };
  /* the scene is 1440 x 900, laid out again at the frame's width (zoom): a transform left scraps of scrolled rows above a list's edge */
  function fit(stage) { var f = stage.querySelector('iframe'); if (!f) return; var s = Math.min(1, stage.clientWidth / 1440); f.style.zoom = s; stage.style.height = Math.round(900 * s) + 'px'; try { f.contentWindow.postMessage({ fit:1 }, '*') } catch (e) {} }
  function mount(stage) {
    var id = stage.dataset.doc; if (stage.dataset.shown === id) { fit(stage); return }
    stage.innerHTML = ''; var f = document.createElement('iframe'); f.title = 'Mock-up: ' + id; f.setAttribute('loading', 'eager');
    f.addEventListener('load', function () { if (id === 'search') f.contentWindow.postMessage(state, '*') });
    f.srcdoc = full(id); stage.appendChild(f); stage.dataset.shown = id; fit(stage);
  }
  function show(name) {
    document.querySelectorAll('.tabs [role=tab]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.scene === name) });
    document.querySelectorAll('.scene').forEach(function (s) { var on = s.dataset.scene === name; s.classList.toggle('on', on); if (on) mount(s.querySelector('.stage')) });
  }
  var press = function (group, btn) { group.querySelectorAll('button').forEach(function (b) { var on = b === btn; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) }) };
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    if (t.dataset.scene && t.getAttribute('role') === 'tab') return show(t.dataset.scene);
    var search = document.querySelector('.stage[data-doc="search"] iframe');
    if (t.dataset.variant) { press(t.parentElement, t); state.variant = t.dataset.variant; if (search) search.contentWindow.postMessage({ variant:state.variant }, '*'); return }
    if (t.dataset.try) { var m = JSON.parse(t.dataset.try); state.market = m.market; state.query = m.query; if (search) search.contentWindow.postMessage({ variant:state.variant, market:m.market, query:m.query }, '*'); return }
    if (t.dataset.coin) { press(t.parentElement, t); var st = t.closest('.scene').querySelector('.stage'); st.dataset.doc = t.dataset.coin; mount(st); return }
    if (t.dataset.open) { var id = t.closest('.scene').querySelector('.stage').dataset.doc, w = window.open('', '_blank'); if (w) { w.document.open(); w.document.write(full(id)); w.document.close();
      if (id === 'search') setTimeout(function () { w.postMessage(state, '*') }, 300) } }
  });
  window.addEventListener('resize', function () { document.querySelectorAll('.scene.on .stage').forEach(fit) });
  show('search');
})();
</script>
</body>
</html>`;
const name = process.argv[2] || 'edge-terminal-crypto-mockup.html';
writeFileSync(join(OUT, name), html);
console.log(name, (html.length / 1e6).toFixed(2), 'MB');
