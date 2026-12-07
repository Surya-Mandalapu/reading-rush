/* Shared Bluebook-style presentation; grading and data stay in the practice/live engines. */
(()=>{
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const paths={chevron:'<path d="m6 9 6 6 6-6"/>',up:'<path d="m6 15 6-6 6 6"/>',bookmark:'<path d="M6 3h12v18l-6-4-6 4Z"/>',more:'<circle cx="12" cy="4" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="20" r="1"/>',notes:'<path d="m4 16 10-12 4 3-10 12-5 2Z M13 5l4 3 M3 22h18 M15 13h7v8h-7"/>',calculator:'<rect x="5" y="2" width="14" height="20" rx="1"/><path d="M8 5h8v4H8Z M8 12h1m3 0h1m3 0h1M8 16h1m3 0h1m3 0h1M8 19h1m3 0h1m3 0h1"/>',reference:'<path d="M4 3h16v18H4Z M8 7h8M8 11h8M8 15h5"/>',expand:'<path d="M4 14V4h10M4 4l8 8 M10 20h10V10M20 20l-8-8"/>',eliminate:'<path d="m3 20 18-16"/><text x="2" y="16" fill="currentColor" stroke="none" font-family="Arial" font-size="11">ABC</text>',close:'<path d="m5 5 14 14M5 19 19 5"/>',pause:'<path d="M8 4v16M16 4v16"/>',play:'<path d="m7 3 14 9-14 9Z"/>'};
 function icon(name){return `<svg class="bb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.chevron}</svg>`;}
 const cached=new Map();
 const pendingContent=new Set();
 function prepare(q,render){if(!window.DosPrepContent?.has(q.id)||window.NATIVE_QUESTIONS?.[q.id])return false;if(!pendingContent.has(q.id)){pendingContent.add(q.id);window.DosPrepContent.ensure(q.id).then(()=>{pendingContent.delete(q.id);render();}).catch(()=>{pendingContent.delete(q.id);const status=document.querySelector('.bb-loading-status');if(status)status.textContent='Question could not load. Refresh this page to try again.';});}return true;}
 function loading(q,index,total,{live=false,timerId='timer'}={}){return `<div class="bb-exam ${live?'live-game':''}">${header({subject:q.subject,timerId,more:live?'<p>Loading the shared question…</p>':'<button data-action="end">End round</button>'})}<main class="bb-body bb-loading study"><p class="bb-loading-status" role="status">Loading question…</p></main>${footer({index,total,name:live?'DosPrep Live':'DosPrep Practice',back:'<button disabled>Back</button>',next:'<button disabled>Next</button>',menu:'<p>Loading question…</p>'})}</div>`;}
 function nativeMarkup(html,marks){const template=document.createElement('template');template.innerHTML=html||'';template.content.querySelectorAll('[data-word]').forEach(word=>{if(marks.has(word.dataset.word)||(word.dataset.legacyWords||'').split(' ').some(id=>marks.has(id)))word.classList.add('highlighted');});return template.innerHTML;}
 const nativeWrap=(html,marks,attribute)=>html?`<div class="document bb-native-document" ${attribute}><div class="word-layer bb-native-text">${nativeMarkup(html,marks)}</div></div>`:'';
 function readingModel(q){
  if(cached.has(q.id))return cached.get(q.id);
  const lines=[];
  (q.passageText||[]).forEach((words,part)=>{let line;words.forEach((word,index)=>{if(!line||Math.abs(line.y-word.y)>Math.max(.35,word.h*.32)){line={part,y:word.y,h:word.h,words:[]};lines.push(line);}line.words.push({...word,part,index});});});
  const lineText=line=>line.words.map(w=>w.text).join(' ');
  let cut=-1;
  const prompt=/^(?:Which (?:choice|finding|statement|quotation|conclusion|response|sentence|result|claim|detail|option|additional|of)|What (?:does|is|can|would|main)|Based on (?:the|these)|As used in|According to (?:the|these)|The student (?:wants|aims)|How (?:does|would))/i;
  lines.forEach((line,i)=>{if(prompt.test(lineText(line)))cut=i;});
  if(cut>0)for(let i=Math.max(0,cut-3);i<cut;i++)if(/^The student (?:wants|aims)/.test(lineText(lines[i])))cut=i;
  const all=lines.map(lineText).join(' '),original=/\b(?:underlined|graph|table|chart|figure|scatterplot|bullet|notes|poem|poetry)\b/i.test(all)||q.skill==='Rhetorical Synthesis'||q.skill==='Cross-Text Connections';
  const model={lines,cut,original,left:cut<0?lines:lines.slice(0,cut),stem:cut<0?[]:lines.slice(cut)};cached.set(q.id,model);return model;
 }
 function wordMarkup(lines,marks,attribute){
  let html='',previous=null;
  for(const line of lines){
   const paragraph=!previous||line.part!==previous.part||line.y-previous.y>Math.max(line.h,previous.h)*1.65;
   if(paragraph){if(previous)html+='</p>';html+='<p>';}
   else html+=' ';
   line.words.forEach((word,i)=>{
    const prior=line.words[i-1],space=i&&word.x-prior.x-prior.w>word.font*.16?' ':'';
    html+=space+`<span class="word ${marks.has(word.part+':'+word.index)?'highlighted':''}" data-word="${word.part}:${word.index}">${esc(word.text)}</span>`;
   });previous=line;
  }
  return html?`<div class="document bb-native-document" ${attribute}><div class="word-layer bb-native-text">${html}</p></div></div>`:'';
 }
 function originalPassage(q,marks,attribute,model){
  const stem=model?.stem?.[0],cutPart=stem?.part??Infinity,cutY=stem?.y??100;
  return q.passage.map((src,part)=>{
   if(part>cutPart)return '';const end=part===cutPart?Math.max(0,cutY-1):100;if(end<1)return '';
   return `<div class="document bb-original-document" ${attribute} ${end<100?`data-bb-crop="${end}"`:''}><img class="pdf-img" src="${esc(src)}" alt="Question ${esc(q.id)} source content" draggable="false"><div class="word-layer">${(q.passageText?.[part]||[]).map((w,i)=>w.y>=end?'':`<span class="word ${marks.has(part+':'+i)?'highlighted':''}" data-word="${part}:${i}" style="left:${w.x}%;top:${w.y}%;width:${w.w}%;height:${w.h}%;font-size:${w.font}cqw">${esc(w.text)} </span>`).join('')}</div></div>`;
  }).join('');
 }
 function content(q,marks=[],liveKey){
  marks=new Set(marks);const attribute=liveKey?`data-live-notes="${esc(liveKey)}"`:`data-question="${esc(q.id)}"`;
  const native=window.NATIVE_QUESTIONS?.[q.id];
  if(native){
   if(q.subject==='Math')return {source:nativeWrap((native.stimulus||'')+native.stem,marks,attribute),stem:'',split:q.type==='numeric'};
   return {source:nativeWrap(native.stimulus,marks,attribute),stem:nativeWrap(native.stem,marks,attribute),split:true};
  }
  if(q.subject!=='Reading and Writing')return {source:originalPassage(q,marks,attribute),stem:'',split:q.type==='numeric'};
  const model=readingModel(q);
  return {source:model.original||!model.left.length?originalPassage(q,marks,attribute,model):wordMarkup(model.left,marks,attribute),stem:wordMarkup(model.stem,marks,attribute),split:true};
 }
 function header({subject,moduleTitle='',timerId='timer',timerExtra='',more='',highlights='',live=false}){
  const math=subject==='Math';
  return `<header class="bb-header study-head"><div class="bb-section-title">Section ${math?'2':'1'}${moduleTitle?', '+esc(moduleTitle):''}: ${math?'Math':'Reading and Writing'}<button class="bb-directions-button" data-bb-toggle="bb-directions" aria-expanded="false">Directions ${icon('chevron')}</button></div><div class="bb-clock ${timerExtra||timerId==='module-timer'?'module-run-banner':''}"><div class="timer"><span id="${timerId}" role="timer"></span></div><button class="bb-hide-timer" data-bb-hide-timer>Hide</button>${timerExtra}</div><div class="bb-tools">${math?`<button data-calculator-toggle aria-expanded="false">${icon('calculator')}<span>Calculator</span></button><button data-bb-toggle="bb-reference" aria-expanded="false">${icon('reference')}<span>Reference</span></button>`:`<button data-bb-toggle="bb-highlights" aria-expanded="false">${icon('notes')}<span>Highlights &amp; Notes</span></button>`}<button data-bb-toggle="bb-more" aria-expanded="false">${icon('more')}<span>More</span></button></div></header><section id="bb-directions" class="bb-popover bb-directions-panel" hidden><h2>${math?'Math':'Reading and Writing'} directions</h2><p>${math?'Choose the best answer or enter your response in the box. You may use the calculator and reference sheet.':'Read each text and question carefully, then choose the best answer based on the text.'}</p><p>${live?'Lock in your answer before the timer runs out. Answers stay private until the shared reveal.':'This is practice: check your answer for feedback, retry a missed question, or reveal its explanation. Your first attempt determines accuracy.'}</p><button data-bb-toggle="bb-directions">Close directions</button></section><section id="bb-highlights" class="bb-popover bb-highlights-panel" hidden><h2>Highlights &amp; Notes</h2>${highlights}</section><section id="bb-more" class="bb-popover bb-more-panel" hidden><h2>Practice tools</h2>${more}</section>${reference()}`;
 }
 function reference(){return `<section id="bb-reference" class="bb-popover bb-reference-panel" hidden><div class="bb-panel-heading"><h2>Reference</h2><button data-bb-toggle="bb-reference" aria-label="Close reference">${icon('close')}</button></div><div class="bb-formulas"><article><div class="bb-circle"></div><p><i>A</i> = π<i>r</i>²<br><i>C</i> = 2π<i>r</i></p></article><article><div class="bb-rectangle"></div><p><i>A</i> = <i>lw</i></p></article><article><div class="bb-triangle"></div><p><i>A</i> = ½<i>bh</i></p></article><article><p><b>Right triangle</b><br><i>c</i>² = <i>a</i>² + <i>b</i>²<br>45°–45°–90°: <i>x, x, x</i>√2<br>30°–60°–90°: <i>x, x</i>√3, 2<i>x</i></p></article><article><p><b>Volume</b><br>Rectangular prism: <i>V = lwh</i><br>Cylinder: <i>V</i> = π<i>r</i>²<i>h</i><br>Sphere: <i>V</i> = ⁴⁄₃π<i>r</i>³<br>Cone: <i>V</i> = ⅓π<i>r</i>²<i>h</i><br>Pyramid: <i>V</i> = ⅓<i>lwh</i></p></article></div><p>A circle has 360 degrees or 2π radians. The angles of a triangle add to 180 degrees.</p></section>`;}
 function meta({number,flagged=false,flag='data-action="flag"',disabled=false}){return `<div class="bb-question-bar question-meta"><span class="bb-question-number">${number}</span><button class="bb-mark ${flagged?'flagged':''}" ${flag} aria-pressed="${flagged}" ${disabled?'disabled':''}>${icon('bookmark')}<span>Mark for Review</span></button><button class="bb-eliminator-toggle" data-bb-eliminator aria-label="Toggle answer eliminator" aria-pressed="false">${icon('eliminate')}</button></div>`;}
 function footer({name,index,total,back,next,menu,extra=''}){return `<footer class="bb-footer study-footer"><div class="bb-student">${esc(name||'DosPrep Practice')}${extra}</div><button class="bb-question-menu-button" data-bb-toggle="bb-question-menu" aria-expanded="false">Question ${index+1} of ${total} ${icon('up')}</button><div class="bb-navigation">${back||''}${next||''}</div></footer><section id="bb-question-menu" class="bb-popover bb-question-menu" hidden>${menu}</section>`;}
 function numericDirections(){return `<aside class="bb-numeric-directions bb-source-pane"><h2>Student-produced response directions</h2><p>For questions that require a student-produced response, follow these instructions:</p><ul><li>If you find more than one correct answer, enter only one answer.</li><li>You may enter a number, a decimal, or a fraction. Do not enter a mixed number.</li><li>If your answer is a fraction that does not fit in the response box, enter a decimal equivalent.</li><li>If your answer is a decimal that does not fit in the response box, enter it by truncating or rounding.</li><li>Do not enter symbols such as a percent sign, comma, or dollar sign.</li></ul><h3>Examples</h3><table><thead><tr><th>Answer</th><th>Ways to enter</th></tr></thead><tbody><tr><td>3½</td><td>3.5 or 7/2</td></tr><tr><td>⅔</td><td>2/3, .6666, or .6667</td></tr><tr><td>−⅓</td><td>−1/3, −.3333, or −.333</td></tr></tbody></table></aside>`;}
 function expanders(){return `<div class="bb-pane-controls"><button data-bb-expand="left" aria-label="Expand passage">${icon('expand')}</button><button data-bb-expand="right" aria-label="Expand question">${icon('expand')}</button></div>`;}
 function closePopovers(except){document.querySelectorAll('.bb-popover').forEach(panel=>{if(panel.id!==except)panel.hidden=true;});document.querySelectorAll('[data-bb-toggle]').forEach(button=>button.setAttribute('aria-expanded',String(!document.getElementById(button.dataset.bbToggle)?.hidden)));}
 document.addEventListener('click',event=>{
  const toggle=event.target.closest('[data-bb-toggle]');if(toggle){const panel=document.getElementById(toggle.dataset.bbToggle);if(panel){const show=panel.hidden;closePopovers();panel.hidden=!show;document.querySelectorAll(`[data-bb-toggle="${panel.id}"]`).forEach(b=>b.setAttribute('aria-expanded',String(show)));}return;}
  if(event.target.closest('[data-bb-hide-timer]')){const button=event.target.closest('button'),clock=button.closest('.bb-clock');clock.classList.toggle('bb-time-hidden');button.textContent=clock.classList.contains('bb-time-hidden')?'Show':'Hide';return;}
  const expand=event.target.closest('[data-bb-expand]');if(expand){const body=document.querySelector('.bb-body');body.dataset.expanded=body.dataset.expanded===expand.dataset.bbExpand?'':expand.dataset.bbExpand;return;}
  const eliminate=event.target.closest('[data-bb-eliminator]');if(eliminate){const exam=eliminate.closest('.bb-exam');exam.classList.toggle('bb-elimination-mode');eliminate.setAttribute('aria-pressed',String(exam.classList.contains('bb-elimination-mode')));return;}
  if(!event.target.closest('.bb-popover'))closePopovers();
 });
 document.addEventListener('keydown',event=>{if(event.key==='Escape')closePopovers();});
 const cropObserver=new ResizeObserver(entries=>{for(const {target}of entries){const image=target.querySelector('img');if(!image?.naturalHeight)continue;const height=image.getBoundingClientRect().height;target.style.height=height*Number(target.dataset.bbCrop)/100+'px';target.querySelector('.word-layer').style.height=height+'px';}});
 function afterRender(){
  cropObserver.disconnect();
  const exam=document.querySelector('.bb-exam');document.body.classList.toggle('exam-mode',Boolean(exam));
  document.querySelectorAll('[data-bb-crop]').forEach(el=>{cropObserver.observe(el);const image=el.querySelector('img');if(image)image.addEventListener('load',()=>{const h=image.getBoundingClientRect().height;el.style.height=h*Number(el.dataset.bbCrop)/100+'px';el.querySelector('.word-layer').style.height=h+'px';},{once:true});});
 }
 window.DosPrepExam={esc,icon,content,readingModel,header,meta,footer,numericDirections,expanders,afterRender,prepare,loading,choice:(q,k)=>window.NATIVE_QUESTIONS?.[q.id]?.choices[k],explanation:q=>window.NATIVE_QUESTIONS?.[q.id]?.rationale};
})();
