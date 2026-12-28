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

def timer(label, op, check):
    start = time.monotonic()
    op()
    check.wait_for(state="visible")
    p.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
    print(browser, label, round((time.monotonic()-start)*1000), "ms", flush=True)

with sync_playwright() as pw:
    for browser in sys.argv[3:] or ["chromium", "firefox"]:
        opts = {"executable_path":os.environ["CHROME_BIN"]} if browser=="chromium" and "CHROME_BIN" in os.environ else {}
        b = getattr(pw,browser).launch(**opts)
        for pc in ["PC01", "SRV-FICHIERS"]:
            errors = []
            p = b.new_page(viewport={"width":1024,"height":600})
            p.set_default_timeout(20000)
            p.route("**/*",route)
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.on("requestfailed", lambda r: errors.append(r.url))
            p.goto("https://recette.invalid/")
            p.wait_for_function("document.getElementById('startup-status').hidden")
            def button(s):
                return p.get_by_role("button", name=s, exact=True).last
            button("Sauvegardes").click()
            p.locator("input[type=file]").last.set_input_files(park)
            button("Restaurer").click()
            p.get_by_text(pc,exact=True).first.dblclick()
            if pc=="PC01":
                tab = p.locator("[data-computer-admin=network]")
                timer(pc,button("Administration").click,tab)
                interface = p.locator("[name=network-port]").last
                timer("Interfaces réseau",tab.click,interface)
                addr = p.locator("[name=network-address]").last
                for i in range(3):
                    if i:
                        interface.select_option(value="")
                    timer("LAN1",lambda:interface.select_option(label="LAN1 (Ethernet)"),addr)
                    assert addr.input_value()=="192.168.10.20"
                alert = p.get_by_text("Windows a détecté un conflit d'adresses IP.",exact=True)
                assert not alert.count()
                for ip in ["192.168.10.22","192.168.10.20"]:
                    addr.fill(ip)
                    button("Enregistrer IPv4").click()
                    alert.first.wait_for(state="visible" if ip.endswith(".22") else "hidden")
                    assert addr.input_value()==ip
                print(browser,"conflit et retour à la normale PASS",flush=True)
            else:
                button("Administration").click()
                account = p.locator("[name=identity-account]").last
                timer("Identity Access",button("Administrer Identity Access").click, account)
                account.select_option("account-1")
                p.locator("[name=credential-revision]").last.fill("0")
                timer("Ouverture de session",button("Ouvrir la session").click,p.locator("#launchLocal"))
                assert "CYBERNET\\admin" in account.evaluate("a=>a.form.parentElement.innerText")
            assert not errors,errors
            p.close()
        b.close()
