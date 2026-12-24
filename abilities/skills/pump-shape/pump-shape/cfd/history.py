from pathlib import Path
import json,sqlite3,sys
db=Path(__file__).resolve().parents[2]/'library'/'factory.sqlite'
rows=[]
if db.exists():
    with sqlite3.connect(db.as_uri()+'?mode=ro',uri=True) as con:
        for created,raw in con.execute('SELECT created,report FROM curves ORDER BY created DESC LIMIT 100'):
            v=json.loads(raw)
            rows.append(dict(created=created,product=v['product'],revision=v['revision'],test_id=v['test_id'],profile=v['configuration']['profile'],scale=v['scale'],before=v['before'],after=v['after']))
print(json.dumps(rows))
