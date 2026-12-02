"""Porto Rail Intelligence scientific figures, derived exclusively from Phase 1.5 CSVs."""
from pathlib import Path
import argparse
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.dates as mdates
from src.theme import BRAND, STATUS
C=['#64748B','#00A9D6','#D9A600']; N=['R0_state','R1_pressure','R2_phase']; L=['R0 · State','R1 · State + pressure','R2 · State + pressure + age']

def render(run):
    run=Path(run); dest=run/'figures'; dest.mkdir(exist_ok=True)
    navy=BRAND['railway_navy']; steel=BRAND['graphite_steel']; silver=BRAND['metallic_silver']
    plt.rcParams.update({'font.family':'DejaVu Sans','font.size':10,'text.color':navy,'axes.labelcolor':navy,'xtick.color':steel,'ytick.color':steel,'axes.spines.top':False,'axes.spines.right':False,'axes.edgecolor':silver,'axes.grid':True,'grid.color':silver,'axes.axisbelow':True,'legend.frameon':False,'figure.facecolor':'white','axes.facecolor':'white'})
    def finish(fig,name,title,subtitle):
        fig.text(.08,.97,title,fontsize=17,fontweight='bold',va='top'); fig.text(.08,.97-.34/fig.get_figheight(),subtitle,fontsize=9,color=steel,va='top'); fig.text(.08,.015,'METROGUARD AI  /  PORTO RAIL INTELLIGENCE  /  PHASE 1.5  ·  DEVELOPMENT ONLY',fontsize=8,color=steel)
        fig.tight_layout(rect=[.06,.06,.98,1-.78/fig.get_figheight()]); fig.savefig(dest/(name+'.png'),dpi=300,bbox_inches='tight'); fig.savefig(dest/(name+'.svg'),bbox_inches='tight'); plt.close(fig)
    d=pd.read_csv(run/'fold-metrics.csv'); order=['F1','F2','F3','CAL']; fig,axs=plt.subplots(1,2,figsize=(11,4.6),sharex=True)
    for a,metric in zip(axs,['MAE','RMSE']):
        for i,n in enumerate(N):
            z=d[d.model==n].set_index('fold').loc[order]; a.plot(order,z[metric],marker=['o','s','D'][i],color=C[i],lw=2,label=L[i]);
        a.set(ylabel=f'{metric} (bar/min)',xlabel='Chronological evaluation block'); a.set_ylim(bottom=0)
    axs[0].legend(fontsize=8); finish(fig,'recovery-fold-errors','Recovery reference | Chronological evaluation','Common supported pairs; F1–F3 within training, CAL is the previously used calibration block.')
    d=pd.read_csv(run/'state-metrics.csv'); fig,axs=plt.subplots(1,3,figsize=(12,4.7),sharex=True)
    for a,st in zip(axs,['loaded','offloaded','off']):
        for i,n in enumerate(N):
            z=d[(d.model==n)&(d.state==st)].set_index('fold').reindex(order); a.plot(order,z.MAE,marker=['o','s','D'][i],color=C[i],lw=2,label=L[i])
        a.set(title=st.upper(),ylabel='MAE (bar/min)',ylim=(0,None)); a.grid(axis='x',visible=False)
    axs[0].legend(fontsize=7); finish(fig,'recovery-state-errors','Error by operational state','Separate vertical scales reveal state-specific behavior; MAE does not measure failure detection.')
    r=pd.read_csv(run/'reference-tables.csv'); r=r[(r.fold=='CAL')&(r.model=='R2_phase')&(r.state=='loaded')]; fig,ax=plt.subplots(figsize=(9,5));
    for phase,col,mark in [('early',C[1],'o'),('established',C[2],'D')]:
        z=r[(r.phase==phase)&r.supported].sort_values('pressure_bin'); ax.plot(z.pressure_bin,z.expected,color=col,marker=mark,label=phase,lw=2); bad=r[(r.phase==phase)&~r.supported]; ax.scatter(bad.pressure_bin,bad.expected,facecolors='none',edgecolors=col,marker=mark,s=75,label=f'{phase}: unsupported')
    ax.set(xlabel='Initial reservoir pressure bin lower bound (bar)',ylabel='Median recovery (bar/min)',xticks=sorted(r.pressure_bin.unique())); ax.legend(ncol=2,fontsize=8); finish(fig,'loaded-recovery-profile','Loaded recovery | Pressure and state age','Training reference; hollow points have fewer than 30 pairs and are not used directly.')
    d=pd.read_csv(run/'calibration-daily.csv',parse_dates=['day']); fig,ax=plt.subplots(figsize=(10,4.8));
    for i,n in enumerate(N):
        z=d[d.model==n].set_index('day').sort_index().asfreq('D'); ax.plot(z.index,z.above_threshold_share*100,color=C[i],marker=['o','s','D'][i],lw=1.8,label=L[i]);
    ax.axhline(.5,color=STATUS['anomaly'],ls='--',lw=1,label='0.5% nominal pooled tail'); ax.set(ylabel='Above-threshold windows (%)',xlabel='Calibration day (dataset clock)'); ax.xaxis.set_major_formatter(mdates.DateFormatter('%d Apr')); ax.legend(fontsize=8,ncol=2); finish(fig,'calibration-drift','Calibration | Daily exceedance concentration','Threshold is P99.5 of pooled supported calibration scores; daily rates are descriptive, not false positives.')
    return dest
if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('run',type=Path); print(render(p.parse_args().run))
