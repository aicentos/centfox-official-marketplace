"""Two-grid screening for steady 3D cases. No production validation."""
import json,sys,math
from pathlib import Path
from calibrate import readcases

def compare(a,b):
    def read(folder):
        cfg,_=readcases([folder])
        def load(k):return json.loads((folder/(k+'.json')).read_text())
        r=load('result');d=load('design')
        if r.get('model')!='3D MRF' or not all(r['checks'].get(k) for k in
          ('flow','balance','residuals','backflow','finite','torque','energy','three_dimensional')):
            raise ValueError('非完整三维结果')
        if max(r['residual_peak_last20'].values())>=.001:raise ValueError('残差过高')
        return cfg['profile'],d,r,load('mesh')['cells']
    p,d,r,n=read(a)
    q,e,s,m=read(b)
    def fixed(x):return {k:v for k,v in x.items() if k not in ('mesh_mm','layers','iterations')}
    if p!=q or fixed(d)!=fixed(e):raise ValueError('几何或工况不一致')
    if m<=n or e['mesh_mm']>=d['mesh_mm'] or e['layers']<=d['layers']:raise ValueError('未同时加密平面和层数')
    def pair(k):
        v=[r[k],s[k]]
        if not all(math.isfinite(x) and x>0 for x in v):raise ValueError(k)
        return v
    h=pair('head_m');t=pair('fluid_torque_Nm');w=pair('rotor_to_fluid_W')
    dh=abs(h[1]/h[0]-1);dt=abs(t[1]/t[0]-1)
    stable=dh<=.02 and dt<=.03
    budget=max(w)<=d['shaft_W']
    return dict(profile=p,cells=[n,m],head_m=h,torque_Nm=t,rotor_W=w,
        head_change=dh,torque_change=dt,stable=stable,budget_ok=budget,target_m=d['target_m'],
        reached=stable and budget and min(h)>=d['target_m'],validated=False)
if __name__=='__main__':
    print(json.dumps(compare(*map(Path,sys.argv[1:])),indent=2,allow_nan=False))
