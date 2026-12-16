/* Source historique C2 assets/android-c2/android-c2.js @ f5a1135348bb095156d8302eaf0328dd9555f8da. Ajout optionnel host : aucune simulation réseau locale. */
/* Android C² — moteur réutilisable */
(()=>{'use strict';
class C2Android{
 constructor(root,scenario={}){this.root=typeof root==='string'?document.querySelector(root):root;this.s={autoRotate:false,orientation:'portrait',app:'home',quick:false,...scenario.state};this.trace=[];this.host=scenario.host||null;this.hostHandle=null;if(this.host)this.root.classList.add('c2android-host');this.render()}
 log(type,data={}){this.trace.push({type,...data,at:Date.now()})}
 has(type,p=()=>true){return this.trace.some(e=>e.type===type&&p(e))}
 getTrace(){return [...this.trace]}
 render(){
  this.hostHandle?.destroy?.();this.hostHandle=null;
  const landscape=this.s.orientation==='landscape';
  const displayOrientation=this.s.autoRotate?this.s.orientation:'portrait';
  this.root.dataset.orientation=this.s.orientation;
  this.root.dataset.displayOrientation=displayOrientation;
  this.root.innerHTML=`<div class="c2android-wrap"><div class="c2android-phone ${landscape?'landscape':'portrait'} display-${displayOrientation}">
   <div class="c2android-screen"><div class="c2android-status"><b>09:58</b><span>▴ 5G　▰ 78%</span></div>
   <button class="c2android-shade" aria-label="Réglages rapides">⌄</button>
   <main class="c2android-view"></main>
   <nav><button data-nav="home">●</button><button data-nav="back">‹</button></nav></div></div>
   <button class="c2android-rotate">↻ Tourner le téléphone</button></div>`;
  this.view=this.root.querySelector('.c2android-view');if(this.host){this.root.querySelector('.c2android-phone').classList.toggle('c2android-tablet',this.host.device==='tablet');this.root.querySelector('.c2android-rotate').textContent=this.host.device==='tablet'?'↻ Tourner la tablette':'↻ Tourner le téléphone';this.refreshHostStatus();}this.paint();
  this.root.querySelector('.c2android-rotate').onclick=()=>{this.s.orientation=this.s.orientation==='portrait'?'landscape':'portrait';this.log('phone-rotate',{orientation:this.s.orientation,autoRotate:this.s.autoRotate});this.render()};
  this.root.querySelector('.c2android-shade').onclick=()=>{this.s.quick=!this.s.quick;this.log('quick-settings-open');this.paint()};
  this.root.querySelector('[data-nav="home"]').onclick=()=>{this.s.app='home';this.s.quick=false;this.paint()};
  this.root.querySelector('[data-nav="back"]').onclick=()=>{this.s.app='home';this.s.quick=false;this.paint()};
 }
 refreshHostStatus(){if(!this.host)return;const bar=this.root.querySelector('.c2android-status');if(bar){bar.querySelector('b').textContent=new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});bar.querySelector('span').textContent=this.host.status();}}
 paintHosted(){
  this.hostHandle?.destroy?.();this.hostHandle=null;const doc=this.root.ownerDocument,el=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const appButton=(app)=>{const b=el('button');b.type='button';b.dataset.app=app.id;const icon=el('span');icon.className='c2android-appicon '+app.icon;icon.setAttribute('aria-hidden','true');if(app.icon==='settings')icon.textContent='⚙';b.append(icon,doc.createTextNode(app.label));b.onclick=()=>{this.s.app=app.id;this.s.quick=false;this.paint();};return b;};
  if(this.s.quick){const panel=el('section');panel.className='c2android-quick';const tiles=el('div');tiles.className='tiles';const settings=this.host.apps.find(app=>app.id==='settings');const rotate=el('button','Rotation auto : '+(this.s.autoRotate?'Activée':'Désactivée'));rotate.className='rotate-tile'+(this.s.autoRotate?' on':'');rotate.onclick=()=>{this.s.autoRotate=!this.s.autoRotate;this.log('auto-rotate-change',{enabled:this.s.autoRotate});this.paint();};if(settings)tiles.append(appButton(settings));tiles.append(rotate);panel.append(el('h3','Réglages rapides'),el('p',this.host.status()),tiles);this.view.replaceChildren(panel);return;}
  const app=this.host.apps.find(app=>app.id===this.s.app);
  if(app){const surface=el('section');surface.className='c2android-host-app';surface.append(el('h3',app.label));const body=el('div');surface.append(body);this.view.replaceChildren(surface);this.hostHandle=this.host.openApplication(app.id,body);return;}
  const home=el('section');home.className='c2android-home';const clock=el('div',this.host.name);clock.className='clock c2android-host-name';clock.append(el('small',this.host.device==='tablet'?'Android · Tablette':'Android · Smartphone'));const apps=el('div');apps.className='apps';apps.append(...this.host.apps.map(appButton));home.append(clock,apps);this.view.replaceChildren(home);
 }
 destroy(){this.hostHandle?.destroy?.();this.hostHandle=null;this.root.replaceChildren();this.root.classList.remove('c2android-host');}
 paint(){
  if(this.host)return this.paintHosted();
  if(this.s.quick){this.view.innerHTML=`<section class="c2android-quick"><h3>Réglages rapides</h3><div class="tiles"><button>Wi-Fi<br><small>CyberNet</small></button><button>Bluetooth<br><small>Activé</small></button><button class="rotate-tile ${this.s.autoRotate?'on':''}">Rotation auto<br><small>${this.s.autoRotate?'Activée':'Désactivée'}</small></button><button>Mode avion<br><small>Désactivé</small></button></div></section>`;this.view.querySelector('.rotate-tile').onclick=()=>{this.s.autoRotate=!this.s.autoRotate;this.log('auto-rotate-change',{enabled:this.s.autoRotate});this.paint()};return}
  if(this.s.app==='photos'){
   const contentOrientation=this.s.autoRotate?this.s.orientation:'portrait';
   this.view.innerHTML=`<section class="c2android-photos ${contentOrientation}"><header>Photos</header><div class="photo"><div class="sky"></div><div class="mountain">▲　▲▲　▲</div><div class="lake">Photo de vacances</div></div><small>IMG_20260928_1742.jpg</small></section>`;return;
  }
  this.view.innerHTML=`<section class="c2android-home"><div class="clock">09:58<small>Lundi 5 octobre</small></div><div class="apps"><button data-app="photos"><span class="c2android-appicon photos" aria-hidden="true"></span>Photos</button><button><span class="c2android-appicon settings" aria-hidden="true">⚙</span>Paramètres</button><button><span class="c2android-appicon chrome" aria-hidden="true"></span>Chrome</button><button><span class="c2android-appicon gmail" aria-hidden="true"></span>Gmail</button></div></section>`;
  this.view.querySelector('[data-app="photos"]').onclick=()=>{this.s.app='photos';this.log('photo-open',{file:'IMG_20260928_1742.jpg'});this.paint()};
 }
}
window.C2Android=C2Android;
})();