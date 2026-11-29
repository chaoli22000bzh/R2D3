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
 '<g transform="translate(25 16) rotate(6)">'+
 '<rect x="0" y="0" width="66" height="93.34" rx="1" fill="#fff"/>'+
 '<rect x="8" y="10" width="34" height="4" fill="#8293a1"/>'+
 '<path d="M8 22H58 M8 30H58 M8 38H50 M8 46H58 M8 54H54 M8 62H58 M8 70H48 M8 78H58" stroke="#b0bbc4" stroke-width="2"/>'+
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
