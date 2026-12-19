import * as T from 'three';
import {material,timberCut} from './materials';
import {makeOrnaments} from './ornaments';
import {deck,sites} from './layout';

type Pos=[number,number,number];
const cube=new T.BoxGeometry(),rod=new T.CylinderGeometry(.5,.5,1,8);
const sphere=new T.SphereGeometry(.5,8,5);
const pi=Math.PI;
export function architecture(scene:T.Scene){
  const gold=material('brass',0xffc05a),iron=material('iron',0x3c3040);
  const oak=material('walnut',0x99512c),walnut=material('walnut',0x653126);
  const red=material('cloth',0x991332);
  const light=new T.MeshBasicMaterial({color:0xffd389});
  light.color.multiplyScalar(2.59);
  const decal=makeOrnaments();
  function group(name:string,x=0,y=0,z=0){
    const g=new T.Group();g.name=name;g.position.set(x,y,z);scene.add(g);return g;
  }
  function part(g:T.Group,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,geo:T.BufferGeometry=cube){
    if(geo===cube && (m===oak||m===walnut)) geo=timberCut(cube,h>w?'post':'trim');
    const obj=new T.Mesh(geo,m);
    obj.position.set(x,y,z);obj.scale.set(w,h,d);
    obj.castShadow=!(m instanceof T.MeshBasicMaterial);obj.receiveShadow=true;
    g.add(obj);return obj;
  }
  function bar(g:T.Group,m:T.Material,a:Pos,b:Pos,r:number,geo:T.BufferGeometry=rod){
    const u=new T.Vector3(...a),v=new T.Vector3(...b);
    const p=part(g,m,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,u.distanceTo(v),r,geo);
    p.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize());
  }
  function ring(g:T.Group,m:T.Material,x:number,y:number,z:number,r:number,t:number){
    return part(g,m,x,y,z,1,1,1,new T.TorusGeometry(r,t,6,r>.3?32:16));
  }
  function arc(g:T.Group,m:T.Material,x:number,y:number,z:number,r:number,t:number){
    part(g,m,x,y,z,1,1,1,new T.TorusGeometry(r,t,8,28,pi));
  }
  function lamp(g:T.Group,x:number,y:number,z:number,k=1){
    part(g,light,x,y,z,.23*k,.34*k,.23*k,rod);
    for(const s of [-1,1]){
      part(g,gold,x,y+s*.18*k,z,.31*k,.055*k,.31*k,rod);
      for(const q of [-1,1]) part(g,iron,x+s*.097*k,y,z+q*.097*k,.024*k,.36*k,.024*k);
    }
    part(g,iron,x,y+.26*k,z,k,k,k,new T.CylinderGeometry(.055,.19,.13,6));
    part(g,gold,x,y+.36*k,z,.1*k,.13*k,.1*k,sphere);
    part(g,iron,x,y-.25*k,z,.15*k,.13*k,.15*k,rod);
  }

  const cabin=group('cabin',0,deck.rise,-8.9);
  const roof=group('cabin-roof',0,deck.rise,-8.9);
  const door=group('door',0,deck.rise,-8.9);
  // A shallow recess behind the doors, with the crown swept along the roof.
  part(cabin,walnut,0,1.42,-2.16,7.8,2.84,3.67);
  for(const s of [-1,1]){
    for(let i=0;i<13;i++) part(cabin,i%3?walnut:oak,s*2.43,.11+i*.215,-.18,2.94,.208,.36);
    for(const x of [1.18,2.54,3.8]){
      part(cabin,walnut,s*x,1.41,.12,.24,2.82,.31);
      for(const y of [.16,.43,2.35,2.58,2.73]){
        part(cabin,y===.16||y===2.58?oak:gold,s*x,y,.14,.31,y===.16||y===2.58?.2:.055,.37);
      }
    }
    const x=1.97*s;
    part(cabin,iron,x,1.18,.062,.82,1.12,.135);
    arc(cabin,oak,x,1.74,.14,.44,.079);
    arc(cabin,gold,x,1.74,.205,.425,.024);
    for(const q of [-1,1]) part(cabin,oak,x+q*.44,1.18,.14,.13,1.12,.19);
    part(cabin,walnut,x,.59,.17,1.02,.12,.34);
    part(cabin,gold,x,.655,.21,.98,.026,.26);
    decal(cabin,'glass',x,1.43,.144,.83,1.61);
    for(const side of [-1,1]) part(cabin,iron,x+side*.398,1.19,.181,.034,1.12,.121);
    arc(cabin,iron,x,1.74,.18,.402,.033);
    decal(cabin,'banner',s*3.17,1.58,.35,1,2.39);
    bar(cabin,gold,[s*2.56,2.79,.35],[s*3.76,2.79,.35],.08);
    for(const q of [-1,1]) part(cabin,gold,s*3.17+q*.53,2.79,.35,.15,.15,.15,sphere);
    bar(cabin,iron,[s*1.27,2.24,.15],[s*1.27,2.24,.58],.065);
    lamp(cabin,s*1.27,1.82,.55,1.2);
    const glow=new T.PointLight(0xffa137,2.75,2.85,1.65);
    glow.position.set(s*1.27,deck.rise+1.77,-8.12);scene.add(glow);
  }
  // Recess backing is part of the selectable door, including plank gaps.
  part(door,iron,0,1.22,-.24,1.96,2.44,.06);
  part(door,walnut,0,1.205,.03,.039,2.41,.047);
  // Recessed brass sill and a thin line of light below the door.
  part(door,light,0,.047,.039,1.8,.021,.018);
  for(const s of [-1,1]) part(door,iron,s*.949,.79,.089,.057,1.55,.225);
  const crown=(x:number)=>2.84+.97*Math.exp(-x*x/1.82)+.18*Math.pow(x/4,6);
  function sweep(low:number,high:number,z:number,depth:number,m:T.Material){
    const profile=new T.Shape();
    for(let i=-24;i<=24;i++){
      const x=i*4.16/24;
      const y=low===0?2.63:crown(x)+low;
      if(i===-24) profile.moveTo(x,y);else profile.lineTo(x,y);
    }
    for(let i=24;i>=-24;i--){
      const x=i*4.16/24;
      profile.lineTo(x,crown(x)+high);
    }
    const geo=new T.ExtrudeGeometry(profile,{depth,bevelEnabled:false});
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/4,(uv.getY(i)-2.6)*.18);
    part(roof,m,0,0,z,1,1,1,geo);
  }
  sweep(0,0,-4.08,4.37,walnut);
  sweep(-.025,.16,-4.12,4.6,oak);
  sweep(.09,.14,.47,.045,gold);
  sweep(-.08,-.03,.32,.105,gold);
  part(roof,walnut,0,2.63,.27,8.22,.16,.3);
  part(roof,gold,0,2.55,.39,8.25,.045,.09);
  for(const x of [-3.84,-2.54,0,2.54,3.84]){
    part(roof,iron,x,crown(x)+.19,.16,.23,.2,.26);
    part(roof,gold,x,crown(x)+.36,.16,.21,.23,.21,sphere);
  }
  for(const s of [-1,1]){
    for(const x of [1.56,1.91,2.26,2.98,3.35,3.7]){
      part(roof,gold,s*x,2.647,.433,.061,.061,.042,sphere);
    }
    for(const x of [1.18,2.54,3.8]){
      part(cabin,gold,s*x,2.45,.297,.106,.106,.036).rotation.z=pi/4;
      part(cabin,oak,s*x,1.36,.278,.092,1.65,.038);
    }
  }
  part(roof,iron,0,3.2,.35,1.15,.13,1.15,rod).rotation.x=pi/2;
  ring(roof,gold,0,3.2,.44,.555,.035);
  decal(roof,'crest',0,3.2,.49,2.76,1.38);
  for(const s of [-1,1]){
    for(let i=0;i<5;i++){
      const x=.098+i*.192, h=1.54+Math.sqrt(1-x*x);
      part(door,i%2?oak:walnut,x*s,h/2,-.074,.184,h,.16);
    }
    part(door,oak,s*1.01,.78,.073,.16,1.56,.29);
    part(door,gold,s*.935,.78,.198,.035,1.56,.044);
    for(const y of [.33,1.52]){
      part(door,iron,s*.65,y,.045,.61,.105,.07);
      part(door,gold,s*.91,y,.118,.08,.24,.09,rod);
      for(const x of [.42,.65,.81]) part(door,gold,x*s,y,.093,.051,.051,.05,sphere);
    }
    part(door,gold,s*.185,1,.071,.13,.13,.13,sphere);
    ring(door,gold,s*.185,.922,.141,.084,.022);
  }
  arc(door,oak,0,1.54,.085,1.01,.115);
  arc(door,gold,0,1.54,.192,.947,.024);
  part(door,gold,0,2.53,.28,.17,.17,.12).rotation.z=.785;
  part(door,red,0,.015,1,1.77,.02,1.79);
  for(const s of [-1,1]){
    part(door,gold,s*.795,.028,1,.031,.008,1.72);
    part(door,gold,0,.028,1+s*.81,1.62,.008,.029);
  }
  decal(door,'rose',0,.035,1,.58,.58).rotation.x=-pi/2;

  const helm=group('helm',0,0,-.85);
  const hub=1.23;
  for(const [y,w,h,d,m] of [[.09,1.16,.18,.84,walnut],[.2,1.03,.05,.77,gold],
    [.48,.83,.55,.55,oak],[.77,.99,.1,.71,walnut],[.835,.9,.035,.65,gold]] as const)
    part(helm,m,0,y,0,w,h,d);
  for(const s of [-1,1]){
    part(helm,walnut,.42*s,.5,.28,.12,.62,.15);
    for(const y of [.26,.67]) part(helm,gold,.42*s,y,.28,.15,.05,.17);
  }
  part(helm,walnut,0,1,-.12,.32,.58,.34);
  part(helm,walnut,0,.5,.29,.66,.43,.035);
  decal(helm,'rose',0,.5,.32,.36,.36);
  ring(helm,oak,0,hub,.13,.765,.107);
  for(const r of [.685,.842]) ring(helm,gold,0,hub,.196,r,.017);
  for(let i=0;i<8;i++){
    const a=i*pi/4;
    const point=(r:number,z=.13):Pos=>[Math.cos(a)*r,hub+Math.sin(a)*r,z];
    for(const [u,v,t,m] of [[.13,.68,.065,walnut],[.22,.27,.098,gold],[.51,.61,.1,oak],
      [.6,.68,.12,gold],[.84,.92,.084,gold],[.92,1.06,.102,oak],[1.055,1.11,.12,gold]] as const)
      bar(helm,m,point(u),point(v),t);
    part(helm,gold,...point(.76,.236),.068,.068,.047,sphere);
  }
  for(const [z,w,m] of [[.09,.48,walnut],[.19,.4,gold],[.28,.31,iron],[.34,.23,gold]] as const)
    part(helm,m,0,hub,z,w,.13,w,rod).rotation.x=pi/2;
  part(helm,gold,0,hub,.405,.17,.17,.13,sphere);

  // Trim is attached to a rail group, never to the walkable floor.
  function staircase(id:string,x:number,half:number,z:number,run:number,h:number,n:number){
    const trim=group(id,x,0,z);
    for(let i=0;i<n;i++){
      const y=(i+1)*h/n,at=run*i/n;
      part(trim,oak,0,y-.061,at,2*half,.085,.064);
      part(trim,gold,0,y-.025,at,2*half,.015,.069);
      for(const s of [-1,1]) part(trim,iron,s*(half-.185),y-.062,at-Math.sign(run)*.034,.054,.054,.029,sphere);
    }
    for(const s of [-1,1]){
      const edge=half*s;
      bar(trim,walnut,[edge,.01,0],[edge,h,run],.22,cube);
      bar(trim,oak,[edge,.925,0],[edge,h+.925,run],.14,cube);
      bar(trim,gold,[edge,.99,0],[edge,h+.99,run],.043);
      for(let i=0;i<=6;i++){
        const y=h*i/6,at=run*i/6,major=i%6===0;
        if(major){
          const post=i===6 && s*x<0 ? group('rail-front'+Math.sign(x),x,0,z) : trim;
          part(post,walnut,edge,y+.54,at,.265,1.08,.265);
          for(const [level,size,m] of [[.12,.35,oak],[.24,.32,gold],[.85,.3,gold],[1,.34,oak],[1.09,.32,gold]] as const)
            part(post,m,edge,y+level,at,size,m===gold?.046:.13,size);
          if((s*x>0||x===0)&&i===6) lamp(trim,edge,y+1.38,at,.85);
          else part(post,gold,edge,y+1.235,at,.215,.24,.215,sphere);
        }else{
          part(trim,walnut,edge,y+.49,at,.108,.87,.108,rod);
          part(trim,oak,edge,y+.52,at,.162,.35,.162,sphere);
          for(const level of [.29,.75]) part(trim,gold,edge,y+level,at,.151,.044,.151,rod);
        }
      }
    }
  }
  for(const s of [-1,1]){
    staircase('rail-stern'+s,s*deck.stairX,deck.stairWidth/2,deck.landing+deck.run,-deck.run,deck.rise,deck.steps);
    const lamps=group('rail-trim'+s);
    const side=group('rail-front'+s);
    for(const z of [-5,0,5,10,14]) lamp(lamps,s*(deck.width/2-.12),1.38,z,.82);
    for(let i=0;i<5;i++){
      const x=s*(1.25+i*.5);
      part(side,walnut,x,deck.rise+.44,deck.landing,.105,.86,.105,rod);
      part(side,oak,x,deck.rise+.49,deck.landing,.18,.38,.18,sphere);
    }
    part(side,oak,2.34*s,deck.rise+.12,deck.landing,2.73,.14,.17);
    part(side,gold,2.34*s,deck.rise+.94,deck.landing,2.73,.026,.18);
  }
  staircase('rail-fore',0,1.5,deck.forecastle-2.8,2.8,deck.bowHeight,8);

  // Keep shop fittings inside the existing 1.57 m wall footprint at foot height.
  for(const id of ['armory','market','quarters'] as const){
    const g=scene.getObjectByName(id) as T.Group;
    const eaves=scene.getObjectByName(id+'-roof') as T.Group;
    const smith=id==='armory',shop=id==='market';
    const wall=smith?walnut:oak;
    part(g,wall,0,1.2,-.04,3.9,2.4,2.9);
    for(const s of [-1,1]){
      for(const level of [.12,2.32]) part(g,walnut,1.89*s,level,0,.13,.18,2.93);
      for(const z of [-1.34,0,1.34]){
        part(g,smith?iron:walnut,s*1.88,1.2,z,.16,2.4,.19);
        for(const y of [.26,2.19]) part(g,gold,s*1.88,y,z,.174,.066,.21);
      }
      for(let i=0;i<10;i++){
        const y=.112+i*.224;
        part(g,i%3?wall:walnut,s*1.29,y,1.418,1.31,.212,.054);
      }
      for(const x of [.64,1.826]){
        part(g,smith?iron:walnut,s*x,1.18,1.48,.16,2.36,.172);
        for(const y of [.19,1.98,2.25]) part(g,gold,s*x,y,1.486,.184,.054,.179);
      }
      part(eaves,walnut,0,2.31,1.69*s,4.33,.16,.16);
      part(eaves,gold,0,2.35,s*1.777,4.32,.028,.026);
      const valance=new T.Shape();
      valance.moveTo(-.27,0);valance.lineTo(-.27,-.09);
      valance.bezierCurveTo(-.24,-.32,.24,-.32,.27,-.09);
      valance.lineTo(.27,0);valance.closePath();
      const scallop=new T.ExtrudeGeometry(valance,{depth:.036,bevelEnabled:false,curveSegments:8});
      for(let i=-3;i<=3;i++){
        part(eaves,smith?iron:walnut,i*.66,2.8,s*.86,.063,.078,1.94).rotation.x=s*.43;
      }
    }
    part(g,iron,0,1.01,1.441,1.21,2.02,.068);
    for(let i=-2;i<=2;i++) part(g,smith?walnut:oak,i*.218,.96,1.485,.207,1.9,.057);
    for(const y of [.28,1.61]){
      part(g,smith?iron:walnut,0,y,1.53,1.09,.103,.057);
      for(const x of [-.43,.43]) part(g,gold,x,y,1.571,.052,.052,.03,sphere);
    }
    ring(g,gold,.34,.91,1.568,.069,.016);
    for(const s of [-1,1]){
      // Close the end gables beneath the sloping roof.
      const end=new T.Shape();
      end.moveTo(-1.48,2.31);end.lineTo(1.48,2.31);end.lineTo(0,3.04);end.closePath();
      const geo=new T.ExtrudeGeometry(end,{depth:.09,bevelEnabled:false});
      part(eaves,walnut,s*1.94,0,0,1,1,1,geo).rotation.y=s*pi/2;
    }
    if(smith){
      // Riveted armour panels and a raised shield with a gilded chevron.
      for(const s of [-1,1]){
        for(const z of [-1.1,-.55,0,.55,1.1])
          part(g,iron,1.946*s,.58,z,.038,.77,.51);
        for(const y of [.55,1.58]){
          part(g,iron,s*1.22,y,1.48,.94,.78,.072);
          for(const dx of [-.382,.382]) for(const dy of [-.294,.294])
            part(g,gold,s*1.22+dx,y+dy,1.534,.056,.056,.045,sphere);
          for(let j=-1;j<=1;j++) part(g,walnut,s*1.22,y+j*.12,1.527,.5,.045,.035);
        }
        part(eaves,iron,s*1.69,2.56,1.63,.4,.47,.29);
        part(eaves,gold,s*1.69,2.8,1.63,.42,.07,.33);
        part(eaves,iron,s*1.69,2.92,1.63,.31,.23,.28);
      }
      part(eaves,iron,0,2.59,1.81,1.43,.61,.125);
      const shield=new T.Shape();
      shield.moveTo(-.43,.34);shield.lineTo(.43,.34);shield.lineTo(.35,-.13);
      shield.lineTo(0,-.48);shield.lineTo(-.35,-.13);shield.closePath();
      const relief=new T.ExtrudeGeometry(shield,{depth:.04,bevelEnabled:false});
      part(eaves,gold,0,2.63,1.88,1,1,1,relief);
      part(eaves,red,0,2.63,1.928,.84,.84,1,relief);
      for(const s of [-1,1]) bar(eaves,gold,[0,2.75,1.99],[.21*s,2.53,1.99],.058,cube);
      decal(eaves,"rose",0,2.55,2.012,.246,.246);
      for(const s of [-1,1]){
        for(let i=0;i<3;i++) bar(eaves,gold,[s*.43,2.43+i*.125,1.892],[s*(.56+i*.065),2.52+i*.125,1.892],.046);
      }
      lamp(g,-.81,1.75,1.69,.68);
    }else if(shop){
      const teal=material('cloth',0x13756d),linen=material('cloth',0xffdfa3);
      const valance=new T.Shape();
      valance.moveTo(-.27,0);valance.lineTo(-.27,-.09);
      valance.bezierCurveTo(-.24,-.32,.24,-.32,.27,-.09);
      valance.lineTo(.27,0);valance.closePath();
      const scallop=new T.ExtrudeGeometry(valance,{depth:.036,bevelEnabled:false,curveSegments:8});
      for(let i=-3;i<=3;i++){
        const m=i%2?teal:linen;
        part(eaves,m,i*.54,2.17,2.02,.54,.08,.96).rotation.x=.26;
        part(eaves,m,i*.54,2.086,2.472,1,1,1,scallop);
        bar(eaves,gold,[i*.54-.26,2.084,2.515],[i*.54+.26,2.084,2.515],.023);
      }
      for(const s of [-1,1]){
        part(g,walnut,1.22*s,.69,1.53,1.04,.154,.37);
        for(const y of [.21,.45]) part(g,oak,s*1.24,y,1.5,1.01,.2,.129);
        for(let i=0;i<4;i++) for(let j=0;j<2;j++){
          const fruit=[red,gold,teal][(i+j+(s>0?1:0))%3];
          part(g,fruit,1.22*s+(i-1.5)*.215,.87+j*.132,1.613,.203,.194,.2,sphere);
        }
        part(g,walnut,1.22*s,.8,1.71,1.05,.098,.05);
        bar(eaves,walnut,[1.79*s,1.58,1.51],[1.79*s,2.05,2.45],.089);
      }
      part(eaves,walnut,0,2.76,1.72,1.66,.57,.12);
      for(const s of [-1,1]){
        part(eaves,gold,0,2.76+s*.24,1.79,1.57,.037,.034);
        bar(eaves,gold,[s*.38,2.64,1.82],[s*.38,2.87,1.82],.28);
        for(const y of [2.68,2.74,2.8]) part(eaves,walnut,s*.38,y,1.964,.22,.016,.01);
      }
      decal(eaves,'rose',0,2.75,1.82,.41,.41);
    }else{
      for(const s of [-1,1]){
        decal(g,'glass',1.23*s,1.36,1.51,.83,1.33);
        part(g,walnut,s*1.23,.71,1.555,.97,.106,.23);
        lamp(g,s*.62,1.79,1.72,.56);
        // Small portholes on the end walls.
        ring(g,gold,s*1.969,1.44,.57,.36,.049).rotation.y=pi/2;
        part(g,light,s*1.954,1.44,.57,.65,.024,.65,rod).rotation.z=pi/2;
        part(g,walnut,s*1.98,1.44,.57,.039,.62,.045);
      }
      part(eaves,walnut,-.87,3.01,0,.41,.93,.44);
      part(eaves,iron,-.87,3.48,0,.55,.15,.55);
      for(let i=0;i<3;i++){
        const fabric=material('cloth',[0xe9cf9b,0x739baa,0xb4383e][i]);
        part(g,fabric,-1.22,.82+i*.113,1.57,.67-i*.073,.105,.205);
      }
      for(const x of [.96,1.27,1.51]){
        part(g,oak,x,.895,1.59,.22,.28,.21,rod);
        for(const s of [-1,1]) part(g,material('plain',0x537940),x+.044*s,1.11,1.59,.092,.23,.09,sphere).rotation.z=-s*.51;
      }
      ring(g,gold,0,1.29,1.53,.204,.031);
      decal(g,'rose',0,1.29,1.55,.32,.32);
    }
  }

  const drill=scene.getObjectByName('training') as T.Group;
  for(let i=-5;i<=5;i++) part(drill,i%2?oak:walnut,i*.285,.074,0,.278,.025,3.86);
  for(const z of [-1,1]){
    part(drill,red,0,.095,z*1.85,3.19,.016,.14);
    part(drill,iron,.51,.165,z,.54,.18,.55);
    bar(drill,walnut,[.54,.11,z-.43],[.54,.74,z],.085);
    bar(drill,walnut,[.54,.11,z+.43],[.54,.74,z],.085);
    ring(drill,walnut,.46,1.36,z,.594,.044).rotation.y=pi/2;
  }
  for(const x of [-1.36,-.94]) part(drill,gold,x,.094,0,.03,.012,3.5);
  const hatch=scene.getObjectByName('hatch') as T.Group;
  for(const s of [-1,1]){
    part(hatch,iron,.94*s,.228,0,.128,.061,2.26);
    for(const q of [-1,1]){
      part(hatch,gold,.94*s,.265,.912*q,.068,.038,.068,sphere);
      part(hatch,iron,.55*s,.231,q*.84,.18,.055,.45);
      bar(hatch,gold,[s*.55-.133,.278,q*1.01],[s*.55+.133,.278,q*1.01],.09);
    }
    ring(hatch,gold,s*.242,.264,0,.12,.027).rotation.x=pi/2;
  }
  const scope=scene.getObjectByName('lookout') as T.Group;
  ring(scope,gold,0,.266,0,1.59,.025).rotation.x=pi/2;
  bar(scope,iron,[0,1.462,-.79],[0,1.494,-.662],.19);
  bar(scope,gold,[0,1.46,-.806],[0,1.469,-.77],.232);
  bar(scope,iron,[0,1.452,-.825],[0,1.46,-.806],.154);
  for(const s of [-1,1]){
    bar(scope,walnut,[s*.48,.26,.21],[0,1.34,0],.114);
    bar(scope,gold,[s*.48,.26,.21],[s*.427,.38,.18],.151);
  }
  bar(scope,walnut,[0,.26,-.44],[0,1.34,0],.124);
  for(const z of [-.61,-.19,.31,.62,.97]){
    const y=1.656+.25*z;
    bar(scope,gold,[0,y,z],[0,y+.021,z+.084],z>.5?.413:.306);
  }
  bar(scope,material('iron',0x37788b),[0,1.92,1.052],[0,1.926,1.074],.32);
}
