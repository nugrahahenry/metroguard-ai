"""Causal, chronological baseline review for MetroPT-3. STRL is not implemented."""
from __future__ import annotations
import argparse
import hashlib
import json
import platform
import time
from pathlib import Path
import numpy as np
import pandas as pd
import sklearn
import yaml
from sklearn.ensemble import IsolationForest
from sklearn.impute import SimpleImputer
from sklearn.neighbors import LocalOutlierFactor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import RobustScaler

ROOT = Path(__file__).resolve().parents[1]
ANALOG = ['TP2','TP3','H1','DV_pressure','Reservoirs','Oil_temperature','Motor_current']
DIGITAL = ['COMP','DV_eletric','Towers','MPG','LPS','Pressure_switch','Oil_level','Caudal_impulses']
FEATURES = [f'{c}_{s}' for c in ANALOG for s in ('mean','std','min','max','first','last','delta')] + [f'{c}_mean' for c in DIGITAL]
BENCHMARK = 'Previously inspected reported-event benchmark; not an untouched test set.'

def read_yaml(path):
    with open(path, encoding='utf-8') as f:
        return yaml.safe_load(f)

def load_events(path=ROOT/'configs/failure-events.yaml'):
    events = [{'id': str(e['id']), 'start': pd.Timestamp(e['start']), 'end': pd.Timestamp(e['end'])} for e in read_yaml(path)['events']]
    if not events or len({e['id'] for e in events}) != len(events) or any(e['end'] < e['start'] for e in events):
        raise ValueError('Invalid event intervals')
    events.sort(key=lambda e: e['start'])
    if any(a['end'] >= b['start'] for a,b in zip(events, events[1:])):
        raise ValueError('Overlapping events unsupported')
    return events

def validate_config(c):
    if not (0 < c['max_gap_seconds'] < c['window_seconds'] and c['window_seconds'] == 60 and c['min_samples'] >= 2 and 0 < c['calibration_fraction'] < 1 and 0 < c['threshold_quantile'] < 1 and c['persistence_windows'] >= 1 and c['training_cap'] > c['lof_neighbors'] >= 2 and c['score_batch_size'] >= 1):
        raise ValueError('Invalid protocol configuration')

def prepare_raw(raw, gap_seconds):
    required = ['timestamp'] + ANALOG + DIGITAL
    missing = set(required)-set(raw.columns)
    if missing:
        raise ValueError(f'Missing columns: {sorted(missing)}')
    f = raw[required].copy()
    f['timestamp'] = pd.to_datetime(f['timestamp'], errors='raise')
    if f.timestamp.isna().any() or f.timestamp.dt.tz is not None:
        raise ValueError('Expected nonmissing timezone-naive timestamps in dataset local clock')
    if f.timestamp.duplicated().any():
        raise ValueError('Duplicate timestamps: resolve source ambiguity before running')
    f = f.sort_values('timestamp', kind='stable').reset_index(drop=True)
    for col in ANALOG + DIGITAL:
        f[col] = pd.to_numeric(f[col], errors='raise').replace([np.inf,-np.inf], np.nan)
    f['gap_seconds'] = f.timestamp.diff().dt.total_seconds()
    f['segment_id'] = (f.gap_seconds.gt(gap_seconds) | f.gap_seconds.isna()).cumsum()
    f['state'] = pd.cut(f.Motor_current, [-np.inf,1,5.5,8.5,np.inf], labels=['off','offloaded','loaded','starting'], right=False)
    return f

