"""Separate, descriptive stock-vs-stock shader workload classifier. Not a frame-time score."""
import json,sys
from collections import Counter
from pathlib import Path
d=Path(sys.argv[1]);out={'kind':'workload-attribution-only','runs':{}}
for k in ['P-stock-1','P-stock-2']:
    r=json.loads((d/(k+'.json')).read_text());assert r['ok'] and r['matched']
    rows=[v for v in r['frames'] if r['idleStart']['epoch']<=v[0]<=r['idleEnd']['epoch']]
    def pack(v):
        assert v[6] and all(k not in ['unbound','unidentified','program:'] for k in v[6]),'uncategorized draw'
        assert(sum(row[0] for row in v[6].values()),sum(row[1] for row in v[6].values()))==(v[1],v[4]),'program totals mismatch'
        return json.dumps(v[6],sort_keys=True)
    counter=Counter(pack(v) for v in rows);m,h=counter.most_common(1)[0]
    out['runs'][k]={'stationaryFrames':len(rows),'modeFrames':h,'mode':json.loads(m),'modes':len(counter),'lights':sorted({tuple(v[5]) for v in rows}),'spawn':r['spawn'],'raster':r['idle']['dims']}
a,b=[out['runs'][k]['mode'] for k in out['runs']]
out['differences']={k:[a.get(k),b.get(k)] for k in sorted(a.keys()|b.keys()) if a.get(k)!=b.get(k)}
out['onlyCloudDiffers']=bool(out['differences']) and all(k.startswith('cloud:') for k in out['differences'])
print(json.dumps(out,indent=2))
