"""Sync state CSS and regenerate the fixed pressed SVG exports from canonical assets.
Canonical svg/theme/skin source files are part of the package and remain editable.
"""
from pathlib import Path
import re,json
from lxml import etree as E
R=Path(__file__).resolve().parents[1]
css=R/'pds.css';s=css.read_text();new=(R/'styles/pds-diagonal-buttons.css').read_text()
start='/* PDS 2.3 STATE STRIPES START */';end='/* PDS 2.3 STATE STRIPES END */'
s,n=re.subn(re.escape(start)+r'.*?'+re.escape(end),lambda _:start+'\n'+new+'\n'+end,s,flags=re.S);assert n==1,'Missing or duplicate state CSS block';css.write_text(s)
count=0
for theme in ('light','dark'):
 for aid in ('py-05-12-button-frame','pds3d-button-press'):
  path=R/'themes'/theme/'svg'/f'{aid}.svg';n=E.fromstring(path.read_bytes());n.set('data-pds-state','pressed');stripe=n.xpath('.//*[contains(@class,"pds-state-stripe")]')[0];stripe.set('opacity','1');out=path.parent.parent/'states'/f'{aid}-pressed.svg';out.parent.mkdir(exist_ok=True);out.write_bytes(E.tostring(n,encoding='utf-8'));count+=1
print(json.dumps({'pressedSvgExports':count,'stateCssSynced':True}))
