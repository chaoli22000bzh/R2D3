/* Géométrie historique reprise de radio-coverage-demo/main.js au SHA ac6d5b0412720c16a82c495384acadd8da813734.
 * Aucun calcul de propagation nouveau. Le niveau z reste exprimé en mètres. */
const line=(x1,y1,x2,y2,material)=>({x1,y1,x2,y2,material});
function splitHorizontal(y,start,end,openings,material){
 const segments=[];let x=start;
 for(const [left,right] of openings){
  if(left>x)segments.push(line(x,y,left,y,material));x=right;
 }
 if(x<end)segments.push(line(x,y,end,y,material));
 return segments;
}
export const officeDoors=[13.5,28.5,43.5,58.5];
const openings=officeDoors.map(x=>[x-1.05,x+1.05]);
const officeWalls=[
 ...splitHorizontal(17,6,66,openings,"light"),
 ...splitHorizontal(25,6,66,openings,"light"),
 ...[21,36,51].flatMap(x=>[line(x,6,x,17,"light"),line(x,25,x,36,"light")]),
 line(6,6,66,6,"solid"),line(6,6,6,36,"solid"),line(66,6,66,36,"solid"),
 ...splitHorizontal(36,6,66,[[34,38]],"solid")
];
export const RADIO_PLANS_V29={
 offices:{label:"Bureaux sur 3 niveaux",width:72,height:42,levels:3,step:0.5,
  walls:officeWalls,
  areas:[
   {x:0,y:0,width:72,height:42,type:"outdoor"},
   {x:6,y:6,width:60,height:30,type:"building",label:"BUREAUX"},
   {x:6,y:17,width:60,height:8,type:"corridor",label:"COULOIR CENTRAL"},
   {x:6,y:36,width:60,height:6,type:"parking",label:"PARKING EXTÉRIEUR"}
  ],
  positions:[{x:12,y:12,z:0},{x:15,y:13,z:0},{x:14,y:12,z:3}]},
 workshop:{label:"Atelier et parking",width:120,height:65,levels:1,step:0.75,
  walls:[line(0,8,120,8,"metal"),line(0,45,120,45,"metal"),line(20,8,20,45,"solid")],
  areas:[
   {x:0,y:0,width:120,height:8,type:"outdoor",label:"ACCÈS EXTÉRIEUR"},
   {x:0,y:8,width:120,height:37,type:"building",label:"ATELIER"},
   {x:0,y:45,width:120,height:20,type:"parking",label:"PARKING"},
   {x:0,y:8,width:20,height:37,type:"officeWing",label:"BUREAUX"}
  ],
  positions:[{x:12,y:18,z:0},{x:18,y:20,z:0},{x:24,y:18,z:0}]}
};

export function radioSite(planId){
 const plan=RADIO_PLANS_V29[planId];
 if(!plan)throw Error("Plan radio inconnu.");
 return {floorHeight:3,walls:plan.walls.map(w=>({...w,zMin:0,zMax:plan.levels*3}))};
}
