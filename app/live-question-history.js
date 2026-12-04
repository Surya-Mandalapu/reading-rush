import {doc,getDocFromServer,setDoc,arrayUnion,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
export function freshQuestions(bank,filters,excluded){
 const seen=new Set(excluded),unique=new Map();
 for(const q of bank)if(q.subject===filters.subject&&(filters.category==='All'||q.domain===filters.category)&&(filters.difficulty==='All'||q.difficulty===filters.difficulty)&&!seen.has(q.id))unique.set(q.id,q);
 return [...unique.values()];
}
export function createLiveHistory(db,uid,knownIds){
 const key='dosprep-live-seen:'+uid,valid=new Set(knownIds),seen=new Set(),pending=new Set();let loaded=false,loading;
 try{for(const id of JSON.parse(localStorage.getItem(key)||'[]'))if(valid.has(id)){seen.add(id);pending.add(id);}}catch{}
 const ref=doc(db,'liveProgress',uid),save=()=>{try{localStorage.setItem(key,JSON.stringify([...seen]));}catch{}};
 async function flush(){if(!pending.size)return;const ids=[...pending];await setDoc(ref,{questionIds:arrayUnion(...ids),updatedAt:serverTimestamp()},{merge:true});ids.forEach(id=>pending.delete(id));}
 return {
  ids:()=>[...seen],
  async publish(roomCode){await setDoc(doc(db,'rooms',roomCode,'exclusions',uid),{questionIds:[...seen],updatedAt:serverTimestamp()});},
  async load(){
   if(loading)return loading;
   loading=(async()=>{const snapshot=await getDocFromServer(ref);for(const id of snapshot.data()?.questionIds||[])if(valid.has(id)){seen.add(id);pending.delete(id);}loaded=true;save();await flush();return [...seen];})();
   try{return await loading;}finally{loading=null;}
  },
  async remember(id){if(!valid.has(id)||seen.has(id)&&!pending.has(id))return;seen.add(id);pending.add(id);save();if(loaded)await flush();},
  retry:flush
 };
}
