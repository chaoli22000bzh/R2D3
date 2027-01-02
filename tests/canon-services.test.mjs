import test from "node:test";
import assert from "node:assert/strict";
import {validSmtpHost} from "../src/scanner-services.js";
import {lab} from "./canon-lab.mjs";
import {open} from "./canon-fixture.mjs";

test("Services S1 : DNS et IPv4 stricts",()=>{
 for(const value of ["SRV-MAIL","smtp.exemple.test","serveur2","192.168.10.1","0.0.0.0","255.255.255.255","a","a".repeat(63)+".test",("a".repeat(63)+".").repeat(3)+"b".repeat(61)])
  assert.equal(validSmtpHost(value),true,value);
 for(const value of ["bad host/","bad host","bad/host"," bad","bad ","bad\\host","bad:587","https://smtp.test","a@b","smtp_test","?",".test","host..test","-test","a-.fr","256.0.0.1","1.2.3","1.2.3.4.5","01.1.1.1","192.168.0.-1","","a".repeat(64)+".net",("a".repeat(63)+".").repeat(3)+"b".repeat(62)])
  assert.equal(validSmtpHost(value),false,value);
});

test("Services : persistance du serveur, destinations et confidentialité de la trace",t=>{
 const h=lab();
 t.after(()=>h.bank.destroy());
 const read=(bank,type)=>bank.assembly.query({type,targetId:h.mfc.id});
 const smtp={...read(h.bank,"scan.smtp.config").config,host:"smtp.recette.test",username:"login-canary",password:"secret-canary"};
 const paths=["\\\\server\\partage"];
 assert.ok(h.send("scan.smtp.configure",smtp).success);
 assert.ok(h.send("scan.smb.configure",{paths}).success);
 const raw=h.save();
 const resumed=open({...h,raw});
 t.after(()=>resumed.bank.destroy());
 assert.deepEqual(read(resumed.bank,"scan.smtp.config").config,smtp);
 assert.deepEqual(read(resumed.bank,"scan.smb.config").paths,paths);
 const trace=resumed.save().pedagogicalTrace.entries;
 for(const type of ["scan.smtp.configure","scan.smb.configure"])assert.ok(trace.some(e=>e.action===type));
 assert.doesNotMatch(JSON.stringify(trace),/login-canary|secret-canary/);
});
