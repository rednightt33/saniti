import base64,re,subprocess,os
R='/home/user/saniti/'; A=R+'.claude/skills/edge-design-system/assets/'
rd=lambda p: open(p,encoding='utf8').read()
def ts(p,names):
    js=subprocess.run(['node','--no-warnings','-e',"const m=require('module'),fs=require('fs');process.stdout.write(m.stripTypeScriptTypes(fs.readFileSync(process.argv[1],'utf8')))",p],capture_output=True,text=True,check=True).stdout
    js=re.sub(r'^import .*$','',js,flags=re.M); js=re.sub(r'^export ','',js,flags=re.M)
    return js
sh=''.join('{const __M=(()=>{'+ts(R+'apps/edge-bff/shared/'+f,n)+';return{'+','.join(n)+'}})();Object.assign(globalThis,__M)}\n' for f,n in(('table-fit.ts',['gapSpread','median','fitList','textW']),('table-sort.ts',['sortClick','orderRows','sortMark','sortNote']),('focus-modality.ts',[]),('table-rove.ts',['trackTableRove'])))
font=base64.b64encode(open(R+'apps/edge-bff/static/fonts/inter-latin-wght-normal.woff2','rb').read()).decode()
fe=base64.b64encode(open(R+'apps/edge-bff/static/fonts/inter-latin-ext-wght-normal.woff2','rb').read()).decode()
css="@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,"+font+") format('woff2')}"
body='''<main class="page">
<header class="head"><div class="t"><h1>Screener</h1><p>Pick a ready choice or type your own number; the list updates at once.</p></div>
<div class="actions"><div class="pills"><span class="pill pos"><span class="dot"></span>Prices to Wed 23 Dec</span><span class="pill warn"><span class="dot"></span>Broker data to Tue 15 Dec</span></div>
<button class="btn fopen" type="button"></button><div class="anch"><button class="btn" type="button" id="scrb" aria-haspopup="menu" aria-expanded="false">Screens<svg class="ic" aria-hidden="true"><use href="#i-chev"/></svg></button><div class="pop scr" role="menu" aria-label="Screens" hidden></div></div><button class="btn primary" type="button" id="save">Save screen</button></div></header>
<div class="cols">
<aside class="card fp" aria-label="Filters"><div class="fp-h"><div class="ttl"><span>Filters</span><button class="iconbtn" type="button" id="sheetx" aria-label="Close filters"><svg class="ic" aria-hidden="true"><use href="#i-x"/></svg></button></div><label class="srch"><svg class="ic" aria-hidden="true"><use href="#i-search"/></svg><input class="inp" id="fq" type="text" placeholder="Find a filter, such as RSI" aria-label="Find a filter" autocomplete="off" spellcheck="false"></label></div><div class="fp-b"></div><div class="fp-f"><button class="btn primary block" type="button" id="sheetgo"></button></div></aside>
<section class="card rs" aria-label="Results"><div class="rs-h"><span class="big" id="big" aria-live="polite"></span><div class="lg"><span>Pass</span><div class="seg" id="lg" role="group" aria-label="How filters combine"><button type="button" data-l="all">All</button><button type="button" data-l="any">Any</button><button type="button" data-l="n">At least</button></div><select class="sel sm" id="need" aria-label="At least how many filters" hidden style="width:auto"></select><span class="lgx">filters</span></div><button class="btn ghost sm" type="button" id="clr" data-clear>Clear all</button><label class="srch"><svg class="ic" aria-hidden="true"><use href="#i-search"/></svg><input class="inp" id="tq" type="text" placeholder="Find a stock" aria-label="Find a stock" autocomplete="off" spellcheck="false"></label></div>
<div class="chips"></div><div class="rk" hidden></div><div class="twx"><div class="tw"></div></div><div class="ft"></div></section>
</div></main>
<div class="backdrop" hidden><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="sdt"><div class="dialog-head"><strong id="sdt">Save screen</strong></div><div class="dialog-body"><div class="field"><label for="sn">Name</label><input class="inp" id="sn" type="text" maxlength="60" autocomplete="off"></div></div><div class="dialog-foot"><button class="btn" type="button" id="sno">Cancel</button><button class="btn primary" type="button" id="sok">Save screen</button></div></div></div>
<div class="toast" role="status" hidden></div>'''
html=f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Screener · mockup</title>
<style>{css}</style><style>{rd(A+'spec-v1.2.css')}</style><style>{rd(A+'edge-canonical.css')}</style><style>{rd('page.css')}</style></head><body>
{rd(A+'icons.svg')}
{body}
<script>const D={rd('data.json')};</script><script>{sh}</script><script>{rd('typed.js')}
{rd('app.js')}</script></body></html>'''
open('screener_mockup.html','w',encoding='utf8').write(html); print(len(html)//1024,'KB')
