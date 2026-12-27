"""Lancement de la préversion sur la seule interface locale."""
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
import webbrowser,sys
path=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parent/'site'
if not (path/'index.html').is_file():raise SystemExit('Dossier du site introuvable.')
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header('Cache-Control','no-store')
  super().end_headers()
 def list_directory(self,path):self.send_error(404)
 def guess_type(self,path):
  return 'text/javascript' if path.endswith(('.mjs','.js')) else super().guess_type(path)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(path))) as http:
 url='http://127.0.0.1:'+str(http.server_port)+'/'
 print(url,'   Ctrl+C pour fermer',flush=True)
 webbrowser.open(url)
 try:http.serve_forever()
 except KeyboardInterrupt:pass
