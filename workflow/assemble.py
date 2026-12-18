from architecture import *
import copy,json
base=Document(Path(sys.argv[1])/'QFNU-Rizhao-v3.glb')
from ground import cut
cut(base)
court=Document(C/'sun-court.glb')
parts={k:Document(C/(k+'.glb')) for k in sites}
w=Writer(base);first=w.g['scenes'][0]['nodes'];kids={}
for i in base.roots:
    tag=base.nodes[i]['name']
    if tag in sites:
        x,y,a=sites[tag]
        n=copy.deepcopy(base.nodes[i]);n.pop('mesh');assert not n.get('children')
        j=w.add('nodes',n);part=parts[tag];q=w.node(part,part.roots[0],source_root=True)
        n['children']=[q];n.setdefault('extras',{})['survey_update']='1218'
        tr=np.linalg.inv(base.world[i])@np.array([x,0,-y,1])
        w.g['nodes'][q]['translation']=tr[:3].tolist();kids[tag]=q
    elif tag=='sun':
        j=w.node(base,i,flat=True);root=w.g['nodes'][j]
        q=w.node(court,court.roots[0],source_root=True);root['children']=[q]
        w.g['nodes'][q]['translation']=(np.linalg.inv(base.world[i])@np.array([-182,0,-156,1]))[:3].tolist()
    else:j=w.node(base,i)
    first.append(j)
assert set(kids)==set(sites)
order=first+[i for i in range(len(w.g['nodes'])) if i not in first];table={old:new for new,old in enumerate(order)}
w.g['nodes']=[w.g['nodes'][i]for i in order]
for n in w.g['nodes']:
    if 'children' in n:n['children']=[table[j]for j in n['children']]
w.g['scenes'][0]['nodes']=list(range(len(first)))
w.g['asset']['generator']='Quyuan Rizhao 3.1 / December exterior survey'
dst=HERE/'QFNU-Rizhao-v3.1.glb';w.save(dst);d=Document(dst)
assert d.ids==base.ids and len(d.world)==len(d.nodes)
assert all('uri' not in im for im in d.g['images'])
for k,q in kids.items():
    x,y,a=sites[k];t=d.world[table[q]]
    assert np.linalg.norm(t[:3,3]-[x,0,-y])<.0001
    assert np.linalg.norm(t[:3,:3]-parts[k].world[parts[k].roots[0]][:3,:3])<.0001
dst.with_suffix('.json').write_text(json.dumps(dict(sha256=digest(dst),counts={k:len(d.g[k]) for k in ('nodes','meshes','materials','images')})),encoding='utf8')
total=sum(d.g['accessors'][p['indices']]['count']//3 for i in range(len(d.nodes)) if 'mesh' in d.nodes[i] for p in d.prims(i))
(HERE/'validation/layout.json').write_text(json.dumps(dict(triangles_with_instances=total)),encoding='utf8')
print(len(d.roots),total,digest(dst))
ww=Writer(parts['d'])
for k,f in parts.items():ww.g['scenes'][0]['nodes'].append(ww.node(f,f.roots[0]))
ww.save(HERE/'update.glb')