def build_windows(f, c):
    # [start, end), available only at end. Do not aggregate across segments.
    freq = f"{c['window_seconds']}s"
    z = f.assign(window_start=f.timestamp.dt.floor(freq))
    group = z.groupby('window_start', sort=True)
    meta = group.agg(n_samples=('timestamp','size'), first_sample=('timestamp','min'), last_sample=('timestamp','max'), segment_id=('segment_id','first'), n_segments=('segment_id','nunique'))
    meta['window_end'] = meta.index + pd.Timedelta(seconds=c['window_seconds'])
    meta['usable'] = (meta.n_samples.ge(c['min_samples']) & meta.n_segments.eq(1) & (meta.first_sample-meta.index).dt.total_seconds().le(c['max_gap_seconds']) & (meta.window_end-meta.last_sample).dt.total_seconds().le(c['max_gap_seconds']))
    # Keep exposure common to all detectors; no rule evaluated on missing pressure/LPS.
    # Require complete raw sensor readings for a usable minute. No future fill.
    complete = group[ANALOG+DIGITAL].count().eq(meta.n_samples, axis=0).all(axis=1)
    meta['usable'] &= complete
    agg = group.agg({**{k:['mean','std','min','max','first','last'] for k in ANALOG}, **{k:['mean'] for k in DIGITAL}, 'LPS':['mean','max']})
    agg.columns = ['_'.join(x) for x in agg.columns]
    for k in ANALOG:
        agg[k+'_delta'] = agg[k+'_last']-agg[k+'_first']
    w = meta.join(agg).reset_index()
    w = w.loc[w.usable].reset_index(drop=True)
    # Mark gaps even when a rejected minute (e.g. missing readings) lies between valid minutes.
    w['continuity_id'] = ((w.segment_id.ne(w.segment_id.shift())) | w.window_end.diff().dt.total_seconds().ne(c['window_seconds'])).cumsum()
    audit = {'nonempty_windows':len(meta), 'usable_windows':len(w), 'rejected_nonempty_windows':int((~meta.usable).sum()), 'empty_calendar_windows':int((meta.index.max()-meta.index.min()).total_seconds()/c['window_seconds']+1-len(meta)) if len(meta) else 0}
    return w, audit

def chronological_split(w, first_event, c):
    # Strict separation: a decision at event onset belongs to review, not reference.
    dev = w.loc[w.window_end < first_event]
    ncal = max(1, int(len(dev)*c['calibration_fraction']))
    train, cal = dev.iloc[:-ncal].copy(), dev.iloc[-ncal:].copy()
    review = w.loc[w.window_end >= first_event].copy()
    if len(train) <= c['lof_neighbors'] or not len(cal) or not len(review):
        raise ValueError('Insufficient train/calibration/review windows')
    return train, cal, review

def shared_training(train, cap):
    # Even spacing without replacement, deterministic and chronologically ordered.
    n = min(len(train),cap)
    return train.iloc[np.linspace(0,len(train)-1,n,dtype=int)].copy()

def calibrate(scores, q):
    a = np.asarray(scores,dtype=float)
    if not len(a) or not np.isfinite(a).all():
        raise ValueError('Calibration scores must be finite and nonempty')
    return float(np.quantile(a,q))

def threshold_alarm(scores, threshold):
    # Strict > prevents flat/quantized scores at the quantile from flooding alarms.
    return np.asarray(scores,dtype=float) > threshold

def persistence(w, raw_alarm, k):
    a = pd.Series(np.asarray(raw_alarm,dtype=bool), index=w.index)
    if len(a)!=len(w) or k<1:
        raise ValueError('Invalid persistence input')
    reset = w.continuity_id.ne(w.continuity_id.shift()) | ~a
    streak = a.groupby(reset.cumsum()).cumsum()
    return (a & streak.ge(k)).to_numpy()

def episode_starts(w, mask):
    a = pd.Series(np.asarray(mask,dtype=bool),index=w.index)
    return (a & (~a.shift(fill_value=False) | w.continuity_id.ne(w.continuity_id.shift()))).to_numpy()

def event_masks(w, events):
    overlap = np.zeros(len(w),dtype=bool)
    masks = {}
    for e in events:
        masks[e['id']] = w.window_end.between(e['start'],e['end']).to_numpy()
        # Any feature interval overlapping a report, OR decision timestamp inside it,
        # is excluded from the non-event denominator. Closed report endpoints.
        overlap |= ((w.window_start <= e['end']) & (w.window_end >= e['start'])).to_numpy()
    return masks, ~overlap

