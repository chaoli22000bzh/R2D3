import test from "node:test";
import assert from "node:assert/strict";
import {parseSmbUnc,createSmbScanClient} from "../src/smb-scan-client-v1.js";
test("UNC : deux antislash initiaux, nom ou IPv4, partage obligatoire",()=>{
 assert.deepEqual(parseSmbUnc(String.raw`\\SRV-FICHIERS\Scans`),{server:"SRV-FICHIERS",share:"Scans"});
 assert.deepEqual(parseSmbUnc(String.raw`\\192.168.10.40\Scans`),{server:"192.168.10.40",share:"Scans"});
 for(const p of ["",String.raw`\srv\Scans`,"S:","//srv/Scans",String.raw`\\srv`,String.raw`\\srv\Scans\autre`])assert.equal(parseSmbUnc(p),null,p);
});
test("Configuration SMB : contrôle d'écriture via Identity Access sans dépôt",()=>{
 let queries=[];const engine={command(){throw Error("Aucun dépôt");},query(q){queries.push(q);return q.type==="share.list"?{success:true,data:{items:[{id:"s1",name:"Scans"}]}}:{success:true,code:"access_granted"};}};
 const client=createSmbScanClient({engine,sourceMachineId:"mfc1",resolveServer:n=>n==="srv"?"server1":null,resolveCredential:({login,password})=>login==="scanner"&&password==="secret"?{accountId:"a1",credentialRevision:0}:null});
 const config={path:String.raw`\\srv\Scans`,login:"scanner",password:"secret"};
 assert.equal(client.test(config).success,true);assert.deepEqual(queries.at(-1),{type:"smb.clientEvaluateAccess",sourceMachineId:"mfc1",shareId:"s1",credentialAccountId:"a1",credentialRevision:0,operation:"write"});
 assert.equal(client.test({...config,password:"bad"}).code,"credential_rejected");
 assert.equal(client.test({...config,path:"S:"}).code,"invalid_unc");
});

test("Dépôt SMB : commande unique, aucune copie locale",()=>{let sent;const engine={query(){return {success:true,data:{items:[{id:"s1",name:"Scans"}]}};},command(c){sent=c;return {success:true,code:"smb_file_created"};}};const client=createSmbScanClient({engine,sourceMachineId:"mfc1",resolveServer:()=>"srv1",resolveCredential:()=>({accountId:"a1",credentialRevision:0})});assert.equal(client.deposit({path:"\\\\srv\\Scans",login:"a",password:"fictif"},"scan001.pdf").success,true);assert.equal(sent.type,"smb.clientFileCreate");assert.equal(sent.params.name,"scan001.pdf");assert.equal(sent.params.shareId,"s1");assert.equal("password" in sent.params,false);});

test("Connexion individuelle : secret transitoire, dépôt après connexion seulement",()=>{let calls=0;const engine={query(q){return q.type==="share.list"?{success:true,data:{items:[{id:"s1",name:"Scans"}]}}:{success:q.credentialAccountId==="a1",code:q.credentialAccountId==="a1"?"access_granted":"ntfs_insufficient_permission"};},command(c){calls++;assert.equal(c.params.credentialAccountId,"a1");assert.equal("password" in c.params,false);return {success:true,code:"smb_file_created"};}};const client=createSmbScanClient({engine,sourceMachineId:"mfc1",resolveServer:()=>"srv1",resolveCredential:({login,password})=>password==="fictif"?{accountId:login==="jmartin"?"a1":"a2",credentialRevision:0}:null});const path="\\\\srv\\Scans";assert.equal(client.depositAuthenticated({path},"scan.pdf").success,false);assert.equal(client.authenticate({login:"pdupont",password:"fictif"},path).success,false);assert.equal(client.authenticate({login:"jmartin",password:"fictif"},path).success,true);assert.equal(client.depositAuthenticated({path},"scan.pdf").success,true);client.disconnect();assert.equal(client.depositAuthenticated({path},"scan.pdf").success,false);assert.equal(calls,1);});
