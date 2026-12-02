"""Development-only recovery diagnostics; frozen Phase 1.4 event results remain unchanged."""
from pathlib import Path
import argparse, json, platform
import numpy as np
import pandas as pd
from src import phase1_2 as p
from src import phase1_3 as old
ROOT=p.ROOT
CANDIDATES={'R0_state':['state'],'R1_pressure':['state','pressure_bin'],'R2_phase':['state','pressure_bin','phase']}

def make_pairs(f, config):
    start=f.timestamp.dt.floor('60s'); state=f.state.astype('object')
    same=state.eq(state.shift()) & f.segment_id.eq(f.segment_id.shift()) & f.gap_seconds.gt(0)
    run=(~same).cumsum()
    age=(f.timestamp-f.timestamp.groupby(run).transform('first')).dt.total_seconds().shift()
    valid=same & start.eq(start.shift())
    out=pd.DataFrame({'window_start':start,'timestamp':f.timestamp,'state':state,'pressure_initial':f.Reservoirs.shift(),'rate':60*f.Reservoirs.diff()/f.gap_seconds,'prior_state_age':age}).loc[valid].dropna()
    out['pressure_bin']=np.floor(out.pressure_initial/config['pressure_bin_bar']).astype(int)
    out['phase']=np.where(out.prior_state_age<config['state_age_cutoff_seconds'],'early','established')
    return out.reset_index(drop=True)

def fit_tables(pairs, min_pairs):
    tables={}
    for name,keys in CANDIDATES.items():
        t=pairs.groupby(keys,observed=True).rate.agg(count='size',expected='median').reset_index(); t['supported']=t['count']>=min_pairs; tables[name]=t
    return tables

def predict(pairs,tables,name):
    keys=CANDIDATES[name]; t=tables[name]; t=t.loc[t.supported,keys+['expected']]
    z=pairs[keys].merge(t,on=keys,how='left',sort=False,validate='many_to_one').expected.to_numpy(copy=True)
    level=np.where(np.isfinite(z),name,'unknown').astype(object)
    if name!='R0_state':
        parent='R1_pressure' if name=='R2_phase' else 'R0_state'
        v,l=predict(pairs,tables,parent); miss=~np.isfinite(z); z[miss]=v[miss]; level[miss]=l[miss]
    return z,level

def fold_slices(train,cal,c):
    n=len(train); vf=c['fold_validation_fraction']
    for i,frac in enumerate(c['fold_train_fractions'],1):
        a=int(n*frac); b=min(n,int(n*(frac+vf)+1e-7)); yield f'F{i}',train.iloc[:a],train.iloc[a:b]
    yield 'CAL',train,cal

def error_metrics(actual,expected):
    err=actual-expected
    return {'pairs':len(err),'MAE':float(np.mean(abs(err))) if len(err) else np.nan,'RMSE':float(np.sqrt(np.mean(err**2))) if len(err) else np.nan,'median_bias':float(np.median(err)) if len(err) else np.nan}

