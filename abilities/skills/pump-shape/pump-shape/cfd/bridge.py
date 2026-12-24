"""Read only server-selected case folders inside the local project."""
from pathlib import Path
import sys,re,json,sqlite3
from calibrate import calibrate
root=Path(__file__).resolve().parents[2]
payload=json.loads(Path(sys.argv[1]).read_text())
dirs=[]
for k in payload['versions']:
    if not re.fullmatch(r'v[0-9]+(?:/(?:case[0-3]|fine))?',k):raise ValueError('版本编号错误')
    parts=k.split('/')
    d=(root/'simulations'/parts[0]/'case').joinpath(*parts[1:])
    dirs.append(d)
if not dirs:raise ValueError('缺少仿真版本')
try:
    calibrate(payload['data'].encode(),dirs,Path(sys.argv[2]),root/'library',False)
except sqlite3.IntegrityError:sys.exit("同一型号、版次和试验批次或同一文件已入库，未覆盖原记录。")
except ValueError as e:sys.exit(str(e))
