import * as T from 'three';
import {heraldry,makeOrnaments} from './ornaments';

export function shipPrints(){
  makeOrnaments();
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d')!;
  let seed=84;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function line(path:string,color:string,width=2){
    c.lineWidth=width;c.strokeStyle=color;c.stroke(new Path2D(path));
  }
  function speckle(w:number,h:number,n:number){
    for(let i=0;i<n;i++){
      c.fillStyle=rnd()<.5?'#57271925':'#ffefae40';
      c.fillRect(rnd()*w,rnd()*h,rnd()*5+1,1+rnd()*2);
    }
  }
  // The sail and ensign share the carved stern rose.
  for(const flag of [false,true]){
    c.save();c.translate(flag?512:0,0);
    c.fillStyle=flag?'#2d1b2d':'#f3e2bf';c.fillRect(0,0,512,512);
    if(flag){
      c.fillStyle='#8c102a';c.fill(new Path2D('M0 0H512L260 255 512 512H0L154 255Z'));
      line('M0 24H461L227 256 461 488H0','#f1bb55',9);
      c.fillStyle='#251827';c.beginPath();c.arc(223,256,165,0,Math.PI*2);c.fill();
      c.strokeStyle='#e09c43';c.lineWidth=8;c.stroke();
      c.drawImage(heraldry,0,256,256,256,92,122,262,262);
    }else{
      c.fillStyle='#9f1b37';
      for(const x of [9,482])c.fillRect(x,0,21,512);
      for(const y of [12,481])c.fillRect(0,y,512,19);
      c.fillStyle='#67152a';c.beginPath();c.arc(256,246,103,0,Math.PI*2);c.fill();
      c.drawImage(heraldry,0,0,512,256,22,123,468,238);
      line('M146 343Q256 420 366 343M155 362Q256 425 357 362','#a4273a',4);
      for(const x of [50,462])line('M'+x+' 0v512','#ae793c',3);
    }
    for(let i=0;i<10;i++){
      const x=i*51;
      const tint=c.createLinearGradient(x,0,x+52,0);
      tint.addColorStop(0,'#50251244');tint.addColorStop(.27,'#ffffff11');tint.addColorStop(1,'#53192315');
      c.fillStyle=tint;c.fillRect(x,0,52,512);
      c.setLineDash([4,4]);line('M'+(x+3)+' 0v512','#713b395e',1.5);c.setLineDash([]);
    }
    for(let i=0;i<230;i++){
      c.fillStyle=flag?'#df934b79':'#9c612955';
      c.fillRect(rnd()*512,rnd()<.5?0:495,1+rnd()*3,rnd()*18);
    }
    speckle(512,512,12000);c.restore();
  }
  // Ink coastlines, shoals and rhumb lines. Reuse the chart geography on the globe.
  for(const globe of [false,true]){
    c.save();c.translate(globe?512:0,512);
    c.beginPath();c.rect(0,0,512,512);c.clip();
    c.fillStyle=globe?'#24677a':'#edd094';c.fillRect(0,0,512,512);
    c.strokeStyle=globe?'#edd19597':'#65412257';c.lineWidth=1;
    for(let i=0;i<16;i++){
      c.beginPath();c.moveTo(i*32,0);c.lineTo(i*32,512);c.moveTo(0,i*32);c.lineTo(512,i*32);c.stroke();
    }
    let state=seed;
    seed=379;
    for(const [x,y,rx,ry] of [[35,66,108,155],[222,195,72,47],[417,34,88,70],[459,378,83,138],[69,467,115,51],[303,305,28,22],[337,190,18,32],[130,314,37,20],[228,456,32,11]]){
      c.beginPath();
      for(let j=0;j<96;j++){
        const t=j*Math.PI/48,r=.84+.17*Math.sin(5*t)+.11*Math.sin(11*t)+rnd()*.16;
        c.lineTo(x+Math.cos(t)*rx*r,y+Math.sin(t)*ry*r);
      }
      c.closePath();
      c.lineWidth=11;c.strokeStyle=globe?'#a4b897':'#5995949c';c.stroke();
      c.fillStyle=globe?'#dbac64':'#b8ad6a';c.fill();
      c.strokeStyle='#6c4224';c.lineWidth=2;c.stroke();
      for(let j=0;j<12;j++){
        const a=x+(rnd()-.5)*rx,b=y+(rnd()-.5)*ry;
        line('M'+a+' '+b+'l5 -9 6 9','#795334',1.5);
      }
    }
    seed=state;
    if(!globe){
      for(const r of [9,15]){c.strokeStyle='#7c4226';c.strokeRect(r,r,512-2*r,512-2*r)}
      c.setLineDash([10,6]);line('M105 154Q110 261 206 286T291 401Q390 361 368 219T422 117','#aa2224',4);
      c.setLineDash([]);line('M411 103l24 24m-24 0 24 -24','#9e2129',6);
      for(let j=0;j<16;j++){
        const t=j*Math.PI/8;
        line('M394 398 l'+(720*Math.cos(t))+' '+(720*Math.sin(t)),'#87501e63',1);
      }
    }
    speckle(512,512,13500);c.restore();
  }
  c.save();c.translate(906,910);
  for(const r of [46,53]){c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.strokeStyle='#472629';c.stroke()}
  for(let i=0;i<8;i++){
    c.rotate(Math.PI/4);const h=i%2?67:41;
    c.fillStyle=i%2?'#6a1726':'#292836';
    c.fill(new Path2D('M-8 0L0 -'+h+' 8 0Z'));
    c.fillStyle='#ffebaa';c.fill(new Path2D('M0 0L0 -'+h+' 7 0Z'));
  }
  c.restore();
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  const paint=new T.MeshStandardMaterial({map:texture,roughness:.93,side:T.DoubleSide});
  function uv(geo:T.BufferGeometry,id:'flag'|'canvas'|'chart'|'globe'|'dial'){
    const attr=geo.attributes.uv;
    const x=id==='flag'||id==='globe'?512:0,y=id==='canvas'||id==='flag'?512:0;
    for(let i=0;i<attr.count;i++){
      const u=attr.getX(i),v=attr.getY(i);
      attr.setXY(i, (id==='dial'?837+138*u:x+2+508*u)/1024,(id==='dial'?45+138*v:y+2+508*v)/1024);
    }
    return geo;
  }
  return {paint,uv};
}
