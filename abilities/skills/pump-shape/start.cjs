const http=require('http'),fs=require('fs'),path=require('path'),write=require('./pump-shape/write.cjs')
const server=http.createServer(async(req,res)=>{
const host='127.0.0.1:'+server.address().port
if(req.headers.host!==host)return res.writeHead(403).end()
if(req.url==='/'||req.url.startsWith('/studio/'))return require('./studio/server.cjs')(req,res,host)
if(req.url.startsWith('/sim/'))return require('./sim.cjs')(req,res,host)
if(req.url.startsWith('/v12/'))return require('./v12.cjs')(req,res,host)
if(req.method==='GET'&&req.url==='/assembly'){res.setHeader('Content-Type','text/html; charset=utf-8');return fs.createReadStream(path.join(__dirname,'H37.html')).pipe(res)}
if(!['/classic','/write'].includes(req.url)){if(req.url==='/')req.url='/work';return require('./workshop.cjs')(req,res,host).catch(()=>res.writeHead(500).end())}
if(req.method==='GET'&&req.url==='/classic'){res.setHeader('Content-Type','text/html; charset=utf-8');return fs.createReadStream(path.join(__dirname,'design6.html')).pipe(res)}
if(req.method!=='POST'||req.url!=='/write'||req.headers.origin!=='http://'+host||req.headers['x-design']!=='6')return res.writeHead(403).end()
try{let chunks=[],len=0;for await(let b of req){if((len+=b.length)>6000000)throw Error('文件过大');chunks.push(b)}
const data=write(Buffer.concat(chunks).toString());res.setHeader('Content-Type','application/octet-stream');res.end(data)
}catch(e){res.writeHead(400);res.end(String(e).slice(0,250))}})
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'))
