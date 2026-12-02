"""Validate frozen run outputs and the controlled E05/E06 ablation."""
from pathlib import Path
import argparse, json
import numpy as np
import pandas as pd
from src import phase1_2 as p

def validate(run):
    r=Path(run); proto=json.loads((r/'protocol.json').read_text()); assert proto['status']=='completed'
    c=pd.read_csv(r/'ablation-comparison.csv'); e=pd.read_csv(r/'event-results.csv'); s=pd.read_csv(r/'window-scores.csv',parse_dates=['window_end','window_start']); n=proto['split']['review']['rows']; assert len(c)==7 and len(e)==28 and len(s)==7*n
    a=s[s.model=='E05_IF_LOF_residual'].reset_index(drop=True); b=s[s.model=='E06_STRL'].reset_index(drop=True)
    assert a.score.equals(b.score) and a.raw_alarm.equals(b.raw_alarm)
    assert a.window_end.equals(b.window_end) and a.continuity_id.equals(b.continuity_id)
    assert (b.alarm<=a.alarm).all(); assert np.array_equal(p.persistence(b,b.raw_alarm,proto['config']['strl_persistence']),b.alarm)
    assert c.loc[5,'threshold']==c.loc[6,'threshold']; assert s.groupby('model').window_end.nunique().eq(n).all()
    for _,g in s.groupby('model'): assert g.window_end.reset_index(drop=True).equals(a.window_end)
    v={'shared_fusion_scores_identical':True,'shared_raw_alarms_identical':True,'persistence_reproduced':True,'all_7_have_equal_exposure':True,'non_event_episode_reduction_percent':float(100*(1-c.loc[6,'non_event_alarm_episodes']/c.loc[5,'non_event_alarm_episodes'])),'event_4_E05_raw_hits':int(e.loc[(e.model=='E05_IF_LOF_residual')&(e.event_id=='event_4'),'alarm_windows'].iloc[0]),'event_4_E06_final_hits':int(e.loc[(e.model=='E06_STRL')&(e.event_id=='event_4'),'alarm_windows'].iloc[0])}
    for event in proto['events']:
        z=a[a.window_end.between(event['start'],event['end'])]; reset=z.continuity_id.ne(z.continuity_id.shift())|~z.raw_alarm; v[event['id']+'_max_in_interval_streak']=int(z.raw_alarm.groupby(reset.cumsum()).cumsum().max()) if len(z) else 0
    (r/'actual-run-validation.json').write_text(json.dumps(v,indent=2)); return v
if __name__=='__main__':
    a=argparse.ArgumentParser(); a.add_argument('run',type=Path); print(json.dumps(validate(a.parse_args().run),indent=2))
