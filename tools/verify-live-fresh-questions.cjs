const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base='http://127.0.0.1:8876/live.html',raw=fs.readFileSync('app/questions.js','utf8'),bank=JSON.parse(raw.slice(raw.indexOf('['),raw.lastIndexOf(']')+1)).filter(q=>q.subject==='Reading and Writing'&&q.difficulty==='Easy').slice(0,40);
(async()=>{const browser=await chromium.launch({headless:true});try{
 const pages=[],errors=[];
 async function player(){const context=await browser.newContext();await context.addInitScript(()=>window.DOSPREP_TEST_MODE=true);await context.route('**/site-config.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('app/site-config.js','utf8')+'\nwindow.DOSPREP_CONFIG={...DOSPREP_CONFIG,liveEmulator:true,authEmulator:true};'}));await context.route('**/question-index.js',r=>r.fulfill({contentType:'application/javascript',body:'window.QUESTIONS='+JSON.stringify(bank)}));const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(base);await p.waitForSelector('#create-room');if(await p.locator('[data-consent=denied]').count())await p.click('[data-consent=denied]');pages.push(p);return p;}
 const host=await player(),alice=await player(),bob=await player(),stranger=await player();
 async function raw(p,op,data={}){return p.evaluate(async({op,data})=>{const f=await import('https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js'),a=await import('https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js'),db=f.getFirestore(undefined,'dosprep-rooms'),uid=a.getAuth().currentUser.uid;try{
  if(op==='uid')return uid;
  if(op==='seed'){await f.setDoc(f.doc(db,'liveProgress',uid),{questionIds:f.arrayUnion(...data.ids),updatedAt:f.serverTimestamp()},{merge:true});return true;}
  if(op==='seen')return (await f.getDocFromServer(f.doc(db,'liveProgress',uid))).data()?.questionIds||[];
  if(op==='room')return (await f.getDocFromServer(f.doc(db,'rooms',data.code))).data();
  if(op==='read')return (await f.getDoc(f.doc(db,...data.path))).data();
  if(op==='shrink')await f.setDoc(f.doc(db,'liveProgress',uid),{questionIds:[],updatedAt:f.serverTimestamp()});
  if(op==='forge')await f.setDoc(f.doc(db,'liveProgress',data.uid),{questionIds:['aaaaaaaa'],updatedAt:f.serverTimestamp()});
  if(op==='mutate')await f.updateDoc(f.doc(db,'rooms',data.code),{questionIds:[...data.ids].reverse()});
  if(op==='bad')await f.setDoc(f.doc(db,'liveProgress',uid),{questionIds:['INVALID!'],updatedAt:f.serverTimestamp()});
  return 'allowed';
 }catch(e){return e.code;}},{op,data});}
 async function create(){await host.selectOption('#live-count','5');await host.selectOption('#live-difficulty','Easy');await host.click('#create-room button');await host.waitForSelector('#room-code');return host.locator('#room-code').innerText();}
 async function join(p,code,name){await p.fill('#join-code',code);await p.fill('#join-name',name);await p.click('#join-room button');await p.waitForSelector('#room-code');}
 async function end(){if(await host.locator('[data-live-action=end]').count()){if(!await host.locator('[data-live-action=end]').isVisible())await host.click('.bb-header [data-bb-toggle=bb-more]');host.once('dialog',d=>d.accept());await host.click('[data-live-action=end]');}else await host.click('[data-live-action=leave]');await host.waitForSelector('[data-live-action=delete]');host.once('dialog',d=>d.accept());await host.click('[data-live-action=delete]');await host.waitForSelector('#create-room');await alice.waitForSelector('#create-room');await bob.waitForSelector('#create-room');}
 const aliceUid=await raw(alice,'uid'),bobUid=await raw(bob,'uid'),aliceSeen=bank.slice(0,8).map(q=>q.id),bobSeen=bank.slice(8,16).map(q=>q.id);await raw(alice,'seed',{ids:aliceSeen});await raw(bob,'seed',{ids:bobSeen});
 let code=await create();await join(alice,code,'Alice');await join(bob,code,'Bob');await host.waitForFunction(()=>document.querySelectorAll('.live-roster li').length===2);
 assert.equal(await raw(bob,'read',{path:['liveProgress',aliceUid]}),'permission-denied');assert.equal(await raw(stranger,'read',{path:['rooms',code,'exclusions',aliceUid]}),'permission-denied');assert.equal(await raw(bob,'read',{path:['rooms',code,'exclusions',aliceUid]}),'permission-denied');assert.ok((await raw(host,'read',{path:['rooms',code,'exclusions',aliceUid]})).questionIds.includes(aliceSeen[0]));
 assert.equal(await raw(alice,'shrink'),'permission-denied');assert.equal(await raw(alice,'bad'),'permission-denied');assert.equal(await raw(bob,'forge',{uid:aliceUid}),'permission-denied');
 await host.click('[data-live-action=start]');await alice.waitForSelector('.live-game');const room=await raw(host,'room',{code}),excluded=new Set([...aliceSeen,...bobSeen]);assert.equal(new Set(room.questionIds).size,5);assert.ok(room.questionIds.every(id=>!excluded.has(id)),'Exclude every participant history');
 await alice.waitForTimeout(500);assert.ok((await raw(alice,'seen')).includes(room.questionIds[0]),'Unanswered displayed questions are recorded');await alice.reload();await alice.waitForSelector('.live-game');assert.ok((await raw(alice,'seen')).includes(room.questionIds[0]));
 assert.equal(await raw(host,'mutate',{code,ids:room.questionIds}),'permission-denied','Question set immutable after start');assert.equal(await raw(alice,'mutate',{code,ids:room.questionIds}),'permission-denied');await end();
 code=await create();await join(alice,code,'Alice');await join(bob,code,'Bob');await host.click('[data-live-action=start]');await alice.waitForSelector('.live-game');const second=await raw(host,'room',{code});assert.ok(!second.questionIds.includes(room.questionIds[0]),'Fresh selection across rooms');await end();
 await raw(alice,'seed',{ids:bank.slice(0,-3).map(q=>q.id)});code=await create();await join(alice,code,'Alice');await join(bob,code,'Bob');await host.click('[data-live-action=start]');await host.waitForFunction(()=>document.querySelector('#live-status').textContent.includes('unseen questions remain'));assert.equal((await raw(host,'room',{code})).state,'lobby','Exhaustion must not silently repeat');await end();
 assert.deepEqual(errors,[]);console.log('PASS: union of participant histories, unique questions, cross-room/reload persistence, unanswered seen tracking, exhausted-pool refusal, private histories and exclusions, append-only rules, immutable active question sets. Emulators only.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});


