from pathlib import Path
import math,json
import numpy as np
import gmsh as g

def profiles(c):
    R=c['D_mm']/2;n=c['blades'];w=c['width_mm']
    a=np.linspace(0,2*np.pi,121)
    r=R+5+18*a/(2*np.pi)
    outer=list(zip(r*np.cos(a),r*np.sin(a)))+[(R+23,R+35),(R+5,R+35),(R+6,6)]
    eye=list(zip(11*np.cos(a[:-1:3]),11*np.sin(a[:-1:3])))
    blades=[]
    r=np.linspace(17,R,21)
    for j in range(n):
        t=2*np.pi*j/n-np.deg2rad(c['sweep_deg'])*np.log(r/17)/np.log(R/17)
        dt=c['thickness_mm']/(2*r)
        blades.append(list(zip(r*np.cos(t+dt),r*np.sin(t+dt)))+list(zip(r*np.cos(t-dt),r*np.sin(t-dt)))[::-1])
    return outer,eye,blades

def twist(xy,c):
    x,y=np.array(xy).T;rad=np.hypot(x,y)
    f=np.clip((rad-11)/6,0,1)*np.clip((c['D_mm']/2-rad)/(c['D_mm']/2-17),0,1)
    a=np.deg2rad(c['twist_deg'])*f
    return np.column_stack([x*np.cos(a)-y*np.sin(a),x*np.sin(a)+y*np.cos(a)])

def mesh(c):
    R=c['D_mm']/2;w=c['width_mm'];h=c['mesh_mm'];L=c['layers'];gap=.6
    outer,eye,blades=profiles(c)
    g.initialize()
    try:
        m=g.model;o=m.occ;m.add('section')
        def loop(xy):
            p=[o.addPoint(x,y,0,h) for x,y in xy]
            curves=[o.addLine(i,j) for i,j in zip(p,p[1:]+p[:1])]
            return o.addCurveLoop(curves),curves
        out,oc=loop(outer);hole,hc=loop(eye)
        blade=[loop(x) for x in blades]
        circle=o.addCurveLoop([o.addCircle(0,0,0,R+2.5)])
        rotor=o.addPlaneSurface([circle,hole]+[a for a,b in blade])
        scroll=o.addPlaneSurface([out,circle])
        core=o.addPlaneSurface([hole])
        caps=[o.addPlaneSurface([a]) for a,b in blade]
        o.synchronize()
        g.option.setNumber('Mesh.MeshSizeExtendFromBoundary',0)
        g.option.setNumber('Mesh.MeshSizeMax',h)
        m.mesh.generate(2)
        tags,coords,_=m.mesh.getNodes()
        xy=np.zeros((len(tags),2));xy[tags-1]=coords.reshape(-1,3)[:,:2]
        def raw(dim,entities):
            return np.concatenate([m.mesh.getElements(dim,i)[2][0].astype(int).reshape(-1,dim+1)-1 for i in entities])
        def elements(dim,entities):
            a=raw(dim,entities)
            if dim==2:
                v=xy[a];u=v[:,1]-v[:,0];b=v[:,2]-v[:,0];neg=u[:,0]*b[:,1]<u[:,1]*b[:,0];a[neg]=a[neg,::-1]
            return a
        eyeT=elements(2,[core]);main=elements(2,[core,rotor,scroll]);tip=elements(2,caps)
        upper=elements(2,[rotor,scroll]+caps)
        bladeE=elements(1,[k for _,edges in blade for k in edges])
        eyeE=elements(1,hc);exitE=elements(1,[oc[-3]])
        shellE=elements(1,oc[:-3]+oc[-2:])
    finally:g.finalize()
    pts=[];groups={k:[] for k in ['inlet','outlet','casing','blades','hub','water']}
    def layer(p,z,ids):
        ids=np.unique(ids);ix=np.zeros(len(xy),int);ix[ids]=np.arange(len(ids))+len(pts)+1
        pts.extend(np.column_stack([p[ids],np.full(len(ids),z)]))
        return ix
    def span(a,b,t):
        groups['water'].append(np.hstack([a[t],b[t]]))
    def sides(a,b,edges,k):
        groups[k].append(np.hstack([a[edges],b[edges[:,::-1]]]))
    target=twist(xy,c)
    last=layer(xy,0,main)
    hub=np.linalg.norm(xy[main].mean(axis=1),axis=1)<=R
    groups['hub'].append(last[main[hub,::-1]]);groups['casing'].append(last[main[~hub,::-1]])
    for i in range(1,L+1):
        nxt=layer(xy+(target-xy)*i/L,w*i/L,main if i<L else np.arange(len(xy)))
        span(last,nxt,main)
        for e,k in [(bladeE,'blades'),(shellE,'casing'),(exitE,'outlet')]:sides(last,nxt,e,k)
        last=nxt
    groups['blades'].append(last[tip[:,::-1]])
    nxt=layer(target,w+gap,np.arange(len(xy)))
    span(last,nxt,np.vstack([main,tip]))
    sides(last,nxt,shellE,'casing');sides(last,nxt,exitE,'outlet')
    groups['casing'].append(nxt[upper]);last=nxt
    N=math.ceil(32/h)
    for i in range(1,N+1):
        nxt=layer(target,w+gap+32*i/N,eyeT)
        span(last,nxt,eyeT);sides(last,nxt,eyeE,'casing');last=nxt
    groups['inlet'].append(last[eyeT])
    points=np.array(pts)
    cells=np.vstack(groups['water'])
    xyz=points[cells-1]
    d1=xyz[:,1]-xyz[:,0];d2=xyz[:,2]-xyz[:,0]

    if (np.cross(d1,d2)[:,2]<=0).any():raise ValueError('inverted section')
    counts={k:sum(map(len,arr)) for k,arr in groups.items()}
    with open('fluid.msh','w') as f:
        print('$MeshFormat\n2.2 0 8\n$EndMeshFormat\n$PhysicalNames\n6',file=f)
        for i,k in enumerate(groups,1):print(3 if k=='water' else 2,i,'"'+k+'"',file=f)
        print('$EndPhysicalNames\n$Nodes',len(pts),sep='\n',file=f)
        np.savetxt(f,np.column_stack([np.arange(len(pts))+1,points*.001]),fmt='%d %.13g %.13g %.13g')
        print('$EndNodes\n$Elements',sum(counts.values()),sep='\n',file=f)
        j=1
        for i,(k,arr) in enumerate(groups.items(),1):
            for a in arr:
                b=np.tile([{3:2,4:3,6:6}[a.shape[1]],2,i,i],(len(a),1))
                np.savetxt(f,np.column_stack([np.arange(j,j+len(a)),b,a]),fmt='%d')
                j+=len(a)
        print('$EndElements',file=f)
    Path('mesh.json').write_text(json.dumps(dict(cells=len(cells),layers=L,patches=counts)))

def hardware(c):
    from hardware import export
    g.initialize()
    try:export(c,*profiles(c),None)
    finally:g.finalize()

def estimate(c):
    q=c['flow_m3h']/3600
    P=c['rho']*9.80665*q*c['target_m']
    tip=c['D_mm']*math.pi*c['rpm']/60000
    eye=profiles(c)[1]
    from shapely.geometry import Polygon
    Path('estimate.json').write_text(json.dumps(dict(required_hydraulic_W=P,required_efficiency=P/c['shaft_W'],tip_ms=tip,head_scale_m=tip**2/9.80665,eye_ms=q*1e6/Polygon(eye).area,outlet_ms=q*1e6/(18*(c['width_mm']+.6))),indent=2))
