const fs=require('fs'),cp=require('child_process'),path=require('path'),dir=fs.mkdtempSync(path.join(require('os').tmpdir(),'test10-'))
function run(...args){const r=cp.spawnSync(process.execPath,['job.mjs',...args],{cwd:__dirname,encoding:'utf8'});if(r.status)throw Error(r.stderr.slice(-500))}
for(let [kind,params] of Object.entries(require('./parts.json'))){
let f=dir+'/'+kind+'.json',out=dir+'/'+kind
fs.writeFileSync(f,JSON.stringify({kind,params,confirm:true}));run(f,out)
if(fs.existsSync(out+'/part.dwg'))run(f,out+'2',out+'/part.dwg')
console.log('PASS',kind)}
console.log(dir)
