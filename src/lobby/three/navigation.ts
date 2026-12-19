import {deck as d, radius, sites} from './layout';

export type Point={x:number,z:number};
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z);
export const crates=[[5,.55,2],[6.2,.55,2],[6.2,1.65,2],[5.8,.55,3.2],[-6,.55,-2]];
export const barrels=[[5,0],[6,-1],[4.6,-1.3],[6.2,.26]];
export const facilities=[
  {id:'helm',name:'조타륜',x:0,z:.32,face:[0,-.85]},
  {id:'chart',name:'해도 테이블',x:-2.65,z:2.45,face:[-4.6,2.45]},
  {id:'door',name:'선장실 문',x:0,z:-7.82,face:[0,-8.8]},
  ...(['armory','market','quarters'] as const).map((id,i)=>{
    const [x,,z]=sites[id];
    return {id,name:['무기고','교역소','선원실'][i],x:x-Math.sign(x)*2.45,z,face:[x,z]};
  }),
  {id:'training',name:'훈련장',x:4.2,z:13.2,face:[5.7,13.2]},
  {id:'hatch',name:'지하 해치',x:2.65,z:16,face:[3.5,17.8]},
  {id:'lookout',name:'망원경',x:0,z:d.front-3.95,face:[0,d.front-2.9]}
];
export type Facility=typeof facilities[number];
// Window sills and column bases project 0.34 m beyond the cabin wall.
const sillZ=-8.56;
export function cabinFloorGoal(x:number,z:number,r:number):Point{
  if(Math.abs(x)>=1 && Math.abs(x)<=3.96 && z>=-8.9 && z<sillZ+r)
    return {x,z:sillZ+r+.002};
  return {x,z};
}
const base=d.forecastle-2.8;
const end=d.landing+d.run;
export function elevation(x:number,z:number) {
  if(z<=d.landing) return d.rise;
  if(z>=d.forecastle) {
    const rim=1.7-Math.hypot(x,z-(d.front-2.9));
    return d.bowHeight+Math.min(.26,Math.max(0,.6*rim+.13));
  }
  const hatch=Math.min(1.06-Math.abs(x-sites.hatch[0]),1.21-Math.abs(z-sites.hatch[2]));
  if(hatch>-.1) return Math.min(.22,.7*(hatch+.1));
  const mat=Math.min(1.6-Math.abs(x-sites.training[0]),1.95-Math.abs(z-sites.training[2]));
  if(mat>0) return Math.min(.08,mat);
  if(z<end && Math.abs(Math.abs(x)-d.stairX)<d.stairWidth/2) return (end-z)*d.rise/d.run;
  if(z>base && Math.abs(x)<1.55) return (z-base)*d.bowHeight/2.8;
  return 0;
}

// Rectangle half extents, or a disc when depth is zero.
export const shapes:number[][]=[
  [0,-10.9,3.9,2],[0,-8.73,1.25,.15],
  [0,-.85,.58,.42],[0,-.72,1.11,.109],[-4.6,2.47,1.2,.89],
  [-6.45,5.19,.48,.92],[-5.403,5.04,.35,.35],[-6.74,-2.96,.32,0],
  [6.67,3.53,.34,.69],[5.98,4.25,.31,0],[4.44,3.14,.4,0],
  [-6.65,1,.325,0],...crates.map(([x,,z])=>[x,z,.56,.58]),
  ...barrels.map(([x,z])=>[x,z,.52,0]),
  ...[sites.armory,sites.market,sites.quarters].map(([x,,z])=>[x,z,1.57,1.95]),
  ...[sites.main,sites.fore].map(([x,,z])=>[x,z,.435,0]),
  ...[-1,1].map(s=>[sites.training[0]+.46,sites.training[2]+s,.31,.6]),
  ...[-1,1].map(s=>[s*.48,d.front-2.69,.078,0]),
  [0,d.front-3.34,.062,0],
  [0,d.front-2.9,.22,0],[5.9,5,.55,0],
  [0,d.landing,3.7,.105]
];
for(const sign of [-1,1]){
  shapes.push([sign*2.48,(-8.9+sillZ)/2,1.48,.17],
    [sign*(d.stairX-d.stairWidth/2),d.landing,.175,.175],
    [sign*6.9,d.landing,.6,.1],
    [sign*1.53,base+1.4,.124,1.4],
    [sign*(radius(d.forecastle)+1.55)/2,d.forecastle,(radius(d.forecastle)-1.55)/2,.09]);
  for(const side of [-1,1]) shapes.push([sign*d.stairX+side*d.stairWidth/2,d.landing+d.run/2,.116,d.run/2]);
}

