import csv,json,tempfile,sqlite3,unittest
from pathlib import Path
from review import template,record,query
from gridcheck import compare
from optimize import rank,variants
root=Path(__file__).resolve().parents[2]
class Review(unittest.TestCase):
    def test_prices(self):
        with tempfile.TemporaryDirectory() as d:
            a=root/'versions/v160';b=Path(d)/'test.csv';db=Path(d)/'demo.sqlite'
            template(a,b)
            s=record(a,b,'demo','A',None,db)
            self.assertIsNone(s['total_CNY'])
            self.assertEqual(len(s['missing']),138)
            with b.open(encoding='utf-8-sig') as f:rows=list(csv.reader(f))
            for rev,price in [('B','1.00'),('C','1.50')]:
                for row in rows[1:]:row[3:]=['demo',price,'fixture']
                with b.open('w',encoding='utf8',newline='') as f:csv.writer(f).writerows(rows)
                s=record(a,b,'demo',rev,['0','0.02','-0.01','0.005','demo'],db)
                self.assertEqual(s['shaft_fit']['min_mm'],'-0.005')
                self.assertEqual(s['shaft_fit']['max_mm'],'0.03')
                with self.assertRaises(sqlite3.IntegrityError):record(a,b,'demo',rev,None,db)
            data=query(db,'demo')
            self.assertEqual(data[2]['total_CNY'],'207.00')
            self.assertIsNone(data[2]['delta_from_first_CNY'])
            rows[1][0]='wrong'
            with b.open('w',encoding='utf8',newline='') as f:csv.writer(f).writerows(rows)
            with self.assertRaises(ValueError):record(a,b,'demo','D',None,db)
    def test_screen(self):
        a=root/'simulations/axial'
        with self.assertRaises(ValueError):compare(a,a)
        c=json.loads((a/'design.json').read_text())
        self.assertEqual(len(variants(c,12.2)),3)
        self.assertIsNone(rank([dict(status='数值未通过',head_m=26)],25)['best'])
        result=compare(a,root/'simulations/refined')
        self.assertTrue(result['stable'])
        self.assertFalse(result['reached'])
if __name__=='__main__':unittest.main()
