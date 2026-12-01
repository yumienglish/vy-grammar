// Check that every string the page can pass to say() has ElevenLabs clips (same lookup as ttsFiles() in app.js).
const fs=require('fs'),path=require('path');const ROOT=path.join(__dirname,'..');
const {LESSONS}=new Function(fs.readFileSync(ROOT+'/data.js','utf8')+';return {LESSONS};')();
const {TTS,TTS_SP}=new Function(fs.readFileSync(ROOT+'/tts.js','utf8')+';return {TTS,TTS_SP};')();
const plain=s=>String(s||'').replace(/\[(?:s|v|a|j|u):([^\]]*)\]/g,'$1');
const look=(t,id)=>{t=t.trim();if(TTS[t])return TTS[t];const o=[];for(const s of t.split(/(?<=[.!?])\s+/)){const f=TTS_SP[id+'|'+s.trim()];if(!f)return null;o.push(f)}return o};
let bad=[],n=0;
for(const L of LESSONS){const all=[];(L.cards||[]).forEach(c=>c.ex.forEach(e=>all.push(plain(e))));L.q.forEach(q=>all.push(plain(q.s)));
 all.forEach(t=>{n++;if(!look(t,L.id))bad.push(L.id+' '+t)});
 const sl=L.sp.sl,ks=Object.keys(sl);let combos=[{}];ks.forEach(k=>{const nv=[];combos.forEach(c=>sl[k].forEach((_,i)=>nv.push({...c,[k]:i})));combos=nv});
 combos.forEach(c=>{n++;const t=plain(L.sp.tpl).replace(/\{([a-z]+)(?:\.(\d))?\}/g,(_,k,i)=>{const o=sl[k][c[k]];return Array.isArray(o)?o[i||0]:o});if(!look(t,L.id))bad.push(L.id+' SP '+t)});}
console.log('checked',n,'missing',bad.length);bad.slice(0,20).forEach(b=>console.log(' ',b));
