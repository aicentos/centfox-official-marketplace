const fs=require('fs'),path=require('path'),{randomUUID}=require('crypto'),p=require('./project.cjs')
const run=require('util').promisify(require('child_process').execFile)
const invoke=(s,...args)=>run(process.execPath,[path.join(p.root,'pump-shape',s),...args],{maxBuffer:5e6,timeout:120000})
const key=/^[0-9a-f-]{36}$/
function home(id){
 if(id==='demo'||p.state(id).status!=='完成')throw Error('请先建立项目')
 return path.join(p.folder(id),'files')
}
function list(id){
 const h=home(id)
 return fs.existsSync(h)?fs.readdirSync(h).filter(k=>key.test(k)&&fs.existsSync(path.join(h,k,'entry.json'))).map(k=>JSON.parse(fs.readFileSync(path.join(h,k,'entry.json')))).sort((a,b)=>b.time-a.time):[]
}
async function submit(req,id,kind){
 const h=home(id),k=randomUUID(),dest=path.join(h,k)
 const name=decodeURIComponent(req.headers['x-name']||'').slice(0,160)
 let len=0,chunks=[]
 for await(const chunk of req){len+=chunk.length;if(len>32*1024*1024)throw Error('限 32 MB');chunks.push(chunk)}
 const buf=Buffer.concat(chunks),record={k,kind,name,time:Date.now()}
 if(kind==='done'){
 const t=list(id).find(x=>x.kind==='task'&&x.k===buf.toString())
 if(!t)throw Error('任务不存在')
 t.done=!t.done
 const tmp=path.join(h,t.k,k)
 fs.writeFileSync(tmp,JSON.stringify(t));fs.renameSync(tmp,path.join(h,t.k,'entry.json'));return t
 }
 fs.mkdirSync(dest,{recursive:true})
 const f=x=>path.join(dest,x)
 try{
 if(kind==='task'){
 const text=buf.toString().trim()
 if(!text||text.length>2000)throw Error('请输入 1 至 2000 字')
 record.text=text
 }else if(kind==='dwg'){
 if(!buf.toString('ascii',0,6).match(/^AC10\d\d$/))throw Error('DWG 文件头不匹配')
 fs.writeFileSync(f('input.dwg'),buf)
 await invoke('inspect.mjs',f('input.dwg'),f('info.json'))
 const info=JSON.parse(fs.readFileSync(f('info.json')))
 const plan=await invoke('plan.mjs',f('input.dwg'),f('plan.json'))
 record.warning=(plan.stderr+plan.stdout).trim().slice(0,180)
 record.units=info.units;record.counts=info.counts
 try{const x=JSON.parse((await invoke('dwg-section.mjs',f('input.dwg'))).stdout)
 record.loops=record.warning||x.warnings.length||x.units!==4?0:x.contours.length}catch{record.loops=0}
 }else{
 let source='input.step'
 if(kind==='section'){
 const {index,depth,source:keyId,holes=[]}=JSON.parse(buf)
 const base=list(id).find(x=>x.k===keyId&&x.kind==='dwg')
 if(!base||!Number.isInteger(index)||index<1||index>base.loops||!Number.isFinite(depth)||depth<=0||depth>1000)throw Error('轮廓或深度无效')
 await invoke('dwg-section.mjs',path.join(h,keyId,'input.dwg'),f('solid'),String(index),String(depth),JSON.stringify(holes))
 source='solid/section.step';Object.assign(record,{name:base.name+' · 轮廓 '+index+' · '+depth+' mm',source:keyId})
 }else{
 if(!buf.toString('ascii',0,128).includes('ISO-10303-21'))throw Error('STEP 文件头不匹配')
 fs.writeFileSync(f(source),buf)
 }
 fs.writeFileSync(f('manifest.json'),JSON.stringify({title:'项目参考件',parts:[{file:source,name:'参考实体',group:'导入',type:'参考',color:'#247ca6',offset:[0,0,0]}]}))
 await invoke('part-view.cjs',f('manifest.json'),f('preview'))
 }
 fs.writeFileSync(f('entry.json'),JSON.stringify(record))
 return record
 }catch(e){fs.rmSync(dest,{recursive:true,force:true});throw Error(e.code?'解析失败，请检查实体有效性、轮廓及单位':e.message)}
}
async function prepare(id,k){
 const h=path.join(home(id),k),f=x=>path.join(h,x),entry=list(id).find(x=>x.kind==='dwg'&&x.k===k)
 if(!entry)throw Error('无对应图纸')
 if(!fs.existsSync(f('plan.json'))){
 const tmp=f(randomUUID())
 const plan=await invoke('plan.mjs',f('input.dwg'),tmp)
 entry.warning=(plan.stderr+plan.stdout).trim().slice(0,180)
 if(entry.warning)entry.loops=0
 const data=f(randomUUID());fs.writeFileSync(data,JSON.stringify(entry))
 fs.renameSync(data,f('entry.json'));fs.renameSync(tmp,f('plan.json'))
 }
 return f('plan.json')
}
module.exports={list,submit,home,prepare}
