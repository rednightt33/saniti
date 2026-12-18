# The I68 settings window mockup (EXEC-CHART-PATTERNS T-R1, CP73 A, CP74 A). Usage, from anywhere:
#   python3 verification/pattern_scan/make_mockup_i68_settings.py
# writes verification/pattern_scan/mockup_i68_settings_v2.html (v1 kept as committed) from the built Terminal stylesheet
# (apps/edge-bff/static/terminal-app/assets/style-*.css; cd apps/edge-bff/terminal && npm run build first) and Inter.
import base64, json, pathlib
R = pathlib.Path(__file__).resolve().parents[2]   # the repository root (this file is in verification/pattern_scan/)
css = sorted((R/'apps/edge-bff/static/terminal-app/assets').glob('style-*.css'))[0].read_text()
font = base64.b64encode((R/'apps/edge-bff/static/fonts/inter-latin-wght-normal.woff2').read_bytes()).decode()
NAME = {'bullish_flag':'Bullish Flag','bearish_flag':'Bearish Flag','bullish_pennant':'Bullish Pennant','bearish_pennant':'Bearish Pennant',
 'bullish_tight_flag':'Bullish Tight Flag','bearish_tight_flag':'Bearish Tight Flag','double_bottom':'Double Bottom','double_top':'Double Top',
 'triple_bottom':'Triple Bottom','triple_top':'Triple Top','inverse_head_and_shoulders':'Inverse Head and Shoulders','head_and_shoulders':'Head and Shoulders',
 'ascending_triangle_up':'Ascending Triangle','ascending_triangle_down':'Ascending Triangle','descending_triangle_up':'Descending Triangle',
 'descending_triangle_down':'Descending Triangle','symmetrical_triangle_up':'Symmetrical Triangle','symmetrical_triangle_down':'Symmetrical Triangle',
 'rectangle_up':'Rectangle','rectangle_down':'Rectangle','falling_wedge':'Falling Wedge','rising_wedge':'Rising Wedge','cup_and_handle':'Cup and Handle',
 'inverted_cup_and_handle':'Inverted Cup and Handle','cup_breakout':'Cup Breakout','inverted_cup_breakout':'Inverted Cup Breakout',
 'cup_short_handle':'Cup with Short Handle','inverted_cup_short_handle':'Inverted Cup with Short Handle','rally_base_rally':'Rally-Base-Rally',
 'drop_base_drop':'Drop-Base-Drop','drop_base_rally':'Drop-Base-Rally','rally_base_drop':'Rally-Base-Drop','continuation_up':'Continuation Up',
 'continuation_down':'Continuation Down','resistance_breakout':'Resistance Breakout','support_breakdown':'Support Breakdown'}
FAMS = [('Flag and pennant',[('bullish_flag','bearish_flag'),('bullish_pennant','bearish_pennant'),('bullish_tight_flag','bearish_tight_flag')]),
 ('Continuation',[('continuation_up','continuation_down')]),
 ('Base',[('rally_base_rally','drop_base_drop'),('drop_base_rally','rally_base_drop')]),
 ('Sideways channel',[('resistance_breakout','support_breakdown')]),
 ('Triangle and rectangle',[('ascending_triangle_up','ascending_triangle_down'),('descending_triangle_up','descending_triangle_down'),('symmetrical_triangle_up','symmetrical_triangle_down'),('rectangle_up','rectangle_down'),('falling_wedge','rising_wedge')]),
 ('Reversal',[('double_bottom','double_top'),('triple_bottom','triple_top'),('inverse_head_and_shoulders','head_and_shoulders')]),
 ('Cup',[('cup_and_handle','inverted_cup_and_handle'),('cup_breakout','inverted_cup_breakout'),('cup_short_handle','inverted_cup_short_handle')])]
assert sum(len(p) for _,p in FAMS)*2 == 36 and len(NAME) == 36
INFO = 'Mesin pola EDGE (36 tipe) membaca candle chart ini bar demi bar. Setiap pola ditulis Potential: bentuk dari harga, bukan kepastian. Arahkan kursor ke pola untuk detailnya; klik untuk menandainya. Diuji pada 1D, 4h dan 1h; aktif di semua timeframe.'
X = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>'
def sel(opts, cur, extra=''):
    return '<select class="idlg-in sm"%s>%s</select>' % (extra, ''.join('<option%s>%s</option>' % (' selected' if o == cur else '', o) for o in opts))
