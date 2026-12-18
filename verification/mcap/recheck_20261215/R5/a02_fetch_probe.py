import sys; sys.path.insert(0,'.')
import json, test_price_mcap as t
p=t.p; D=t.D
def run(bad_v):
    class S:
        def __init__(s): s.inbox=[]
        def send(s,text):
            if '"quote_add_symbols"' in text:
                payload=json.loads(text.split("~m~",2)[2]); session,symbols=payload["p"][0],payload["p"][1:]
                for sym in symbols:
                    v = bad_v if sym=="IDX:AEGS" else {"regular_close": 1}
                    s.inbox.append(p.frame("qsd",[session,{"n":sym,"s":"ok","v":v}])); s.inbox.append(p.frame("quote_completed",[session,sym]))
        def recv(s): return "".join(s.inbox.pop(0) for _ in range(len(s.inbox))) if s.inbox else ""
        def settimeout(s,_): pass
        def close(s): pass
    rows=[t.row("AEGS",4970),t.row()]
    step=p.attach_market_values(rows,D,False,fetch=lambda syms,d: p.fetch_quotes(syms,False,group=40,wait=2,connect=S))
    return step.reasons, step.error
for name,v in {"list":[1,2],"str":"ab","int":5,"dict_ok":{"regular_close":1}}.items():
    print(name, run(v))
