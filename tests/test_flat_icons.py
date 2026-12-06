"""Compare against the pinned baseline and prove scope/compatibility, not visual approval."""
from pathlib import Path
from xml.etree import ElementTree as ET
import subprocess,json,re
root=Path(__file__).resolve().parents[1]
base='5ab8ae07d5c89a85034d2b383831d4e09bbbaaf6'
def old(path):return subprocess.check_output(['git','show',base+':'+str(path)],cwd=root)
items=json.loads((root/'manifest.json').read_text());prev=json.loads(old('manifest.json'))
assert [x['id'] for x in items]==[x['id'] for x in prev]
assert all(x['status']==y['status'] and x['note']==y['note'] if 'note' in x else x['status']==y['status'] for x,y in zip(items,prev))
assert len(items)==250
icons={x['id'] for x in items if x['isIcon']}
assert len(icons)==190
def t(n):return n.tag.split('}')[-1]
def flat(n):
 assert n.get('data-pds-dimensional')=='2d'
 assert not any(t(x) in ('filter','linearGradient','radialGradient') or 'filter' in x.attrib for x in n.iter())
 assert not re.search(r'url\(#[^)]*(?:-depth|-shadow)\)',ET.tostring(n,encoding='unicode'))
paths=[Path(p) for p in subprocess.check_output(['git','ls-files','*.svg'],cwd=root,text=True).splitlines()]
assert len(paths)==2105
flat_count=preserved=sprite_count=0
for p in paths:
 data=(root/p).read_bytes()
 n=ET.fromstring(data)
 ids=[x.get('id') for x in n.iter() if x.get('id')]
 assert len(ids)==len(set(ids)),p
 if p.name in ('sprite.svg','sprite-light.svg','sprite-dark.svg'):
  before={x.get('id'):ET.tostring(x) for x in ET.fromstring(old(p)) if t(x)=='symbol'}
  assert {x.get('id') for x in n if t(x)=='symbol'}==set(before)
  for x in n:
   if t(x)!='symbol':continue
   if x.get('id') in icons:flat(x);sprite_count+=1
   else:assert ET.tostring(x)==before[x.get('id')],(p,x.get('id'))
 elif p.stem in icons and p.parts[0] in ('svg','animated','line','themes'):
  flat(n);flat_count+=1
  prevn=ET.fromstring(old(p))
  assert n.get('viewBox')==prevn.get('viewBox'),p
  assert n.get('data-pds-theme')==prevn.get('data-pds-theme'),p
 else:
  assert data==old(p),p;preserved+=1
assert flat_count==1608 and preserved==494 and sprite_count==570,(flat_count,preserved,sprite_count)
assert (root/'brand/pinuyumayan-logo.png').read_bytes()==old('brand/pinuyumayan-logo.png')
assert (root/'ui-manifest.json').read_bytes()==old('ui-manifest.json')
assert (root/'ui-motion-manifest.json').read_bytes()==old('ui-motion-manifest.json')
report={'base':base,'version':json.loads((root/'package.json').read_text())['version'],'functionalIds':len(icons),'preservedNonIconIds':60,'flatStandaloneVariants':flat_count,'flatSpriteSymbols':sprite_count,'preservedSvgFiles':preserved,'totalSvgFiles':len(paths),'logoUnchanged':True,'uiCatalogUnchanged':True,'culturalFlagsUnchanged':True,'status':'passed','physicalPaintFpsMeasured':False}
(root/'test-results/flat-icons-v219.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(report,ensure_ascii=False))
