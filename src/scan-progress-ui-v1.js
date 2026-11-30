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
 '<svg class="mfc-scan-preview" viewBox="28 12 302 216" role="img" aria-label="Document sur la vitre du scanner">'+
 '<rect x="28" y="12" width="302" height="216" rx="9" class="mfc-scan-frame"/>'+
 '<rect x="37" y="21" width="284" height="198" rx="2" class="mfc-scan-glass"/>'+
 '<g transform="translate(123 21)" data-scan-document="">'+
 '<rect width="198" height="140" fill="#ffffff"/>'+
 '<g transform="translate(198 0) rotate(90)" data-scan-content="">'+
 '<rect x="12" y="12" width="78" height="5" fill="#526575"/>'+
 '<path d="M12 28H128 M12 38H119 M12 48H128 M12 58H110 M12 68H128 M12 78H119" stroke="#9ba9b5" stroke-width="2"/>'+
 '<rect x="41" y="89" width="58" height="43" fill="#c5e1ee"/>'+
 '<circle cx="86" cy="100" r="5" fill="#e7b84d"/>'+
 '<path d="M41 132V117L56 100L74 121L85 109L99 124V132Z" fill="#648b78"/>'+
 '<path d="M12 143H128 M12 153H120 M12 163H128 M12 173H128 M12 183H104" stroke="#9ba9b5" stroke-width="2"/>'+
 '</g></g>'+
 '<rect data-scan-light x="317" y="21" width="4" height="198" rx="2" fill="#35ed9a" opacity="0"/>'+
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
 const cycle=state.percent/100;
 // Deux tiers du cycle à l’aller, un tiers au retour.
 const travel=cycle<=2/3?cycle*1.5:(1-cycle)*3;
 light.setAttribute("x",String(317-280*travel));
 light.setAttribute("opacity",state.phase==="running"?"1":"0");
}
