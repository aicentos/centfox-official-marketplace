"""Generate separate case folders; do not extrapolate or hide rejected cases."""
import sys,json,subprocess,csv,math
from pathlib import Path
from simulate import validate
import matplotlib
matplotlib.use('Agg')
from matplotlib import pyplot as plt
def main(root,design,flows):
    root=Path(root).resolve();c=json.loads(Path(design).read_text())
    flows=sorted(set(map(float,flows)))
    if len(flows)<2:raise ValueError('至少两个流量点')
    for q in flows:validate(dict(c,flow_m3h=q))
    root.mkdir(parents=True);rows=[];power=[]
    for i,q in enumerate(flows):
        par=root/f'point{i}.json';dest=root/f'point{i}'
        par.write_text(json.dumps(dict(c,flow_m3h=q)))
        with (root/f'point{i}.log').open('w') as log:
            code=subprocess.call([sys.executable,str(Path(__file__).with_name('simulate.py')),str(dest),'--design',str(par),'--solve'],stdout=log,stderr=subprocess.STDOUT)
        result=dest/'result.json'
        r=json.loads(result.read_text()) if result.exists() else {}
        rows.append((q,r.get('head_m',''),code==0 and r.get('accepted_numerically',False)))
        if 'layers' in c:
            power.append([q,r.get('fluid_torque_Nm'),r.get('rotor_to_fluid_W'),r.get('hydraulic_W'),r.get('hydraulic_efficiency'),rows[-1][2]])
            with (root/'power.csv').open('w') as f:
                w=csv.writer(f);w.writerow(['flow_m3h','torque_Nm','rotor_to_fluid_W','hydraulic_W','hydraulic_efficiency','numerical_check']);w.writerows(power)
        with (root/'QH.csv').open('w') as f:
            w=csv.writer(f);w.writerow(['flow_m3h','head_m','numerical_check']);w.writerows(rows)
    plot(root,rows,c)
def plot(root,rows,c):
    flows=[r[0] for r in rows]
    plt.plot(flows,[h if ok else math.nan for q,h,ok in rows],'o-',label='Preliminary')
    for q,h,ok in rows:
        if not ok and h!='':plt.scatter(q,h,marker='x',s=80,c='red')
    plt.axhline(c['target_m'],color='gray',linestyle='--',label='Target')
    plt.legend();plt.xlabel('Flow (m³/h)');plt.ylabel('Total head (m)');plt.title(('3D' if 'layers' in c else '2D')+' MRF   /   Not validated   /   Red crosses = rejected')
    plt.savefig(root/'QH.png',dpi=160)
    if not all(ok for q,h,ok in rows):sys.exit(2)
if __name__=='__main__':main(sys.argv[1],sys.argv[2],sys.argv[3:])
