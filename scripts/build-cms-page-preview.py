"""Build the self-contained local fixture preview, without network."""
from pathlib import Path
root=Path(__file__).resolve().parents[1]
src=(root/'examples/cms-server-page.html').read_text()
src=src.replace('<link rel="stylesheet" href="../pds.css">','<style>'+ (root/'pds.css').read_text()+'</style>')
for name in ['pds-motion-clock.js','media-players.js','pds-playback.js','pds-components.js']:
 token='<script src="../'+name+'"></script>'
 assert src.count(token)==1,name
 src=src.replace(token,'<script>'+ (root/name).read_text().replace('</script','<\\/script')+'</script>')
(root/'offline').mkdir(exist_ok=True)
(root/'offline/PDS-3D-SVG-CDEL-V2.13.0-RC1-cms-page.html').write_text(src)