def seg(opts, cur, key):
    return '<div class="seg-pill idlg-seg" role="group" data-key="%s">%s</div>' % (key, ''.join('<button type="button" data-v="%s" data-text="%s" aria-pressed="%s"%s>%s</button>' % (o, o, str(o == cur).lower(), ' class="active"' if o == cur else '', o) for o in opts))
def rows(show, with_dir, status=False):
    shows = ['Recent, one per move','Every pattern'] if status else ['Recent, one per move','Active only','Every pattern']
    r = ['<label class="idlg-row"><span title="How many patterns the chart draws">Show</span>%s</label>' % sel(shows, show, ' data-k="show"')]
    if status:
        r.append('<div class="idlg-row"><span title="Which stage a drawn pattern is in: Active = forming, awaiting or in play; Reached = target reached; Failed = invalidated">Status</span>%s</div>' % seg(['All','Active','Reached','Failed'], 'All', 'status'))
    if with_dir:
        r.append('<label class="idlg-row"><span>Direction</span>%s</label>' % sel(['All','Bullish','Bearish'], 'All'))
    r.append('<label class="idlg-row"><span>Textbook only</span><input type="checkbox" class="idlg-cb"></label>')
    r.append('<label class="idlg-row"><span>Detection profile</span>%s</label>' % sel(['Strict','Loose'], 'Strict'))
    return ''.join(r)
def pats():
    h = ['<div class="cp-pats" data-pats>',
         '<div class="cp-head"><span>Patterns <b class="cp-count" data-count>36 of 36</b></span>',
         '<span class="seg-pill idlg-seg cp-quick" role="group" aria-label="Quick choice">%s</span></div>' % ''.join('<button type="button" data-q="%s" data-text="%s"%s>%s</button>' % (q, l, ' class="active"' if q == 'all' else '', l) for q, l in (('all','All'),('up','Bullish'),('dn','Bearish'),('none','None'))),
         '<div class="cp-cols" aria-hidden="true"><span><i class="cp-ar up">&#9650;</i> Bullish</span><span><i class="cp-ar dn">&#9660;</i> Bearish</span></div>']
    for fam, pairs in FAMS:
        h.append('<div class="cp-fam" data-fam><label class="cp-famhd"><input type="checkbox" class="idlg-cb" data-famcb checked><span>%s</span><small data-famn>%d of %d</small></label><div class="cp-grid">' % (fam, len(pairs)*2, len(pairs)*2))
        for up, dn in pairs:
            for k, d in ((up,'up'),(dn,'dn')):
                h.append('<label class="cp-it"><input type="checkbox" class="idlg-cb" data-t="%s" data-d="%s" checked><span>%s</span></label>' % (k, d, NAME[k]))
        h.append('</div></div>')
    h.append('</div>')
    return ''.join(h)
