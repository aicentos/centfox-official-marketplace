"""Revision-bound cost and worst-case shaft fit records. Uses only Python stdlib."""
import argparse,csv,hashlib,io,json,sqlite3,re
from decimal import Decimal as D
from pathlib import Path

def digest(data):return hashlib.sha256(data).hexdigest()
def identity(folder):
    report=json.loads((folder/'report.json').read_bytes())
    items=list(csv.reader(io.StringIO((folder/'H37-sizes.csv').read_text(encoding='utf-8-sig'))))[1:]
    if len(items)!=report['objects'] or len(set(x[0] for x in items))!=len(items):raise ValueError('对象清单异常')
    return report,items,digest((folder/'H37.step').read_bytes())

def template(folder,out):
    report,items,sha=identity(folder)
    with out.open('x',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow(['step_sha256','object','name','material','amount_CNY','quote_ref'])
        for item in items:w.writerow([sha,item[0],item[2],'','',''])

def number(x):
    if not re.fullmatch(r'-?[0-9]{1,10}(?:\.[0-9]{1,6})?',x):raise ValueError('需要十进制数')
    return D(x)

def record(folder,file,product,revision,fit,db):
    report,items,sha=identity(folder)
    raw=file.read_bytes()
    reader=csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))
    if reader.fieldnames!=['step_sha256','object','name','material','amount_CNY','quote_ref']:raise ValueError('表头错误')
    remaining={x[0]:x[2] for x in items}
    costs=[];missing=[]
    for row in reader:
        k=row['object']
        if None in row or None in row.values() or row['step_sha256']!=sha or k not in remaining or remaining.pop(k)!=row['name']:raise ValueError('版本、编号或名称不匹配')
        if not row['amount_CNY'].strip():
            missing.append(k);continue
        price=number(row['amount_CNY'])
        if price<0 or price!=price.quantize(D('.01')) or not all(row[s].strip() for s in ('material','quote_ref')):raise ValueError('金额需非负且精确到分，材料和报价依据必填')
        costs.append(price)
    if remaining:raise ValueError('对象缺失')
    fit_info=None
    if fit:
        hl,hu,sl,su=map(number,fit[:4])
        if hl>hu or sl>su or not fit[4].strip():raise ValueError('偏差上下限或依据错误')
        m=report['mechanical']
        nominal=D(str(m['shaftHole_mm']))-D(str(m['shaft_OD_mm']))
        lo,hi=nominal+hl-su,nominal+hu-sl
        fit_info=dict(deviations_mm=fit[:4],reference=fit[4],min_mm=str(lo),max_mm=str(hi),
                      fit='间隙' if lo>0 else '过盈' if hi<0 else '含零间隙或过渡')
    for key in [product,revision]:
        if not re.fullmatch(r'[\w][\w.-]{0,63}',key):raise ValueError('型号或版次非法')
    summary=dict(product=product,revision=revision,profile=report['profile'],step_sha256=sha,
                 source_sha256=digest(raw),priced=len(costs),missing=missing,subtotal_CNY=str(sum(costs,D('0.00'))),
                 total_CNY=None if missing else str(sum(costs)),shaft_fit=fit_info,approved=False)
    db.parent.mkdir(parents=True,exist_ok=True)
    with sqlite3.connect(db) as con:
        con.execute('CREATE TABLE IF NOT EXISTS revisions(product TEXT,revision TEXT,profile TEXT,source BLOB,summary TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(product,revision))')
        con.execute('INSERT INTO revisions VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)',(product,revision,report['profile'],raw,json.dumps(summary,ensure_ascii=False)))
    return summary

def query(db,product):
    with sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True) as con:
        rows=[]
        for raw in con.execute('SELECT summary FROM revisions WHERE product=? ORDER BY rowid',(product,)):
            v=json.loads(raw[0]);v['test_batches']=[]
            if con.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='curves'").fetchone():
                v['test_batches']=[x[0] for x in con.execute('SELECT test_id FROM curves WHERE product=? AND revision=? AND profile=?',(product,v['revision'],v['profile']))]
            v['delta_from_first_CNY']=str(D(v['total_CNY'])-D(rows[0]['total_CNY'])) if rows and rows[0]['total_CNY'] and v['total_CNY'] else None
            rows.append(v)
        return rows

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--db',type=Path,default=Path(__file__).resolve().parents[2]/'library/factory.sqlite')
    sub=ap.add_subparsers(dest='action',required=True)
    for cmd in ('template','record','history'):
        p=sub.add_parser(cmd)
        if cmd!='history':
            p.add_argument('folder',type=Path);p.add_argument('csv',type=Path)
        if cmd!='template':p.add_argument('product')
        if cmd=='record':
            p.add_argument('revision');p.add_argument('--fit',nargs=5,metavar=('HOLE_LOW','HOLE_HIGH','SHAFT_LOW','SHAFT_HIGH','REF'))
    a=ap.parse_args()
    if a.action=='template':template(a.folder,a.csv)
    else:
        v=query(a.db,a.product) if a.action=='history' else record(a.folder,a.csv,a.product,a.revision,a.fit,a.db)
        print(json.dumps(v,ensure_ascii=False,indent=2))
