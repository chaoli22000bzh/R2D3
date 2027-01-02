from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import threading
server = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever, daemon=True).start()
import os, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

def btn(root, t):
    return root.get_by_role('button', name=t, exact=True)

def run(b, engine, t, v):
    raw = Path(v)
    v = raw.stem
    a = json.loads(raw.read_text())
    name = next((x['name'] for x in a['assembly']['modules']['registry']['assets'] if x['id'] == os.environ['SCANNER']))
    p = b.new_page(viewport={'width': 1366, 'height': 768}, color_scheme=t)
    p.set_default_timeout(60000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda e: errors.append(e.text[:140]) if e.type == 'error' else None)
    p.goto(f'http://127.0.0.1:{server.server_port}/index.html')
    nav = p.get_by_role('navigation', name='Navigation principale')
    btn(nav, 'Sauvegardes').click()
    p.locator('input[type=file]').set_input_files(raw)
    btn(p.locator('.c2-modal'), 'Restaurer').click()
    link = p.get_by_role('link', name=name, exact=True)
    link.wait_for()
    p.select_option('#demo-theme', 'dark' if t == 'dark' else 'pure')
    role = p.locator('#demo-role')
    selected = role.locator('option').filter(has_text=os.environ['ACTOR']).first
    role.select_option(selected.get_attribute('value'))
    p.wait_for_function("document.querySelector('#actor-role').textContent.includes('N1')")
    link.click()
    p.locator('summary').filter(has_text='Composants').first.click()
    btn(p, 'Modifier le composant').wait_for()
    btn(p.locator('.r2-detail-header'), 'Administration').click()
    frame = p.locator('.r2-admin-window:visible')
    btn(frame, 'Services').click()
    btn(frame, 'Fiche équipement').click()
    dialog = p.locator('.pw-services dialog[open]')
    print(engine, v, t, 'readonly', 'Lecture seule' in dialog.inner_text(), errors, flush=True)
    assert p.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/essai-2912/general-app-v28.js'))")
    assert 'Lecture seule' not in dialog.inner_text()
    assert dialog.locator('input').count() == 0
    feeder = dialog.locator('select[name=feeder]')
    assert feeder.input_value() == ''
    assert '100 feuilles' in feeder.locator('option:checked').inner_text()
    feeder.select_option('c1')
    if os.getenv('SHOTS'):
        p.screenshot(path=Path(os.environ['SHOTS']) / f'{engine}-{v}-{t}-edition.png')
    btn(dialog, 'Enregistrer').click()
    dialog.wait_for(state='hidden')
    assert '200 feuilles' in frame.locator('[data-service=scanner]').inner_text()
    for key in ['smb', 'smtp']:
        frame.locator('[role=tab]').nth(1 if key == 'smb' else 2).click()
        assert frame.locator('[data-path] input' if key == 'smb' else '[data-mail] input[name=host]').is_enabled()
    btn(frame, 'Fermer l’administration').click()
    choices = p.locator('select[name=feeder]:visible')
    assert '200 feuilles' in choices.locator('option:checked').inner_text()
    choices.select_option('ba1')
    btn(p, 'Modifier le composant').click()
    assert '100 feuilles' in choices.locator('option:checked').inner_text()
    btn(p.locator('.r2-detail-header'), 'Administration').click()
    btn(frame, 'Fiche équipement').click()
    assert '100 feuilles' in feeder.locator('option:checked').inner_text()
    btn(dialog, 'Annuler').click()
    assert not errors, errors
    print('PASS site', engine, t, v, flush=True)
    p.close()
with sync_playwright() as pw:
    for engine in ('chromium', 'firefox'):
        b = getattr(pw, engine).launch(**{'executable_path': os.getenv('CHROMIUM_PATH')} if engine == 'chromium' else {})
        for v in sys.argv[1:]:
            for theme in ('light', 'dark'):
                run(b, engine, theme, v)
        b.close()
