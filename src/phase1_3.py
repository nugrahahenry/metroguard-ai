"""Exploratory STRL prototype, shared chronological E00–E06 evaluation."""
from pathlib import Path
import argparse, json, time, platform
import numpy as np
import pandas as pd
import sklearn
from sklearn.ensemble import IsolationForest
from sklearn.neighbors import LocalOutlierFactor
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import RobustScaler
from sklearn.metrics import average_precision_score
from src import phase1_2 as p

ROOT=p.ROOT
NAMES=['E00_rule','E01_IF','E02_LOF','E03_residual','E04_IF_LOF','E05_IF_LOF_residual','E06_STRL']

def recovery_pairs(f):
    start=f.timestamp.dt.floor('60s')
    valid=(start.eq(start.shift()) & f.state.eq(f.state.shift()) & f.segment_id.eq(f.segment_id.shift()) & f.gap_seconds.gt(0))
    return pd.DataFrame({'window_start':start,'state':f.state,'rate':(60*f.Reservoirs.diff()/f.gap_seconds).where(valid)}).dropna()

def fit_recovery(pairs, train, minimum):
    t=pairs.loc[pairs.window_start.isin(train.window_start)]
    ref=t.groupby('state',observed=True).rate.agg(['count','median'])
    ref['supported']=ref['count'].ge(minimum)
    if not ref.supported.any(): raise ValueError('No supported state recovery reference')
    return ref

def recovery_features(pairs,w,ref):
    expected=pairs.state.astype(str).map(ref.loc[ref.supported,'median'].to_dict()).astype(float)
    z=pairs.assign(expected=expected,deficit=(expected-pairs.rate).clip(lower=0)).dropna(subset=['expected'])
    agg=z.groupby('window_start').agg(recovery_score=('deficit','mean'),actual_rate=('rate','mean'),expected_rate=('expected','mean'),supported_pairs=('rate','size'))
    result=w[['window_start']].join(agg,on='window_start')
    result['supported_pairs']=result.supported_pairs.fillna(0).astype(int)
    result['recovery_score']=result.recovery_score.fillna(0.)
    return result

def normalization(cal):
    a=np.asarray(cal,float)
    if not len(a) or not np.isfinite(a).all(): raise ValueError('Invalid calibration')
    med=float(np.median(a)); iqr=float(np.quantile(a,.75)-np.quantile(a,.25))
    return med, iqr if iqr>1e-9 else max(abs(med),1.)

def transform(x,params):
    med,scale=params
    return (np.asarray(x,float)-med)/scale

def fusion(if_score,lof_score,residual,weights):
    a,b,c=map(float,weights)
    return (a*if_score+b*lof_score)/(a+b),(a*if_score+b*lof_score+c*residual)/(a+b+c)

def proxy_metrics(w,scores,alarm,events):
    masks,non=p.event_masks(w,events); positive=np.logical_or.reduce(list(masks.values())); keep=positive|non
    y=positive[keep]; a=np.asarray(alarm)[keep]; s=np.asarray(scores)[keep]
    tp=int((a&y).sum()); fp=int((a&~y).sum()); fn=int((~a&y).sum())
    return {'interval_proxy_AP':float(average_precision_score(y,s)) if y.any() and (~y).any() else np.nan,'interval_proxy_precision':tp/(tp+fp) if tp+fp else np.nan,'interval_proxy_recall':tp/(tp+fn) if tp+fn else np.nan}

