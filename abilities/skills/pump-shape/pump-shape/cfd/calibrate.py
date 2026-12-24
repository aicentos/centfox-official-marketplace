"""Bind measured data to one model revision, use a separate holdout, store provenance."""
import argparse,csv,hashlib,io,json,math,re,sqlite3
from pathlib import Path

def sha(data):return hashlib.sha256(data).hexdigest()
def readcases(dirs):
    cases={};common=None
    for folder in dirs:
        def read(k):return json.loads((folder/(k+'.json')).read_text())
        c=read('design');g=read('geometry');r=read('result')
        for fname in ['design.json','fluid.msh','impeller.step','volute.step','hydraulic.step','fluid.step']:
            if sha((folder/fname).read_bytes())!=g['sha256'][fname]:raise ValueError('文件与记录不匹配 '+fname)
        if sha((folder/'profiles.json').read_bytes())!=g['profile_id']:raise ValueError('轮廓不匹配')
        q=c.pop('flow_m3h');h=r['head_m']
        if not (r['accepted_numerically'] and all(r['checks'].values()) and math.isfinite(h) and h>0 and abs(r['flow_in_m3h']-q)<.001*q):raise ValueError('未通过数值检查')
        cfg=dict(profile=g['profile_id'],settings=c)
        if common is not None and cfg!=common:raise ValueError('不可混用不同几何、介质、转速或计算设置')
        if q in cases:raise ValueError('计算点重复')
        common=cfg
        cases[q]=(h,sha((folder/'result.json').read_bytes()))
    return common,cases

def calibrate(raw,dirs,out,library,demo=False):
    common,cases=readcases(dirs)
    rows=[];identity=None;used=set()
    data=csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))
    if data.fieldnames!=['product','revision','test_id','profile_id','rpm','flow_m3h','head_m','split']:raise ValueError('请按模板填写表头')
    for x in data:
        key=tuple(x[k].strip() for k in ('product','revision','test_id'))
        if any(not re.fullmatch(r'[\w][\w.\-]{0,63}',v) for v in key):raise ValueError('编号不合法')
        if identity and identity!=key:raise ValueError('一次只导入同一型号、版次和试验批次')
        identity=key
        if x['profile_id']!=common['profile'] or float(x['rpm'])!=common['settings']['rpm']:raise ValueError('模型标识或转速不符')
        q=float(x['flow_m3h']);h=float(x['head_m']);split=x['split']
        if q not in cases or q in used or not math.isfinite(h) or h<=0 or split not in ('fit','check'):raise ValueError('流量未匹配、重复或数据不合法')
        used.add(q)
        rows.append(dict(flow_m3h=q,test_m=h,raw_m=cases[q][0],split=split,result_sha256=cases[q][1]))
    train=[x for x in rows if x['split']=='fit'];hold=[x for x in rows if x['split']=='check']
    if len(train)<2 or not hold:raise ValueError('最少两个拟合点及一个独立留出点')
    lo,hi=min(t['flow_m3h'] for t in train),max(t['flow_m3h'] for t in train)
    if any(not lo<x['flow_m3h']<hi for x in hold):raise ValueError('禁止外推，请将验证点放在拟合区间内')
    slope=sum(t['raw_m']*t['test_m'] for t in train)/sum(t['raw_m']**2 for t in train)
    for x in rows:
        x['adjusted_m']=x['raw_m']*slope
        x['error_m']=x['adjusted_m']-x['test_m']
    def scores(k):
        e=[abs(x[k]-x['test_m']) for x in hold]
        return dict(mae_m=sum(e)/len(e),rmse_m=math.sqrt(sum(a*a for a in e)/len(e)),mape_pct=100*sum(a/x['test_m'] for a,x in zip(e,hold))/len(e))
    result=dict(product=identity[0],revision=identity[1],test_id=identity[2],demo=demo,source_sha256=sha(raw),configuration=common,scale=slope,flow_range=[lo,hi],before=scores('raw_m'),after=scores('adjusted_m'),rows=rows,approved=False)
    out.mkdir(parents=True)
    library.mkdir(exist_ok=True,parents=True)
    db=library/('synthetic.sqlite' if demo else 'factory.sqlite')
    with sqlite3.connect(db) as conn:
        conn.execute('CREATE TABLE IF NOT EXISTS curves(product TEXT,revision TEXT,test_id TEXT,profile TEXT,source_sha TEXT UNIQUE,source BLOB,report TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(product,revision,test_id))')
        conn.execute('INSERT INTO curves VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP)',(*identity,common['profile'],sha(raw),raw,json.dumps(result,ensure_ascii=False,allow_nan=False)))
        (out/'calibration.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
        with (out/'errors.csv').open('w',encoding='utf-8-sig') as f:
            w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
    return result
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('csv',type=Path);p.add_argument('out',type=Path);p.add_argument('cases',nargs='+',type=Path)
    p.add_argument('--library',type=Path,default=Path(__file__).resolve().parents[2]/'library');p.add_argument('--demo',action='store_true')
    a=p.parse_args();print(json.dumps(calibrate(a.csv.read_bytes(),a.cases,a.out,a.library,a.demo),ensure_ascii=False))
