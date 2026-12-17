/* Cours Switches : présentation et animation pédagogique uniquement. */
"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 document.querySelectorAll('details[name]').forEach(panel=>panel.addEventListener("toggle",()=>{if(!panel.open)return;const group=panel.getAttribute("name");document.querySelectorAll('details[name]').forEach(other=>{if(other!==panel&&other.getAttribute("name")===group)other.open=false;});}));
 document.querySelectorAll(".native-environment").forEach(workspace=>{const tabs=[...workspace.querySelectorAll("[data-workspace-tab]")];for(const tab of tabs)tab.onclick=()=>{tabs.forEach(t=>t.setAttribute("aria-pressed",String(t===tab)));workspace.querySelectorAll("[data-workspace-panel]").forEach(panel=>panel.hidden=panel.dataset.workspacePanel!==tab.dataset.workspaceTab);};});
 document.querySelectorAll("[data-vlan-animation]").forEach(demo=>{const packet=demo.querySelector("[data-tag-packet]"),caption=demo.querySelector("[data-tag-caption]");demo.querySelectorAll("[data-tag-vlan]").forEach(button=>button.onclick=()=>{const v=button.dataset.tagVlan;packet.hidden=false;packet.dataset.vlan=v;packet.textContent="VLAN "+v;packet.classList.remove("running");void packet.offsetWidth;packet.classList.add("running");caption.textContent="Une trame du VLAN "+v+" traverse le Trunk avec son étiquette 802.1Q.";});});
 const presentation=document.getElementById("presentation");
 presentation.addEventListener("click",()=>{const enabled=document.body.classList.toggle("presentation");presentation.setAttribute("aria-pressed",String(enabled));presentation.title=enabled?"Quitter la projection":"Activer la projection";presentation.setAttribute("aria-label",presentation.title);});
 if(window.QCMCore)QCMCore.load("qcm.json").then(data=>{document.querySelectorAll(".qcmcore-host").forEach(host=>QCMCore.bindDetails(host.closest("details"),host,data,host.dataset.quizId));}).catch(error=>{console.error(error);document.querySelectorAll(".qcmcore-host").forEach(host=>host.textContent="Impossible de charger le questionnaire.");});
 if(window.CoursPrint)CoursPrint.init({toolbar:"header .actions",content:"main",title:"Les switches"});
 const frame=document.getElementById("frame-demo"),steps=[
 {paths:[],caption:"Prêt. Clique sur Étape suivante.",mac:"Table vide"},
 {paths:["in1"],caption:"PC 1 envoie une trame vers l'imprimante. Le switch apprend son adresse MAC sur P1.",mac:"…01 : P1"},
 {paths:["out2","out3"],caption:"L'adresse de l'imprimante est inconnue. Le switch transmet la trame sur les autres ports raccordés. PC 2 ignore la trame qui ne lui est pas destinée.",mac:"…01 : P1"},
 {paths:["in3"],caption:"L'imprimante répond. Le switch apprend son adresse MAC sur P2.",mac:"…01 : P1  •  …03 : P2"},
 {paths:["out1"],caption:"L'adresse de PC 1 est connue. La réponse est transmise uniquement vers P1.",mac:"…01 : P1  •  …03 : P2"},
 {paths:["in1","out3"],caption:"PC 1 envoie une nouvelle trame. Le switch connaît P2 : seule l'imprimante la reçoit.",mac:"…01 : P1  •  …03 : P2"}];
 let step=0;
 const draw=()=>{const s=steps[step];frame.querySelectorAll("[data-path]").forEach(path=>path.classList.toggle("active",s.paths.includes(path.dataset.path)));frame.querySelector("[data-frame-caption]").textContent=s.caption;frame.querySelector("[data-frame-mac]").textContent=s.mac;frame.querySelector("[data-frame-next]").disabled=step===steps.length-1;};
 frame.querySelector("[data-frame-next]").onclick=()=>{if(step<steps.length-1)step++;draw();};
 frame.querySelector("[data-frame-reset]").onclick=()=>{step=0;draw();};draw();
 const arp=document.getElementById("arp-demo");
 const arpSteps=[{paths:[],phase:"",caption:"Prêt. Clique sur Étape suivante.",cache:"Vide"},{paths:["in"],phase:"request",caption:"PC 1 demande : qui possède 192.168.10.30 ?",cache:"Vide"},{paths:["outp","outpc"],phase:"request",caption:"Le switch diffuse la requête ARP aux autres ports. PC 2 ne répond pas.",cache:"Vide"},{paths:["reply","back"],phase:"reply",caption:"L’imprimante répond à PC 1 avec son adresse MAC.",cache:"192.168.10.30 : 02:00:00:00:00:30 (exemple)"},{paths:["in","outp"],phase:"reply",caption:"PC 1 connaît maintenant la MAC. Il peut envoyer une trame à l’imprimante.",cache:"192.168.10.30 : 02:00:00:00:00:30 (exemple)"}];
 let arpIndex=0;const drawArp=()=>{const s=arpSteps[arpIndex];arp.dataset.phase=s.phase;arp.querySelectorAll("[data-arp-path]").forEach(p=>p.classList.toggle("active",s.paths.includes(p.dataset.arpPath)));arp.querySelector("[data-arp-caption]").textContent=s.caption;arp.querySelector("[data-arp-cache]").textContent=s.cache;arp.querySelector("[data-arp-next]").disabled=arpIndex===arpSteps.length-1;};
 arp.querySelector("[data-arp-next]").onclick=()=>{if(arpIndex<arpSteps.length-1)arpIndex++;drawArp();};arp.querySelector("[data-arp-reset]").onclick=()=>{arpIndex=0;drawArp();};drawArp();
});