def run(raw_path,out,config_path=ROOT/'configs/phase1_3.yaml',events_path=ROOT/'configs/failure-events.yaml'):
    raw_path=Path(raw_path); out=Path(out)
    if not raw_path.is_file(): raise FileNotFoundError(f'Raw MetroPT-3 CSV unavailable: {raw_path}')
    if out.exists() and any(out.iterdir()): raise FileExistsError('Use a new output directory')
    c=p.read_yaml(config_path); p.validate_config(c); events=p.load_events(events_path)
    if c['minimum_state_pairs']<1 or c['strl_persistence']<2 or len(c['fusion_weights'])!=3 or min(c['fusion_weights'])<=0: raise ValueError('Invalid STRL config')
    if c['persistence_windows']!=1: raise ValueError('E00–E05 must use k=1')
    raw=pd.read_csv(raw_path); duplicate_rows=int(raw.duplicated().sum()); del_unused=set(raw.columns)-set(['timestamp']+p.ANALOG+p.DIGITAL)
    f=p.prepare_raw(raw,c['max_gap_seconds']); del raw
    w,audit=p.build_windows(f,c); tr,cal,rev=p.chronological_split(w,events[0]['start'],c); shared=p.shared_training(tr,c['training_cap'])
    out.mkdir(parents=True,exist_ok=True)
    protocol={'status':'running','benchmark':p.BENCHMARK,'raw_sha256':p.sha256(raw_path),'raw_rows':len(f),'raw_start':str(f.timestamp.min()),'raw_end':str(f.timestamp.max()),'raw_duplicate_rows':duplicate_rows,'excluded_columns':sorted(del_unused),'missing_sensor_cells':int(f[p.ANALOG+p.DIGITAL].isna().sum().sum()),'median_gap_seconds':float(f.gap_seconds.median()),'gaps_over_limit':int(f.gap_seconds.gt(c['max_gap_seconds']).sum()),'gaps_over_hour':int(f.gap_seconds.gt(3600).sum()),'window_audit':audit,'config':c,'events':[{'id':e['id'],'start':str(e['start']),'end':str(e['end'])} for e in events],'split':{n:{'rows':len(x),'first_start':str(x.window_start.min()),'last_end':str(x.window_end.max())} for n,x in [('train',tr),('shared',shared),('calibration',cal),('review',rev)]},'versions':{'python':platform.python_version(),'pandas':pd.__version__,'numpy':np.__version__,'sklearn':sklearn.__version__}}
    def save(): (out/'protocol.json').write_text(json.dumps(protocol,indent=2),encoding='utf-8')
    save(); shared[['window_start','window_end']].to_csv(out/'training-window-index.csv',index=False)
    train_raw=f.loc[f.timestamp.dt.floor('60s').isin(tr.window_start)]
    train_raw.groupby('state',observed=True).size().rename('rows').to_csv(out/'train-state-counts.csv')
    train_raw[p.ANALOG+p.DIGITAL].corr().to_csv(out/'train-sensor-correlation.csv')
    train_raw[p.ANALOG+p.DIGITAL].describe().to_csv(out/'train-sensor-describe.csv'); del train_raw
    component_times={}; started=time.perf_counter(); pairs=recovery_pairs(f); ref=fit_recovery(pairs,tr,c['minimum_state_pairs']); ref.to_csv(out/'recovery-reference.csv')
    rc=recovery_features(pairs,cal,ref); rr=recovery_features(pairs,rev,ref); del pairs
    component_times['recovery']=time.perf_counter()-started
    cal_scores=[]; review_scores=[]
    for name,est in [('IF',IsolationForest(n_estimators=c['if_estimators'],random_state=c['if_seed'],n_jobs=1)),('LOF',LocalOutlierFactor(n_neighbors=c['lof_neighbors'],novelty=True,n_jobs=1))]:
        started=time.perf_counter(); m=Pipeline([('imputer',SimpleImputer(strategy='median')),('scaler',RobustScaler()),('estimator',est)])
        m.fit(shared[p.FEATURES]); cal_scores.append(p.model_scores(m,cal,c['score_batch_size'])); review_scores.append(p.model_scores(m,rev,c['score_batch_size'])); component_times[name]=time.perf_counter()-started
    cal_scores.append(rc.recovery_score.to_numpy()); review_scores.append(rr.recovery_score.to_numpy())
    norms=[normalization(s) for s in cal_scores]
    protocol['normalization']={n:{'median':m,'scale':s} for n,(m,s) in zip(['IF','LOF','recovery'],norms)}
    zc=[transform(x,n) for x,n in zip(cal_scores,norms)]; zr=[transform(x,n) for x,n in zip(review_scores,norms)]
    fc,tc=fusion(*zc,c['fusion_weights']); fr,ts=fusion(*zr,c['fusion_weights'])
    cs=[p.rule_scores(cal,c),*cal_scores,fc,tc,tc]; rs=[p.rule_scores(rev,c),*review_scores,fr,ts,ts]
    records=[]; tables=[]; traces=[]
    for i,(name,a,b) in enumerate(zip(NAMES,cs,rs)):
        started=time.perf_counter(); th=.5 if i==0 else p.calibrate(a,c['threshold_quantile']); k=c['strl_persistence'] if i==6 else 1
        raw_alarm=p.threshold_alarm(b,th); alarm=p.persistence(rev,raw_alarm,k)
        summary,table=p.evaluate(rev,b,alarm,events,name,c); summary.update(proxy_metrics(rev,b,alarm,events)); summary.update(threshold=th,persistence=k,calibration_raw_alarm_share=float(p.threshold_alarm(a,th).mean()),calibration_final_alarm_share=float(p.persistence(cal,p.threshold_alarm(a,th),k).mean()),evaluation_seconds=time.perf_counter()-started)
        records.append(summary); tables.append(table); traces.append(rev[['window_start','window_end','continuity_id']].assign(model=name,score=b,raw_alarm=raw_alarm,alarm=alarm))
    result=pd.DataFrame(records); result.to_csv(out/'ablation-comparison.csv',index=False); pd.concat(tables,ignore_index=True).to_csv(out/'event-results.csv',index=False); pd.concat(traces,ignore_index=True).to_csv(out/'window-scores.csv',index=False)
    rev[['window_start','window_end','continuity_id','Reservoirs_mean','Motor_current_mean','LPS_max']].join(rr.drop(columns='window_start')).to_csv(out/'recovery-trace.csv',index=False)
    protocol['component_seconds']=component_times; protocol['review_recovery_supported_share']=float(rr.supported_pairs.gt(0).mean()); protocol['calibration_recovery_supported_share']=float(rc.supported_pairs.gt(0).mean()); protocol['status']='completed'; save()
    render_outputs(out); return result

