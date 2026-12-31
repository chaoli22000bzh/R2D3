/* StorageCore V1: espaces fictifs et lecteurs, sans gestion physique ni RAID.
 * Les partages SMB seront fournis par un adaptateur Identity Access, pas copiés ici.
 */
const copy=v=>JSON.parse(JSON.stringify(v));
const ok=(code,data={})=>({success:true,code,...data});
const fail=code=>({success:false,code});
const id=v=>typeof v==="string"&&v.trim()===v&&v.length>0;
const name=v=>id(v)&&v.length<=120&&v!=="."&&v!==".."&&!/[\\/\x00-\x1f\x7f]/.test(v);
const letter=v=>typeof v==="string"&&/^[A-Z]:$/.test(v);
export function createStorageCore({spaces=[],mounts=[],saved,checkPort=()=>false}={}){
 const state=copy(saved===undefined?{version:1,spaces,mounts}:saved);
 if(state.version!==1||!Array.isArray(state.spaces)||!Array.isArray(state.mounts))throw Error("Etat StorageCore invalide");
 const unique=a=>new Set(a).size===a.length;
 const validFiles=files=>Array.isArray(files)&&files.every(name)&&unique(files.map(x=>x.toLowerCase()));
 if(state.spaces.some(s=>!s||!id(s.id)||!name(s.name)||!["local","usb"].includes(s.type)||!validFiles(s.files))||!unique(state.spaces.map(s=>s.id)))throw Error("Espaces invalides");
 const find=k=>state.spaces.find(s=>s.id===k);
 if(state.mounts.some(m=>!m||!find(m.spaceId)||!id(m.assetId)||!letter(m.letter)||(find(m.spaceId).type==="usb"?!id(m.portId):m.portId!==null))||
 !unique(state.mounts.map(m=>m.spaceId))||!unique(state.mounts.map(m=>JSON.stringify([m.assetId,m.letter])))||!unique(state.mounts.filter(m=>m.portId!==null).map(m=>JSON.stringify([m.assetId,m.portId]))))throw Error("Lecteurs invalides");
 const available=m=>m.portId===null||checkPort(m.assetId,m.portId)===true;
 function mountUsb({spaceId,assetId,portId,letter:drive}={}){
  if(find(spaceId)?.type!=="usb"||!id(assetId)||!id(portId)||!letter(drive))return fail("invalid_mount");
  if(state.mounts.some(m=>m.spaceId===spaceId))return fail("already_mounted");
  if(state.mounts.some(m=>m.assetId===assetId&&m.letter===drive))return fail("letter_conflict");
  if(state.mounts.some(m=>m.assetId===assetId&&m.portId===portId)||checkPort(assetId,portId)!==true)return fail("port_unavailable");
  state.mounts.push({spaceId,assetId,portId,letter:drive});return ok("mounted");
 }
 function removeUsb({spaceId,assetId}={}){
  const i=state.mounts.findIndex(m=>m.spaceId===spaceId&&m.assetId===assetId&&find(m.spaceId).type==="usb");
  if(i<0)return fail("not_mounted");
  state.mounts.splice(i,1);return ok("removed");
 }
 function listReaders(assetId){
  return state.mounts.filter(m=>m.assetId===assetId).map(m=>({letter:m.letter,spaceId:m.spaceId,name:find(m.spaceId).name,type:find(m.spaceId).type,available:available(m)})).sort((a,b)=>a.letter.localeCompare(b.letter));
 }
 function access(assetId,drive){
  const m=state.mounts.find(m=>m.assetId===assetId&&m.letter===drive);
  return m&&available(m)?find(m.spaceId):null;
 }
 function listFiles({assetId,letter:drive}={}){
  const s=access(assetId,drive);return s?ok("files",{files:copy(s.files)}):fail("reader_unavailable");
 }
 function writeFile({assetId,letter:drive,file}={}){
  const s=access(assetId,drive);if(!s)return fail("reader_unavailable");
  if(!name(file))return fail("invalid_file");
  if(s.files.some(x=>x.toLowerCase()===file.toLowerCase()))return fail("file_exists");
  s.files.push(file);return ok("written");
 }
 return {mountUsb,removeUsb,listReaders,listFiles,writeFile,exportState:()=>copy(state)};
}
