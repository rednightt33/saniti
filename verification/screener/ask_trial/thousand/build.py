import json,collections
from openpyxl import Workbook
from openpyxl.styles import Font,PatternFill,Alignment
C=json.load(open('codes.json')); SET={'a1':'Broker dan bandar','a2':'Asing, sektor, pasar','a3':'Teknikal dan harga','a4':'Masa lalu dan uji strategi','a5':'Beragam tipe pengguna'}
# code: (kelompok, AI sekarang, MCP sekarang, yang kurang)
Y,N,P='Bisa','Belum','Bukan data kita'
K={
'sc':('Saham yang memenuhi syarat',Y,Y,''),'st':('Kondisi satu saham sekarang',Y,Y,''),'gr':('Aliran dan harga per sektor, grup, ukuran, tipe investor',Y,Y,''),'rk':('Peringkat saham (naik, asing, satu broker beli apa)',Y,Y,''),'cp':('Membandingkan beberapa saham yang disebut',Y,Y,''),'nx':('Nego dan crossing: seberapa besar, di harga berapa',Y,Y,''),'pl':('Harga beli rata-rata dan untung rugi satu broker',Y,Y,''),'se':('Bulan yang biasanya naik atau turun',Y,Y,''),'un':('Apa yang tidak biasa hari ini',Y,Y,''),'ex':('Arti istilah EDGE dan kode broker',Y,Y,''),'lk':('Saham yang mirip saham lain sekarang',Y,Y,''),'dy':('Satu saham dari hari ke hari, 21 hari terakhir',Y,Y,''),
'te':('Uji masa lalu: sesudah syarat ini, N hari kemudian bagaimana',N,Y,'AI Screener belum punya'),'ab':('Membandingkan dua syarat, periode, atau setelan',N,Y,'AI Screener belum punya; di MCP lewat dua kali tanya'),'pd':('Candle mingguan/bulanan dan keadaan di hari lampau',N,Y,'AI Screener belum punya'),'ev':('Kapan saja ini pernah terjadi di satu saham, lalu bagaimana',N,Y,'AI Screener belum punya; MCP hanya 10 kejadian terbaru'),'xt':('Tabel per bulan untuk seluruh pasar, sebaran angka',N,Y,'AI Screener belum punya'),
'tb':('Siapa broker yang beli/jual satu saham',N,N,'Urutan nama broker di satu saham'),'bk':('Perilaku broker di seluruh pasar',N,N,'Peringkat broker, siapa paling jago, siapa sering bareng'),'nd':('Rincian satu transaksi nego: broker dan harganya',N,N,'Broker di balik nego'),
'ih':('IHSG dan pasar sebagai pokok pertanyaan',N,N,'Return IHSG, poin per saham, "setiap IHSG turun 3%"'),'cl':('Pola hari dan musim: Senin, Lebaran, akhir tahun',N,N,'Selain per bulan belum ada'),
'ho':('Riwayat lebih dari 21 hari: sejak kapan, terparah setahun',N,N,'Angka lama per saham, sektor, dan pasar'),'rc':('Rekor: tertinggi dan tanggalnya, penurunan terdalam, runtun terpanjang',N,N,'Rekor dan tanggalnya'),'dd':('Harga di tanggal tertentu, tertinggi dan terendah harian',N,N,'Harga per tanggal'),
'ar':('Gap, ARA/ARB, tutup di harga tertinggi',N,N,'Kejadian harga harian ini belum ada'),'tg':('Return minimal X%, kena target atau stop duluan, berapa lama',N,N,'Hanya dihitung naik atau turun di hari ke-N'),'ts':('Saham mana yang paling cocok dengan satu sinyal',N,N,'Hasil uji per saham'),
'tp':('Uji masa lalu untuk pola chart, bandar, nego, mingguan, urutan kejadian',N,N,'Belum diterima di uji masa lalu'),'wi':('Apa kesamaan yang berhasil, dibanding yang gagal',N,N,'Belum ada (hanya untuk MCP)'),'sh':('Bentuknya seperti saham X sebelum naik',N,N,'Kemiripan dengan masa lalu'),
'lv':('Level harga: support, target, stop',N,N,'Jarak ke support ada, harganya dan target/stop belum'),'co':('Korelasi, beta, dan portofolio',N,N,'Belum ada'),'sm':('Simulasi strategi: beli rutin, 5 teratas tiap minggu',N,N,'Belum ada'),'in':('Per jam: 30 menit pertama, sesi 2, menjelang tutup',N,N,'Broker dan beli agresif hanya per hari'),'od':('Urutan kejadian satu saham',N,N,'Mana yang duluan'),
'ca':('Dividen, split, IPO, insider, indeks MSCI, suspensi',N,N,'Sebagian datanya ada di EDGE, MSCI/UMA/suspensi tidak'),'wy':('Kenapa saham ini bergerak',N,N,'Bagian angkanya ada, belum dirangkai'),
'ad':('Minta saran: layak beli, cutloss, aman tidak',N,N,'Hanya bisa diberi fakta dua sisi'),'gk':('Pengetahuan umum pemula',P,P,''),'nw':('Berita, fundamental, emas, minyak, BI rate',P,P,''),'ap':('Chart, alert, unduhan',P,P,''),'mi':('Indikator yang tidak ada',P,P,''),'xd':('Spread bid-offer',P,P,'')}
rows=[]
for f in SET:
    for k,l in enumerate(open(f+'.jsonl'),1): x=json.loads(l); c=C[f][k-1]; rows.append((SET[f],k,x['q'],c))
