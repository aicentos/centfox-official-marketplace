import numpy as np,re,json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection
def extract(text):
    body=re.search(r'\n\s*\d+\s*\n\s*\((.*?)\n\s*\)',text,re.S)
    if body is None:raise ValueError(text[:100])
    return body[1].strip()
def numbers(s):
    return np.fromstring(s.replace('(',' ').replace(')',' '),sep=' ')
def field(s):
    return numbers(extract(s))
def patch(s,k):
    t=re.search(r'\b'+k+r'\s*\{([^}]+)',s)[1]
    if 'nonuniform' in t:return field(t)
    return numbers(re.search(r'uniform\s+([^;]+)',t)[1])
def report(c):
    root=Path('constant/polyMesh')
    def mesh(name):return (root/name).read_text()
    points=field(mesh('points')).reshape(-1,3)
    owner=field(mesh('owner')).astype(int)
    faces=[np.fromstring(t,sep=' ',dtype=int) for t in re.findall(r'\d+\(([^()]+)\)',extract(mesh('faces')))]
    def span(k):
        b=re.search(r'\b'+k+r'\s*\{([^}]+)',mesh('boundary'))[1]
        i=int(re.search(r'startFace\s+(\d+)',b)[1])
        return range(i,i+int(re.search(r'nFaces\s+(\d+)',b)[1]))
    root2=Path(str(c['iterations']))
    p=(root2/'p').read_text(); u=(root2/'U').read_text();phi=(root2/'phi').read_text()
    P=field(p);U=field(u).reshape(-1,3)
    def total(k):
        indices=span(k);q=patch(phi,k)
        assert q.size==len(indices)
        pressure=P[owner[list(indices)]] if k=='inlet' else np.zeros(len(indices))
        vel=np.broadcast_to(patch(u,k).reshape(-1,3),(len(indices),3))
        return float(q.sum()),float(np.average(pressure+(vel**2).sum(axis=1)/2,weights=q)),float(np.abs(q[q*q.sum()<0]).sum()/abs(q.sum()))
    qi,pi,bi=total('inlet');qo,po,bo=total('outlet')
    log=Path('log.simpleFoam').read_text()
    hist={var:[float(x) for x in re.findall('Solving for '+var+r', Initial residual = ([^,]+)',log)] for var in ('Ux','Uy','p','k','epsilon' if 'Solving for epsilon,' in log else 'omega')}
    if 'layers' in c:hist['Uz']=[float(x) for x in re.findall(r'Solving for Uz, Initial residual = ([^,]+)',log)]
    res={v:max(vals[-20:]) for v,vals in hist.items()}
    imbalance=abs(qi+qo)/abs(qi)
    head=(po-pi)/9.80665
    checks={'flow':qi<0<qo and abs(qi*3600+c['flow_m3h'])<.001*c['flow_m3h'],'balance':imbalance<.001,'residuals':max(res.values())<.001,'backflow':max(bi,bo)<.01,'finite':bool(np.isfinite(U).all() and np.isfinite(P).all())}
    result=dict(head_m=head,target_m=c['target_m'],flow_in_m3h=-qi*3600,flow_out_m3h=qo*3600,imbalance=imbalance,reverse_fraction=bo,residual_peak_last20=res,checks=checks,accepted_numerically=all(checks.values()),validated=False)
    if 'layers' in c:
        tables=sorted(Path('postProcessing/torque').glob('*/moment.dat'),key=lambda p:float(p.parent.name))
        table=np.vstack([np.loadtxt(t,ndmin=2) for t in tables])
        mz=-table[-10:,3];T=float(mz.mean())
        ripple=float(np.ptp(mz)/max(abs(T),1e-12))
        shaft=T*c['rpm']*np.pi/30
        water=c['rho']*9.80665*qo*head
        eta=water/shaft if shaft>0 else None
        checks.update(torque=bool(len(mz)==10 and table[-1,0]>=c['iterations']-9 and ripple<.01 and T>0),energy=bool(eta is not None and 0<eta<=1),three_dimensional='3 solution' in Path('log.checkMesh').read_text())
        result.update(model='3D MRF',fluid_torque_Nm=T,torque_range_fraction=ripple,rotor_to_fluid_W=shaft,hydraulic_W=water,hydraulic_efficiency=eta,shaft_budget_W=c['shaft_W'],exceeds_budget=bool(shaft>c['shaft_W']),accepted_numerically=all(checks.values()))
        if 'inlet_abs_Pa' in c and c['inlet_abs_Pa']>0:
            q=patch(phi,'inlet')
            pin=np.average(P[owner[list(span('inlet'))]],weights=q)
            result.update(minimum_static_abs_Pa=float(c['inlet_abs_Pa']+c['rho']*(P.min()-pin)))
            result['vapor_margin_Pa']=result['minimum_static_abs_Pa']-c['vapor_Pa']
        from sections import write as write_sections
        write_sections(points,faces,owner,field(mesh('neighbour')).astype(int),P,U,c,result['accepted_numerically'])
        plt.plot(table[:,0],-table[:,3],label='Driving moment')
        plt.xlabel('Iteration');plt.ylabel('Torque (N m)');plt.legend();plt.savefig('torque.png');plt.close()
    Path('result.json').write_text(json.dumps(result,indent=2,allow_nan=False))
    polys=[]; ids=[]
    if 'layers' in c:
        z=c['width_mm']*int(c['layers']/2)/c['layers']/1000
        for i in range(span('inlet').start):
            if len(faces[i])!=3:continue
            pts=points[faces[i]]
            if np.max(abs(pts[:,2]-z))<1e-9:polys.append(pts[:,:2]*1000);ids.append(owner[i])
        if not polys:raise ValueError('no section')
    else:
     for i in span('sides'):
        pts=points[faces[i]]
        if pts[:,2].max()<1e-8:polys.append(pts[:,:2]*1000);ids.append(owner[i])
     assert len(set(ids))==len(P)
    fig,axes=plt.subplots(1,2,figsize=(13,7),layout='constrained')
    for ax,val,name in zip(axes,[P*c['rho']/1000,np.linalg.norm(U,axis=1)],['Static pressure  /  kPa (gauge)','Absolute velocity  /  m/s']):
        col=PolyCollection(polys,array=val[ids],cmap='viridis',edgecolors='face',linewidths=.1)
        ax.add_collection(col);ax.autoscale();ax.set_aspect('equal');ax.set_title(name);ax.set_xlabel('mm')
        fig.colorbar(col,ax=ax,orientation='horizontal',shrink=.82)
    fig.suptitle(('PUMP 16   /   3D MRF   /   z = %.2f mm'%(z*1000) if 'layers' in c else 'PUMP 13    /    2D MRF')+'    •    %.2f m³/h    •    %g rpm    /    '%(-qi*3600,c['rpm'])+('UNVALIDATED' if all(checks.values()) else 'CHECK FAILED'),fontsize=16)
    fig.savefig('fields.png',dpi=155);plt.close(fig)
    for k,a in hist.items():plt.semilogy(np.arange(len(a))*c['iterations']/len(a),a,label=k)
    plt.xlabel('Iteration (approx.)');plt.ylabel('Initial residual');plt.legend();plt.savefig('residuals.png');plt.close()
    print(json.dumps(result))