def render_outputs(out):
    import matplotlib
    matplotlib.use('Agg'); import matplotlib.pyplot as plt
    out=Path(out); c=pd.read_csv(out/'ablation-comparison.csv'); e=pd.read_csv(out/'event-results.csv'); proto=json.loads((out/'protocol.json').read_text())
    fig,ax=plt.subplots(figsize=(8,5)); ax.scatter(c.non_event_alarm_episodes_per_observed_day,c.mean_event_coverage*100)
    for r in c.itertuples(): ax.annotate(r.model.split('_')[0],(r.non_event_alarm_episodes_per_observed_day,r.mean_event_coverage*100),xytext=(4,4),textcoords='offset points')
    ax.set(xlabel='Non-event alarm episodes / observed day',ylabel='Mean event coverage (%)',title='Reviewed benchmark — coverage / alarm trade-off'); fig.tight_layout(); fig.savefig(out/'tradeoff.png',dpi=160); plt.close(fig)
    # Train-only EDA figures; never use review statistics for model selection.
    counts=pd.read_csv(out/'train-state-counts.csv'); fig,ax=plt.subplots(figsize=(7,4)); ax.bar(counts.state,counts.rows); ax.set(ylabel='Training rows',title='Training-only operating states'); fig.tight_layout(); fig.savefig(out/'train-state-counts.png',dpi=150); plt.close(fig)
    ref=pd.read_csv(out/'recovery-reference.csv'); fig,ax=plt.subplots(figsize=(7,4)); ax.bar(ref.state,ref['median']); ax.axhline(0,color='gray',linewidth=1); ax.set(ylabel='Median recovery (bar/min)',title='Training-only state reference (support in CSV)'); fig.tight_layout(); fig.savefig(out/'train-recovery-reference.png',dpi=150); plt.close(fig)
    corr=pd.read_csv(out/'train-sensor-correlation.csv',index_col=0); fig,ax=plt.subplots(figsize=(9,8)); im=ax.imshow(corr.to_numpy(),vmin=-1,vmax=1,cmap='coolwarm'); ax.set_xticks(range(len(corr)),corr.columns,rotation=90); ax.set_yticks(range(len(corr)),corr.index); fig.colorbar(im,ax=ax); ax.set_title('Training-only Pearson correlation'); fig.tight_layout(); fig.savefig(out/'train-sensor-correlation.png',dpi=150); plt.close(fig)
    fig,ax=plt.subplots(figsize=(8,5)); ax.scatter(c.non_event_alarm_episodes_per_observed_day,c.median_detection_delay_minutes)
    for r in c.itertuples():
        if pd.notna(r.median_detection_delay_minutes): ax.annotate(r.model.split('_')[0],(r.non_event_alarm_episodes_per_observed_day,r.median_detection_delay_minutes),xytext=(4,4),textcoords='offset points')
    ax.set(xlabel='Non-event episodes / observed day',ylabel='Median delay (min, detected events only)',title='Reviewed benchmark — delay / alarm trade-off'); fig.tight_layout(); fig.savefig(out/'delay-tradeoff.png',dpi=150); plt.close(fig)
    trace=pd.read_csv(out/'recovery-trace.csv',parse_dates=['window_end']); alarms=pd.read_csv(out/'window-scores.csv',parse_dates=['window_end']); alarms=alarms.loc[alarms.model=='E06_STRL']
    for event in proto['events']:
        a,b=pd.Timestamp(event['start']),pd.Timestamp(event['end']); x=trace.loc[trace.window_end.between(a,b)]; y=alarms.loc[alarms.window_end.between(a,b)]
        fig,ax=plt.subplots(3,1,sharex=True,figsize=(10,7)); ax[0].scatter(x.window_end,x.Reservoirs_mean,s=2); ax[0].set_ylabel('Reservoirs (bar)'); ax[1].scatter(x.window_end,x.actual_rate,s=2,label='Actual'); ax[1].scatter(x.window_end,x.expected_rate,s=2,label='Expected'); ax[1].legend(); ax[1].set_ylabel('bar/min'); ax[2].scatter(y.window_end,y.score,s=2); hit=y.loc[y.alarm]; ax[2].scatter(hit.window_end,hit.score,s=9,label='Alarm'); ax[2].legend(); ax[2].set_ylabel('STRL score'); fig.suptitle(event['id']+' — historical replay'); fig.autofmt_xdate(); fig.tight_layout(); fig.savefig(out/(event['id']+'-replay.png'),dpi=150); plt.close(fig)
    def fmt(v): return 'N/A' if pd.isna(v) else f'{v:.4f}'
    lines=['# Exploratory Phase 1.3','',p.BENCHMARK,'Alarm di luar event bukan false positive pasti. AP memakai label interval parsial.','', '| Skenario | Event | Coverage (%) | Delay (menit) | Episode/observed day | Alarm (menit) |','|---|---:|---:|---:|---:|---:|']
    for r in c.itertuples(): lines.append(f'| {r.model} | {r.detected_events}/{r.observable_events} | {fmt(100*r.mean_event_coverage)} | {fmt(r.median_detection_delay_minutes)} | {fmt(r.non_event_alarm_episodes_per_observed_day)} | {fmt(r.alarm_window_minutes)} |')
    (out/'REPORT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')

def main():
    a=argparse.ArgumentParser(description=__doc__); a.add_argument('--raw',type=Path,default=ROOT/'data/raw/MetroPT3(AirCompressor).csv'); a.add_argument('--out',type=Path,default=ROOT/'outputs/phase1_3/run_001'); a.add_argument('--config',type=Path,default=ROOT/'configs/phase1_3.yaml'); a.add_argument('--events',type=Path,default=ROOT/'configs/failure-events.yaml'); x=a.parse_args(); print(run(x.raw,x.out,x.config,x.events).to_string(index=False))
if __name__=='__main__': main()
