'use strict';
const root=document.getElementById('app');
let readingSize='Comfortable';
try{const value=localStorage.getItem('dosprep-reading-size');if(['Compact','Comfortable','Large'].includes(value))readingSize=value;}catch{}
function applyReadingSize(){document.documentElement.dataset.readingSize=readingSize;}
applyReadingSize();
const BANK=window.QUESTIONS;
let KEY='reading-rush-v1';
let activeAccountId=null;
let saved;
try{saved=JSON.parse(localStorage.getItem(KEY))||{};}catch{saved={};}
saved.history=Array.isArray(saved.history)?saved.history:[];
saved.flags=Array.isArray(saved.flags)?saved.flags:[];
saved.highlights=saved.highlights&&typeof saved.highlights==='object'?saved.highlights:{};
const config={subject:'Reading and Writing',domains:[...new Set(BANK.filter(q=>q.subject==='Reading and Writing').map(q=>q.domain))],skills:[...new Set(BANK.map(q=>q.skill))],difficulty:'All',count:10,pace:'Steady',skip:false,pool:'all'};
let moduleSubject='Reading and Writing',moduleForm='A';
let session=null,review=null,clock=null,currentView='setup',insightSubject='Reading and Writing',reviewRevealed=false;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=s=>`${Math.floor(Math.max(0,s)/60)}:${String(Math.floor(Math.max(0,s)%60)).padStart(2,'0')}`;
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{alert('Your browser could not save progress. Export your progress before closing.');}if(activeAccountId)window.DosPrepCloudProgress?.save(saved);};
const images=(paths,alt)=>paths.map((p,i)=>`<img class="pdf-img" src="${esc(p)}${alt.startsWith('Answer')?'?v=choice-layout-2':''}" alt="${esc(alt)}${paths.length>1?' (part '+(i+1)+')':''}">`).join('');
const icon='<span class="logo">D</span>';
function workspaceIcon(name){const paths={practice:'<path d="m13 2-9 12h7l-1 8 10-13h-7Z"/>',modules:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',insights:'<path d="M4 20h17M7 16v-5m5 5V5m5 11V8"/>',history:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6m6-3v6l4 2"/>'};return `<svg class="workspace-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.practice}</svg>`;}
function uiIcon(name){
 const paths={pause:'<path d="M8 5v14M16 5v14"/>',play:'<path d="m8 4 12 8-12 8Z"/>',check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',retry:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',book:'<path d="M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14"/>',flame:'<path fill="currentColor" stroke="none" d="M13 2c1 5-3 6-2 10 2-1 3-3 3-5 4 4 6 7 5 10a7.3 7.3 0 0 1-14-1c-1-4 2-8 5-11-1 4 0 5 1 5 2-3 1-5 2-8Z"/><path fill="#fff1b5" stroke="none" d="M12 13c1 3 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5Z"/>'};
 return `<svg class="ui-icon icon-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name]||paths.check}</svg>`;
}
function streakBadge(celebrate){
 return `<span class="streak-badge ${session.streak?'streak-active':''} ${session.streak>=3?'streak-hot':''} ${celebrate?'streak-celebrate':''}" aria-label="${session.streak} correct answers in a row"><span class="streak-fire">${uiIcon('flame')}</span><b class="streak-count">${session.streak}</b><span>streak</span>${celebrate?'<span class="streak-sparks" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>':''}</span>`;
}
function shell(body,active='rush'){document.body.classList.remove('exam-mode');return `<div class="shell"><aside class="sidebar"><a href="index.html" class="brand brand-link">${icon}Dos<b>Prep</b></a>${accountControls()}<a class="live-mode-link" href="live.html">◉ &nbsp; Live Quiz · Play together</a><div class="eyebrow">Your study space</div><nav class="nav"><button data-action="insights" class="${active==='insights'?'active':''}">${workspaceIcon('insights')}Category insights</button><button data-action="setup" class="${active==='rush'?'active':''}">${workspaceIcon('practice')}Question Rush</button><button data-action="modules" class="${active==='modules'?'active':''}">${workspaceIcon('modules')}Practice modules</button><button data-action="history" class="${active==='history'?'active':''}">${workspaceIcon('history')}Practice history</button></nav><div class="aside-note">SAT · Reading, Writing & Math<br>Your practice library<br><br>Sign in to sync history, marked questions, and highlights across devices. Guest progress stays on this device.<br><button data-action="export" style="margin-top:12px">Export progress</button><label style="display:block;margin-top:14px">Restore progress <input type="file" id="restore" accept="application/json" style="max-width:170px;margin-top:8px"></label></div></aside><main><div class="workspace-topbar"><span>Your workspace <span aria-hidden="true"> / </span> SAT practice</span><span><i aria-hidden="true"></i> A little better, every day</span></div><div class="mobile-nav">${accountControls()}<a class="live-mode-link" href="live.html">Live Quiz</a><button data-action="setup">Practice</button><button data-action="modules">Modules</button><button data-action="insights">Insights</button><button data-action="history">History</button><button data-action="export">Backup</button></div>${body}</main></div>`;}
function pool(){
 const answered=new Set(saved.history.flatMap(h=>h.answers.map(a=>a.id)));
 const missed=new Set(saved.history.flatMap(h=>h.answers.filter(a=>!a.correct).map(a=>a.id)));
 return BANK.filter(q=>q.subject===config.subject&&config.domains.includes(q.domain)&&config.skills.includes(q.skill)&&(config.difficulty==='All'||q.difficulty===config.difficulty)&&(!config.skip||!answered.has(q.id))&&(config.pool==='all'||config.pool==='mistakes'&&missed.has(q.id)||config.pool==='flagged'&&saved.flags.includes(q.id)));
}
function subjectCategories(){return [...new Set(BANK.filter(q=>q.subject===config.subject).map(q=>q.domain))];}
function categorySelectors(){
 const categories=subjectCategories(),all=categories.every(d=>config.domains.includes(d));
 return `<fieldset class="category-selectors"><legend>Choose broad categories</legend><p class="muted">Pick one or more, then fine-tune the skills below.</p><button type="button" data-all-categories aria-pressed="${all}">${all?'✓ ':''}All categories</button><div class="category-options">${categories.map(d=>`<button type="button" data-category="${esc(d)}" aria-pressed="${config.domains.includes(d)}"><span class="category-check" aria-hidden="true">${config.domains.includes(d)?'✓':''}</span><span><b>${esc(d)}</b><small>${BANK.filter(q=>q.subject===config.subject&&q.domain===d).length} questions</small></span></button>`).join('')}</div>${!config.domains.length?'<p class="error" role="status">Choose at least one category to start a rush.</p>':''}</fieldset>`;
}
function changeCategories(domains){
 const previous=new Set(config.domains),selectedSkills=new Set(config.skills);
 config.domains=domains;
 config.skills=[...new Set(BANK.filter(q=>q.subject===config.subject&&domains.includes(q.domain)&&(selectedSkills.has(q.skill)||!previous.has(q.domain))).map(q=>q.skill))];
 setup();
}
function setup(){
 stopClock();currentView='setup';review=null;
 const available=pool().length,skills=[...new Set(BANK.filter(q=>q.subject===config.subject&&config.domains.includes(q.domain)).map(q=>q.skill))];
 root.innerHTML=shell(`<div class="topline"><span class="eyebrow">Practice with purpose</span><span class="pill">${esc(config.subject)} · ${BANK.filter(q=>q.subject===config.subject).length} questions</span></div><div class="hero"><div><h1>Make room for progress.</h1><p>Your next breakthrough starts with a good practice session. Choose your focus, find your rhythm, and build from here.</p></div><div class="hero-mark">ϟ</div></div><div class="dashboard-stats"><div class="dashboard-stat"><span>Your questions</span><strong>${saved.history.reduce((sum,h)=>sum+h.answers.length,0).toLocaleString()}</strong><small>Every attempt moves you forward</small></div><div class="dashboard-stat"><span>First-attempt accuracy</span><strong>${(()=>{const answers=saved.history.flatMap(h=>h.answers);return answers.length?Math.round(100*answers.filter(a=>a.correct).length/answers.length)+'%':'—';})()}</strong><small>Across your practice sessions</small></div><div class="dashboard-stat"><span>Best streak</span><strong>${Math.max(0,...saved.history.map(h=>h.best||0))}<span style="font-size:13px;font-weight:500;color:#92a0bc"> in a row</span></strong><small>Your personal best</small></div><div class="dashboard-stat site-total"><span>The DosPrep community</span><strong><dosprep-site-count>…</dosprep-site-count></strong><small>Total answers · solo, live, and retries</small></div></div><p class="benchmark-preference">Answer timing is recorded automatically for question-level statistics. <a href="privacy.html">Privacy details</a></p><div class="module-invite card"><div><b>Ready for a full module?</b><p>Easy + Medium, Module 1, or either Module 2 route. Choose a preset form or a fresh set.</p></div><button class="primary" data-action="modules">Practice modules →</button></div><div class="layout"><section class="card"><h2>Set up your rush</h2><small>A focused session, built around you.</small><div class="field"><label for="subject">Subject</label><select id="subject"><option>Reading and Writing</option><option>Math</option></select></div>${categorySelectors()}<div class="field"><label>01 &nbsp; Choose your skills</label><div class="skills">${skills.map(s=>`<label class="check"><input type="checkbox" data-skill="${esc(s)}" ${config.skills.includes(s)?'checked':''}><span>${esc(s)}</span><small>${BANK.filter(q=>q.subject===config.subject&&q.skill===s).length}</small></label>`).join('')}</div></div><div class="field"><label for="difficulty">02 &nbsp; Difficulty</label><select id="difficulty">${['All','Easy','Medium','Hard'].map(d=>`<option ${config.difficulty===d?'selected':''}>${d}</option>`).join('')}</select></div><div class="field"><label>03 &nbsp; Session length</label><div class="seg">${[10,20,30,'All'].map(n=>`<button data-count="${n}" class="${config.count===n?'selected':''}">${n}${n==='All'?' matching':' questions'}</button>`).join('')}</div></div><div class="field"><label>04 &nbsp; Your pace</label><div class="seg">${['Relaxed','Steady','Blitz'].map(p=>`<button data-pace="${p}" class="${config.pace===p?'selected':''}">${p}<br><small>${paceLimit(p,config.subject)}s / question</small></button>`).join('')}</div></div><div class="field"><label for="pool">Practice from</label><select id="pool"><option value="all">All questions</option><option value="mistakes">Previous mistakes</option><option value="flagged">Marked for review</option></select></div><label class="check" style="margin-top:18px"><input type="checkbox" id="skip" ${config.skip?'checked':''}><span>Skip previously attempted questions</span></label><div class="start"><div><b>${available} questions available</b><small>${available?Math.min(available,config.count==='All'?available:config.count)+' unique questions in this round':'Change your filters to find questions.'}</small></div><button class="primary" data-action="start" ${!available?'disabled':''}>Start rush &nbsp; →</button></div></section><aside><div class="card"><span class="eyebrow">Make every attempt count</span><h2 style="margin-top:12px">Find your pace.</h2>${[['1','Focus on a skill','A short set makes it easier to spot what slows you down.'],['2','Balance speed and accuracy','Correct answers earn up to three stars. Keep your streak going.'],['3','Learn from the details','Review every answer with the original explanation.']].map(([n,t,p])=>`<div class="how"><span class="step">${n}</span><div><h3>${t}</h3><p>${p}</p></div></div>`).join('')}<div class="library-note"><b>Your question library</b><br>${BANK.length} official questions from your uploaded College Board exports, covering Reading and Writing and Math. Choose Easy, Medium, Hard, or mix all difficulties. Sessions use each matching question once.</div><p class="offline-note">Pace settings and star thresholds are this app’s own rules: 3 stars in the first third of the timer, 2 in the second, 1 in the last. The timer continues past the target. Overtime answers earn 0 stars; accuracy uses first attempts.</p></div><div class="card" style="margin-top:20px"><small>YOUR PRACTICE SO FAR</small><h2 style="margin-top:12px">${saved.history.filter(h=>!h.incomplete).length} sessions completed</h2><div class="workspace-recent">${saved.history.slice(0,3).map((h,i)=>`<button data-history="${i}"><span>${esc(h.subject||'Reading and Writing')}<small>${new Date(h.date).toLocaleDateString()} · ${h.answers.length} questions</small></span><b>${Math.round(100*h.answers.filter(a=>a.correct).length/h.answers.length)}%</b></button>`).join('')}</div><button data-action="history">View practice history →</button></div></aside></div>`);
 document.getElementById('pool').value=config.pool;document.getElementById('subject').value=config.subject;
}
function modules(){
 stopClock();currentView='modules';review=null;
 const {subjects,types}=window.DosPrepModules,spec=subjects[moduleSubject];
 root.innerHTML=shell(`<span class="eyebrow">Build your module stamina</span><h1>Practice modules</h1><p class="muted">Full module lengths, with your usual explanations, retries, highlights, and progress tracking.</p><div class="module-controls card"><div><label for="module-subject">Subject</label><select id="module-subject">${Object.keys(subjects).map(subject=>`<option ${subject===moduleSubject?'selected':''}>${esc(subject)}</option>`).join('')}</select></div><div><label for="module-form">Question set</label><select id="module-form">${['A','B','C','random'].map(form=>`<option value="${form}" ${form===moduleForm?'selected':''}>${form==='random'?'Fresh randomized set':'Preset Form '+form}</option>`).join('')}</select></div><p>${spec.count} questions · ${spec.seconds/60}-minute active-practice target<br><small>Preset forms repeat the same questions. Fresh sets draw new questions from the same difficulty mix; repeats across runs are possible.</small></p></div><div class="module-grid">${types.map(type=>`<section class="card module-card"><span class="eyebrow">${moduleSubject==='Math'?'Math':'Reading & Writing'}</span><h2>${type.title}</h2><p>${type.description}</p><div class="module-mix">${type.mix[moduleSubject].map((count,i)=>`<span><b>${count}</b> ${['Easy','Medium','Hard'][i]}</span>`).join('')}</div><p class="muted">All four subject categories · ${spec.count} unique questions</p><button class="primary" data-start-module="${type.id}">Start ${type.title} →</button></section>`).join('')}</div><section class="card module-notes"><h2>Built for practice</h2><p>These are DosPrep practice sets assembled from your uploaded College Board question bank. Difficulty counts shown above are our approximations, not published College Board quotas. Both Module 2 routes contain mixed difficulties; you choose a route freely.</p><p>Reading and Writing uses 27 questions and a 32-minute target; Math uses 22 questions and a 35-minute target. This learning mode keeps immediate feedback and retries. The module clock counts active answering time, excludes loading, pauses, and review between answers, and lets you continue past the target. It does not predict an SAT score or reproduce Bluebook adaptive routing. Every submitted answer counts normally toward history, category insights, community timings, and the site total; signed-in progress syncs as usual.</p><details><summary>Research and category coverage</summary><p>College Board describes Module 1 as mixed difficulty and Module 2 as a targeted easier or harder mix. Each Reading and Writing module covers all four domains. Our category targets are ${Object.entries(spec.domains).map(([domain,n])=>`${n} ${esc(domain)}`).join(', ')}.</p><p><a href="https://satsuite.collegeboard.org/sat/whats-on-the-test/structure" target="_blank" rel="noopener">Official structure</a> · <a href="https://satsuite.collegeboard.org/scores/what-scores-mean/how-scores-calculated" target="_blank" rel="noopener">Official adaptive design</a> · <a href="https://satsuite.collegeboard.org/practice/content-domains" target="_blank" rel="noopener">Content domains</a></p></details></section>`,'modules');
}
function startModule(type){
 try{
  const {qs,module}=window.DosPrepModules.build(BANK,moduleSubject,type,moduleForm);
  beginSession(qs,{subject:moduleSubject,pace:'Steady',limit:Math.round(module.seconds/qs.length),module});
 }catch(error){alert(error.message);}
}
function sessionLabel(h){return h.module?`${h.module.title} · ${h.module.form}`:h.pace+' pace';}
function moduleElapsed(){return session.answers.reduce((sum,a,i)=>sum+(i===session.index&&canAnswer()?0:(a.retrySeconds??a.seconds)),0)+(canAnswer()?elapsed():0);}
function shuffle(xs){const a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function start(){
 const qs=shuffle(pool()).slice(0,config.count==='All'?Infinity:config.count);if(!qs.length)return;
 beginSession(qs,{limit:paceLimit(config.pace,config.subject),subject:config.subject,pace:config.pace});
}
function beginSession(qs,options){
 session={id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),qs,index:0,answers:[],selected:null,eliminated:[],streak:0,best:0,started:Date.now(),questionStarted:null,showExplanation:false,...options};
 renderQuestion();startClock();readyQuestion();window.DosPrepAnalytics?.track('practice_start',{subject:session.subject,pace:session.pace,question_count:session.qs.length});
}
function stopClock(){clearInterval(clock);clock=null;window.DosPrepAnswerEvents?.pause();}
function startClock(){stopClock();clock=setInterval(tick,200);tick();}
function elapsed(){return session.questionStarted===null?0:Math.max(0,((session.pausedAt??session.stoppedAt??Date.now())-session.questionStarted)/1000);}
function canAnswer(){return session&&session.questionStarted!==null&&!session.pausedAt&&(!session.answers[session.index]||session.retrying);}
function displayedAnswer(){
 const answer=session.answers[session.index];
 return !answer||session.retrying?null:{...answer,selected:answer.retrySelected??answer.selected,correct:answer.retryCorrect??answer.correct,seconds:answer.retrySeconds??answer.seconds};
}
function tick(){
 if(!session||currentView!=='question')return;
 const moduleTimer=document.getElementById('module-timer');
 if(moduleTimer&&session.module){const remaining=session.module.seconds-moduleElapsed();moduleTimer.textContent=(session.pausedAt?'Paused · ':remaining<0?'+':'')+time(Math.ceil(Math.abs(remaining)));moduleTimer.closest('.module-run-banner').classList.toggle('module-overtime',remaining<0);}
 const t=document.getElementById('timer'),box=t?.closest('.timer');
 if(session.questionStarted===null){if(t)t.textContent=session.countingDown?'Get ready':'Loading…';return;}
 const done=displayedAnswer(),remaining=session.limit-elapsed(),overtime=remaining<0;
 if(t)t.textContent=session.pausedAt?'Paused':done?time(done.seconds):overtime?'+'+time(Math.ceil(-remaining)):time(Math.ceil(remaining));
 if(box){
  box.style.setProperty('--time-left',`${Math.max(0,100*remaining/session.limit)}%`);
  box.classList.toggle('urgent',!done&&!session.pausedAt&&remaining>0&&remaining<=10);
  box.classList.toggle('overtime',!done&&overtime);box.classList.toggle('timer-done',Boolean(done));
  box.setAttribute('aria-label',session.pausedAt?'Timer paused':done?`Answered in ${time(done.seconds)}`:overtime?`Over target by ${time(Math.ceil(-remaining))}`:`Time remaining ${time(Math.ceil(remaining))}`);
 }
 const note=document.getElementById('overtime-note');if(note)note.hidden=Boolean(done)||!overtime;
}
function questionFeedback(answer,motion){
 const first=session.answers[session.index];if(!first)return '';
 const title=session.retrying?'Try another answer.':answer.correct?(first.correct?'Correct. Nicely done.':'You got it on a retry!'):'Not quite. Try again or reveal the answer.';
 return `<div class="feedback ${answer&&!answer.correct?'bad':''} ${motion?'feedback-enter':''}" role="status"><div class="feedback-title"><span class="feedback-symbol">${uiIcon(session.retrying?'retry':answer?.correct?'check':'close')}</span><strong>${title} <span class="stars">${'★'.repeat(first.stars)}</span></strong></div>${answer?.correct||session.showExplanation?'Correct answer: '+esc(session.qs[session.index].correct)+' · ':''}Your time: ${time(answer?.seconds??elapsed())}${!first.correct?'<br><small>Your first attempt stays in your accuracy stats. Retries stay out of community timing.</small>':''}<div class="toolbar" style="margin-top:12px">${answer&&!answer.correct?`<button data-action="retry" class="secondary">${uiIcon('retry')}Try again</button>`:''}<button data-action="explanation">${uiIcon('book')}${session.showExplanation?'Hide explanation':'Reveal answer & explanation'}</button></div>${session.showExplanation?`<div class="paper explanation"><h2>Answer explanation</h2>${images(session.qs[session.index].explanation,'College Board answer rationale for '+session.qs[session.index].id)}</div>`:''}</div>`;
}
function renderQuestion(){
 currentView='question';const q=session.qs[session.index],a=displayedAnswer(),record=session.answers[session.index],bb=window.DosPrepExam;
 const active=session,index=session.index;
 if(bb.prepare(q,()=>{if(session===active&&session.index===index&&currentView==='question')renderQuestion();})){root.innerHTML=bb.loading(q,index,session.qs.length,{timerId:session.module?'module-timer':'timer'});bb.afterRender();return;}
 const motion=session.feedbackMotion;session.feedbackMotion=null;
 const celebrate=Boolean(motion?.correct&&!motion.retry),disabled=!canAnswer();
 const content=bb.content(q,saved.highlights[q.id]||[]),math=q.subject==='Math';
 const choiceView=q.type==='numeric'?numericInput(q,a):'<div class="choices">'+'ABCD'.split('').map(k=>`<div class="choice-row"><div class="choice-box ${!a&&session.selected===k?'has-check':''}"><button data-choice="${k}" ${disabled?'disabled':''} class="choice ${!a&&session.selected===k?'chosen':''} ${session.eliminated.includes(k)?'eliminated':''} ${record&&(a?.correct||session.showExplanation)&&q.correct===k?'correct':''} ${a&&!a.correct&&a.selected===k?'wrong':''}" aria-label="Choose answer ${k}" aria-pressed="${session.selected===k}"><span class="letter">${k}</span><div class="choice-content">${(window.DosPrepExam.choice(q,k)||images(q.choices[k],'Answer choice '+k))}</div></button>${!a&&session.selected===k?`<button class="choice-check" data-action="submit" ${disabled?'disabled':''} aria-label="Check answer ${k}">${uiIcon('check')}<span>Check</span></button>`:''}</div><button data-eliminate="${k}" ${disabled?'disabled':''} class="eliminate" aria-label="${session.eliminated.includes(k)?'Restore':'Eliminate'} answer ${k}">${session.eliminated.includes(k)?'↶':'⊘'}</button></div>`).join('')+'</div>';
 const more=`${session.module?`<p class="bb-module-label">${esc(sessionLabel(session))}</p>`:''}<div class="study-status">${streakBadge(celebrate)}<span>${session.answers.filter(a=>a.correct).length}/${session.answers.length} correct</span></div><div class="bb-question-details">${esc(q.skill)} · ${q.difficulty}<br>Question ID ${q.id}<br>${session.pace} pace · ${session.limit}s target ${session.module?'<span class="timer">· <span id="timer"></span> this question</span>':''}</div><div class="toolbar"><button data-action="pause" class="pause-toggle" ${disabled&&!session.pausedAt?'disabled':''} aria-pressed="${Boolean(session.pausedAt)}" aria-label="${session.pausedAt?'Resume round':'Pause round'}">${uiIcon(session.pausedAt?'play':'pause')}<span>${session.pausedAt?'Resume':'Pause'}</span></button><button data-action="end">End round</button></div>${math?highlightTools(q):''}`;
 const menu=`<div class="bb-panel-heading"><h2>${math?'Math':'Reading and Writing'}</h2><button data-bb-toggle="bb-question-menu" aria-label="Close question menu">${bb.icon('close')}</button></div><div class="bb-menu-legend"><span>■ Answered</span><span>□ Unanswered</span><span>⚑ For review</span></div><div class="bb-question-grid">${session.qs.map((question,i)=>`<button data-question-jump="${i}" class="${session.answers[i]?'answered':''} ${i===session.index?'current':''} ${saved.flags.includes(question.id)?'marked':''}" ${i>session.answers.length?'disabled':''} aria-label="Question ${i+1}${session.answers[i]?', answered':', unanswered'}${saved.flags.includes(question.id)?', marked for review':''}">${i+1}</button>`).join('')}</div><small>Check questions in order. You can revisit any answered question.</small>`;
 root.innerHTML=`<div class="bb-exam ${session.eliminationMode?'bb-elimination-mode':''}">${bb.header({subject:q.subject,moduleTitle:session.module?.title==='Module 1'?'Module 1':session.module?.title?.startsWith('Module 2')?'Module 2':'',timerId:session.module?'module-timer':'timer',timerExtra:'',more,highlights:math?'':highlightTools(q)})}${celebrate&&session.streak>=3?`<div class="streak-toast" aria-hidden="true">${uiIcon('flame')}<b>${session.streak} in a row!</b><span>${session.streak>=10?'Unstoppable focus.':session.streak>=5?'You’re on fire.':'Finding your flow.'}</span></div>`:''}<main class="bb-body study ${!content.split?'bb-math-body':''} ${motion?(motion.correct?'answer-correct':'answer-wrong'):''}">${content.split?bb.expanders():''}${math?(q.type==='numeric'?bb.numericDirections():''):`<section class="bb-source-pane passage" aria-label="Passage">${content.source}</section>`}<section class="bb-answer-pane" aria-label="Question and answer">${bb.meta({number:session.index+1,flagged:saved.flags.includes(q.id)})}${math?`<div class="bb-math-source">${content.source}</div>`:`<div class="bb-stem">${content.stem}</div>`}${choiceView}<p id="overtime-note" class="overtime-note" role="status" hidden>You're past the pacing target. Take the time you need — you can still answer.</p>${questionFeedback(a,motion)}${record?`<dosprep-question-benchmarks question-id="${esc(q.id)}" your-seconds="${record.seconds}"></dosprep-question-benchmarks>${videos(q)}`:''}</section></main>${bb.footer({name:window.DosPrepAuth?.user?.displayName||'DosPrep Practice',index:session.index,total:session.qs.length,back:`<button data-action="previous" ${session.index===0?'disabled':''}>Back</button>`,next:`<button class="primary" data-action="${a?'next':q.type==='numeric'?'submit':'check-answer'}" ${!a&&(!session.selected||disabled)?'disabled':''}>Next</button>`,menu})}${session.pausedAt?`<dialog class="pause-dialog" aria-labelledby="pause-title"><span class="pause-emblem">${uiIcon('play')}</span><h2 id="pause-title">Round paused</h2><p>Your timer is stopped. Take a breath.</p><button class="primary" data-action="resume" autofocus>${uiIcon('play')}Resume round</button></dialog>`:''}</div>`;
 bb.afterRender();
 if(session.module)root.querySelector('.bb-clock').classList.add('module-run-banner');
 root.querySelector('[data-bb-eliminator]')?.setAttribute('aria-pressed',String(Boolean(session.eliminationMode)));
 tick();
 if(celebrate&&session.streak>=5&&session.streak%5===0)window.DosPrepCelebrations?.burst(`solo-streak:${session.id}:${session.index}`);
 const toast=root.querySelector('.streak-toast');if(toast)toast.style.setProperty('--streak-toast-top',`${root.querySelector('.study-head').getBoundingClientRect().bottom+6}px`);
 const dialog=root.querySelector('.pause-dialog');if(dialog){dialog.addEventListener('cancel',e=>{e.preventDefault();resume();});dialog.showModal();}
}

