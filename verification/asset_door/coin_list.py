"""EXEC-ASSET-DOOR: the list of coins a page shows: name, logo, exchange (the user 2026-12-24: "siapkan ini saja dulu").

  python3 verification/asset_door/coin_list.py LOGO_DIR OUT.csv      (needs Pillow; reads only the two public image hosts)

Names and exchanges come from apps/asset-price-loader/manifest.json.gz, the source of asset_catalog and asset_venue; ids from
loader.asset_ids. The daily check may later move a coin to another exchange at the user's word (UD556 C): asset_venue then holds the
truth, so a page's list is written from the database and this file is the state of its day. Logos: CoinMarketCap's image by coin
id, written to LOGO_DIR as {cmc_id}.png, 128 x 128, padded to a square, never stretched; those of TRADINGVIEW as its SVG. logo_sha256 is the source image's."""
import csv, gzip, hashlib, io, json, pathlib, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

LOADER = pathlib.Path(__file__).resolve().parents[2] / "apps" / "asset-price-loader"
LOGO = "https://s2.coinmarketcap.com/static/img/coins/128x128/{id}.png"
# Coins whose image at CoinMarketCap cannot be recognised (a black square, nearly black): TradingView's (the user 2026-12-24: "Pakai logo
# TradingView"). CMC id -> TradingView's crypto logo.
TRADINGVIEW = {8104: "XTVC1INCH", 33597: "XTVCFARTCOIN"}
TRADINGVIEW_LOGO = "https://s3-symbol-logo.tradingview.com/crypto/{id}--big.svg"
SIZE = 128
# How each exchange writes its own name; one missing here stops the script, so a new exchange is never shown as a raw code.
EXCHANGES = {"BINANCE": "Binance", "BYBIT": "Bybit", "KUCOIN": "KuCoin", "OKX": "OKX", "GATE": "Gate", "KRAKEN": "Kraken", "BITGET": "Bitget",
             "MEXC": "MEXC", "HTX": "HTX", "CRYPTOCOM": "Crypto.com", "COINBASE": "Coinbase"}
COLUMNS = ["rank", "asset_id", "symbol", "name", "exchange", "pair", "exchange_before", "cmc_id", "logo_file", "logo_url", "logo_sha256", "logo_source_size"]


def ids(assets: list[dict]) -> dict[int, str]:
    """loader.asset_ids without the loader's database driver: the highest ranked coin of a ticker keeps it."""
    out, used = {}, set()
    for a in sorted(assets, key=lambda a: a["rank"]):
        name = f"CRYPTO:{a['symbol'].strip().upper()}"
        out[a["cmc_id"]] = name if name not in used else f"{name}.{a['cmc_id']}"
        used.add(out[a["cmc_id"]])
    return out


def square(body: bytes) -> tuple[bytes, str]:
    im = Image.open(io.BytesIO(body))
    size = f"{im.width}x{im.height}"
    im = im.convert("RGBA")
    im.thumbnail((SIZE, SIZE), Image.LANCZOS)
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
    buf = io.BytesIO()
    out.save(buf, "PNG", optimize=True)
    return buf.getvalue(), size


def fetch(url: str) -> bytes:
    for n in range(3):
        try:
            return urllib.request.urlopen(url, timeout=20).read()
        except OSError:
            if n == 2:
                raise
            time.sleep(1 + n)


def main(folder: str, out: str) -> None:
    folder = pathlib.Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    assets = json.load(gzip.open(LOADER / "manifest.json.gz"))["assets"]
    names = ids(assets)
    coins = sorted((a for a in assets if not a["skip"]), key=lambda a: a["rank"])

    def row(a: dict) -> dict:
        pair = {p["role"]: p for p in a["pairs"]}
        svg = TRADINGVIEW.get(a["cmc_id"])
        url = TRADINGVIEW_LOGO.format(id=svg) if svg else LOGO.format(id=a["cmc_id"])
        body = fetch(url)
        image, size = (body, "svg") if svg else square(body)
        file = f"{a['cmc_id']}.{'svg' if svg else 'png'}"
        (folder / file).write_bytes(image)
        return dict(zip(COLUMNS, (a["rank"], names[a["cmc_id"]], a["symbol"], a["name"], EXCHANGES[pair["primary"]["venue"]], pair["primary"]["symbol"],
                                  EXCHANGES[pair["prefix"]["venue"]] if "prefix" in pair else "", a["cmc_id"], file, url, hashlib.sha256(body).hexdigest(), size)))

    with ThreadPoolExecutor(12) as ex:
        rows = list(ex.map(row, coins))
    with open(out, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, COLUMNS, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    print(f"coins {len(rows)}, logos {sum((folder / r['logo_file']).is_file() for r in rows)}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
