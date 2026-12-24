def run():
    import FreeCAD as A,Part,sys,json,math
    from pathlib import Path
    src,out=sys.argv[1:]
    p=json.loads(Path(src).read_text())
    n=p.get('count',0)
    if p['kind']=='flange':
        if not (type(n)==int and 3<=n<=48 and p['hole']>0 and p['pitch']-p['hole']>p['bore'] and p['pitch']+p['hole']<p['outer'] and p['hole']<p['pitch']*math.sin(math.pi/n)):raise ValueError('bolt pattern')
    elif p['kind']!='sleeve' or n:raise ValueError('unknown part')
    if not 0<p['bore']<p['outer']<=5000 or not 0<p['height']<=5000:raise ValueError('dimensions')
    doc=A.newDocument('RoundPart')
    master=doc.addObject('App::VarSet','Parameters')
    keys={'outer':'Outside','bore':'Inside','height':'Thickness'}
    if n:keys.update(pitch='PCD',hole='HoleDia',angle='StartAngle')
    for k,label in keys.items():
        master.addProperty('App::PropertyAngle' if k=='angle' else 'App::PropertyLength',label,'Design')
        setattr(master,label,p[k])
    def cylinder(name,key):
        obj=doc.addObject('Part::Cylinder',name)
        obj.setExpression('Radius','Parameters.'+key+' / 2')
        obj.setExpression('Height','Parameters.Thickness')
        return obj
    result=cylinder('Stock','Outside')
    for i in range(-1,n):
        tool=cylinder('Bore' if i<0 else 'Bolt','Inside' if i<0 else 'HoleDia')
        if i>=0:
            for axis,func in [('x','cos'),('y','sin')]:
                tool.setExpression('Placement.Base.'+axis,'Parameters.PCD / 2 * '+func+'(Parameters.StartAngle + '+str(360*i/n)+' deg)')
        cut=doc.addObject('Part::Cut','Cut')
        cut.Base=result;cut.Tool=tool
        result.Visibility=False;tool.Visibility=False
        result=cut
    def test(sh,h):
        target=math.pi*h/4*(p['outer']**2-p['bore']**2-n*p.get('hole',0)**2)
        if not sh.isValid() or len(sh.Solids)!=1 or abs(sh.Volume-target)>1e-5 or abs(sh.BoundBox.ZLength-h)>1e-5:raise ValueError('Rebuild failed')
    result.Label='Trial'
    doc.recompute()
    test(result.Shape,p['height'])
    folder=Path(out);folder.mkdir()
    name=str(folder/'part.FCStd');doc.saveAs(name);A.closeDocument(doc.Name)
    doc=A.openDocument(name)
    for h in (p['height']+1,p['height']):
        doc.Parameters.Thickness=h
        doc.recompute()
        sh=doc.getObjectsByLabel('Trial')[0].Shape
        test(sh,h)
    step=str(folder/'part.step')
    sh.exportStep(step)
    test(Part.read(step),p['height'])
    (folder/'native.json').write_text(json.dumps(dict(input=p,volume=sh.Volume,depthEditVerified=True),indent=2))
run()