def run(raw_path,out,config_path=ROOT/'configs/phase1_5.yaml'):
    out=Path(out); raw_path=Path(raw_path); c=p.read_yaml(config_path); base=p.read_yaml(ROOT/'configs/phase1_3.yaml')
    if out.exists() and any(out.iterdir()): raise FileExistsError(out)
    first=p.load_events()[0]['start']; raw=pd.read_csv(raw_path,usecols=['timestamp']+p.ANALOG+p.DIGITAL)
    ts=pd.to_datetime(raw.timestamp); raw=raw.loc[ts<first].copy(); del ts
    f=p.prepare_raw(raw,base['max_gap_seconds']); del raw
    w,audit=p.build_windows(f,base); dev=w.loc[w.window_end<first].copy(); ncal=max(1,int(len(dev)*base['calibration_fraction'])); train=dev.iloc[:-ncal]; cal=dev.iloc[-ncal:]
    pairs=make_pairs(f,c); pairs=pairs.loc[pairs.window_start.isin(dev.window_start)].copy(); del f,w
    out.mkdir(parents=True,exist_ok=True)
    rows=[]; states=[]; refs=[]; folds=[]; scores=[]; drift=[]; support=[]
    for fold,tr,va in fold_slices(train,cal,c):
        assert tr.window_end.max()<=va.window_start.min()
        pt=pairs.loc[pairs.window_start.isin(tr.window_start)]; pv=pairs.loc[pairs.window_start.isin(va.window_start)].reset_index(drop=True)
        tables=fit_tables(pt,c['minimum_pairs']); preds={n:predict(pv,tables,n) for n in CANDIDATES}
        common=np.logical_and.reduce([np.isfinite(z) for z,l in preds.values()]); actual=pv.rate.to_numpy()
        folds.append({'fold':fold,'train_windows':len(tr),'validation_windows':len(va),'train_end':str(tr.window_end.max()),'validation_start':str(va.window_start.min()),'validation_end':str(va.window_end.max()),'validation_pairs':len(pv),'common_pairs':int(common.sum())})
        for name,(z,l) in preds.items():
            rows.append({'fold':fold,'model':name,**error_metrics(actual[common],z[common]),'support_share':float(np.isfinite(z).mean()),'exact_share':float((l==name).mean())})
            for st in sorted(pv.state.unique()):
                m=common & pv.state.eq(st).to_numpy(); states.append({'fold':fold,'model':name,'state':st,**error_metrics(actual[m],z[m])})
            for level,count in pd.Series(l).value_counts().items(): support.append({'fold':fold,'model':name,'level':level,'pairs':int(count)})
            refs.append(tables[name].assign(fold=fold,model=name))
            if fold=='CAL':
                v=pv.assign(expected=z,level=l,deficit=np.maximum(0,z-actual)); ag=v.groupby('window_start').agg(score=('deficit','mean'),supported_pairs=('expected','count'),pair_count=('rate','size'))
                q=va[['window_start','window_end','continuity_id']].join(ag,on='window_start').assign(model=name); q['supported_pairs']=q.supported_pairs.fillna(0).astype(int); q['pair_count']=q.pair_count.fillna(0).astype(int)
                threshold=p.calibrate(q.score.dropna(),c['threshold_quantile']); q['threshold']=threshold; q['alarm']=q.score.gt(threshold).astype('boolean').where(q.score.notna(),pd.NA); scores.append(q)
                for day,d in q.groupby(q.window_start.dt.floor('D')):
                    eligible=d.score.notna(); a=d.alarm.eq(True); drift.append({'day':str(day.date()),'model':name,'windows':len(d),'supported_windows':int(eligible.sum()),'median_score':d.score.median(),'p95_score':d.score.quantile(.95),'threshold':threshold,'above_threshold_share':float(a.sum()/eligible.sum()) if eligible.any() else np.nan})
    for name,data in [('fold-metrics',rows),('state-metrics',states),('fold-splits',folds),('reference-support',support),('calibration-daily',drift)]: pd.DataFrame(data).to_csv(out/(name+'.csv'),index=False)
    pd.concat(refs,ignore_index=True).to_csv(out/'reference-tables.csv',index=False); pd.concat(scores,ignore_index=True).to_csv(out/'calibration-window-scores.csv',index=False)
    pt=pairs.loc[pairs.window_start.isin(train.window_start)]; old_ref=old.fit_recovery(pt,train,c['minimum_pairs']); new_ref=fit_tables(pt,c['minimum_pairs'])['R0_state'].set_index('state'); assert np.allclose(old_ref['median'].sort_index(),new_ref.expected.sort_index())
    meta={'status':'completed','scope':'development only; CAL already used in Phase 1.4; not independent anomaly validation','raw_sha256':p.sha256(raw_path),'cutoff_exclusive':str(first),'development_windows':len(dev),'training_windows':len(train),'calibration_windows':len(cal),'config':c,'base_config':base,'audit_before_cutoff':audit,'python':platform.python_version(),'pandas':pd.__version__,'numpy':np.__version__,'benchmark_scored':False,'candidate_selected':False}
    (out/'protocol.json').write_text(json.dumps(meta,indent=2)); return pd.DataFrame(rows)

def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument('--raw',type=Path,default=ROOT/'data/raw/MetroPT3(AirCompressor).csv'); ap.add_argument('--out',type=Path,default=ROOT/'outputs/phase1_5/run_001'); args=ap.parse_args(); print(run(args.raw,args.out).to_string(index=False))
if __name__=='__main__': main()
