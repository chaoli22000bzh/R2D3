/* Raccordement CloudCore au réseau simulé et à une session personnelle MFC. */
export function createCloudNetworkObserver({networkEngine,targetId}={}){
 if(!networkEngine?.query||!targetId)throw Error("Dépendances réseau Cloud requises.");
 return ({sourceId,url})=>{
  let hostname;try{hostname=new URL(url).hostname;}catch{return {status:"unknown",code:"dns_failed"};}
  const ping=networkEngine.query({type:"network.ping",sourceId,targetId});
  if(ping.status!=="ok"||!ping.success)return {status:ping.status==="ok"?"unreachable":"unknown",code:"network_unreachable"};
  const dns=networkEngine.query({type:"dns.resolve",sourceId,name:hostname,recordType:"A"});
  const target=networkEngine.getSnapshot?.().objectsById?.[targetId]?.config?.ipv4?.address;
  if(dns.status!=="ok"||!dns.found||!target||dns.address!==target)return {status:"unreachable",code:"dns_failed"};
  const service=networkEngine.query({type:"network.applicationReachability",sourceId,targetId,service:"https"});
  return {status:["reachable","unreachable"].includes(service.status)?service.status:"unknown",code:"https"};
 };
}
export function createCloudScanClient({cloudEngine,sourceId}={}){
 if(!cloudEngine?.authenticate||!sourceId)throw Error("Dépendances Cloud requises.");
 let session=null;
 const missing=()=>({success:false,code:"session_invalid",message:"Connexion utilisateur requise."});
 function disconnect(){if(session)cloudEngine.disconnect({sessionId:session.sessionId});session=null;return {success:true};}
 function authenticate({url,login,password}={}){
  disconnect();const r=cloudEngine.authenticate({url,login,password,sourceId});
  if(r.success)session={sessionId:r.sessionId,identity:{...r.identity}};
  return r.success?{success:true,identity:{...r.identity},code:r.code,message:r.message}:r;
 }
 function listFolders(){return session?cloudEngine.listFolders({sessionId:session.sessionId}):missing();}
 function listFiles(folderId){return session?cloudEngine.listFiles({sessionId:session.sessionId,folderId}):missing();}
 function deposit(config,file){return session?cloudEngine.deposit({sessionId:session.sessionId,folderId:config?.folderId,file}):missing();}
 return {authenticate,disconnect,listFolders,listFiles,deposit,getIdentity:()=>session?{...session.identity}:null};
}