def dialog(title_note, body, full=False, cls=''):
    return f'''<figure class="cell {cls}"><figcaption>{title_note}</figcaption>
<div class="idlg{' full' if full else ''}" role="dialog" aria-label="Chart Patterns settings">
<div class="idlg-head"><h2>Chart Patterns</h2><button class="idlg-x" type="button" aria-label="Close">{X}</button></div>
<p class="idlg-info">{INFO}</p>
<div class="idlg-tabs" role="tablist"><button type="button" role="tab" aria-selected="true">Inputs</button><button type="button" role="tab" aria-selected="false">Style</button></div>
<div class="idlg-body">{body}</div>
<div class="idlg-foot"><button class="idlg-btn" type="button">Reset</button><button class="idlg-btn" type="button">Save as preset…</button><span class="sp"></span><button class="idlg-btn" type="button">Cancel</button><button class="idlg-btn pri" type="button">Ok</button></div>
</div></figure>'''
legend = lambda txt: f'<div class="cp-legend"><span class="cp-lg-name" data-legend>{txt}</span><span class="cp-lg-ic" title="Hide">&#128065;</span><span class="cp-lg-ic" title="Settings">&#9881;</span></div>'
html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>EDGE Terminal · Chart Patterns settings · mockup v2</title>
<style>@font-face{{font-family:Inter;font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,{font}) format("woff2")}}</style>
<style>{css}</style>
<style>
body{{margin:0;background:#f4f4f5;font-family:var(--sans);color:var(--text);overflow:auto}}
.page{{padding:24px 28px 40px}}
.page h1{{margin:0 0 4px;font-size:20px;font-weight:600}}
.page .sub{{margin:0 0 18px;font-size:13px;color:var(--text-3);max-width:1100px;line-height:1.5}}
.row3{{display:flex;gap:28px;align-items:flex-start;flex-wrap:wrap}}
.cell{{margin:0}} .cell figcaption{{font-size:12px;font-weight:600;color:var(--text-2);margin:0 0 8px}}
.cell .idlg{{position:relative}}
.idlg.full{{max-height:none!important;height:auto!important}}
.idlg.full .idlg-body{{max-height:none!important;overflow:visible!important;flex:none!important}}
.cell.live select[data-k=show]{{width:auto;min-width:78px;padding-right:30px}}
.cp-pats{{border-top:1px solid var(--border);margin-top:6px;padding:12px 0 4px}}
.cp-head{{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13.5px;font-weight:500;min-height:34px}}
.cp-count{{margin-left:6px;font-size:12px;font-weight:500;color:var(--text-3)}}
.cp-head > span:first-child{{white-space:nowrap}}
.cell .idlg-row .idlg-seg{{width:auto;flex:0 0 auto;grid-auto-columns:auto}}
.cp-quick.idlg-seg{{flex:0 0 auto;grid-auto-columns:auto}}
.cp-quick.idlg-seg button{{padding:0 8px;font-size:12.5px}}

.cp-cols{{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;margin:8px 0 0;font-size:11.5px;font-weight:600;color:var(--text-3)}}
.cp-cols span{{padding-left:26px}}
.cp-ar{{font-style:normal;font-size:9px}} .cp-ar.up{{color:#089981}} .cp-ar.dn{{color:#e5484d}}
.cp-fam{{margin-top:10px}}
.cp-famhd{{display:flex;align-items:center;gap:10px;min-height:30px;font-size:13px;font-weight:600;cursor:pointer}}
.cp-famhd small{{font-size:11.5px;font-weight:500;color:var(--text-3)}}
.cp-grid{{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;padding-left:26px}}
.cp-it{{display:flex;align-items:center;gap:10px;min-height:30px;font-size:13px;line-height:1.25;cursor:pointer}}
.cp-it input,.cp-famhd input{{flex:none}}
.cp-legend{{display:flex;align-items:center;gap:10px;margin-top:14px;padding:6px 10px;width:max-content;background:var(--surface);border-radius:8px;font-size:13px;color:var(--text-2)}}
.cp-lg-ic{{font-size:13px;color:var(--text-3)}}
.notes{{margin-top:22px;max-width:1100px;font-size:13px;line-height:1.55;color:var(--text-2)}}
.notes b{{color:var(--text)}} .notes li{{margin:3px 0}}
.tag{{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:#fff4e5;color:#8a5300;font-size:11px;font-weight:600}}
</style></head><body><div class="page">
<h1>Terminal · Chart Patterns (I68) · settings window · mockup v2</h1>
<p class="sub">Contoh tampilan, bukan data pasar. Kiri: jendela sekarang. Tengah: usulan (daftar pola menggulir di dalam jendela, seperti jendela setting Terminal lain). Kanan: usulan yang sama dibuka penuh supaya seluruh 36 pilihan terlihat untuk ditinjau. Centang dan tombol cepat di mockup bisa dicoba.</p>
<div class="row3">
{dialog('SEKARANG', rows('Recent, one per move', True))}
<div>{dialog('USULAN (T-R1, CP73 A; Show bawaan "Every pattern", CP74 A)', rows('Every pattern', False, True) + pats(), cls='live')}
{legend('Chart Patterns (Every pattern, 36 of 36, Strict)')}</div>
{dialog('USULAN, DAFTAR PENUH (untuk ditinjau)', rows('Every pattern', False, True) + pats(), full=True, cls='live')}
</div>
<div class="notes"><ul>
<li><b>Patterns</b>: 18 bentuk mesin, arah naik dan turun sebagai kotak terpisah (36 tipe), dikelompokkan per keluarga seperti heatmap Pattern Scan. Semua tercentang secara bawaan; pilihan tersimpan bersama setting indikator (juga di preset).</li>
<li><b>Centang keluarga</b> (mis. "Reversal") menyalakan atau mematikan semua tipe di keluarga itu; setengah tercentang bila sebagian.</li>
<li><b>All · Bullish · Bearish · None</b>: pilihan cepat. <span class="tag">usulan</span> Ini menggantikan pilihan <b>Direction</b> yang sekarang, supaya tidak ada dua pengaturan arah yang bisa bertentangan.</li>
<li><b>Legend chart</b> menyebut jumlah tipe yang dipilih (mis. "12 of 36") di tempat arah sekarang.</li>
<li><b>Status</b> (baru, permintaan user 2026-12-18): <b>All · Active · Reached · Failed</b>, untuk memilih pola yang sedang berjalan, yang mencapai target, atau yang gagal, supaya chart tidak terlalu penuh. <span class=\"tag\">usulan</span> \"Active only\" pindah dari Show ke sini, jadi Show tinggal berapa banyak (Recent, one per move atau Every pattern) dan Status memilih tahapnya. Legend menyebut status yang dipilih (mis. \"Every pattern, Reached, 36 of 36\").</li>\n<li>Show bawaan menjadi <b>Every pattern</b> (CP74 A); lebar pilihannya mengikuti teks terpanjang supaya tidak terpotong seperti sekarang ("Recent" di kiri).</li>
</ul></div>
</div>
<script>
document.querySelectorAll('.cell.live').forEach(function(cell){{
  var box=cell.querySelector('[data-pats]'), legendEl=cell.parentElement.querySelector('[data-legend]');
  function sync(){{
    var all=box.querySelectorAll('input[data-t]'), on=[].filter.call(all,function(c){{return c.checked}}).length;
    box.querySelector('[data-count]').textContent=on+' of '+all.length;
    box.querySelectorAll('[data-fam]').forEach(function(f){{
      var cs=f.querySelectorAll('input[data-t]'), n=[].filter.call(cs,function(c){{return c.checked}}).length, fc=f.querySelector('[data-famcb]');
      fc.checked=n===cs.length; fc.indeterminate=n>0&&n<cs.length; f.querySelector('[data-famn]').textContent=n+' of '+cs.length;
    }});
    var ups=box.querySelectorAll('input[data-d=up]'), dns=box.querySelectorAll('input[data-d=dn]');
    var u=[].every.call(ups,function(c){{return c.checked}}), d=[].every.call(dns,function(c){{return c.checked}}), u0=[].every.call(ups,function(c){{return !c.checked}}), d0=[].every.call(dns,function(c){{return !c.checked}});
    var q=on===all.length?'all':on===0?'none':(u&&d0?'up':(d&&u0?'dn':''));
    box.querySelectorAll('[data-q]').forEach(function(b){{b.classList.toggle('active',b.dataset.q===q);b.setAttribute('aria-pressed',String(b.dataset.q===q))}});
    var st=cell.querySelector('.idlg-seg[data-key=status] .active'), stv=st?st.dataset.v:'All';
    if(legendEl){{var show=cell.querySelector('[data-k=show]').value; legendEl.textContent='Chart Patterns ('+show+(stv!=='All'?', '+stv:'')+', '+on+' of '+all.length+', Strict)'}}
  }}
  box.addEventListener('change',function(e){{
    var t=e.target; if(t.hasAttribute('data-famcb')) t.closest('[data-fam]').querySelectorAll('input[data-t]').forEach(function(c){{c.checked=t.checked}});
    sync();
  }});
  box.querySelectorAll('[data-q]').forEach(function(b){{b.onclick=function(){{
    box.querySelectorAll('input[data-t]').forEach(function(c){{c.checked=b.dataset.q==='all'||(b.dataset.q===c.dataset.d)}}); sync();
  }}}});
  cell.querySelector('[data-k=show]').addEventListener('change',sync);
  cell.querySelectorAll('.idlg-seg[data-key=status] button').forEach(function(b){{b.onclick=function(){{
    b.parentNode.querySelectorAll('button').forEach(function(x){{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))}}); sync();
  }}}});
  sync();
}});
</script></body></html>'''
out = R/'verification/pattern_scan/mockup_i68_settings_v2.html'
out.write_text(html)
print(out, len(html))
