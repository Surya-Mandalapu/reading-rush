(function(){
 'use strict';
 const queueKey='dosprep-answer-queue';
 const normalizeEvent=event=>event.mode==='solo'&&/_retry_\d+$/.test(event.id)?{...event,timing:false,seconds:0,correct:false}:event;
 let queue=[],sink=null,sending=false,retryTimer=null,clock=null;
 const clocks=new Map();
 try{queue=JSON.parse(localStorage.getItem(queueKey)||'[]').filter(e=>Date.now()-e.queuedAt<86400000).slice(-100).map(normalizeEvent);}catch{}
 function save(){try{localStorage.setItem(queueKey,JSON.stringify(queue));}catch{}}
 function flush(){if(clock?.since!==null&&clock?.since!==undefined){clock.ms+=Math.max(0,Date.now()-clock.since);clock.since=null;}}
 function resumeClock(){if(clock&&!clock.paused&&!document.hidden&&clock.since===null)clock.since=Date.now();}
 function enqueue(event){
  if(window.DOSPREP_TEST_MODE)return;
  event=normalizeEvent(event);
  if(!queue.some(item=>item.id===event.id)){queue.push({...event,version:2,queuedAt:Date.now()});queue=queue.slice(-100);save();}drain();
 }
 async function drain(){
  if(!sink||sending||!navigator.onLine)return;sending=true;clearTimeout(retryTimer);
  try{while(queue.length){const item=queue[0];await sink(item);queue=queue.filter(e=>e.id!==item.id);save();}}
  catch(error){console.warn('Community contribution pending:',error.code||error.message);retryTimer=setTimeout(drain,30000);}finally{sending=false;}
 }
 function record(id,questionId,correct,mode,actualSeconds=Infinity){
  const matching=clock?.id===id;if(matching)flush();const seconds=matching?Math.max(1,Math.round(Math.min(clock.ms/1000,actualSeconds))):0;
  const timing=matching&&seconds>=1&&seconds<=7200;if(matching)clock=null;clocks.delete(id);
  enqueue({id,questionId,mode,timing,seconds:timing?seconds:0,correct:timing?Boolean(correct):false});
 }
 window.DosPrepAnswerEvents={
  begin(id,questionId){if(clock?.id===id){clock.paused=false;resumeClock();return;}flush();if(clock)clocks.set(clock.id,clock);clock=clocks.get(id)||{id,questionId,ms:0,since:null,paused:false};clock.paused=false;resumeClock();},
  pause(){flush();if(clock)clock.paused=true;},
  resume(){if(clock)clock.paused=false;resumeClock();},
  solo(id,questionId,correct,actualSeconds){record(id,questionId,correct,'solo',actualSeconds);},
  live(id,questionId,correct){record(id,questionId,correct,'live');},
  setSink(fn){sink=fn;drain();},drain
 };
 document.addEventListener('visibilitychange',()=>{flush();resumeClock();});window.addEventListener('online',drain);
})();