export function free(x:number,z:number,r:number){
  if(z<d.rear+r+.1 || z>d.front-r-.1) return false;
  // Match the one-metre chords of the bow rail and offset along their normals.
  const a=Math.floor(z), width=radius(a), slope=radius(a+1)-width;
  const margin=z<d.taper ? r+.22 : (r+.1)*Math.hypot(1,slope);
  if(Math.abs(x)>width+slope*(z-a)-margin) return false;
  for(const [cx,cz,w,h] of shapes){
    const dx=Math.abs(x-cx),dz=Math.abs(z-cz);
    if(dx>w+r || dz>(h||w)+r) continue;
    if(h ? Math.max(0,dx-w)**2+Math.max(0,dz-h)**2<r*r : dx*dx+dz*dz<(w+r)**2) return false;
  }
  return true;
}
export function clearLine(a:Point,b:Point,r:number){
  const n=Math.max(1,Math.ceil(distance(a,b)/.055));
  for(let i=1;i<=n;i++){
    if(!free(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,r)) return false;
  }
  return true;
}

// Build a reusable 20 cm grid. Never cut across a blocked diagonal corner.
const cols=Math.ceil(d.width*5)+1, rows=(d.front-d.rear)*5+1;
const nodes=Array.from({length:cols*rows},(_,i)=>({x:(i%cols-Math.floor(cols/2))/5,z:d.rear+Math.floor(i/cols)/5}));
let cachedRadius=0;
const valid=new Uint8Array(nodes.length);
export function grid(r:number){
  if(r!==cachedRadius){
    nodes.forEach(({x,z},i)=>valid[i]=Number(free(x,z,r)));
    cachedRadius=r;
  }
  return {nodes,valid};
}
export function route(from:Point,to:Point,r:number):Point[]{
  if(!free(to.x,to.z,r)) return [];
  if(clearLine(from,to,r)) return [to];
  grid(r);
  const parent=new Int32Array(nodes.length).fill(-2);
  const queue:number[]=[];
  nodes.forEach((p,i)=>{
    if(valid[i] && distance(p,from)<.32 && clearLine(from,p,r)){
      queue.push(i);
      parent[i]=-1;
    }
  });
  for(let head=0;head<queue.length;head++){
    const i=queue[head],p=nodes[i];
    if(distance(p,to)<.32 && clearLine(p,to,r)){
      const raw=[to];
      for(let k=i;k>=0;k=parent[k]) raw.push(nodes[k]);
      const path:Point[]=[];
      let anchor=from;
      for(let k=raw.length-1;k>=0;k--){
        while(k>0 && clearLine(anchor,raw[k-1],r)) k--;
        if(!clearLine(anchor,raw[k],r)) return [];
        path.push(anchor=raw[k]);
      }
      return path;
    }
    for(const delta of [1,-1,cols,-cols,cols+1,cols-1,1-cols,-cols-1]){
      const j=i+delta;
      if(!valid[j] || parent[j]!==-2 || distance(p,nodes[j])>.29) continue;
      if(Math.abs(delta)!==1 && Math.abs(delta)!==cols &&
        (!valid[i+Math.sign(delta)*cols] || !valid[j-Math.sign(delta)*cols])) continue;
      if(!free((p.x+nodes[j].x)/2,(p.z+nodes[j].z)/2,r)) continue;
      parent[j]=i;
      queue.push(j);
    }
  }
  return [];
}
