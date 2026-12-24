from pathlib import Path
import json,numpy as np
def write(points,faces,owner,neighbour,P,U,c,passed):
    # Each extruded prism has two triangular end faces, even next to the inlet.
    ends=np.empty((len(P),2,3,3));count=np.zeros(len(P),dtype=int)
    for i,f in enumerate(faces):
        if len(f)!=3:continue
        for j in ([owner[i],neighbour[i]] if i<len(neighbour) else [owner[i]]):
            ends[j,count[j]]=points[f]*1000
            count[j]+=1
    if not np.all(count==2):raise ValueError('期望棱柱单元')
    z=ends[:,:,:,2].mean(axis=(1,2)).round(5)
    # Match triangle vertices by minimum total planar displacement.
    from itertools import permutations
    a=ends[:,0,:,:2];b=ends[:,1,:,:2]
    options=list(permutations(range(3)))
    cost=np.array([np.square(a-b[:,p,:]).sum(axis=(1,2)) for p in options])
    for i,p in enumerate(options):
        sel=cost.argmin(axis=0)==i
        b[sel]=b[sel][:,p,:]
    coords=((a+b)/2).reshape(len(P),6)
    data=np.column_stack([coords,P*c['rho']/1000,np.linalg.norm(U,axis=1),U[:,2]])
    layers=[dict(z=float(k),tri=data[z==k].round(4).tolist()) for k in np.unique(z)]
    record=dict(layers=layers,passed=passed,design=c)
    Path('sections.html').write_text(Path(__file__).with_name('sections.tpl').read_text().replace('FIELD_DATA',json.dumps(record,separators=(',',':'),allow_nan=False)))
    return data,z
