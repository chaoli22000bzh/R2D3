/* Animation commune des numérisations, indépendante du transport et du DOM. */
export function createScanProgress({duration=3000,now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),onChange=()=>{}}={}){
 if(!Number.isFinite(duration)||duration<=0)throw Error("Durée de numérisation invalide.");
 let state={phase:"idle",percent:0},timer=null,generation=0;
 function publish(phase,percent){state={phase,percent};onChange({...state});}
 function start(complete){
  if(state.phase==="running")return false;
  if(typeof complete!=="function")throw Error("Commande de numérisation requise.");
  const token=++generation,begin=now();
  publish("running",0);
  function tick(){
   if(token!==generation)return;
   timer=null;
   const percent=Math.min(100,Math.max(0,Math.floor((now()-begin)*100/duration)));
   if(percent<100){publish("running",percent);timer=schedule(tick,Math.min(50,duration));return;}
   let result;
   try{result=complete();}catch(e){result={success:false,message:e?.message||"Numérisation impossible."};}
   if(token===generation)publish(result?.success===true?"success":"error",100);
  }
  timer=schedule(tick,Math.min(50,duration));return true;
 }
 function dispose(){generation++;if(timer!==null)cancel(timer);timer=null;state={phase:"idle",percent:0};}
 return {start,dispose,getState:()=>({...state})};
}
export function scanProgressMarkup(){
 return '<div class="mfc-scan-progress" data-scan-progress hidden>'+
 '<svg class="mfc-scan-preview" viewBox="0 0 220 132" role="img" aria-label="Document sur la vitre du scanner">'+
 '<rect x="2" y="2" width="216" height="128" rx="10" class="mfc-scan-frame"/>'+
 '<rect x="12" y="12" width="196" height="108" rx="5" class="mfc-scan-glass"/>'+
 '<g transform="translate(62.58 16)" data-scan-document="">'+
 '<rect x="0" y="0" width="141.42" height="100" rx="0" fill="#fff"/>'+
 '<rect x="9" y="9" width="76" height="4" fill="#526575"/>'+
 '<path d="M9 20H132 M9 26H119 M9 34H54 M9 40H51 M9 46H55 M9 52H48 M9 58H54 M9 64H51 M9 70H54 M106 34H132 M106 40H129 M106 46H132 M106 52H126 M106 58H132 M106 64H128 M106 70H132 M9 79H132 M9 85H126 M9 91H112" stroke="#9ba9b5" stroke-width="1.6"/>'+
 '<rect x="60" y="32" width="40" height="40" fill="#c5e1ee"/>'+
 '<circle cx="90" cy="40" r="4" fill="#e7b84d"/>'+
 '<path d="M60 72V60L72 45L84 60L91 51L100 64V72Z" fill="#648b78"/>'+
 '<path d="M60 72V66L77 57L92 69L100 62V72Z" fill="#376d55"/>'+
 '</g>'+
 '<rect data-scan-light x="13" y="15" width="194" height="4" rx="2" fill="#35ed9a" opacity="0"/>'+
 '</svg><div class="mfc-scan-meter"><div class="mfc-scan-meter-label"><span data-scan-label></span><strong data-scan-percent>0 %</strong></div>'+
 '<progress data-scan-bar max="100" value="0" aria-label="Progression de la numérisation"></progress></div></div>';
}
export function updateScanProgress(root,state){
 const el=root.querySelector("[data-scan-progress]");if(!el)return;
 el.hidden=state.phase==="idle";el.dataset.phase=state.phase;
 el.querySelector("[data-scan-label]").textContent=state.phase==="running"?"Numérisation en cours":state.phase==="success"?"Numérisation terminée":state.phase==="error"?"Numérisation en échec":"";
 el.querySelector("[data-scan-percent]").textContent=state.percent+" %";
 el.querySelector("[data-scan-bar]").value=state.percent;
 const light=el.querySelector("[data-scan-light]");
 light.setAttribute("y",String(15+100*state.percent/100));
 light.setAttribute("opacity",state.phase==="running"?"1":"0");
}
