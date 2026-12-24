"""Linear T4 isotropic solids. N mm MPa. Constant element stresses."""
import numpy as np
import gmsh as g
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

def solve(part,kind,d,c,dest):
    o=g.model.occ
    for key in ('MeshSizeMin','MeshSizeMax'):g.option.setNumber('Mesh.'+key,c['mesh_mm'])
    g.option.setNumber('Mesh.MeshSizeExtendFromBoundary',0)
    g.model.mesh.generate(3)
    tags,coord,_=g.model.mesh.getNodes()
    ids=np.full(int(tags.max())+1,-1,int);ids[tags]=np.arange(len(tags))
    x=coord.reshape(-1,3)
    t=ids[g.model.mesh.getElementsByType(4,part)[1]].reshape(-1,4)
    assert len(t)>0 and t.min()>=0
    a=x[t];jac=a[:,1:]-a[:,:1]
    vol=np.linalg.det(jac)/6
    if vol.min()<=0:raise ValueError('非正体积')
    delta=abs(vol.sum()/o.getMass(3,part)-1)
    if delta>.03:raise ValueError('网格体积偏差超过3%')
    grad=np.linalg.inv(jac).transpose(0,2,1)
    grad=np.concatenate([-grad.sum(axis=1,keepdims=True),grad],1)
    B=np.zeros((len(t),6,12))
    for i in range(3):B[:,i,i::3]=grad[:,:,i]
    for k,(i,j) in enumerate([(0,1),(1,2),(2,0)],3):
        B[:,k,i::3]=grad[:,:,j];B[:,k,j::3]=grad[:,:,i]
    nu=c['nu'];E=c['E_MPa']
    D=np.eye(6);D[:3,:3]+=nu/(1-2*nu);D[3:,3:]*=.5;D*=E/(1+nu)
    ke=(B.transpose(0,2,1)@D@B)*vol[:,None,None]
    ix=(3*t[:,:,None]+np.arange(3)).reshape(-1,12)
    K=coo_matrix((ke.ravel(),(np.repeat(ix,12,axis=1).ravel(),np.tile(ix,(1,12)).ravel())),shape=(x.size,x.size)).tocsr()
    f=np.zeros_like(x);clamp=[];pressure=0
    for _,s in g.model.getBoundary([(3,part)],oriented=False):
        faces=ids[g.model.mesh.getElementsByType(2,s)[1]].reshape(-1,3)
        if not len(faces):continue
        pts=x[faces];r=np.hypot(pts[:,:,1],pts[:,:,2]-d['axis'])
        if kind=='cover':
            if np.allclose(pts[:,:,0],d['front']-.6,atol=1e-5):
                area=np.linalg.norm(np.cross(pts[:,1]-pts[:,0],pts[:,2]-pts[:,0]),axis=1)/2
                pressure+=area.sum()
                for i in range(3):np.add.at(f[:,0],faces[:,i],-area*c['pressure_MPa']/3)
            if g.model.getType(2,s)=='Cylinder' and r.min()>d['boltPCD']/2-4 and r.max()<d['boltPCD']/2+4:clamp.append(faces.ravel())
        elif g.model.getType(2,s)=='Cylinder' and np.allclose(r,7.5,atol=1.e-4):clamp.append(faces.ravel())
    if kind=='cover':
        if len(clamp)!=6 or pressure<=0:raise ValueError('孔或载荷面错误')
    else:
        acc=a.mean(axis=1)-[0,0,d['axis']];acc[:,0]=0
        force=acc*(d['rpm']*np.pi/30)**2*c['density_kgm3']*1e-12*vol[:,None]
        for i in range(4):np.add.at(f,t[:,i],force/4)
    fixed=np.unique(np.concatenate(clamp))
    free=np.ones_like(x,bool);free[fixed]=False;free=free.ravel()
    u=np.zeros(x.size);u[free]=spsolve(K[free][:,free],f.ravel()[free])
    residual=np.linalg.norm((K@u-f.ravel())[free])/np.linalg.norm(f)
    if not residual<1e-6:raise ValueError('平衡误差')
    stress=(D@B@u[ix][:,:,None])[:,:,0]
    vm=np.sqrt(.5*((stress[:,:3]-np.roll(stress[:,:3],1,axis=1))**2).sum(1)+3*(stress[:,3:]**2).sum(1))
    plot(dest/(kind+".png"),x,t,vm)
    return dict(nodes=len(x),elements=len(t),volume_error=float(delta),residual=float(residual),
      fixed_nodes=len(fixed),axial_N=float(f[:,0].sum()),max_mm=float(np.linalg.norm(u.reshape(-1,3),axis=1).max()),
      peak_MPa=float(vm.max()),element_p95_MPa=float(np.percentile(vm,95)))

def plot(path,x,t,vm):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    import matplotlib.tri as tri
    # Keep only exterior triangles, paint far to near along shaft axis.
    faces=t[:,[[0,1,2],[1,2,3],[0,2,3],[0,1,3]]].reshape(-1,3)
    _,i,count=np.unique(np.sort(faces,axis=1),axis=0,return_index=True,return_counts=True)
    i=i[count==1]
    i=i[np.argsort(x[faces[i],0].mean(1))]
    fig,ax=plt.subplots(figsize=(6,5))
    m=ax.tripcolor(tri.Triangulation(x[:,1],x[:,2],faces[i]),facecolors=vm[i//4],cmap='viridis',vmin=0,vmax=np.percentile(vm,99))
    fig.colorbar(m,ax=ax,label='von Mises / MPa',extend='max')
    ax.set_aspect('equal');ax.axis('off')
    fig.savefig(path,dpi=150,bbox_inches='tight');plt.close(fig)
