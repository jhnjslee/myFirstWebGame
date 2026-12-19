import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false},appType:'custom'});
after(()=>vite.close());
const {createMotion,elevation}=await vite.ssrLoadModule('/src/lobby/three/motion.ts');
const {deck,radius}=await vite.ssrLoadModule('/src/lobby/three/layout.ts');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' vs '+b);

test('30/60/144 Hz and diagonal travel agree',()=>{
  function distance(rate,x,z){
    const m=createMotion();
    for(let i=0;i<rate/2;i++) m.update(1/rate,x,z);
    m.update(.2,0,0);
    near(m.p.vx,0);
    near(m.p.vz,0);
    return Math.hypot(m.p.x,m.p.z-3.72);
  }
  const expected=distance(60,1,0);
  assert.ok(expected>2);
  for(const hz of [30,60,144]) near(distance(hz,1,1),expected);
});
test('both stern stairs and bow stairs connect in both directions',()=>{
  for(const [x,z,dir,height] of [[5,-3,-1,deck.rise],[-5,-3,-1,deck.rise],[0,16.35,1,deck.bowHeight] /* stop before the raised telescope base */]){
    const m=createMotion();
    Object.assign(m.p,{x,z});
    for(const sign of [dir,-dir]){
      for(let i=0;i<132;i++){
        const y=m.p.y;
        m.update(1/120,0,sign);
        assert.ok(Math.abs(m.p.y-y)<.03);
      }
      m.stop();
      near(m.p.y,sign===dir ? height : 0);
    }
  }
  near(elevation(0,-5),0);
});
test('walls, mast, stairs and curved rails block traversal',()=>{
  for(const [x,z,dx,dz,limit] of [[0,4,0,1,12],[-2,10,-1,0,3.6],[2,17,0,1,21],[0,-2,0,-1,7],[0,24,1,0,radius(24)]]){
    const m=createMotion();
    Object.assign(m.p,{x,z});
    m.update(4,dx,dz);
    assert.ok(Math.abs(dx ? m.p.x : m.p.z)<limit);
  }
});
test('focus loss cancels inertia immediately',()=>{
  const m=createMotion();
  m.update(.3,1,0);
  m.stop();
  const x=m.p.x;
  m.update(1,0,0);
  near(m.p.x,x);
});


const {facilities,free,route,clearLine}=await vite.ssrLoadModule('/src/lobby/three/navigation.ts');
for(const f of facilities) test('approach '+f.name,()=>{
  const m=createMotion();
  assert.ok(m.select(f,f));
  for(let i=0;i<1500 && m.path.length;i++){
    m.update(1/60,0,0);
    assert.ok(free(m.p.x,m.p.z,.34));
  }
  assert.equal(m.ready,f);
  near(m.p.yaw,Math.atan2(m.p.x-f.face[0],m.p.z-f.face[1]));
  assert.ok(m.select(f,f));
  assert.equal(m.path.length,0);
});
test('both stern routes, bow return and blocked points',()=>{
  const m=createMotion();
  for(const side of [-1,1]){
    for(const goal of [{x:5*side,z:-7.8},{x:0,z:22}]){
      assert.ok(m.select(goal));
      const stair=m.path.some(p=>Math.sign(p.x)===side && p.z<0);
      if(goal.z<0) assert.ok(stair);
      m.update(15,0,0);
      near(m.p.x,goal.x);near(m.p.z,goal.z);
    }
  }
  for(const [x,z] of [[0,12.7],[0,-.85],[-4.6,2.45],[5,0],[5,2],[0,23.1],[7.4,0],[0,28],[3.7,-5]]){
    assert.equal(m.select({x,z}),false);
    assert.equal(m.path.length,0);
  }
});
test('redirect, cancel, and slide along a wall',()=>{
  const m=createMotion();
  const goal={x:0,z:18};
  assert.ok(!clearLine(m.p,goal,.34));
  assert.ok(route(m.p,goal,.34).length>1);
  m.select(goal);m.update(.3,0,0);
  m.select({x:1,z:4});
  assert.equal(m.path.at(-1).x,1);
  m.update(.1,1,0);
  assert.equal(m.path.length,0);
  m.select(goal);m.stop();
  assert.equal(m.path.length,0);
  Object.assign(m.p,{x:-3.3,z:8.5});
  m.update(.45,-1,1);
  assert.ok(m.p.x>=-3.4 && m.p.z>9.5);
});

test('lookout plinth, stair sides and independent foot radius',()=>{
  near(elevation(0,22.05),deck.bowHeight+.26);
  near(elevation(3.5,17.8),.22);
  assert.equal(free(.8,12.7,.2),true);
  assert.equal(free(.8,12.7,.48),false);
  for(const x of [-5,5]) assert.ok(!clearLine({x:0,z:-5},{x,z:-5},.2));
  assert.ok(!clearLine({x:3,z:19},{x:0,z:19},.2));
  for(const r of [.2,.48]) for(const f of facilities)
    assert.ok(route({x:0,z:3.72},f,r).length,f.name+' '+r);
});

