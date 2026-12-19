import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
after(()=>vite.close());
const load=name=>vite.ssrLoadModule('/src/lobby/three/'+name+'.ts');
const {createFacilityMenus}=await load('facility-menus');
const {createMotion}=await load('motion');
const {facilities,elevation:elevationAt}=await load('navigation');
const {interactions}=await load('interaction');

const {PerspectiveCamera}=await import('three');
const {createTransition}=await load('facility-transition');

function setup(){
  const host=new EventTarget(),locks=[],errors=[],finished=[];
  const menus=createFacilityMenus(host,v=>locks.push(v),e=>errors.push(e));
  const send=(id,kind='facility')=>host.dispatchEvent(new CustomEvent('lobby:interact',{
    cancelable:true,detail:{kind,id,name:id,finish:()=>finished.push(id)}
  }));
  return {host,menus,send,locks,errors,finished};
}

test('unregistered and non-facility events pass through; unregister releases only the owner',()=>{
  const {menus,send,locks,finished}=setup();
  const seen=[];
  const remove=menus.register('helm',s=>{seen.push(s)});
  assert.throws(()=>menus.register('helm',()=>{}));
  assert.ok(send('helm','npc')&&send('unknown'));
  assert.equal(send('helm'),false);
  assert.equal(send('helm'),false);
  assert.equal(seen.length,1);
  remove();remove();
  assert.ok(seen[0].signal.aborted);
  assert.deepEqual(finished,['helm']);
  assert.ok(send('helm'));
  assert.deepEqual(locks,[true,false]);
});

test('failure, rejected promise and late completion never strand a lock or close another menu',async()=>{
  const {menus,send,locks,errors}=setup();
  menus.register('chart',()=>{throw Error('sync')});
  menus.register('door',async()=>{throw Error('async')});
  send('chart');send('door');await Promise.resolve();
  assert.deepEqual(locks,[true,false,true,false]);
  assert.equal(errors.length,2);
  let reject,old;
  menus.register('helm',s=>{old=s;return new Promise((_,fail)=>{reject=fail})});
  menus.register('market',()=>{});
  send('helm');menus.close();send('market');old.close();reject(Error('late'));await Promise.resolve();
  assert.equal(menus.current,'market');
  menus.dispose();assert.equal(locks.at(-1),false);
  assert.ok(send('market'));
});

for(const f of facilities)test('round-trip '+f.id,()=>{
  const {host,menus,locks}=setup(),motion=createMotion();
  const ui=interactions(motion,detail=>host.dispatchEvent(new CustomEvent('lobby:interact',{cancelable:true,detail})));
  let calls=0;
  menus.register(f.id,session=>{calls++;assert.equal(session.name,f.name)});
  ui.select(f);
  motion.update(12,0,0);
  ui.update();ui.update();
  assert.equal(menus.current,f.id);
  assert.equal(calls,1);
  assert.equal(motion.path.length,0);
  const before={...motion.p,...{focus:{...motion.focus}}};
  menus.close();menus.close();
  motion.update(.1,0,0,true);
  assert.equal(motion.ready,undefined);
  assert.deepEqual({...motion.p,focus:motion.focus},before);
  assert.deepEqual(locks,[true,false]);
});

test('optical cues restore all 9 views and stairs without assigning game functions',()=>{
  const c=new PerspectiveCamera(43,16/9,.05,250);
  c.zoom=1.13;
  c.rotation.set(-.35,.12,0);
  let now=0,alpha=0;
  const fx=createTransition(c,(_,opacity)=>{alpha=opacity},()=>false,()=>now);
  const snapshot=()=>[...c.position.toArray(),...c.quaternion.toArray(),c.fov,c.zoom];
  for(const spot of [...facilities,{id:'helm',x:5,z:-5.5},{id:'helm',x:0,z:19.6}]){
    c.position.set(spot.x,5.6+elevationAt(spot.x,spot.z),spot.z+7.28);
    const before=snapshot();
    for(let i=0;i<21;i++){
      fx.enter(spot.id,()=>{});
      now+=120;fx.tick();
      assert.ok(c.zoom>1.13 && alpha>0);
      if(i!==0){now+=180;fx.tick();assert.equal(alpha,1)}
      c.aspect=i%2?1.9:.55;c.updateProjectionMatrix();
      fx.leave(()=>{});now+=240;fx.tick();
      assert.deepEqual(snapshot(),before);
      assert.equal(alpha,0);
    }
  }
});

test('preparation timeout, stale resolve, cancel mid-entry, unbounded use, reduced motion',async()=>{
  const host=new EventTarget(),locks=[],errors=[];
  let now=0,resolve;
  const camera=new PerspectiveCamera();
  const fx=createTransition(camera,()=>{},()=>false,()=>now);
  const menus=createFacilityMenus(host,v=>locks.push(v),e=>errors.push(e),fx,15);
  const send=()=>host.dispatchEvent(new CustomEvent('lobby:interact',{cancelable:true,
    detail:{kind:'facility',name:'조타륜',id:'helm',finish(){}}}));
  const remove=menus.register('helm',()=>new Promise(r=>{resolve=r}));
  send();
  await new Promise(r=>setTimeout(r,35));
  assert.equal(menus.phase,'lobby');assert.equal(errors.length,1);
  remove();menus.register('helm',()=>{});
  send();resolve();await Promise.resolve();
  assert.equal(menus.phase,'entering');
  now+=140;fx.tick();menus.close();send();
  assert.equal(menus.phase,'returning');
  now+=240;fx.tick();assert.equal(menus.phase,'lobby');
  send();now+=300;fx.tick();
  await new Promise(r=>setTimeout(r,35));
  assert.equal(menus.phase,'menu');
  menus.dispose();assert.equal(locks.at(-1),false);
  const reduced=createTransition(camera,()=>{},()=>true,()=>now);
  reduced.enter('helm',()=>{});assert.equal(camera.zoom,1);
  reduced.leave(()=>{});
});
