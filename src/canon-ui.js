import {scanViewer,paintScan} from "./scan-document.js";
import { paper as brotherPaper } from "./controlcenter4-ui.js";
import { style } from "./canon-style.js";
import { options as choices, defaults, smbPath } from "./canon-scan.js";
function surface(root) {
  const host = document.createElement("section");
  host.dataset.canon = "";
  root.append(host);
  const shadow = host.attachShadow({
    mode: "open"
  });
  shadow.innerHTML = '<style>' + style + '</style><div id="physical"></div><div class="wrap"><div id="moving"></div></div><dialog id="pop"></dialog>';
  const theme = () => host.toggleAttribute("data-dark", !!host.closest('[data-ctp-theme="dark"]'));
  const observer = new MutationObserver(theme);
  observer.observe(host.closest("[data-ctp-theme]") ?? document.documentElement, {
    attributes: true,
    attributeFilter: ["data-ctp-theme"]
  });
  theme();
  return {
    shadow,
    destroy() {
      observer.disconnect();
      host.remove();
    }
  };
}
const esc = x => String(x ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const paths = {
  home: 'M3 11 12 3 21 11V21H15V14H9V21H3Z',
  file: 'M5 2H15L20 7V22H5ZM14 2V8H20M8 12H16M8 16H15',
  mail: 'M2 5H22V19H2ZM2 5L12 13 22 5M2 19L9 11M22 19L15 11',
  usb: 'M7 8H17V20Q12 25 7 20ZM9 8V2H15V8M10 5V6M14 5V6M10 17H14',
  scan: 'M3 11H21V20H3ZM4 9 18 3 20 7M7 15H9M13 16H18',
  print: 'M6 8V3H18V8M5 18H2V8H22V18H19M6 14H18V22H6ZM17 11H19',
  pc: 'M2 3H22V17H2ZM12 17V21M7 21H17',
  cloud: 'M6 18A5 5 0 1 1 7 8A7 7 0 0 1 20 11A4 4 0 0 1 19 18Z',
  folder: 'M2 5H10L12 8H22V20H2ZM2 19L5 11H23L21 19',
  send: 'M2 10L22 2 14 22 11 13ZM11 13L22 2',
  book: 'M5 3H20V21H5ZM3 7H7M3 12H7M3 17H7M11 8H16M11 12H17',
  start: 'M12 2A10 10 0 1 1 11.99 2ZM10 8L16 12 10 16Z',
  stop: 'M4 4H20V20H4Z',
  list: 'M9 5H22M9 12H22M9 19H22M3 5H4M3 12H4M3 19H4',
  gear: 'M12 5A7 7 0 1 0 12.01 5M12 9A3 3 0 1 0 12.01 9M12 2V5M12 19V22M2 12H5M19 12H22M5 5L7 7M17 17L19 19M5 19L7 17M17 7L19 5',
  net: 'M8 2H16V9H8ZM2 16H10V22H2ZM14 16H22V22H14ZM12 9V12M6 16V12H18V16',
  eject: 'M3 15L12 4 21 15ZM3 19H21',
  eye: 'M2 12Q12 -3 22 12Q12 27 2 12ZM9 12A3 3 0 1 0 9.01 12'
};
const icon = (k, c = 'currentColor') => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="' + c + '" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="' + paths[k] + '"/></svg>';
const btn = (t, a, c = '', i = '') => '<button type="button" class="' + c + '" ' + (a ? 'data-action="' + a.replace(/[(]([^)]*)[)]$/, ":$1").replaceAll("'", "") + '"' : 'disabled') + '>' + (i ? icon(i) : '') + t + '</button>';
function paper(f) {
  if(f.document)return '<canvas class="paper" style="padding:0;height:auto" aria-label="Aperçu"></canvas>';
  if (!f.original) return '<div class="paper"></div>';
  return '<div class="paper"><b>'+esc(f.name)+'</b></div>';
}
export function mountCanon({
  physical,
  root,
  assembly,
  scanner,
  query,
  send
}) {
  const ui = surface(root),
    $ = q => ui.shadow.querySelector(q),
    modal = $("#pop");
  const state = () => query("winprint.canonState");
  const sharedOriginals = query("winprint.originals").status==="ok";
  const operation = (op, p) => send("winprint.canon" + op, p);
  let source,selectedReading,preview=false,previewIndex=0,group=null;
  let optionScreen="send",field,draft;
  function usbValid(){
    return kind!=="usb"||!selected?.spaceId||sticks.some(k=>k.id===selected.spaceId&&k.mount?.assetId===scanner&&!k.safe);
  }
  function removed(){
    clearTimeout(timer);
    pending=null;group=null;selected=null;target=-1;
    modal.close();error("Support retiré.");
  }
  let screen = "home",
    kind = "send",
    notice = "",
    readOnly = false,
    settings,
    auth,
    pending,
    lastAttempt,
    timer;
  let jobs = [],
    sticks = [],
    book = [],
    folders = [],
    target = -1,
    selected = null;
  const current = () => sticks.findIndex(k => k.mount?.assetId === scanner);
  const location = j => j?.to || j?.path || j?.label || sticks.find(k => k.id === j?.spaceId)?.name || j?.folderId || "";
  function defaultsForJob() {
    const names = state().jobs.map(j => j.name.split(".")[0]);
    let name = "Document",
      i = 1;
    while (names.includes(name)) name = "Document_" + ++i;
    const initial=sharedOriginals?query("winprint.originals").settings:defaults;
    source=initial.source;
    selectedReading=null;
    settings = {
      ...Object.fromEntries(Object.keys(choices).map(k=>[k,initial[k]])),
      name
    };
  }
  function home() {
    if (pending) return cancel();
    kind = "send";
    group=null;preview=false;previewIndex=0;
    target = -1;
    selected = null;
    notice = "";
    defaultsForJob();
    move("home");
  }
  function move(s) {
    screen = s;
    canon();
  }
  function refresh() {
    const d = state();
    if (!d.jobs) return;
    jobs = d.jobs.map(j => ({
      ...j,
      title: j.spaceId ? "Lire et mémoriser" : j.folderId ? "Cloud Connector" : "Lire et Envoyer",
      status: {
        done: "Terminé",
        pending: "En cours",
        failed: "Échec",
        cancelled: "Annulé"
      }[j.status]
    }));
    sticks = (assembly.query({
      type: "storage.usb.list"
    }).spaces ?? []).filter(s => s.type === "usb").map(s => ({
      ...s,
      safe: s.id === d.ejected
    }));
    auth = query("cloud.status").identity;
    book = [...d.contacts.map(to => ({
      destination: "smtp",
      to
    })), ...(query("scan.smb.config").paths ?? []).map(path => ({
      destination: "smb",
      path
    }))];
    const key = sticks[current()];
    if(physical){
      const row=(name,value,control)=>'<div class="pw-row"><span><strong>'+name+'</strong><small>'+esc(value)+'</small></span>'+control+'</div>';
      physical.innerHTML=(sharedOriginals?"":row("Vitre du scanner",d.plate?"Original":"Aucun original",btn(d.plate?"Retirer":"Poser un original",pending?"":"toggleOriginal()")))+
        row(key?esc(key.name):"Clé USB",key?(key.safe?"Éjectée":"Insérée"):"Non insérée",key?btn("Retirer","removeKey()"):btn("Brancher","chooseKey()"));
      return;
    }
    $("#physical").innerHTML = (sharedOriginals?"":btn(d.plate ? "Retirer l’original de la vitre" : "Poser un original sur la vitre", pending ? "" : "toggleOriginal()")) + (key ? btn("Retirer la clé", "removeKey()") + esc(key.name) + (key.safe ? " · Éjectée" : "") : btn("Brancher une clé", "chooseKey()"));
  }
  function toggleOriginal() {
    operation("Original", {
      loaded: !state().plate
    });
    refresh();
  }
  function chooseKey() {
    dialog("Supports amovibles", sticks.map((k, i) => btn(esc(k.name) + (k.mount ? " · Occupée" : " · Libre"), k.mount ? "" : "plug(" + i + ")")).join("") || "Aucune clé disponible.");
  }
  function plug(i) {
    const asset = query("asset.get").asset;
    const port = asset?.ports.find(p => p.type === "usb-a" && !p.connectedCableIds?.length);
    modal.close();
    const r = send("storage.usb.mount", {
      spaceId: sticks[i].id,
      portId: port?.id
    });
    notice = r.success ? "Support mémoire disponible." : r.message;
    canon();
  }
  function removeKey() {
    if (!sticks[current()]?.safe) return dialog("Retrait du support", "Le support n’a pas été éjecté.", btn("Annuler", "modal.close()") + btn("Retirer", "unplug()"));
    unplug();
  }
  function unplug() {
    modal.close();
    const k = sticks[current()];
    if (k) send("storage.usb.remove", {
      spaceId: k.id
    });
    if(screen==="error")return;
    if (pending?.spaceId) {
      clearTimeout(timer);
      pending = null;
      notice = "Support retiré.";
      move("error");
    } else canon();
  }
  function eject() {
    dialog("Retirer support", esc(sticks[current()]?.name), btn("Annuler", "modal.close()") + btn("Éjecter", "safe()", "primary"));
  }
  function safe() {
    modal.close();
    const r = operation("Eject", {
      spaceId: sticks[current()]?.id
    });
    notice = r.success ? "Le support peut être retiré." : r.message;
    canon();
  }
  function brief() {
    dialog("Aide", esc(query("asset.get").asset?.model));
  }
  function dialog(title, html, actions = btn('Fermer', 'modal.close()', 'primary')) {
    modal.innerHTML = '<article><h2>' + esc(title) + '</h2>' + html + '</article><footer>' + actions + '</footer>';
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  function tileIcon(k) {
    const body = {
      copy: '<path fill="#2182c4" d="M8 39 61 19 85 72 32 92Z"/><path fill="#94d5ff" d="M21 27 72 13 83 63 32 76Z"/><path stroke="#fff" stroke-width="3" d="m31 35 33-9M34 43l34-9M36 51l24-6"/>',
      send: '<path fill="#76a42c" d="m8 42 86-27-33 69-13-26Z"/><path fill="#bbf153" d="m8 42 86-27-55 36Z"/><path fill="#477319" d="m39 51 55-36-46 43-8 20Z"/><path fill="#a2d63c" d="m48 58 46-43-33 69Z"/>',
      save: '<path fill="#bb7712" d="M9 49 37 29 86 43 90 74 52 92 8 77Z"/><path fill="#ffe38b" d="m7 48 32-19 52 14-37 23Z"/><path fill="white" d="m16 49 34-17 33 12-29 17Z"/><path fill="#e99c14" d="m8 50 46 16 37-21-3 29-34 18-44-15Z"/><path fill="#6ba827" d="M43 5h20v24h15L53 54 28 29h15Z"/>',
      access: '<path fill="#ffa91b" d="M8 32h31l6 9h43v42H8Z"/><path fill="white" d="M18 45h63v29H18Z"/><path fill="#ffd04d" d="M8 85l15-33h73L81 85Z"/><path fill="#7daf2a" d="M42 39V24H30L53 3l23 21H63v15Z"/>',
      cloud: '<path fill="#218bdb" d="M22 79a20 20 0 0 1-3-39 31 31 0 0 1 60 0 20 20 0 0 1-1 39Z"/><path fill="#e8f5ff" d="M43 68V47H32l19-20 19 20H58v21Z"/>'
    };
    return '<svg viewBox="0 0 100 100">' + body[k] + '</svg>';
  }
  const tile = (k, t, a) => btn(tileIcon(k) + '<span>' + t + '</span>', a, 'tile');
  function homePanel() {
    return '<div class="board"><div class="stack"><div class="homegrid">' + tile('copy', 'Copie', '') + tile('send', 'Lire et<br>Envoyer', "sendMenu()") + tile('save', 'Lire et<br>mémoriser', "move(\'store\')") + tile('access', 'Accès fich.<br>enregistrés', "browseUsb(true)") + tile('cloud', 'Cloud<br>Connector', "cloud()") + '</div><div class="dots">❮　 ● ○　 ❯</div></div><div class="rail">' + btn('Accueil', 'home()', 'blk', 'home') + btn('Réglages/<wbr>Enregistr.', '', 'blk', 'gear') + '<div class="row">Chronologie</div>' + jobs.slice(-3).reverse().map(j => '<div class="history"><b>' + esc(j.title) + '</b>' + esc(j.name) + '<br>' + j.settings.dpi + ' × ' + j.settings.dpi + ' ppp</div>').join('') + '<div class="grow"></div>' + btn('Arrêt', 'stopJob()', 'stop', 'stop') + '</div></div>';
  }
  function sendMenu() {
    kind = 'send';
    target = -1;
    move('send');
  }
  function browseUsb(view = false) {
    readOnly = view;
    kind = 'usb';
    move('browse');
  }
  function menu(t, html, actions = '', cls = 'send') {
    return '<section class="surface ' + cls + '"><div class="row">' + t + '</div><div class="box">' + html + '</div><div class="runbar">' + actions + '</div></section>';
  }
  const back = (where = 'home') => btn('Annuler', where === 'home' ? 'home()' : "move('" + where + "')");
  const fr = (t, a, i) => btn(t, a, 'fileRow', i);
  function canon() {
    refresh();
    let isHome = screen === 'home',
      title = isHome ? 'Accueil' : readOnly && ['browse', 'usb'].includes(screen) ? 'Accès fich. enregistrés' : screen === 'store' || screen === 'browse' || screen === 'usb' ? 'Lire et mémoriser' : screen === 'status' ? 'Suivi statut' : kind === 'cloud' ? 'Cloud Connector' : kind === 'usb' ? 'Lire et mémoriser' : 'Lire et Envoyer',
      idx = current();
    $('#moving').innerHTML = '<div class="bevel"><div id="screen"><div class="panel"><header>' + btn(title, 'home()', 'ttl', isHome ? 'home' : kind === 'usb' ? 'folder' : kind === 'cloud' ? 'cloud' : 'send') + (isHome ? btn('Réglages<br>personnels', '', 'mini', 'list') + btn('Réglages<br>partagés', '', 'mini', 'list') : btn('Accueil', 'home()', '', 'home')) + btn('Menu', isHome ? 'statusPanel()' : 'home()', 'mini', 'list') + btn('Éco. énergie', '', 'mini') + btn(auth ? 'Déconnexion' : 'Connexion', auth ? 'logout()' : '', 'mini') + '</header>' + display() + '<footer>' + btn('Suivi statut', 'statusPanel()', '', 'list') + '<span class="grow">' + esc(notice || 'Mode gestion du système.') + '</span>' + (idx >= 0 && !sticks[idx].safe ? btn('Retirer support', 'eject(' + idx + ')', '', 'eject') : '') + btn('Aide', 'brief()') + '</footer></div></div></div>';
    if(screen==="preview"&&pending?.document){
      const canvas=$("canvas.paper");
      if(canvas)paintScan(canvas,pending.document.pages[previewIndex],pending.document.settings);
    }
  }
  function statusPanel() {
    if (pending) return;
    move('status');
  }
  function display() {
    let u = current(),
      ok = u >= 0 && !sticks[u].safe;
    switch (screen) {
      case 'home':
        return homePanel();
      case 'status':
        return menu('Journal des tâches', jobs.slice().reverse().map(j => '<div class="line"><span>' + esc(j.name) + ' · ' + esc(j.title) + '</span><b>' + esc(j.status) + '</b></div>').join('') || 'Aucune tâche.', btn('Fermer', 'home()'));
      case 'store':
        return menu('Choisir un emplacement de mémorisation.', fr('Boîte aux lettres', '', 'mail') + fr('Réseau', '', 'net') + fr('Support mémoire', "browseUsb()", 'usb'), back(), 'mem');
      case 'browse':
        return menu('Support mémoire', ok ? fr(esc(sticks[u].name), "selectUSB()", 'usb') : '<p>Aucun support mémoire disponible.</p>', back(), 'mem');
      case 'usb':
        return menu('Support mémoire　 /　' + esc(sticks[u]?.name), ok ? '<div class="hint">Nom　　　　　　　　　　　　　　Type</div>' + jobs.filter(f => f.spaceId === sticks[u].id && f.status === "Terminé").map(f => fr(esc(f.name), 'onDevice(' + f.id + ')', 'file')).join('') : 'Support mémoire non disponible.', back('browse') + (readOnly ? '' : btn('Lire', ok ? 'readUSB()' : '', 'yellow', 'scan')), 'mem');
      case 'send':
      case 'setup':
        return setupPanel();
      case "book":
        return menu("Carnet d’adresses", book.map((b, i) => fr(esc(location(b)), "selectDest(" + i + ")", b.to ? "mail" : "folder")).join("") || "Aucun destinataire.", back("send"));
      case 'new':
        return menu('Nouveau destinataire', fr('E-mail', "move('email')", 'mail') + fr('Fichier', "move('smb')", 'folder'), back('send'));
      case 'email':
        return menu('E-mail', '<label>Adresse e-mail<input id="address" type="email" placeholder="nom@domaine.test"></label>', back('new') + btn('OK', 'enterMail()', 'green'));
      case 'smb':
        return menu('Fichier', '<label>Protocole<select><option>Windows (SMB)</option></select></label><label>Nom d’hôte<input id="server" placeholder="Nom du serveur"></label><label>Chemin du dossier<input id="share"></label><p class="hint">Compte de service enregistré sur le périphérique.</p>', back('new') + btn('OK', 'enterShare()', 'green'));
      case "login":
        return menu("Cloud Connector", '<div class="stack center grow">' + icon("cloud") + '<h2>Stockage Cloud</h2>' + (state().cloud ? esc(state().cloud.login) : '<label>URL<input id="url"></label><label>Compte<input id="login"></label>') + '<label>' + (state().cloud ? "Code NIP" : "Mot de passe") + '<input id="pin" type="password" autocomplete="off"></label></div>', back() + btn("Connexion", "signIn()", "green"), "web");
      case "cloud":
        return menu("Stockage Cloud　 /　" + esc(auth?.label), folders.map((f, i) => fr(esc(f.path) + "　 ›", "cloudFolder(" + i + ")", "folder")).join("") || "Aucun dossier disponible.", btn("Fermer la session", "logout()"), "web");
      case "cfolder":
        return menu("Stockage Cloud　 /　" + esc(selected.label), jobs.filter(j => j.accountId === auth?.accountId && j.folderId === selected.folderId && j.status === "Terminé").map(j => fr(esc(j.name), "onDevice(" + j.id + ")", "file")).join("") || "Dossier vide.", back("cloud") + btn("Numériser ici", "setup()", "green", "scan"), "web");
      case 'options':
        return tactile("Options",btn("Prévisualisation","togglePreview()",preview?"yellow":"")+settingKeys(),btn("Fermer","returnOptions()"));
      case 'choice':
        return tactile(titles[field],choices[field].map((x,i)=>btn(esc(x),allowed(field,x)?"chooseSetting("+i+")":"",draft===x?"yellow":"")).join(""),
          btn("Annuler","returnOptions()")+btn("OK","saveChoice()","green"));
      case 'filename':
        return menu("Nom de fichier",'<input id="fname" maxlength="48" value="'+esc(settings.name)+'">',
          btn("Annuler","returnOptions()")+btn("OK","saveName()","green"),tone());
      case 'previous':
        return menu("Réglages précédents",historyRows()||"Aucun réglage précédent.",btn("Fermer","returnOptions()"));
      case 'more':
        return menu("Appuyer sur [Début] pour lire l’original suivant.",'<div class="center stack grow">Originaux lus · '+group.count+'</div>',
          btn("Annuler","cancel()")+btn("Démarrer","nextPage()","start","start")+
          btn(kind==="usb"?(preview?"Prévisualisation":"Début mémo."):(preview?"Prévis. et envoyer":"Début envoi"),"commitPages()","green"),tone());
      case 'running':
        return menu('Lecture de l’original', '<div class="center stack grow">' + icon('scan') + '<p>Lecture en cours…</p><progress></progress></div>', btn('Arrêt', 'cancel()', '', 'stop'),tone());
      case 'preview':
        return menu('Prévisualisation · '+(previewIndex+1)+' / '+(pending.document?.pages.length??1), '<div class="preview grow">' + paper(pending, 0) + '<div class="space">' + esc(pending.name) + '<p>' + esc(location(selected)) + '</p></div></div>', btn('Annuler', 'cancel()') + btn('Précédente',previewIndex?'previewPage(-1)':'')+btn('Suivante',previewIndex+1<(pending.document?.pages.length??1)?'previewPage(1)':'')+btn(kind === 'usb' ? 'Début mémo.' : 'Début envoi', 'deliver()', 'green'), kind === 'cloud' ? 'web' : kind === 'usb' ? 'mem' : 'send');
      case 'writing':
        return menu('Traitement en cours', '<div class="center stack grow">' + icon('file') + '<p>' + esc(pending.name) + '</p><progress></progress></div>', btn('Arrêt', 'cancel()', '', 'stop'),tone());
      case 'done':
      case 'error':
        return menu(screen === 'done' ? 'Tâche terminée' : 'Erreur', '<div class="center stack grow">' + icon(screen === 'done' ? 'file' : 'stop') + '<h2>' + esc(notice) + '</h2><p>' + esc(lastAttempt?.name) + '</p></div>', btn('OK', 'home()', 'green'), kind === 'cloud' ? 'web' : kind === 'usb' ? 'mem' : 'send');
    }
  }
  function selectUSB() {
    move('usb');
  }
  function readUSB() {
    kind = "usb";
    target = 0;
    selected = {
      destination: "usb_key",
      spaceId: sticks[current()]?.id
    };
    move("setup");
  }
  function choose(b) {
    if (!b) return;
    target = 0;
    selected = b;
    move("send");
  }
  function selectDest(i) {
    choose(book[i]);
  }
  function enterMail() {
    const a = $("#address");
    if (a.value && a.reportValidity()) choose({
      destination: "smtp",
      to: a.value.trim()
    });
  }
  function enterShare() {
    const host = $("#server").value,
      folder = $("#share").value;
    choose({
      destination: "smb",
      path: smbPath(host, folder) ?? "",
      label: host + " / " + folder
    });
  }
  function cloud() {
    kind = "cloud";
    refresh();
    if (!auth) return move("login");
    const r = query("cloud.folders");
    folders = r.folders ?? [];
    move("cloud");
  }
  function signIn() {
    const cfg = state().cloud ?? {
      login: $("#login").value,
      url: $("#url").value
    };
    const r = send("cloud.authenticate", {
      ...cfg,
      password: $("#pin").value
    });
    $("#pin").value = "";
    if (!r.success) return dialog("Cloud Connector", "Connexion impossible.");
    cloud();
  }
  function cloudFolder(i) {
    target = i;
    selected = {
      destination: "cloud",
      folderId: folders[i].id,
      label: folders[i].path
    };
    move("cfolder");
  }
  function setup() {
    move("setup");
  }
  function logout() {
    if (!pending) {
      send("cloud.disconnect");
      home();
    }
  }
  function details() {
    dialog("Détails", esc(location(selected)));
  }
  function setupPanel() {
    let send = screen === 'send',
      empty = target === -1;
    let body = send && empty ? '<div class="choices">' + btn('Carnet<br>d’adresses', "move('book')", '', 'book') + btn('1 touche', 'selectDest(0)', '', 'mail') + btn('Nouv.<br>destinataire', "move('new')", '', 'send') + btn('Portail<br>mobile', '', '', 'pc') + btn('Dossier<br>personnel', '', '', 'folder') + btn('Me l’envoyer', '', '', 'mail') + '</div>' : '<div class="address"><div class="caption">' + (send ? 'Nom　　　Destinataire' : 'Emplacement') + '</div><div class="target">' + icon(kind === 'usb' ? 'usb' : selected?.to ? 'mail' : 'folder') + '　' + esc(location(selected)) + '</div></div>';
    let opt = (t, v, i = 'file') => btn('<span><small>' + t + '</small>' + esc(v) + '</span>', 'pick('+Object.values(titles).indexOf(t)+')', 'option', i);
    return '<section class="surface ' + (send ? 'send' : kind === 'usb' ? 'mem' : 'web') + '"><div class="row">' + (empty ? 'Spécifier les destinataires.' : 'Placer les originaux.') + '</div><div class="cols"><div class="stack">' + body + (send ? '<div class="row">' + btn('Spécifier destinataires', "move('book')", 'green') + btn('Détails', empty ? '' : 'details()') + btn('Suppr. dest.', empty ? '' : 'sendMenu()') + '</div>' : '') + btn('Nom de fichier　 ' + esc(settings.name), 'filename()') + '</div><div class="stack">' + opt('Choisir couleur', settings.color, 'eye') + opt('Résolution (ppp)', settings.dpi + ' × ' + settings.dpi + ' ppp', 'scan') + opt('Format de lecture', settings.size) + opt('Format de fichier', settings.format) + opt('Original', settings.sides, 'book') + btn('Options', 'options()', 'yellow') + '</div></div><div class="runbar">' + (send?btn('Réglages précédents','previous()'):'') + back() + btn('Démarrer', empty ? '' : 'startScan()', 'start', 'start') + '</div></section>';
  }
  const titles={color:"Choisir couleur",dpi:"Résolution (ppp)",size:"Format de lecture",format:"Format de fichier",sides:"Original"};
  const tone=()=>kind==="usb"?"mem":kind==="cloud"?"web":"send";
  function tactile(title,keys,actions){
    return menu(title,'<div class="choices">'+keys+'</div>',actions,tone());
  }
  function allowed(k,v){
    if(!sharedOriginals)return k!=="sides"||v==="Recto";
    const {capabilities:c}=query("winprint.originals");
    return !(k==="dpi"&&v>c.maxDpi||k==="size"&&!c.sizes.includes(v)||k==="sides"&&v!=="Recto"&&!c.duplex);
  }
  function settingKeys(){
    return Object.keys(choices).map((k,i)=>btn(titles[k]+"<br>"+esc(settings[k]),"pick("+i+")")).join("");
  }
  function options(){operation("Options");optionScreen=screen;move("options")}
  function returnOptions(){move(optionScreen)}
  function togglePreview(){preview=!preview;canon()}
  function pick(i){
    if(screen!=="options")optionScreen=screen;
    field=Object.keys(choices)[i];draft=settings[field];move("choice");
  }
  function chooseSetting(i){draft=choices[field][i];canon()}
  function saveChoice(){if(allowed(field,draft))settings[field]=draft;returnOptions()}
  function filename(){optionScreen=screen;move("filename")}
  function saveName(){
    const input=$("#fname"),value=input.value.trim();
    if(!value||/[\/:*?"<>|,]/.test(value)||value.endsWith(".")){
      input.setCustomValidity("Nom de fichier incorrect.");input.reportValidity();input.oninput=()=>input.setCustomValidity("");return;
    }
    settings.name=value;returnOptions();
  }
  function previous(){optionScreen=screen;move("previous")}
  function historyRows(){
    return jobs.filter(j=>j.to||j.path).slice(-3).reverse().map(j=>
      fr(esc(location(j))+" · "+esc(j.settings.format)+" · "+j.settings.dpi+" ppp","recall("+j.id+")",j.to?"mail":"folder")).join("");
  }
  function recall(id){
    const j=jobs.find(x=>x.id===id);if(!j)return;
    settings={...j.settings,name:settings.name};
    choose(j.to?{destination:"smtp",to:j.to}:{destination:"smb",path:j.path});
  }
  function previewPage(step){
    previewIndex=Math.max(0,Math.min(previewIndex+step,(pending.document?.pages.length??1)-1));canon();
  }
  function onDevice(id) {
    const j = jobs.find(j => j.id === id);
    if(j?.document){
      dialog(j.name,'<div class="scan-book"></div>');
      scanViewer(modal.querySelector(".scan-book"),j.document);
    }else if (j) dialog(j.name, paper(j));
  }
  function error(msg) {
    notice = msg || "Opération impossible.";
    pending = null;
    move("error");
  }
  function startScan(){group=null;capture(false)}
  function nextPage(){capture(true)}
  function capture(append){
    if(pending||!selected)return;
    if(!usbValid())return removed();
    if(state().hardware?.lid)return dialog("Lecture","Refermer le chargeur.");
    if(!sharedOriginals)return launch();
    const originals=query("winprint.originals");
    source=append?"plate":originals.positions.adf.length||!originals.capabilities.plate?"adf":"plate";
    const {name,...cfg}=settings;
    const r=send("winprint.acquire",{revision:originals.revision,settings:{...cfg,source},
      ...(append?{appendTo:group.revision}:{})});
    if(!r.success)return error(r.message);
    const revision=r.detail033.after.revision;
    if(source==="plate"){
      group={revision,count:(group?.count??0)+1};move("more");return;
    }
    launch(revision);
  }
  function commitPages(){if(group)launch(group.revision)}
  function launch(acquisition){
    if(!usbValid())return removed();
    const {name,...cfg}=settings;
    const series=group;group=null;previewIndex=0;
    const r = operation("Start", {
      ...(sharedOriginals?{acquisition}:{}),...(series?{seriesEnd:series.revision}:{}),
      ...selected,
      settings: cfg,
      name
    });
    lastAttempt = state().jobs.at(-1);
    if (!r.success) return error(r.message);
    pending = lastAttempt;
    move("running");
    timer=setTimeout(()=>{if(!usbValid())return removed();if(preview)move("preview");else deliver()},640);
  }
  function deliver() {
    if(!pending||!["running","preview"].includes(screen))return;
    if(!usbValid())return removed();
    move("writing");
    timer = setTimeout(() => {
      if(!pending||!usbValid())return removed();
      const r = send("scan.submit", {
        canonId: pending.id
      });
      if (!r.success) {
        if (state().jobs.at(-1)?.status === "pending") operation("Cancel", {
          id: pending.id
        });
        return error(r.message);
      }
      notice = r.message;
      pending = null;
      move("done");
    }, 540);
  }
  function cancel() {
    clearTimeout(timer);
    if (pending) operation("Cancel", {
      id: pending.id
    });
    pending = null;
    home();
  }
  function stopJob() {
    if (pending) cancel();else statusPanel();
  }
  const actions = {
    home,
    move,
    statusPanel,
    sendMenu,
    browseUsb,
    selectUSB,
    readUSB,
    selectDest,
    enterMail,
    enterShare,
    setup,
    cloud,
    signIn,
    cloudFolder,
    logout,
    details,
    options,
    togglePreview,returnOptions,pick,chooseSetting,saveChoice,filename,saveName,previous,recall,nextPage,commitPages,previewPage,
    onDevice,
    startScan,
    deliver,
    cancel,
    stopJob,
    toggleOriginal,
    chooseKey,
    plug,
    removeKey,
    unplug,
    eject,
    safe,
    brief,
    "modal.close": () => modal.close()
  };
  function handleAction(event) {
    const action = event.target.closest("button")?.dataset.action;
    if (!action) return;
    if (pending && !["home:", "stopJob:", "deliver:", "previewPage:1","previewPage:-1", "cancel:", "unplug:", "removeKey:", "modal.close:", "brief:"].includes(action)) return;
    const [op, arg] = action.split(":");
    if (Object.hasOwn(actions, op)) actions[op](arg === "true" ? true : arg && !isNaN(arg) ? Number(arg) : arg);
  }
  ui.shadow.addEventListener("click", handleAction);
  if(physical){
    $("#physical").style.display="none";
    physical.addEventListener("click",handleAction);
  }
  defaultsForJob();
  pending = state().jobs.at(-1);
  if (pending?.status === "pending") {
    lastAttempt = selected = pending;
    kind = pending.spaceId ? "usb" : pending.folderId ? "cloud" : "send";
    move("preview");
  } else {
    pending = null;
    home();
  }
  const unsub = assembly.subscribe(e => {
    if (e.type.startsWith("storage.usb.")) {
      refresh();
      if(!usbValid()&&screen!=="done")return removed();
      if (!pending && ["home", "browse", "usb"].includes(screen)) canon();
    }
  });
  return {
    refresh,
    destroy() {
      physical?.removeEventListener("click",handleAction);
      unsub();
      clearTimeout(timer);
      modal.close();
      ui.destroy();
    }
  };
}

// Les listes proviennent du poste et de la session, jamais du journal du copieur.
export function mountScanFiles({
  root,
  assembly,
  assetId,
  commandId,
  session,
  remote
}) {
  const ui = surface(root),
    body = ui.shadow.querySelector("#moving");
  const read = (type, params = {}) => assembly.query({
    type,
    targetId: assetId,
    ...params
  });
  const send = (type, params) => assembly.dispatch({
    commandVersion: 1,
    id: commandId(),
    targetId: assetId,
    type,
    params
  }).result;
  const keys = () => read("storage.usb.list").spaces?.filter(s => s.type === "usb") ?? [];
  let entries = [],
    section = "";
  const buttons = new Map();
  function button(label, fn, cls = "entry") {
    const n = buttons.size;
    buttons.set(n, fn);
    return '<button class="' + cls + '" data-index="' + n + '">' + esc(label) + '</button>';
  }
  ui.shadow.addEventListener("click", e => {
    const b = e.target.closest("[data-index]");
    if (b) buttons.get(Number(b.dataset.index))?.();
  });
  function render(content) {
    body.innerHTML = '<div style="padding:12px;display:grid;gap:10px;overflow-wrap:anywhere">' + '<div class="row">' + button("‹ Retour", home, "") + '<strong>' + esc(section) + '</strong></div>' + content + '</div>';
  }
  function home() {
    buttons.clear();
    section = "Numérisations";
    render(button("Explorateur de fichiers", explorer) + button("Outlook", inbox) + button("Cloud", cloud) + (!remote && read("asset.get").asset?.ports.some(p => p.type === "usb-a") ? button("Brancher une clé", plug) : ""));
  }
  function plug() {
    section = "Supports amovibles";
    render(keys().filter(s => !s.mount).map(k => button(k.name, () => {
      const port = read("asset.get").asset.ports.find(p => p.type === "usb-a" && !p.connectedCableIds?.length);
      const r = send("storage.usb.mount", {
        spaceId: k.id,
        portId: port?.id
      });
      if (!r?.success) return render(esc(r?.message ?? "Support indisponible."));
      explorer();
    })).join("") || "Aucune clé disponible.");
  }
  function list() {
    return read("winprint.canonFiles", {
      sessionId: session?.id
    }).files ?? [];
  }
  function explorer() {
    section = "Explorateur de fichiers";
    entries = list();
    const local = (read("winprint.ccState").items ?? []).flatMap(({
      scanner
    }) => (read("winprint.ccState", {
      scanner
    }).session?.files ?? []).map(f => ({
      ...f,
      scanner,
      local: true
    })));
    const folders = ["Bureau", "Documents", "Images", "Numérisations"];
    render(keys().filter(k => k.mount?.assetId === assetId).map(k => button(k.name + " (" + k.mount.letter + ")", () => show(k.name, entries.filter(j => j.spaceId === k.id)))).join("") + [...new Set(entries.filter(j => j.path).map(j => j.path))].map(path => button(path, () => show(path, entries.filter(j => j.path === path)))).join("") + folders.map((label, i) => button(label, () => show(label, local.filter(f => f.cfg.folder === i)))).join(""));
  }
  function show(title, items) {
    section = title;
    render(items.flatMap(j => (j.names ?? [j.name]).map((name, i) => button(name, () => view(j, i)))).join("") || "Ce dossier est vide.");
  }
  function inbox() {
    section = "Outlook · Boîte de réception";
    render(list().filter(j => j.to).reverse().map(j => button("Document numérisé · " + j.to + " · " + j.name, () => {
      section = "Document numérisé";
      render("<p>À " + esc(j.to) + "</p><p>Veuillez trouver le document numérisé en pièce jointe.</p>" + button(j.name, () => view(j, 0)));
    })).join("") || "Aucun message disponible dans cette session.");
  }
  function cloud() {
    section = "Stockage Cloud";
    if (!read("cloud.status").identity) {
      render('<label>URL <input id="url"></label><label>Compte <input id="login"></label><label>Mot de passe <input type="password" id="password"></label>' + button("Connexion", () => {
        const r = send("cloud.authenticate", Object.fromEntries(["url", "login", "password"].map(k => [k, ui.shadow.getElementById(k).value])));
        if (!r?.success) return render("Connexion impossible." + button("Réessayer", cloud));
        cloud();
      }));
      return;
    }
    render((read("cloud.folders").folders ?? []).map(f => button(f.path, () => show(f.path, list().filter(j => j.folderId === f.id)))).join("") + button("Déconnexion", () => {
      send("cloud.disconnect", {});
      home();
    }));
  }
  function view(j, n) {
    if(j.document){
      section=j.name;
      render('<div class="scan-book" style="min-width:0"></div>');
      let opened=false;
      scanViewer(body.querySelector(".scan-book"),j.document,page=>{
        const result=send("winprint.canonView",{scanner:j.scanner,id:j.id,sessionId:session?.id,
          page,event:opened?"page":"open"});
        if(result?.success)opened=true;
        return result?.success;
      });
      return;
    }
    const r = j.local ? send("winprint.ccView", {
      scanner: j.scanner,
      id: j.id,
      page: n
    }) : send("winprint.canonView", {
      scanner: j.scanner,
      id: j.id,
      sessionId: session?.id
    });
    if (!r?.success) return render("Document indisponible.");
    section = j.local ? j.names[j.multi ? 0 : n] : j.name;
    const pages = j.multi ? j.pages.length : 1;
    render('<div class="viewer" style="min-height:320px">' + (j.local ? brotherPaper(j.pages[n], j.cfg) : paper(j)) + '</div><div class="row">' + (j.multi && n ? button("‹", () => view(j, n - 1), "") : "") + "Page " + (j.multi ? n + 1 : 1) + " sur " + pages + (j.multi && n + 1 < pages ? button("›", () => view(j, n + 1), "") : "") + "</div>");
  }
  home();
  return ui;
}