test('deck supplies block feet while the centre and chart approach remain open',()=>{
  for(const [x,z] of [[-6.45,5.19],[-5.403,5.04],[-6.74,-2.96],[6.67,3.53],[5.98,4.25],[4.44,3.14]]){
    assert.equal(free(x,z,.34),false);
  }
  assert.ok(clearLine({x:0,z:3.72},{x:0,z:10},.34));
  assert.ok(route({x:-5,z:6},facilities.find(f=>f.id==='chart'),.34).length);
});

const {createLobbyCat}=await vite.ssrLoadModule('/src/lobby/cat.ts');
test('cat sleep threshold, custom delay, selection wake and facing',()=>{
  const c=createLobbyCat(0);
  for(const t of [7999,8000]){
    c.update(t,0,0,false);
    assert.equal(c.sample(t,true).pose,t===8000?'sleep':'idle');
  }
  c.noteInput(8010);
  c.update(8010,0,0,false,1000,-2);
  assert.equal(c.heading,'left');
  assert.equal(c.sample(8010,true).pose,'idle');
  c.update(9010,0,0,false,1000);
  assert.equal(c.sample(9010,true).pose,'sleep');
  c.update(9020,.1,0,true);
  assert.equal(c.sample(9020,true).pose,'right');
});
test('cat carries heading along stairs and uses distance clock for walk frames',()=>{
  const c=createLobbyCat(0);
  c.update(1,-.1,0,true);
  c.update(100,0,.1,true);
  assert.equal(c.sample(100,true).pose,'left');
  assert.equal(c.sample(100,true,0).index,1);
  assert.equal(c.sample(100,true,1100).index,12);
  assert.equal(c.sample(100,true,1200).index,1);
});
test('cat idles against wheel despite input and rendering between simulation steps',()=>{
  const m=createMotion(),c=createLobbyCat(0);
  for(let i=1;i<=432;i++){
    const z=m.p.z;
    if(m.update(1/144,0,-1)) c.update(i*1000/144,0,m.p.z-z,true);
    if(i<60)assert.equal(c.sample(i*1000/144,true).pose,i===1?'idle':'right');
  }
  assert.equal(c.sample(3000,true).pose,'idle');
});


test('3D cat maps deck displacement to all eight walking sectors',async()=>{
  const {catDirection}=await vite.ssrLoadModule('/src/lobby/three/player-cat.ts');
  const vectors=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
  const expected=['north','northEast','right','southEast','south','southWest','left','northWest'];
  for(const speed of [.001,1,4.6]){
    assert.deepEqual(vectors.map(([x,z])=>catDirection(x*speed,z*speed)),expected);
  }
});

const {createGait,sectorFor,cycleLength}=await vite.ssrLoadModule('/src/lobby/three/cat-gait.ts');
test('direction deadband keeps the original sector near a boundary',()=>{
  for(const degrees of [22,23,24,21,22.6]){
    const a=degrees*Math.PI/180;
    for(const old of [0,1])assert.equal(sectorFor(Math.sin(a),-Math.cos(a),old),old);
  }
  assert.equal(sectorFor(.7,-1,0),1);
  assert.equal(sectorFor(-.7,-1,0),7);
});
test('gait covers one cycle per calibrated distance in each sector',()=>{
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,c=createGait(0),seen=new Set();
    for(let j=1;j<=18;j++){
      const step=cycleLength(i)/18;
      const sample=c.update(j*40,Math.sin(a)*step,-Math.cos(a)*step,0,true,true);
      seen.add(sample.frame);
      if(j===18)assert.equal(sample.shown,i);
    }
    assert.equal(seen.size,18);
    assert.equal(c.update(750,0,0,0,false,true).action,'stopping');
    const stop=c.update(1000,0,0,0,false,true);
    assert.equal(stop.shown,i);
    assert.equal(stop.action,'resting');
    assert.equal(c.update(1500,0,0,0,false,true).frame,stop.frame);
  }
});
test('idle, sleep, immediate wake and facility lock',()=>{
  const c=createGait(0);
  const at=(t,face)=>c.update(t,0,0,0,false,true,face);
  assert.equal(at(3000).pose,'idle');
  assert.equal(at(8000).pose,'sleep');
  c.wake();
  assert.equal(at(8001).action,'waking');
  assert.equal(c.update(8020,-.1,0,0,true,true).action,'waking');
  assert.equal(c.update(8200,-.1,0,0,true,true).action,'moving');
  for(const t of [8500,20100,50000]){
    const status=at(t,[1,0]);
    assert.equal(status.action,'facility');
    assert.equal(status.pose,'right');
  }
});

