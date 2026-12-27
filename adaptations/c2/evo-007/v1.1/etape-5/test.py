"""Parcours autonomes hors connexion."""
import sys,os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 for name in sys.argv[2:] or ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if name=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,name).launch(**opts)
  for width,height in [(1024,600),(1366,768)]:
   for theme in ['light','dark']:
    p=b.new_page(viewport=dict(width=width,height=height),color_scheme=theme,offline=True)
    p.set_default_timeout(3200);errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    p.goto(Path(sys.argv[1]).resolve().as_uri())
    K=p.keyboard.press
    def el(s):return p.locator(s).first
    def click(s):el(s).click()
    def trace():return json.loads(el('pre').text_content())
    def result():return el('[data-result]').inner_text()
    def proof(n,op,pc,actor,code):
     entries=trace()
     assert len(entries)==n,entries
     e=entries[-1]
     assert e['action']=='identity.query' and e['request']['params']['request']['type']=='access.evaluateSmb'
     a=e['r2']['access']
     assert a==dict(machineId=pc,accountId=actor,networkAccountId=actor,serverId='asset-files',shareId='share-1',simulation=op),a
     assert e['revisionBefore']==e['revisionAfter']
     if code:assert e['outcome']['result']['code']==code and code not in result()
     else:assert e['outcome']['status']=='reussie'
    row='.smb-test tbody tr'
    click('#launchSmb')
    assert el('[data-read]').is_disabled() and el('[data-write]').is_disabled()
    assert p.locator(row).count()==3
    assert 'Administrateur local' not in el('.smb-test').inner_text()
    K('ArrowDown');K('ArrowDown')
    assert 'Julie' in el(row+'.sel').inner_text()
    K('Tab');K('Shift+Tab');K('F5');assert not trace()
    click('[data-read]')
    assert 'Lecture autorisée' in result() and 'Budget.txt' in el('[data-info]').inner_text()
    proof(1,'read','asset-pc01','account-2',None)
    click('[data-write]');assert 'Refus SMB' in result() and 'CYBERNET\\julie' in result()
    proof(2,'write','asset-pc01','account-2','share_insufficient_permission')
    K('F5');K('F5');assert len(trace())==2
    p.locator(row).filter(has_text='Paul').click()
    assert 'Julie' not in result() and not el('[data-info]').inner_text()
    click('[data-write]')
    assert 'Refus NTFS' in result() and 'PC02' in result() and 'CYBERNET\\paul' in result()
    proof(3,'write','asset-pc02','account-6','ntfs_insufficient_permission')
    pos=el('[data-result]').bounding_box();assert pos['y']+pos['height']<=height,pos
    p.locator(row).filter(has_text='admin').click()
    click('[data-write]');assert 'Écriture autorisée' in result()
    proof(4,'write','asset-pc01','account-1',None)
    click('[data-close]');K('Escape');assert len(trace())==4
    el('#mode').select_option('multi')
    picker=el('[name=smb-client-session]')
    opts=picker.locator('option').filter(has_text='julie')
    assert opts.count()==2 and len(set(opts.all_text_contents()))==2
    picker.select_option(opts.last.get_attribute('value'))
    click('#launchNtfs');click('#client')
    both=p.locator(row).filter(has_text='Julie')
    assert both.count()==2 and 'sel' in (both.last.get_attribute('class') or '')
    K('F5');assert not trace()
    K('Escape');K('Escape')
    el('#mode').select_option('remote')
    assert not picker.is_visible() and not el('#launchSmb').is_visible()
    assert 'prise en main distante' in el('.smb-entry').inner_text()
    click('#launchNtfs')
    assert not el('#client').is_visible()
    K('F5');K('Escape')
    assert not trace() and not errors,errors
    print(name,width,theme,'PASS',flush=True)
    p.close()
  b.close()
