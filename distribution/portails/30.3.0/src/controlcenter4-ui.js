import {
  types,
  folderNames,
  defaults,
  extension,
  filename,
  resolution,
  colorNames,
  sizes,
} from "./controlcenter4-v1.js";
import { style } from "./controlcenter4-style.js";

export function mountOriginals(root, query, send) {
  const section = document.createElement("fieldset");
  function refresh() {
    const { originals } = query("winprint.ccOriginals");
    section.replaceChildren();
    if (!originals) return;
    if (!section.parentNode) root.append(section);
    const title = document.createElement("legend");
    title.textContent = "Originaux";
    section.append(title);
    for (const [source, load, remove] of [
      ["plate", "Placer le bon sur la vitre", "Retirer le bon de la vitre"],
      ["adf", "Charger le dossier de deux feuilles", "Vider le chargeur"],
    ]) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = originals[source] ? remove : load;
      b.onclick = () => {
        send("winprint.ccOriginal", { source, loaded: !originals[source] });
        refresh();
      };
      section.append(b);
    }
  }
  refresh();
  return refresh;
}

export function mountControlCenter({ root, assembly, assetId, commandId, remote, close }) {
  const host = document.createElement("div");
  root.replaceChildren(host);
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = "<style>" + style + '</style><main></main><dialog id="modal"></dialog>';
  const $ = (q) => shadow.querySelector(q),
    main = $("main"),
    modal = $("dialog");
  const theme = () => host.toggleAttribute("data-dark", !!host.closest('[data-ctp-theme="dark"]'));
  const observer = new MutationObserver(theme);
  for (let n = host.parentElement; n; n = n.parentElement)
    observer.observe(n, { attributes: true, attributeFilter: ["data-ctp-theme"] });
  theme();
  let scanner, files, profile, draft, job, editing, timer, online, items;
  const query = () => assembly.query({ type: "winprint.ccState", targetId: assetId, scanner });
  function send(op, params = {}, physical = false) {
    const r = assembly.dispatch({
      commandVersion: 1,
      id: commandId(),
      targetId: physical ? scanner : assetId,
      type: "winprint.cc" + op,
      params: physical ? params : { scanner, ...params },
      expectedRevision: assembly.getSnapshot().revision,
    });
    return r.result ?? { success: false, code: r.code };
  }
  function refresh() {
    const state = query();
    items = state.items ?? [];
    if (!state.session) {
      main.textContent = "Aucun appareil disponible.";
      return;
    }
    scanner = state.session.scanner;
    online = items.find((a) => a.scanner === scanner).online;
    files = state.session.files;
    profile = state.session.profile;
    main.innerHTML = cc();
    $("#file").oncontextmenu = (e) => {
      e.preventDefault();
      openFile(true);
    };
    $("main select").onchange = (e) => {
      scanner = items[e.target.selectedIndex].scanner;
      refresh();
    };
  }
  const esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const btn = (t, a, c = "") =>
    '<button type="button" class="' + c + '" data-action="' + a + '">' + t + "</button>";
  const svg = (d, c = "currentColor", n = 24) =>
    '<svg width="' +
    n +
    '" height="' +
    n +
    '" viewBox="0 0 24 24" fill="none" stroke="' +
    c +
    '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    d +
    '"/></svg>';
  function dialog(title, html, buttons = btn("Fermer", "dismiss")) {
    modal.innerHTML =
      "<article><h1>" + esc(title) + "</h1>" + html + "</article><footer>" + buttons + "</footer>";
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  const ico = (p, c = "currentColor", n = 24) => svg(p, c, n);
  const scanIcon = "M3 12h18v7H3zM4 10l14-6 2 5M6 16h1M10 16h1M15 16h3";
  const paths = ["Desktop", "Documents", "Pictures", "Pictures\\Numérisations"].map(
    (x) => "C:\\Users\\Utilisateur\\" + x + "\\",
  );
  function popup(...args) {
    modal.className = "";
    dialog(...args);
  }
  function cc() {
    const icons = [
      "M2 5h20v15H2zM3 17l6-8 4 6 3-4 5 7M16 8h1",
      "T",
      "M1 4h22v16H1zM1 4l11 9L23 4M1 20l8-9M23 20l-8-9",
      "M2 19V4h7l3 3h9v4M2 19l3-10h18l-2 5M2 19h11M18 22v-8l-3 3m3-3 3 3",
    ];
    return (
      '<div class="mast"><div class="flex"><div class="brand">Control Center 4</div><label>Modèle　<select aria-label="Modèle">' +
      items
        .map(
          (a) =>
            "<option " +
            (scanner === a.scanner ? "selected" : "") +
            ">" +
            esc(a.model + " series LAN" + (items.length > 1 ? " · " + a.name : "")) +
            "</option>",
        )
        .join("") +
      "</select></label>" +
      btn("✕", "close", "close") +
      '</div><div class="ribbon">' +
      [scanIcon, "M6 3h12v18H6zM9 8h6M9 12h6M9 16h4", "M4 8h16v13H4zM7 8V2h10v6M9 12h6M9 16h6"]
        .map((icon) => "<span>" + ico(icon, "white", 23) + "</span>")
        .join("") +
      "<span>" +
      ico("M6 3v18M3 4v4l3 3 3-3V4M15 3h4l-1 13h-2zM17 16v5") +
      "</span><span>" +
      ico("M12 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8M5 21v-3a7 5 0 0 1 14 0v3Z") +
      "</span>" +
      btn("Configuration", "settings") +
      btn("?", "helpCC") +
      '</div></div><div class="ccbody"><h2>Numérisation</h2><aside><b>Paramètres</b></aside><section><p>Choisissez entre ces diverses options. En cliquant sur un bouton avec le bouton droit de la souris, vous pouvez configurer les paramètres de numérisation avancés et définir de nouvelles options par défaut.</p><div class="tiles">' +
      ["Image", "OCR", "E-mail", "Fichier"]
        .map(
          (t, i) =>
            "<button " +
            (i === 3 ? 'id="file" data-action="file"' : "disabled") +
            "><i>" +
            (i === 1 ? "T" : ico(icons[i], "white", 54)) +
            "</i>" +
            t +
            "</button>",
        )
        .join("") +
      '</div></section></div><div class="foot"><span>' +
      (online ? "Connecté" : "Connexion…") +
      "</span>" +
      btn("Numérisations", "history") +
      "<b>brother</b></div>"
    );
  }
  function helpCC() {
    popup(
      "ControlCenter4",
      "<p>Choisissez Fichier pour démarrer une numérisation. Un clic droit sur Fichier ouvre les réglages par défaut. Le chargeur est utilisé en priorité si des feuilles sont présentes.</p><p>Les commandes Image, OCR et E-mail sont présentées à titre de repère. Les formats sécurisés et les conversions nécessitant un logiciel supplémentaire ne sont pas simulés.</p>",
    );
  }
  function openFile(edit) {
    if (!send("Open", { defaults: edit }).success) return error();
    draft = { ...profile };
    editing = edit;
    if (!edit && draft.hide) begin();
    else form();
  }
  function list(k, t, values) {
    return (
      "<label>" +
      t +
      '<select id="' +
      k +
      '">' +
      values.map((v, i) => "<option " + (draft[k] === i ? "selected" : "") + ">" + v + "</option>").join("") +
      "</select></label>"
    );
  }
  function check(k, t) {
    return (
      '<label><input id="' + k + '" type="checkbox" ' + (draft[k] ? "checked" : "") + ">" + t + "</label>"
    );
  }
  function slider(k, t) {
    return (
      "<label>" +
      t +
      '<div class="tones ' +
      (k === "contrast" ? "stripes" : "") +
      '"></div><div class="flex"><input type="range" min="-50" max="50" value="' +
      draft[k] +
      '" id="' +
      k +
      '" ><output>' +
      draft[k] +
      "</output></div></label>"
    );
  }
  function updateName() {
    $("#filename").value = filename(draft);
  }
  function form() {
    modal.className = "ccform";
    const left =
      list("type", "Type de fichier", types) +
      '<label>Nom de fichier<div class="flex"><input id="filename" class="grow" type="text" readonly value="' +
      esc(filename(draft)) +
      '">' +
      btn("Modifier", "renameFile") +
      '</div></label>Emplacement de numérisation<div class="flex" style="gap:40px;margin:6px 0"><label><input type="radio" checked>Dossier</label><label><input disabled type="radio">SharePoint</label></div><div class="flex"><input id="dest" aria-label="Emplacement" type="text" readonly value="' +
      esc(paths[draft.folder]) +
      '"><button type="button" aria-label="Parcourir" style="padding:0;background:none;border:0" data-action="folders">' +
      ico("M2 20V4h7l3 3h9v4M2 20l4-10h17l-4 10Z", "#9a8016", 19) +
      "</button></div>";
    const right =
      '<div>Priorité de taille de fichier</div><div class="flex" style="justify-content:space-between;margin:3px 0">Petit<br>(Vitesse)<span style="text-align:right">Grand<br>(Qualité)</span></div><input aria-label="Priorité de taille de fichier" type="range" min="1" max="5" value="' +
      draft.quality +
      '" id="quality"><div style="margin-top:18px">' +
      check("ask", "Afficher la fenêtre Enregistrer sous") +
      check("show", "Afficher Dossier") +
      "</div>";
    const a =
      check("pre", "Pré-numérisation") +
      list("dpi", "Résolution", resolution) +
      list("color", "Type de numérisation", colorNames) +
      list("size", "Taille document", sizes);
    const b =
      slider("light", "Luminosité") +
      slider("contrast", "Contraste") +
      check("continuous", "Numérisation en continu") +
      '<div class="identityOpt" style="margin-top:80px"><label><input type="checkbox" disabled>Numérisation de carte d’identité</label></div>';
    dialog(
      editing ? "Paramètres par défaut - ControlCenter4" : "Fichier - ControlCenter4",
      '<div class="fields"><div>' +
        left +
        "</div><div>" +
        right +
        '</div></div><hr><div class="fields"><div>' +
        a +
        "</div><div>" +
        b +
        "</div></div><hr>" +
        check("hide", "Ne plus me montrer."),
      btn("Défaut", "defaults") +
        btn("Paramètres avancés", "advanced") +
        btn(editing ? "OK" : "Numérisation", editing ? "saveDefaults" : "begin") +
        btn("Annuler", "discard") +
        btn("Aide", "info"),
    );
    $("dialog h1").insertAdjacentHTML("beforeend", btn("✕", "discard"));
  }

  function discard() {
    send("Discard", { defaults: editing });
    modal.close();
  }
  function saveDefaults() {
    if (!send("Defaults", { cfg: draft }).success) return error("invalid_settings");
    modal.close();
  }
  const back = () => btn("Retour", "form");
  function info() {
    popup(
      "Aide",
      "<p>Le format monopage crée un fichier par feuille. Pour les réunir, choisissez PDF multipage. La numérisation en continu permet d’ajouter des originaux avant de terminer.</p>",
      back(),
    );
  }
  function advanced() {
    popup("Paramètres avancés", "Les options supplémentaires du pilote ne sont pas disponibles.", back());
  }
  function renameFile() {
    popup(
      "Modifier le nom de fichier",
      '<label>Nom de fichier <input id="newName" maxlength="70" value="' +
        esc(draft.name) +
        '"></label> .' +
        extension(draft) +
        '<p id="err" class="bad"></p>',
      btn("OK", "applyName", "primary") + btn("Annuler", "form"),
    );
  }
  function applyName() {
    let v = $("#newName").value.trim();
    if (!v || /[<>:"/\\|?*]/.test(v) || v.endsWith(".")) {
      $("#err").textContent = "Nom incorrect.";
      return;
    }
    draft.name = v;
    form();
  }
  function folders(save = false) {
    const v = save ? job.cfg : draft;
    popup(
      save ? "Enregistrer sous" : "Sélectionner un dossier",
      '<div class="note">' +
        esc(paths[v.folder]) +
        "</div>" +
        folderNames
          .map((t, i) =>
            btn(ico("M2 5h8l2 2h10v13H2Z", "#bd8a21") + t, "pick:" + i + ":" + save + "", "item"),
          )
          .join("") +
        (save ? esc(filename(v)) : ""),
      btn("Annuler", save ? "cancelJob" : "form"),
    );
  }
  function pick(i, save) {
    if (save) {
      job.cfg.folder = i;
      saveJob();
    } else {
      draft.folder = i;
      form();
    }
  }

  const messages = {
    offline: "Impossible de se connecter à l’appareil. Vérifiez la connexion réseau.",
    denied: "Impossible d’enregistrer le fichier dans ce dossier. Accès refusé.",
    preview_adf: "Utilisez la vitre d’exposition pour la pré-numérisation.",
    original_changed: "L’original a changé. Relancez la numérisation.",
    page_limit: "Limite de 50 pages atteinte.",
    invalid_settings: "Vérifiez les paramètres et le type de fichier.",
  };
  function error(code) {
    if (job) send("Cancel", { id: job.id });
    job = null;
    popup("ControlCenter4", messages[code] ?? "Opération indisponible.", btn("OK", "dismiss"));
  }
  function begin() {
    if (draft.type > 8) {
      send("Start", { cfg: draft });
      popup(
        "ControlCenter4",
        "Cette conversion n’est pas disponible. Sélectionnez un format standard.",
        back(),
      );
      return;
    }
    if (draft.hide && !send("Defaults", { cfg: draft }).success) return error();
    const r = send("Start", { cfg: draft });
    if (!r.success) return error(r.code);
    job = query().session.job;
    if (job.preview) {
      popup(
        "Pré-numérisation",
        '<div class="pagebox">' + paper(r.detail033.preview, draft) + "</div>",
        btn("Numérisation", "readPages", "primary") + btn("Annuler", "cancelJob"),
      );
      return;
    }
    readPages();
  }
  function progress(text, fn) {
    popup(
      "ControlCenter4",
      "<p>" + text + '</p><progress max="100" value="0"></progress>',
      btn("Annuler", "cancelJob"),
    );
    let v = 0;
    timer = setInterval(() => {
      v += 10;
      $("progress").value = v;
      if (v >= 100) {
        clearInterval(timer);
        fn();
      }
    }, 85);
  }
  function readPages() {
    progress("Numérisation en cours…", () => {
      const r = send("Read", { id: job.id });
      if (!r.success) return error(r.code);
      job = query().session.job;
      if (job.cfg.continuous)
        popup(
          "Numérisation en continu",
          "<p>" +
            job.pages.length +
            " page(s) numérisée(s).</p><p>Pour ajouter un original, placez-le sur la vitre ou dans le chargeur.</p>" +
            btn("Placer un original", "loadMore", "link"),
          btn("Continuer", "readPages") + btn("Terminer", "endJob", "primary") + btn("Annuler", "cancelJob"),
        );
      else endJob();
    });
  }
  function loadMore() {
    if (remote)
      return popup(
        "Originaux",
        "Demandez à la personne sur place de charger les originaux.",
        btn("Continuer", "readPages") + btn("Terminer", "endJob"),
      );
    popup(
      "Originaux",
      btn("Placer le bon sur la vitre", "plate", "item") +
        btn("Charger le dossier de deux feuilles", "adf", "item"),
      btn("Terminer", "endJob"),
    );
  }
  function load(source) {
    if (source === "plate" && !send("Original", { source: "adf", loaded: false }, true).success)
      return error();
    if (!send("Original", { source, loaded: true }, true).success) return error();
    readPages();
  }
  function endJob() {
    if (job.cfg.ask) folders(true);
    else saveJob();
  }

  function saveJob() {
    const r = send("Save", { id: job.id, folder: job.cfg.folder });
    if (!r.success) return error(r.code);
    files = query().session.files;
    const c = job.cfg;
    job = null;
    if (c.show) results();
    else
      popup(
        "ControlCenter4",
        "Numérisation terminée.",
        btn("Afficher", "results") + btn("Fermer", "dismiss"),
      );
  }
  function history() {
    popup(
      "Numérisations",
      files
        .map((f, i) => btn(esc(folderNames[f.cfg.folder] + " · " + f.names[0]), "folder:" + i + "", "item"))
        .reverse()
        .join("") || "Aucun fichier enregistré.",
    );
  }
  function results(num = files.length - 1) {
    if (num < 0) {
      popup("Résultats", "Aucun fichier enregistré.");
      return;
    }
    let f = files[num];
    popup(
      "Explorateur de fichiers",
      "<p>" +
        esc(paths[f.cfg.folder]) +
        "</p>" +
        f.names
          .map((n, i) =>
            btn(
              ico("M5 2h10l4 4v16H5zM8 11h8M8 15h8") +
                '<span class="grow">' +
                esc(n) +
                "</span><small>" +
                (f.multi ? f.pages.length : 1) +
                " page(s)</small>",
              "page:" + num + ":" + i,
              "item",
            ),
          )
          .join(""),
    );
  }
  function openPage(num, n) {
    const f = files[num];
    if (!send("View", { id: f.id, page: n }).success) return error();
    popup(
      f.names[f.multi ? 0 : n],
      '<div class="pagebox">' + paper(f.pages[n], f.cfg) + "</div>",
      btn("Dossier", "folder:" + num + "") +
        (f.multi && n ? btn("‹", "page:" + num + ":" + (n - 1)) : "") +
        (f.multi ? "Page " + (n + 1) + " / " + f.pages.length : "") +
        (f.multi && n + 1 < f.pages.length ? btn("›", "page:" + num + ":" + (n + 1)) : "") +
        btn("Fermer", "dismiss", "primary"),
    );
  }

  function cancelJob() {
    clearInterval(timer);
    if (job) send("Cancel", { id: job.id });
    job = null;
    modal.close();
  }
  modal.addEventListener("cancel", () => {
    if (job) cancelJob();
    else if (modal.classList.contains("ccform")) discard();
  });
  modal.addEventListener("input", ({ target: t }) => {
    if (t.type === "range") {
      draft[t.id] = +t.value;
      if (t.nextElementSibling?.tagName === "OUTPUT") t.nextElementSibling.value = t.value;
    }
  });
  modal.addEventListener("change", ({ target: t }) => {
    if (t.tagName === "SELECT") {
      draft[t.id] = t.selectedIndex;
      updateName();
    }
    if (t.type === "checkbox") draft[t.id] = t.checked;
  });
  const actions = {
    close,
    history,
    helpCC,
    form,
    saveDefaults,
    begin,
    discard,
    advanced,
    info,
    renameFile,
    applyName,
    folders,
    cancelJob,
    endJob,
    loadMore,
    readPages,
    results,
    plate: () => load("plate"),
    adf: () => load("adf"),
    defaults: () => {
      draft = defaults();
      form();
    },
    settings: () => openFile(true),
    file: () => openFile(false),
    dismiss: () => modal.close(),
  };
  shadow.addEventListener("click", (e) => {
    const action = e.target.closest("button")?.dataset.action;
    if (!action) return;
    const [key, a, b] = action.split(":");
    if (key === "pick") pick(+a, b === "true");
    else if (key === "page") openPage(+a, +b);
    else if (key === "folder") results(+a);
    else actions[key]?.();
  });
  const unsub = assembly.subscribe((e) => {
    if (
      !e?.type?.startsWith("winprint.cc") ||
      e.type === "winprint.ccSave" ||
      e.type === "winprint.ccDefaults"
    )
      refresh();
  });
  refresh();
  return {
    destroy() {
      unsub();
      observer.disconnect();
      cancelJob();
      host.remove();
    },
  };
}

  function sheet(i, p, col = 0, b = [0, 0, 1, 1]) {
    const mainColor = ["#15497c", "#474747", "#111"][col],
      accent = ["#008d86", "#686868", "#111"][col],
      tint = ["#e6f4f3", "#eee", "#fff"][col];
    const title = p ? "Dossier de livraison" : i ? "Fiche de contrôle" : "Bon de livraison";
    let rows = i
      ? ["Connexion au réseau", "Alimentation électrique", "Paramètres du pilote", "Test de fonctionnement"]
      : p === 2
        ? ["Câbles de raccordement", "Adaptateurs secteur", "Guides de démarrage", "Étiquettes"]
        : ["Commutateur 8 ports", "Cordon réseau RJ45", "Point d’accès", "Bloc d’alimentation"];
    const v = [b[0] * 420, b[1] * 594, (b[2] - b[0]) * 420, (b[3] - b[1]) * 594].join(" ");
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
      v +
      '" role="img" aria-label="' +
      title +
      '"><rect width="420" height="594" fill="white"/><g font-family="Arial" fill="#141414"><path fill="' +
      mainColor +
      '" d="M30 33h12v29H30zm17 0h12v17H47z"/><path fill="' +
      accent +
      '" d="M47 54h12v8H47z"/><text x="69" y="55" font-size="21" font-weight="bold" fill="' +
      mainColor +
      '">CyberNet</text><text x="387" text-anchor="end" y="48" font-size="10">Agence de Rennes</text><text x="387" y="61" text-anchor="end" font-size="9">Service informatique</text><path d="M30 87H390" stroke="' +
      accent +
      '" stroke-width="2"/><text x="30" y="130" font-size="26" fill="' +
      mainColor +
      '">' +
      title +
      '</text><text x="31" y="157" font-size="11">Référence　' +
      (i ? "CT-048" : "BL-027") +
      "　 /　 " +
      (p ? "Dossier technique" : "Exemplaire client") +
      '</text><rect x="30" y="191" width="360" height="30" fill="' +
      mainColor +
      '"/><text x="41" y="210" font-size="11" fill="white">' +
      (i ? "Point de contrôle" : "Désignation") +
      '</text><text x="327" y="210" font-size="11" fill="white">' +
      (i ? "Résultat" : "Quantité") +
      "</text>" +
      rows
        .map(
          (r, j) =>
            '<rect x="30" y="' +
            (221 + j * 32) +
            '" width="360" height="32" fill="' +
            (j % 2 ? "white" : tint) +
            '"/><text x="41" y="' +
            (241 + j * 32) +
            '" font-size="11">' +
            r +
            '</text><text x="350" text-anchor="middle" y="' +
            (241 + j * 32) +
            '" font-size="11">' +
            (i ? "Conforme" : [2, 12, 4, 4][j]) +
            "</text>",
        )
        .join("") +
      '<path d="M30 349H390" stroke="#999"/><text x="31" y="386" font-size="12" font-weight="bold">Observations</text><text x="31" y="408" font-size="11">' +
      (i ? "Les vérifications ont été effectuées sur site." : "Matériel livré en bon état. Aucune réserve.") +
      '</text><text x="31" y="456" font-size="11">Visa du service technique</text><g transform="rotate(-9 290 462)" fill="none" stroke="' +
      accent +
      '" stroke-width="2"><rect x="244" y="433" width="126" height="49" rx="4"/><text x="307" y="463" stroke="none" fill="' +
      accent +
      '" font-size="15" font-weight="bold" text-anchor="middle">' +
      (i ? "CONTRÔLÉ" : "RÉCEPTIONNÉ") +
      '</text></g><path d="M30 539H390" stroke="' +
      mainColor +
      '"/><text x="30" y="562" font-size="10">CyberNet　·　Rennes</text><text x="388" y="562" font-size="10" text-anchor="end">Page ' +
      (p || 1) +
      " / " +
      (p ? 2 : 1) +
      "</text></g></svg>"
    );
  }

export function paper(src, c) {
    let x =
      src === "blank"
        ? '<svg viewBox="0 0 420 594"><rect width="420" height="594" fill="white"/></svg>'
        : sheet(0, src === "bon" ? 0 : +src, c.color === 3 ? 0 : c.color === 0 ? 2 : 1);
    return x.replace(
      "<svg ",
      '<svg style="filter:brightness(' + (100 + c.light) + "%) contrast(" + (100 + c.contrast) + '%)" ',
    );
  }