const {interactions,withinReach,nearest}=await vite.ssrLoadModule('/src/lobby/three/interaction.ts');
for(const site of facilities)test('manual proximity and one-shot interaction '+site.id,()=>{
  const m=createMotion(),events=[];
  const ui=interactions(m,e=>events.push(e));
  // Drive the manual input axes along clear segments, without selecting a destination.
  for(const point of route(m.p,site,m.radius)){
    for(let n=0;n<1000;n++){
      const dx=point.x-m.p.x,dz=point.z-m.p.z;
      if(Math.hypot(dx,dz)<.006)break;
      m.update(1/120,dx*.9,dz*.9);
      ui.update();
    }
    m.stop();
  }
  assert.equal(ui.refresh(),site);
  assert.equal(events.length,0);
  assert.ok(ui.select(site));
  assert.equal(m.ready,site);
  ui.update();
  assert.equal(ui.select(site),false);
  ui.update();
  assert.deepEqual(events.map(e=>e.id),[site.id]);
  events[0].finish();
  assert.equal(m.ready,undefined);
  assert.equal(ui.refresh(),site);
});
test('floor, stairs, solid wall and proximity hysteresis',()=>{
  const helm=facilities[0],door=facilities[2],lookout=facilities.at(-1);
  assert.equal(withinReach({x:0,z:-6.94},door,.34),false);
  assert.equal(withinReach({x:0,z:20.95},lookout,.34),false);
  assert.equal(withinReach({x:5,z:-6.8},{...door,x:5,z:-7.1},.34),false);
  // Both endpoints are free, separated by the narrow wheel support at z=-.72.
  assert.ok(free(1,-1.22,.34)&&free(1,-.22,.34));
  assert.equal(withinReach({x:1,z:-1.22},{...helm,x:1,z:-.22},.34),false);
  const edge={x:0,z:1.55};
  assert.equal(nearest(edge,.34),undefined);
  assert.equal(nearest(edge,.34,helm),helm);
  assert.equal(nearest({x:0,z:1.8},.34,helm),undefined);
  const other={...helm,id:'other',x:.3};
  assert.equal(nearest({x:.18,z:.32},.34,helm,[helm,other]),helm);
  assert.equal(nearest({x:.29,z:.32},.34,helm,[helm,other]),other);
});
test('redirect, cancel, floor click and stale finish callback',()=>{
  const m=createMotion(),events=[],ui=interactions(m,e=>events.push(e));
  const [helm,chart,door]=facilities;
  const tick=()=>{m.update(6,0,0);ui.update()};
  ui.select(door);m.update(.2,0,0);m.update(.2,1,0);tick();
  assert.equal(events.length,0);
  m.select(helm);tick();assert.equal(events.length,0);
  ui.select(door);ui.select(chart);tick();
  assert.deepEqual(events.map(e=>e.id),['chart']);
  events[0].finish();ui.select(chart);ui.update();events[0].finish();
  assert.equal(m.ready,chart);
  assert.equal(events.length,2);
});

test('captain window sills exclude the wall but keep both upper walkways open',async()=>{
  const {cabinFloorGoal}=await vite.ssrLoadModule('/src/lobby/three/navigation.ts');
  for(const side of [-1,1]){
    const x=side*2.24;
    const goal=cabinFloorGoal(x,-8.535,.34);
    assert.equal(free(x,-8.535,.34),false);
    assert.ok(free(goal.x,goal.z,.34));
    assert.ok(clearLine({x:side*5,z:-7.82},{x:0,z:-7.82},.34));
    assert.ok(route({x:0,z:3.72},goal,.34).length);
    assert.equal(free(side*3.7,-7.49,.34),false);
    assert.deepEqual(cabinFloorGoal(x,-7.8,.34),{x,z:-7.8});
  }
});

test('deck footsteps cross planted frames during travel only, including skipped frames',()=>{
  for(const hz of [15,60,144]){
    const gait=createGait(0);
    let contacts=0;
    for(let i=1;i<=hz;i++){
      if(gait.update(i*1000/hz,0,-cycleLength(0)*2.1/hz,0,true,true).contact)contacts++;
    }
    assert.equal(contacts,4);
    for(let i=1;i<620;i++)assert.equal(gait.update(1000+i*16,0,0,0,i<5,true).contact,false);
  }
});

test('captain rails fade independently and return to solid depth without a new opaque shader',async t=>{
  const T=await import('three');
  const {createSightline}=await vite.ssrLoadModule('/src/lobby/three/sightline.ts');
  let time=1000;
  t.mock.method(performance,'now',()=>time);
  const scene=new T.Scene(), shared=new T.MeshStandardMaterial();
  const rails=[1,-1].map(side=>{
    const rail=new T.Mesh(new T.BoxGeometry(),shared);
    rail.name='rail-front'+side;
    rail.position.set(side*2,2,-7);
    scene.add(rail);
    return rail;
  });
  const update=createSightline(scene);
  const tick=x=>{time+=250;update(new T.Vector3(x,6,0),new T.Vector3(x,1.8,-7.8),1)};
  for(const [i,side] of [1,-1].entries()){
    tick(side*2);
    const mat=rails[i].material;
    assert.equal(mat.blending,T.NormalBlending);
    assert.equal(mat.depthWrite,false);
    near(mat.opacity,.19);
    assert.equal(rails[1-i].material.opacity,1);
    tick(0);tick(0);
    assert.equal(mat.transparent,false);
    assert.equal(mat.depthWrite,true);
    assert.equal(mat.blending,T.NoBlending);
    near(mat.opacity,1);
  }
  assert.equal(shared.blending,T.NormalBlending);
});
