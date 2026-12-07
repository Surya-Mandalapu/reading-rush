import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {getAuth,signInAnonymously,connectAuthEmulator,setPersistence,browserLocalPersistence} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import {getFirestore,connectFirestoreEmulator,doc,collection,getDoc,getDocs,onSnapshot,runTransaction,writeBatch,serverTimestamp,Timestamp,arrayUnion,arrayRemove} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
import {escapeHTML as esc,numericValue,isCorrect,shuffled,roomCode,LIVE_ROUND_MS,answerPoints} from './live-utils.js';

import {createLiveHistory,freshQuestions} from './live-question-history.js';
import {roundNotes,saveNotes,livePassage,bindLiveHighlights,liveStreak,revealedStreaks} from './live-study-ui.js';

const root=document.getElementById('live-app'),status=document.getElementById('live-status'),bank=window.QUESTIONS;
const byId=new Map(bank.map(q=>[q.id,q]));
const firebaseApp=getApps().length?getApp():initializeApp(window.DOSPREP_CONFIG.firebase);
const auth=getAuth(firebaseApp),db=getFirestore(firebaseApp,'dosprep-rooms');
if(window.DOSPREP_CONFIG.liveEmulator&&['localhost','127.0.0.1'].includes(location.hostname)){
 connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080);
}
let uid,code='',room=null,players=[],responses=[],responsesReady=false,ownResponse=null,selection='',busy=false,connected=navigator.onLine,autoRevealing=false;
let unsubscribers=[],answerUnsubscribe=null,answerKey='',scores=new Map(),scoreLoading='',errorText='';
const roundClocks=new Map(),streaks=new Map(),celebrated=new Set();
let scoreRound=-1;
const notesKey=()=>`${code}:${room.createdAt.toMillis()}:${room.round}:${uid}`;
const selectingPassage=bindLiveHighlights(root);
let deferredRender;
let clockStarting=false,liveHistory;
const publishedExclusions=new Set();
function refreshExclusions(){
 if(!room||room.state!=='lobby'||!liveHistory||room.owner!==uid&&!room.memberIds.includes(uid))return;
 const key=code+':'+room.createdAt.toMillis()+':'+liveHistory.ids().length;
 if(publishedExclusions.has(key))return;publishedExclusions.add(key);
 liveHistory.publish(code).catch(()=>{publishedExclusions.delete(key);notify('Reconnect to refresh your question history before this quiz starts.',true);});
}
function rememberLiveQuestion(){if(liveHistory&&room&&['question','reveal'].includes(room.state))liveHistory.remember(room.questionIds[room.round]).catch(()=>notify('Question history is saved on this device. Reconnect before starting another quiz.',true));}
const timeExpired=()=>Boolean(room?.roundStartedAt&&Date.now()>=room.roundStartedAt.toMillis()+LIVE_ROUND_MS);
const settings={subject:'Reading and Writing',category:'All',difficulty:'All',count:10,play:false,name:''};
const imageList=(paths,label)=>paths.map(src=>`<img class="pdf-img" src="${esc(src)}${label.startsWith('Answer')?'?v=choice-layout-2':''}" alt="${esc(label)}" draggable="false">`).join('');
const roomRef=()=>doc(db,'rooms',code);
const responseRef=(round,user=uid)=>doc(db,'rooms',code,'rounds',String(round),'answers',user);
const isHost=()=>room?.owner===uid;
const hasAnswered=()=>room?.answeredIds.includes(uid);
function notify(message,error=false){errorText=message;status.textContent=message;status.classList.toggle('error',error);}
function report(error){
 console.error('Live quiz:',error.code||'',error.message);
 const text=error.code==='permission-denied'?'This room is unavailable, has expired, or the action is no longer allowed.':error.code==='unavailable'?'Connection interrupted. Reconnect to continue.':error.message||'Something went wrong. Try again.';
 notify(text,true);
}
function forgetRoom(){
 unsubscribers.forEach(stop=>stop());unsubscribers=[];answerUnsubscribe?.();answerUnsubscribe=null;answerKey='';room=null;code='';players=[];responses=[];ownResponse=null;scores.clear();streaks.clear();celebrated.clear();scoreRound=-1;roundClocks.clear();selection='';scoreLoading='';
 try{localStorage.removeItem('dosprep-live-room');}catch{}history.replaceState(null,'',location.pathname);render();
}
function categories(){return [...new Set(bank.filter(q=>q.subject===settings.subject).map(q=>q.domain))];}
function questionPool(){return bank.filter(q=>q.subject===settings.subject&&(settings.category==='All'||q.domain===settings.category)&&(settings.difficulty==='All'||q.difficulty===settings.difficulty));}
function renderEntry(){
 const invite=location.hash.slice(1).replace(/[^A-Z2-9]/gi,'').toUpperCase().slice(0,6);
 root.innerHTML=`<main class="live-home"><span class="eyebrow">Study together</span><h1>Your next rush.<br>With your people.</h1><p class="muted">Same questions. Private answers. A shared reveal.</p><div class="live-entry-grid"><section class="card"><h2>Join a room</h2><p>Get the code from your host. No account needed.</p><form id="join-room"><label for="join-code">Room code</label><input id="join-code" name="code" maxlength="6" pattern="[A-Za-z2-9]{6}" required autocomplete="off" autocapitalize="characters" value="${esc(invite)}" placeholder="ABC234"><label for="join-name">Your nickname</label><input id="join-name" name="name" maxlength="24" required autocomplete="nickname" placeholder="What should we call you?"><button class="primary" ${busy||!connected?'disabled':''}>Join room →</button></form></section><section class="card"><h2>Host a live quiz</h2><p>Choose a set, share the code, then start when everyone is here.</p><form id="create-room"><label for="live-subject">Subject</label><select id="live-subject"><option>Reading and Writing</option><option>Math</option></select><label for="live-category">Category</label><select id="live-category"><option value="All">All categories</option>${categories().map(d=>`<option ${d===settings.category?'selected':''}>${esc(d)}</option>`).join('')}</select><label for="live-difficulty">Difficulty</label><select id="live-difficulty">${['All','Easy','Medium','Hard'].map(d=>`<option ${d===settings.difficulty?'selected':''}>${d}</option>`).join('')}</select><label for="live-count">Questions</label><select id="live-count">${[5,10,20].map(n=>`<option value="${n}" ${n===settings.count?'selected':''}>${n} questions</option>`).join('')}</select><label class="check live-play"><input id="host-plays" type="checkbox" ${settings.play?'checked':''}>I want to answer too</label><label for="host-name">Host nickname ${settings.play?'':'(optional)'}</label><input id="host-name" maxlength="24" ${settings.play?'required':''} value="${esc(settings.name)}" placeholder="Your nickname"><button class="primary" ${busy||!connected?'disabled':''}>Create room →</button></form></section></div><p class="live-footnote">Up to 20 players · 20 questions · 100–200 points per correct answer<br>Questions are new to everyone in the room. If a category runs out, broaden your filters. Rooms accept new players until the host starts. Answers lock after submission. 100 seconds per question. Faster correct answers earn more points.</p></main>`;
 document.getElementById('live-subject').value=settings.subject;window.DosPrepExam.afterRender();
}
function roster(){
 return room.memberIds.map(id=>{const p=players.find(p=>p.uid===id);return `<li><span class="player-avatar" aria-hidden="true">${esc((p?.name||'?').slice(0,1).toUpperCase())}</span><span>${esc(p?.name||'Joining…')}${id===uid?' <small>(you)</small>':''}</span><span class="player-status">${room.state==='question'?(room.answeredIds.includes(id)?'✓ Answered':'Thinking…'):''}</span>${isHost()&&room.state==='lobby'&&id!==uid?`<button class="remove-player" data-remove-player="${esc(id)}" aria-label="Remove ${esc(p?.name||'player')}">Remove</button>`:''}</li>`;}).join('');
}
function roomHeading(){return `<div class="live-room-heading"><div><span class="eyebrow">${esc(room.subject)} · Live Quiz</span><h1>${room.state==='lobby'?'Your room is ready.':room.state==='finished'?'Every round is progress.':`Question ${room.round+1} of ${room.questionIds.length}`}</h1></div><div class="room-code-block"><span>ROOM CODE</span><strong id="room-code">${code}</strong><button data-live-action="copy">Copy invite link</button></div></div>`;}
function renderLobby(){
 return `<main class="live-room">${roomHeading()}<div class="live-lobby-grid"><section class="card"><h2>Who's in? <span class="muted">${room.memberIds.length}/20</span></h2><ul class="live-roster">${roster()||'<li class="muted">Waiting for your first player…</li>'}</ul></section><section class="card"><h2>${isHost()?'Ready when you are.':'Make yourself comfortable.'}</h2><p>${room.questionIds.length} ${esc(room.subject)} questions · ${esc([...new Set(room.questionIds.map(id=>byId.get(id)?.difficulty).filter(Boolean))].join(' / '))}. Everyone sees the same question and answers privately. The final set is chosen at the start, excluding questions already seen by anyone in the room.</p><p class="muted">Each question has 100 seconds. Once everyone answers or time runs out, the room reveals each player's choice and whether it was correct. The host can reveal early if someone is away.</p>${isHost()?`<button class="primary" data-live-action="start" ${busy||!room.memberIds.length||!connected?'disabled':''}>Start quiz →</button><p class="muted">${room.memberIds.includes(uid)?'You are playing too.':'You are hosting as a spectator.'}</p>`:'<p class="waiting-label" role="status">Waiting for the host to start…</p>'}<button data-live-action="leave">${isHost()?'Close room':'Leave lobby'}</button></section></div></main>`;
}
function currentResults(q){
 return `<section class="card live-reveal"><span class="eyebrow">The reveal</span><h2>Correct answer: ${esc(q.correct)}</h2><p class="muted">Every submitted answer is now visible.</p><ul class="answer-reveal-list">${room.roundPlayers.map(id=>{const p=players.find(p=>p.uid===id),answer=responses.find(a=>a.uid===id),correct=isCorrect(q,answer?.answer);return `<li class="${correct?'answer-right':'answer-wrong'}"><span>${esc(p?.name||'Player')}${id===uid?' (you)':''}</span><strong>${answer?esc(answer.answer):'No answer'}</strong><span>${correct?'✓ Correct':answer?'✕ Incorrect':'— Unanswered'} · +${answerPoints(q,answer,roundClocks.get(room.round))} pts</span></li>`;}).join('')}</ul><details><summary>Show explanation</summary>${imageList(q.explanation,'College Board answer explanation')}</details></section>`;
}
function leaderboard(){
 const rows=room.memberIds.map(id=>({uid:id,name:players.find(p=>p.uid===id)?.name||'Player',points:scores.get(id)||0})).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
 return `<section class="card live-leaderboard"><h2>Leaderboard</h2><p class="muted">100 base points + up to 100 speed bonus for correct answers. Wrong or unanswered: 0 points.</p><ol>${rows.map(p=>`<li style="--row-delay:${Math.min(rows.indexOf(p),10)*40}ms"><span>${esc(p.name)}${p.uid===uid?' (you)':''}</span><div class="live-player-score">${liveStreak(streaks.get(p.uid)||0,scoreRound===room.round&&Boolean(streaks.get(p.uid))&&!celebrated.has(p.uid+':'+room.round))}<strong>${p.points} <small>pts</small></strong></div></li>`).join('')}</ol></section>`;
}
function renderQuestion(){
 const q=byId.get(room.questionIds[room.round]);if(!q)return '<main><h1>Question unavailable</h1><p>Refresh to load the latest question library.</p></main>';
 if(window.DosPrepExam.prepare(q,()=>{if(room&&room.questionIds[room.round]===q.id)render();}))return window.DosPrepExam.loading(q,room.round,room.questionIds.length,{live:true,timerId:'live-timer'});
 const revealing=room.state==='reveal',participant=room.roundPlayers.includes(uid),answered=hasAnswered(),locked=answered||revealing||!participant||busy||!connected||!room.roundStartedAt||timeExpired(),bb=window.DosPrepExam;
 const scratch=roundNotes(notesKey()),content=bb.content(q,[...scratch.marks],notesKey()),math=q.subject==='Math';
 const choiceView=q.type==='numeric'?`<div class="card bb-numeric-input"><label for="live-answer">Your answer</label><p class="muted">Enter a number, decimal, or fraction.</p><input id="live-answer" maxlength="80" autocomplete="off" value="${esc(ownResponse?.answer||selection)}" ${locked?'disabled':''} aria-describedby="live-answer-hint"><small id="live-answer-hint">Examples: 12, -0.5, 2/3</small></div>`:`<div class="choices">${'ABCD'.split('').map(k=>`<div class="choice-row"><div class="choice-box"><button data-live-choice="${k}" class="choice ${!revealing&&scratch.eliminated.has(k)?'eliminated':''} ${selection===k||ownResponse?.answer===k?'chosen':''} ${revealing&&q.correct===k?'correct':''}" ${locked?'disabled':''} aria-pressed="${selection===k||ownResponse?.answer===k}" aria-label="Answer ${k}"><span class="letter">${k}</span><div class="choice-content">${(window.DosPrepExam.choice(q,k)||imageList(q.choices[k],'Answer choice '+k))}</div></button></div>${!revealing&&participant?`<button data-live-eliminate="${k}" class="eliminate" ${locked?'disabled':''} aria-pressed="${scratch.eliminated.has(k)}" aria-label="${scratch.eliminated.has(k)?'Restore':'Cross out'} answer ${k}">${scratch.eliminated.has(k)?'↶':'⊘'}</button>`:''}</div>`).join('')}</div>`;
 const highlightTools='<div class="highlight-tools"><span class="auto-highlight-label">Select text to highlight</span><button data-live-clear-highlights>Clear highlights</button><small>Highlights, review marks, and crossed-out choices stay private.</small></div><div id="live-highlight-status" role="status"></div>';
 const more=`${room.memberIds.includes(uid)?liveStreak(streaks.get(uid)||0):''}<p class="bb-question-details">${esc(q.skill)} · ${esc(q.difficulty)}<br>ID ${esc(q.id)}<br>Room code <b>${code}</b></p><p role="status">${revealing?'Answers revealed':room.answeredIds.length+' / '+room.roundPlayers.length+' answered'}</p><button data-live-action="copy">Copy invite link</button>${isHost()?`<div class="bb-live-host-tools">${revealing?`<button data-live-action="host-next" ${busy||!connected?'disabled':''}>${room.round+1===room.questionIds.length?'Finish quiz':'Next question'}</button>`:`<button data-live-action="reveal" ${busy||!connected?'disabled':''}>Reveal now</button>`}<button data-live-action="end">End quiz</button></div>`:''}${math?highlightTools:''}`;
 const menu=`<h2>Live Quiz · Room ${code}</h2><p>Everyone moves through the same questions together.</p><div class="bb-question-grid">${room.questionIds.map((id,i)=>`<button class="${i<room.round?'answered':''} ${i===room.round?'current':''}" disabled aria-label="Question ${i+1}">${i+1}</button>`).join('')}</div><p>${room.answeredIds.length} of ${room.roundPlayers.length} players answered this question.</p>`;
 const next=revealing?`<button class="primary" data-live-action="${isHost()?'next':'waiting'}" ${!isHost()||busy||!connected?'disabled':''}>Next</button>`:`<button class="primary" data-live-action="answer" ${locked||!validSelection(q)?'disabled':''}>${answered?'Submitted':'Next'}</button>`;
 return `<div class="bb-exam live-game ${scratch.eliminationMode?'bb-elimination-mode':''}">${bb.header({subject:q.subject,timerId:'live-timer',more,highlights:math?'':highlightTools,live:true})}<main class="bb-body study ${!content.split?'bb-math-body':''}"><p hidden>${esc(q.skill)} · ${esc(q.difficulty)} · ID ${esc(q.id)}</p>${content.split?bb.expanders():''}${math?(q.type==='numeric'?bb.numericDirections():''):`<section class="bb-source-pane passage" aria-label="Passage">${content.source}</section>`}<section class="bb-answer-pane" aria-label="Question and answer">${bb.meta({number:room.round+1,flagged:Boolean(scratch.flagged),flag:'data-live-flag'})}${math?`<div class="bb-math-source">${content.source}</div>`:`<div class="bb-stem">${content.stem}</div>`}<div class="live-answer-area">${participant||revealing||q.type!=='numeric'?choiceView:''}${revealing?(responsesReady?currentResults(q):'<p class="waiting-label" role="status">Loading the reveal…</p>'):participant?`<p class="bb-live-note live-answer-note" role="status">${answered?'Your answer is private until the reveal. Waiting for the others…':'Your answer locks when you submit. Nobody else can see it before the reveal.'}</p>`:'<p class="bb-live-note">You are hosting as a spectator. Player choices stay private until the reveal.</p>'}</div>${revealing?leaderboard():''}${revealing&&!isHost()?'<p class="waiting-label" role="status">Waiting for the host to continue…</p>':''}</section></main>${bb.footer({name:players.find(p=>p.uid===uid)?.name||'DosPrep Live',index:room.round,total:room.questionIds.length,back:'<button disabled>Back</button>',next,menu,extra:`<small>Room ${code}</small>`})}</div>`;
}