n=collections.Counter(r[3] for r in rows); assert sum(n.values())==1000 and set(n)<=set(K),set(n)-set(K)
if __name__=='__main__':
    ai=sum(v for c,v in n.items() if K[c][1]==Y); mcp=sum(v for c,v in n.items() if K[c][2]==Y); out=sum(v for c,v in n.items() if K[c][1]==P); print('AI',ai,'MCP',mcp,'bukan',out,'celah',1000-mcp-out)
    for g in ('te ab pd ev xt','tg ts','ar','ho rc dd','ih cl','tb bk nd','tp','wi sh','lv','co sm','in','ca','ad wy','od'): print(g,sum(n[c] for c in g.split()))
    W=Workbook(); a=W.active; a.title='Kelompok'; head=Font(bold=True); fill={Y:PatternFill('solid',fgColor='DDF3E4'),N:PatternFill('solid',fgColor='FBE3E4'),P:PatternFill('solid',fgColor='EEEEEE')}
    a.append(['Kelompok','Jumlah pertanyaan','AI Screener sekarang','MCP sekarang','Yang kurang','Contoh'])
    order=sorted(K,key=lambda c:({(Y,Y):0,(N,Y):1,(N,N):2}.get(K[c][1:3],3),-n[c]))
    for c in order:
        if n[c]: q=min((r[2] for r in rows if r[3]==c and len(r[2])>18),key=len,default=''); a.append([K[c][0],n[c],K[c][1],K[c][2],K[c][3],q])
    b=W.create_sheet('Semua pertanyaan'); b.append(['No','Bidang','Pertanyaan','Kelompok','AI Screener sekarang','MCP sekarang'])
    for i,(s,k,q,c) in enumerate(rows,1): b.append([i,s,"'"+q if q[:1] in '=+-@' else q,K[c][0],K[c][1],K[c][2]])
    for ws,w,cols in ((a,[62,12,20,16,56,70],(3,4)),(b,[7,26,90,62,20,16],(5,6))):
        for i,x in enumerate(w): ws.column_dimensions[chr(65+i)].width=x
        for c in ws[1]: c.font=head
        ws.freeze_panes='A2'; ws.auto_filter.ref=ws.dimensions
        for r in ws.iter_rows(min_row=2):
            for c in r: c.alignment=Alignment(wrap_text=True,vertical='top')
            for j in cols: r[j-1].fill=fill[r[j-1].value]
    W.save('1000_pertanyaan.xlsx')
