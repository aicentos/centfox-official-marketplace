let k=process.argv[2];require('./design.cjs').design(k,require('./parts.json')[k]).then(d=>console.log(d.report)).catch(e=>{console.error(e);process.exitCode=1})
