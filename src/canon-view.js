import {scanViewer} from "./scan-document.js";
// Adaptateur des applications natives. Rouvrir le document par sa référence de service.
export function scanPreview({
  assembly,
  assetId,
  session,
  commandId,
  root
}, match, open = true) {
  const sessionId = session?.id;
  const job = assembly.query({
    type: "winprint.canonFiles",
    targetId: assetId,
    sessionId
  }).files?.find(match);
  if (!job || !open) return !!job;
  const visit = (n,event) => assembly.dispatch({
    commandVersion: 1,
    id: commandId(),
    targetId: assetId,
    type: "winprint.canonView",
    params: {
      id: job.id,
      scanner: job.scanner,
      ...(job.document?{page:n,event}:{}),
      sessionId
    }
  });
  if (!job.document&&!visit(0,"open").result?.success) return false;
  const doc = root.ownerDocument,
    dialog = doc.createElement("dialog");
  const title = doc.createElement("h3"),
    page = doc.createElement("article"),
    close = doc.createElement("button");
  title.textContent = job.name;
  page.style.cssText = "background:white;color:#111;box-shadow:0 1px 5px #888;width:min(330px,68vw);aspect-ratio:210/297;padding:18px";
  if(job.document){
    dialog.style.cssText="width:min(92vw,640px);max-height:94vh;overflow:auto";
    page.style.cssText="min-width:0";
    let opened=false;
    scanViewer(page,job.document,n=>{
      const ok=visit(n,opened?"page":"open").result?.success;
      if(ok)opened=true;
      return ok;
    });
    if(!opened)return false;
  }else if (job.original) page.innerHTML = "<b>CYBERNET</b><h2>Bon de livraison</h2><p>Agence de Rennes · BL-1042</p><hr>Commutateur 8 ports<br>Cordon réseau<br>Point d’accès<br>Bloc d’alimentation<hr>Page 1 / 1";
  close.textContent = "Fermer";
  close.type = "button";
  close.onclick = () => dialog.close();
  dialog.append(title, page, close);
  dialog.onclose = () => dialog.remove();
  root.append(dialog);
  dialog.showModal();
  return true;
}
