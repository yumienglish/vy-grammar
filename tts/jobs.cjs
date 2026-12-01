// Build the ElevenLabs job list for Vy's Grammar Path: every spoken string → clip(s) + voice chosen from the sentence content.
// node tts/jobs.cjs  → tts/jobs.json  (then: node tts/gen.cjs, then node tts/map.cjs → tts.js)
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..');
const {LESSONS}=new Function(fs.readFileSync(ROOT+'/data.js','utf8')+';return {LESSONS};')();
const plain=s=>String(s||'').replace(/\[(?:s|v|a|j|u):([^\]]*)\]/g,'$1').trim();

// American voices (premade + 3 library voices added to the account: Cherry Twinkle, Teddy Twinkle, Carol)
const V={
 cherry:'XJ2fW4ybq7HouelYYGcL', // little girl (cartoon)
 teddy:'XjGYkUkzth8BPs29fmcV',  // little boy (cartoon)
 jessica:'cgSgspJ2msm6clMCkdW9',laura:'FGY2WhTYpPnrIDTdsKH5',sarah:'EXAVITQu4vr4xnSDxMaL', // young women
 liam:'TX3LPaxmHKxFdv7VOQHJ',will:'bIHbv24MWmeRgasZH58o',   // young men
 matilda:'XrExE9yKIg1WjnnlVkGX',bella:'hpp4J3VqNfWAUOO0d1Us', // women
 chris:'iP95p4xoKVk53GoZ742B',eric:'cjVigY5qzO86Huf0OWal',brian:'nPczCjzI2devNBz1zQrb',roger:'CwhRBWXzGAHq8TQ4Fs17', // men
 bill:'pqHfZKP75CvOlQylNhV4',   // old man
 carol:'5u41aNhyCU6hXOcjPPv0'   // old woman
};
const POOL={
 kid:['cherry','teddy','jessica','liam','laura','will'],
 girl:['cherry','jessica','laura'],boy:['teddy','liam','will'],
 woman:['matilda','bella','sarah'],man:['brian','eric','chris','roger'],
 she:['sarah','jessica','matilda','laura','bella'],he:['liam','chris','will','eric','brian'],
 teacher:['matilda','chris','bella','eric'],
 any:['sarah','eric','laura','chris','bella','will','matilda','roger','jessica','liam']
};
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0};
const pick=(pool,t)=>POOL[pool][hash(t)%POOL[pool].length];
const F_NAMES=/^(lan|mai|anna|yumi|aya|hoa|vy)\b/,M_NAMES=/^(nam|tom|ken|kenji|minh|lucas|max|leo)\b/;
// 2026-12-01: the cartoon kid voices rose at sentence ends → replaced by teen voices (substitution keeps every other clip's voice)
const RETIRED={cherry:['jessica','laura'],teddy:['liam','will']};
function role(t){const v=role0(t);return RETIRED[v]?RETIRED[v][hash(t+'~')%2]:v}
function role0(t){
 const s=t.toLowerCase().replace(/^(hi!|yes,|no,|but|and)\s+/,'');
 if(/grandma|grandmother|granny/.test(s))return 'carol';
 if(/grandpa|grandfather/.test(s))return 'bill';
 if(/^[a-z']+( [a-z']+){0,2}\.( [a-z']+( [a-z']+){0,2}\.){2,}$/i.test(t))return pick('teacher',t); // word lists ("Get up. Have breakfast. …")
 if(/^(my (mother|mum|mom)|her mother)\b/.test(s))return pick('woman',t);
 if(/^(my (father|dad)|his father)\b/.test(s))return pick('man',t);
 if(/^(my (sister|sisters)|she|her)\b/.test(s)||F_NAMES.test(s)||/^(does|is|can) (she|mai|lan)\b/.test(s))return pick('she',t);
 if(/^(my (brother|brothers)|he|his)\b/.test(s)||M_NAMES.test(s)||/^(does|is|can) (he|tom)\b/.test(s))return pick('he',t);
 if(/^(i am vy|i'm vy)/.test(s))return pick('girl',t);
 if(/^(i am lucas)/.test(s))return pick('boy',t);
 if(/^(do|are|can|what|where|how|is there|are there) (you|your)\b|what's your|what time do you|is there .*your/.test(s))return pick('teacher',t);
 if(/^(i|i'm|we|we're|my name|my friends|on sundays my)\b/.test(s))return pick('kid',t);
 return pick('any',t);
}
const speakable=t=>t.replace(/…/g,'...').replace(/[’‘]/g,"'").replace(/\s\/\s/g,' ').trim();

// file names stay stable: a clip (voice + text) keeps the name it had in the previous jobs.json; new clips get the next number
const PREV=new Map();let n=0;
try{JSON.parse(fs.readFileSync(__dirname+'/jobs.json','utf8')).jobs.forEach(j=>{PREV.set(j.voice+'|'+j.text,j.f);n=Math.max(n,+j.f.match(/\d+/)[0])})}catch(e){}
const jobs=[];const seen=new Map();
const clip=(text,voice)=>{text=speakable(text);const k=voice+'|'+text;if(seen.has(k))return seen.get(k);const f=PREV.get(k)||'c'+String(++n).padStart(3,'0')+'.mp3';seen.set(k,f);jobs.push({f,voice,vid:V[voice],text});return f};
const MAP={},SP={},LIST=[];
const isList=t=>/^[a-z']+,?( [a-z']+){0,2}\.( [a-z']+,?( [a-z']+){0,2}\.){2,}$/i.test(t); // "Always. Usually. …", "Yes, he does. No, they don't. …"
// 1) card examples + model answers (dialogues "A — B" get two voices)
for(const L of LESSONS){const all=[];(L.cards||[]).forEach(c=>(c.ex||[]).forEach(e=>all.push(plain(e))));(L.q||[]).forEach(q=>all.push(plain(q.s)));
 for(const t of all){if(!t||MAP[t])continue;
  if(isList(t)){const v=role(t);MAP[t]=t.split(/(?<=\.)\s+/).map(it=>clip(it,v));LIST.push(t);continue} // one clip per item, longer gaps
  const parts=t.split(/\s+—\s+/);
  if(parts.length>1){const a=role(parts[0]);let b=role(parts[1]);
   if(b===a)b=pick(/\b(i|we)\b/i.test(parts[1])?'kid':'any',parts[1]+'#');if(b===a)b=a==='jessica'?'liam':'jessica';
   MAP[t]=[clip(parts[0],a),clip(parts[1],b)];}
  else MAP[t]=[clip(t,role(t))];}}
