"""Phase 1.4 publication graphics; read frozen CSV outputs, never refit models."""
from pathlib import Path
import argparse,json
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.ticker import PercentFormatter
import matplotlib.dates as mdates

from src.theme import BRAND, STATUS, ALGORITHM
PALETTE=list(ALGORITHM.values())
STATE={'off':BRAND['metallic_silver'],'offloaded':BRAND['graphite_steel'],'loaded':BRAND['telemetry_cyan'],'starting':BRAND['metro_yellow']}
INK=BRAND['railway_navy']; MUTED=BRAND['graphite_steel']; GRID=BRAND['metallic_silver']
LABELS=['E00 · Rule','E01 · IF','E02 · LOF','E03 · Residual','E04 · IF + LOF','E05 · Hybrid + residual','E06 · STRL']

def render(run):
    run=Path(run); dest=run/'publication_porto_v1'; dest.mkdir(exist_ok=True)
    p=json.loads((run/'protocol.json').read_text()); assert p['status']=='completed'
    c=pd.read_csv(run/'ablation-comparison.csv'); e=pd.read_csv(run/'event-results.csv'); ids=c.model.tolist(); x=np.arange(len(c))
    plt.rcParams.update({'font.family':'DejaVu Sans','font.size':10,'axes.labelcolor':INK,'xtick.color':MUTED,'ytick.color':MUTED,'text.color':INK,'axes.edgecolor':GRID,'axes.spines.top':False,'axes.spines.right':False,'axes.titleweight':'bold','axes.titlepad':12,'axes.grid':True,'grid.color':GRID,'grid.linewidth':.7,'axes.axisbelow':True,'figure.facecolor':'white','axes.facecolor':'white','legend.frameon':False})
    def finish(fig,name,title,sub):
        fig.suptitle(title,x=.07,y=.98,ha='left',fontsize=17,fontweight='bold',color=INK)
        fig.text(.07,.98-.32/fig.get_figheight(),sub,ha='left',va='top',fontsize=9,color=MUTED)
        fig.text(.07,.016,'METROGUARD AI  /  MetroPT-3  /  Phase 1.4  /  Porto V1.0  •  '+('Training reference' if name.startswith('train') else 'Actual data · previously inspected benchmark' if name.startswith(('event','tradeoff','ablation','persistence')) else 'Actual dataset audit'),fontsize=8,color=MUTED)
        fig.tight_layout(rect=[.045,.055,.98,1-.64/fig.get_figheight()]); fig.savefig(dest/(name+'.png'),dpi=300,bbox_inches='tight'); fig.savefig(dest/(name+'.svg'),bbox_inches='tight'); plt.close(fig)
    # audit waterfall-style composition
    fig,ax=plt.subplots(figsize=(9,3.4)); a=p['window_audit']; vals=[a['usable_windows'],a['rejected_nonempty_windows'],a['empty_calendar_windows']]; colors=['#16A879','#F28C28','#cbd5e1']; left=0
    for v,k,col in zip(vals,['Layak','Ditolak','Kosong'],colors):
        ax.barh(0,v,left=left,color=col,height=.44,label=f'{k}: {v:,}'); left+=v
    ax.set(yticks=[]); ax.legend(loc='upper center',bbox_to_anchor=(.5,-.24),ncol=3); ax.grid(axis='y',visible=False)
    finish(fig,'audit-window','Ketersediaan window observasi','Window kosong dan tidak memenuhi syarat tidak digunakan dalam evaluasi.')
    fig,ax=plt.subplots(figsize=(9,3.5)); vals=[p['split'][k]['rows'] for k in ['train','calibration','review']]; left=0
    for v,k,col in zip(vals,['Training','Kalibrasi','Benchmark ditinjau'],['#007CA8','#F28C28','#64748B']):
        ax.barh(0,v,left=left,color=col,height=.52); ax.text(left+v/2,0,f'{k}\n{v:,}',ha='center',va='center',color='white' if k!='Kalibrasi' else INK,fontsize=9,fontweight='bold'); left+=v
    ax.set(yticks=[],xlabel='Window eligible, berurutan secara kronologis'); ax.grid(axis='y',visible=False)
    finish(fig,'audit-split','Pemisahan data tanpa random split','80/20 dari development reference; IF/LOF memakai 15.000 indeks fitting yang sama.')
    counts=pd.read_csv(run/'train-state-counts.csv'); counts['pct']=counts.rows/counts.rows.sum()*100
    fig,ax=plt.subplots(figsize=(8,4)); bars=ax.barh(counts.state,counts.pct,color=[STATE.get(s,'#64748B') for s in counts.state]); ax.invert_yaxis(); ax.set(xlabel='Persentase baris training (%)',xlim=(0,max(counts.pct)*1.25)); ax.bar_label(bars,labels=[f'{v:.3f}%  ({n:,})' for v,n in zip(counts.pct,counts.rows)],padding=5); ax.grid(axis='y',visible=False)
    finish(fig,'train-state','Distribusi kondisi operasional','State merupakan hasil heuristik sensor, bukan label kondisi kerusakan.')
    ref=pd.read_csv(run/'recovery-reference.csv'); fig,ax=plt.subplots(figsize=(8,4)); bars=ax.barh(ref.state,ref['median'],color=[STATE.get(s,'#64748B') for s in ref.state]); ax.axvline(0,color=INK,lw=1); ax.bar_label(bars,labels=[f'{v:+.3f}' for v in ref['median']],padding=5); ax.set(xlabel='Median perubahan tekanan (bar/menit)',xlim=(-.3,1.2)); ax.grid(axis='y',visible=False)
    finish(fig,'train-recovery','Pemulihan tekanan bersyarat state','Median dari pasangan berurutan dalam window dan state yang sama; training saja.')
    corr=pd.read_csv(run/'train-sensor-correlation.csv',index_col=0); fig,ax=plt.subplots(figsize=(10,8)); im=ax.imshow(corr,vmin=-1,vmax=1,cmap=LinearSegmentedColormap.from_list('div',['#2166ac','#ffffff','#E5484D'])); ax.set_xticks(range(len(corr)),corr.columns,rotation=60,ha='right'); ax.set_yticks(range(len(corr)),corr.index); ax.grid(False); fig.colorbar(im,ax=ax,shrink=.75,label='Pearson r');
    finish(fig,'train-correlation','Korelasi antar-sensor','Korelasi tidak membuktikan hubungan sebab-akibat.')
    fig,axs=plt.subplots(1,3,figsize=(13,5.2),sharey=True); vals=[c.mean_event_coverage*100,c.non_event_alarm_episodes_per_observed_day,c.detected_events]; names=['Coverage rata-rata (%)','Episode / hari terobservasi','Event terdeteksi'];
    for ax,v,n in zip(axs,vals,names):
        bars=ax.barh(x,v,color=PALETTE); ax.set_xlabel(n); ax.bar_label(bars,labels=[f'{i:.3f}' for i in v] if n!=names[2] else [str(int(i)) for i in v],padding=3,fontsize=8); ax.set_xlim(0,max(v)*1.25); ax.grid(axis='y',visible=False)
    axs[0].set_yticks(x,LABELS); axs[0].invert_yaxis(); finish(fig,'ablation-summary','Perbandingan tujuh skenario','Coverage, episode di luar event dan jumlah event tidak boleh dioptimalkan dari benchmark.')
    fig,ax=plt.subplots(figsize=(9,5.7));
    offsets=[(5,7),(5,7),(5,-13),(5,7),(5,10),(5,7),(5,7)]
    for i,r in enumerate(c.itertuples()): ax.scatter(r.non_event_alarm_episodes_per_observed_day,r.mean_event_coverage*100,s=65+35*r.detected_events,c=PALETTE[i],edgecolor='white',linewidth=1,zorder=3); ax.annotate(LABELS[i],(r.non_event_alarm_episodes_per_observed_day,r.mean_event_coverage*100),xytext=offsets[i],textcoords='offset points',fontsize=8)
    ax.set(xlabel='Episode alarm di luar event / hari terobservasi (lebih rendah ←)',ylabel='Coverage rata-rata (%) (lebih tinggi ↑)',xlim=(-.3,11.8),ylim=(-1.0,19)); finish(fig,'tradeoff-coverage','Trade-off cakupan dan beban alarm','Ukuran titik menunjukkan jumlah event terdeteksi; tidak ada satu pemenang semua metrik.')
    mat=e.pivot(index='model',columns='event_id',values='event_coverage').reindex(ids)*100; fig,ax=plt.subplots(figsize=(8.5,5.6)); im=ax.imshow(mat,vmin=0,vmax=max(1,mat.max().max()),cmap='YlGnBu',aspect='auto'); ax.set_xticks(range(4),['Event 1','Event 2','Event 3','Event 4']); ax.set_yticks(x,LABELS); ax.grid(False)
    for i in range(len(mat)):
        for j in range(len(mat.columns)):
            v=mat.iloc[i,j]; ax.text(j,i,f'{v:.2f}%',ha='center',va='center',color='white' if v>17 else INK,fontsize=9)
    fig.colorbar(im,ax=ax,label='Coverage (%)',shrink=.8); finish(fig,'event-coverage','Matriks cakupan per failure event','Nol berarti tidak ada alarm dalam interval laporan.')
    delay=e.pivot(index='model',columns='event_id',values='detection_delay_minutes').reindex(ids); fig,ax=plt.subplots(figsize=(8.5,5.6)); cmap=plt.get_cmap('Blues').copy(); cmap.set_bad('#e2e8f0'); im=ax.imshow(np.ma.masked_invalid(np.log1p(delay)),aspect='auto',cmap=cmap); ax.grid(False); ax.set_xticks(range(4),['Event 1','Event 2','Event 3','Event 4']); ax.set_yticks(x,LABELS)
    for i in range(len(delay)):
        for j in range(4):
            v=delay.iloc[i,j]; ax.text(j,i,'—' if pd.isna(v) else f'{v:.0f} m',ha='center',va='center',color='white' if pd.notna(v) and v>500 else INK)
    finish(fig,'event-delay','Keterlambatan deteksi per event','Warna memakai log(1 + delay); angka menunjukkan menit aktual. — = tidak terdeteksi.')
    # replay uses actual samples, no lines across missing windows
    trace=pd.read_csv(run/'recovery-trace.csv',parse_dates=['window_end']); scores=pd.read_csv(run/'window-scores.csv',parse_dates=['window_end']); selected=scores[scores.model.isin(ids[3:4]+ids[5:7])]; threshold=c.loc[c.model==ids[5],'threshold'].iloc[0]
    for event in p['events']:
        start,end=pd.Timestamp(event['start']),pd.Timestamp(event['end']); lo,hi=start-pd.Timedelta(minutes=30),end+pd.Timedelta(minutes=30); z=trace[trace.window_end.between(lo,hi)]; q=selected[selected.window_end.between(lo,hi)]; fig,ax=plt.subplots(4,1,sharex=True,figsize=(11,8),gridspec_kw={'height_ratios':[2,2,2,1.1]})
        for a in ax: a.axvspan(start,end,color='#f5d9a1',alpha=.32,zorder=0); a.set_xlim(lo,hi)
        ax[0].scatter(z.window_end,z.Reservoirs_mean,s=3,color='#00A9D6',alpha=.8); ax[0].set_ylabel('Reservoir (bar)')
        ax[1].scatter(z.window_end,z.expected_rate,s=4,color='#D9A600',alpha=.6,label='Ekspektasi'); ax[1].scatter(z.window_end,z.actual_rate,s=3,color='#64748B',alpha=.5,label='Aktual'); ax[1].set_ylabel('Recovery\n(bar/menit)'); ax[1].legend(loc='upper right',ncol=2)
        q5=q[q.model==ids[5]]; ax[2].scatter(q5.window_end,q5.score,s=3,color='#007CA8',alpha=.6); ax[2].axhline(threshold,color='#E5484D',ls='--',lw=1,label='Threshold bersama'); ax[2].set_ylabel('Skor fusion'); ax[2].legend(loc='upper right')
        for i,k in enumerate([ids[3],ids[5],ids[6]]):
            hit=q[(q.model==k)&q.alarm]; ax[3].scatter(hit.window_end,np.full(len(hit),i),marker='|',s=28,color=PALETTE[[3,5,6][i]])
        ax[3].set_yticks([0,1,2],['E03','E05','E06']); ax[3].set_ylim(-.5,2.5); ax[3].set_ylabel('Alarm'); locator=mdates.AutoDateLocator(minticks=4,maxticks=7); ax[3].xaxis.set_major_locator(locator); ax[3].xaxis.set_major_formatter(mdates.ConciseDateFormatter(locator));
        finish(fig,event['id']+'-replay',event['id'].replace('_',' ').title()+' | Replay historis','Area kuning: interval laporan. Titik: window aktual. E05 dan E06 berbagi skor/threshold.')
    # Persistence decomposition (raw flags vs retained alarms, outside interval only)
    fig,ax=plt.subplots(figsize=(8.2,4.3)); vals=c.set_index('model').loc[ids[5:7],'non_event_alarm_episodes']; bars=ax.bar(['E05 · k=1','E06 · k=3'],vals,color=PALETTE[5:7],width=.5); ax.bar_label(bars,labels=[str(v) for v in vals],padding=5,fontweight='bold'); ax.set(ylabel='Jumlah episode di luar event',ylim=(0,max(vals)*1.18)); ax.grid(axis='x',visible=False)
    finish(fig,'persistence-effect','Efek temporal persistence','Perbandingan terkontrol: skor dan threshold sama, hanya k yang berubah.')
    return dest

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('run',type=Path); args=parser.parse_args(); print(render(args.run))
