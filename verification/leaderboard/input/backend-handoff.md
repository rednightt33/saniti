# Leaderboard (Flow · Participants · Nego + Cash) — serah terima ke backend

## Ringkasnya
`EDGE_Leaderboard_flow-participants-nego.html` adalah Leaderboard yang hanya berisi tiga tab: **Flow**, **Participants** dan **Nego + Cash Transaction**. Tab Technical dan Cross-angle dihapus berikut definisi kartunya. Isi dan perilaku ketiga tab sama persis dengan Leaderboard lengkap (tes INT-03).

Satu-satunya pintu data adalah `window.EdgeLeaderboard`. Tanpa konfigurasi apa pun, halaman jalan sebagai preview: data overview asli, ditambah dummy yang diberi tanda. Begitu host memasang **provider**, halaman pindah ke mode backend. Semua angka datang dari backend, dan panel yang datanya belum ada menulis "Waiting for backend data" beserta data yang ditunggu. Halaman tidak pernah diam-diam kembali ke dummy.

## Yang sudah asli vs yang perlu dibuat backend
- **Sudah ada (SX, schema 1):** `overview-series`, `overview-meta`, `overview-day`, dan peta industri. Dari sini saja, panel f1, f4, p1, p3, p4 dan tabel *Group net per stock* sudah jalan untuk Foreign/Domestic.
- **Perlu dibuat (ext, PROPOSED).** Urutan di bawah membuka panel paling banyak per pekerjaan:
  1. `ext.daily.fnet` (foreign net per saham per sesi, 300 sesi) → p2, p5, p6, *Most consistent buying*, persentil sektor p3, tag z di f4, dan jendela Custom f1.
  2. `ext.nonreg.events` (satu baris per crossing Nego/Cash) → seluruh tab Nego + Cash Transaction.
  3. Broker summary per saham, dalam `ext.stocks` dan `ext.concentration`:
     - foreign gross → f2;
     - top 3 broker → f3;
     - jumlah pembeli dan CR3 → f5;
     - institusi vs ritel → f6.
  4. `ext.groups` on demand → grup Chosen dan kelas broker di Participants dan Flow.
  5. `ext.daily.fgross / tb3 / ir` → jendela Custom f2, f3, f6.
- **Tidak perlu untuk file ini:** `ext.bars` dan kolom teknikal (lihat `data-mapping.md`).

Detail tiap field ada di `leaderboard-flow-data-contract.json`, rumusnya di `calculation-spec.md`, dan panel mana memakai data apa di `data-mapping.md`.

## Baru di 1.2 (yang perlu dikirim backend)
- `ext.brokers.type[]` ('foreign' | 'domestic') dan `ext.brokers.cls[]` ('inst' | 'ret' | 'mixed'), urutan sama dengan `ext.brokers.code[]`. Keduanya sudah dibaca kode. Opsional: `ext.brokers.name[]`.
- `ext.index` = `{ "LQ45": [ticker…], … }` untuk kolom Index di filter Universe (PROPOSED).
- Grup broker untuk Participants kini berkunci `inv|brk|||cls` atau `inv|sel||KODEKODE|all` (kode broker digabung tanpa pemisah, mis. `f|sel||YPPD|all`); Top N tidak lagi dipakai, jadi grup `…|top|…` tidak perlu dikirim.

## Cara memasang

```html
<script>
  // dipasang sebelum skrip halaman; tanpa ini halaman jalan sebagai preview
  window.EDGE_LB_CONFIG = {
    timeoutMs: 20000,
    provider: async ({ signal, context, need }) => {
      if (need && need.group) {                       // grup broker yang baru dipilih pengguna
        const r = await fetch(`/api/v1/leaderboard/groups/${encodeURIComponent(need.group)}`, { signal });
        return { ext: { groups: { [need.group]: await r.json() } } };
      }
      const [sx, ext] = await Promise.all([
        fetch('/api/v1/overview/bundle', { signal }).then(r => r.json()),   // opsional; kalau tidak dikirim, SX rekaman yang dipakai
        fetch('/api/v1/leaderboard/flow-ext', { signal }).then(r => r.json()),
      ]);
      return { sx, ext };
    },
  };
</script>
```

