import unittest
import numpy as np
import pandas as pd
from src import phase1_5 as m
from src import phase1_2 as p

class RecoveryTests(unittest.TestCase):
    def fixture(self):
        t=pd.to_datetime(['2020-02-01 00:00:00','2020-02-01 00:00:10','2020-02-01 00:00:20','2020-02-01 00:00:40','2020-02-01 00:00:50','2020-02-01 00:01:00','2020-02-01 00:01:10','2020-02-01 00:01:20'])
        f=pd.DataFrame({'timestamp':t,'Motor_current':[6,6,6,6,6,6,0,0],'Reservoirs':[7.9,8.1,8.3,8.4,8.6,8.7,8.6,8.5]})
        for col in p.ANALOG+p.DIGITAL:
            if col not in f: f[col]=0
        return p.prepare_raw(f,15)
    def conf(self): return {'pressure_bin_bar':1,'state_age_cutoff_seconds':60}
    def test_pair_uses_initial_not_end_pressure(self):
        z=m.make_pairs(self.fixture(),self.conf()); self.assertEqual(z.iloc[0].pressure_bin,7); self.assertAlmostEqual(z.iloc[0].rate,1.2)
    def test_gap_state_and_boundary(self):
        z=m.make_pairs(self.fixture(),self.conf()); self.assertEqual(z.timestamp.dt.second.tolist(),[10,20,50,20]); self.assertEqual(z.prior_state_age.tolist(),[0,10,0,0])
    def test_prefix_invariance(self):
        f=self.fixture(); a=m.make_pairs(f.iloc[:5],self.conf()); b=m.make_pairs(f,self.conf()); pd.testing.assert_frame_equal(a,b.iloc[:len(a)].reset_index(drop=True))
    def test_unknown_is_nan_and_hierarchical_backoff(self):
        train=pd.DataFrame({'state':['loaded']*4,'pressure_bin':[8,8,9,9],'phase':['early','early','early','established'],'rate':[1.,2.,3.,4.]})
        tables=m.fit_tables(train,2); q=pd.DataFrame({'state':['loaded','loaded','loaded','starting'],'pressure_bin':[8,9,3,8],'phase':['early','early','early','early']}); v,l=m.predict(q,tables,'R2_phase'); self.assertEqual(l.tolist(),['R2_phase','R1_pressure','R0_state','unknown']); np.testing.assert_allclose(v[:3],[1.5,3.5,2.5]); self.assertTrue(np.isnan(v[-1]))
    def test_fold_order_and_disjoint_validation(self):
        tr=pd.DataFrame({'x':range(100)}); ca=pd.DataFrame({'x':range(100,120)}); c={'fold_train_fractions':[.4,.6,.8],'fold_validation_fraction':.2}; vals=[]
        for _,t,v in m.fold_slices(tr,ca,c): self.assertLess(t.x.max(),v.x.min()); vals+=v.x.tolist()
        self.assertEqual(vals,list(range(40,120)))
    def test_fitting_independent_from_validation(self):
        train=pd.DataFrame({'state':['off']*30,'pressure_bin':[8]*30,'phase':['early']*30,'rate':[0.]*30}); tab=m.fit_tables(train,30); v=train.copy(); v['rate']=999; z,_=m.predict(v,tab,'R2_phase'); np.testing.assert_array_equal(z,np.zeros(30))
if __name__=='__main__': unittest.main()
