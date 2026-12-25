const fs=require('fs'),r=require('./vendor/replicad')
;(async()=>{let oc=await require('./vendor/replicad-opencascadejs')();r.setOC(oc)
let dir=process.argv[2]
let q=await r.importSTEP(new Blob([fs.readFileSync(dir+'/H37.step')]))
await require('./audit.cjs')(dir,JSON.parse(fs.readFileSync(dir+'/mesh.json')),{gap:.1,impeller:90},oc,q)})().catch(e=>{console.error(e);process.exitCode=1})
