const fs=require('fs'),path=require('path'),cp=require('child_process'),{randomUUID}=require('crypto')
const root=path.resolve(__dirname,'..'),dir=path.join(root,'projects'),py=process.env.PUMP_PYTHON||'python3',shape=path.join(root,'pump-shape'),cfd=path.join(shape,'cfd')
const read=f=>JSON.parse(fs.readFileSync(f)),exists=fs.existsSync
function status(file){
 const r=read(file)
 if(r.status==='运行中'&&r.pid)try{process.kill(r.pid,0)}catch{r.status='已中断';delete r.stage}
 return r
}
const save=(f,v)=>{const tmp=f+randomUUID();fs.writeFileSync(tmp,JSON.stringify(v,null,2));fs.renameSync(tmp,f)}
function folder(id){if(!/^r[0-9a-f-]{36}$/.test(id))throw Error('版本编号无效');return path.join(dir,id)}
function load(id){
 if(id==='demo')return {id,name:'H37 家用离心泵',project:id,design:read(path.join(root,'versions/v160/design.json')),status:'完成',created:0}
 return status(path.join(folder(id),'revision.json'))
}
const machine=id=>id==='demo'?path.join(root,'versions/v160'):path.join(folder(id),'machine')
function list(){
 const rows=[load('demo')]
 for(const id of exists(dir)?fs.readdirSync(dir):[])if(/^r[0-9a-f-]{36}$/.test(id)&&exists(path.join(folder(id),'revision.json')))rows.push(load(id))
 return rows.sort((a,b)=>b.created-a.created)
}
function state(id){
 const r=load(id),base=machine(id)
 if(r.status!=='完成')return r
 const data={...r,report:read(path.join(base,'report.json')),jobs:[],cost:{}}
 if(id==='demo'){
 data.flow=read(path.join(root,'simulations/axial/result.json'));data.structure=true
 }else{
 const home=folder(id)
 if(exists(path.join(home,'cost.json')))data.cost=read(path.join(home,'cost.json'))
 for(const f of fs.readdirSync(home).filter(x=>/^j[0-9a-f-]{36}$/.test(x))){
 const p=path.join(home,f)
 if(!exists(path.join(p,'job.json')))continue
 const j=status(path.join(p,'job.json'))
 const log=path.join(p,'out/log.simpleFoam')
 if(j.status==='运行中'&&exists(log))j.iteration=Number([...fs.readFileSync(log,'utf8').matchAll(/^Time = (\d+)/gm)].at(-1)?.[1]||0)
 data.jobs.push(j)
 }
 data.jobs.sort((a,b)=>b.created-a.created)
 }
 return data
}
const running=new Set()
async function action(a,wait=false){
 const parent=load(a.id)
 if(parent.status!=='完成')throw Error('请选择已完成版本')
 const build=a.op==='build'
 if(!build&&a.id==='demo')throw Error('示例只读，请先生成自己的版本')
 if(a.op==='price'){
 const dest=path.join(folder(a.id),'cost.json'),cost=exists(dest)?read(dest):{}
 if(!/^p\d{3}$/.test(a.part)||+a.part.slice(1)<1||+a.part.slice(1)>parent.count)throw Error('对象不存在')
 if(a.price==='')delete cost[a.part]
 else{
 if(!/^\d{1,8}(\.\d{1,2})?$/.test(a.price)||!a.source?.trim()||!a.material?.trim())throw Error('填写材料、有效金额及报价依据')
 cost[a.part]={category:String(a.category||'').slice(0,60),spec:String(a.spec||'').slice(0,120),price:a.price,material:a.material.trim(),source:a.source.trim()}
 }
 save(dest,cost);return state(a.id)
 }
 if(!['build','flow','structure','part','optimize'].includes(a.op))throw Error('操作无效')
 if(running.size)throw Error('有任务正在运行，请稍后提交')
 const id=(build?'r':'j')+randomUUID(),home=build?folder(id):path.join(folder(a.id),id)
 const file=path.join(home,build?'revision.json':'job.json'),out=path.join(home,'out'),design={...parent.design}
 const row={id,pid:process.pid,op:a.op,created:Date.now(),parent:a.id,status:'运行中'}
 if(build){
 for(const [k,v] of Object.entries(a.params||{})){
 if(!(Object.hasOwn(design,k)&&Number.isFinite(v)))throw Error('参数无效 '+k)
 design[k]=v
 }
 Object.assign(row,{design,name:(a.name||parent.name).trim().slice(0,60),project:a.name||a.id==='demo'?id:parent.project})
 if(!row.name)throw Error('项目名称不能为空')
 }
 if(a.op==='part'){
 if(!Number.isInteger(a.part)||a.part<1||a.part>parent.count)throw Error('零件编号错误')
 row.part=a.part
 }
 fs.mkdirSync(home,{recursive:true});save(file,row)
 const log=path.join(home,'run.log')
 async function run(exe,...args){
 const fd=fs.openSync(log,'a')
 try{await new Promise((yes,no)=>{
 const job=cp.spawn(exe,args,{cwd:root,stdio:['ignore',fd,fd]})
 job.on('error',no);job.on('close',code=>code===0?yes():no(Error('计算退出 '+code)))
 })}finally{fs.closeSync(fd)}
 }
 async function work(){
 running.add(id)
 try{
 const input=path.join(home,'design.json');save(input,design)
 const python=(s,...args)=>run(py,path.join(cfd,s+'.py'),...args)
 const node=(s,...args)=>run(process.execPath,path.join(shape,s+'.cjs'),...args)
 if(build){
 if(Object.keys(design).every(k=>design[k]===parent.design[k])){
 row.stage='复制同版装配';save(file,row)
 fs.mkdirSync(machine(id))
 for(const f of fs.readdirSync(machine(a.id)))if(/^(H37.*\.(step|dwg|dxf|html|csv|png|json)|audit\.json|design\.json|report\.json|interfaces\.json|geometry\.json|lint\.json)$/.test(f))fs.copyFileSync(path.join(machine(a.id),f),path.join(machine(id),f))
 if(a.id==='demo'){
 const html=path.join(machine(id),'H37.html')
 fs.writeFileSync(html,fs.readFileSync(html,'utf8').replace("link('review18/review.html','结构试算及剖面');link('review18/holes.csv','孔位表');",''))
 }
 }else{
 row.stage='生成水力实体';save(file,row)
 await python('simulate',out,'--design',input)
 row.stage='装配、干涉检查与出图';save(file,row)
 await node('integrate',out,machine(id))
 }
 row.count=read(path.join(machine(id),'report.json')).objects
 }else if(a.op==='part'){
 fs.mkdirSync(out);await node('cad',path.join(machine(a.id),'H37.step'),out,String(row.part))
 }else if(a.op==='structure'){
 await python('engineering',machine(a.id),path.join(cfd,'demo18.json'),out)
 }else if(a.op==='optimize'){
 await python('optimize',out,'--design',input)
 }else{
 await python('simulate',out,'--design',input,'--solve')
 if(read(path.join(out,'geometry.json')).profile_id!==parentProfile())throw Error('几何版本不一致')
 }
 row.status='完成'
 }catch(e){row.status='未通过';row.error=e.message+' '+fs.readFileSync(log,'utf8').slice(-260)}
 finally{
 if(a.op==='flow'&&exists(path.join(out,'result.json'))&&read(path.join(out,'geometry.json')).profile_id===parentProfile())row.result=read(path.join(out,'result.json'))
 if(row.result&&!row.result.accepted_numerically)row.error='未通过数值检查，失败项 '+Object.keys(row.result.checks).filter(k=>!row.result.checks[k]).join(', ')
 row.ranking=a.op==='optimize'&&exists(path.join(out,'ranking.json'))
 delete row.stage;save(file,row);running.delete(id)
 }
 function parentProfile(){return read(path.join(machine(a.id),'report.json')).profile}
 }
 const task=work();if(wait)await task
 return row
}
module.exports={list,state,action,folder,machine,root,py,running}
if(require.main===module)(async()=>{
 const [op,id,arg]=process.argv.slice(2)
 const value=op==='inbox'?require('./files.cjs').list(id).filter(x=>x.kind==='task'&&!x.done):op==='list'?list():op==='show'?state(id):await action({...JSON.parse(arg||'{}'),id,op},true)
 console.log(JSON.stringify(value,null,2));if(value.status==='未通过')process.exitCode=2
})().catch(e=>{console.error(e.message);process.exitCode=1})
