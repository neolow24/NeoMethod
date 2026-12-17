import {publicClient} from '../public-client.mjs';
import {validateQuestion,requestSpec,validateChatResponse,chatHistory,MAX_QUESTION} from '../../ai/generative.mjs';
import {download} from './data-management.mjs';
import {el,button,alert,chip,section,empty,select,details,muted,fmt,goalName,goalOptions,className,editionName,language,tr,link} from '../components.mjs';
import {CONTEXTS,contextLabels,DURATIONS,describe,snapshot,classify} from '../../ai/context.mjs';
import {buildEvidence,sha,canonical} from '../../ai/evidence.mjs';
import {originLabel} from '../../ai/provenance.mjs';
import {renderModel,factText} from '../../ai/methodologist.mjs';
import {Session} from '../../ai/session.mjs';
const route={overview:'overview',goal:'goals',comparison:'comparison',sensitivity:'comparison',planning:'planning',accepted:'planning'};
const ERROR={LANGUAGE_MISMATCH:'Gemini ответил не на запрошенном языке.',INVALID_HISTORY:'История диалога недопустима или слишком длинная. Очистите диалог.',INVALID_QUESTION:'Введите вопрос (до 1200 символов).',PRIVATE_TEXT:'Удалите персональные данные или секреты из вопроса и истории.',EXERCISE_LIMIT:'Запросите от 1 до 20 заданий за ответ.',EXERCISE_COUNT:'Gemini вернул неверное число заданий.',LESSON_DURATION:'Gemini вернул некорректную длительность урока.',DUPLICATE_EXERCISES:'Gemini повторил задания.',INCOMPLETE_RESPONSE:'Ответ Gemini был неполным.',GATEWAY_AUTH:'Токен доступа к локальному gateway не принят.',RATE_LIMIT:'Лимит запросов провайдера.',GATEWAY_LIMIT:'Лимит облачных запросов исчерпан. Локальный помощник доступен.',PROVIDER_AUTH:'Провайдер отклонил авторизацию.',PROVIDER_UNAVAILABLE:'Провайдер временно недоступен.',STALE_CONTEXT:'Снимок изменился.',NETWORK:'Сеть недоступна.',TIMEOUT:'Истекло время ожидания.',UNVERIFIED_RESPONSE:'Ответ не прошёл проверку фактов.',INVALID_JSON:'Некорректный JSON.',CLOUD_UNAVAILABLE:'Облачный режим недоступен.',LOCAL_ONLY:'Этот контекст доступен только локально.',PROVIDER_NOT_CONFIGURED:'Провайдер не настроен.',INVALID_OR_UNVERIFIED:'Ответ или параметры не прошли проверку.'};
const showError=x=>ERROR[x]??'Облачный ответ недоступен или не прошёл валидацию.';
const prompts=[
 ['goal','Почему цель является сложной?'],['comparison','Объясни различия между изданиями учебников.'],['comparison','Почему сопоставлены именно эти классы?'],['sensitivity','Как изменится сравнение при другом пороге?'],['planning','Почему рекомендуется перенести один час?'],[null,'Какие ограничения есть у анализа?'],['goal','Составь план занятия по повторению.'],['goal','Предложи задания для учеников, не достигших порога освоения.'],[null,'Какие дополнительные данные необходимы?']
];
export function initAI(s){
 const a={context:'overview',mode:'local',question:'',duration:45,consent:false,availability:null,evidence:null,key:null,loading:false,busy:false,error:'',notice:'',session:new Session(),generation:0,requestTicket:0,rawHash:null,last:null};
 s.ai=a;return a;
}
export function invalidateAI(s){if(!s?.ai)return;s.ai.session.cancel();s.ai.quickPending=false;s.ai.busy=false;s.ai.loading=false;s.ai.generation++;s.ai.requestTicket++;s.ai.consent=false;s.ai.key=null;}
export function selectAIContext(s,ctx,render){const a=s.ai??initAI(s);if(a.context!==ctx){invalidateAI(s);a.context=ctx;if(ctx==='accepted')a.mode='local';else if(!a.modeExplicit&&a.availability?.generative&&a.availability?.token_required===false&&s.provenance.trustedDemo)a.mode='gemini';a.evidence=null;a.error='';a.notice='';a.consent=false;} if(render)render();}
function refresh(s,render){
 const a=s.ai;let d,key;
 try{d=describe(s,a.context);key=canonical([d,a.context==='accepted'?s.plan.accepted:null]);}
 catch(e){invalidateAI(s);a.evidence=null;a.key=null;a.error='Контекст недоступен: проверьте выбранную область.';return;}
 if(a.key===key)return;
 if(a.key!==null){a.session.cancel();a.requestTicket++;}
 a.key=key;a.evidence=null;a.error='';a.loading=true;a.busy=false;a.consent=false;const generation=++a.generation;
 (async()=>{try{const e=await buildEvidence(d,snapshot(s.engine,d,s.plan.accepted),await (a.rawHash??=sha(s.data)),s.provenance);if(generation===a.generation)a.evidence=e;}
 catch{if(generation===a.generation)a.error='Нет доступного аналитического снимка. Проверьте фильтры, выберите цель или примите план.';}
 finally{if(generation===a.generation){a.loading=false;if(s.route==='ai')render();}}})();
}
function scopeText(s,f){
 const q=f.scope,items=[];
 if(q.goal_code)items.push(s.view==='simple'?goalName(s,q.goal_code)+' · '+q.goal_code:q.goal_code+' · '+goalName(s,q.goal_code));
 if(q.class_id)items.push(className(s,q.class_id));
 if(q.a&&q.b)items.push(className(s,q.a)+' ↔ '+className(s,q.b)+(q.side?' · '+className(s,q[q.side]):''));
 if(q.edition_a)items.push(editionName(s,q.edition_a)+' / '+editionName(s,q.edition_b));
 if(q.language)items.push(language(q.language));
 if(q.caliper_pp!==undefined)items.push('Порог '+fmt(q.caliper_pp)+' п. п.');
 if(q.move)items.push('Перенос '+q.move+' · '+q.donor+' → '+q.recipient);
 if(q.role)items.push(q.role==='donor'?'Донор':'Получатель');
 if(q.group)items.push('Полные наблюдения');
 return items.join(' · ')||'Весь выбранный срез';
}
function displayFact(f){if(f.metric==='source_kind')return 'Источник: '+(f.value==='synthetic'?'Синтетические данные':'Импортированные данные');if(f.unit==='category')return factText({...f,value:tr(f.value)});if(f.unit==='codes')return factText({...f,value:f.value.map(tr)});return factText(f);}
const factRow=(s,f)=>el('div',{class:'ai-fact'},el('div',{},el('small',{},scopeText(s,f)),el('strong',{},displayFact(f))),el('code',{},f.evidence_id));
function copyText(text){if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(text);return Promise.reject(Error());}
function generatedAnswer(s,entry,render,go){
 const a=s.ai,e=entry.e,r=validateChatResponse(entry.response,e,entry.question,entry.dialogHistory,entry.duration),raw=r.raw,kk=raw.language==='kk',stale=!a.evidence||a.evidence.fingerprint!==e.fingerprint;
 const title=(ru,kz)=>kk?kz:ru;
 const facts=[...new Map([...r.facts,...e.facts.filter(f=>e.anchors.includes(f.evidence_id))].map(f=>[f.evidence_id,f])).values()];
 const output=[entry.question,raw.explanation,...raw.recommendations,...r.exercises.map(x=>x.prompt+' · '+(x.expression??'')+' · '+(x.verified_answer??x.answer)),...raw.lesson.map(x=>x.minutes+' — '+x.activity),...raw.limitations,...facts.map(displayFact)].join('\n');
 return el('article',{class:'panel ai-answer'},el('div',{class:'ai-answer-top'},el('div',{},el('div',{class:'inline'},chip('Gemini · генеративный ИИ','good'),stale?chip('Прежний контекст','warn'):chip('Текущий контекст','good')),el('h2',{},entry.question),el('small',{class:'muted'},contextLabels[e.context]+' · '+e.fingerprint.slice(0,12))),button('Копировать',()=>copyText(output).then(()=>{a.notice='Ответ скопирован.';render();},()=>{a.notice='Копирование недоступно.';render();}),'secondary')),
 alert(title('Текст создан ИИ. Аналитические показатели ниже взяты из ядра; методические гипотезы и свободный текст требуют проверки учителем.','Мәтінді ЖИ құрастырды. Төмендегі талдау көрсеткіштері жүйеден алынған; әдістемелік ұсыныстарды мұғалім тексеруі тиіс.'),'info'),
 stale?alert('Ответ относится к прежнему снимку.','warn'):null,
 el('div',{class:'ai-section'},el('h3',{},title('Объяснение Gemini','Gemini түсіндірмесі')),el('p',{class:'generated-text'},raw.explanation)),
 facts.length?el('div',{class:'ai-section'},el('h3',{},title('Подтверждённые факты','Расталған деректер')),facts.slice(0,4).map(f=>factRow(s,f)),facts.length>4?details(title('Все факты','Барлық деректер')+' ('+facts.length+')',facts.slice(4).map(f=>factRow(s,f))):null):null,
 raw.recommendations.length?el('div',{class:'ai-section'},el('h3',{},title('Методические рекомендации','Әдістемелік ұсыныстар')),el('ul',{},raw.recommendations.map(x=>el('li',{},x)))):null,
 r.exercises.length?el('div',{class:'ai-section'},el('h3',{},title('Задания','Тапсырмалар')+' · '+r.exercises.length),r.exercises.map((x,i)=>el('div',{class:'generated-exercise'},el('strong',{},(i+1)+'. '+({basic:title('Базовый','Бастапқы'),medium:title('Средний','Орташа'),advanced:title('Сложный','Күрделі')})[x.level]),el('p',{},x.prompt),x.expression?el('div',{class:'exercise-expression'},x.expression):null,el('p',{},title('Ответ: ','Жауап: ')+ (x.verified_answer??x.answer)),chip(x.verification==='verified'?title('Вычисление проверено','Есептеу тексерілді'):x.verification==='corrected'?title('Ответ исправлен алгоритмом','Жауап алгоритммен түзетілді'):title('Проверить вручную','Қолмен тексеру қажет'),x.verification==='verified'?'good':'warn'))),muted(title('Проверяется выражение, а не весь смысл текста задачи.','Өрнек тексеріледі, есеп мәтінінің толық мағынасы емес.'))):null,
 raw.lesson.length?el('div',{class:'ai-section'},el('h3',{},title('План урока','Сабақ жоспары')+' · '+raw.lesson.reduce((a,x)=>a+x.minutes,0)+' '+title('мин','мин')),raw.lesson.map(x=>el('div',{class:'ai-fact'},el('span',{},x.activity),el('strong',{},x.minutes+' '+title('мин','мин'))))):null,
 el('div',{class:'ai-section'},el('h3',{},title('Ограничения','Шектеулер')),el('ul',{},[title('Демонстрационные данные синтетические. Выводы не доказывают причинность или гарантированный эффект.','Деректер синтетикалық. Қорытындылар себептілікті немесе кепілді нәтижені дәлелдемейді.'),...raw.limitations].map(x=>el('li',{},x)))),
 button(title('Скачать материал','Материалды жүктеу'),()=>download('NeoMethod-Gemini.txt',output,'text/plain;charset=utf-8'),'secondary'),el('div',{class:'ai-follow'},raw.follow_up.map(q=>button(q,()=>{a.question=q;a.consent=false;render();document.getElementById('ai-question')?.focus();},'plain'))));
}
function answer(s,entry,render,go){
 if(entry.generative)return generatedAnswer(s,entry,render,go);
 const a=s.ai,e=entry.e,r=renderModel(e,entry.response,entry.intent,entry.duration),stale=!a.evidence||a.evidence.fingerprint!==e.fingerprint;
 const order=e.context==='goal'?['mastery_pct','mastered','n','pre_pct','post_pct','gain_pp']:e.context==='comparison'||e.context==='sensitivity'?['pair_count','a_gain_pp','b_gain_pp','contrast_pp','n_a','n_b']:['planning','accepted'].includes(e.context)?['mastery_pct','hours','total_before','total_after']:['unique_students','class_count','mastery_pct','deficit_pp'];
 const highlight=r.facts.filter(f=>order.includes(f.metric)&&(!['comparison','sensitivity'].includes(e.context)||!f.scope.language&&f.scope.caliper_pp===undefined)&&(!['planning','accepted'].includes(e.context)||!['total_before','total_after'].includes(f.metric)||!f.scope.move)).sort((a,b)=>order.indexOf(a.metric)-order.indexOf(b.metric)).slice(0,6);
 const simple=s.view==='simple';
 const allFacts=()=>e.facts.map(f=>factRow(s,f));
 const exact=(metric,predicate=()=>true)=>r.facts.find(f=>f.metric===metric&&predicate(f.scope));
 const write=f=>f?displayFact(f)+' ['+f.evidence_id+']':'Нет данных';
 const narrative=[];
 if(e.context==='goal'){
  const g=e.scope.goal_codes[0],match=x=>x.goal_code===g&&!x.class_id;
  narrative.push(goalName(s,g)+': '+write(exact('mastered',match))+'; '+write(exact('n',match))+'; '+write(exact('mastery_pct',match))+'. '+write(exact('deficit_pp',match))+'. '+write(exact('problematic',match))+'. '+write(exact('coverage_pct',match))+'. '+write(exact('warnings',match))+'.');
 }else if(e.context==='comparison'||e.context==='sensitivity'){
  const base=x=>!x.language&&x.caliper_pp===undefined;
  narrative.push(write(exact('pair_count',base))+'. '+write(exact('a_gain_pp',base))+'; '+write(exact('b_gain_pp',base))+'; '+write(exact('contrast_pp',base))+'.');
  const pairs=r.facts.filter(f=>f.metric==='pair_status'&&f.value==='selected');
  for(const f of pairs){const q=f.scope;const gap=exact('gap_pp',x=>x.a===q.a&&x.b===q.b);narrative.push(className(s,q.a)+' ↔ '+className(s,q.b)+': пара выбрана ['+f.evidence_id+']; '+write(gap)+'.');}
  const refused=r.facts.filter(f=>f.metric==='pair_status'&&f.value==='incompatible');
  for(const f of refused){const q=f.scope;const why=exact('reasons',x=>x.a===q.a&&x.b===q.b);narrative.push(className(s,q.a)+' ↔ '+className(s,q.b)+': не сопоставлены ['+f.evidence_id+']; '+write(why)+'.');}
  const langs=r.facts.filter(f=>f.metric==='contrast_pp'&&f.scope.language);
  if(langs.length)narrative.push(langs.map(f=>language(f.scope.language)+': '+write(f)).join('; ')+'. '+(langs.some(f=>f.value?.decimal>0)&&langs.some(f=>f.value?.decimal<0)?'Направления различий в языковых группах неоднородны.':'Рассматривайте языковые группы отдельно.'));
 }else if(['planning','accepted'].includes(e.context)){
  for(const f of r.facts.filter(x=>x.metric==='hours'&&x.scope.move)){const sc=f.scope;const findRole=role=>exact('mastery_pct',q=>q.move===sc.move&&q.role===role&&!q.class_id);narrative.push(goalName(s,sc.donor)+' → '+goalName(s,sc.recipient)+': '+write(f)+'. Донор — '+write(findRole('donor'))+'; получатель — '+write(findRole('recipient'))+'. '+['donor','recipient'].map(role=>{const pred=q=>q.move===sc.move&&q.role===role;return (role==='donor'?'Донор: ':'Получатель: ')+write(exact('hours_before',pred))+' → '+write(exact('hours_after',pred));}).join('; ')+'. '+write(exact('donor_threshold_pct',q=>q.move===sc.move))+'.');}
  const before=exact('total_before',x=>!x.move),after=exact('total_after',x=>!x.move);narrative.push(write(before)+'; '+write(after)+'. '+(before&&after&&before.value!==null&&before.value===after.value?'Бюджет сохранён.':''));
 }
 const copy=()=>copyText([entry.question,...r.interpretation,...r.facts.map(f=>scopeText(s,f)+' — '+displayFact(f)+' ['+f.evidence_id+']'),...r.recommendations,...r.limitations,...(r.lesson?r.lesson.stages.map(x=>x.activity+': '+x.minutes+' мин'):[])].join('\n')).then(()=>{a.notice='Рекомендации скопированы.';render();},()=>{a.notice='Копирование недоступно в этом браузере.';render();});
 return el('article',{class:'panel ai-answer'},el('div',{class:'ai-answer-top'},el('div',{},el('div',{class:'inline'},chip(entry.mode==='local'?'Алгоритмический помощник':entry.mode==='gemini'?'Gemini · проверенный формат':'Groq · проверенный формат',entry.mode==='local'?'neutral':'good'),stale?chip('Прежний контекст','warn'):chip('Текущий контекст','good')),el('h2',{},entry.question),el('small',{class:'muted'},contextLabels[e.context]+' · снимок '+e.fingerprint.slice(0,12))),button('Копировать',copy,'secondary')),
 entry.reason?alert(showError(entry.reason)+' Использован локальный помощник. Он не продолжает свободный диалог и может дать только общую рекомендацию.','warn'):null,
 stale?alert('Факты относятся к прежним параметрам. Сформируйте новый ответ для текущего контекста.','warn'):null,
 el('div',{class:'ai-metrics'},highlight.map(f=>el('div',{class:'ai-metric'},el('small',{},displayFact(f).split(': ')[0]),el('strong',{},displayFact(f).split(': ').slice(1).join(': ')),el('small',{},f.scope.goal_code??(f.scope.language?language(f.scope.language):f.scope.move?'Перенос '+f.scope.move:'Выбранный срез')),simple?null:el('code',{},f.evidence_id)))),
 el('div',{class:'ai-section'},el('h3',{},simple?'Что это значит':'Интерпретация'),simple?details('Показатели и объяснение',narrative.map(x=>el('p',{},x))):narrative.map(x=>el('p',{},x)),r.interpretation.map(x=>el('p',{},x))),
 
 el('div',{class:'ai-section'},el('h3',{},'Методические действия'),el('ul',{},r.recommendations.map(x=>el('li',{},x))),muted('Методические гипотезы и действия, а не подтверждённые ошибки учеников.')),
 r.lesson?el('div',{class:'ai-section'},el('h3',{},'Примерный план занятия · '+r.lesson.duration_minutes+' минут'),el('p',{},goalName(s,r.lesson.goal_code)+' · '+r.lesson.goal_code+' — '+r.lesson.objective),r.lesson.stages.map(x=>el('div',{class:'ai-fact'},el('span',{},x.activity),el('strong',{},x.minutes+' мин'))),r.lesson.examples.length?details('Проверенные примеры и ответы',r.lesson.examples.map(x=>el('p',{},x.question+' · Ответ: '+x.answer))):null,muted('Продолжительность выбрана пользователем. Это не норматив академического часа.')):entry.intent==='lesson'?alert('Для плана занятия выберите одну учебную цель.','warn'):null,
 r.practice.length?el('div',{class:'ai-section'},el('h3',{},'Примеры дифференцированных заданий'),muted('Начните с первых примеров; затем попросите объяснить решение самостоятельно.'),r.practice.map(x=>el('div',{class:'ai-fact'},el('span',{},x.question),el('strong',{},'Ответ: '+x.answer)))):null,
 el('div',{class:'ai-section'},el('h3',{},'Ограничения анализа'),el('p',{},r.limitations[0]),details('Все ограничения',el('ul',{},r.limitations.slice(1).map(x=>el('li',{},x))))),
 (r.lesson||r.practice.length)?button('Скачать материал для урока',()=>download('NeoMethod-lesson.txt',[entry.question,r.lesson?goalName(s,r.lesson.goal_code)+': '+r.lesson.objective+' · '+r.lesson.duration_minutes+' минут':'Практические задания',...(r.lesson?r.lesson.stages.map(x=>x.minutes+' мин — '+x.activity):[]),...((r.lesson?.examples??r.practice).map(x=>x.question+' | Ответ: '+x.answer)),...r.limitations].join('\n'),'text/plain;charset=utf-8'),'primary',{id:entry===a.session.history[0]?'lesson-download':undefined}):null,
 details('Доказательства ответа ('+r.facts.length+')' ,r.facts.map(f=>factRow(s,f))),details('Все факты снимка ('+e.facts.length+')',allFacts()),
 el('div',{class:'actions'},link(stale?'Открыть текущий аналитический раздел':'Открыть аналитический раздел',route[e.context],()=>go(route[e.context])),button('Повторить запрос',()=>{a.question=entry.question;a.duration=entry.duration;a.notice='Вопрос восстановлен. Нажмите «Сформировать ответ» для текущего снимка.';render();},'secondary')),
 el('div',{class:'ai-follow'},r.followups.map(q=>button(q,()=>{a.question=q;a.consent=false;render();},'plain'))));
}
async function fetchStatus(){
 if(publicClient.enabled)return publicClient.status();
 const res=await fetch(new URL('../../api/ai/status',import.meta.url),{cache:'no-store',signal:AbortSignal.timeout(3000)});
 if(!res.ok)throw Error();
 const x=await res.json();if(x.schema_version!=='1.0')throw Error();
 return x;
}
async function remoteRequest(a,{e,intent,duration,provider,signal,question,history,generative}){
 try{
  if(publicClient.enabled){if(!generative)throw Object.assign(Error(),{code:'LOCAL_ONLY'});const obj=await publicClient.chat({provider,descriptor:e.descriptor,context_fingerprint:e.fingerprint,duration,question,history},signal);return obj.response;}
  const res=await fetch(new URL(generative?'../../api/ai/chat':'../../api/ai/ask',import.meta.url),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider,descriptor:e.descriptor,context_fingerprint:e.fingerprint,duration,...(generative?{question,history}:{intent})}),signal:AbortSignal.any([signal,AbortSignal.timeout(generative?50000:20000)])});
  let obj;try{obj=await res.json();}catch{throw Object.assign(Error('Invalid gateway JSON'),{code:'INVALID_JSON'});}if(!res.ok)throw Object.assign(Error('Cloud'),{code:obj.error});
  return obj.response;
 }catch(e){throw Object.assign(Error('Cloud request failed'),{code:e.code??(e.name==='TimeoutError'?'TIMEOUT':'NETWORK')});}
}
export function consumeConsent(a){const granted=a.consent===true;a.consent=false;return granted;}
export function aiPage(s,{render,go}){
 const a=s.ai??initAI(s);refresh(s,render);
 if(s.provenance.trustedDemo&&!a.statusStarted){a.statusStarted=true;fetchStatus().then(x=>{a.availability=x;if(x.gemini&&x.generative&&x.token_required===false&&a.context!=='accepted'&&!a.modeExplicit)a.mode='gemini';if(s.route==='ai')render();}).catch(()=>{});}
 const setContext=ctx=>{selectAIContext(s,ctx);render();};
 const asked=async()=>{
  if(a.busy||!a.evidence)return;
  if(a.mode==='gemini'&&a.availability?.generative)a.consent=true;
  const generative=a.mode==='gemini'&&a.availability?.generative===true;
  if(generative){try{validateQuestion(a.question);requestSpec(a.question,chatHistory(a.session.history,a.evidence));}catch(err){a.consent=false;a.notice=showError(err.code);render();return;}}
  const intent=generative?(classify(a.question)??'explain'):classify(a.question);if(!intent){a.consent=false;a.notice='Помощник работает с образовательными вопросами. Выберите готовый запрос или уточните вопрос.';render();return;}
  if(a.mode!=='local'&&(!s.provenance.trustedDemo||!a.consent||a.availability?.token_required!==false||!a.availability?.[a.mode]||!a.evidence.provenance.cloud_eligible||a.context==='accepted')){a.consent=false;a.notice='Для облачного запроса нужны доступный gateway и явное согласие. Выберите локальный режим.';render();return;}
  if(a.mode!=='local')consumeConsent(a);a.busy=true;a.notice='';const e=a.evidence,ticket=++a.requestTicket;render();
  try{await a.session.ask({e,intent,duration:a.duration,provider:a.mode,question:a.question,generative,remote:x=>remoteRequest(a,x)});}
  catch{if(a.evidence===e&&a.requestTicket===ticket)a.notice='Не удалось сформировать ответ. Проверьте контекст.';}
  finally{if(a.evidence===e&&a.requestTicket===ticket){a.busy=false;a.consent=false;if(s.route==='ai')render();}}
 };
 const available=s.provenance.trustedDemo&&a.availability?.token_required===false?a.availability:null,cloud=a.mode!=='local',e=a.evidence;
 const grant=()=>muted('Нажимая «Отправить в Gemini», вы разрешаете отправку вопроса, до 4 реплик и агрегатов синтетического набора. Не вводите персональные данные.');
 const modeOptions=[['local','Локальный · алгоритмический'],...(available?.gemini&&available.generative?[['gemini','Gemini · генеративный ИИ']]:[])];
 const cloudControls=()=>el('div',{class:'stack ai-cloud-settings'},select('ai-mode','Режим',modeOptions,a.mode,v=>{invalidateAI(s);a.modeExplicit=true;a.mode=v;render();}),!available?muted('Облачный помощник пока недоступен. Локальные рекомендации работают без Интернета.'):null,
 a.session.history.length?button('Очистить диалог',()=>{invalidateAI(s);a.session.history=[];a.question='';render();},'secondary'):null);
 const scope=e?el('div',{class:'ai-context-summary'},el('div',{class:'inline'},chip(originLabel(e.provenance),'warn'),chip(e.facts.length+' доказательных фактов','neutral')),el('p',{},'Цели: '+(e.scope.goal_codes.map(x=>e.scope.goal_codes.length===1?goalName(s,x)+' · '+x:x).join('; ')||'Нет')),el('p',{},'Классы: '+(e.scope.class_ids.map(x=>className(s,x)).join(', ')||'Нет')),el('small',{class:'muted'},'Отпечаток снимка: '+e.fingerprint.slice(0,16)+'…')):a.loading?alert('Подготовка доказательного контекста…'):alert(a.error||'Нет снимка.','warn');
 if(s.view==='simple'){
  const chosen=s.goal.selected||s.analysis().overall.problem_goals[0]||s.data.goals[0]?.goal_code||'';
  const quick=(ctx,q)=>{if(a.context!==ctx)selectAIContext(s,ctx);else invalidateAI(s);a.question=q;a.quickPending=a.mode==='local';a.consent=false;a.notice='';render();};
  if(a.quickPending&&a.mode==='local'&&e&&!a.busy&&!a.loading){a.quickPending=false;const generation=a.generation;queueMicrotask(()=>{if(s.route==='ai'&&a.generation===generation&&a.evidence===e)asked().then(()=>{if(s.route==='ai'&&a.generation===generation)document.querySelector('.ai-answer')?.scrollIntoView({block:'start'});});});}
  const tasks=[['goal','Почему тема сложная?','Объяснить затруднения учеников','Почему ученикам трудно освоить тему?'],['goal','Что повторить?','Подобрать упражнения на повторение','Предложи задания для повторения темы'],['goal','Составить план урока','Этапы занятия, примеры и проверка знаний','Составь план следующего урока'],['goal','Подготовить задания','Задачи с проверенными ответами','Подготовь задания по дробям'],['comparison','Объяснить сравнение учебников','Прирост и различия между классами','Объясни результаты сравнения учебников'],['planning','Объяснить изменение плана','Почему предлагается перенести час','Почему рекомендуется перенести один час?']];
  return el('div',{class:'teacher-stack'},el('section',{class:'teacher-panel'},el('div',{class:'teacher-section-heading'},el('div',{},el('h2',{},'Чем помочь на следующем уроке?'),el('p',{},'Выберите готовое действие. Ответ строится на проверенных результатах вашего анализа.')),chip(cloud?(available?.generative?'Gemini · генеративный ИИ':'Облачный помощник · старый режим'):'Локальный помощник · без интернета','good')),
  el('div',{class:'teacher-ai-options'},select('ai-goal','Тема для задания или урока',goalOptions(s),chosen,v=>{s.goal.selected=v;invalidateAI(s);render();}),select('ai-duration','Продолжительность урока',DURATIONS.map(x=>[String(x),x+' минут']),String(a.duration),v=>{a.duration=Number(v);a.consent=false;render();})),
  el('div',{class:'teacher-task-grid'},tasks.map(([ctx,t,desc,q],i)=>el('button',{type:'button',class:'teacher-task',id:'ai-action-'+i,disabled:a.busy,on:{click:()=>quick(ctx,q)}},el('strong',{},t),el('span',{},desc),el('small',{},'Получить ответ →')))),
  !s.provenance.trustedDemo?alert('Облако отключено для импорта. Данные остаются на вашем устройстве.','warn'):cloudControls(),
  a.loading||a.busy?alert('Готовим ответ…'):null,a.error?alert(a.error,'warn'):null,a.notice?alert(a.notice):null,
  a.busy?button('Отменить',()=>{a.session.cancel();a.requestTicket++;a.busy=false;a.quickPending=false;render();},'secondary',{id:'ai-cancel'}):null,
  (cloud?el('div',{class:'stack'},el('h3',{},available?.generative?'Диалог с Gemini':'Облачный помощник'),select('ai-context','Данные для ответа',CONTEXTS.map(x=>[x,contextLabels[x]]),a.context,setContext),scope,el('label',{class:'field'},'Ваш вопрос',el('textarea',{id:'ai-question',rows:4,maxlength:MAX_QUESTION,placeholder:'Например, объясни дроби с помощью пиццы',on:{input:x=>{a.question=x.target.value;a.consent=false;const c=document.getElementById("ai-consent");if(c)c.checked=false;}}},a.question)),grant(),button('Отправить в Gemini',asked,'primary',{id:'ai-ask',disabled:a.busy||!e})):details('Задать свой вопрос или выбрать контекст',select('ai-context','Данные для ответа',CONTEXTS.map(x=>[x,contextLabels[x]]),a.context,setContext),scope,el('label',{class:'field'},'Ваш вопрос',el('textarea',{id:'ai-question',rows:3,maxlength:MAX_QUESTION,on:{input:x=>{a.question=x.target.value;a.consent=false;const c=document.getElementById('ai-consent');if(c)c.checked=false;}}},a.question)),button('Сформировать ответ',asked,'primary',{id:'ai-ask',disabled:a.busy||!e}))),button('Расширенные настройки и облачные режимы',()=>{s.view='expert';render();},'plain')),
  a.session.history.length?el('div',{class:'stack','aria-live':'polite'},a.session.history.map(x=>answer(s,x,render,go))):el('section',{class:'teacher-panel'},empty('Выберите действие','Помощник объяснит факты, предложит упражнения и покажет ограничения.')));
 }
 return el('div',{class:'stack ai-layout'},
 el('div',{class:'ai-intro panel'},el('div',{},el('h2',{},'Методические решения на основе фактов'),el('p',{class:'subtitle'},'Помощник объясняет результаты аналитического ядра. Не изменяет данные, оценки и учебный план.')),),
 el('div',{class:'ai-workspace'},
 el('div',{class:'stack ai-controls'},section('Контекст и режим','Выберите, какие аналитические данные использовать.',select('ai-context','Контекст',CONTEXTS.map(x=>[x,contextLabels[x]]),a.context,setContext),a.context==='goal'?select('ai-goal','Учебная цель',goalOptions(s),s.goal.selected||s.analysis().overall.problem_goals[0]||'',v=>{s.goal.selected=v;invalidateAI(s);render();}):null,a.context==='planning'?alert('Объясняется автоматическая рекомендация, не ручной черновик. Для объяснения принятого снимка выберите «Принятый план».'):null,scope,
 cloudControls(),cloud?grant():muted('Локальное объяснение не требует сети.')),

 section('Готовые запросы','Выбранный запрос меняет контекст при необходимости.',el('div',{class:'ai-prompts'},prompts.map(([ctx,q])=>button(q,()=>{if(ctx)selectAIContext(s,ctx);a.question=q;a.consent=false;render();},'secondary'))))),
 el('div',{class:'stack ai-main'},section('Вопрос методисту','Выберите вопрос или сформулируйте его своими словами.',el('label',{class:'field',for:'ai-question'},'Ваш вопрос',el('textarea',{id:'ai-question',rows:3,maxlength:MAX_QUESTION,placeholder:'Например, почему эта цель сложная?',on:{input:x=>{a.question=x.target.value;a.consent=false;const c=document.getElementById('ai-consent');if(c)c.checked=false;}}},a.question)),select('ai-duration','Длительность занятия',DURATIONS.map(x=>[String(x),x+' минут']),String(a.duration),v=>{a.duration=Number(v);a.consent=false;render();}),el('div',{class:'actions'},button(a.busy?'Формируется…':cloud?'Отправить в Gemini':'Сформировать ответ',asked,'primary',{id:'ai-ask',disabled:a.busy||!e}),a.busy?button('Отменить',()=>{a.session.cancel();a.requestTicket++;a.consent=false;a.busy=false;a.notice='Запрос отменён.';render();},'secondary',{id:'ai-cancel'}):null),a.notice?alert(a.notice):null,a.session.history.length?button('Очистить диалог',()=>{invalidateAI(s);a.session.history=[];a.question='';render();},'secondary'):null),
 a.session.history.length?el('div',{class:'stack','aria-live':'polite'},a.session.history.map(x=>answer(s,x,render,go))):el('div',{class:'panel ai-empty'},el('h2',{},'Готов к анализу'),el('p',{},'Сформируйте вопрос. Ответ будет содержать проверенные показатели, методические действия и ограничения.')))));
}
