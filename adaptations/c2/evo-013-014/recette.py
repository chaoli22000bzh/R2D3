"""Contrôle autonome Perf01 en mémoire. La sauvegarde source reste intacte."""
from pathlib import Path
import os, sys, mimetypes, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()
park = Path(sys.argv[2]).resolve()
assert park.is_file() and (root / "index.html").is_file()

def route(r):
    url = urlparse(r.request.url)
    f = (root / (url.path.lstrip("/") or "index.html")).resolve()
    if url.hostname != "recette.invalid" or not f.is_relative_to(root) or not f.is_file():
        return r.abort()
    mime = "text/javascript" if f.suffix in (".mjs", ".js") else mimetypes.guess_type(str(f))[0]
    r.fulfill(body=f.read_bytes(), content_type=mime or "application/octet-stream")

import json
with sync_playwright() as pw:
 for browser in sys.argv[3:]:
  opts={'executable_path':os.environ['CHROME_BIN']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,browser).launch(**opts)
  page=b.new_page(viewport={'width':1024,'height':600})
  page.route('**/*',route)
  page.set_default_timeout(12000)
  errors=[]
  page.on("pageerror",lambda e: errors.append(str(e)))
  if (root.parent/'parc-3010.php').is_file():
   page.route('https://recette.invalid/bench',lambda r:r.fulfill(body='<body style="margin:0"><iframe style="width:100%;height:100%;border:0"></iframe>',content_type='text/html'))
   page.goto('https://recette.invalid/bench')
   page.evaluate("""async park=>{const {mountPedagogicalPark}=await import('/src/pedagogical-bridge-v30-1.js');window.app=await mountPedagogicalPark({iframe:document.querySelector('iframe'),applicationUrl:'/index.html',park,actorId:'user-11',supportLevel:1,deposit:async({state})=>{window.saved=state;return {ok:true,data:{depositId:'test'},revision:1}}})}""",json.load(open(park)))
   p=page.frames[1]
  else:
   p=page
   p.goto('https://recette.invalid/')
   p.wait_for_function("document.getElementById('startup-status').hidden")
   p.get_by_text('Sauvegardes',exact=True).first.click()
   p.locator('input[type=file]').last.set_input_files(park)
   p.get_by_text('Restaurer',exact=True).last.click()
  def btn(s):return p.get_by_role('button',name=s,exact=True).last
  p.get_by_text('PC01',exact=True).first.dblclick()
  table=p.locator('.parc-ports').last
  def ipv4(port):
   return table.locator('tbody tr').filter(has_text=port).first.locator('td').nth(3).text_content()
  assert ipv4("LAN1")=="192.168.10.20/24"
  assert ipv4("WIFI1")=="Non attribuée"
  assert ipv4("USB01")=="Sans objet"
  print(browser,root,'initial PASS')
  btn('Administration').click()

  p.locator('[data-app=network-command]').first.click()
  entry=p.locator('[name=windows-network-command]').last
  output=p.locator('.c2win-terminal pre').last
  for dest in ['192.168.10.22','192.0.2.77']:
   entry.fill('ping '+dest);entry.press('Enter')
   assert 'Envoi' in output.text_content() and 'Statistiques' not in output.text_content()
   page.wait_for_timeout(1450)
   lines=output.text_content()
   assert 'Statistiques Ping' in lines and lines.count('Réponse de' if dest.endswith('.22') else 'Délai')==4,lines
   assert ('reçus = 4, perdus = 0' if dest.endswith('.22') else 'reçus = 0, perdus = 4') in lines
  print('ping PASS')
  for cmd in ['ipconfig /all','arp -a']:
   entry.fill(cmd);entry.press('Enter')
   assert '192.168.10.20' in output.text_content()
  p.locator('[data-computer-admin=network]').click()
  interface=p.locator('[name=network-port]').last
  addr=p.locator('[name=network-address]').last
  for port,ip in [('LAN1','192.168.10.61'),('LAN1','192.168.10.20'),('WIFI1','192.168.11.34')]:
   interface.select_option(label=port+(' (Ethernet)' if port=='LAN1' else ' (Wi-Fi)'))
   p.locator('[name=network-mode]').last.select_option('static')
   addr.fill(ip)
   p.locator('[name=network-prefix]').last.fill('24')
   btn('Enregistrer IPv4').click()
   print(port,ipv4(port))
   assert ipv4(port)==ip+'/24'
  assert ipv4('LAN1')=='192.168.10.20/24'
  p.locator('[name=network-mode]').last.select_option('dhcp')
  btn('Enregistrer IPv4').click()
  print('DHCP',ipv4('WIFI1'))
  assert ipv4('WIFI1')!='192.168.11.34/24'
  interface.select_option(label='LAN1 (Ethernet)')
  p.locator('[name=network-mode]').last.select_option('dhcp')
  btn('Enregistrer IPv4').click()
  print('DHCP LAN1',ipv4('LAN1'))
  assert ipv4('LAN1')!='192.168.10.20/24'
  btn("Demander / renouveler le bail").click()
  print("Bail",ipv4("LAN1"),addr.input_value())
  assert addr.input_value() and ipv4("LAN1").startswith(addr.input_value()+"/")
  btn("Libérer le bail").click()
  assert ipv4("LAN1")=="Non attribuée"
  assert not errors,errors
  if p!=page:
   print(page.evaluate('app.submit()'))
   trace=page.evaluate("saved.pedagogicalTrace.entries.filter(e=>e.source==='windows.command')")
   assert [e['request']['command'] for e in trace]==['ping 192.168.10.22','ping 192.0.2.77','ipconfig /all','arp -a']
   assert [e['outcome']['result']['success'] for e in trace]==[True,False,True,True]
   print('traces PASS')
  b.close()
