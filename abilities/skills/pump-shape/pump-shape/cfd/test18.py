import unittest,json,math
from pathlib import Path
from engineering import review,shaft
from optimize import rank
class Verify(unittest.TestCase):
    def test_rules(self):
        base=Path(__file__).resolve().parents[2]/'versions/v160'
        out=json.loads((base/'review18/engineering.json').read_bytes())
        self.assertEqual(shaft(base,out['inputs'])['support_mm'],[103.5,211.5])
        rule=dict(field='shaft_tip_mm',min=0,max=.01,material='DEMO')
        out['inputs']['rules']=[rule]
        self.assertEqual(review(out)[0]['status'],'待核实')
        rule.update(source='demo',clause='test',edition='test',approvedBy='test')
        self.assertEqual(review(out)[0]['status'],'越界')
        rule['max']=.02
        self.assertEqual(review(out)[0]['status'],'范围内')
        rule['material']='other'
        self.assertEqual(review(out)[0]['status'],'待核实')
        force=out['inputs']['pressure_MPa']*math.pi*(48**2-11**2)
        self.assertLess(abs(out['cover']['axial_N']/force+1),.01)
        self.assertFalse(rank([dict(status='效率不足')],25)['reached'])
if __name__=='__main__':unittest.main()
