"""Writes the two mockups as single HTML files: python3 verification/paywall/src/build.py <folder with main's assets> <ANTM's figures, a JSON file> <folder to write to>
ANTM's figures are real market data: they and the file written from them stay outside Git.
The folder holds .claude/skills/edge-design-system/assets and apps/edge-bff/static as in the repository."""
import base64, json, pathlib, subprocess, sys
VERSION = {'free': 'v5'}   # the user 2027-01-02: a file that is sent again gets a new name; raise it, keep the older files
here = pathlib.Path(__file__).parent; root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else here.parents[2])
ds = root / '.claude/skills/edge-design-system/assets'; static = root / 'apps/edge-bff/static'
font = base64.b64encode((static / 'fonts/inter-latin-wght-normal.woff2').read_bytes()).decode()
css = f"@font-face{{font-family:Inter;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,{font}) format('woff2')}}\n" + (ds / 'spec-v1.2.css').read_text() + (ds / 'edge-canonical.css').read_text()
qr = subprocess.run(['node', '-e', '''const q=require(process.argv[1]);console.log(JSON.stringify([1,2].map(i=>{const c=q(0,'M');c.addData('EDGE MOCKUP '+i+' - this is a sample, not a payment code');c.make();const n=c.getModuleCount();let d='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(c.isDark(y,x))d+=`M${x} ${y}h1v1h-1z`;return{n,d}})))''', str(static / 'qrcode-generator.js')], capture_output=True, text=True, check=True).stdout.strip()
icons = (here / 'icons.json').read_text().strip()
for name, title in (('guest', 'EDGE mockup 1: Guest'), ('free', 'EDGE mockup 2: User free')):
    own = (here / f'{name}.css').read_text() if (here / f'{name}.css').exists() else ''
    js = ((here / 'common.js').read_text() + ((here / 'loaders.js').read_text().replace('__LOADERS__', pathlib.Path(sys.argv[2]).read_text()) + (here / 'flow.js').read_text() if name == 'free' else '') + (here / f'{name}.js').read_text().replace('__FLOW_OPTIONS__', (here / 'opts_flow.js').read_text() + (here / 'opts_loaders.js').read_text())).replace('__ICONS__', icons).replace('__QR__', qr)
    if name not in VERSION: continue
    out = pathlib.Path(sys.argv[3] if len(sys.argv) > 3 else here.parent) / f'mockup_{"1_guest" if name == "guest" else "2_user_free"}_{VERSION[name]}.html'
    out.write_text(f'<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>{title}</title>\n<style>\n{css}{(here / "common.css").read_text()}{own}</style>\n</head>\n<body>\n<div id="app"></div>\n<script>\n{js}</script>\n</body>\n</html>\n')
    print(out.name, out.stat().st_size)
