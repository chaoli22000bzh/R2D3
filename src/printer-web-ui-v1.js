import { maskFor } from "./printer-web-v1.js";
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (t, a, c = "") => '<button type="button" class="' + c + '" data-action="' + a + '">' + t + "</button>";
const svg = (d, c, n) =>
  '<svg width="' +
  n +
  '" height="' +
  n +
  '" viewBox="0 0 24 24" fill="none" stroke="' +
  c +
  '" stroke-width="1.7"><path d="' +
  d +
  '"/></svg>';
const line = (k, v) => '<div class="line"><span>' + k + "</span><span>" + esc(v) + "</span></div>";
export function mountPrinterWeb({ page, assembly, assetId, commandId, sourcePortId, result }) {
  const host = page.ownerDocument.createElement("div"),
    shadow = host.attachShadow({ mode: "open" }),
    $ = (q) => shadow.querySelector(q);
  page.replaceChildren(host);
  shadow.innerHTML = `<style>
 :host{display:block;width:100%;text-align:left;font:14px Arial,sans-serif;--bg:#f4f6fa;--fg:#192533;--card:white;--line:#ccc;--err:#ad3131;--blue:#065fae;color:var(--fg)}
 :host([data-dark]){color-scheme:dark;--bg:#1a222e;--card:#252f3d;--fg:#f0f4fc;--line:#435264;--blue:#8dcaff;--err:#ffa9a9}
 *{box-sizing:border-box;min-width:0}button,input,select{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:4px;padding:6px;max-width:100%}
 button:enabled{cursor:pointer}.flex,footer{display:flex;align-items:center;gap:8px}.grow{flex:1}.line{display:grid;grid-template-columns:39% 1fr;gap:8px;align-items:center}
 .primary{color:white}.bad{color:var(--err)}.web,.mfc{min-height:510px}small{display:block}
 @media(max-width:850px){.web .vendor{display:block}.web .content .line{grid-template-columns:1fr}}
.web{background:var(--card);flex:1;display:flex;flex-direction:column;overflow:auto;font:14px Arial,sans-serif}.brand{justify-content:space-between;flex-wrap:wrap;padding:16px 24px;border-bottom:1px solid var(--line)}.brand strong{color:#143d9d;font:bold 29px Arial;letter-spacing:-2px}:host([data-dark]) .brand strong{color:#9bc6ff}.brand b{font-size:18px}.vendor{display:grid;grid-template-columns:235px 1fr;flex:1}.vendor nav{background:#30344f;color:white;padding:13px 0;font-size:13px}.vendor nav button{border:0;background:transparent;border-radius:0;color:white;display:block;width:100%;text-align:left;padding:10px 15px}.vendor nav button:disabled{opacity:.69}.vendor nav button:hover{background:#424a70;color:white}.vendor nav .sel{background:#486ae3}.vendor nav .child{padding-left:34px}.vendor nav .deep{padding-left:55px}.access{margin:0 13px 10px;border-bottom:1px solid #555976;padding:4px 0 14px;line-height:1.45}.access input{width:100%;background:#fff;color:#222;border-radius:4px;font-size:13px;padding:5px}.access button.login{display:inline-block;background:#474e6b;width:auto;padding:6px 9px;white-space:nowrap;border-radius:3px}.access small{font-size:12px;color:#e3e7fb}.access .bad{color:#ffbdbd}
.content{padding:26px 5%;max-width:840px}.content h1{font-size:21px;font-weight:700;letter-spacing:0;border-bottom:1px solid var(--line);padding-bottom:12px}.content h2{border-top:1px solid var(--line);padding-top:18px;font-size:14px}.content input,.content select{padding:5px 8px;border-radius:3px}.content .line{grid-template-columns:44% 1fr;margin:12px 0}.content footer{justify-content:end;border-top:1px solid var(--line);margin-top:24px;padding-top:16px}.ready{background:#dfffcf;color:#203a17;padding:8px;margin:8px 0 22px}.gauge{width:24px;height:64px;background:#e4e6e9;padding:3px;display:flex;align-items:end;margin:10px 0 4px}.gauge i{height:var(--toner,78%);width:100%;background:#393939}.content .primary{background:#365cc9}.content .bad{font-size:13px}
.mfc{--ink:#0c3280;--panel:white;--rule:#ccc;--border:#005598;--steel:linear-gradient(#fff 38%,#eee 64%,#bbb);--rail:linear-gradient(#0b4091,#0d3693 25%,#152c73 55%);font:14px Arial,sans-serif;background:var(--panel);color:var(--ink);display:flex;flex-direction:column;flex:1;overflow:auto;container-type:inline-size}
:host([data-dark]) .mfc{--ink:#d7e7ff;--panel:#192335;--rule:#45566c;--border:#448ac7;--steel:linear-gradient(#26354a,#172132);--rail:linear-gradient(#0d3d86,#101f48)}
.mfc button,.mfc select,.mfc input{font:inherit;border:1px solid #888;border-radius:3px;padding:1px 3px;color:var(--fg);background:var(--panel);height:22px;vertical-align:middle}
.mfc button,.mfc select{background:var(--steel);white-space:nowrap;cursor:pointer}
.mfc button:disabled{opacity:1;cursor:default}
.mfc input[type=radio],.mfc input[type=checkbox]{margin:0 4px 0 0;width:14px;height:14px;accent-color:#0064bd}
.mfc .mast{background:var(--steel);padding:10px 10px 0;border:1px solid #bbb;border-radius:6px 6px 0 0;margin-top:8px}
.mfc .toprow{display:flex;align-items:center;gap:12px;padding-bottom:5px;border-bottom:1px solid var(--rule)}
.mfc .toprow>b{font-size:24px;width:28%;white-space:nowrap;min-width:255px}
.mfc strong{font:bold 30px/1 Arial;letter-spacing:-2px;margin-left:auto}
.mfc .signin{display:flex;align-items:center;gap:0;font-size:12px;font-weight:bold;background:var(--steel);border:1px solid #bbb;padding-left:4px}
.mfc #pass{width:105px;height:21px;background:#fffcc8;color:#111}
.mfc .signin button{color:inherit;font-weight:bold;border:0;height:20px;line-height:18px}
.mfc .arr{background:linear-gradient(#1bbada,#103479);color:white;font-size:15px;display:inline-block;line-height:15px}
.mfc .topnav{display:flex;gap:3px;align-items:end;min-height:42px;flex-wrap:wrap}
.mfc .topnav button{font-size:13px;border-radius:4px 4px 0 0;padding:2px 9px;border-bottom:0;background:var(--panel);height:23px}
.mfc .topnav .active{background:linear-gradient(#0073ad,#0b4091);color:white;border-color:#0b4091}
.mfc .support{margin-left:auto;align-self:center;display:flex;align-items:center;border:1px solid #aaa;border-radius:4px;font:bold 11px/1 Arial;padding:2px 8px;gap:5px}
.mfc .support i{font-size:25px;color:#00a4c5}
.mfc .second{background:#0b4091;color:white;display:flex;justify-content:center;align-items:center;min-height:29px;position:relative}
.mfc .second button{background:none;color:white;border:0;border-left:1px solid white;padding:0 18px;font-size:13px;border-radius:0;height:15px}
.mfc .second .active{font-weight:bold;padding-left:5px}
.mfc .second .active:before{content:'▸　'}
.mfc .layout{display:grid;grid-template-columns:clamp(195px,19%,232px) 1fr;gap:10px;flex:1}
.mfc aside{background:var(--rail);padding:13px 0 15px 7px;border-radius:0 0 4px 4px}
.mfc aside button{display:block;width:100%;border:0;background:none;color:white;text-align:left;white-space:normal;height:auto;padding:5px 5px 5px 17px;font:13px/17px Arial;border-radius:4px 0 0 4px}
.mfc aside .subitem{padding-left:37px}
.mfc aside .active{background:var(--panel);color:var(--ink);padding-left:9px}
.mfc aside .active:before{content:'▸ '}
.mfc button:enabled:hover{background:#dceeff;color:#06367d}
.mfc section{border:2px solid var(--border);border-radius:5px;margin-top:7px;padding:22px 4.7% 32px}
.mfc h1{font:bold 20px Arial;letter-spacing:0;border-bottom:2px solid var(--rule);padding-bottom:5px;margin:0 0 26px}
.mfc h2{font:bold 18px Arial;margin:7px 0}
.mfc hr{border:0;border-bottom:1px solid var(--rule);margin:18px 0}
.mfc .field{display:grid;grid-template-columns:min(43%,235px) 1fr;margin-left:5.5%;align-items:center;min-height:33px;line-height:1.45}
.mfc .field input:not([type=checkbox],[type=radio]){width:160px}
.mfc .field .sleep{background:#dfffcc;color:black;padding:5px;border:1px solid #ccc;max-width:262px}
.mfc .field .lit{color:#eb1313}:host([data-dark]) .mfc .field .lit{color:#ff8585}
.mfc .foot{text-align:center;font-size:12px;padding:4px}
.mfc .jump{background:none;color:inherit;border:0;font-size:12px;height:auto;float:right}
.mfc .link{border:0;background:transparent;color:inherit;text-decoration:underline;font-weight:bold}
.mfc .field .wide{width:100%!important;max-width:294px}
.mfc .services{display:grid;grid-template-columns:110px 165px 118px;gap:16px 10px;margin:32px 1%;max-width:100%;overflow:auto}
@container(max-width:850px){.mfc .support{display:none}.mfc .topnav{padding-top:8px}.mfc .topnav button{padding:2px 5px}.mfc section{padding:14px}.mfc .field{margin:0}.mfc .toprow{flex-wrap:wrap}.mfc .layout{gap:4px}}
@container(max-width:665px){.mfc .layout{display:block}.mfc aside{padding:4px}.mfc aside button{display:inline-block;width:auto;padding:5px!important;border-radius:3px}.mfc .field{grid-template-columns:1fr;gap:4px;margin:10px 0}.mfc .toprow>b{font-size:18px;width:auto;min-width:0}.mfc strong{font-size:22px;order:-1;margin:0}.mfc .toprow{gap:5px}.mfc .second button{padding:0 8px}.mfc .second .jump{display:none}.mfc h1{margin-bottom:12px}.mfc .services{grid-template-columns:24% 43% 24%;font-size:12px}.mfc .foot{font-size:10px}}

</style><main></main><p role="status"></p>`;
  const theme = () => host.toggleAttribute("data-dark", !!host.closest('[data-ctp-theme="dark"]'));
  const observer = new MutationObserver(theme);
  for (let n = host.parentElement; n; n = n.parentElement)
    observer.observe(n, { attributes: true, attributeFilter: ["data-ctp-theme"] });
  theme();
  let device = result.printer,
    admin = null,
    webPage = "home",
    networkOpen = false,
    wiredOpen = false,
    webDraft = null,
    net;
  const mac = device.mac.replace(/[^a-f0-9]/gi, "-"),
    brn = "BRN" + mac.replaceAll("-", "").toUpperCase();
  const mfc = /MFC-/i.test(device.model);
  const route = {
    sourcePortId,
    address: result.address,
    service: result.service,
    port: result.service === "https" ? 443 : 80,
    printerId: device.printerId,
  };
  function send(op, params = {}) {
    const id = commandId(),
      r = assembly.dispatch({
        commandVersion: 1,
        id,
        targetId: assetId,
        type: "winprint." + op,
        params: { ...route, session: admin, ...params },
      });
    if (!r?.result?.success) {
      const msg = $("#webErr") || $("#loginError") || $("p[role=status]");
      msg.textContent = r?.result?.message || r?.message || "Accès refusé.";
      return null;
    }
    if (op === "webLogin") admin = id;
    return r.result;
  }
  function logout() {
    if (admin) send("webLogout");
    admin = null;
    webDraft = null;
    networkOpen = wiredOpen = false;
    webPage = "home";
  }
  function render() {
    const c = device.config;
    net = {
      ip: c.address,
      mask: maskFor(c.prefix),
      method: c.mode.toUpperCase(),
      gateway: c.gateway || "",
      apipa: c.apipa,
    };
    const stateLabel = !device.enabled
      ? "Impression désactivée"
      : device.toner === 0
        ? "Remplacer toner"
        : device.drum === 0
          ? "Remplacer tambour"
          : "Prêt";
    host.style.setProperty("--toner", Math.min(100, Math.max(0, Number(device.toner ?? 0))) + "%");
    $("main").innerHTML = mfc ? brotherUI(stateLabel) : hlUI(stateLabel);
    $("p[role=status]").textContent = "";
  }
  function navigate(key) {
    const n = Number(key.slice(1));
    if (!admin && n) {
      $("#loginError").textContent = "Veuillez vous connecter.";
      return;
    }
    if ($("#method")) webDraft = getWeb();
    if (!mfc && (n === 1 || n === 2)) {
      if (n === 1) networkOpen = !networkOpen;
      else wiredOpen = !wiredOpen;
    } else {
      const next = (
        mfc
          ? ["home", "state", "tcp", "node", "ether", "services", "protocol", "smtp"]
          : ["home", "", "", "tcp", "node", "ether", "state"]
      )[n];
      if (admin) {
        const r = send("webView", { page: next });
        if (!r) return;
        if (JSON.stringify(r.device.config) !== JSON.stringify(device.config)) webDraft = null;
        device = r.device;
      }
      webPage = next;
    }
    render();
  }
  shadow.addEventListener("click", (e) => {
    const key = e.target.closest("button")?.dataset.action;
    if (!key) return;
    if (key === "logout") {
      logout();
      render();
    } else if (key === "cancel") {
      webDraft = null;
      render();
    } else if (key === "bottom" || key === "top")
      $(".mfc " + (key === "top" ? ".mast" : ".foot")).scrollIntoView({ block: "nearest" });
    else navigate(key);
  });
  shadow.addEventListener("change", (e) => {
    if (e.target.id !== "method") return;
    webDraft = getWeb();
    if (webDraft.method === "DHCP") webDraft = { ...net, method: "DHCP", apipa: webDraft.apipa };
    render();
  });
  shadow.addEventListener("submit", (e) => {
    e.preventDefault();
    if (e.target.querySelector("#pass")) {
      const password = $("#pass").value;
      $("#pass").value = "";
      if (send("webLogin", { password })) render();
    } else if (!e.target.querySelector("#method")) {
      logout();
      render();
    } else {
      const d = getWeb(),
        configuration = {
          address: d.ip,
          mode: d.method.toLowerCase(),
          mask: d.mask,
          gateway: d.gateway,
          apipa: d.apipa,
        };
      const r = send("webSave", { configuration, expected: device.config });
      if (!r) return;
      const proof = r.detail033;
      if (proof.after.address !== route.address) {
        admin = null;
        webDraft = null;
        $("main").textContent =
          "Les paramètres ont été enregistrés. L’adresse IP a changé. Reconnectez-vous à la nouvelle adresse.";
      } else {
        device.config = proof.after;
        webDraft = null;
        render();
        $("#webErr").textContent = proof.changed ? "Les paramètres ont été enregistrés." : "Aucune modification.";
        $("#webErr").className = "";
      }
    }
  });
  render();
  return {
    destroy() {
      observer.disconnect();
      logout();
      host.remove();
    },
  };
  function brotherUI(stateLabel) {
    let home = webPage === "home",
      wired = ["tcp", "node", "ether"].includes(webPage);
    let nav = (t, n, sel = false, c = "") =>
      n === null ? "<button disabled>" + t + "</button>" : btn(t, "m" + n, sel ? "active" : c);
    const arr = '<span class="arr">➜</span>';
    let auth =
      '<form class="signin">' +
      (admin
        ? "<button>Déconnexion " + arr + "</button>"
        : '<label>Connexion <input type="password" id="pass" autocomplete="off"></label><button aria-label="Connexion">' +
          arr +
          "</button>") +
      "</form>";
    let tabs =
      nav("Général", 0, home) +
      (admin
        ? ["Carnet d'adr.", "Fax", "Copie", "Imprimer", "Numérisation", "Administrateur"]
            .map((s) => nav(s, null))
            .join("") + nav("Réseau", 1, !home)
        : "");
    let sub = home ? "" : nav("Réseau", 1, !wired) + nav("Câblé", 2, wired) + nav("Sécurité", null);
    let menu = home
      ? nav("Etat", 0, true) +
        nav("Fréquence de rafraîchissement automatique", null) +
        (admin
          ? [
              "Information d'entretien",
              "Listes/Rapports",
              "Trouver périphérique",
              "Contact et emplacement",
              "Mode Veille",
              "Arrêt auto.",
              "Volume",
              "Ecran",
            ]
              .map((t) => nav(t, null))
              .join("")
          : "")
      : wired
        ? nav("TCP/IP (Câblé)", 2, webPage === "tcp") +
          nav("Nom du noeud (Câblé)", 3, webPage === "node", "subitem") +
          nav("NetBIOS (Câblé)", null) +
          nav("IPv6 (Câblé)", null) +
          nav("Ethernet", 4, webPage === "ether") +
          nav("État 802.1x authentification", null)
        : nav("Etat du réseau", 1, webPage === "state") +
          nav("Protocole", 6, ["protocol", "smtp"].includes(webPage)) +
          nav("Avis", null) +
          nav("Rapports de messagerie", null) +
          nav("Service", 5, webPage === "services");
    return (
      '<div class="mfc"><div class="mast"><div class="toprow"><b>' +
      esc(device.model.replace(/ series$/i, "")) +
      " series</b>" +
      auth +
      '<span class="bad" id="loginError"></span><strong>brother</strong></div><div class="topnav">' +
      tabs +
      '<div class="support"><i>∿</i>Brother<br>Solutions Center</div></div></div><div class="second">' +
      sub +
      '<button class="jump" style="position:absolute;right:0;border:none;bottom:1px" data-action="bottom">Bottom ▼</button></div><div class="layout"><aside>' +
      menu +
      "</aside><section>" +
      mfcPanel(stateLabel) +
      '</section></div><div class="foot">' +
      btn("Top ▲", "top", "jump") +
      "Copyright(C) 2000-2015 Brother Industries, Ltd. All Rights Reserved.</div></div>"
    );
  }
  function mfcPanel(stateLabel) {
    const f = (t, v) => '<div class="field"><b>' + t + "</b><div>" + v + "</div></div>",
      h = (t) => "<h1>" + t + "</h1>",
      eth = f("Ethernet 10/100BASE-TX", '<b class="lit">(Actif)</b>'),
      node = f("Nom du noeud", brn) + f("adresse MAC", mac.toLowerCase().replaceAll(":", "-"));
    let d = webDraft || net;
    if (webPage === "home")
      return (
        h("Etat") +
        f("Etat du périphérique", '<div class="sleep">' + stateLabel + "</div>") +
        f(
          '<span style="font-weight:400;padding-left:8%">Rafraîchissement automatique</span>',
          '<label><input type="radio" name="refresh" checked>Non</label>　<label><input type="radio" name="refresh">Oui</label>',
        ) +
        f(
          "Niveau du toner",
          '<div style="width:39px;text-align:center"><div class="gauge" style="width:28px;height:60px;margin:18px auto 4px"><i style="background:#211b1b"></i></div>BK</div>',
        ) +
        "<hr>" +
        f("Langue Web", '<select disabled style="width:96px;opacity:1"><option>Auto</option></select>') +
        "<hr>" +
        f(
          "Emplacement du périphérique",
          '<div class="flex">' +
            svg("M12 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8M6 13h12v9H6z", "currentColor", 30) +
            " Contact :</div>",
        ) +
        f(
          "",
          '<div class="flex" style="margin:14px 0">' +
            svg("M1 12L12 2l11 10h-4v10H5V12z", "currentColor", 30) +
            " Emplacement :</div>",
        ) +
        "<hr>"
      );
    if (webPage === "state")
      return (
        h("Etat du réseau") +
        '<h2 style="margin-left:5.5%">Cablé</h2>' +
        eth +
        f("Type de carte", "NC-8900h") +
        node
      );
    if (webPage === "node") return h("Nom du noeud (Câblé)") + node;
    if (webPage === "ether") return h("Ethernet") + eth + f("Mode Ethernet", "Auto");
    if (webPage === "services")
      return (
        h("Service") +
        '<div class="services"><b></b><b>Nom du service</b><b>Nom du port</b>' +
        [brn, "BINARY_P1", "TEXT_P1", "POSTSCRIPT_P1", "PCL_P1", brn + "_AT"]
          .map(
            (s, i) =>
              '<b style="text-align:right;text-decoration:underline">Service ' +
              (i + 1) +
              "</b><span>" +
              s +
              "</span><span>P1</span>",
          )
          .join("") +
        "</div><hr>"
      );
    if (webPage === "protocol")
      return (
        h("Protocole") +
        f("SMTP", btn("Paramètres avancés>>", "m7", "link")) +
        f("Port 9100", device.enabled ? "Activé" : "Désactivé")
      );
    if (webPage === "smtp") {
      const smtp = assembly.query({ type: "scan.smtp.config", targetId: device.printerId }).config ?? {};
      const radio = (text, selected) => '<input type="radio" ' + (selected ? "checked" : "") + ">" + text;
      return (
        h("SMTP") +
        f("Etat", "Activé") +
        '<hr><h2>Paramètres d’envoi des e-mails (SMTP)</h2><fieldset disabled style="border:0;padding:0">' +
        f("Adresse du serveur", '<input class="wide" value="' + esc(smtp.host || "0.0.0.0") + '">') +
        f("Port", '<input style="width:60px" value="' + esc(smtp.port || 25) + '">') +
        f(
          "Méthode d’authentification sur le serveur",
          radio("Aucun", !smtp.username) + "<br>" + radio("SMTP-AUTH", !!smtp.username),
        ) +
        f("Nom du compte SMTP-AUTH", '<input class="wide">') +
        f("Mot de passe du compte SMTP-AUTH", "") +
        f("Entrez un mot de passe", '<input class="wide" type="password">') +
        f("Retapez le mot de passe", '<input class="wide" type="password">') +
        f(
          "SSL/TLS",
          radio("Aucun", !smtp.security || smtp.security === "none") +
            "<br>" +
            radio("SSL", smtp.security === "ssl") +
            "<br>" +
            radio("TLS", smtp.security === "starttls") +
            '<br><input type="checkbox">Vérifier le certificat de serveur',
        ) +
        f(
          "Adresse e-mail du périphérique",
          '<input class="wide" value="' + esc(smtp.email || brn.toLowerCase() + "@example.com") + '">',
        ) +
        "<hr><u>Certificat AC&gt;&gt;</u><p><u>Rapport de messagerie&gt;&gt;</u></p><u>Avis&gt;&gt;</u><hr><button>Annuler</button>　<button>Envoyer</button></fieldset>"
      );
    }
    return (
      h("TCP/IP (Câblé)") +
      "<form>" +
      eth +
      ["Adresse IP", "Masque de sous-réseau", "Passerelle"]
        .map((t, i) =>
          f(
            '<label for="w' + i + '">' + t + "</label>",
            '<input id="w' +
              i +
              '" value="' +
              esc(d[["ip", "mask", "gateway"][i]]) +
              '" ' +
              (d.method === "STATIC" ? "" : "readonly") +
              ">",
          ),
        )
        .join("") +
      f(
        '<label for="method">Méthode d’amorçage</label>',
        '<select id="method"><option>DHCP</option><option ' +
          (d.method === "STATIC" ? "selected" : "") +
          ">STATIC</option></select>",
      ) +
      f(
        "",
        '<label><input id="apipa" type="checkbox" ' +
          (d.apipa !== false ? "checked" : "") +
          ">Activer APIPA</label>",
      ) +
      '<hr><div style="margin-left:5.5%"><button type="button" class="link" disabled>Paramètres avancés&gt;&gt;</button></div><hr><p class="bad" id="webErr"></p>' +
      btn("Annuler", "cancel") +
      "　<button>Envoyer</button></form>"
    );
  }
  function hlUI(stateLabel) {
    let nav = (n, t, c = "") =>
      btn(t, "h" + n, c + (["home", "", "", "tcp", "node", "ether", "state"][n] === webPage ? " sel" : ""));
    let access = admin
      ? '<div class="flex"><span class="grow">Administrateur</span>' +
        btn("Déconnexion", "logout", "login") +
        "</div>"
      : '<form><label for="pass">Mot de passe</label><div class="flex"><input type="password" id="pass" autocomplete="off"><button class="login">Connexion</button></div><small id="loginError" class="bad"></small><small>Accès de formation uniquement</small></form>';
    return (
      '<div class="web"><div class="brand flex"><b>' +
      esc(device.model) +
      '</b><strong>brother</strong></div><div class="vendor"><nav><div class="access">' +
      access +
      "</div>" +
      nav(0, "⌂　Accueil") +
      nav(0, "État", "child") +
      "<button disabled>▸　Général</button><button disabled>▸　Imprimer</button>" +
      nav(1, (networkOpen ? "▾" : "▸") + "　Réseau") +
      (networkOpen
        ? nav(2, (wiredOpen ? "▾" : "▸") + "　Câblé", "child") +
          (wiredOpen
            ? nav(3, "TCP/IP", "deep") +
              nav(4, "Nom du nœud", "deep") +
              nav(5, "Ethernet", "deep") +
              nav(6, "État du réseau", "deep")
            : "") +
          '<button disabled class="child">Protocole</button>'
        : "") +
      '<button disabled>▸　Sécurité</button><button disabled>▸　Administrateur</button></nav><section class="content">' +
      contentWeb(stateLabel) +
      "</section></div></div>"
    );
  }
  function contentWeb(stateLabel) {
    let base = line("Nom du nœud", brn) + line("Adresse MAC", mac);
    if (webPage === "home")
      return (
        '<h1>État</h1><b>État de l’appareil</b><div class="ready">' +
        stateLabel +
        '</div><h2>Durée de vie restante</h2><div class="gauge"><i></i></div>Toner noir<h2>Informations relatives à l’appareil</h2>' +
        line("Nom du modèle", esc(device.model)) +
        base
      );
    if (webPage === "node") return "<h1>Nom du nœud (Câblé)</h1>" + base;
    if (webPage === "ether")
      return (
        "<h1>Ethernet</h1>" +
        line("Mode Ethernet", "Auto") +
        line("État de la liaison", "1000BASE-T Full Duplex") +
        base
      );
    if (webPage === "state")
      return (
        "<h1>État du réseau</h1>" +
        line("Interface", "Câblé") +
        line("État", "Actif") +
        base +
        line("Adresse IP", net.ip)
      );
    let d = webDraft || net;
    return (
      '<h1>TCP/IP (Câblé)</h1><form><label class="line">Méthode d’amorçage<select id="method"><option value="DHCP">AUTO (DHCP)</option><option value="STATIC" ' +
      (d.method === "STATIC" ? "selected" : "") +
      ">STATIC</option></select></label>" +
      ["Adresse IP", "Masque de sous-réseau", "Passerelle"]
        .map(
          (t, i) =>
            '<label class="line">' +
            t +
            '<input id="w' +
            i +
            '" value="' +
            esc(d[["ip", "mask", "gateway"][i]]) +
            '" ' +
            (d.method === "DHCP" ? "disabled" : "") +
            "></label>",
        )
        .join("") +
      line("Adresse MAC", mac) +
      '<p class="bad" id="webErr"></p><footer><button class="primary">Envoyer</button>' +
      btn("Annuler", "cancel") +
      "</footer></form>"
    );
  }
  function getWeb() {
    return {
      method: $("#method").value,
      ip: $("#w0").value.trim(),
      mask: $("#w1").value.trim(),
      gateway: $("#w2").value.trim(),
      apipa: $("#apipa")?.checked ?? net.apipa,
    };
  }
}
