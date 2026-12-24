import os,subprocess,math,re,shutil,json
from pathlib import Path
def write(file,body,kind='dictionary'):
    p=Path(file); p.parent.mkdir(exist_ok=True)
    p.write_text('FoamFile\n{ version 2.0; format ascii; class '+kind+'; object '+p.name+'; }\n'+body+'\n')
def prepare(c):
    q=c['flow_m3h']/3600; omega=c['rpm']*math.pi/30
    write('system/controlDict',f"""application simpleFoam;
startFrom startTime; startTime 0; stopAt endTime; endTime {c['iterations']};
deltaT 1; writeControl timeStep; writeInterval {c['iterations']};
writeFormat ascii; writePrecision 10; writeCompression off; runTimeModifiable false;""")
    write('system/fvSchemes',"""ddtSchemes { default steadyState; }
gradSchemes { default Gauss linear; }
divSchemes { default none; div(phi,U) bounded Gauss upwind; div(phi,k) bounded Gauss upwind; div(phi,epsilon) bounded Gauss upwind; div((nuEff*dev2(T(grad(U))))) Gauss linear; }
laplacianSchemes { default Gauss linear limited 0.5; }
interpolationSchemes { default linear; }
snGradSchemes { default limited 0.5; }
wallDist { method meshWave; }""")
    write('system/fvSolution',"""solvers {
p { solver GAMG; smoother GaussSeidel; tolerance 1e-8; relTol 0.001; }
"(U|k|epsilon)" { solver smoothSolver; smoother symGaussSeidel; tolerance 1e-8; relTol 0.1; }
}
SIMPLE { nNonOrthogonalCorrectors 1; }
relaxationFactors { fields { p 0.25; } equations { U 0.55; k 0.5; epsilon 0.5; } }""")
    write('constant/transportProperties',f"transportModel Newtonian; nu [0 2 -1 0 0 0 0] {c['nu']};")
    write('constant/turbulenceProperties','simulationType RAS; RAS { RASModel kEpsilon; turbulence on; printCoeffs on; }')
    write('system/topoSetDict',"""actions (
{ name rotor; type cellSet; action new; source cylinderToCell;
sourceInfo { p1 (0 0 -0.1); p2 (0 0 0.1); radius %g; } }
{ name rotor; type cellZoneSet; action new; source setToCellZone; sourceInfo { set rotor; } }
);"""%((c['D_mm']/2+2.5)/1000))
    write('constant/MRFProperties',f"""MRF1 {{ cellZone rotor; active yes; nonRotatingPatches (inlet);
origin (0 0 0); axis (0 0 1); omega {omega}; }}""")
    def field(name,units,val,enter,leave,wall):
        write('0/'+name,f"""dimensions [{units} 0 0 0 0];
internalField uniform {val};
boundaryField {{
 inlet {{ type {enter}; }}
 outlet {{ type {leave}; }}
 "(blades|casing)" {{ type {wall}; }}
 sides {{ type empty; }}
}}""",'volVectorField' if name=='U' else 'volScalarField')
    field('p','0 2 -2','0','zeroGradient','fixedValue; value uniform 0','zeroGradient')
    field('U','0 1 -1','(0 0 0)',f'flowRateInletVelocity; volumetricFlowRate constant {q}; value uniform (0 0 0)','pressureInletOutletVelocity; value uniform (0 0 0)','fixedValue; value uniform (0 0 0)')
    for name,dims,val,wall in [('k','0 2 -2',0.01,'kqRWallFunction'),('epsilon','0 2 -3',0.108,'epsilonWallFunction'),('nut','0 2 -1',0,'nutkWallFunction')]:
        typ='calculated' if name=='nut' else 'fixedValue'
        out='calculated' if name=='nut' else 'inletOutlet; inletValue uniform '+str(val)
        field(name,dims,val,f'{typ}; value uniform {val}',f'{out}; value uniform {val}',f'{wall}; value uniform {val}')
    if 'layers' in c:
        f=Path("system/fvSolution")
        f.write_text(f.read_text().replace("U 0.55; k 0.5; epsilon 0.5","U 0.33; k 0.35; epsilon 0.35").replace("p 0.25","p 0.18"))
        for f in Path('0').iterdir():
            f.write_text(f.read_text().replace('blades|casing','blades|casing|hub').replace(' sides { type empty; }',''))
        f=Path('constant/MRFProperties')
        f.write_text(f.read_text().replace('(inlet)','(inlet casing)'))
        with open('system/controlDict','a') as out:
            out.write("""
functions
{
    torque
    {
        type forces;
        libs ("libforces.so");
        patches (blades hub);
        rho rhoInf;
        rhoInf %g;
        CofR (0 0 0);
        writeControl timeStep;
        writeInterval 10;
        log false;
    }
}
"""%c['rho'])
def run(cmd):
    dest=Path('log.'+cmd.split()[0])
    with dest.open('w') as out:
        app=os.environ.get("PUMP_FOAM")
        subprocess.run(([app,"-c",cmd] if app else cmd.split()),stdout=out,stderr=subprocess.STDOUT,check=True)
    return dest.read_text()
def solve(c,staged=False):
    run('gmshToFoam fluid.msh')
    p=Path('constant/polyMesh/boundary');s=p.read_text()
    for name,kind in [('blades','wall'),('casing','wall'),(('hub','wall') if 'layers' in c else ('sides','empty'))]:
        s,n=re.subn(r'(\b'+name+r'\s*\{\s*type\s+)\w+;',r'\g<1>'+kind+';',s)
        if n!=1:raise ValueError(name)
    p.write_text(s)
    run('topoSet')
    meshlog=run('checkMesh')
    if 'Mesh OK' not in meshlog:raise ValueError('checkMesh failed')
    if 'layers' in c:
        if '3 solution' not in meshlog:raise ValueError('非三维网格')
        vol=float(re.search(r'Total volume = ([0-9e.+-]+)',meshlog)[1].rstrip('.'))*1e9
        if abs(vol/json.loads(Path('geometry.json').read_text())['fluid_mm3']-1)>1e-4:raise ValueError('流道体积不符')
    if staged:
        total=c['iterations']
        if 'layers' not in c or total<2000:raise ValueError('分阶段仅支持三维且至少 2000 次')
        ctrl=Path('system/controlDict');original=ctrl.read_text()
        ctrl.write_text(original.replace('endTime '+str(total),'endTime '+str(total-1000)).replace('writeInterval '+str(total)+';','writeInterval '+str(total-1000)+';'))
        run('simpleFoam')
        Path('log.simpleFoam').rename('log.stage1')
        ctrl.write_text(original.replace('startFrom startTime','startFrom latestTime'))
        f=Path('system/fvSolution')
        f.write_text(f.read_text().replace('U 0.33','U 0.24').replace('p 0.18','p 0.12'))
    run('simpleFoam')
    if staged:
        f=Path('log.simpleFoam')
        f.write_text(Path('log.stage1').read_text()+f.read_text())
    Path('case.foam').touch()
