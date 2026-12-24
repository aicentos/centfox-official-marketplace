const fs=require('fs'),path=require('path'),cp=require('child_process')
let [src,out,h]=process.argv.slice(2)
if(!src||!out||!(Number(h)>0)||fs.existsSync(out))throw Error('Usage: node freecad.cjs section.json NEW_FOLDER DEPTH_MM')
let {home,py}=require('./find.cjs')()
let env={...process.env,PYTHONPATH:[path.join(home,'lib'),path.join(home,'bin')].join(path.delimiter)}
if(process.platform==='darwin')env.PYTHONHOME=home
let res=cp.spawnSync(py,[path.join(__dirname,'rebuild.py'),path.resolve(src),path.resolve(out),h],{env,stdio:'inherit',timeout:120000})
if(res.status!==0||!fs.existsSync(path.join(out,'native.json')))throw Error(String(res.error||'FreeCAD verification failed'))
console.log(fs.readFileSync(path.join(out,'native.json'),'utf8'))
