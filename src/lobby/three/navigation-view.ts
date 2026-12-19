import {facilityBadge} from './facility-badge';
import {interactions,type Interaction} from './interaction';
import * as T from 'three';
import {debug} from './controls';
import {settings,type createMotion} from './motion';
import {cabinFloorGoal,facilities,elevation,shapes,grid,type Point} from './navigation';
import {deck,radius} from './layout';

export function navigationView(scene:T.Scene,camera:T.Camera,motion:ReturnType<typeof createMotion>,onInteract:(event:Interaction)=>void,onHelm:()=>void){
  const ray=new T.Raycaster();
  const roots=scene.children.filter(o=>o.name && !o.userData.decoration);
  const notice=document.querySelector<HTMLElement>('#notice')!;
  let selected=0, message='';
  const badge=facilityBadge(camera);
  const actions=interactions(motion,onInteract);
  let pointer:{x:number,y:number}|undefined,lastHover=-Infinity;
  let hover:typeof motion.ready,dirty=false;
  const hoverCamera=new T.Matrix4();
  function hitAt(x:number,y:number){
    camera.updateMatrixWorld();
    ray.setFromCamera(new T.Vector2(2*x/innerWidth-1,1-2*y/innerHeight),camera);
    for(const hit of ray.intersectObjects(roots,true)){
      let root=hit.object;
      while(root.parent && root.parent!==scene) root=root.parent;
      if(root.userData.faded) continue;
      const f=facilities.find(item=>item.id===root.name.replace('-roof',''));
      return {root,f,point:hit.point};
    }
  }
  function choose(f:NonNullable<typeof motion.ready>){
    if(motion.target===f)return;
    selected=performance.now();
    const accepted=actions.select(f);
    if(accepted && f.id==='helm')onHelm();
    message=accepted?'':'접근할 수 없습니다';
  }
  function interact(){
    const f=actions.refresh();
    if(!f)return false;
    choose(f);
    return true;
  }
  function pick(x:number,y:number){
    const hit=hitAt(x,y);
    if(hit?.f){choose(hit.f);return}
    selected=performance.now();
    message='';
    if(hit && ['floor','hull','forecastle'].includes(hit.root.name)){
      const {x,y,z}=hit.point;
      if(Math.abs(y-elevation(x,z))<.25 && motion.select(cabinFloorGoal(x,z,motion.radius)))return;
    }
    motion.stop();
    message='이동할 수 없는 위치입니다';
  }
  function track(e?:PointerEvent){
    dirty=true;
    pointer=e?.pointerType==='mouse'?{x:e.clientX,y:e.clientY}:undefined;
    if(!pointer)hover=undefined;
  }

  const vector=({x,z}:Point)=>new T.Vector3(x,elevation(x,z)+.16,z);
  function ring(color:number){
    const m=new T.Mesh(new T.RingGeometry(.87,1,40),new T.MeshBasicMaterial({
      color,transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide
    }));
    m.rotation.x=-Math.PI/2;
    m.renderOrder=10;
    scene.add(m);
    return m;
  }
  const mark=ring(0xffdb65),foot=ring(0xff6045);
  const access=facilities.map(f=>{
    const m=ring(0x58ffb8);
    m.position.copy(vector(f));m.scale.setScalar(.32);
    return m;
  });
  function lines(color:number){
    const l=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({color,transparent:true,depthTest:false,depthWrite:false}));
    l.renderOrder=9;
    scene.add(l);
    return l;
  }
  const walls=lines(0xff5145),path=lines(0xffe04e);
  const segments:T.Vector3[]=[];
  function edge(a:Point,b:Point){
    segments.push(vector(a),vector(b));
  }
  for(const [x,z,w,h] of shapes){
    const outline=h ? [[-w,-h],[w,-h],[w,h],[-w,h]] :
      Array.from({length:24},(_,i)=>[w*Math.cos(i*Math.PI/12),w*Math.sin(i*Math.PI/12)]);
    outline.forEach(([dx,dz],i)=>{
      const [nx,nz]=outline[(i+1)%outline.length];
      edge({x:x+dx,z:z+dz},{x:x+nx,z:z+nz});
    });
  }
  for(let z=deck.rear;z<deck.front;z++) for(const s of [-1,1])
    edge({x:s*radius(z),z},{x:s*radius(z+1),z:z+1});
  walls.geometry.setFromPoints(segments);
  const dots=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({
    color:0x32ffc4,size:.07,transparent:true,opacity:.7,depthTest:false,depthWrite:false
  }));
  scene.add(dots);
  let lastRadius=0, previousGoal:Point|undefined, previousLength=0;
  const update=()=>{
    const now=performance.now(),age=now-selected;
    const goal=motion.path.at(-1);
    mark.visible=!!goal;
    if(goal){
      mark.position.copy(vector(goal));
      mark.scale.setScalar(.28+.27*Math.max(0,1-age/420));
    }
    camera.updateMatrixWorld();
    const near=actions.refresh();
    if(pointer && now-lastHover>90 && (dirty||!hoverCamera.equals(camera.matrixWorld))){
      hoverCamera.copy(camera.matrixWorld);
      dirty=false;
      hover=hitAt(pointer.x,pointer.y)?.f;
      lastHover=now;
    }
    badge.show(motion.target??near??hover,motion.ready?'active':motion.target?'selected':near?'near':'hover');
    const text=age<1100 ? message : '';
    if(notice.textContent!==text) notice.textContent=text;
    foot.visible=debug.feet;
    foot.scale.setScalar(settings.foot);
    foot.position.copy(vector(motion.p));
    access.forEach(m=>m.visible=debug.sites);
    walls.visible=debug.collision;
    dots.visible=debug.walk;
    if(debug.walk && lastRadius!==settings.foot){
      lastRadius=settings.foot;
      const {nodes,valid}=grid(lastRadius);
      dots.geometry.dispose();
      dots.geometry=new T.BufferGeometry().setFromPoints(nodes.filter((_,i)=>valid[i]).map(vector));
    }
    path.visible=debug.path && !!goal;
    if(path.visible && (previousGoal!==goal || previousLength!==motion.path.length)){
      previousGoal=goal;
      previousLength=motion.path.length;
      const points:T.Vector3[]=[];
      let prev:Point=motion.p;
      for(const next of motion.path){
        points.push(vector(prev),vector(next));
        prev=next;
      }
      path.geometry.dispose();
      path.geometry=new T.BufferGeometry().setFromPoints(points);
      path.frustumCulled=false;
    }
    if(path.visible){
      const attr=path.geometry.getAttribute("position");
      attr.setXYZ(0,motion.p.x,motion.p.y+.16,motion.p.z);
      attr.needsUpdate=true;
    } else previousGoal=undefined;
  };
  return {pick,update,interact,track,resolve:actions.update,button:badge.button,
    suspend(){mark.visible=false;badge.button.hidden=true;notice.textContent=''}
  };
}
