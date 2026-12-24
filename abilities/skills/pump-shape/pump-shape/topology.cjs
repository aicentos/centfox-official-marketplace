module.exports=m=>{
 const vertices=[],edges=new Map()
 for(let i=0;i<m.v.length;i+=3)vertices.push(m.v.slice(i,i+3).join(','))
 let collapsed=0
 for(let j=0;j<m.t.length;j+=3){
 const t=m.t.slice(j,j+3).map(i=>vertices[i])
 if(new Set(t).size<3){collapsed++;continue}
 t.forEach((x,i)=>{let key=[x,t[(i+1)%3]].sort().join(':');edges.set(key,1+(edges.get(key)||0))})
 }
 return {collapsed,boundary:[...edges.values()].filter(x=>x!==2).length}
}
