import {handleMenuKey,menuEntry} from '../../menu-input';
import type {FacilitySession} from './facility-menus';

// Opt-in dev fixture. No game screen, profile or save modules are mounted.
export function testFacilityMenu({name,close,signal}:FacilitySession){
  const dialog=document.createElement('dialog');
  const label=document.createElement('p'),button=document.createElement('button');
  dialog.className='facility-test';
  const tag=document.createElement('small');
  tag.textContent='항해실 · 진입 테스트';
  label.textContent='항해실 들어가기';
  button.textContent='로비로 돌아가기';
  dialog.setAttribute('aria-label',name+' 연동 테스트');
  dialog.append(tag,label,button);
  signal.addEventListener('abort',()=>{dialog.close();dialog.remove()},{once:true});
  button.addEventListener('click',close,{signal});
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()},{signal});
  dialog.addEventListener('close',close,{signal});
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();close();return}
    handleMenuKey(e,dialog);
  },{signal});
  document.body.append(dialog);
  dialog.showModal();
  menuEntry(dialog)?.focus();
}
