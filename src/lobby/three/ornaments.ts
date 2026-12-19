import * as T from 'three';

// One cutout sheet for the ship's heraldry, brocade and leaded glass.
export function makeOrnaments(){
  if(shared) return shared;
  shared=drawOrnaments();
  return shared;
}
let shared:ReturnType<typeof drawOrnaments>;
export let heraldry:HTMLCanvasElement;
function drawOrnaments(){
  const sheet=document.createElement('canvas');
  sheet.width=1024;sheet.height=512;
  const c=sheet.getContext('2d')!;
  const gold=c.createLinearGradient(0,-120,0,120);
  gold.addColorStop(0,'#ffda7b');gold.addColorStop(1,'#ad5920');
  function fill(path:string,color:string|CanvasGradient,edge='#491b16',width=2){
    const p=new Path2D(path);
    c.fillStyle=color;c.fill(p);c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);
  }
  function rose(x:number,y:number,r:number,gilded=false){
    c.save();c.translate(x,y);c.scale(r/100,r/100);
    for(const [size,n] of [[1,8],[.73,7],[.49,6],[.32,5],[.18,4]]){
      c.rotate(.6);
      for(let i=0;i<n;i++){
        c.rotate(Math.PI*2/n);
        c.save();c.scale(size,size);
        const g=c.createLinearGradient(0,-95,0,-35);
        g.addColorStop(0,gilded?'#fff1ab':'#ff6671');
        g.addColorStop(.25,gilded?'#f6c35a':'#d31e38');
        g.addColorStop(1,gilded?'#bc7226':'#570b24');
        fill('M-47 -59 Q-48 -94 -13 -96 Q21 -110 49 -71 Q35 -29 -27 -28 Z',g,'#490d20',4);
        fill('M-41 -75 Q-15 -112 28 -86 Q-8 -95 -41 -75',gilded?'#fff2b8':'#ff8991','#722034',1);
        c.restore();
      }
    }
    c.restore();
  }
  c.save();c.translate(256,128);
  for(const s of [-1,1]){
    c.save();c.scale(s,1);
    fill('M30 71 C150 128 151 -32 233 -5 C169 -51 155 125 30 71',gold);
    fill('M92 78 C181 95 192 17 236 47 C213 5 159 86 92 78',gold);
    fill('M95 75 Q174 74 145 -27 Q193 54 95 75',gold);
    for(const [x,y,a] of [[97,58,-.6],[120,34,.3],[157,79,1.9],[180,38,.6],[208,59,2.2],[150,4,-.6],[112,90,2.6],[205,3,1.2]]){
      c.save();c.translate(x,y);c.rotate(a);
      fill('M0 0 Q-22 -24 0 -48 Q22 -28 0 0','#f2b957');
      fill('M0 -4 L0 -44 Q18 -24 0 -4','#ae5622');
      c.restore();
    }
    c.restore();
  }
  c.restore();
  rose(256,128,99);
  rose(128,384,112,true);
  // Pointed crimson banner with woven stripes, double gold edging and fringe.
  c.save();c.translate(512,0);
  const fabric=c.createLinearGradient(0,0,256,0);
  ['#470e26','#9e1836','#63112b','#b71e38','#770f2d','#a82738','#440f28'].forEach((v,i)=>fabric.addColorStop(i/6,v));
  fill('M8 8 H248 V384 L128 486 L8 384Z',fabric,'#f3b54d',8);
  for(let i=9;i<249;i+=9){
    const y=477-Math.abs(128-i)*.83;
    c.fillStyle='#ffc867';c.fillRect(i,y,4,24);
  }
  fill('M24 14 H232 V375 L128 462 L24 375Z','transparent','#ca8737',3);
  rose(128,275,61,true);
  for(const s of [-1,1]){
    c.save();c.translate(128,355);c.scale(s,1);
    fill('M0 0 Q73 -52 80 -36 Q65 -2 0 0','#ffca62');
    c.restore();
  }
  fill('M128 349 l15 22 -15 31 -15 -31Z','#ffd682');
  c.restore();
  c.save();c.translate(768,0);
  const glass=c.createRadialGradient(128,280,10,128,280,260);
  glass.addColorStop(0,'#fffedd');glass.addColorStop(.5,'#ffcc60');glass.addColorStop(1,'#9c4014');
  const frame=new Path2D('M6 506 V130 A122 122 0 0 1 250 130 V506Z');
  c.clip(frame);c.fillStyle=glass;c.fillRect(0,0,256,512);
  for(let i=-400;i<900;i+=148) for(const s of [-1,1]){
    c.beginPath();c.moveTo(0,i);c.lineTo(256,i+s*305);
    c.strokeStyle='#743b23';c.lineWidth=10;c.stroke();
  }
  c.fillStyle='#45201e';c.fillRect(120,0,16,512);
  c.lineWidth=25;c.strokeStyle='#52271c';c.stroke(frame);
  c.restore();
  heraldry=sheet;
  const map=new T.CanvasTexture(sheet);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const paint=new T.MeshBasicMaterial({map,alphaTest:.45,side:T.DoubleSide});
  const glassPaint=paint.clone();
  glassPaint.color.setRGB(1.82,1.14,.84);
  const cuts={crest:[0,0,512,256],rose:[0,256,256,256],banner:[512,0,256,512],glass:[768,0,256,512]};
  return (g:T.Group,id:keyof typeof cuts,x:number,y:number,z:number,w:number,h:number)=>{
    const [a,b,width,height]=cuts[id];
    const geo=new T.PlaneGeometry(w,h);
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,(a+1+uv.getX(i)*(width-2))/1024,1-(b+1+(1-uv.getY(i))*(height-2))/512);
    const m=new T.Mesh(geo,id==="glass"?glassPaint:paint);
    m.position.set(x,y,z);g.add(m);
    return m;
  };
}
