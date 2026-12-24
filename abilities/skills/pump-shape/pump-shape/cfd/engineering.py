import gmsh as g,numpy as np,math,hashlib,sys,json,csv
from pathlib import Path
from solid18 import solve

def parts(folder,c,dest):
    def read(n):return json.loads((folder/n).read_bytes())
    d=read('interfaces.json')['param']
    if not d['linked'] or d['profile']!=read('report.json')['profile']:raise ValueError('只接受联动整机')
    step=folder/'H37.step'
    out=dict(step_sha256=hashlib.sha256(step.read_bytes()).hexdigest(),profile=d['profile'],inputs=c,approved=False)
    g.initialize();g.option.setNumber('General.Terminal',0)
    try:
        o=g.model.occ
        for kind,num in [('cover',0),('impeller',24)]:
            g.clear()
            solids=o.importShapes(str(step));o.synchronize()
            if len(solids)!=138:raise ValueError('整机结构不匹配')
            v=solids[num]
            o.remove([a for a in solids if a!=v],recursive=True);o.synchronize()
            if kind=='cover':
                holes=[]
                for _,s in g.model.getBoundary([v],oriented=False):
                    if g.model.getType(2,s)!='Cylinder':continue
                    x,y,z,X,Y,Z=o.getBoundingBox(2,s)
                    if abs(Y-y-6.8)<.001:holes.append([round((Y+y)/2,5),round((Z+z)/2-d['axis'],5)])
                if len(holes)!=6 or any(abs(math.hypot(*h)*2-d['boltPCD'])>.001 for h in holes):raise ValueError('孔阵列不匹配')
                out['holes']=sorted(holes,key=lambda p:math.atan2(p[1],p[0])%(2*math.pi))
            out[kind]=solve(v[1],kind,d,c,dest)
            print(kind,out[kind],flush=True)
    finally:g.finalize()
    return d,out

def shaft(folder,c):
    from scipy.linalg import eigh
    with (folder/'H37-sizes.csv').open(encoding='utf-8-sig') as f:
        rows={r['编号']:r for r in csv.DictReader(f)}
    s=rows['p089']
    if s['名称']!='电机轴':raise ValueError('轴编号')
    dia=float(s['Y_mm'])
    def mid(k):
        r=rows[k]
        if '轴承内圈' not in r['名称']:raise ValueError('轴承编号')
        return (float(r['Xmin'])+float(r['Xmax']))/2
    x0,a,b,x1=float(s['Xmin']),mid('p097'),mid('p100'),float(s['Xmax'])
    if not x0<a<b<x1 or dia<=0:raise ValueError('支点')
    x=np.unique(np.concatenate([np.linspace(u,v,9) for u,v in [(x0,a),(a,b),(b,x1)]]))
    EI=c['E_MPa']*math.pi*dia**4/64
    mu=c['density_kgm3']*1e-12*math.pi*dia**2/4
    K=np.zeros((2*len(x),)*2);M=K.copy()
    for i,L in enumerate(np.diff(x)):
        j=slice(2*i,2*i+4)
        K[j,j]+=EI/L**3*np.array([[12,6*L,-12,6*L],[6*L,4*L**2,-6*L,2*L**2],[-12,-6*L,12,-6*L],[6*L,2*L**2,-6*L,4*L**2]])
        M[j,j]+=mu*L/420*np.array([[156,22*L,54,-13*L],[22*L,4*L**2,13*L,-3*L**2],[54,13*L,156,-22*L],[-13*L,-3*L**2,-22*L,4*L**2]])
    fixed=2*np.where((x==a)|(x==b))[0]
    free=np.setdiff1d(np.arange(len(K)),fixed);ij=np.ix_(free,free)
    F=np.zeros(len(K));F[0]=-c['radial_N']
    u=np.zeros_like(F);u[free]=np.linalg.solve(K[ij],F[free])
    expected=c['radial_N']*(a-x0)**2*(b-x0)/(3*EI)
    R=(np.einsum('ij,j->i',K,u)-F)[fixed]
    if not np.isclose(-u[0],expected,rtol=1e-6) or not np.isclose(R.sum(),-F[0]):raise ValueError('静力复核失败')
    return dict(support_mm=[a,b],reaction_N=R.tolist(),tip_mm=-u[0],analytical_mm=expected,
                bare_Hz=(np.sqrt(eigh(K[ij],M[ij],eigvals_only=True)[:3])/(2*np.pi)).tolist())

def review(out):
    c=out['inputs'];checks=[]
    fields={'cover_max_mm':out['cover']['max_mm'],'impeller_max_mm':out['impeller']['max_mm'],'shaft_tip_mm':out['shaft']['tip_mm']}
    for r in c['rules']:
        key=r.get('field');v=fields.get(key)
        valid=v is not None and all(isinstance(r.get(k),str) and r[k].strip() for k in ('source','edition','clause','approvedBy','material')) and r['material']==c['material'] and all(type(r.get(k)) in (int,float) and math.isfinite(r[k]) for k in ('min','max')) and r['min']<=r['max']
        checks.append(dict(field=key,value=v,status='待核实' if not valid else '范围内' if r['min']<=v<=r['max'] else '越界'))
    return checks

def main():
    from sheet18 import render
    folder,param,dest=map(Path,sys.argv[1:])
    c=json.loads(param.read_bytes())
    if type(c['demo'])!=bool or not c['material'].strip() or not isinstance(c['rules'],list):raise ValueError('材料与来源')
    for k,l,h in [('E_MPa',1,1e6),('nu',0,.48),('density_kgm3',1,30000),('pressure_MPa',.00001,100),('radial_N',.001,1e6),('mesh_mm',2,4)]:
        if type(c[k]) not in (int,float) or not l<=c[k]<=h:raise ValueError(k)
    dest.mkdir(parents=True)
    d,out=parts(folder,c,dest)
    out['shaft']=shaft(folder,c);out['checks']=review(out)
    out['geometry']=d
    (dest/'engineering.json').write_text(json.dumps(out,indent=2,ensure_ascii=False,allow_nan=False))
    render(out,dest)
if __name__=='__main__':main()
