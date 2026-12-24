from ts import page
def full_day(d,ex):
    o=({},{}); p=1
    while True:
        r=list(ex.map(lambda q:page(d,'VALUE_TYPE_GROSS',q),range(p,p+3))); end=False
        for c,x,j in r:
            assert c==200,(c,j)
            for i,s in enumerate(('top_buy','top_sell')):
                for q in x.get(s) or []: o[i][q['code']]=float(q['value']['raw'])
            end|=not x.get('top_buy') and not x.get('top_sell')
        if end: return o
        p+=3
