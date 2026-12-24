import gmsh as g
import numpy as np
import math,json
from pathlib import Path
def build(c):
    R=c['D_mm']/2; w=c['width_mm']; n=c['blades']; h=c['mesh_mm']
    v=c['flow_m3h']/3600; power=c['rho']*9.80665*v*c['target_m']
    speed=math.pi*R*c['rpm']/30000
    a=np.linspace(0,2*np.pi,161)
    r=R+5+18*a/(2*np.pi)
    outer=list(zip(r*np.cos(a),r*np.sin(a)))+[(R+23,R+35),(R+5,R+35),(R+6,6)]
    eye=list(zip(11*np.cos(a[:-1:2]),11*np.sin(a[:-1:2])))
    blades=[]
    r=np.linspace(17,R,33)
    for j in range(n):
        t=2*np.pi*j/n-np.deg2rad(c['sweep_deg'])*np.log(r/17)/np.log(R/17)
        dt=c['thickness_mm']/(2*r)
        blades.append(list(zip(r*np.cos(t+dt),r*np.sin(t+dt)))+list(zip(r*np.cos(t-dt),r*np.sin(t-dt)))[::-1])
    Path('estimate.json').write_text(json.dumps(dict(required_hydraulic_W=power,required_efficiency=power/c['shaft_W'],tip_ms=speed,head_scale_m=speed**2/9.80665,eye_ms=v/(2*np.pi*.011*w*.001),outlet_ms=v/(.018*w*.001)),indent=2))
    g.initialize();m=g.model;o=m.occ
    try:
        m.add('flow')
        def loop(xy):
            pts=[o.addPoint(float(x),float(y),0,h) for x,y in xy]
            curves=[o.addLine(i,j) for i,j in zip(pts,pts[1:]+pts[:1])]
            return o.addCurveLoop(curves),curves
        loops=[loop(poly) for poly in [outer,eye]+blades]
        circle=o.addCurveLoop([o.addCircle(0,0,0,R+2.5)])
        rotor=o.addPlaneSurface([circle]+[p[0] for p in loops[1:]])
        stator=o.addPlaneSurface([loops[0][0],circle])
        o.extrude([(2,rotor),(2,stator)],0,0,w,numElements=[1],recombine=True)
        o.synchronize()
        groups={k:[] for k in ['inlet','outlet','casing','blades','sides']}
        for _,tag in m.getEntities(2):
            if len(m.getAdjacencies(2,tag)[0])==2:continue
            x,y,z=o.getCenterOfMass(2,tag)
            if abs(z-w/2)>1e-5:k='sides'
            elif abs(y-R-35)<1e-5:k='outlet'
            elif math.hypot(x,y)<12:k='inlet'
            elif math.hypot(x,y)<R+1:k='blades'
            else:k='casing'
            groups[k].append(tag)
        for k,tags in groups.items():
            assert tags,k
            m.addPhysicalGroup(2,tags,name=k)
        m.addPhysicalGroup(3,[t for _,t in m.getEntities(3)],name='water')
        g.write('fluid.step')
        g.option.setNumber('Mesh.MshFileVersion',2.2)
        g.option.setNumber('Mesh.ScalingFactor',.001)
        g.option.setNumber('Mesh.MeshSizeExtendFromBoundary',0)
        g.option.setNumber('Mesh.MeshSizeMax',h)
        m.mesh.generate(3)
        ids=np.concatenate(m.mesh.getElements(3)[1])
        quality=m.mesh.getElementQualities(ids,'minSICN')
        if quality.min()<=0: raise ValueError('inverted cells')
        Path('mesh.json').write_text(json.dumps(dict(cells=len(ids),minSICN=float(quality.min()),patches={k:len(v) for k,v in groups.items()})))
        g.write('fluid.msh')
        from hardware import export
        export(c,outer,eye,blades,sum(o.getMass(3,t) for _,t in m.getEntities(3)))
    finally:g.finalize()
