import tempfile, unittest
from pathlib import Path
import numpy as np
import pandas as pd
import yaml
from src import phase1_2 as p
from src import phase1_3 as s
from test_phase1_2 import raw,windows

class STRLTests(unittest.TestCase):
    def test_train_reference_no_future(self):
        f=raw(20); w=windows(f); tr=w.iloc[:10]
        a=s.fit_recovery(s.recovery_pairs(p.prepare_raw(f,15)),tr,5)
        f.loc[60:,'Reservoirs']=999
        b=s.fit_recovery(s.recovery_pairs(p.prepare_raw(f,15)),tr,5)
        pd.testing.assert_frame_equal(a,b)
    def test_gap_state_and_boundary_pairs(self):
        f=raw(3).drop(index=2); f.loc[7,'Motor_current']=0
        q=s.recovery_pairs(p.prepare_raw(f,15)); self.assertEqual(len(q),11)
    def test_deficit_and_unsupported(self):
        w=windows(raw(2)); q=pd.DataFrame({'window_start':[w.window_start.iloc[0]]*2,'state':['loaded','off'],'rate':[.1,-20.]})
        ref=pd.DataFrame({'median':[.7,-.1],'supported':[True,False]},index=['loaded','off'])
        a=s.recovery_features(q,w,ref); self.assertAlmostEqual(a.recovery_score.iloc[0],.6); self.assertEqual(a.supported_pairs.tolist(),[1,0]); self.assertEqual(a.recovery_score.iloc[1],0)
    def test_normalization_and_fusion(self):
        self.assertEqual(s.normalization([0,0,0]),(0,1)); a,b=s.fusion(np.array([1.]),np.array([3.]),np.array([5.]),[1,1,1]); self.assertEqual(a[0],2); self.assertEqual(b[0],3)
    def test_end_to_end_SYNTHETIC_ONLY(self):
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp); raw(100).to_csv(d/'raw.csv',index=False); c=p.read_yaml(s.ROOT/'configs/phase1_3.yaml'); c.update(training_cap=50,if_estimators=5,lof_neighbors=5)
            (d/'c.yaml').write_text(yaml.safe_dump(c)); (d/'e.yaml').write_text(yaml.safe_dump({'events':[{'id':'e','start':'2020-01-01 01:20','end':'2020-01-01 01:30'}]}))
            r=s.run(d/'raw.csv',d/'out',d/'c.yaml',d/'e.yaml'); self.assertEqual(r.model.tolist(),s.NAMES); self.assertEqual(r.review_windows.nunique(),1); self.assertEqual(r.threshold.iloc[5],r.threshold.iloc[6]); self.assertLessEqual(r.alarm_window_minutes.iloc[6],r.alarm_window_minutes.iloc[5]); self.assertTrue((d/'out/tradeoff.png').exists())
