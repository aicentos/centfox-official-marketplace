"""Run one independent design point from the Pump 16 CLI."""
import os,sys,math,json,shutil,argparse
from pathlib import Path
limits=dict(flow_m3h=(0.5,8),target_m=(1,100),shaft_W=(50,5000),rpm=(600,4000),rho=(950,1050),nu=(5e-7,2e-6),D_mm=(80,115),width_mm=(4,16),blades=(4,10),sweep_deg=(20,70),thickness_mm=(1.5,3),mesh_mm=(.5,2),iterations=(100,3000))
def validate(c):
    rules=limits.copy()
    if 'layers' in c:
        rules.update(mesh_mm=(1.2,3),layers=(3,12),twist_deg=(-8,8),iterations=(100,6000))
        if type(c['layers'])!=int or c['iterations']%10:raise ValueError('层数为整数，迭代数取 10 的倍数')
        if 'inlet_abs_Pa' in c or 'vapor_Pa' in c:rules.update(inlet_abs_Pa=(1,1e7),vapor_Pa=(1,1e6))
    if c.keys()!=rules.keys():raise ValueError('字段不匹配 '+str(c.keys()^rules.keys()))
    for k,(lo,hi) in rules.items():
        if type(c[k]) not in (int,float) or not lo<=c[k]<=hi:raise ValueError(k+' 超出范围 '+str((lo,hi)))
    for k in ['iterations','blades']:
        if type(c[k])!=int:raise ValueError(k+' 需为整数')
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('output',type=Path)
    ap.add_argument('--design',type=Path,default=Path(__file__).with_name('design.json'))
    ap.add_argument('--solve',action='store_true')
    ap.add_argument('--staged',action='store_true')
    a=ap.parse_args()
    c=json.loads(a.design.read_text());validate(c)
    a.output.mkdir(parents=True);os.chdir(a.output)
    Path('design.json').write_text(json.dumps(c,indent=2))
    from geometry import build
    import foam
    if 'layers' in c:
        import volume
        volume.mesh(c)
        volume.hardware(c)
        volume.estimate(c)
    else:build(c)
    foam.prepare(c)
    print(Path('estimate.json').read_text())
    if a.solve:
        for name in ('gmshToFoam','topoSet','checkMesh','simpleFoam'):
            if not shutil.which(os.environ.get("PUMP_FOAM") or name):sys.exit('缺少 '+name+'，已生成网格与输入文件，未求解')
        foam.solve(c,a.staged)
        from post import report
        report(c)
        if not json.loads(Path('result.json').read_text())['accepted_numerically']:sys.exit(2)
    else:print('仅完成前处理，未求解')
if __name__=='__main__':main()