// 2) speaking models: one fixed voice per lesson, sentence by sentence
const SPV={u1l1:'jessica',u1l2:'liam',u1l3:'laura',u2l1:'liam',u2l2:'sarah',u2l3:'will',u3l1:'laura',u3l2:'jessica',u3l3:'liam',fcan:'laura',u4l1:'will',u4l2:'sarah',u4l3:'jessica',fhave:'will'};
const firstJobs=jobs.length;
for(const L of LESSONS){if(!L.sp)continue;const sl=L.sp.sl;const voice=SPV[L.id]||'jessica';
 for(const p of plain(L.sp.tpl).split(/(?<=[.!?])\s+/)){
  const ks=[...new Set([...p.matchAll(/\{([a-z]+)/g)].map(m=>m[1]))];let vals=[{}];
  for(const k of ks){const nv=[];vals.forEach(v=>sl[k].forEach((o,i)=>nv.push({...v,[k]:i})));vals=nv}
  for(const v of vals){const s=p.replace(/\{([a-z]+)(?:\.(\d))?\}/g,(_,k,i)=>{const o=sl[k][v[k]];return Array.isArray(o)?o[i||0]:o}).trim();
   SP[L.id+'|'+s]=clip(s,voice);}}}
fs.writeFileSync(__dirname+'/jobs.json',JSON.stringify({jobs,MAP,SP,LIST},null,1));
const ch=a=>a.reduce((x,j)=>x+j.text.length,0);
console.log('clips',jobs.length,'(examples/answers',firstJobs,ch(jobs.slice(0,firstJobs)),'chars; speaking',jobs.length-firstJobs,ch(jobs.slice(firstJobs)),'chars) → credits ≈',Math.ceil(ch(jobs)/2));
if(process.argv[2]==='show')jobs.slice(0,firstJobs).forEach(j=>console.log(j.voice.padEnd(8),j.text));
