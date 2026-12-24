const assert=require('node:assert/strict'),{validate}=require('./design.cjs'),parts=require('./parts.json'),{views,infer}=require('./views.cjs'),review=require('./policy.cjs')
assert.throws(()=>validate('shaft',{...parts.shaft,keyLength:90}))
assert.throws(()=>validate('cover',{...parts.cover,pitch:180}))
const db={header:{INSUNITS:4},entities:views('shaft',parts.shaft).map(([x,y,u,v])=>v===undefined?{type:'CIRCLE',center:{x,y},radius:u}:{type:'LINE',startPoint:{x,y},endPoint:{x:u,y:v}})}
assert.deepEqual(infer('shaft',db),parts.shaft)
db.entities[0].endPoint.y+=1
assert.throws(()=>infer('shaft',db))
let kind='cover',r={kind,field:'minLigament',min:1,max:100,edition:'example',source:'example',clause:'1',approvedBy:'example'},q={kind,compatible:true,part:'A',source:'demo',unit:120,setup:0,extra:0}
let pol={rules:[r],quantity:100,options:[q,{...q,part:'B',unit:90,setup:6000},{...q,unit:null}]}
let f=()=>review(kind,parts.cover,pol).quotes
assert.equal(f()[0].part,'A');assert.equal(f()[2].eligible,false)
pol.quantity=500;assert.equal(f()[0].part,'B')
r.min=40;assert.equal(f()[0].eligible,false)
delete r.source;assert.equal(f()[0].eligible,false)
console.log('PASS')
