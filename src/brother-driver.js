// Catalogue et règles partagés entre les deux contextes du pilote Brother.
const profiles=[
 {id:'HL-L8260CDW',color:true,quality:['Normal (600 ppp)','Fin (Classe 2400 ppp)'],types:['Papier ordinaire','Papier fin','Papier épais','Papier plus épais','Papier de qualité supérieure','Enveloppes','Env. épaisses','Env. fines','Papier recyclé','Étiquette','Papier glacé'],duplex:['Papier ordinaire','Papier fin','Papier recyclé','Papier glacé'],secure:true},
 {id:'HL-L5210DN',color:false,quality:['300 ppp','600 ppp','1200 ppp'],types:['Papier ordinaire','Papier fin','Papier épais','Papier plus épais','Papier de qualité supérieure','Enveloppes','Env. épaisses','Env. fines','Papier recyclé','Étiquette'],duplex:['Papier ordinaire','Papier fin','Papier recyclé'],secure:true}
];
const sizes={'A4':[210,297],'A5':[148,210],'A6':[105,148],'Lettre':[216,279],'Legal':[216,356],'B5 (JIS)':[182,257],'B6 (JIS)':[128,182],'Executive':[184,267],'Folio':[216,330],'Enveloppe DL':[110,220],'Enveloppe C5':[162,229]};
const defaults=p=>({paper:'A4',orientation:'Portrait',copies:1,collate:false,media:p.types[0],quality:p.quality[1],mode:p.color?'Auto':'Mono',content:p.color?'Document (mixte)':'Graphiques',multi:'Normale',order:'À droite puis en bas',border:'Aucune',duplex:'Aucun',edge:0,offset:0,first:'Sélection automatique',other:'Comme la première page',scale:'off',pct:100,fit:'A4',reverse:false,save:false,secure:false});
const sameSource='Comme la première page',mu='Bac MU';
const envType=t=>t.startsWith('Env');
const envSize=t=>t.startsWith('Enveloppe ');
const stock=['Papier ordinaire','Papier fin','Papier recyclé'];
const trayFormats=['A4','A5','A6','Lettre','Legal','Folio','Executive'];
for(const p of profiles){
 p.bac1=p.color?{formats:trayFormats,media:stock}:{formats:[...trayFormats,'B5 (JIS)'],media:[...stock,'Papier épais']};
}
const sources=(d,p)=>p.bac1.formats.includes(d.paper)&&(d.scale!=='fit'||p.bac1.formats.includes(d.fit))&&p.bac1.media.includes(d.media)?['Sélection automatique','Bac1',mu]:[mu];
const automatic=(d,p)=>d.paper==='A4'&&p.duplex.includes(d.media);
function reconcile(d,p,field=''){
 if(!Object.hasOwn(sizes,d.paper))d.paper='A4';
 if(!p.types.includes(d.media))d.media=p.types[0];
 if(field==='media'){
  if(envType(d.media)&&!envSize(d.paper))d.paper='Enveloppe DL';
  if(!envType(d.media)&&envSize(d.paper))d.paper='A4';
 }else if(envSize(d.paper)!==envType(d.media))d.media=envSize(d.paper)?'Enveloppes':p.types[0];
 if(!Object.hasOwn(sizes,d.fit)||envSize(d.paper)||envSize(d.fit))d.fit=d.paper;
 const pool=sources(d,p);
 if(!pool.includes(d.first))d.first=pool[0];
 if(d.other!==sameSource&&!pool.includes(d.other))d.other=mu;
 if(!automatic(d,p)||d.duplex==='Aucun'){
  d.duplex='Aucun';d.edge=0;d.offset=0;
 }
 if(!p.color)d.mode='Mono';
 else if(!['Auto','Couleur','Mono'].includes(d.mode))d.mode='Auto';
 if(d.scale==='fit'&&d.fit!=='A4'){d.duplex='Aucun';d.edge=0;d.offset=0}
 return d
}
function preferences(d,p){
 const clean=defaults(p);
 for(const k of Object.keys(clean))if(typeof d?.[k]===typeof clean[k])clean[k]=d[k];
 return reconcile(clean,p)
}

export {profiles,sizes,defaults,sources,automatic,reconcile,preferences,envSize,sameSource};
export const profileFor=driver=>profiles.find(p=>'Brother '+p.id===driver);
export const modeCode=mode=>mode==='Auto'?'auto':mode==='Couleur'?'color':'mono';
export const duplexName=d=>d.duplex==='Aucun'?'Recto simple':d.edge<2?'Recto verso, bord long':'Recto verso, bord court';
export function fromWindows(device){
 const p=profileFor(device.driver),v=device.prefs;
 return preferences(v.brother??{paper:v.format,orientation:v.orientation,
  mode:v.mode==='Noir et blanc'?'Mono':v.mode,duplex:v.duplex==='Recto simple'?'Aucun':'Recto verso',
  edge:v.duplex.endsWith('court')?2:0},p);
}
export function toWindows(brother){
 return {mode:brother.mode==='Mono'?'Noir et blanc':brother.mode,format:brother.paper,
  orientation:brother.orientation,duplex:duplexName(brother),brother:structuredClone(brother)};
}
export function validSettings(d,p){
 if(!p||!d||typeof d!=='object'||Array.isArray(d))return false;
 const clean=preferences(d,p);
 if(Object.keys(d).length!==Object.keys(clean).length||!Object.keys(clean).every(k=>clean[k]===d[k]))return false;
 const allowed={orientation:['Portrait','Paysage'],quality:p.quality,
  content:p.color?['Document (mixte)','Photo','Graphiques','Personnalisé']:['Graphiques','Texte','Manuel'],
  multi:['Normale','2 en 1','4 en 1','9 en 1','16 en 1'],
  order:['À droite puis en bas','En bas puis à droite','À gauche puis en bas','En bas puis à gauche'],
  border:['Aucune','Ligne continue','Ligne pointillée'],scale:['off','free','fit'],
  duplex:['Aucun','Recto verso','Recto verso (manuel)','Livret','Livret (manuel)']};
 return Object.entries(allowed).every(([k,v])=>v.includes(d[k]))&&
  [[d.copies,1,999],[d.pct,25,400],[d.edge,0,3],[d.offset,0,30]].every(([v,a,b])=>Number.isInteger(v)&&v>=a&&v<=b);
}
