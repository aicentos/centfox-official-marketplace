const fs=require('fs'),path=require('path')
module.exports=()=>{
const roots=[process.env.PUMP_FC_ROOT,'/Applications/FreeCAD.app/Contents/Resources','/Volumes/FreeCAD/FreeCAD.app/Contents/Resources']
if(process.platform==='win32'){
for(let folder of [process.env.ProgramFiles,path.join(process.env.LOCALAPPDATA||'','Programs')].filter(Boolean)){
try{for(let sub of fs.readdirSync(folder).filter(n=>/^freecad/i.test(n)).sort().reverse())roots.push(path.join(folder,sub))}catch{}}
}
for(let home of roots.filter(Boolean)){
if(home.endsWith('.app'))home=path.join(home,'Contents','Resources')
const py=path.join(home,'bin',process.platform==='win32'?'python.exe':'python')
if(fs.existsSync(py)&&fs.existsSync(path.join(home,'lib')))return {home,py}
}
throw Error('没有找到 FreeCAD。需要 FCStd 时请安装 FreeCAD，或设置 PUMP_FC_ROOT 指向含 bin、lib 的目录。')
}