def evaluate(w, scores, alarms, events, model, c):
    scores = np.asarray(scores,dtype=float); alarms = np.asarray(alarms,dtype=bool)
    if len(w)!=len(scores) or len(w)!=len(alarms) or not np.isfinite(scores).all():
        raise ValueError('Invalid evaluation arrays')
    masks, non_event = event_masks(w,events)
    rows=[]
    for e in events:
        m=masks[e['id']]; hit=m & alarms
        first=w.loc[hit,'window_end'].min()
        rows.append({'model':model,'event_id':e['id'],'event_windows':int(m.sum()),'alarm_windows':int(hit.sum()),'event_coverage':float(hit.sum()/m.sum()) if m.any() else np.nan,'detected':bool(hit.any()) if m.any() else None,'first_alarm':first,'detection_delay_minutes':(first-e['start']).total_seconds()/60 if pd.notna(first) else np.nan,'max_score':float(scores[m].max()) if m.any() else np.nan})
    t=pd.DataFrame(rows)
    a=alarms & non_event
    days=float(non_event.sum()*c['window_seconds']/86400)
    episodes=int(episode_starts(w,a).sum())
    return {'model':model,'reported_events':len(events),'observable_events':int(t.event_windows.gt(0).sum()),'detected_events':int(t.detected.eq(True).sum()),'mean_event_coverage':t.event_coverage.mean(),'median_detection_delay_minutes':t.detection_delay_minutes.median() if t.detection_delay_minutes.notna().any() else np.nan,'non_event_alarm_episodes':episodes,'non_event_observed_days':days,'evaluation_observed_days':len(w)*c['window_seconds']/86400,'non_event_alarm_episodes_per_observed_day':episodes/days if days else np.nan,'non_event_alarm_window_share':float(a.sum()/non_event.sum()) if non_event.any() else np.nan,'alarm_window_minutes':float(alarms.sum()*c['window_seconds']/60),'non_event_alarm_window_minutes':float(a.sum()*c['window_seconds']/60),'review_windows':len(w),'non_event_windows':int(non_event.sum())},t

def reference_stats(f, train):
    # Only raw observations inside TRAIN accepted windows. Derivative must be
    # between two consecutive samples of same state and same window, valid gap.
    starts=f.timestamp.dt.floor('60s')
    in_train=starts.isin(train.window_start)
    valid=in_train & in_train.shift(fill_value=False) & starts.eq(starts.shift()) & f.state.eq(f.state.shift()) & f.segment_id.eq(f.segment_id.shift()) & f.gap_seconds.gt(0)
    rate=(f.Reservoirs.diff()/f.gap_seconds*60).where(valid)
    t=pd.DataFrame({'state':f.state,'rate':rate}).dropna()
    return t.groupby('state',observed=True).rate.agg(count='count',median='median',p10=lambda x:x.quantile(.1),p90=lambda x:x.quantile(.9)).reset_index()

def rule_scores(w,c):
    # Fixed physical comparator, not trained: pressure below documented LPS
    # trigger or observed LPS active during the completed minute.
    return ((w.Reservoirs_min < c['rule_pressure_bar']) | (w.LPS_max > 0)).astype(float).to_numpy()

def model_scores(model,w,batch):
    return np.concatenate([-model.score_samples(w.iloc[i:i+batch][FEATURES]) for i in range(0,len(w),batch)])

