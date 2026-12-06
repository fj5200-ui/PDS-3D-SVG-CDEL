#!/usr/bin/env python3
"""V2.19 functional SVG 2D migration. The 60 non-icon assets and skins stay byte-identical.
Run only on the original V2.18 baseline; validates the complete planned file set."""
import json, re, subprocess, hashlib, html
from pathlib import Path
from xml.etree import ElementTree as ET
ROOT=Path(__file__).resolve().parents[1]
def load(n):return json.loads((ROOT/n).read_text())
def save(n,d):(ROOT/n).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def local(t):return t.split('}')[-1]
def read(n):return (ROOT/n).read_text()
def write(n,s):(ROOT/n).write_text(s)
items=load('manifest.json')
icons={x['id']:x for x in items if x['isIcon']}
assert len(icons)==190
assert sum(x['kind']=='native-svg-2.5d' for x in icons.values())==190
# Each 24-unit drawing is a functional silhouette, never a culturally approved artifact.
glyph={
'book':'M3 5 Q7.5 3 12 6 Q16.5 3 21 5 V19 Q16.5 17 12 20 Q7.5 17 3 19 Z M12 6V20',
'map':'M3 6L9 3 15 6 21 3V18L15 21 9 18 3 21Z M9 3V18 M15 6V21',
'film':'M3 9H21V20H3Z M3 9L2 5 20 2 21 6Z M7 4L10 7 M14 3L17 6 M10 12L15 15 10 18Z',
'speech':'M4 4H20Q22 4 22 6V16Q22 18 20 18H10L5 22V18H4Q2 18 2 16V6Q2 4 4 4Z M6 9H18 M6 13H15',
'event':'M3 5H21V21H3Z M7 3V7 M17 3V7 M3 9H21 M8 15L11 18 16 13',
'news':'M4 3H18V20H4Z M18 8H22V20H18 M7 7H15 M7 11H15 M7 15H15',
'heart':'M12 21L4.5 13.5C-1 8 6 1 12 7C18 1 25 8 19.5 13.5Z',
'notification':'M5 17H19L17 14V9A5 5 0 0 0 7 9V14Z M10 20Q12 23 14 20 M12 2V4',
'mail':'M3 5H21V19H3Z M3 6L12 13 21 6',
'search':'M10 3 A7 7 0 1 1 10 17 A7 7 0 1 1 10 3 M15 15L21 21',
'people':'M9 12A4 4 0 1 0 9 4A4 4 0 1 0 9 12 M2 21V19A7 7 0 0 1 16 19V21 M16 5A3 3 0 0 1 16 11 M18 14Q22 15 22 19V21',
'gear':'M10 2H14L15 5 18 6 21 5 23 9 20 12 23 15 21 19 18 18 15 19 14 22H10L9 19 6 18 3 19 1 15 4 12 1 9 3 5 6 6 9 5Z M12 9A3 3 0 1 1 12 15A3 3 0 1 1 12 9',
'play':'M7 4L20 12 7 20Z',
'pause':'M8 5V19 M16 5V19',
'upload':'M12 16V3 M7 8L12 3 17 8 M3 16V21H21V16',
'download':'M12 3V16 M7 11L12 16 17 11 M3 16V21H21V16',
'share':'M12 15V3 M7 8L12 3 17 8 M5 12H3V21H21V12H19',
'bookmark':'M6 3H18V21L12 17 6 21Z',
'top':'M4 3H20 M12 21V6 M6 12L12 6 18 12',
'link':'M10 13L14 9 M8 15L6 17A4 4 0 0 0 12 23L16 19A4 4 0 0 0 16 13 M16 9L18 7A4 4 0 0 0 12 1L8 5A4 4 0 0 0 8 11',
'photos':'M5 4H21V17H5Z M2 7V20H18 M5 15L10 10 14 14 17 11 21 15 M16 7H16.1',
'itinerary':'M5 5H5.1 M19 19H19.1 M5 7V12H19V17 M8 5H19 M5 19H16',
'calendar':'M3 5H21V21H3Z M7 3V7 M17 3V7 M3 9H21 M7 13H9 M12 13H14 M17 13H18 M7 17H9 M12 17H14',
'pin':'M12 22Q4 13 4 10A8 8 0 0 1 20 10Q20 13 12 22Z M12 7A3 3 0 1 1 12 13A3 3 0 1 1 12 7'
}
legacy={'pds3d-culture-book':'book','pds3d-community-map':'map','pds3d-map-pin':'pin','pds3d-film-board':'film','pds3d-language-bubble':'speech','pds3d-calendar':'calendar','pds3d-favorite-heart':'heart','pds3d-notification-bell':'notification','pds3d-search-lens':'search','pds3d-settings-gear':'gear'}
def flatten(s):
    gradients={}
    for m in re.finditer(r'<(?:linearGradient|radialGradient)\b[^>]*\bid="([^"]+)"[^>]*>.*?</(?:linearGradient|radialGradient)>',s,re.S):
        stops=re.findall(r'stop-color="([^"]+)"',m.group())
        assert stops,m.group()
        gradients[m.group(1)]=stops[len(stops)//2]
    s=re.sub(r'<(?:linearGradient|radialGradient)\b[^>]*>.*?</(?:linearGradient|radialGradient)>','',s,flags=re.S)
    s=re.sub(r'<filter\b[^>]*>.*?</filter>','',s,flags=re.S)
    s=re.sub(r'\sfilter="url\(#[^"]+\)"','',s)
    s=re.sub(r'url\(#([^)]*)\)',lambda m:gradients.get(m.group(1),m.group(0)),s)
    s=s.replace('data-pds-dimensional="2.5d"','data-pds-dimensional="2d"').replace('pds-depth-layer','pds-flat-layer')
    s=re.sub(r'--pvDepth:[^;}]+;?','',s)
    s=s.replace('<defs></defs>','')
    return s
def flat_glyph(old,x,theme=None,animated=False,symbol=False):
    view=ET.fromstring(old).get('viewBox')
    a,b,w,h=map(float,view.split());k=min(w,h)/24;tx=a+(w-24*k)/2;ty=b+(h-24*k)/2
    id=x['id'];name=html.escape(x['name'],quote=True);key=legacy.get(id,id.split('-',3)[-1])
    if id.startswith('py-06-'):key=id.split('-',3)[3]
    path=glyph[key];cls='flat_'+id.replace('-','_')
    dur=x['motion']['durationMs']
    style=f'.{cls}{{--pds-flat-ink:#243449}}[data-theme="dark"] .{cls},.{cls}[data-pds-theme="dark"]{{--pds-flat-ink:#E6EAF2}}.{cls}[data-pds-theme="light"]{{--pds-flat-ink:#243449}}@media(prefers-color-scheme:dark){{:root.{cls}:not([data-pds-theme]){{--pds-flat-ink:#E6EAF2}}}}'
    if animated:style+=f'@keyframes {cls}_draw{{from{{stroke-dasharray:1;stroke-dashoffset:1;opacity:.25}}to{{stroke-dasharray:1;stroke-dashoffset:0;opacity:1}}}}.{cls}.py-run .pds-flat-glyph{{animation:{cls}_draw calc({dur}ms * var(--py-time-scale,1)) cubic-bezier(.2,.7,.2,1) both}}@media(prefers-reduced-motion:reduce){{.{cls}.py-run .pds-flat-glyph{{animation:none}}}}'
    geom=f'<g transform="translate({tx:g} {ty:g}) scale({k:g})"><path class="pds-flat-glyph" pathLength="1" d="{path}" fill="none" stroke="{{INK}}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></g>'
    if symbol:return f'<symbol id="{id}" viewBox="{view}" data-pds-dimensional="2d"><title>{name}</title>'+geom.replace('{INK}','#E6EAF2' if theme=='dark' else '#243449')+'</symbol>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" role="img" aria-label="{name}" class="{cls}'+(' py-run' if animated else '')+f'" data-pds-asset="{id}" data-pds-dimensional="2d"'+(f' data-pds-theme="{theme}"' if theme else '')+(f' data-py-duration="{dur}"' if animated else '')+f'><style>{style}</style><title>{name}</title>'+geom.replace('{INK}','var(--pds-flat-ink)')+'</svg>'
changed=[]
def update(p,s):
 old=read(p)
 if s!=old:write(p,s);changed.append(str(p))
motion=load('motion-manifest.json')
for id,x in icons.items():
    simple=(ROOT/'line'/f'{id}.svg').exists()
    x['kind']='native-svg-2d'
    x['visualStyle']='flat-2d'
    if not simple:
        x['motion'].update(name='2D outline reveal',term='2D outline reveal',description='保留功能辨識及原觸發方式，以平面輪廓描線呈現，不使用透視、漸層或立體陰影。')
        if id.startswith('pds3d'):
            x['name']=x['name'].split('・')[0]+'・2D'
    x['motion']['status']='2D-functional'
    motion[id].update(x['motion'])
    for prefix,theme in [('',None),('themes/light/','light'),('themes/dark/','dark')]:
        for kind in ('svg','animated','line'):
            p=Path(prefix)/kind/f'{id}.svg'
            if not (ROOT/p).exists():continue
            s=read(p)
            new=flatten(s) if simple else flat_glyph(s,x,theme,kind=='animated')
            root=ET.fromstring(new)
            assert root.get('data-pds-dimensional')=='2d' and not any(local(n.tag) in ('filter','linearGradient','radialGradient') for n in root.iter()),p
            assert root.get('viewBox')==ET.fromstring(s).get('viewBox'),p
            update(p,new)
for p,theme in [('sprite.svg','light'),('sprite-light.svg','light'),('sprite-dark.svg','dark')]:
    src=read(p);seen=set()
    def sym(m):
        id=m.group(1)
        if id not in icons:return m.group()
        seen.add(id)
        if (ROOT/'line'/f'{id}.svg').exists():
            s=flatten(m.group());return s.replace('<symbol ','<symbol data-pds-dimensional="2d" ',1)
        return flat_glyph(read(icons[id]['file']),icons[id],theme,symbol=True)
    out=re.sub(r'<symbol\b[^>]*\bid="([^"]+)"[^>]*>.*?</symbol>',sym,src,flags=re.S)
    assert seen==set(icons),(p,len(seen))
    ET.fromstring(out);update(p,out)
save('manifest.json',items);save('motion-manifest.json',motion)
print(json.dumps({'functionalIds':len(icons),'customGlyphs':sum(not (ROOT/'line'/f'{id}.svg').exists() for id in icons),'svgFilesChanged':len(changed),'preservedNonIconIds':len(items)-len(icons),'changed':changed[:5]},ensure_ascii=False))
