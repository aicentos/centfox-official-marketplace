const {spawnSync}=require('child_process')
const {py}=require('./project.cjs')
const mods=spawnSync(py,['-c','import gmsh,numpy,shapely,matplotlib; print("CAD"); import scipy; print("FEM")'],{timeout:20000,encoding:'utf8'})
const ok=k=>mods.stdout?.includes(k)||false
const check=(exe,args)=>spawnSync(exe,args,{timeout:10000}).status===0
const foam=process.env.PUMP_FOAM?check(process.env.PUMP_FOAM,['-c','command -v simpleFoam && command -v gmshToFoam && command -v topoSet && command -v checkMesh']):['simpleFoam','gmshToFoam','topoSet','checkMesh'].every(k=>check(k,['-help']))
console.log(JSON.stringify({'建模依赖':ok('CAD'),'结构依赖':ok('FEM'),'水力求解器':foam,'Sculta':check(process.env.SCULTA_BIN||'sculta',['--version'])}))