Alamat endpoint di atas hanya contoh. Nama sebenarnya keputusan backend.

## API `window.EdgeLeaderboard`

| Fungsi | Guna |
|---|---|
| `setProvider(fn, {timeoutMs})` | Pasang provider async `({signal, context, need}) → {sx?, ext}` |
| `refresh()` | Panggil provider. Tiap panggilan dapat nomor urut, jawaban yang terlambat dibuang, dan request dibatalkan bila melewati timeout |
| `load({sx?, ext})` | Muat data langsung tanpa provider. Hasilnya `{ok, warnings, waiting}` atau `{ok:false, errors}` |
| `validate({sx?, ext})` | Cek kontrak tanpa menggambar |
| `useFixture()` | Kembali ke preview |
| `getContext()` / `setContext(c)` | Tab, sektor, likuiditas, saham terpilih, filter grup (`who`), filter Nego + Cash (`blk`) dan `group` aktif. Konteks dipertahankan saat data dimuat ulang |
| `on(event, fn)` | Event: `status`, `ready`, `error`, `context`, `need` (grup yang diminta). Mengembalikan fungsi untuk melepas listener |
| `status()` | `{state: idle | loading | ready | partial | error | disposed, mode, errors, warnings, waiting}` |
| `dispose()` | Lepas semua listener document/window, hapus jendela yang sedang terbuka, dan kembalikan halaman ke kerangka kosong |

Status juga tampil di pill header: *Preview · dummy where marked*, *Loading backend data…*, *Backend data*, *Backend data · N panel(s) waiting*, atau *Backend data failed*.

## Kalau data salah
`validate` memeriksa:
- panjang array terhadap `series.dates`, `series.flow.dates` dan `day.stocks.i`;
- tipe angka;
- rentang share 0–1;
- ticker yang dikenal;
- board `nego|cash`.

Jika ada yang gagal, halaman menampilkan panel error berisi daftar pesannya, dengan dua tombol: **Retry** (panggil provider lagi) dan **Show preview data**. Kembali ke preview hanya terjadi kalau pengguna memilihnya.

## Ukuran payload
Payload contoh hasil ekspor preview (833 saham × 300 sesi) berukuran sekitar **22 MB tanpa kompresi**:

| Bagian | Ukuran |
|---|---|
| `daily` (4 seri) | 18,8 MB |
| `groups` (1 grup) | 2,5 MB |
| `nonreg` (4.042 event) | 0,7 MB |
| `stocks` | 0,24 MB |

Usulan:
- Kirim `daily.fnet` saja di awal (sekitar 4,7 MB).
- Kirim `fgross`, `tb3` dan `ir` hanya saat pengguna memilih jendela Custom.
- Kompres dengan gzip, dan cache per hari.

## Uji yang bisa diulang backend
Tes di `tests/run_tests.py` butuh Python, Playwright dan Chrome:

```
python3 tests/run_tests.py EDGE_Leaderboard_flow-participants-nego.html [leaderboard-lengkap.html] [--no-sweep]
```

Tes paritas (`PAR-*`) mengekspor angka preview ke format ext (`EdgeLeaderboard._test.exportExt`), lalu memuatnya lewat mode backend. Hasilnya harus sama persis. Backend bisa memakai hasil ekspor itu sebagai contoh payload.

## Yang belum diverifikasi
- Belum ada backend sungguhan. Semua uji mode backend memakai payload hasil ekspor preview atau payload buatan tes.
- Waktu muat payload besar di jaringan nyata belum diukur.
- Nama endpoint, autentikasi dan cache belum ditentukan.
- Keputusan terbuka di `calculation-spec.md` belum dijawab.
