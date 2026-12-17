// v1.0.2: closed factual references, deliberately open pedagogical text.
export const CHAT_VERSION='2.0';
export const MAX_QUESTION=1200,MAX_HISTORY=4,MAX_EXERCISES=20;
const exact=(x,ks)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const fail=code=>{throw Object.assign(Error(code),{code})};
const text=(x,n)=>typeof x==='string'&&x.trim().length>0&&x.length<=n&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x);
const array=(x,max,check)=>Array.isArray(x)&&x.length<=max&&x.every(check);
const privateText=/(?:sb_secret_[a-z0-9_-]{12,}|bearer\s+[a-z0-9._-]{12,}|eyJ[\w-]{12,}\.eyJ[\w-]+\.[\w-]+|(?:ФИО|аты-жөні|имя ученика)\s*[:=])|\b(?:\d{12}|AIza[\w-]{20,}|sk-[\w-]{20,})\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+7|\+8)[\s()-]*\d[\d\s()-]{8,14}|(?:ИИН|ЖСН|паспорт|номер\s+телефона|адрес\s+проживания)\s*[:=]/iu;
export function validateQuestion(q){if(!text(q,MAX_QUESTION))fail('INVALID_QUESTION');if(privateText.test(q))fail('PRIVATE_TEXT');return q.trim()}
export function requestedCount(q){const words={один:1,одно:1,два:2,две:2,три:3,четыре:4,пять:5,шесть:6,семь:7,восемь:8,девять:9,десять:10,бір:1,екі:2,үш:3,төрт:4,бес:5,алты:6,жеті:7,сегіз:8,тоғыз:9,он:10};const m=q.match(/(?:^|[\s:])(\d+|один|одно|два|две|три|четыре|пять|шесть|семь|восемь|девять|десять|бір|екі|үш|төрт|бес|алты|жеті|сегіз|тоғыз|он)\s*(?:(?:сложных|разных|простых|новых|л[её]гких|сложные|разные|простые|новые|күрделі|жеңіл|жаңа)\s+)?(?:задани[яйе]|упражнени[яйе]|задач[аи]?|пример[аов]*|вопрос[аов]*|тапсырма|есеп|жаттығу)/iu);if(!m)return null;const n=/^\d+$/.test(m[1])?Number(m[1]):words[m[1].toLowerCase()];if(n===undefined)return null;if(!Number.isSafeInteger(n)||n<1||n>MAX_EXERCISES)fail('EXERCISE_LIMIT');return n}
export function validateHistory(history){if(!array(history,MAX_HISTORY,h=>exact(h,['question','answer'])&&text(h.question,MAX_QUESTION)&&text(h.answer,4500)))fail('INVALID_HISTORY');for(const h of history){validateQuestion(h.question);if(privateText.test(h.answer))fail('PRIVATE_TEXT')}return history}
export function requestSpec(q,history=[]){
 validateQuestion(q);validateHistory(history);
 const direct=requestedCount(q),follow=/(?:предыдущие задания|предыдущие упражнения|предыдущие примеры|те же|эти задания|сложнее|легче|алдыңғы тапсырма|алдыңғы есеп|қиынырақ|жеңілірек)/iu.test(q);
 let count=direct,topic=q;
 if(count===null&&follow){
  const previous=history.at(-1);
  if(previous){
   count=requestedCount(previous.question);
   topic=previous.question;
   try{
    const xs=JSON.parse(previous.answer).exercises;
    if(Array.isArray(xs)&&xs.length>0&&xs.length<=MAX_EXERCISES){
     count=xs.length;
     if(xs.every(x=>x.operation==='compare'))topic='сравнение дробей';
    }
   }catch{/* Plain or truncated previous text is allowed. */}
  }
 }
 const comparison=count!==null&&/(?:сравн[а-яё]*\s+(?:обыкновенных\s+)?дроб|бөлшектерді\s+салыстыр)/iu.test(topic)&&!/(сложен|вычитан|қосу|азайту)/iu.test(topic);
 const lesson=/план\s+(?:урока|занятия)|сабақ(?:тың)?\s*жоспар/iu.test(q);
 const minutes=q.match(/(\d+)\s*(?:минут|мин(?:\.|\s|$)|минуттық)/iu);
 
 const noPractice=/(?:без (?:отдельных )?(?:упражнений|заданий|примеров)|(?:тапсырма|жаттығу) қоспа|не добавляй (?:упражнения|задания))/iu.test(q);
 const noLesson=/(?:без плана|без урока|только объясни|жоспар қоспа)/iu.test(q);
 const usesLesson=!noLesson&&(lesson||/план следующего урока|поурочный план|план на урок|урок на|сабаққа жоспар/iu.test(q)||/(?:предыдущ|переведи|продолж|адаптируй|измени|алдыңғы)/iu.test(q)&&/(?:план|сабақ)/iu.test(history.at(-1)?.question??''));
 const duration=usesLesson&&minutes?Number(minutes[1]):null;
 if(duration!==null&&(duration<5||duration>120))fail('LESSON_DURATION');
 return {count:noPractice?null:count,lesson:usesLesson,duration,comparison,noPractice};
}
const str={type:'string'},strings=(maxItems)=>({type:'array',items:str,maxItems});
const obj=(properties)=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
export function chatSchema(e){
 const fraction={type:'array',items:{type:'integer',minimum:-100000,maximum:100000},minItems:2,maxItems:2};
 return obj({schema_version:{type:'string',enum:[CHAT_VERSION]},context_fingerprint:{type:'string',enum:[e.fingerprint]},language:{type:'string',enum:['ru','kk']},evidence_refs:{type:'array',items:{type:'string',enum:e.facts.map(f=>f.evidence_id)},maxItems:32},explanation:str,recommendations:strings(10),exercises:{type:'array',maxItems:MAX_EXERCISES,items:obj({prompt:str,level:{type:'string',enum:['basic','medium','advanced']},operation:{type:'string',enum:['compare','add','subtract','multiply','divide','simplify','other']},left:fraction,right:fraction,answer:str})},lesson:{type:'array',maxItems:12,items:obj({minutes:{type:'integer',minimum:1,maximum:120},activity:str})},limitations:strings(8),follow_up:strings(4)});
}
const gcd=(a,b)=>{a=a<0n?-a:a;b=b<0n?-b:b;while(b){const t=a%b;a=b;b=t}return a||1n};
const reduce=(n,d)=>{if(d===0n)fail('INVALID_EXERCISE');if(d<0n){n=-n;d=-d}const g=gcd(n,d);return [n/g,d/g]};
const form=(x)=>x[1]===1n?String(x[0]):x[0]+'/'+x[1];
const pair=x=>Array.isArray(x)&&x.length===2&&x.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=100000)&&x[1]>0;
function parseFraction(s){const m=String(s).trim().match(/^(-?\d{1,12})(?:\s*\/\s*(\d{1,12}))?$/);if(!m)return null;try{return reduce(BigInt(m[1]),BigInt(m[2]||'1'))}catch{return null}}
export function checkedExercise(x){
 if(!exact(x,['prompt','level','operation','left','right','answer'])||!text(x.prompt,1000)||!text(x.answer,1000)||!['basic','medium','advanced'].includes(x.level)||!['compare','add','subtract','multiply','divide','simplify','other'].includes(x.operation)||!pair(x.left)||!pair(x.right))fail('INVALID_EXERCISE');
 if(x.operation==='other')return {...x,verification:'unverified',verified_answer:null,expression:null};
 const [a,b]=x.left.map(BigInt),[c,d]=x.right.map(BigInt),left=a+'/'+b,right=c+'/'+d;
 let correct,verified,expression,canonicalAnswer;
 if(x.operation==='compare'){correct=a*d===c*b?'=':a*d>c*b?'>':'<';verified=x.answer.trim()===correct;expression=left+' □ '+right;canonicalAnswer=correct}
 else{
  const values={add:[a*d+c*b,b*d],subtract:[a*d-c*b,b*d],multiply:[a*c,b*d],divide:[a*d,b*c],simplify:[a,b]};
  const r=reduce(...values[x.operation]),m=parseFraction(x.answer);canonicalAnswer=form(r);verified=!!m&&m[0]===r[0]&&m[1]===r[1];if(x.operation==='simplify')verified&&=x.answer.trim()===canonicalAnswer;
  expression=x.operation==='simplify'?left: left+' '+({add:'+',subtract:'−',multiply:'×',divide:'÷'})[x.operation]+' '+right;
 }
 return {...x,verification:verified?'verified':'corrected',verified_answer:canonicalAnswer,expression};
}
export function validateChatResponse(r,e,q,history=[],duration=45){
 const spec=requestSpec(q,history),keys=Object.keys(chatSchema(e).properties);
 if(!exact(r,keys)||r.schema_version!==CHAT_VERSION||r.context_fingerprint!==e.fingerprint||!['ru','kk'].includes(r.language)||!text(r.explanation,9000)||!array(r.recommendations,10,x=>text(x,1500))||!array(r.limitations,8,x=>text(x,1000))||!array(r.follow_up,4,x=>text(x,500))||!array(r.evidence_refs,32,x=>typeof x==='string'&&e.facts.some(f=>f.evidence_id===x))||new Set(r.evidence_refs).size!==r.evidence_refs.length||!array(r.exercises,MAX_EXERCISES,x=>!!x)||!array(r.lesson,12,x=>exact(x,['minutes','activity'])&&Number.isInteger(x.minutes)&&x.minutes>=1&&x.minutes<=120&&text(x.activity,1200)))fail('UNVERIFIED_RESPONSE');
 if(/(?:на казахском|қазақша|қазақ тілінде)/iu.test(q)&&r.language!=='kk')fail('LANGUAGE_MISMATCH');
 if(/(?:на русском|орысша|орыс тілінде)/iu.test(q)&&r.language!=='ru')fail('LANGUAGE_MISMATCH');
 // Do not present an unsolicited 45-minute lesson as an answer to an explanation.
 r={...r,exercises:spec.noPractice?[]:r.exercises,lesson:spec.lesson?r.lesson:[]};
 if(spec.count!==null&&r.exercises.length!==spec.count)fail('EXERCISE_COUNT');
 if((spec.lesson&&!r.lesson.length)||(r.lesson.length&&r.lesson.reduce((a,x)=>a+x.minutes,0)!==(spec.duration??duration)))fail('LESSON_DURATION');
 // Analytical percentages belong in linked fact cards. Fractions and hypothetical examples remain valid.
 const prose=[r.explanation,...r.recommendations,...r.limitations,...r.follow_up,...r.lesson.map(x=>x.activity),...r.exercises.flatMap(x=>[x.prompt,x.answer])];
 for(const t of prose){
  if(/\d\s*(?:%|п\.\s*п\.|процент|пайыз)/iu.test(t)&&/(осво|класс|сынып|меңгер|прирост|учени|диагност|издани|e\d+|оқушы)/iu.test(t))fail('UNVERIFIED_STATISTIC');
 }
 const exercises=r.exercises.map(checkedExercise);
 if(spec.comparison&&exercises.some(x=>x.operation!=='compare'))fail('EXERCISE_OPERATION');
 if(new Set(exercises.map(x=>x.expression??x.prompt)).size!==exercises.length)fail('DUPLICATE_EXERCISES');
 return {raw:structuredClone(r),exercises,facts:r.evidence_refs.map(id=>e.facts.find(f=>f.evidence_id===id))};
}
// Historical text is explicit, bounded and only from the same trusted context.
export function chatHistory(entries,e){
 const turns=entries.filter(x=>x.mode==='gemini'&&x.generative&&x.e.fingerprint===e.fingerprint).slice(0,MAX_HISTORY).reverse();
 return turns.map(x=>({question:x.question,answer:JSON.stringify({explanation:x.response.explanation,recommendations:x.response.recommendations,exercises:x.response.exercises.map(ex=>{const v=checkedExercise(ex);return {...ex,answer:v.verified_answer??ex.answer}}),lesson:x.response.lesson}).slice(0,4500)}));
}