function pause(){if(session?.pausedAt){resume();return;}if(!canAnswer())return;session.pausedAt=Date.now();window.DosPrepAnswerEvents?.pause();renderQuestion();}
function resume(){if(!session?.pausedAt)return;session.questionStarted+=Date.now()-session.pausedAt;session.pausedAt=null;window.DosPrepAnswerEvents?.resume();renderQuestion();root.querySelector('[data-action="pause"]')?.focus();}
function submit(){
 if(!canAnswer()||!session.selected||session.qs[session.index].type==='numeric'&&parseNumeric(session.selected)===null)return;
 const q=session.qs[session.index],seconds=elapsed(),correct=q.type==='numeric'?numericCorrect(session.selected,q.correct):session.selected===q.correct,wasRetry=Boolean(session.retrying);
 session.stoppedAt=Date.now();
 if(session.retrying){
  const first=session.answers[session.index];first.retryCount=(first.retryCount||0)+1;first.retrySelected=session.selected;first.retryCorrect=correct;first.retrySeconds=seconds;first.revealed=first.revealed||session.showExplanation;session.retrying=false;
 }else{
  const stars=correct&&seconds<=session.limit?(seconds<=session.limit/3?3:seconds<=session.limit*2/3?2:1):0;
  session.streak=correct?session.streak+1:0;session.best=Math.max(session.best,session.streak);
  session.answers.push({id:q.id,selected:session.selected,correct,seconds,stars,timeout:false,overtime:seconds>session.limit,skill:q.skill,domain:q.domain,subject:q.subject,difficulty:q.difficulty});
 }
 window.DosPrepAnswerEvents?.solo(session.attemptId||`solo_${session.id}_${session.index}`,q.id,correct,seconds);
 session.feedbackMotion={correct,retry:wasRetry};checkpointRound();renderQuestion();
}
function retry(){
 const answer=displayedAnswer();if(!answer||answer.correct||session.pausedAt)return;
 session.questionStarted+=Date.now()-session.stoppedAt;session.stoppedAt=null;session.retrying=true;session.attemptId=`solo_${session.id}_${session.index}_retry_${(session.answers[session.index].retryCount||0)+1}`;window.DosPrepAnswerEvents?.begin(session.attemptId,session.qs[session.index].id);session.selected=null;session.eliminated=[];renderQuestion();root.querySelector('#numeric-answer')?.focus();
}
function goQuestion(index){
 if(index<0||index>session.answers.length||index>=session.qs.length||index===session.index||session.pausedAt)return;
 session.drafts=session.drafts||{};
 if(!displayedAnswer())session.drafts[session.index]={selected:session.selected,eliminated:[...session.eliminated],spent:elapsed(),retrying:session.retrying,attemptId:session.attemptId};
 window.DosPrepAnswerEvents?.pause();
 session.index=index;const answer=session.answers[index],draft=session.drafts[index],retryDraft=Boolean(answer&&draft?.retrying);
 session.selected=answer&&!retryDraft?(answer.retrySelected??answer.selected):draft?.selected||null;session.eliminated=draft?.eliminated||[];session.showExplanation=false;session.pausedAt=null;session.retrying=retryDraft;session.attemptId=draft?.attemptId||null;
 session.stoppedAt=answer&&!retryDraft?Date.now():null;session.questionStarted=answer&&!retryDraft?Date.now()-(answer.retrySeconds??answer.seconds)*1000:null;
 renderQuestion();if(!answer||retryDraft)readyQuestion();
}
function next(){if(session.index+1===session.qs.length){finish();return;}goQuestion(session.index+1);}