def sha256(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
    return h.hexdigest()

def write_report(out):
    from src.reporting import render_report
    render_report(out)

def run(raw_path, out, config_path=ROOT/'configs/phase1_2.yaml', events_path=ROOT/'configs/failure-events.yaml'):
    raw_path=Path(raw_path); out=Path(out)
    if not raw_path.is_file(): raise FileNotFoundError(f'Raw MetroPT-3 CSV unavailable: {raw_path}')
    if out.exists() and any(out.iterdir()): raise FileExistsError(f'Use empty/new output directory: {out}')
    c=read_yaml(config_path); validate_config(c); events=load_events(events_path)
    f=prepare_raw(pd.read_csv(raw_path),c['max_gap_seconds']); w, audit=build_windows(f,c)
    train,cal,review=chronological_split(w,events[0]['start'],c); shared=shared_training(train,c['training_cap'])
    out.mkdir(parents=True,exist_ok=True)
    protocol={'benchmark':BENCHMARK,'raw_sha256':sha256(raw_path),'raw_rows':len(f),'raw_start':str(f.timestamp.min()),'raw_end':str(f.timestamp.max()),'median_gap_seconds':float(f.gap_seconds.median()),'raw_gaps_over_limit':int(f.gap_seconds.gt(c['max_gap_seconds']).sum()),'missing_sensor_cells':int(f[ANALOG+DIGITAL].isna().sum().sum()),'config':c,'events':[{'id':e['id'],'start':str(e['start']),'end':str(e['end'])} for e in events],'feature_columns':FEATURES,'window_audit':audit,'split':{name:{'rows':len(x),'first_start':str(x.window_start.min()),'last_end':str(x.window_end.max())} for name,x in [('train',train),('shared_training',shared),('calibration',cal),('review',review)]},'versions':{'python':platform.python_version(),'pandas':pd.__version__,'numpy':np.__version__,'sklearn':sklearn.__version__},'status':'running'}
    def save_protocol(): (out/'protocol.json').write_text(json.dumps(protocol,indent=2),encoding='utf-8')
    save_protocol()
    shared[['window_start','window_end']].to_csv(out/'training-window-index.csv',index=False)
    reference_stats(f,train).to_csv(out/'training-state-reference.csv',index=False)
    records=[]; tables=[]; traces=[]
    estimators={'isolation_forest':IsolationForest(n_estimators=c['if_estimators'],max_samples='auto',random_state=c['if_seed'],n_jobs=1),'local_outlier_factor':LocalOutlierFactor(n_neighbors=c['lof_neighbors'],novelty=True,contamination='auto',n_jobs=1),'rule_low_pressure':None}
    for name,est in estimators.items():
        started=time.perf_counter()
        if est is not None:
            model=Pipeline([('imputer',SimpleImputer(strategy='median')),('scaler',RobustScaler()),('estimator',est)])
            model.fit(shared[FEATURES]); cs=model_scores(model,cal,c['score_batch_size']); threshold=calibrate(cs,c['threshold_quantile']); scores=model_scores(model,review,c['score_batch_size']); ca=threshold_alarm(cs,threshold); raw=threshold_alarm(scores,threshold)
        else:
            threshold=0.5; cs=rule_scores(cal,c); scores=rule_scores(review,c); ca=threshold_alarm(cs,threshold); raw=threshold_alarm(scores,threshold)
        alarm=persistence(review,raw,c['persistence_windows']); summary,table=evaluate(review,scores,alarm,events,name,c)
        summary.update(threshold=threshold,training_rows=len(shared) if est is not None else 0,feature_count=len(FEATURES) if est is not None else 2,calibration_rows=len(cal),calibration_raw_alarm_share=float(ca.mean()),runtime_seconds=time.perf_counter()-started,status='completed')
        records.append(summary); tables.append(table)
        traces.append(review[['window_start','window_end','continuity_id']].assign(model=name,score=scores,raw_alarm=raw,alarm=alarm))
    pd.DataFrame(records).to_csv(out/'baseline-comparison.csv',index=False)
    pd.concat(tables,ignore_index=True).to_csv(out/'baseline-event-results.csv',index=False)
    pd.concat(traces,ignore_index=True).to_csv(out/'review-window-scores.csv',index=False)
    protocol['status']='completed'; save_protocol(); write_report(out)
    return pd.DataFrame(records)

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('--raw',type=Path,default=ROOT/'data/raw/MetroPT3(AirCompressor).csv'); p.add_argument('--out',type=Path,default=ROOT/'outputs/phase1_2/run_001'); p.add_argument('--config',type=Path,default=ROOT/'configs/phase1_2.yaml'); p.add_argument('--events',type=Path,default=ROOT/'configs/failure-events.yaml'); a=p.parse_args(); print(run(a.raw,a.out,a.config,a.events).to_string(index=False))
if __name__=='__main__': main()
