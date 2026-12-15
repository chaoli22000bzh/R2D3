// V30 M02 - garde de recette réutilisable, pas un composant du produit.
// Un contexte neuf couvre les requêtes des pages, iframes et popups.
import assert from "node:assert/strict";

export function isLabURL(value) {
 const u=new URL(value);
 let path=u.pathname;
 try { path=decodeURIComponent(path); } catch { /* URL mal encodée : origine vérifiée aussi */ }
 return /(?:^|[./_-])c2[-_]?lab(?:$|[./_-])/i.test(u.hostname+path);
}

export async function newNoLabContext(browser,{allowedOrigins,...options}={}) {
 assert.ok(Array.isArray(allowedOrigins)&&allowedOrigins.length,"Origines autorisées explicites requises");
 const allowed=new Set(allowedOrigins.map(url=>new URL(url).origin));
 const context=await browser.newContext({...options,serviceWorkers:"block",ignoreHTTPSErrors:false});
 const attempts=[],requests=[],errors=[],seen=new WeakMap();
 const forbidden=url=>{
  const u=new URL(url);
  if(isLabURL(url))return true;
  if(u.protocol==="ws:")u.protocol="http:";
  if(u.protocol==="wss:")u.protocol="https:";
  return /^https?:$/.test(u.protocol)&&!allowed.has(u.origin);
 };
 const observe=request=>{
  if(seen.has(request))return seen.get(request);
  const url=request.url();
  requests.push(url);
  const entry=forbidden(url)?{url,type:request.resourceType(),blocked:false}:null;
  if(entry)attempts.push(entry);
  seen.set(request,entry);
  return entry;
 };
 context.on("request",observe);
 context.on("page",page=>page.on("pageerror",error=>errors.push(error.message)));
 try {
  await context.route("**/*",async route=>{
   const entry=observe(route.request());
   if(entry){entry.blocked=true;await route.abort("blockedbyclient");}
   else await route.continue();
  });
  await context.routeWebSocket("**/*",socket=>{
   const url=socket.url();
   requests.push(url);
   if(forbidden(url)){attempts.push({url,type:"websocket",blocked:true});socket.close();}
   else socket.connectToServer();
  });
 }catch(error){await context.close();throw error;}
 return {context,attempts,requests,errors,
  assertClean(){assert.deepEqual(attempts,[],"Tentatives réseau interdites");assert.deepEqual(errors,[],"Erreurs JavaScript");}
 };
}