function checkpointRound(){
 const result={id:session.id,date:new Date(session.started).toISOString(),pace:session.pace,subject:session.subject,...(session.module?{module:session.module}:{}),limit:session.limit,best:session.best,answers:session.answers.map(a=>({...a})),planned:session.qs.length,incomplete:true};
 saved.history=saved.history.filter(h=>h.id!==result.id);saved.history.unshift(result);persist();
}
function finish(){
 stopClock();if(!session.answers.length){setup();return;}
 const result={id:session.id,date:new Date().toISOString(),pace:session.pace,subject:session.subject,...(session.module?{module:session.module}:{}),limit:session.limit,best:session.best,answers:session.answers,planned:session.qs.length};
 saved.history=saved.history.filter(h=>h.id!==result.id);saved.history.unshift(result);persist();window.DosPrepAnalytics?.track('practice_complete',{subject:result.subject,pace:result.pace,question_count:result.answers.length});showResults(result);if(result.answers.length===result.planned&&result.answers.filter(a=>a.correct).length/result.planned>.9)window.DosPrepCelebrations?.burst(`solo-complete:${result.id}`);session=null;
}
function showResults(h){
 stopClock();currentView='results';review=h;
 const n=h.answers.length,correct=h.answers.filter(a=>a.correct).length,total=h.answers.reduce((s,a)=>s+(a.retrySeconds??a.seconds),0),max=Math.max(1,...h.answers.map(a=>a.seconds));
 const skills=[...new Set(h.answers.map(a=>a.skill))];
 root.innerHTML=shell(`<div class="topline"><button data-action="setup">← Back to Question Rush</button><span class="pill">${esc(sessionLabel(h))}</span></div><div class="result-title"><span class="eyebrow">Every round is progress</span><h1>${h.module?'Module results':'Session results'}</h1><p class="muted">${esc(h.subject||'Reading and Writing')} · ${new Date(h.date).toLocaleString()}</p></div><div class="stats">${[['Time',time(total)],['Correct',correct+'/'+n],['Accuracy',Math.round(100*correct/n)+'%'],['Best streak',h.best],['Stars',h.answers.reduce((s,a)=>s+a.stars,0)]].map(([k,v])=>`<div class="stat"><span>${k}</span><strong>${v}</strong></div>`).join('')}</div><div class="analytics"><div class="card"><h2>Your pacing</h2><small>Time spent on each question · session average ${time(total/n)}</small><div class="pacing-comparisons">${h.answers.map((a,i)=>`<dosprep-question-benchmarks compact question-id="${esc(a.id)}" your-seconds="${a.seconds}"><div class="pacing-label">Q${i+1} · ${time(a.seconds)}</div><div class="pacing-fallback"><i style="width:${Math.max(2,100*a.seconds/max)}%;background:${a.correct?'#40b5e8':'#e9a2a4'}"></i></div></dosprep-question-benchmarks>`).join('')}</div><small>Bars are replaced by your time vs. the community median after 20 samples per question. Comparisons use your first attempt.</small></div><div class="card"><h2>${esc(h.subject||'Reading and Writing')}</h2><small>Accuracy by skill</small>${skills.map(s=>{const as=h.answers.filter(a=>a.skill===s),p=Math.round(100*as.filter(a=>a.correct).length/as.length);return `<div class="topic-row"><div><span>${esc(s)}<br><small>${as.length} attempt${as.length===1?'':'s'}</small></span><b>${p}%</b></div><div class="topic-track"><i style="width:${p}%"></i></div></div>`;}).join('')}</div></div>${categoryTable(h.answers,h.subject||'Reading and Writing')}<div class="banner"><div><h2>Turn your attempts into understanding.</h2><small>Walk through each question and its original explanation.</small></div><button class="primary" data-review="0">Start review →</button></div><p class="muted">Accuracy and stars reflect first attempts. Total time includes retries and excludes pauses.</p><h3>Question review</h3><div class="review-grid">${h.answers.map((a,i)=>`<button class="review-tile" data-review="${i}"><b class="${a.correct?'ok':'bad-text'}">${a.correct?'✓':'✕'}</b> &nbsp; Question ${i+1}<span class="stars" style="float:right">${'★'.repeat(a.stars)}</span><span class="question-id">ID ${esc(a.id)}</span><small>${Math.round(a.seconds)}s &nbsp; · &nbsp; ${a.difficulty}${a.timeout?' · Timed out':a.overtime?' · Over target':''}${a.retryCount?' · '+a.retryCount+' retr'+(a.retryCount===1?'y':'ies')+(a.retryCorrect?' ✓':''):''}</small></button>`).join('')}</div>`);
 window.scrollTo(0,0);
}
function showReview(i,revealAnswer=false){
 reviewRevealed=revealAnswer;
 currentView='review';const a=review.answers[i],q=BANK.find(q=>q.id===a.id);if(!q){alert('This question is not in the current library.');return;}
 if(window.DosPrepContent?.has(q.id)&&!window.NATIVE_QUESTIONS?.[q.id]){const activeReview=review;root.innerHTML=shell('<p role="status">Loading question review…</p>');window.DosPrepContent.ensure(q.id).then(()=>{if(currentView==='review'&&review===activeReview)showReview(i,revealAnswer);}).catch(()=>{root.innerHTML=shell('<p role="alert">Question review could not load. Refresh this page to retry.</p>');});return;}
 root.innerHTML=`<div class="study"><div class="topline"><button data-action="results">← Session results</button><span class="pill">Question ${i+1} / ${review.answers.length}</span></div><h1>Make it click.</h1><p class="muted">${esc(q.skill)} · ${q.difficulty} · ID ${q.id}</p><div class="feedback ${a.correct?'':'bad'}"><strong>${a.correct?'Correct':'Incorrect'} · ${Math.round(a.seconds)} seconds</strong>Your first answer: ${esc(a.selected||'Timed out')}${a.retryCount?' · '+a.retryCount+' retr'+(a.retryCount===1?'y':'ies')+(a.retryCorrect?' — solved':' — not solved'):''}${a.correct||reviewRevealed?' · Correct answer: '+esc(q.correct):''}${!a.correct&&!reviewRevealed?`<br><button data-reveal-review="${i}" style="margin-top:10px">Reveal answer & explanation</button>`:''}${a.correct||reviewRevealed?`<div class="card explanation"><h2>Why ${esc(q.correct)} is correct</h2>${images(q.explanation,'Original answer explanation')}</div>`:''}</div><div class="paper">${highlightTools(q)}${passage(q)}<div class="choices" style="margin-top:25px">${q.type==='numeric'?`<p>Your response: <b>${esc(a.selected||'Timed out')}</b></p>`:'ABCD'.split('').map(k=>`<div class="choice ${(a.correct||reviewRevealed)&&k===q.correct?'correct':k===a.selected&&!a.correct?'wrong':''}"><span class="letter">${k}</span><div class="choice-content">${window.DosPrepExam.choice(q,k)||images(q.choices[k],'Answer '+k)}</div></div>`).join('')}</div></div>${videos(q)}<dosprep-question-benchmarks question-id="${esc(q.id)}" your-seconds="${a.seconds}"></dosprep-question-benchmarks><div class="toolbar" style="margin-top:20px"><button data-review="${i-1}" ${i===0?'disabled':''}>← Previous</button><button data-review="${i+1}" ${i===review.answers.length-1?'disabled':''}>Next question →</button></div></div>`;window.scrollTo(0,0);
}
function historyEntry(h,sessionIndex){
 const missed=h.answers.map((answer,index)=>({answer,index})).filter(({answer})=>!answer.correct);
 return `<article class="history-session"><div class="history-row"><div><b>${h.answers.filter(a=>a.correct).length} / ${h.answers.length} correct</b><small>${new Date(h.date).toLocaleString()} · ${esc(h.subject||'Reading and Writing')} · ${esc(sessionLabel(h))}${h.incomplete?' · Partial round (saved automatically)':''} · ${h.answers.reduce((s,a)=>s+a.stars,0)} stars</small></div><button data-history="${sessionIndex}">View results →</button></div>${missed.length?`<details class="missed-questions"><summary>${missed.length} missed question${missed.length===1?'':'s'} · Show question IDs</summary><p class="muted">Select a question to review it. These were incorrect on your first attempt.</p><div class="missed-question-list">${missed.map(({answer:a,index})=>`<button data-history-question="${sessionIndex}:${index}" aria-label="Review missed question ${esc(a.id)}"><span class="question-id">ID ${esc(a.id)}</span><span>${esc(a.skill||BANK.find(q=>q.id===a.id)?.skill||'Question '+(index+1))}</span>${a.retryCorrect?'<small class="ok">Solved on retry</small>':'<small class="bad-text">Incorrect first attempt</small>'}</button>`).join('')}</div></details>`:'<p class="history-perfect ok">No missed questions in this session.</p>'}</article>`;
}
function history(){
 stopClock();currentView='history';root.innerHTML=shell(`<div class="eyebrow">Your learning, over time</div><h1>Practice history</h1><p class="muted">Revisit your sessions and open missed questions by their College Board IDs.</p><div class="card">${saved.history.length?saved.history.map(historyEntry).join(''):'<div class="empty">Your first session starts here.<br><button data-action="setup" style="margin-top:15px">Start practicing</button></div>'}</div>`,'history');
}
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||b.disabled)return;
 if(b.hasAttribute('data-import-guest')){importGuestProgress();return;}
 if(b.hasAttribute('data-all-categories')){changeCategories(subjectCategories());return;}
 if(b.dataset.category){const category=b.dataset.category;changeCategories(config.domains.includes(category)?config.domains.filter(d=>d!==category):[...config.domains,category]);return;}
 if(b.dataset.startModule){startModule(b.dataset.startModule);return;}
 if(b.dataset.count){config.count=b.dataset.count==='All'?'All':Number(b.dataset.count);setup();return;}
 if(b.dataset.pace){config.pace=b.dataset.pace;setup();return;}
 if(b.dataset.questionJump!==undefined){goQuestion(Number(b.dataset.questionJump));return;}
 if(b.hasAttribute('data-bb-eliminator'))session.eliminationMode=!session.eliminationMode;
 if(b.dataset.choice){if(canAnswer()&&!session.eliminated.includes(b.dataset.choice)){session.selected=b.dataset.choice;renderQuestion();}return;}
 if(b.dataset.eliminate){if(!canAnswer())return;const k=b.dataset.eliminate;if(session.eliminated.includes(k))session.eliminated=session.eliminated.filter(v=>v!==k);else{session.eliminated.push(k);if(session.selected===k)session.selected=null;}renderQuestion();return;}
 if(b.dataset.revealReview!==undefined){showReview(Number(b.dataset.revealReview),true);return;}
 if(b.dataset.drill){config.subject=b.dataset.subject;config.domains=b.dataset.domain?[b.dataset.domain]:subjectCategories();config.skills=b.dataset.drill==='all'?[...new Set(BANK.filter(q=>q.subject===config.subject).map(q=>q.skill))]:[b.dataset.drill];config.skip=false;config.pool='all';setup();return;}
 if(b.dataset.readingSize){readingSize=b.dataset.readingSize;applyReadingSize();try{localStorage.setItem('dosprep-reading-size',readingSize);}catch{}root.querySelectorAll('[data-reading-size]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.readingSize===readingSize)));return;}
 if(b.dataset.clearHighlights){delete saved.highlights[b.dataset.clearHighlights];persist();refreshHighlights();return;}
 if(b.dataset.review!==undefined){showReview(Number(b.dataset.review));return;}
 if(b.dataset.historyQuestion){const [sessionIndex,questionIndex]=b.dataset.historyQuestion.split(':').map(Number);review=saved.history[sessionIndex];showReview(questionIndex);return;}
 if(b.dataset.history!==undefined){showResults(saved.history[Number(b.dataset.history)]);return;}
 switch(b.dataset.action){
 case 'modules':modules();break;
 case 'previous':goQuestion(session.index-1);break;case 'pause':pause();break;case 'resume':resume();break;case 'retry':retry();break;case 'setup':setup();break;case 'start':start();break;case 'submit':case 'check-answer':submit();break;case 'next':next();break;
 case 'end':if(confirm('End this round? Completed answers will be saved.'))finish();break;
 case 'insights':insights();break;case 'history':history();break;case 'results':showResults(review);break;
 case 'flag':{const id=session.qs[session.index].id;saved.flags=saved.flags.includes(id)?saved.flags.filter(v=>v!==id):[...saved.flags,id];persist();renderQuestion();break;}
 case 'explanation':{
  session.showExplanation=!session.showExplanation;
  if(session.showExplanation){
   const answer=session.answers[session.index];answer.revealed=true;
   if(session.retrying){answer.retrySeconds=elapsed();session.stoppedAt=Date.now();session.retrying=false;}
  }
  renderQuestion();break;
 }
 case 'export':{const blob=new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='dosprep-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);break;}
 }
});
root.addEventListener('change',async e=>{
 const el=e.target;
 if(el.id==='module-subject'){moduleSubject=el.value;modules();}
 if(el.id==='module-form'){moduleForm=el.value;modules();}
 if(el.id==='subject'){config.subject=el.value;config.domains=subjectCategories();config.skills=[...new Set(BANK.filter(q=>q.subject===config.subject).map(q=>q.skill))];setup();}
 if(el.id==='insight-subject'){insightSubject=el.value;insights();}
 if(el.dataset.skill){config.skills=el.checked?[...config.skills,el.dataset.skill]:config.skills.filter(s=>s!==el.dataset.skill);setup();}
 if(el.id==='difficulty'){config.difficulty=el.value;setup();}
 if(el.id==='pool'){config.pool=el.value;setup();}
 if(el.id==='skip'){config.skip=el.checked;setup();}
 if(el.id==='restore'&&el.files[0]){try{const data=JSON.parse(await el.files[0].text());if(!Array.isArray(data.history)||!Array.isArray(data.flags)||!data.flags.every(x=>typeof x==='string')||!data.history.every(h=>typeof h.id==='string'&&Number.isFinite(h.best)&&!isNaN(Date.parse(h.date))&&typeof h.pace==='string'&&Array.isArray(h.answers)&&h.answers.length>0&&h.answers.every(a=>typeof a.id==='string'&&typeof a.skill==='string'&&typeof a.difficulty==='string'&&typeof a.correct==='boolean'&&Number.isFinite(a.seconds)&&a.seconds>=0&&Number.isInteger(a.stars)&&a.stars>=0&&a.stars<=3)))throw Error();if(confirm(activeAccountId?'Replace your account’s local and synced progress with this backup?':'Replace this browser’s progress with the selected backup?')){saved=data;saved.highlights=saved.highlights&&typeof saved.highlights==='object'?saved.highlights:{};persist();history();}}catch{alert('That file is not a valid DosPrep progress backup.');}}
});
document.addEventListener('keydown',e=>{if(currentView!=='question'||session.pausedAt||e.ctrlKey||e.metaKey||e.altKey||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;const k=e.key.toUpperCase();if(canAnswer()&&session.qs[session.index].type!=='numeric'&&'ABCD'.includes(k)&&k.length===1){session.selected=k;session.eliminated=session.eliminated.filter(x=>x!==k);renderQuestion();}if(e.key==='Enter'&&e.target===document.body){e.preventDefault();if(displayedAnswer())next();else submit();}});
window.addEventListener('beforeunload',e=>{if(currentView==='question'){e.preventDefault();e.returnValue='';}});

function paceLimit(pace,subject){return (subject==='Math'?{Relaxed:150,Steady:95,Blitz:60}:{Relaxed:120,Steady:75,Blitz:45})[pace];}
async function readyQuestion(){
 const active=session,index=active.index;
 try{
  await window.DosPrepContent?.ensure(active.qs[index].id);
  if(session!==active||session.index!==index||currentView!=='question')return;
  renderQuestion();
  const imgs=[...root.querySelectorAll('.study img')];
  await Promise.all(imgs.map(img=>img.complete?(img.naturalWidth?Promise.resolve():Promise.reject(Error('Image failed'))):new Promise((resolve,reject)=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',reject,{once:true});})));
  if(session!==active||session.index!==index||currentView!=='question')return;
  if(index===0&&!active.introShown&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   active.introShown=true;active.countingDown=true;tick();
   const intro=document.createElement('div');intro.className='round-intro';intro.setAttribute('role','status');intro.setAttribute('aria-live','polite');root.append(intro);
   for(const beat of ['3','2','1','Go!']){
    if(session!==active||currentView!=='question'||!intro.isConnected){intro.remove();return;}
    intro.innerHTML=`<div class="intro-card"><span class="eyebrow">${esc(active.subject)} · ${esc(active.pace)}</span><h2>Your rush starts now</h2><strong class="intro-number">${beat}</strong><p>${active.qs.length} questions. Find your flow.</p></div>`;
    await new Promise(resolve=>setTimeout(resolve,beat==='Go!'?300:650));
   }
   intro.remove();active.countingDown=false;
  }
  if(session!==active||session.index!==index||currentView!=='question')return;
  active.questionStarted=Date.now()-(active.drafts?.[index]?.spent||0)*1000;window.DosPrepAnswerEvents?.begin(active.attemptId||`solo_${active.id}_${index}`,active.qs[index].id);renderQuestion();
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)root.querySelector('.study')?.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:350,easing:'ease-out'});
 }catch{
  if(session!==active||session.index!==index)return;
  const status=document.getElementById('highlight-status');if(status)status.textContent='A question image could not load. Reload this page to try again. The timer has not started.';
  const message=root.querySelector('.bb-loading-status');if(message)message.textContent='Question could not load. Refresh this page to try again.';
  else root.querySelector('.bb-exam')?.insertAdjacentHTML('beforeend','<p class="bb-question-error" role="alert">Question content could not load. Refresh this page to try again. The timer has not started.</p>');
 }
}
function parseNumeric(input){
 const s=String(input??'').trim().replace(/−/g,'-');
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:\/[+-]?(?:\d+(?:\.\d*)?|\.\d+))?$/.test(s))return null;
 const parts=s.split('/').map(Number);const n=parts.length===2?parts[0]/parts[1]:parts[0];
 return Number.isFinite(n)?n:null;
}
function numericCorrect(input,expected){
 const value=parseNumeric(input);if(value===null)return false;
 // The export lists accepted rounded/truncated responses explicitly. Allow exact
 // numeric equivalence only, rather than inventing a broad rounding tolerance.
 return expected.split(/,|;|\bor\b/).some(s=>{const n=parseNumeric(s);return n!==null&&Math.abs(value-n)<=1e-10*Math.max(1,Math.abs(n));});
}
function numericInput(q,a){return `<div class="card bb-numeric-input"><label for="numeric-answer"><b>Your answer</b></label><p class="muted">Enter a number, decimal, or fraction.</p><input id="numeric-answer" class="${a?(a.correct?'correct':'wrong'):''}" type="text" inputmode="text" autocomplete="off" spellcheck="false" value="${esc(a?a.selected||'':session.selected||'')}" ${!canAnswer()?'disabled':''} aria-describedby="numeric-hint"><small id="numeric-hint">Examples: 12, -0.5, 2/3. Press Enter to check.</small><p id="numeric-error" class="error" role="status"></p></div>`;}
root.addEventListener('input',e=>{
 if(e.target.id!=='numeric-answer'||!canAnswer())return;
 session.selected=e.target.value.trim();const valid=parseNumeric(session.selected)!==null;
 const button=root.querySelector('[data-action="submit"]');if(button)button.disabled=!valid;
 document.getElementById('numeric-error').textContent=session.selected&&!valid?'Enter a valid number or fraction (with a nonzero denominator).':'';
});
root.addEventListener('keydown',e=>{if(e.target.id==='numeric-answer'&&e.key==='Enter'&&canAnswer()&&parseNumeric(session.selected)!==null){e.preventDefault();submit();}});

