// Coordinates are in unscaled canvas units. Epsilon is for floating-point
// arithmetic only; stroke clearance is handled separately.
export const EPS = 1e-6;
export const CLEARANCE = 4;
export const distance = (a,b) => Math.hypot(b[0]-a[0],b[1]-a[1]);
export const center = r => [r.x+r.width/2,r.y+r.height/2];
export const bounds = (a,b) => [Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
export const box = (r,m=0) => [r.x-m,r.y-m,r.x+r.width+m,r.y+r.height+m];
export const overlaps = (a,b,m=0) => a[0]<=b[2]+m&&b[0]<=a[2]+m&&a[1]<=b[3]+m&&b[1]<=a[3]+m;
export const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const delta = (a,b) => [b[0]-a[0],b[1]-a[1]];
const cross = (a,b) => a[0]*b[1]-a[1]*b[0];

export function segment(start,end){
 return {start,end,bounds:bounds(start,end),length:distance(start,end),bridges:[],gaps:[]};
}

export function throughRectangle(s,r){
 if(!overlaps(s.bounds,r))return false;
 let low=0,high=1;
 for(let axis=0;axis<2;axis++){
  const origin=s.start[axis],direction=s.end[axis]-origin;
  if(Math.abs(direction)<EPS){
   if(origin<r[axis]||origin>r[axis+2])return false;
   continue;
  }
  const a=(r[axis]-origin)/direction,b=(r[axis+2]-origin)/direction;
  low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b));
 }
 return low<=high+EPS;
}

export function contact(a,b){
 if(!overlaps(a.bounds,b.bounds,EPS))return null;
 const u=delta(a.start,a.end),v=delta(b.start,b.end),w=delta(a.start,b.start);
 const product=cross(u,v);
 if(Math.abs(product)<EPS){
  if(Math.abs(cross(u,w))>EPS)return null;
  const axis=Math.abs(u[0])>Math.abs(u[1])?0:1;
  const length=Math.min(a.bounds[axis+2],b.bounds[axis+2])-Math.max(a.bounds[axis],b.bounds[axis]);
  if(length < -EPS)return null;
  return {type:length>EPS?"overlap":"touch"};
 }
 const t=cross(w,v)/product,s=cross(w,u)/product;
 if(Math.min(t,s)<-EPS||Math.max(t,s)>1+EPS)return null;
 if(Math.min(t,s)<EPS||Math.max(t,s)>1-EPS)return {type:"touch"};
 return {type:"cross",t,s};
}

export function exitsCard(p,q,r){
 const [x,y]=p,[u,v]=q,[l,t,right,bottom]=box(r);
 if(x<l-EPS||x>right+EPS||y<t-EPS||y>bottom+EPS)return false;
 return (Math.abs(x-l)<EPS&&u<x-EPS)||(Math.abs(x-right)<EPS&&u>x+EPS)||
  (Math.abs(y-t)<EPS&&v<y-EPS)||(Math.abs(y-bottom)<EPS&&v>y+EPS);
}

export function pointLineDistance(p,s){
 const dx=s.end[0]-s.start[0],dy=s.end[1]-s.start[1];
 const t=Math.max(0,Math.min(1,((p[0]-s.start[0])*dx+(p[1]-s.start[1])*dy)/(s.length**2)));
 return distance(p,mix(s.start,s.end,t));
}

export function segmentDistance(a,b){
 if(contact(a,b))return 0;
 return Math.min(pointLineDistance(a.start,b),pointLineDistance(a.end,b),
  pointLineDistance(b.start,a),pointLineDistance(b.end,a));
}

export function bridgePieces(start,control,end){
 const points=Array.from({length:17},(_,i)=>{
  const t=i/16;
  return mix(mix(start,control,t),mix(control,end,t),t);
 });
 return points.slice(1).map((point,i)=>segment(points[i],point));
}
