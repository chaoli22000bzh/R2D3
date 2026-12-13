const booleans = new Set(["bold","italic","underline","strike","blockquote","code","code-block"]);
const choices = {
 align:["center","right","justify"], direction:["rtl"], font:["serif","monospace"],
 list:["ordered","bullet","checked","unchecked"], script:["sub","super"],
 size:["small","large","huge"]
};
const color = value => typeof value === "string" && /^(?:#[\da-f]{3,8}|[a-z]{3,24}|(?:rgb|hsl)a?\([\d.,% /-]+\))$/i.test(value);
export const MAX_EDITOR_IMAGE_BYTES = 2 * 1024 * 1024;
const dataImage = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/;
const maxBase64 = Math.ceil(MAX_EDITOR_IMAGE_BYTES / 3) * 4;

export function isC2EditorImage(value) {
 if (typeof value !== "string" || value.length > maxBase64 + 24) return false;
 const match = dataImage.exec(value);
 if (!match || match[2].length % 4 || (match[2].length / 4) * 3 - (match[2].match(/=+$/)?.[0].length ?? 0) > MAX_EDITOR_IMAGE_BYTES) return false;
 const bytes = atob(match[2].slice(0, 20));
 switch (match[1]) {
  case "png": return bytes.startsWith("\x89PNG\r\n\x1a\n");
  case "jpeg": return bytes.startsWith("\xff\xd8\xff");
  case "webp": return bytes.startsWith("RIFF") && bytes.slice(8,12) === "WEBP";
  case "gif": return bytes.startsWith("GIF87a") || bytes.startsWith("GIF89a");
 }
}

export function isC2EditorLink(value) {
 if (typeof value !== "string" || /[\s\u0000-\u001f\u007f]/u.test(value)) return false;
 try { return ["http:","https:","mailto:"].includes(new URL(value).protocol); }
 catch { return false; }
}

function attribute(name, value, image) {
 if (image && ["alt","width","height"].includes(name)) {
  return typeof value === "string" && (name === "alt" || /^\d{1,5}(?:px|%)?$/.test(value));
 }
 if (booleans.has(name) && value === true) return true;
 if (name === "code-block") return value === "plain";
 if (Object.hasOwn(choices,name)) return choices[name].includes(value);
 if (name === "header") return Number.isInteger(value) && value >= 1 && value <= 6;
 if (name === "indent") return Number.isInteger(value) && value >= 1 && value <= 8;
 if (name === "color" || name === "background") return color(value);
 return name === "link" && isC2EditorLink(value);
}

export function validateC2EditorContent(value, {required = false} = {}) {
 if (typeof value === "string") {
  if (required && !value.trim()) throw Error("Texte obligatoire");
  return required ? value.trim() : value;
 }
 if (!value || !Array.isArray(value.ops) || Object.keys(value).length !== 1) throw Error("Format de texte enrichi invalide.");
 let populated = false;
 for (const op of value.ops) {
  if (!op || typeof op !== "object" || !Object.hasOwn(op,"insert") ||
      Object.keys(op).some(key => !["insert","attributes"].includes(key))) throw Error("Opération Delta invalide.");
  const text = typeof op.insert === "string";
  if (!text && !(op.insert && Object.keys(op.insert).length === 1 && isC2EditorImage(op.insert.image))) {
   throw Error("Image locale encodée attendue (PNG, JPEG, WebP ou GIF, 2 Mio maximum).");
  }
  populated ||= !text || Boolean(op.insert.trim());
  if (Object.hasOwn(op,"attributes") && (!op.attributes || typeof op.attributes !== "object" || Array.isArray(op.attributes) ||
      Object.entries(op.attributes).some(([name,val]) => !attribute(name,val,!text)))) throw Error("Mise en forme Delta invalide.");
 }
 if (required && !populated) throw Error("Texte obligatoire");
 return structuredClone(value);
}

export function c2EditorPlainText(value) {
 if (typeof value === "string") return value;
 return value?.ops?.map(op => typeof op.insert === "string" ? op.insert : "[Image]").join("") ?? "";
}
