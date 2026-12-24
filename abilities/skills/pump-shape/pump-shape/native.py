import FreeCAD as App,Part,Sketcher,math,json,time,hashlib
from pathlib import Path
V=App.Vector
def check(shape,h):
    if shape.isNull() or not shape.isValid() or len(shape.Solids)!=1 or shape.Volume<=0: raise ValueError('Invalid solid')
    b=shape.BoundBox
    dims=[b.XLength,b.YLength,b.ZLength]
    if abs(dims[2]-h)>1e-5: raise ValueError('Depth mismatch')
    return dims+[shape.Volume]
def compare(a,b):
    if len(a)!=len(b) or any(not math.isfinite(v) or abs(v-w)>max(1e-5,abs(w)*1e-8) for v,w in zip(a,b)): raise ValueError(str((a,b)))
def build(source,out,depth):
    source=Path(source)
    data=json.loads(source.read_text())
    chain=data.get('chain',data.get('outline'))
    h0=float(data.get('depthInput',data.get('depth')))
    h=float(depth)
    if not (0<h<=5000 and 0<h0<=5000 and 2<=len(chain)<=2000): raise ValueError('Invalid input')
    out=Path(out)
    out.mkdir()
    doc=App.newDocument('PumpSection')
    sk=doc.addObject('Sketcher::SketchObject','Profile')
    sk.Label='DWG 断面 · 锁定源几何'
    sk.addProperty('App::PropertyString','SourceHash','Evidence')
    sk.SourceHash=hashlib.sha256(source.read_bytes()).hexdigest()
    sk.addProperty('App::PropertyString','Handles','Evidence')
    sk.Handles=','.join(str(e['h']) for e in chain)
    def vec(p):
        x,y=map(float,p)
        if not max(abs(x),abs(y))<1e7: raise ValueError('Invalid point')
        return V(x,y,0)
    for i,e in enumerate(chain):
        a,b=vec(e['a']),vec(chain[(i+1)%len(chain)]['a'])
        if (b-vec(e['b'])).Length>1e-6: raise ValueError('Open contour')
        geo=Part.Arc(a,vec(e['m']),b) if e.get('m') else Part.LineSegment(a,b)
        idx=sk.addGeometry(geo,False)
        sk.addConstraint(Sketcher.Constraint('Block',idx))
    doc.recompute()
    feat=doc.addObject('Part::Extrusion','Depth')
    feat.Base=sk
    feat.DirMode='Normal'
    feat.LengthFwd=h0
    feat.Solid=True
    sk.Visibility=False
    doc.recompute()
    original=check(feat.Shape,h0)
    if 'volume' in data:compare(original,data['size']+[data['volume']])
    path=str(out/'section.FCStd')
    doc.saveAs(path)
    App.closeDocument(doc.Name)
    doc=App.openDocument(path)
    feat=doc.getObject('Depth')
    feat.LengthFwd=h
    doc.recompute()
    result=check(feat.Shape,h)
    compare(result,original[:2]+[h,original[3]*h/h0])
    feat.Shape.exportStep(str(out/'section.step'))
    back=check(Part.read(str(out/'section.step')),h)
    compare(back,result)
    import TechDraw
    page=doc.addObject('TechDraw::DrawPage','TrialDrawing')
    tpl=doc.addObject('TechDraw::DrawSVGTemplate','A4')
    template=Path(App.getResourceDir())/'Mod/TechDraw/Templates/ISO/A4_Landscape_blank.svg'
    if not template.exists():template=next(Path(App.getResourceDir()).rglob('A4_Landscape_blank.svg'))
    tpl.Template=str(template)
    page.Template=tpl
    page.Label='试制断面 · 未签审'
    scale=min(1,100/result[0],68/result[1],55/h)
    for name,direction,axis,x,y in [('Plan',(0,0,1),(1,0,0),83,144),('Elevation',(0,-1,0),(1,0,0),83,54),('Side',(1,0,0),(0,1,0),212,54),('Axon',(1,-1,1),(1,1,0),212,144)]:
        view=doc.addObject('TechDraw::DrawViewPart',name)
        view.Source=[feat]
        view.Direction=V(*direction)
        view.XDirection=V(*axis)
        view.ScaleType='Custom'
        view.Scale=scale*(0.68 if name=='Axon' else 1)
        page.addView(view)
        view.X=x
        view.Y=y
    doc.recompute()
    if App.GuiUp:
        import FreeCADGui as Gui
        Gui.activeDocument().activeView().viewAxonometric()
        Gui.activeDocument().activeView().fitAll()
    doc.save()
    App.closeDocument(doc.Name)
    doc=App.openDocument(path)
    doc.recompute()
    compare(check(doc.Depth.Shape,h),result)
    if len(doc.TrialDrawing.Views)!=4 or any(view.Source!=[doc.Depth] for view in doc.TrialDrawing.Views): raise ValueError("Broken view links")
    if App.GuiUp:Gui.activeDocument().activeView().fitAll()
    b=doc.Depth.Shape.BoundBox;report=dict(bounds=[[b.XMin,b.YMin,b.ZMin],[b.XMax,b.YMax,b.ZMax]],version=App.Version()[:3],hash=doc.Profile.SourceHash,initial=original,modified=result,step=back,units='mm, mm, mm, mm3',scope='section trial only')
    (out/'native.json').write_text(json.dumps(report,indent=2))
    return doc
