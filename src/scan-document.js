// Rendu local, reproductible à partir d'une face du document acquis.
// Une seule page est rasterisée à la fois, indépendamment du nombre de feuilles.
export function paintScan(canvas,page,settings){
 const scale=Math.min(3,settings.dpi/100);
 canvas.width=600*scale;canvas.height=848*scale;
 const c=canvas.getContext("2d");
 c.scale(scale,scale);
 c.fillStyle="#fff";c.fillRect(0,0,600,848);
 if(page.quality==="blank")return;
 const back=page.quality==="showThrough";
 const mono=["Noir et blanc","Niveaux de gris"].includes(settings.color);
 const accent=mono?"#484848":"#174e77", ink=mono?"#202020":"#192d3d";
 const bl=/^bl[-_]/i.test(page.ref);
 const data=page.content??{title:bl?"BON DE LIVRAISON":"DOCUMENT",issuer:"",recipient:"",date:"",rows:[]};
 const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
 const text=(x,y,value,size=14,bold=false,color=ink,width=500)=>{
  c.fillStyle=color;c.font=(bold?"bold ":"")+size+"px Arial, sans-serif";
  c.fillText(value,x,y,width);
 };
 let seed=73;
 for(const ch of page.ref)seed=(seed*31+ch.charCodeAt(0))>>>0;
 const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 if(back){
  const g=c.createLinearGradient(0,0,590,848);
  for(const [x,color] of [[0,"#cececc"],[.28,"#ededeb"],[.64,"#dededc"],[1,"#e8e8e6"]])g.addColorStop(x,color);
  c.fillStyle=g;c.fillRect(0,0,600,848);
  for(let n=0;n<20000;n++)rect(noise()*600,noise()*848,1,1,noise()<.5?"#fff1":"#00000009");
 }
 c.save();
 if(back){
  c.translate(600,0);c.scale(-1,1);
  c.globalAlpha=.05+(1-page.opacity)*.46;
 }
 c.translate(300,424);c.rotate((noise()-.5)*.006);c.translate(-300,-424);
 rect(42,46,7,50,accent);
 text(61,68,data.title,23,true,accent,309);
 text(61,92,data.issuer,15,true,ink,307);
 text(380,68,page.ref.toUpperCase(),20,true,ink,172);
 text(380,93,data.date,14,false,ink,172);
 rect(42,121,515,1,accent);
 text(42,160,"Destinataire",13,true,accent);
 text(42,190,data.recipient,18,true,ink,495);
 rect(42,238,515,32,accent);
 for(const [x,v] of [[53,"Référence"],[175,"Désignation"],[499,"Qté"]])text(x,259,v,13,true,"#fff");
 for(let i=0;i<10;i++){
  const y=270+i*31;
  if(i%2===0)rect(42,y,515,31,mono?"#efefef":"#edf2f6");
  rect(42,y+30,515,1,"#d4d7da");
  const row=data.rows[i];
  if(row)for(const [j,x,w] of [[0,53,107],[1,175,309],[2,499,47]])text(x,y+21,row[j],13,false,ink,w);
 }
 text(42,626,"Observations",13,true,accent);
 text(358,626,"Date et signature",13,true,accent);
 for(let i=0;i<3;i++)rect(42,659+i*32,282,1,"#b8bdc2");
 c.strokeStyle="#b8bdc2";c.strokeRect(358,640,199,83);
 rect(42,771,515,1,accent);
 text(42,798,data.issuer,12,false,accent,300);
 text(388,798,page.ref,12,false,ink,160);
 c.restore();
 if(back){
  for(const y of [281,563]){
   const fold=c.createLinearGradient(0,y-6,0,y+7);
   for(const [p,col] of [[0,"#0000"],[.43,"#0001"],[.53,"#ffffff65"],[1,"#fff0"]])fold.addColorStop(p,col);
   c.save();c.rotate((noise()-.5)*.018);c.fillStyle=fold;c.fillRect(-10,y-7,630,15);c.restore();
  }
 }
}

// Même rendu dans l'aperçu du copieur et les applications du poste.
// Les destinations revalident l'accès avant d'afficher chaque nouvelle page.
export function scanViewer(root,documentData,allow=()=>true){
 const doc=root.ownerDocument,canvas=doc.createElement("canvas"),bar=doc.createElement("div");
 const label=doc.createElement("span"),stage=doc.createElement("div");
 let page=0,large=false;
 function button(name,action){
  const b=doc.createElement("button");
  b.type="button";b.textContent=name;b.onclick=action;return b;
 }
 const previous=button("Précédente",()=>show(page-1)),next=button("Suivante",()=>show(page+1));
 const zoom=button("Agrandir",()=>{
  large=!large;
  canvas.style.width=large?"max(100%,850px)":"100%";
  zoom.textContent=large?"Ajuster":"Agrandir";
 });
 function show(n){
  if(n<0||n>=documentData.pages.length)return;
  if(!allow(n)){root.textContent="Document indisponible.";return;}
  page=n;
  paintScan(canvas,documentData.pages[n],documentData.settings);
  previous.disabled=!page;next.disabled=page+1===documentData.pages.length;
  label.textContent="Page "+(page+1)+" sur "+documentData.pages.length;
  stage.scrollTop=stage.scrollLeft=0;
 }
 bar.style.cssText="display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;padding:4px";
 stage.style.cssText="overflow:auto;max-height:58vh;max-width:100%;margin:auto;width:min(100%,480px)";
 canvas.style.cssText="display:block;width:100%;height:auto";
 canvas.setAttribute("aria-label","Document numérisé");
 bar.append(previous,label,next,zoom);stage.append(canvas);root.replaceChildren(bar,stage);
 show(0);
}
