import json,hashlib,math
from pathlib import Path
import gmsh as g
from shapely.geometry import Polygon,box

def export(c,outer,eye,blades,fluid_volume):
    R=c['D_mm']/2;w=c['width_mm']
    axial="layers" in c
    region=Polygon(outer,[eye]+blades)
    if not region.is_valid or (not axial and not math.isclose(region.area*w,fluid_volume,rel_tol=1e-7)):raise ValueError('流道体积不一致')
    scroll=Polygon(outer)
    wall=scroll.buffer(4,quad_segs=3).difference(scroll).intersection(box(-200,-200,200,R+35)).buffer(0)
    if wall.geom_type!='Polygon' or len(wall.interiors):raise ValueError('蜗壳偏置失败')
    casing=list(wall.exterior.coords)[:-1]
    m=g.model;o=m.occ
    def prism(points,z,height):
        p=[o.addPoint(float(x),float(y),z) for x,y in points]
        loop=o.addCurveLoop([o.addLine(i,j) for i,j in zip(p,p[1:]+p[:1])])
        return o.extrude([(2,o.addPlaneSurface([loop]))],0,0,height)[1]
    def vane(p):
        if not axial:return prism(p,0,w)
        from volume import twist
        def wire(pts,z):
            vertices=[o.addPoint(float(x),float(y),z) for x,y in pts]
            return o.addWire([o.addLine(i,j) for i,j in zip(vertices,vertices[1:]+vertices[:1])],checkClosed=True)
        return o.addThruSections([wire(p,0),wire(twist(p,c),w)],makeSolid=True,makeRuled=True)[0]
    def save(name,count,expected):
        o.synchronize()
        if len(m.getEntities(3))!=count:raise ValueError(name+' 实体数不符')
        g.write(name+'.step')
        g.clear();o.importShapes(name+'.step');o.synchronize()
        bodies=m.getEntities(3)
        volume=sum(o.getMass(*t) for t in bodies)
        if len(bodies)!=count or not math.isclose(expected,volume,rel_tol=1e-6):raise ValueError(name+' STEP 回读失败')
        return volume
    g.clear();m.add('impeller')
    disk=o.addCylinder(0,0,-4,0,0,4,R)
    bore=o.addCylinder(0,0,-5,0,0,6,7.5)
    plate=o.cut([(3,disk)],[(3,bore)])[0]
    cast=[vane(p) for p in blades]
    blade_volume=sum(o.getMass(*b) for b in cast)
    o.fuse(plate,cast)
    vi=save('impeller',1,math.pi*(R**2-7.5**2)*4+blade_volume)
    g.clear();m.add('volute');prism(casing,-4,w+4)
    vs=save('volute',1,wall.area*(w+4))
    o.importShapes('impeller.step')
    save('hydraulic',2,vi+vs)
    parts=m.getEntities(3)
    hit=o.intersect(parts[:1],parts[1:])[0]
    if any(dim==3 and o.getMass(dim,tag)>1e-6 for dim,tag in hit):raise ValueError('转静件干涉')
    if axial:
        g.clear();m.add('fluid')
        body=prism(outer,0,w+.6)
        inlet=prism(eye,w+.6,32)
        flow=o.fuse([body],[inlet])[0]
        o.cut(flow,[vane(p) for p in blades])
        fluid_volume=save('fluid',1,scroll.area*(w+.6)+Polygon(eye).area*32-blade_volume)
    profile=dict(outer=outer,eye=eye,blades=blades,casing=casing,R=R,w=w,bore=7.5,plate=4)
    if axial:profile.update(twist=c['twist_deg'],inlet=32,clearance=.6)
    data=json.dumps(profile,separators=(',',':'))
    Path('profiles.json').write_text(data)
    record=dict(profile_id=hashlib.sha256(data.encode()).hexdigest(),fluid_mm3=fluid_volume,impeller_mm3=vi,volute_mm3=vs,step_solids=2)
    record['sha256']={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in [*Path('.').glob('*.step'),Path('fluid.msh'),Path('design.json')]}
    Path('geometry.json').write_text(json.dumps(record,indent=2))
    tpl=Path(__file__).with_name('preview.tpl')
    if tpl.exists():
        root=tpl.parent.parent
        Path('preview.html').write_text(tpl.read_text().replace('PROFILE_DATA',data).replace('THREE_SRC','/*'+(root/'THREE-LICENSE').read_text()+'*/\n'+(root/'three.min.js').read_text()))
