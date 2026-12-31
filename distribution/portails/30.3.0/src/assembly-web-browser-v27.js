import {mountPrinterWeb} from "./printer-web-ui-v1.js";
/* Adaptation du navigateur Windows historique : même chrome, aucune requête
 * Internet réelle. L'hôte assemblé atteste uniquement l'accessibilité du service. */
export function navigateAssemblyWeb({assembly,assetId,portId,address}){
 const input=String(address).trim();
 if(/^[a-z][a-z0-9+.-]*:\/\//i.test(input)&&!/^https?:\/\//i.test(input))return {success:false,reason:"Protocole HTTP ou HTTPS attendu."};
 let url;
 try{url=new URL(/^https?:\/\//i.test(input)?input:"http://"+input);}
 catch{return {success:false,reason:"Adresse Web invalide."};}
 if(!["http:","https:"].includes(url.protocol)||url.username||url.password||!url.hostname||url.hostname.includes(":"))
  return {success:false,reason:"Adresse HTTP ou HTTPS IPv4 attendue."};
 const service=url.protocol.slice(0,-1);
 let ip=url.hostname;
 if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)){
  const dns=assembly.query({type:"network.dns.resolve",targetId:assetId,portId,name:ip,recordType:"A"});
  if(dns.status!=="ok"||!dns.found||!dns.address)return {success:false,reason:"Résolution DNS impossible.",url:url.href};
  ip=dns.address;
 }
 const result=assembly.query({type:"network.applicationReachabilityAddress",sourceId:assetId,sourcePortId:portId,address:ip,service,port:Number(url.port||(service==="https"?443:80))});
 return {...result,service,url:url.href,address:ip};
}
export function mountAssemblyWebBrowser({root,assembly,assetId,commandId}){
 const doc=root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const form=el("form"),url=el("input"),ports=el("select"),go=el("button","Accéder"),page=el("div"),status=el("p");
 form.className="c2win-browserbar";form.style.cssText="height:auto;flex-wrap:wrap";
 url.name="web-address";url.setAttribute("aria-label","Adresse Web");url.placeholder="http://www.entreprise.test";url.required=true;url.style.cssText="flex:1;min-width:120px";
 ports.name="web-interface";ports.setAttribute("aria-label","Interface réseau");ports.style.maxWidth="100%";go.type="submit";
 form.append(url,go,ports);
 page.className="c2win-browserhome";page.style.cssText="height:auto;min-height:140px;padding:12px;overflow-wrap:anywhere";
 status.setAttribute("role","status");root.replaceChildren(form,page,status);
 let printer=null;
 const drawHome=()=>{const icon=el("i");icon.className="c2ico chrome big";page.replaceChildren(icon,el("h2","Navigateur Web"),el("p","Saisir une adresse HTTP ou HTTPS du parc simulé."));};
 function refreshPorts(){
  const old=ports.value,items=(assembly.query({type:"network.interfaces",targetId:assetId}).interfaces??[]).filter(p=>["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(p.type)&&p.ipv4?.address);
  ports.replaceChildren(new Option("Choisir une interface",""),...items.map(p=>new Option(p.name+" · "+p.ipv4.address,p.id)));
  ports.value=items.some(p=>p.id===old)?old:items.length===1?items[0].id:"";
 }
 form.onsubmit=e=>{
  e.preventDefault();
  if(!ports.value){status.textContent="Choisir une interface IPv4.";return;}
  printer?.destroy();printer=null;
  const result=navigateAssemblyWeb({assembly,assetId,portId:ports.value,address:url.value});
  if(result.printer&&commandId){
   page.className="";page.style.padding="0";page.style.display="block";
   status.textContent="";status.dataset.success="true";
   printer=mountPrinterWeb({page,assembly,assetId,commandId,sourcePortId:ports.value,result});
   return;
  }
  page.className="c2win-browserhome";page.style.padding="12px";page.style.display="";
  page.replaceChildren(el("h2",result.success?"Service "+result.service.toUpperCase()+" accessible":"Ce site est inaccessible"),el("p",result.url??url.value));
  if(result.address)page.append(el("p","Adresse IPv4 : "+result.address));
  if(result.success)page.append(el("p","Le service Web simulé répond aux conditions d'accès du parc."));
  status.dataset.success=String(result.success===true);
  status.textContent=result.success?"Connexion applicative confirmée.":result.reason??"Connexion applicative refusée.";
 };
 refreshPorts();drawHome();const unsubscribe=assembly.subscribe(refreshPorts);
 return {navigate(address,source){ports.value=source;url.value=address;form.requestSubmit();},destroy(){unsubscribe();printer?.destroy();root.replaceChildren();}};
}
