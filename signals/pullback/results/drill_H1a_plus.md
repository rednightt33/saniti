# Drill H1a+ (2026-12-19)

User 2026-12-19: "Coba H1A+ kita drill down sekarang."

Susunan drill sama dengan drill kedua H1a:
- data latihan: cari sebelum 2025, cek Januari – Juni 2025;
- konstelasi IHSG di 4 timeframe;
- kolom teks terbaca;
- rentang 95% dan tumpang-tindih di setiap aturan dan sepertiga model.

Kode: `verification/research/pullback/drill.py` dan `drill_page.py`. H1a+ = H1a + struktur V2 4 jam turun (`higher_4h:v2_structure == 0`).

## Ringkasan

| | Sinyal | Win rate | Expectancy | Rentang 95% |
|---|---|---|---|---|
| Semua latihan | 191 | 51,8% | +3,25% | +1,30 s/d +5,32 |
| Cari | 115 | 52,2% | +2,97% | +0,66 s/d +5,50 |
| Cek | 76 | 51,3% | +3,68% | +0,37 s/d +7,49 |

Cek di tingkat setup bukan uji bersih, karena syarat "+" dipilih dari seluruh data latihan (lihat SETUP_TEST_METHOD.md).
Dicoba 40.721 kondisi; peta nilai berisi 2.184 baris dan 9.242 kotak.

## Temuan

- **Semua 20 aturan berawal dari syarat yang sama:** "selama kaki pullback, Williams %R 1 jam terendah ≤ −100". Artinya, dalam pullback itu
  ada close di low terendah 14 candle, yaitu jenuh jual penuh.
- **Aturan:** 11 bertahan, 8 kurang sampel, 1 tidak bertahan.
  - 8 aturan yang kurang sampel punya **0 sinyal di bagian cek**. Isinya syarat struktur harga mingguan IHSG yang tidak pernah terjadi di
    paruh pertama 2025, jadi syarat itu berfungsi seperti penanda periode.
  - 11 aturan yang bertahan punya expectancy cek +0,88% s/d +2,38%. **Semuanya di bawah H1a+ sendiri** (+3,68% di cek), dan rentang 95%
    semuanya melewati nol.
- **Model skor:** sepertiga H1a+ di cek +3,96% / +4,12% / +3,00%. Tidak berurutan, jadi model tidak membantu memilah.

## Kesimpulan

Di data latihan, drill H1a+ tidak menemukan syarat tambahan yang lebih baik dari H1a+ sendiri di bagian cek. Satu-satunya pola yang
konsisten adalah **Williams %R 1 jam menyentuh −100 selama kaki pullback**. Pola ini bisa dibawa ke kamus di seluruh data, lalu ke
saringan dan uji 1–4.