function render(){
 clearTimeout(deferredRender);
 // Other players' answer/status updates must not interrupt a selection drag.
 if(room?.state==='question'&&root.querySelector('.document')?.dataset.liveNotes===notesKey()&&selectingPassage()){deferredRender=setTimeout(render,100);return;}
 const active=document.activeElement,restore=active?.id==='live-answer'?{start:active.selectionStart,end:active.selectionEnd}:null;
 if(!room){renderEntry();return;}
 if(room.state==='lobby')root.innerHTML=renderLobby();
 else if(room.state==='finished')root.innerHTML=`<main class="live-room">${roomHeading()}${leaderboard()}<p class="muted">Quiz complete. Thanks for studying together.</p><div class="toolbar">${isHost()?'<button data-live-action="delete">Delete room & answers</button>':''}<button class="primary" data-live-action="back">Back to Live Quiz</button></div></main>`;
 else {root.innerHTML=renderQuestion();readyLiveTiming();}
 if(scoreRound===room?.round&&['reveal','finished'].includes(room.state))room.memberIds.forEach(id=>celebrated.add(id+':'+room.round));
 window.DosPrepExam.afterRender();
 root.querySelector('[data-bb-eliminator]')?.setAttribute('aria-pressed',String(Boolean(room&&roundNotes(notesKey()).eliminationMode)));
 updateRoundTimer();
 if(restore){const input=document.getElementById('live-answer');if(input&&!input.disabled){input.focus();input.setSelectionRange(restore.start,restore.end);}}
}
function updateRoundTimer(){
 const timer=document.getElementById('live-timer');if(!timer||room?.state!=='question')return;
 const seconds=room.roundStartedAt?Math.max(0,Math.ceil((room.roundStartedAt.toMillis()+LIVE_ROUND_MS-Date.now())/1000)):null;
 timer.textContent=seconds===null?'Starting…':`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
 timer.classList.toggle('urgent',seconds!==null&&seconds<=10);
 if(seconds===0){
  root.querySelectorAll('[data-live-choice],[data-live-eliminate],#live-answer,[data-live-action="answer"]').forEach(el=>el.disabled=true);
  const note=root.querySelector('.live-answer-note');if(note)note.textContent='Time’s up. Revealing answers…';
  maybeReveal();
 }
}
setInterval(updateRoundTimer,200);
async function ensureRoundClock(){
 if(clockStarting||!room||room.state!=='question'||room.roundStartedAt||!connected)return;
 clockStarting=true;try{await changeRoom('clock');}catch(error){report(error);}finally{clockStarting=false;}
}
function liveAttemptId(){return `live_${code}_${room.createdAt.toMillis()}_${room.round}_${uid}`;}
function readyLiveTiming(){
 if(!room||room.state!=='question'||hasAnswered()||!room.roundPlayers.includes(uid)||!room.roundStartedAt||timeExpired())return;
 const id=liveAttemptId(),question=room.questionIds[room.round];
 if(window.DosPrepContent?.has(question)&&!window.NATIVE_QUESTIONS?.[question])return;
 const images=[...root.querySelectorAll('.bb-body img')];
 Promise.all(images.map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true});}))).then(()=>{
  if(room?.state==='question'&&!hasAnswered()&&!timeExpired()&&liveAttemptId()===id)window.DosPrepAnswerEvents?.begin(id,question);
 });
}
function validSelection(q){return q.type==='numeric'?numericValue(selection)!==null:'ABCD'.includes(selection)&&selection.length===1;}
function watchAnswers(){
 if(room.state==='lobby'){answerUnsubscribe?.();answerUnsubscribe=null;answerKey='';return;}
 const mode=room.state==='reveal'||room.state==='finished'?'public':'private',key=`${code}:${room.round}:${mode}`;
 if(answerKey===key)return;answerKey=key;answerUnsubscribe?.();responses=[];responsesReady=false;ownResponse=null;
 const watchedCode=code,round=room.round;
 const answerError=error=>{if(code===watchedCode&&room?.state!=='finished')report(error);};
 if(mode==='public')answerUnsubscribe=onSnapshot(collection(db,'rooms',code,'rounds',String(round),'answers'),{includeMetadataChanges:true},snapshot=>{
  if(code!==watchedCode||room?.round!==round||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;responses=snapshot.docs.map(d=>d.data());responsesReady=true;render();loadScores();
 },answerError);
 else answerUnsubscribe=onSnapshot(responseRef(round),snapshot=>{if(code!==watchedCode||room?.round!==round)return;ownResponse=snapshot.exists()?snapshot.data():null;render();},answerError);
}
async function loadScores(){
 if(!room||!['reveal','finished'].includes(room.state))return;
 const stamp=`${code}:${room.round}:${room.state}:${responses.length}`;if(scoreLoading===stamp)return;scoreLoading=stamp;
 const activeCode=code,round=room.round,ids=[...room.questionIds];
 try{
  const indexes=Array.from({length:round+1},(_,i)=>i);
  const [rounds,clocks]=await Promise.all([
   Promise.all(indexes.map(i=>getDocs(collection(db,'rooms',activeCode,'rounds',String(i),'answers')))),
   Promise.all(indexes.map(i=>roundClocks.has(i)?roundClocks.get(i):getDoc(doc(db,'rooms',activeCode,'rounds',String(i))).then(s=>s.exists()?s.data():null)))
  ]);
  if(code!==activeCode||room?.round!==round||!['reveal','finished'].includes(room.state))return;
  clocks.forEach((clock,i)=>roundClocks.set(i,clock));scores=new Map();streaks.clear();revealedStreaks(room.memberIds,rounds.map(snapshot=>snapshot.docs.map(d=>d.data())),ids,byId).forEach((count,id)=>streaks.set(id,count));scoreRound=round;
  const ownStreak=streaks.get(uid)||0,celebrationKey=`live:${code}:${room.createdAt.toMillis()}:${uid}`;
  if(ownStreak>=5&&ownStreak%5===0)window.DosPrepCelebrations?.burst(`${celebrationKey}:streak:${round}`);
  const ownCorrect=rounds.filter((snapshot,i)=>{const a=snapshot.docs.find(d=>d.data().uid===uid)?.data();return a&&byId.has(ids[i])&&isCorrect(byId.get(ids[i]),a.answer);}).length;
  if(room.state==='finished'&&round===ids.length-1&&ownCorrect/ids.length>.9)window.DosPrepCelebrations?.burst(`${celebrationKey}:complete`);
  rounds.forEach((snapshot,i)=>snapshot.forEach(d=>{const a=d.data();if(byId.has(ids[i]))scores.set(a.uid,(scores.get(a.uid)||0)+answerPoints(byId.get(ids[i]),a,clocks[i]));}));render();
 }catch(error){report(error);}
}
function watch(codeToWatch){
 unsubscribers.forEach(stop=>stop());answerUnsubscribe?.();unsubscribers=[];answerUnsubscribe=null;answerKey='';scores.clear();streaks.clear();celebrated.clear();scoreRound=-1;roundClocks.clear();scoreLoading='';selection='';code=codeToWatch;
 history.replaceState(null,'',location.pathname+'#'+code);try{localStorage.setItem('dosprep-live-room',code);}catch{}
 unsubscribers.push(onSnapshot(doc(db,'rooms',code),{includeMetadataChanges:true},snapshot=>{
  // Start protected reads only after the room's phase change is server-confirmed.
  if(snapshot.metadata.hasPendingWrites||snapshot.metadata.fromCache)return;
  if(!snapshot.exists()){forgetRoom();notify('This room has closed. You can create or join another one.');return;}
  const next=snapshot.data();if(next.owner!==uid&&!next.memberIds.includes(uid)){forgetRoom();notify('You left this room or the host removed you.');return;}
  if(room?.round!==next.round)selection='';room=next;rememberLiveQuestion();refreshExclusions();
  if(room.expiresAt.toMillis()<=Date.now()&&!isHost()){forgetRoom();notify('This room has expired.');return;}
  watchAnswers();render();if(['reveal','finished'].includes(room.state))loadScores();else {ensureRoundClock();maybeReveal();}
 },error=>{forgetRoom();report(error);}));
 unsubscribers.push(onSnapshot(collection(db,'rooms',code,'players'),snapshot=>{players=snapshot.docs.map(d=>({uid:d.id,...d.data()}));render();},error=>{if(error.code!=='permission-denied')report(error);}));
}
async function maybeReveal(){
 if(autoRevealing||!connected||!room||room.state!=='question'||!room.roundPlayers.length||(!timeExpired()&&(room.answeredIds.length!==room.roundPlayers.length||room.answeredIds.at(-1)!==uid)))return;
 autoRevealing=true;try{await changeRoom('auto-reveal');}catch(error){if(error.code!=='permission-denied')report(error);}finally{autoRevealing=false;}
}
async function changeRoom(action){
 if(action==='start'){await liveHistory.load();await liveHistory.publish(code);}
 const ref=roomRef();await runTransaction(db,async transaction=>{
  const snapshot=await transaction.get(ref);if(!snapshot.exists())throw Error('The room has closed.');const r=snapshot.data();
  if(action==='auto-reveal'){
   if(r.state==='question'&&r.roundPlayers.length&&(r.answeredIds.length===r.roundPlayers.length||(r.roundStartedAt&&Date.now()>=r.roundStartedAt.toMillis()+LIVE_ROUND_MS)))transaction.update(ref,{state:'reveal'});return;
  }
  const startRound=(round,legacy=false,questionIds=null)=>{
   transaction.update(ref,legacy?{roundStartedAt:serverTimestamp()}:{state:'question',round,roundPlayers:r.memberIds,answeredIds:[],roundStartedAt:serverTimestamp(),...(questionIds?{questionIds}:{})});
   transaction.set(doc(ref,'rounds',String(round)),{round,startedAt:serverTimestamp(),durationSeconds:100,legacy});
  };
  if(action==='clock'){if(r.state==='question'&&!r.roundStartedAt)startRound(r.round,true);return;}
  if(r.owner!==uid)throw Error('Only the host can do that.');
  if(action==='start'){
   if(r.state!=='lobby'||!r.memberIds.length)throw Error('Wait for at least one player to join.');
   const people=[...new Set([r.owner,...r.memberIds])],snapshots=await Promise.all(people.map(id=>transaction.get(doc(db,'rooms',code,'exclusions',id))));
   if(snapshots.some(snapshot=>!snapshot.exists()))throw Error('A player has not shared their question history yet. Ask everyone to refresh this page and rejoin before starting.');
   const excluded=new Set(snapshots.flatMap(snapshot=>snapshot.data()?.questionIds||[]));
   const candidates=r.selection?freshQuestions(bank,{subject:r.subject,...r.selection},excluded):r.questionIds.filter(id=>!excluded.has(id)).map(id=>byId.get(id)).filter(Boolean);
   const count=r.selection?.count||r.questionIds.length;
   if(candidates.length<count)throw Error(`Only ${candidates.length} unseen questions remain for everyone in these filters. Create a new room with broader filters or fewer questions.`);
   startRound(0,false,shuffled(candidates).slice(0,count).map(q=>q.id));
  }
  else if(action==='reveal'){if(r.state!=='question')return;transaction.update(ref,{state:'reveal'});}
  else if(action==='next'){if(r.state!=='reveal')return;if(r.round+1===r.questionIds.length)transaction.update(ref,{state:'finished'});else startRound(r.round+1);}
  else if(action==='end')transaction.update(ref,{state:'finished'});
 });
}
async function createRoom(){
 const seen=await liveHistory.load(),pool=freshQuestions(bank,settings,seen);if(pool.length<settings.count)throw Error(`Only ${pool.length} unseen questions match these filters. Choose fewer questions or broader filters.`);
 const name=settings.name.trim();if(settings.play&&!name)throw Error('Enter your nickname to play.');
 for(let attempt=0;attempt<5;attempt++){
  const generated=roomCode(),ref=doc(db,'rooms',generated);
  const created=await runTransaction(db,async transaction=>{
   if((await transaction.get(ref)).exists())return false;
   transaction.set(ref,{owner:uid,subject:settings.subject,selection:{category:settings.category,difficulty:settings.difficulty,count:settings.count},questionIds:shuffled(pool).slice(0,settings.count).map(q=>q.id),state:'lobby',round:0,roundStartedAt:null,memberIds:settings.play?[uid]:[],roundPlayers:[],answeredIds:[],createdAt:serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+23*60*60*1000)});
   transaction.set(doc(db,'rooms',generated,'exclusions',uid),{questionIds:seen,updatedAt:serverTimestamp()});
   if(settings.play)transaction.set(doc(db,'rooms',generated,'players',uid),{name,joinedAt:serverTimestamp()});return true;
  });if(created){watch(generated);return;}
 }throw Error('Could not create a room code. Try again.');
}
async function joinRoom(joinCode,name){
 joinCode=joinCode.replace(/\s/g,'').toUpperCase();name=name.trim();
 if(!/^[A-HJ-NP-Z2-9]{6}$/.test(joinCode)||!name||name.length>24)throw Error('Enter a six-character room code and a nickname.');
 const seen=await liveHistory.load(),ref=doc(db,'rooms',joinCode);
 const snapshot=await getDoc(ref);if(!snapshot.exists())throw Error('No room has that code. Check it with your host.');const r=snapshot.data();
 if(r.owner!==uid&&!r.memberIds.includes(uid)){
  if(r.state!=='lobby')throw Error('This quiz has already started. Join the next room.');
  if(r.memberIds.length>=20)throw Error('This room is full (20 players).');
  const batch=writeBatch(db);batch.update(ref,{memberIds:arrayUnion(uid)});batch.set(doc(db,'rooms',joinCode,'players',uid),{name,joinedAt:serverTimestamp()});batch.set(doc(db,'rooms',joinCode,'exclusions',uid),{questionIds:seen,updatedAt:serverTimestamp()});await batch.commit();
 }watch(joinCode);
}
async function submitAnswer(){
 if(!room||room.state!=='question'||hasAnswered()||!room.roundPlayers.includes(uid)||!room.roundStartedAt||timeExpired())return;
 const round=room.round,answer=selection,q=byId.get(room.questionIds[round]);if(!validSelection(q))return;
 // The array transform merges simultaneous submissions without replacing a peer's status.
 const attemptId=liveAttemptId();window.DosPrepAnswerEvents?.pause();
 const batch=writeBatch(db);batch.set(responseRef(round),{uid,round,answer,submittedAt:serverTimestamp()});batch.update(roomRef(),{answeredIds:arrayUnion(uid)});
 try{await batch.commit();}catch(error){window.DosPrepAnswerEvents?.resume();throw error;}
 window.DosPrepAnswerEvents?.live(attemptId,q.id,isCorrect(q,answer));
}
async function removePlayer(playerUid){
 if(room.state!=='lobby')throw Error('Players can leave only in the lobby.');
 const batch=writeBatch(db);batch.update(roomRef(),{memberIds:arrayRemove(playerUid)});batch.delete(doc(db,'rooms',code,'players',playerUid));batch.delete(doc(db,'rooms',code,'exclusions',playerUid));await batch.commit();if(playerUid===uid)forgetRoom();
}
async function deleteRoom(){
 if(!isHost()||room.state!=='finished')return;
 const activeCode=code,memberDocs=await getDocs(collection(db,'rooms',code,'players'));
 const roundDocs=await Promise.all(Array.from({length:room.round+1},(_,i)=>getDocs(collection(db,'rooms',code,'rounds',String(i),'answers'))));
 const batch=writeBatch(db);memberDocs.forEach(d=>batch.delete(d.ref));roundDocs.forEach((snapshot,i)=>{snapshot.forEach(d=>batch.delete(d.ref));batch.delete(doc(db,'rooms',activeCode,'rounds',String(i)));});[...new Set([room.owner,...room.memberIds])].forEach(id=>batch.delete(doc(db,'rooms',activeCode,'exclusions',id)));batch.delete(doc(db,'rooms',activeCode));await batch.commit();forgetRoom();notify('Room and submitted answers deleted.');
}
async function act(task){if(busy)return;if(!connected){notify('Reconnect to continue.',true);return;}busy=true;notify('');render();try{await task();}catch(error){report(error);}finally{busy=false;render();}}
root.addEventListener('submit',event=>{
 event.preventDefault();if(event.target.id==='create-room')act(createRoom);
 if(event.target.id==='join-room'){const form=event.target;const joinCode=form.elements.code.value,name=form.elements.name.value;act(()=>joinRoom(joinCode,name));}
});
root.addEventListener('change',event=>{
 const el=event.target;
 if(el.id==='live-subject'){settings.subject=el.value;settings.category='All';render();}
 if(el.id==='live-category')settings.category=el.value;
 if(el.id==='live-difficulty')settings.difficulty=el.value;
 if(el.id==='live-count')settings.count=Number(el.value);
 if(el.id==='host-plays'){settings.play=el.checked;render();}
});
root.addEventListener('input',event=>{
 if(event.target.id==='host-name')settings.name=event.target.value;
 if(event.target.id==='live-answer'){selection=event.target.value.trim();const button=root.querySelector('[data-live-action="answer"]');if(button)button.disabled=busy||!connected||!room.roundStartedAt||timeExpired()||!validSelection(byId.get(room.questionIds[room.round]));}
});
root.addEventListener('keydown',event=>{if(event.target.id==='live-answer'&&event.key==='Enter'){event.preventDefault();act(submitAnswer);}});
root.addEventListener('click',event=>{
 const button=event.target.closest('button');if(!button||button.disabled)return;
 if(button.hasAttribute('data-live-flag')&&room){const key=notesKey(),n=roundNotes(key);n.flagged=!n.flagged;saveNotes(key);render();return;}
 if(button.hasAttribute('data-bb-eliminator')&&room){const key=notesKey(),n=roundNotes(key);n.eliminationMode=!n.eliminationMode;saveNotes(key);}
 if(button.hasAttribute('data-live-clear-highlights')&&room){const key=notesKey();roundNotes(key).marks.clear();saveNotes(key);root.querySelectorAll('.word.highlighted').forEach(word=>word.classList.remove('highlighted'));return;}
 if(button.dataset.liveEliminate&&room?.state==='question'&&!hasAnswered()&&!busy&&connected&&room.roundStartedAt&&!timeExpired()&&room.roundPlayers.includes(uid)){const key=notesKey(),n=roundNotes(key),k=button.dataset.liveEliminate;if(n.eliminated.has(k))n.eliminated.delete(k);else {n.eliminated.add(k);if(selection===k)selection='';}saveNotes(key);render();return;}
 if(button.dataset.liveChoice&&room?.state==='question'&&room.roundStartedAt&&!timeExpired()&&!hasAnswered()&&room.roundPlayers.includes(uid)){if(roundNotes(notesKey()).eliminated.has(button.dataset.liveChoice))return;selection=button.dataset.liveChoice;render();return;}
 if(button.dataset.removePlayer){act(()=>removePlayer(button.dataset.removePlayer));return;}
 const action=button.dataset.liveAction;
 if(action==='answer')act(submitAnswer);
 if(action==='copy')navigator.clipboard.writeText(location.origin+location.pathname+'#'+code).then(()=>notify('Invite link copied.')).catch(()=>notify('Share this room code: '+code));
 if(['start','next','host-next'].includes(action))act(()=>changeRoom(action==='host-next'?'next':action));
 if(action==='reveal'&&confirm('Reveal now? Players who have not submitted will be marked unanswered.'))act(()=>changeRoom('reveal'));
 if(action==='end'&&confirm('End this quiz and show the leaderboard?'))act(()=>changeRoom('end'));
 if(action==='leave'){if(isHost())act(()=>changeRoom('end'));else act(()=>removePlayer(uid));}
 if(action==='delete'&&confirm('Delete this room and all its submitted answers?'))act(deleteRoom);
 if(action==='back')forgetRoom();
});
window.addEventListener('offline',()=>{connected=false;notify('You are offline. Your submitted answer is saved; reconnect to continue.',true);render();});
window.addEventListener('online',()=>{connected=true;liveHistory?.retry().catch(()=>{});notify('Connection restored.');render();});
async function initialize(){
 try{
  await setPersistence(auth,browserLocalPersistence);await auth.authStateReady();if(!auth.currentUser)await signInAnonymously(auth);uid=auth.currentUser.uid;liveHistory=createLiveHistory(db,uid,bank.map(q=>q.id));await liveHistory.load();
  let previous='';try{previous=localStorage.getItem('dosprep-live-room')||'';}catch{}
  const invited=location.hash.slice(1).toUpperCase(),restore=invited||previous;
  if(/^[A-HJ-NP-Z2-9]{6}$/.test(restore)){
   const snapshot=await getDoc(doc(db,'rooms',restore));if(snapshot.exists()&&(snapshot.data().owner===uid||snapshot.data().memberIds.includes(uid))){watch(restore);return;}
  }render();
 }catch(error){render();report(error);}
}
initialize();
