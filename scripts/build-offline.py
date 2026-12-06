#!/usr/bin/env python3
"""Reproducible offline distribution from the checked-out source. No network."""
from pathlib import Path
import hashlib, json, re, zipfile, subprocess
root=Path(__file__).resolve().parents[1]
version=json.loads((root/'package.json').read_text())['version']
label='V'+version.replace('-rc.','-RC')
subprocess.run(['python3',str(root/'scripts/build.py')],cwd=root,check=True)
def standalone(name):
    text=(root/name).read_text(encoding='utf-8')
    def style(match):
        path=(root/name).parent/match.group(1)
        assert path.resolve().is_relative_to(root.resolve()),path
        return '<style>'+path.read_text(encoding='utf-8')+'</style>'
    def script(match):
        path=(root/name).parent/match.group(1)
        assert path.resolve().is_relative_to(root.resolve()),path
        return '<script>'+path.read_text(encoding='utf-8').replace('</script','<\\/script')+'</script>'
    text=re.sub(r'<link rel="stylesheet" href="([^"]+)">',style,text)
    text=re.sub(r'<script src="([^"]+)"></script>',script,text)
    assert not re.search(r'<(?:script|link)\b[^>]*(?:src|href)=',text)
    return text.encode('utf-8')
files={'index.html':(root/'index.html').read_bytes(),'component-registry.json':(root/'component-registry.json').read_bytes()}
for name in ['examples/controlled-answer.html','examples/controlled-answer-session.html','examples/cms-server-page.html']:
    files[name]=standalone(name)
files['README.txt']=(
    'PDS '+label+'\n解壓縮後開啟 index.html。\n既有圖冊459項，另有PAI串流、多輪會話專項2項，CMS伺服器分頁為既有元件的補充展示。\n含可搜尋、篩選與下載的元件領用索引及獨立 JSON。所有互動資料為本機合成測試，不是正式站/API/文化知識。\n'
).encode('utf-8')
# Use explicit stable metadata so the archive can be reproduced from the same source.
files['SHA256SUMS.txt']=''.join(hashlib.sha256(data).hexdigest()+'  '+name+'\n' for name,data in sorted(files.items())).encode()
out=root/'offline'/('PDS-3D-SVG-CDEL-'+label+'-offline.zip')
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for name,data in sorted(files.items()):
        info=zipfile.ZipInfo(name,date_time=(2026,12,6,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o100644<<16
        z.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
with zipfile.ZipFile(out) as z:
    assert z.testzip() is None
    for name,data in files.items(): assert z.read(name)==data
receipt={'version':version,'file':str(out.relative_to(root)),'bytes':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'entries':[{'path':n,'bytes':len(v),'sha256':hashlib.sha256(v).hexdigest()} for n,v in sorted(files.items())]}
(root/('test-results/offline-v'+''.join(version.split('-')[0].split('.')[:2])+'-build.json')).write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(receipt,ensure_ascii=False))
