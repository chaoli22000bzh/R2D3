import {profileFor,sizes,validSettings,toWindows} from "./brother-driver.js";
// Configuration Windows locale. Le périphérique et ses files restent dans modules.print.
export const drivers=["Brother HL-L5210DN","Brother HL-L8260CDW","Canon imageRUNNER ADVANCE DX C3826i","Pilote générique PCL 6","Brother MFC-L5700DN series","Brother HL-L6410DN"];
export const empty=()=>({version:1,auto:false,defaultId:null,lastId:null,next:1,ports:[],devices:[]});
const unique=a=>new Set(a).size===a.length;
const name=x=>typeof x==="string"&&x===x.trim()&&x.length>0&&x.length<=100&&!/[\x00-\x1f\x7f]/.test(x);
const key=x=>x.toLowerCase();
const shape=(v,keys)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.split(" ").length&&keys.split(" ").every(k=>Object.hasOwn(v,k));
export function validPort(p){
 return shape(p,"name ip number")&&name(p.name)&&typeof p.ip==="string"&&p.ip.split(".").length===4&&
 p.ip.split(".").every(n=>/^(0|[1-9]\d{0,2})$/.test(n)&&+n<256)&&Number.isInteger(p.number)&&p.number>=1&&p.number<=65535;
}
export function choices(driver,device,format){
 const profile=profileFor(driver);
 if(profile)return {format:Object.keys(sizes),orientation:["Portrait","Paysage"],
  mode:profile.color?["Noir et blanc","Couleur","Auto"]:["Noir et blanc"],
  duplex:format==="A4"?["Recto simple","Recto verso, bord long","Recto verso, bord court"]:["Recto simple"]};
 const color=device?.color&&[drivers[1],drivers[2]].includes(driver);
 const a3=device?.a3&&driver===drivers[2];
 const duplex=device?.duplex&&driver!==drivers[3]&&(format!=="A5"||device.a3);
 return {format:a3?["A4","A3","A5","Lettre"]:["A4","A5","Lettre"],orientation:["Portrait","Paysage"],
 mode:color?["Noir et blanc","Couleur"]:["Noir et blanc"],duplex:duplex?["Recto simple","Recto verso, bord long","Recto verso, bord court"]:["Recto simple"]};
}
function validPreferences(v,opts,driver){
 if(v?.brother!==undefined){
  if(!shape(v,"format orientation mode duplex brother")||!validSettings(v.brother,profileFor(driver)))return false;
  const mapped=toWindows(v.brother);
  return Object.keys(opts).every(k=>mapped[k]===v[k]);
 }
 return shape(v,"format orientation mode duplex")&&Object.keys(opts).every(k=>opts[k].includes(v[k]));
}
function validate(s){
 if(!shape(s,"version auto defaultId lastId next ports devices")||s.version!==1||typeof s.auto!=="boolean"||
 !Array.isArray(s.ports)||!Array.isArray(s.devices)||s.ports.length>128||s.devices.length>64||
 !Number.isSafeInteger(s.next)||s.next<1||!s.ports.every(validPort)||!unique(s.ports.map(p=>key(p.name))))return false;
 const all=choices(drivers[2],{a3:true,color:true,duplex:true});
 return s.devices.every(d=>shape(d,"id name driver port prefs")&&Number.isSafeInteger(d.id)&&d.id>0&&d.id<s.next&&
 name(d.name)&&drivers.includes(d.driver)&&s.ports.some(p=>p.name===d.port)&&validPreferences(d.prefs,profileFor(d.driver)?choices(d.driver,null,d.prefs?.format):all,d.driver))&&
 unique(s.devices.map(d=>key(d.name)))&&unique(s.devices.map(d=>d.id))&&
 [s.defaultId,s.lastId].every(id=>id===null||s.devices.some(d=>d.id===id))&&(!s.auto||s.lastId===null||s.lastId===s.defaultId);
}
export function restorePrinters(raw,registry){
 if(raw===undefined)return {};
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.entries(raw).some(([id,s])=>!/^asset-[0-9]+$/.test(id)||!registry.getAsset(id)||!validate(s)))
 throw Error("Configuration des imprimantes Windows invalide.");
 return structuredClone(raw);
}
const fail=(code,message)=>({success:false,code,message});
const invalid=()=>fail("invalid_printer_config","Vérifiez les noms, l’adresse IPv4, le numéro TCP et le pilote.");
export function editPrinters(before,op,p,probe){
 const s=structuredClone(before),d=s.devices.find(x=>x.id===p.id);
 const port=x=>s.ports.find(t=>t.name===x.port);
 const snapshot=x=>x?{...x,endpoint:port(x)}:null;
 const previous=structuredClone(snapshot(d));
 let current=d;
 const prior={auto:s.auto,defaultId:s.defaultId};
 switch(op){
 case "install":{
  if(!validPort(p.endpoint)||!name(p.name)||!drivers.includes(p.driver))return invalid();
  const match=s.ports.find(t=>key(t.name)===key(p.endpoint.name));
  if(match&&(match.ip!==p.endpoint.ip||match.number!==p.endpoint.number))return fail("port_conflict","Ce nom de port correspond à une autre configuration.");
  if(s.devices.some(x=>key(x.name)===key(p.name)))return fail("duplicate_printer","Ce nom d’imprimante existe déjà.");
  if(!match)s.ports.push(p.endpoint);
  current={id:s.next++,name:p.name,driver:p.driver,port:(match??p.endpoint).name,prefs:{format:"A4",mode:"Noir et blanc",orientation:"Portrait",duplex:"Recto simple"}};
  s.devices.push(current);
  if(s.devices.length===1)s.defaultId=current.id;
  break;
 }
 case "automatic":
  if(typeof p.enabled!=="boolean")return invalid();
  s.auto=p.enabled;if(s.auto&&s.lastId!==null)s.defaultId=s.lastId;
  break;
 case "default":
  if(!d||s.auto)return invalid();
  s.defaultId=d.id;break;
 case "remove":
  if(!d)return invalid();
  s.devices.splice(s.devices.indexOf(d),1);
  if(s.lastId===d.id)s.lastId=null;
  if(s.defaultId===d.id)s.defaultId=null;
  current=null;break;
 case "properties":{
  if(!d||!Array.isArray(p.ports)||!p.ports.every(validPort)||!drivers.includes(p.driver))return invalid();
  if(s.devices.some(x=>!p.ports.some(t=>t.name===x.port)))return fail("port_in_use","Ce port est encore utilisé.");
  s.ports=p.ports;d.driver=p.driver;d.port=p.port;
  if(!port(d))return invalid();
  if(previous.driver!==d.driver)delete d.prefs.brother;
  const target=probe(port(d)).device;
  if(target||previous.driver!==d.driver||previous.port!==d.port){
  for(const k of ["format","orientation","mode","duplex"]){
   const options=choices(d.driver,target,d.prefs.format)[k];
   if(!options.includes(d.prefs[k]))d.prefs[k]=options[0];
  }
  }
  break;
 }
 case "preferences":
  if(!d||!validPreferences(p.prefs,choices(d.driver,probe(port(d)).device,p.prefs?.format),d.driver))return invalid();
  d.prefs=structuredClone(p.prefs);break;
 default:return invalid();
 }
 if(!validate(s))return invalid();
 const next=snapshot(current);
 const diff=(a,b)=>a.filter(t=>!b.some(u=>u.name===t.name&&u.ip===t.ip&&u.number===t.number));
 const beforePorts=diff(before.ports,s.ports),afterPorts=diff(s.ports,before.ports);
 const changed=beforePorts.length+afterPorts.length>0||JSON.stringify(previous)!==JSON.stringify(next)||prior.auto!==s.auto||prior.defaultId!==s.defaultId;
 const detail033={operation:op,changed,before:{...prior,installation:previous,ports:beforePorts},
 after:{auto:s.auto,defaultId:s.defaultId,installation:next,ports:afterPorts}};
 if(op==="properties")detail033.affectedIds=s.devices.filter(x=>afterPorts.some(t=>t.name===x.port)).map(x=>x.id);
 if(next)detail033.identification=probe(next.endpoint);
 return {success:true,code:changed?"printer_saved":"printer_unchanged",changed,state:s,detail033};
}
