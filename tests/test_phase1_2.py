import unittest
import tempfile
from pathlib import Path
import numpy as np
import pandas as pd
import yaml
from src import phase1_2 as p

C=p.read_yaml(p.ROOT/'configs/phase1_2.yaml')

def raw(minutes=4):
    t=pd.date_range('2020-01-01',periods=minutes*6,freq='10s')
    f=pd.DataFrame({'timestamp':t})
    for j,k in enumerate(p.ANALOG): f[k]=8+np.sin(np.arange(len(t))/9+j)
    f['Motor_current']=6.
    for k in p.DIGITAL: f[k]=0
    return f

def windows(f): return p.build_windows(p.prepare_raw(f,C['max_gap_seconds']),C)[0]

def event(a,b): return [{'id':'e','start':pd.Timestamp(a),'end':pd.Timestamp(b)}]

class ProtocolTests(unittest.TestCase):
    def test_window_end_and_boundary(self):
        f=raw(); f.loc[6,'Reservoirs']=100
        w=windows(f)
        self.assertEqual(w.loc[0,'window_end'],pd.Timestamp('2020-01-01 00:01'))
        self.assertLess(w.loc[0,'Reservoirs_max'],100)
        self.assertEqual(w.loc[1,'Reservoirs_max'],100)
        self.assertEqual(len(p.FEATURES),57)
    def test_prefix_invariance(self):
        f=raw(); a=windows(f.iloc[:12]); f.loc[12:,'Reservoirs']=999
        b=windows(f)
        pd.testing.assert_frame_equal(a[p.FEATURES],b.iloc[:2][p.FEATURES])
    def test_gap_inside_window(self):
        f=raw().drop(index=2); w=windows(f)
        self.assertNotIn(pd.Timestamp('2020-01-01 00:00'),list(w.window_start))
    def test_missing_minute_and_persistence(self):
        f=raw(5).drop(index=range(12,18)); w=windows(f)
        np.testing.assert_array_equal(p.persistence(w,[1,1,1,1],2),[0,1,0,1])
        np.testing.assert_array_equal(p.episode_starts(w,[1,1,1,1]),[1,0,1,0])
    def test_gap_at_boundary(self):
        f=raw(3).drop(index=[5]); w=windows(f)
        self.assertEqual(len(w),2) # first window ends 20s after last sample; dropped
        self.assertEqual(w.window_start.iloc[0],pd.Timestamp('2020-01-01 00:01'))
    def test_missing_sensor_exclusion(self):
        f=raw(); f.loc[8,'LPS']=np.nan; w=windows(f)
        self.assertEqual(len(w),3)
        self.assertNotIn(pd.Timestamp('2020-01-01 00:01'),list(w.window_start))
    def test_duplicates_rejected(self):
        f=raw(); f.loc[1,'timestamp']=f.loc[0,'timestamp']
        with self.assertRaises(ValueError): windows(f)
    def test_chronological_split_and_shared_training(self):
        w=windows(raw(100)); first=pd.Timestamp('2020-01-01 01:20')
        tr,cal,review=p.chronological_split(w,first,C)
        self.assertLess(tr.window_end.max(),cal.window_end.min())
        self.assertLess(cal.window_end.max(),first)
        self.assertEqual(review.window_end.min(),first)
        shared=p.shared_training(tr,15)
        self.assertEqual(len(shared),15); self.assertTrue(shared.window_end.is_monotonic_increasing)
        self.assertEqual(shared.index.nunique(),15)
    def test_threshold_ties(self):
        self.assertEqual(p.calibrate([1,1,1],.995),1)
        np.testing.assert_array_equal(p.threshold_alarm([1,2,0],1),[False,True,False])
        with self.assertRaises(ValueError): p.calibrate([np.nan],.995)
    def test_persistence_false_resets(self):
        w=windows(raw(5)); np.testing.assert_array_equal(p.persistence(w,[1,0,1,1,1],2),[0,0,0,1,1])
    def test_event_onset_and_exposure(self):
        w=windows(raw(6).drop(index=range(24,30)))
        e=event('2020-01-01 00:02','2020-01-01 00:03')
        s,t=p.evaluate(w,[1]*5,[1]*5,e,'test',C)
        self.assertEqual(t.event_windows.iloc[0],2)
        self.assertEqual(t.detection_delay_minutes.iloc[0],0)
        self.assertEqual(s['non_event_windows'],2) # 00:01 and 00:06; 00:04 overlaps end
        self.assertEqual(s['non_event_alarm_episodes'],2)
        self.assertAlmostEqual(s['non_event_alarm_episodes_per_observed_day'],1440)
    def test_unobservable_event(self):
        w=windows(raw()); s,t=p.evaluate(w,[0]*4,[0]*4,event('2020-02-01','2020-02-02'),'test',C)
        self.assertEqual(s['observable_events'],0); self.assertIsNone(t.detected.iloc[0])
        self.assertTrue(np.isnan(t.event_coverage.iloc[0]))
    def test_rule_fixed(self):
        f=raw(); f.loc[0,'Reservoirs']=6.9; f.loc[6,'LPS']=1
        np.testing.assert_array_equal(p.rule_scores(windows(f),C),[1,1,0,0])
    def test_reference_isolation(self):
        f=raw(4); tr=windows(f).iloc[:2]
        a=p.reference_stats(p.prepare_raw(f,15),tr)
        f.loc[12:,'Reservoirs']=999
        b=p.reference_stats(p.prepare_raw(f,15),tr)
        pd.testing.assert_frame_equal(a,b)
    def test_smoke_end_to_end_SYNTHETIC_ONLY(self):
        with tempfile.TemporaryDirectory() as tmp:
            d=Path(tmp); f=raw(100); f.to_csv(d/'raw.csv',index=False)
            (d/'events.yaml').write_text(yaml.safe_dump({'events':[{'id':'e','start':'2020-01-01 01:20','end':'2020-01-01 01:30'}]}))
            c={**C,'training_cap':50,'if_estimators':5,'lof_neighbors':5}
            (d/'config.yaml').write_text(yaml.safe_dump(c))
            r=p.run(d/'raw.csv',d/'out',d/'config.yaml',d/'events.yaml')
            self.assertEqual(len(r),3); self.assertEqual(r.training_rows.iloc[0],r.training_rows.iloc[1]); self.assertEqual(r.review_windows.nunique(),1)
            self.assertTrue((d/'out/REPORT.md').is_file())
            with self.assertRaises(FileExistsError): p.run(d/'raw.csv',d/'out',d/'config.yaml',d/'events.yaml')

if __name__=='__main__': unittest.main()
