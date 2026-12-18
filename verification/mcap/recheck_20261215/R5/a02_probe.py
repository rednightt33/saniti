import sys, math
sys.path.insert(0,'.')
import test_price_mcap as t
p=t.p; D=t.D
from decimal import Decimal
nan=float('nan')
cases={
 "nan_str_shares":dict(total_shares_outstanding_calculated="NaN"),
 "nan_float_shares":dict(total_shares_outstanding_calculated=nan),
 "inf":dict(total_shares_outstanding_calculated=float('inf')),
 "neg_huge":dict(total_shares_outstanding_calculated=-1e300, total_shares_outstanding=-1e300),
 "nested_list_shares":dict(total_shares_outstanding_calculated=[[1e9]]),
 "dict_shares":dict(total_shares_outstanding_calculated={"a":1}),
 "str_shares":dict(total_shares_outstanding_calculated="1e9"),
 "none_everywhere":dict(total_shares_outstanding_calculated=None,total_shares_outstanding=None,float_shares_outstanding=None,regular_close=None,regular_close_time=None),
 "close_time_str":dict(regular_close_time="x"),
 "close_time_nan":dict(regular_close_time=nan),
 "close_time_list":dict(regular_close_time=[1]),
 "regular_close_nan":dict(regular_close=nan),
 "regular_close_list":dict(regular_close=[1,2]),
 "hist_nested":dict(fiscal_period_end_fq_h=[[1767139200]],total_shares_outstanding_fq_h=[[1e9]]),
 "hist_dict":dict(fiscal_period_end_fq_h={"a":1},total_shares_outstanding_fq_h={"a":1}),
 "hist_str":dict(fiscal_period_end_fq_h="abc",total_shares_outstanding_fq_h="abc"),
 "hist_nan_end":dict(fiscal_period_end_fq_h=[nan,1767139200],total_shares_outstanding_fq_h=[1e9,1e9]),
 "hist_inf_end":dict(fiscal_period_end_fy_h=[float('inf')],total_shares_outstanding_fy_h=[1e9]),
 "hist_shares_list_in_list":dict(fiscal_period_end_fq_h=[1767139200],total_shares_outstanding_fq_h=[[1e9]]),
 "hist_float_str":dict(fiscal_period_end_fy_h=[1767139200],total_shares_outstanding_fy_h=[1e9],float_shares_outstanding_fy_h=["x"]),
 "hist_end_big_int":dict(fiscal_period_end_fq_h=[10**30],total_shares_outstanding_fq_h=[1e9]),
 "float_str_obj":dict(float_shares_outstanding=object()),
 "float_huge_int":dict(float_shares_outstanding=10**400),
 "shares_huge_int":dict(total_shares_outstanding_calculated=10**400),
 "shares_1e25_close_big":dict(total_shares_outstanding_calculated=1e25),
}
for name,over in cases.items():
    rows=[t.row("AEGS",4970),t.row()]
    try:
        step=p.attach_market_values(rows,D,False,fetch=lambda s,d:{"IDX:AEGS":t.quote(**over),"IDX:BBCA":t.quote()})
        ok=rows[1]["market_cap"]==Decimal("612676982968750")
        print(f"{name:28s} OK reasons={step.reasons} other_ok={ok} cap={rows[0]['market_cap']}")
    except BaseException as ex:
        print(f"{name:28s} RAISED {type(ex).__name__}: {str(ex)[:80]}")
for name,ans in {"list":["x"],"None":None,"str":"abc","dict_of_str":{"IDX:AEGS":"x","IDX:BBCA":5},"int":5}.items():
    rows=[t.row("AEGS",4970),t.row()]
    try:
        step=p.attach_market_values(rows,D,False,fetch=lambda s,d:ans); print(f"answer {name:12s} OK {step.reasons} {step.error}")
    except BaseException as ex: print(f"answer {name:12s} RAISED {type(ex).__name__} {ex}")