function highlightTools(q){return `<div class="highlight-tools"><span class="auto-highlight-label">▰ Select text to highlight</span><button data-clear-highlights="${q.id}">Clear highlights</button><div class="reading-sizes" role="group" aria-label="Reading size">${['Compact','Comfortable','Large'].map(size=>`<button data-reading-size="${size}" aria-pressed="${size===readingSize}">${size}</button>`).join('')}</div><small>Highlights save automatically when you finish selecting text.</small></div><div id="highlight-status" role="status" aria-live="polite"></div>`;}
function passage(q){
 if(window.NATIVE_QUESTIONS?.[q.id]){const parts=window.DosPrepExam.content(q,saved.highlights[q.id]||[]);return parts.source+parts.stem;}
 const marks=new Set(Array.isArray(saved.highlights[q.id])?saved.highlights[q.id]:[]);
 return q.passage.map((src,part)=>`<div class="document" data-question="${q.id}"><img class="pdf-img" src="${esc(src)}" alt="Original question ${q.id}" draggable="false"><div class="word-layer">${(q.passageText?.[part]||[]).map((w,i)=>`<span data-word="${part}:${i}" class="word ${marks.has(part+':'+i)?'highlighted':''}" style="left:${w.x}%;top:${w.y}%;width:${w.w}%;height:${w.h}%;font-size:${w.font}cqw">${esc(w.text)} </span>`).join('')}</div></div>`).join('');
}
// Wait until the drag ends; selectionchange also covers touch selection handles.
let selectingPassage=false,highlightDelay;
document.addEventListener('pointerdown',e=>{selectingPassage=Boolean(e.target.closest('.word-layer'));});
document.addEventListener('pointerup',()=>{selectingPassage=false;clearTimeout(highlightDelay);highlightDelay=setTimeout(addHighlight,0);});
document.addEventListener('pointercancel',()=>{selectingPassage=false;});
document.addEventListener('selectionchange',()=>{clearTimeout(highlightDelay);if(!selectingPassage)highlightDelay=setTimeout(addHighlight,350);});
document.addEventListener('keyup',e=>{if(e.key==='Shift')addHighlight();});
function addHighlight(){
 const selection=window.getSelection();const status=document.getElementById('highlight-status');
 if(!selection||selection.isCollapsed||!selection.rangeCount)return;
 const layer=node=>(node?.nodeType===Node.ELEMENT_NODE?node:node?.parentElement)?.closest('.word-layer');
 const startLayer=layer(selection.anchorNode),endLayer=layer(selection.focusNode);
 if(!startLayer||!endLayer||!root.contains(startLayer)||startLayer.closest('.document').dataset.question!==endLayer.closest('.document').dataset.question)return;
 const range=selection.getRangeAt(0);let count=0;
 root.querySelectorAll('.document [data-word]').forEach(word=>{
  if(!range.intersectsNode(word))return;
  const id=word.closest('.document').dataset.question;
  const marks=new Set(Array.isArray(saved.highlights[id])?saved.highlights[id]:[]);
  marks.add(word.dataset.word);saved.highlights[id]=[...marks];count++;
 });
 if(count){persist();refreshHighlights();selection.removeAllRanges();}
 if(status)status.textContent=count?'Highlight saved.':'Select text inside the passage.';
}
function refreshHighlights(){root.querySelectorAll('.document [data-word]').forEach(word=>{const id=word.closest('.document').dataset.question;word.classList.toggle('highlighted',Array.isArray(saved.highlights[id])&&(saved.highlights[id].includes(word.dataset.word)||(word.dataset.legacyWords||'').split(' ').some(key=>saved.highlights[id].includes(key))));});}
function videos(q){
 const entries=(window.SKILL_VIDEOS||{})[q.skill]||[];
 return `<section class="card videos"><h3>Learn this question type</h3><p class="muted">${esc(q.skill)} · reusable lessons, not a walkthrough of this exact question.</p>${entries.length?entries.map((v,i)=>`<a class="video-link" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer"><span>▶</span><span>${esc(v.title)}<small>${esc(v.provider)} · Opens on YouTube</small></span><span>↗</span></a>`).join(''):'<p>Video lessons for this skill are being added.</p>'}<small>Sources: <a href="https://satclimb.com/lessons" target="_blank" rel="noopener noreferrer">SAT Climb video library</a>. External videos may change availability.</small></section>`;
}
function enriched(answers){return answers.map(a=>{const q=BANK.find(q=>q.id===a.id);return {...a,subject:a.subject||q?.subject||'Reading and Writing',domain:a.domain||q?.domain||'Uncategorized'};});}
function categoryTable(answers,subject){
 const attempts=enriched(answers).filter(a=>a.subject===subject);
 const domains=[...new Set(BANK.filter(q=>q.subject===subject).map(q=>q.domain))];
 return `<section class="card category-card"><h2>Category by category</h2><small>Attempt-based metrics · repeated questions count as additional attempts.</small><div class="table-scroll"><table><thead><tr><th>Category</th><th>Attempts</th><th>Accuracy</th><th>Avg time</th><th>Timeouts</th><th></th></tr></thead><tbody>${domains.map(d=>{const as=attempts.filter(a=>a.domain===d),n=as.length;return `<tr><td>${esc(d)}</td><td>${n}</td><td>${n?Math.round(100*as.filter(a=>a.correct).length/n)+'%':'—'}</td><td>${n?time(as.reduce((s,a)=>s+a.seconds,0)/n):'—'}</td><td>${as.filter(a=>a.timeout).length}</td><td><button data-drill="all" data-subject="${esc(subject)}" data-domain="${esc(d)}">Practice</button></td></tr>`;}).join('')}</tbody></table></div></section>`;
}
function insights(){
 stopClock();currentView='insights';const subject=insightSubject;window.DosPrepAnalytics?.track('view_insights',{subject});
 const attempts=enriched(saved.history.flatMap(h=>h.answers)).filter(a=>a.subject===subject);
 const skills=[...new Set(BANK.filter(q=>q.subject===subject).map(q=>q.skill))];
 const stats=skills.map(skill=>{const as=attempts.filter(a=>a.skill===skill),n=as.length,correct=as.filter(a=>a.correct).length;return {skill,as,n,correct,accuracy:n?correct/n:null,avg:n?as.reduce((s,a)=>s+a.seconds,0)/n:null};});
 const priority=stats.filter(s=>s.n>=3).sort((a,b)=>a.accuracy-b.accuracy||b.avg-a.avg)[0];
 root.innerHTML=shell(`<div class="eyebrow">Find your next focus</div><h1>Category insights</h1><p class="muted">All completed sessions, organized by category and skill.</p><label for="insight-subject">Subject</label><select id="insight-subject" style="margin:12px 0 24px;max-width:350px"><option>Reading and Writing</option><option>Math</option></select><div class="banner"><div><h2>${priority?'Focus next: '+esc(priority.skill):'Build your baseline'}</h2><small>${priority?Math.round(priority.accuracy*100)+'% accuracy across '+priority.n+' attempts. Review the lesson, then try a focused set.':'Complete at least 3 attempts in a skill to get a recommendation. Small samples are only an early signal.'}</small></div>${priority?`<button class="primary" data-drill="${esc(priority.skill)}" data-subject="${esc(subject)}">Practice this skill</button>`:''}</div>${categoryTable(attempts,subject)}<h2>Skill insights</h2><div class="skill-insights">${stats.map(s=>`<section class="card"><div class="eyebrow">${esc(BANK.find(q=>q.subject===subject&&q.skill===s.skill).domain)}</div><h3>${esc(s.skill)}</h3><div class="skill-metrics"><span><strong>${s.n?Math.round(s.accuracy*100)+'%':'—'}</strong>Accuracy</span><span><strong>${s.n}</strong>Attempts</span><span><strong>${s.n?time(s.avg):'—'}</strong>Avg time</span></div><p class="muted">${s.n?s.n<3?'Early signal — keep practicing for a clearer picture.':s.accuracy<.7?'Review this skill, then practice a short focused set.':s.avg>paceLimit('Steady',subject)?'Accuracy is developing. Try a steady round to work on pacing.':'Keep this skill fresh with occasional review.':'No attempts yet. Try a short set to establish a baseline.'}</p><div class="toolbar"><button data-drill="${esc(s.skill)}" data-subject="${esc(subject)}">Practice skill →</button></div><details><summary>Video lessons for this skill</summary>${videos({skill:s.skill})}</details></section>`).join('')}</div>`,'insights');
 document.getElementById('insight-subject').value=subject;window.scrollTo(0,0);
}

