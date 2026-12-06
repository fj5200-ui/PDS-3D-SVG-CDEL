#!/usr/bin/env python3
"""Generate the exact catalogue intake registry without changing asset rights."""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
def read(name):
    return json.loads((ROOT/name).read_text(encoding='utf-8'))
def entry(item, kind, category, entrypoint, paths, recipe, note):
    for p in paths.values():
        if not (ROOT/p).is_file():
            raise ValueError(f"Missing {item['id']} asset: {p}")
    return dict(key=kind+':'+item['id'], id=item['id'], kind=kind, name=item['name'], term=item.get('term',''),
                category=category, status=item['status'], paths=paths, entrypoint=entrypoint,
                recipe=recipe, note=note, themes=['light','dark'])
def build():
    result=[]
    for x in read('manifest.json'):
        paths=dict(static=x['file'],light=x['light'],dark=x['dark'],animated=x['motion']['file'])
        result.append(entry(x,'svg',x['category'],'PDSIntegrate.mountSVG',paths,
            "PDSIntegrate.mountSVG(host, svgText, { theme, animated: false })",
            x.get('note','')+'；svgText 由應用層提供，沿用原素材核定狀態。'))
        result[-1]['visualStyle']='flat-2d' if x['isIcon'] else 'cultural-or-ui-depth'
    # Verified from existing tabs() callers; shared template does not imply identical business semantics.
    tab_family={
        'tabs-underline':'underline','tabs-pill':'pill','tabs-card':'cardtabs',
        'tabs-icon':'icon','tabs-scroll':'scrolltabs','tabs-vertical':'vertical',
        'segmented':'segmented','bottom-nav':'icon','pagination':'segmented',
        'conversation-list':'vertical','notification-center':'pill','workspace':'segmented',
        'layout-picker':'cardtabs','android-bottom':'icon','android-onboarding':'pill'
    }
    supported={'tabs-underline','tabs-pill','tabs-card','tabs-scroll','tabs-vertical','segmented'}
    button_family={'button-primary':'primary','button-secondary':'secondary','button-outline':'outline','button-text':'ghost','button-icon':'square','button-loading':'primary','button-danger':'danger'}
    input_family={'input-text':'text','search-box':'search','textarea':'textarea'}
    card_family={'card-image':'image','card-horizontal':'horizontal','card-feature':'feature','card-person':'person','card-media':'media','card-event':'event'}
    for x in read('ui-manifest.json'):
        note='本機互動示範；正式資料、事件、權限與狀態由 MAIN 接入。'
        if x['cat']=='Android 介面樣式':
            note+=' 此為 Web 介面參考，非原生 Compose 元件。'
        result.append(entry(x,'ui',x['cat'],'PDSIntegrate.mountComponent',
            dict(fragment=x['file'],runtime='pds-components.js',adapter='pds-integrate.js',style='pds.css'),
            'PDSIntegrate.mountComponent(host, '+json.dumps(x['id'])+', { theme })',note))
        if x['id'] in tab_family:
            result[-1]['reuse']={
                'family':'tabs','variant':tab_family[x['id']],
                'template':'tabs() in pds-components.js',
                'entrypoint':'PDSComponents.mountTabs' if x['id'] in supported else None,
                'status':'controlled-variant' if x['id'] in supported else 'shared-demo-template'
            }
            result[-1]['note']+='；同源頁籤外觀，不另建立重複元件。'
            if x['id'] in supported:
                result[-1]['demoRecipe']=result[-1]['recipe']
                result[-1]['demoEntrypoint']=result[-1]['entrypoint']
                result[-1]['entrypoint']='PDSComponents.mountTabs'
                result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
                result[-1]['recipe']='PDSComponents.mountTabs(host, { items, selectedId, variant: '+json.dumps(tab_family[x['id']])+', onSelect })'

        if x['id'] in button_family:
            variant=button_family[x['id']]
            extra=', icon: "search"' if variant=='square' else ', busy' if x['id']=='button-loading' else ''
            result[-1]['reuse']={'family':'button','variant':variant,'template':'buttonMarkup() in pds-components.js','entrypoint':'PDSComponents.mountButton','status':'controlled-primitive' if x['id']=='button-danger' else 'controlled-variant'}
            result[-1]['demoRecipe']=result[-1]['recipe']
            result[-1]['demoEntrypoint']=result[-1]['entrypoint']
            result[-1]['entrypoint']='PDSComponents.mountButton'
            result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
            result[-1]['recipe']='PDSComponents.mountButton(host, { label, variant: '+json.dumps(variant)+extra+', onAction })'
            result[-1]['note']+='；載入／停用／選取由應用層控制；危險動作確認及授權由業務層負責。'


        if x['id'] in input_family:
            variant=input_family[x['id']]
            result[-1]['reuse']={'family':'input','variant':variant,'template':'native u-input in pds-components.js','entrypoint':'PDSComponents.mountInput','status':'controlled-primitive'}
            result[-1]['demoRecipe']=result[-1]['recipe']
            result[-1]['demoEntrypoint']=result[-1]['entrypoint']
            result[-1]['entrypoint']='PDSComponents.mountInput'
            result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
            result[-1]['recipe']='PDSComponents.mountInput(host, { label, value, variant: '+json.dumps(variant)+', onChange })'
            result[-1]['note']+='；應用層持有正式值、驗證錯誤及搜尋結果；不含 demo 過濾、字數計算或 API。'

        if x['id'] in card_family:
            variant=card_family[x['id']]
            result[-1]['reuse']={'family':'card','variant':variant,'template':'cardFrame() in pds-components.js','entrypoint':'PDSComponents.mountCard','status':'controlled-primitive'}
            result[-1]['demoRecipe']=result[-1]['recipe']
            result[-1]['demoEntrypoint']=result[-1]['entrypoint']
            result[-1]['entrypoint']='PDSComponents.mountCard'
            result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
            result[-1]['recipe']='PDSComponents.mountCard(host, { title, description, variant: '+json.dumps(variant)+', actionLabel, onAction })'
            result[-1]['note']+='；media slot 由應用層提供；資料、導航、授權及操作狀態由應用層持有。'
        if x['id'] in ('checkbox','switch'):
            variant=x['id']
            result[-1]['reuse']={'family':'selection','variant':variant,'template':'native boolean input + existing u-switch skin','entrypoint':'PDSComponents.mountSelection','status':'controlled-primitive'}
            result[-1]['demoRecipe']=result[-1]['recipe']
            result[-1]['demoEntrypoint']=result[-1]['entrypoint']
            result[-1]['entrypoint']='PDSComponents.mountSelection'
            result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
            result[-1]['recipe']='PDSComponents.mountSelection(host, { label, checked, variant: '+json.dumps(variant)+', onChange })'
            result[-1]['note']+='；布林狀態由應用層控制，沒有假 API 或自動儲存。'
        if x['id']=='radio':
            result[-1]['reuse']={'family':'radio-group','variant':'native','template':'native fieldset + radio group','entrypoint':'PDSComponents.mountRadioGroup','status':'controlled-primitive'}
            result[-1]['demoRecipe']=result[-1]['recipe']
            result[-1]['demoEntrypoint']=result[-1]['entrypoint']
            result[-1]['entrypoint']='PDSComponents.mountRadioGroup'
            result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
            result[-1]['recipe']='PDSComponents.mountRadioGroup(host, { label, items, selectedId, onChange })'
            result[-1]['note']+='；唯一選取值、選項停用及操作接受由應用層控制。'
        if x['id']=='select':
            result[-1]['reuse']={'family':'select','variant':'native','template':'native select + existing u-input skin','entrypoint':'PDSComponents.mountSelect','status':'controlled-primitive'}
            result[-1]['demoRecipe']=result[-1]['recipe']
            result[-1]['demoEntrypoint']=result[-1]['entrypoint']
            result[-1]['entrypoint']='PDSComponents.mountSelect'
            result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
            result[-1]['recipe']='PDSComponents.mountSelect(host, { label, items, selectedId, onChange })'
            result[-1]['note']+='；單選、空值、驗證及權限由應用層控制；不含多選或遠端搜尋。'
        if x['id']=='multi-select':
            result[-1]['reuse']={'family':'multi-select','variant':'checkbox-disclosure','template':'native details and checkbox fieldset','entrypoint':'PDSComponents.mountMultiSelect','status':'controlled-primitive'}
            result[-1]['demoRecipe']=result[-1]['recipe']
            result[-1]['demoEntrypoint']=result[-1]['entrypoint']
            result[-1]['entrypoint']='PDSComponents.mountMultiSelect'
            result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
            result[-1]['recipe']='PDSComponents.mountMultiSelect(host, { label, items, selectedIds, onChange })'
            result[-1]['note']+='；多選、停用項保留、驗證及接受由應用層控制；遠端查詢不由元件負責。'
        if x['id'] in ('date','date-range'):
            variant='single' if x['id']=='date' else 'range'
            result[-1]['reuse']={'family':'civil-date','variant':variant,'template':'native date fields with PDS skin','entrypoint':'PDSComponents.mountDateField','status':'controlled-primitive'}
            result[-1]['demoRecipe']=result[-1]['recipe']
            result[-1]['demoEntrypoint']=result[-1]['entrypoint']
            result[-1]['entrypoint']='PDSComponents.mountDateField'
            result[-1]['paths'].update(types='types/shared-tabs.d.ts',contract='SHARED-COMPONENTS.md')
            result[-1]['recipe']='PDSComponents.mountDateField(host, { label, start, variant: '+json.dumps(variant)+', onChange })'
            result[-1]['note']+='；使用原生日期欄位作為受控替代入口，原 PDS 自訂月曆示範保留；日期為 YYYY-MM-DD 民用日期，應用層持有值及正式驗證。'
    for x in read('ui-motion-manifest.json'):
        result.append(entry(x,'motion','動效原型','PDSIntegrate.mountMotion',
            dict(asset=x['file'],runtime=x['runtime'],clock=x['clock']),
            'PDSIntegrate.mountMotion(host, '+json.dumps(x['id'])+', { theme, autoplay: false })',
            '動效原型；60 ± 5 FPS 是排程目標，非實體繪製保證。'))
    for id,name in [('pds-audio-player','音紋播放器'),('pds-video-player','影音播放器')]:
        result.append(entry(dict(id=id,name=name,status='local-player-example'),'media','媒體播放器',id,
            dict(runtime='media-players.js'), 'player.setMedia(mediaSource, label)',
            '原生媒體 custom element；由應用層提供已授權來源。'))
    for id,name,page,script,style,typefile,contract in [
        ('PDSAnswer','串流問答','examples/controlled-answer.html','pds-answer.js','styles/pds-answer.css','types/answer.d.ts','ANSWER-INTEGRATION.md'),
        ('PDSAnswerSession','多輪會話','examples/controlled-answer-session.html','pds-answer-session.js','styles/pds-answer-session.css','types/answer-session.d.ts','ANSWER-SESSION-INTEGRATION.md')]:
        result.append(entry(dict(id=id,name=name,status='controlled-presentation-adapter'),'pai','PAI 專項',id+'.mount',
            dict(preview=page,runtime=script,style=style,types=typefile,contract=contract),
            id+'.mount(host, options)','受控呈現 adapter；不另建 API、身份、帳務或知識服務。'))
    keys=[(x['kind'],x['id']) for x in result]
    if len(keys)!=len(set(keys)): raise ValueError('Duplicate registry entry')
    counts={k:sum(x['kind']==k for x in result) for k in ('svg','ui','motion','media','pai')}
    data=dict(schemaVersion=1,version=read('package.json')['version'],counts=counts,
        originalCatalogCount=sum(counts[k] for k in ('svg','ui','motion','media')),
        supplementalCount=counts['pai'],entries=result)
    (ROOT/'component-registry.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    print('Registry:',counts)
if __name__=='__main__': build()
