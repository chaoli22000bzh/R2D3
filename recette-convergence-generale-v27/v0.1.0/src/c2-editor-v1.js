import {requestC2Text} from "./c2-modal-v1.js?v=1.0.0";
import {isC2EditorImage, isC2EditorLink, MAX_EDITOR_IMAGE_BYTES, validateC2EditorContent} from "./c2-editor-delta-v1.js";

export const C2_EDITOR_TOOLBAR = [
 [{header:[1,2,3,4,5,6,false]}], [{font:[]}], [{size:["small",false,"large","huge"]}],
 ["bold","italic","underline","strike"], [{color:[]},{background:[]}],
 [{script:"sub"},{script:"super"}], ["blockquote","code","code-block"],
 [{list:"ordered"},{list:"bullet"},{list:"check"}], [{indent:"-1"},{indent:"+1"}],
 [{direction:"rtl"},{align:[]}], ["link","image","clean"]
];
const labels = {
 header:"Niveau de titre", font:"Police", size:"Taille du texte",
 bold:"Gras", italic:"Italique", underline:"Souligné", strike:"Barré",
 color:"Couleur du texte", background:"Couleur de fond", script:"Indice ou exposant",
 blockquote:"Citation", code:"Code en ligne", "code-block":"Bloc de code",
 list:"Liste", indent:"Retrait", direction:"Sens du texte", align:"Alignement",
 link:"Insérer un lien", image:"Insérer une image locale", clean:"Effacer la mise en forme"
};
const mimeTypes = ["image/png","image/jpeg","image/webp","image/gif"];
const formats = Object.keys(labels).filter(name => name !== "clean");

export function mountC2Editor({root, value = "", label = "Texte", readOnly = false, toolbar = C2_EDITOR_TOOLBAR, onChange, Quill = globalThis.Quill}) {
 if (!Quill) throw Error("Quill local indisponible.");
 const doc = root.ownerDocument;
 const editor = doc.createElement("div"), notice = doc.createElement("p");
 const picker = doc.createElement("input");
 root.classList.add("c2-editor");
 root.classList.toggle("c2-editor-readonly",readOnly);
 notice.setAttribute("role","status");
 notice.hidden = true;
 picker.type = "file";
 picker.accept = mimeTypes.join(",");
 picker.hidden = true;
 picker.tabIndex = -1;
 root.replaceChildren(editor, picker, notice);
 const modules = {toolbar:readOnly ? false : {container:toolbar, handlers:{
  image() { picker.click(); },
  async link(enabled) {
   if (!enabled) { this.quill.format("link",false); return; }
   const range=this.quill.getSelection(true);
   const url=await requestC2Text("Adresse du lien (HTTP, HTTPS ou mailto)",{doc,validate:isC2EditorLink});
   if(disposed||url===null)return;
   if(range)this.quill.setSelection(range.index,range.length,"silent");
   this.quill.format("link",url);
  }
 }}};
 const quill = new Quill(editor,{theme:"snow",readOnly,modules,formats});
 quill.root.setAttribute("aria-label",label);
 if (!readOnly) {
  quill.root.setAttribute("role","textbox");
  quill.root.setAttribute("aria-multiline","true");
 }
 for (const control of root.querySelectorAll(".ql-toolbar button, .ql-toolbar .ql-picker-label")) {
  const name = [...control.classList].map(c => c.slice(3)).find(c => Object.hasOwn(labels,c)) ??
   [...(control.parentElement?.classList ?? [])].map(c => c.slice(3)).find(c => Object.hasOwn(labels,c));
  if (name) { control.setAttribute("aria-label",labels[name]); control.title = labels[name]; }
 }
 function showNotice(message = "") { notice.textContent = message; notice.hidden = !message; }
 const validated = validateC2EditorContent(value);
 if (typeof validated === "string") quill.setText(validated,"silent");
 else quill.setContents(validated,"silent");

 if (onChange) quill.on("text-change",onChange);
 let disposed = false;
 async function insertImages(files) {
  for (const file of files) {
   if (!mimeTypes.includes(file.type) || file.size > MAX_EDITOR_IMAGE_BYTES) {
    showNotice("Image PNG, JPEG, WebP ou GIF attendue (2 Mio maximum).");
    continue;
   }
   try {
    const reader = new doc.defaultView.FileReader();
    const data = await new Promise((resolve,reject) => {
     reader.onload = () => resolve(reader.result);
     reader.onerror = reject;
     reader.readAsDataURL(file);
    });
    if (disposed) return;
    if (!isC2EditorImage(data)) throw Error("Image illisible.");
    const image = new doc.defaultView.Image();
    image.src = data;
    await image.decode();
    if (disposed) return;
    const index = quill.getSelection(true)?.index ?? quill.getLength()-1;
    quill.insertEmbed(index,"image",data,"user");
    quill.setSelection(index+1,0,"silent");
    showNotice();
   } catch { showNotice("Image illisible."); }
  }
 }
 picker.onchange = () => { const files = [...picker.files]; picker.value = ""; void insertImages(files); };
 if (!readOnly) {
  // Intercepter avant Quill et assainir dans un template inerte, y compris les ressources distantes.
  quill.root.addEventListener("paste", event => {
   const clipboard = event.clipboardData;
   if (!clipboard) return;
   event.preventDefault();
   const files = [...clipboard.files];
   if (files.length) { void insertImages(files); return; }
   const template = doc.createElement("template");
   template.innerHTML = clipboard.getData("text/html");
   const allowed = new Set(["A","B","BLOCKQUOTE","BR","CODE","DIV","EM","H1","H2","H3","H4","H5","H6","I","IMG","LI","OL","P","PRE","S","SPAN","STRIKE","STRONG","SUB","SUP","U","UL"]);
   for (const node of template.content.querySelectorAll("*")) {
    if (!allowed.has(node.tagName)) { node.replaceWith(doc.createTextNode(node.textContent)); continue; }
    for (const attr of [...node.attributes]) {
     if ((node.tagName === "A" && attr.name === "href" && isC2EditorLink(attr.value)) ||
         (node.tagName === "IMG" && attr.name === "src" && isC2EditorImage(attr.value))) continue;
     node.removeAttribute(attr.name);
    }
    if (node.tagName === "IMG" && !node.hasAttribute("src")) node.remove();
   }
   const range = quill.getSelection(true);
   const pasted = quill.clipboard.convert({html:template.innerHTML,text:clipboard.getData("text/plain")});
   const Delta = Quill.import("delta");
   quill.updateContents(new Delta().retain(range.index).delete(range.length).concat(pasted),"user");
   quill.setSelection(range.index+pasted.length(),0,"silent");
  }, true);
  quill.root.addEventListener("drop", event => {
   if (!event.dataTransfer) return;
   event.preventDefault();
   if (event.dataTransfer.files.length) void insertImages([...event.dataTransfer.files]);
  }, true);
 }
 return {
  getValue() { return validateC2EditorContent({ops:quill.getContents().ops}); },
  destroy() { disposed = true; if(onChange)quill.off("text-change",onChange); quill.disable(); root.replaceChildren(); }
 };
}
