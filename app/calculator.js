(()=>{
 let panel,opened=false,mode='graphing',geometry=null,gesture=null,maximized=false,restoreGeometry;
 const frames=new Map(),minimum=()=>({w:Math.min(320,innerWidth-16),h:Math.min(360,innerHeight-16)});
 function examLayout(visible){
  const exam=document.querySelector('.bb-exam');if(!exam)return;
  exam.classList.toggle('bb-calculator-open',Boolean(visible&&!maximized));
  exam.classList.toggle('bb-calculator-adjusting',Boolean(gesture));
  if(!visible||maximized||!geometry)return;
  let left=0,right=0,bottom=0;
  if(innerWidth<1000){const footer=exam.querySelector('.bb-footer')?.getBoundingClientRect().height||65;bottom=innerHeight-footer-geometry.y+12;}
  else if(geometry.x>=innerWidth-geometry.x-geometry.w)right=innerWidth-geometry.x+12;
  else left=geometry.x+geometry.w+12;
  exam.style.setProperty('--calculator-question-left',left+'px');exam.style.setProperty('--calculator-question-right',right+'px');exam.style.setProperty('--calculator-question-bottom',bottom+'px');
 }
 function fit(){
  if(!geometry)geometry={w:Math.min(720,innerWidth-24),h:Math.min(600,innerHeight-100),x:Math.max(12,innerWidth-744),y:Math.min(88,innerHeight/5)};
  const min=minimum();geometry.w=Math.max(min.w,Math.min(geometry.w,innerWidth-16));geometry.h=Math.max(min.h,Math.min(geometry.h,innerHeight-16));
  geometry.x=Math.max(8,Math.min(geometry.x,innerWidth-geometry.w-8));geometry.y=Math.max(8,Math.min(geometry.y,innerHeight-geometry.h-8));
  if(maximized)Object.assign(geometry,{x:8,y:8,w:innerWidth-16,h:innerHeight-16});
  else if(opened&&document.querySelector('.bb-exam')){
   if(innerWidth<1000){
    const exam=document.querySelector('.bb-exam'),header=exam.querySelector('.bb-header')?.getBoundingClientRect().height||80,footer=exam.querySelector('.bb-footer')?.getBoundingClientRect().height||65;
    geometry.w=innerWidth-16;geometry.x=8;geometry.h=Math.min(geometry.h,Math.max(240,(innerHeight-header-footer)*.48));geometry.y=innerHeight-footer-geometry.h-8;
   }else{
    geometry.w=Math.min(geometry.w,innerWidth-400);
    geometry.x=Math.min(geometry.x,innerWidth-geometry.w-8);
    if(Math.max(geometry.x,innerWidth-geometry.x-geometry.w)<380)geometry.x=geometry.x+geometry.w/2>=innerWidth/2?innerWidth-geometry.w-8:8;
   }
  }
  if(panel){Object.assign(panel.style,{left:geometry.x+'px',top:geometry.y+'px',width:geometry.w+'px',height:geometry.h+'px'});const button=panel.querySelector('[data-calc-maximize]');button.setAttribute('aria-label',maximized?'Restore calculator size':'Maximize calculator');button.title=button.getAttribute('aria-label');}
  examLayout(opened&&Boolean(document.querySelector('[data-calculator-toggle]'))&&!document.querySelector('dialog[open]'));
 }
 function select(next){
  mode=next;
  if(!frames.has(mode)){
   const frame=document.createElement('iframe');frame.src='https://www.desmos.com/testing/collegeboard/'+mode;frame.title='Desmos College Board '+mode+' calculator';frame.allow='clipboard-write';frame.referrerPolicy='strict-origin-when-cross-origin';
   frame.addEventListener('load',()=>{frame.dataset.loaded='true';});panel.querySelector('.calculator-content').append(frame);frames.set(mode,frame);
  }
  frames.forEach((frame,key)=>frame.hidden=key!==mode);
  panel.querySelectorAll('[data-calc-mode]').forEach(tab=>{tab.setAttribute('aria-selected',String(tab.dataset.calcMode===mode));tab.tabIndex=tab.dataset.calcMode===mode?0:-1;});
  panel.querySelector('.calculator-external').href='https://www.desmos.com/testing/collegeboard/'+mode;
 }
 function build(){
  panel=document.createElement('section');panel.className='calculator-window';panel.id='dosprep-calculator';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','false');panel.setAttribute('aria-labelledby','calculator-title');
  panel.innerHTML=`<div class="calculator-titlebar"><span id="calculator-title" tabindex="0" aria-label="Calculator window. Use arrow keys to move.">▦ Calculator</span><div><button data-calc-maximize aria-label="Maximize calculator" title="Maximize calculator">⛶</button><button data-calc-close aria-label="Close calculator" title="Close calculator">✕</button></div></div><div class="calculator-tabs" role="tablist" aria-label="Calculator type"><button role="tab" data-calc-mode="graphing">Graphing</button><button role="tab" data-calc-mode="scientific">Scientific</button><a class="calculator-external" target="_blank" rel="noopener" aria-label="Open calculator in a new tab" title="Open in a new tab">↗</a></div><div class="calculator-content"></div><div class="calculator-help">College Board version · Drag the title bar to move · Drag an edge to resize</div>${['n','ne','e','se','s','sw','w','nw'].map(edge=>`<span class="calculator-resize resize-${edge}" data-calc-resize="${edge}" ${edge==='se'?'tabindex="0" role="button" aria-label="Resize calculator. Use arrow keys; hold Shift for larger steps."':''}></span>`).join('')}`;
  document.body.append(panel);fit();select(mode);
  panel.addEventListener('click',event=>{
   if(event.target.closest('[data-calc-close]'))close();
   const tab=event.target.closest('[data-calc-mode]');if(tab)select(tab.dataset.calcMode);
   if(event.target.closest('[data-calc-maximize]')){
    if(!maximized){restoreGeometry={...geometry};maximized=true;}else{maximized=false;geometry={...restoreGeometry};}
    const button=panel.querySelector('[data-calc-maximize]');button.setAttribute('aria-label',maximized?'Restore calculator size':'Maximize calculator');button.title=button.getAttribute('aria-label');fit();
   }
  });
  panel.addEventListener('keydown',event=>{
   if(event.key==='Escape'){event.preventDefault();close();return;}
   const tab=event.target.closest('[data-calc-mode]');if(tab&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();select(event.key==='Home'?'graphing':event.key==='End'?'scientific':mode==='graphing'?'scientific':'graphing');panel.querySelector(`[data-calc-mode="${mode}"]`).focus();return;}
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||(!event.target.matches('[data-calc-resize]')&&event.target.id!=='calculator-title'))return;
   event.preventDefault();const step=event.shiftKey?20:5,dx=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,dy=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;
   maximized=false;if(event.target.id==='calculator-title'){geometry.x+=dx;geometry.y+=dy;}else{geometry.w+=dx;geometry.h+=dy;}fit();
  });
  panel.addEventListener('pointerdown',event=>{
   if(event.button!==0||event.target.closest('button,a,iframe'))return;
   const edge=event.target.closest('[data-calc-resize]')?.dataset.calcResize;
   if(!edge&&!event.target.closest('.calculator-titlebar'))return;
   event.preventDefault();maximized=false;gesture={edge,x:event.clientX,y:event.clientY,start:{...geometry}};panel.setPointerCapture(event.pointerId);panel.classList.add('calculator-moving');
  });
  panel.addEventListener('pointermove',event=>{
   if(!gesture)return;const {edge,start}=gesture,dx=event.clientX-gesture.x,dy=event.clientY-gesture.y,min=minimum();
   if(!edge){geometry.x=start.x+dx;geometry.y=start.y+dy;}else{
    let left=start.x,right=start.x+start.w,top=start.y,bottom=start.y+start.h;
    if(edge.includes('w'))left=Math.max(8,Math.min(start.x+dx,right-min.w));
    if(edge.includes('e'))right=Math.min(innerWidth-8,Math.max(start.x+start.w+dx,left+min.w));
    if(edge.includes('n'))top=Math.max(8,Math.min(start.y+dy,bottom-min.h));
    if(edge.includes('s'))bottom=Math.min(innerHeight-8,Math.max(start.y+start.h+dy,top+min.h));
    Object.assign(geometry,{x:left,y:top,w:right-left,h:bottom-top});
   }fit();
  });
  const end=()=>{gesture=null;panel.classList.remove('calculator-moving');sync();};panel.addEventListener('pointerup',end);panel.addEventListener('pointercancel',end);panel.addEventListener('lostpointercapture',end);
 }
 function sync(){
  const buttons=[...document.querySelectorAll('[data-calculator-toggle]')],visible=opened&&buttons.length&&!document.querySelector('dialog[open]');
  if(panel)panel.hidden=!visible;
  examLayout(visible);
  buttons.forEach(button=>{const expanded=String(Boolean(visible));if(button.getAttribute('aria-expanded')!==expanded)button.setAttribute('aria-expanded',expanded);button.setAttribute('aria-controls','dosprep-calculator');});
 }
 function close(){opened=false;sync();document.querySelector('[data-calculator-toggle]')?.focus();}
 document.addEventListener('click',event=>{if(!event.target.closest('[data-calculator-toggle]'))return;opened=!opened;if(opened&&!panel)build();fit();sync();if(opened)panel.querySelector('[data-calc-close]').focus();});
 new MutationObserver(sync).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});window.addEventListener('resize',fit);
})();
