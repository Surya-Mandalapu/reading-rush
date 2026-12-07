/* Read-only import of the exact IDs already present in the user's PDF bank. */
import fs from 'node:fs/promises';
import path from 'node:path';
const source=await fs.readFile('app/questions.js','utf8'),bank=JSON.parse(source.slice(source.indexOf('['),source.lastIndexOf(']')+1));
const endpoint='https://qbank-api.collegeboard.org/msreportingquestionbank-prod/questionbank';
await fs.mkdir('tmp/native-content',{recursive:true});
const indexes=[];
for(const [test,domain] of [[1,'INI,CAS,EOI,SEC'],[2,'H,P,Q,S']]){
 const response=await fetch(endpoint+'/digital/get-questions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({asmtEventId:99,test,domain})});
 if(!response.ok)throw Error('Metadata fetch failed: '+response.status);indexes.push(...await response.json());
}
const lookup=new Map(indexes.map(q=>[q.questionId,q]));
const missing=bank.filter(q=>!lookup.has(q.id));if(missing.length)throw Error('Missing source metadata for '+missing.map(q=>q.id).join(','));
await fs.writeFile('tmp/native-content/source-index.json',JSON.stringify(indexes.filter(q=>bank.some(x=>x.id===q.questionId))));
let position=0,completed=0;const failures=[];
await Promise.all(Array.from({length:4},async()=>{
 while(position<bank.length){
  const q=bank[position++],externalId=lookup.get(q.id).external_id||lookup.get(q.id).ibn,file=path.join('tmp/native-content',q.id+'.json');
  try{const cached=JSON.parse(await fs.readFile(file,'utf8'));if(cached.externalid===externalId&&cached.stem){completed++;continue;}}catch{}
  let last;
  for(let attempt=0;attempt<4;attempt++)try{
   const response=await fetch(endpoint+'/digital/get-question',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({external_id:externalId}),signal:AbortSignal.timeout(20000)});
   if(!response.ok)throw Error('HTTP '+response.status);let data=await response.json();
   if(data.item_id===externalId&&(data.prompt||data.body)){
    const raw=data,choices=raw.answer?.choices;
    const choice=raw.answer?.correct_choice||raw.answer?.rationale?.match(/Choice ([ABCD]) is (?:the best answer|correct)/i)?.[1];
    data={externalid:externalId,legacy:true,stimulus:raw.prompt?(raw.body||''):'',stem:raw.prompt||raw.body,rationale:raw.answer?.rationale||'',type:choices?'mcq':'spr',answerOptions:choices?Object.values(choices).map(option=>({content:typeof option==='string'?option:option.content||option.body||option.text||''})):[],correct_answer:choices&&choice?[String(choice).toUpperCase()]:[],legacySource:raw};
   }
   if(data.externalid!==externalId||!data.stem)throw Error('Unexpected question payload');
   const temporary=file+'.tmp';await fs.writeFile(temporary,JSON.stringify(data));await fs.rename(temporary,file);last=null;break;
  }catch(e){last=e;await new Promise(r=>setTimeout(r,750*(attempt+1)));}
  if(last)failures.push({id:q.id,error:last.message});completed++;
  if(completed%100===0)console.log(`${completed}/${bank.length} matched source questions cached`);
  await new Promise(r=>setTimeout(r,200));
 }
}));
await fs.writeFile('tmp/native-content/import-report.json',JSON.stringify({total:bank.length,completed,failures},null,2));
console.log(JSON.stringify({total:bank.length,completed,failures:failures.length}));if(failures.length)process.exitCode=1;
