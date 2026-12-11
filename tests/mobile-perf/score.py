"""Compare the prespecified equal-weight geometry cohorts; exit incomplete instead of cherry-picking."""
from pathlib import Path
from statistics import median
from collections import defaultdict
import sys, json
from math import isfinite

def intervals(r, phase='idle'):
    a,b=r[phase+'Start']['epoch'],r[phase+'End']['epoch']
    rows=[v for v in r['frames'] if a<=v[0]<=b]
    return [( (v[1],v[2],v[3],v[4],tuple(v[5]) if v[5] else None),v[0]-u[0]) for u,v in zip(rows,rows[1:])]

def groups(values):
    out=defaultdict(list)
    for key,v in values:out[key].append(v)
    return out

def wq(rows,f):
    weight=sum(w for _,w in rows)
    s=0
    for x,w in sorted(rows):
        s+=w
        if s>=f*weight-1e-9:return x

def pair(a,b):
    ga,gb=[groups(intervals(r)) for r in [a,b]]
    common={k:min(len(v),len(gb[k])) for k,v in ga.items() if k in gb and k[-1] and all(isfinite(x) for x in k[-1])}
    n=sum(common.values());totals=[len(intervals(r)) for r in [a,b]]
    cover=[n/total if total else 0 for total in totals]
    metric=[]
    for g in [ga,gb]:
        w=[(v,n/len(g[k])) for k,n in common.items() for v in g[k]]
        metric.append({'p50':wq(w,.50),'p95':wq(w,.95)})
    return {'qualified':n>=20 and min(cover)>=.5,'matchedIntervals':n,'total':totals,'coverage':cover,'matched':metric}
def main(d):
    out={'pairs':{},'rows':{}}
    for name in ['A1','B1','B2','A2','B3','A3','A4','B4']:
        p=d/(name+'.json')
        if not p.exists():continue
        r=json.loads(p.read_text());assert r['ok'] and r['matched']
        out['rows'][name]={k:r[k] for k in ['idle','move','end','viewport','wasmSha','launcherSha']}
        out['rows'][name].update(pssBeforeKiB=r['before']['pssKiB'],pssAfterKiB=r['after']['pssKiB'])
    for i in range(1,5):
        paths=[d/(k+str(i)+'.json') for k in 'AB']
        if not all(p.exists() for p in paths):continue
        a,b=[json.loads(p.read_text()) for p in paths]
        assert a['wasmSha']==b['wasmSha'] and a['probeSha']==b['probeSha'] and a['release']==b['release']
        assert a['idle']['dims']==b['idle']['dims'] and a['spawn']==b['spawn']
        out['pairs'][i]=pair(a,b)
    all8=len(out['rows'])==8
    out['allQualified']=len(out['pairs'])==4 and all(p['qualified'] for p in out['pairs'].values())
    if all8:
        def seq(arm,key):return [out['rows'][arm+str(i)][key] for i in range(1,5)]
        out['medianPssMiB']={arm:{k:median(seq(arm,k))/1024 for k in ['pssBeforeKiB','pssAfterKiB']} for arm in 'AB'}
        out['medianEndZ']={arm:median(v[2] for v in seq(arm,'end')) for arm in 'AB'}
        out['motionMatched']=abs(out['medianEndZ']['B']-out['medianEndZ']['A'])<=1
        out['raw']={arm:{phase:{q:median(v[q] for v in seq(arm,phase)) for q in ['p50','p95','consoleRaf']} for phase in ['idle','move']} for arm in 'AB'}
        rawGate=all(out['raw']['B'][p][q]-out['raw']['A'][p][q]<=16.667 for p in ['idle','move'] for q in ['p50','p95'])
        out['gate']='INCONCLUSIVE'
        if out['allQualified'] and out['motionMatched'] and rawGate:
            out['fixedWorkload']={arm:{q:median(p['matched'][j][q] for p in out['pairs'].values()) for q in ['p50','p95']} for j,arm in enumerate('AB')}
            out['gate']='PASS' if all(out['fixedWorkload']['B'][q]-out['fixedWorkload']['A'][q]<=16.667 for q in ['p50','p95']) else 'HOLD'
    print(json.dumps(out,indent=2))
if __name__=='__main__':main(Path(sys.argv[1]))
