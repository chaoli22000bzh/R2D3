/* Consultation représentative A3.5, pas un nouveau client Outlook. */
export function mountAssemblyMailInbox({root,assembly,commandId}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const picker=el("select");picker.name="mail-receiver";picker.setAttribute("aria-label","Poste destinataire");
 const body=el("div"),status=el("p");status.setAttribute("role","status");
 root.replaceChildren(el("h2","Consultation de messagerie"),picker,status,body);
 const assets=assembly.query({type:"asset.list"}).assets;
 for(const id of assembly.query({type:"mail.receivers"}).assetIds){const a=assets.find(x=>x.id===id);if(a)picker.append(new Option(a.name,id));}
 function render(){
  const q=assembly.query({type:"mail.inbox",targetId:picker.value});
  body.replaceChildren();if(q.status!=="ok"){status.textContent="Aucun poste destinataire.";return;}
  status.textContent=q.account+" : "+(q.online?"Connecté":"Hors connexion");
  if(!q.messages.length)body.append(el("p","Aucun message."));
  for(const m of q.messages){
   const article=el("article");article.dataset.mailMessage=m.id;
   article.append(el("h3",m.subject),el("p","De : "+m.from),el("p",m.body),el("p",m.read?"Lu":"Non lu"));
   for(const a of m.attachments??[])article.append(el("p","Pièce jointe : "+a.name));
   if(!m.read){const button=el("button","Marquer comme lu");button.type="button";button.onclick=()=>{const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"mail.markRead",targetId:picker.value,params:{messageId:m.id}});if(r.status!=="applied")status.textContent=r.message;else render();};article.append(button);}
   body.append(article);
  }
 }
 picker.onchange=render;const unsubscribe=assembly.subscribe(render);render();
 return {destroy(){unsubscribe();root.replaceChildren();}};
}
