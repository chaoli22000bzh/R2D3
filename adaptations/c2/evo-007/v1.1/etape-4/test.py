"""Parcours autonomes hors connexion."""
import sys,os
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
    def role(id):return '[data-server-role="'+id+'"]'
    def action(label):p.locator('.em-buttons').get_by_text(label,exact=True).click()
    def back():click('.em-pane>button')
    assert p.locator('[data-server-role]').count()==8
    click(role('identity'));K('ArrowDown');K('F5')
    assert el(role('smb')).get_attribute('aria-selected')=='true'
    action('Administrer');click('#launchNtfs');K('Escape');back()
    click(role('ad-ds'));assert el(role('ad-ds')).get_attribute('data-installed')=='false'
    assert el('.em-detail').bounding_box()['y']+el('.em-detail').bounding_box()['height']<=height
    action('Administrer le domaine');click('#launch');K('Escape');click('#launchLocal');K('Escape');back()
    action('Installer…');assert 'Ajouter comme contrôleur' in el('.em-content').inner_text();back()
    for service in ['http','cloud','mail']:
     click(role(service));action('Installer…');assert el('.em-content').is_visible();back()
    click(role('dhcp'));action('Installer…');assert el('.em-content input').is_visible();back()
    action('Démarrer');assert 'En service' in el(role('dhcp')).inner_text()
    action('Arrêter');action('Désinstaller…');K('Escape')
    assert 'Arrêté' in el(role('dhcp')).inner_text()
    action('Désinstaller…');click('.c2-modal-confirm')
    assert 'Non installé' in el(role('dhcp')).inner_text()
    p.locator('#machine').select_option('asset-dc01')
    assert 'Contrôleur de domaine' in el('.em-pane').inner_text()
    click(role('dns'));action('Redémarrer')
    assert 'Redémarrage en cours' in el(role('dns')).inner_text()
    assert p.locator('.em-buttons button').count()==1
    p.locator(role('dns')).get_by_text('En service').wait_for(timeout=5500)
    action('Administrer');assert el('.em-content input').is_visible();back()
    click(role('ad-ds'));action('Administrer');click('#launch');K('Escape');back()
    p.locator('.evo-manager nav').get_by_text('Bureau Windows').click()
    assert 'CYBERNET' in el('.evo-user').inner_text()
    click('#return');assert not errors,errors
    print(name,width,theme,'PASS',flush=True)
    p.close()
  b.close()