function accountControls(){
 const user=window.DosPrepAuth?.user;
 return `<div class="account-controls">${user?`<span>Signed in</span><small data-cloud-status role="status">${esc(window.DosPrepCloudProgress?.status||'Connecting progress…')}</small>${guestProgressAvailable()?'<button data-import-guest>Bring guest progress into account</button>':''}<button data-signout>Sign out</button>`:`<a href="signin.html">Sign in</a><small>or keep practicing as a guest</small>`}</div>`;
}
function guestProgressAvailable(){try{const guest=JSON.parse(localStorage.getItem('reading-rush-v1')||'{}');return Boolean(guest.history?.length||guest.flags?.length||Object.keys(guest.highlights||{}).length);}catch{return false;}}
function importGuestProgress(){
 if(!activeAccountId)return;
 let guest;try{guest=normalizeProgress(JSON.parse(localStorage.getItem('reading-rush-v1')));}catch{return;}
 const sessions=new Map(guest.history.map(h=>[h.id,h]));saved.history.forEach(h=>sessions.set(h.id,h));
 saved.history=[...sessions.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));saved.flags=[...new Set([...saved.flags,...guest.flags])];
 for(const [id,marks] of Object.entries(guest.highlights))if(Array.isArray(marks))saved.highlights[id]=[...new Set([...(saved.highlights[id]||[]),...marks])];
 persist();setup();
}
function connectCloudProgress(){
 window.DosPrepCloudProgress?.connect(activeAccountId,saved,progress=>{
  saved=normalizeProgress(progress);try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{}
  if(currentView==='modules')modules();else if(currentView==='setup')setup();else if(currentView==='history')history();else if(currentView==='insights')insights();else refreshHighlights();
 });
}
document.addEventListener('dosprep-cloud-ready',connectCloudProgress);
function normalizeProgress(value){
 const data=value&&typeof value==='object'?value:{};
 data.history=Array.isArray(data.history)?data.history:[];
 data.flags=Array.isArray(data.flags)?data.flags:[];
 data.highlights=data.highlights&&typeof data.highlights==='object'?data.highlights:{};
 return data;
}
function syncAccount(event){
 const next=event.detail.user?.uid||null;
 if(next!==activeAccountId){
  // Account data is isolated from guest data and other users on shared devices.
  try{localStorage.setItem(KEY,JSON.stringify(saved));}catch{}
  stopClock();session=null;review=null;currentView='setup';
  activeAccountId=next;KEY=next?'dosprep-progress-'+next:'reading-rush-v1';
  try{saved=normalizeProgress(JSON.parse(localStorage.getItem(KEY)));}catch{saved=normalizeProgress({});}
 }
 connectCloudProgress();
 if(currentView==='modules')modules();else if(currentView==='setup')setup();else if(currentView==='history')history();else if(currentView==='insights')insights();
}
document.addEventListener('dosprep-auth-change',syncAccount);
if(window.DosPrepAuth?.user)syncAccount({detail:{user:window.DosPrepAuth.user}});else setup();
