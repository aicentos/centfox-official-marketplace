import sys,json,math,subprocess,csv,argparse
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from simulate import validate

def variants(c,h):
    d=c['D_mm'];guess=min(115,max(80,d*math.sqrt(c['target_m']/max(h,0.1))))
    return [dict(c,D_mm=round(guess,2)),dict(c,D_mm=round((d+guess)/2,2)),
            dict(c,D_mm=round(guess,2),sweep_deg=35 if c['sweep_deg']!=35 else 50,width_mm=max(4,round(c['width_mm']*.8,2)))]
def rank(rows,target):
    ok=[x for x in rows if x['status']=='候选']
    best=min(ok,key=lambda x:(x['head_m']<target,x['error_m'])) if ok else None
    return dict(target_m=target,best=best and best['case'],reached=bool(best and best['head_m']>=target),rows=rows)
def main():
    p=argparse.ArgumentParser()
    p.add_argument('output',type=Path);p.add_argument('--design',type=Path,default=Path(__file__).with_name('design.json'))
    p.add_argument('--min-efficiency',type=float,default=0)
    p.add_argument('--jobs',type=int,choices=(1,2,3),default=1)
    a=p.parse_args();root=a.output.resolve();c=json.loads(a.design.read_text());validate(c)
    if not 0<=a.min_efficiency<=1 or (a.min_efficiency and 'layers' not in c):p.error('效率下限仅供三维，取值 0 到 1')
    root.mkdir(parents=True)
    def evaluate(pair):
        i,design=pair
        name='fine' if i=='fine' else 'case'+str(i);folder=root/name;par=root/(name+'.json')
        par.write_text(json.dumps(design))
        with (root/(name+'.log')).open('w') as log:
            code=subprocess.call([sys.executable,str(Path(__file__).with_name('simulate.py')),str(folder),'--design',str(par),'--solve']+(['--staged'] if i=='fine' else []),stdout=log,stderr=subprocess.STDOUT)
        def load(k):
            f=folder/(k+'.json')
            return json.loads(f.read_text()) if f.exists() else {}
        r=load('result');h=r.get('head_m')
        valid=code==0 and r.get('accepted_numerically') and all(r['checks'].values()) and h>0
        possible=h is not None and not r.get("exceeds_budget",False) and design['rho']*9.80665*design['flow_m3h']*h/3600<=design['shaft_W']
        return dict(case=name,rotor_to_fluid_W=r.get("rotor_to_fluid_W"),hydraulic_efficiency=r.get("hydraulic_efficiency"),D_mm=design['D_mm'],width_mm=design['width_mm'],sweep_deg=design['sweep_deg'],head_m=h,error_m=None if h is None else abs(h-c['target_m']),status='计算失败' if h is None else '数值未通过' if not valid else '功率超限' if not possible else '候选',profile_id=load('geometry').get('profile_id'))
    rows=[evaluate((0,c))]
    if rows[0]['status']=='候选' and (rows[0]['head_m']<c['target_m'] or (rows[0]['hydraulic_efficiency'] or 0)<a.min_efficiency):
        plans=[]
        for x in variants(c,rows[0]['head_m']):
            if x!=c and x not in plans:validate(x);plans.append(x)
        with ThreadPoolExecutor(a.jobs) as pool:rows.extend(pool.map(evaluate,enumerate(plans,1)))
    for row in rows:
        if row['status']=='候选' and (row['hydraulic_efficiency'] or 0)<a.min_efficiency:row['status']='效率不足'
    result=rank(rows,c['target_m'])
    result['min_efficiency']=a.min_efficiency
    if 'layers' in c:
        from gridcheck import compare
        leader=result['best']
        result.update(best=None,reached=False,screen=leader)
        if leader:
            design=json.loads((root/leader/'design.json').read_text())
            if design['layers']>=12 or design['mesh_mm']<=1.2:
                result['reason']='已到网格参数边界，无法复核'
            else:
                fine=dict(design,mesh_mm=max(1.2,round(design['mesh_mm']*.88,4)),layers=design['layers']+1,iterations=6000)
                row=evaluate(('fine',fine))
                if row['status']=='候选' and (row['hydraulic_efficiency'] or 0)<a.min_efficiency:row['status']='效率不足'
                rows.append(row)
                if row['status']=='候选':
                    try:
                        grid=compare(root/leader,root/'fine')
                        result.update(grid=grid,reached=grid['reached'],best='fine' if grid['reached'] else None)
                        result['reason']='双网格初筛达到' if grid['reached'] else '网格差异超限' if not grid['stable'] else '功率超限' if not grid['budget_ok'] else '扬程不足'
                    except (ValueError,KeyError,OSError) as err:result['reason']='复核失败 '+str(err)
                else:result['reason']='加密复算'+row['status']
        else:result['reason']='无可复算方案'
    (root/'ranking.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
    with (root/'ranking.csv').open('w',encoding='utf-8-sig') as f:
        w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
    print(json.dumps(result,ensure_ascii=False))
    if not result['best']:sys.exit(2)
if __name__=='__main__':main()
