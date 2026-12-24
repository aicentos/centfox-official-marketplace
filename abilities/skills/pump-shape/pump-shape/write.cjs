const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process')
function write(text){
let src=text.trim().split(/\r?\n/).map(s=>s.trim()),i=src.indexOf('ENTITIES')+1,j=src.indexOf('ENDSEC',i)-1
if(i<=0||j<=i||j-i>400000||src[src.indexOf('$INSUNITS')+2]!=='4')throw Error('需要本工具生成的毫米 DXF')
let rows=[],id=256
for(;i<j;i+=2){
let k=Number(src[i]),v=src[i+1]
if(k===0&&!['LINE','ARC','CIRCLE'].includes(v)||k===8&&!['FRONT','TOP','LIMIT','PROFILE','DEPTH','XY','XZ','YZ'].includes(v)||k===100&&!['AcDbEntity','AcDbLine','AcDbCircle','AcDbArc'].includes(v)||![0,5,8,100,10,20,30,11,21,31,40,50,51].includes(k)||![0,5,8,100].includes(k)&&!Number.isFinite(Number(v)))throw Error('只接受页面生成的几何数据')
if(k===5)continue
rows.push(k,v)
if(k===0)rows.push(5,(id++).toString(16).toUpperCase(),330,'17')
}
const s=fs.readFileSync(path.join(__dirname,'layout.dxf'),'utf8').replace(/\$HANDSEED\s+5\s+5A/,'$HANDSEED\n  5\n'+id.toString(16)).replace('@@@',rows.join('\n')+'\n')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pump-'))
try{fs.writeFileSync(path.join(dir,'a.dxf'),s)
let exe=process.platform==='darwin'&&process.arch==='arm64'?path.join(__dirname,'dxf2dwg-mac'):process.platform==='win32'?path.join(__dirname,'win','dxf2dwg.exe'):'dxf2dwg'
let res=cp.spawnSync(exe,['-a','r2000','-o','a.dwg','a.dxf'],{cwd:dir,timeout:25000})
if(res.status!==0)throw Error(String(res.error||res.stderr))
let data=fs.readFileSync(path.join(dir,'a.dwg'));if(data.toString('ascii',0,6)!=='AC1015')throw Error('DWG 头错误')
return data
}finally{fs.rmSync(dir,{recursive:true,force:true})}}
module.exports=write
if(require.main===module)fs.writeFileSync(process.argv[3],write(fs.readFileSync(process.argv[2],'utf8')),{flag:'wx'})
