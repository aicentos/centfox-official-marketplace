"""Use only same-design, same-speed points. No interpolation or automatic calibration."""
import argparse,csv,json,math
from pathlib import Path
ap=argparse.ArgumentParser()
ap.add_argument('test',type=Path)
ap.add_argument('output',type=Path)
ap.add_argument('cases',type=Path,nargs='+')
a=ap.parse_args()
cases={};base=None
for path in a.cases:
    c=json.loads((path/'design.json').read_text());r=json.loads((path/'result.json').read_text())
    q=c.pop('flow_m3h')
    if not r['accepted_numerically'] or not all(r['checks'].values()):raise ValueError('计算未通过 '+str(path))
    if base is not None and c!=base:raise ValueError('设计、网格或其他条件不一致')
    if q in cases:raise ValueError('流量重复')
    base=c;cases[q]=r['head_m']
rows=[]
with a.test.open(encoding='utf-8-sig') as f:
    for x in csv.DictReader(f):
        q,h,rpm=map(float,[x['flow_m3h'],x['head_m'],x['rpm']])
        if rpm!=base['rpm'] or q not in cases or not math.isfinite(h) or h<=0:raise ValueError('试验工况不匹配')
        rows.append([q,rpm,h,cases[q],cases[q]-h,100*(cases[q]-h)/h])
if not rows:raise ValueError('无实测数据')
with a.output.open('x',encoding='utf-8-sig') as f:
    w=csv.writer(f);w.writerow(['流量 m³/h','转速 rpm','实测 m','计算 m','偏差 m','相对偏差 %']);w.writerows(rows)
