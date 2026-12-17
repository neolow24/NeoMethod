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
const ERROR={LANGUAGE_MISMATCH:'Gemini ответил не на запрошенном языке.',INVALID_HISTORY:'История диалога недопустима или слишком длинная. Очистите диалог.',INVALID_QUESTION:'Введите вопрос (до 1200 символов).',PRIVATE_TEXT:'Удалите персональные данные или секреты из вопроса и истории.',EXERCISE_LIMIT:'Запросите от 1 до 20 заданий за ответ.',EXERCISE_COUNT:'Gemini вернул неверное число заданий.',LESSON_DURATION:'Gemini вернул некорректную длительность урока.',DUPLICATE_EXERCISES:'Gemini повторил задания.',INCOMPLETE_RESPONSE:'Ответ Gemini был неполным.',GATEWAY_AUTH:'Не удалось войти как гость. Проверьте соединение и попробуйте ещё раз.',RATE_LIMIT:'Лимит запросов провайдера.',GATEWAY_LIMIT:'Лимит облачных запросов исчерпан. Локальный помощник доступен.',PROVIDER_AUTH:'Провайдер отклонил авторизацию.',PROVIDER_UNAVAILABLE:'Провайдер временно недоступен.',STALE_CONTEXT:'Снимок изменился.',NETWORK:'Сеть недоступна.',TIMEOUT:'Истекло время ожидания.',UNVERIFIED_RESPONSE:'Ответ не прошёл проверку фактов.',INVALID_JSON:'Некорректный JSON.',CLOUD_UNAVAILABLE:'Облачный режим недоступен.',LOCAL_ONLY:'Этот контекст доступен только локально.',PROVIDER_NOT_CONFIGURED:'Провайдер не настроен.',INVALID_OR_UNVERIFIED:'Ответ или параметры не прошли проверку.'};
Object.assign(ERROR,{
 DISABLED:'Облачные ответы отключены владельцем.',
 BUDGET_LIMIT:'Достигнут общий лимит проекта.',
 DAY_LIMIT:'Дневной лимит исчерпан. Он обновляется в полночь по UTC.',
 BUSY:'Сервис занят. Проверьте связь через минуту.',
 RATE_LIMIT:'Слишком много запросов. Подождите перед повторной отправкой.',
 GATEWAY_LIMIT:'Достигнут лимит запросов или все места заняты. Повторите позже.',
 QUOTA_UNAVAILABLE:'Сервер временно не может проверить лимиты.',
 SERVICE_UNAVAILABLE:'Supabase временно недоступен.',
 PROVIDER_AUTH:'Gemini не принял настройки сервера. Сообщите владельцу сайта.',
 PROVIDER_UNAVAILABLE:'Gemini временно недоступен.',
 PROVIDER_REJECTED:'Gemini отклонил запрос. Попробуйте сократить вопрос.',
 NETWORK:'Не удалось связаться с сервером. Проверьте интернет.',
 TIMEOUT:'Сервер не успел ответить.',
 REQUEST_TOO_LARGE:'Вопрос с историей слишком длинный. Сократите его или очистите диалог.',
 RESPONSE_TOO_LARGE:'Получен слишком длинный ответ. Запросите меньше заданий.',
 CONTEXT_TOO_LARGE:'Слишком много данных для одного ответа. Выберите одну тему.',
 EXERCISE_OPERATION:'Задания не соответствуют запрошенному действию с дробями.',
 UNVERIFIED_STATISTIC:'В тексте есть неподтверждённая статистика. Сверьтесь с показателями в разделе анализа.',
 INVALID_JSON:'Сервер вернул нечитаемый ответ.',
 INVALID_STATUS:'Не удалось подтвердить настройки Gemini.',
 OFFLINE:'Нет подключения к интернету.',
 DATASET_UNAVAILABLE:'Сервер не смог загрузить демонстрационные данные.',
 UNTRUSTED_DATASET:'Демонстрационные данные на сервере не прошли сверку.',
 STALE_CONTEXT:'Данные изменились. Обновите страницу после сохранения работы.',
 PRIVATE_MODE:'В этой копии доступен только локальный режим.',
 CANCELLED:'Запрос отменён.'
});
const showError=x=>Object.hasOwn(ERROR,x)?ERROR[x]:'Облачный ответ недоступен или не прошёл валидацию.';
const prompts=[
 ['goal','Почему цель является сложной?'],['comparison','Объясни различия между изданиями учебников.'],['comparison','Почему сопоставлены именно эти классы?'],['sensitivity','Как изменится сравнение при другом пороге?'],['planning','Почему рекомендуется перенести один час?'],[null,'Какие ограничения есть у анализа?'],['goal','Составь план занятия по повторению.'],['goal','Предложи задания для учеников, не достигших порога освоения.'],[null,'Какие дополнительные данные необходимы?']
];
export function initAI(s){
 const a={context:'overview',mode:'local',question:'',duration:45,consent:false,availability:null,connection:'idle',connectionError:'',lastFailure:'',checkId:0,evidence:null,key:null,loading:false,busy:false,error:'',notice:'',session:new Session(),generation:0,requestTicket:0,rawHash:null,last:null};
 s.ai=a;return a;
}
export function invalidateAI(s){if(!s?.ai)return;s.ai.session.cancel();s.ai.quickPending=false;s.ai.lastFailure='';s.ai.notice='';s.ai.busy=false;s.ai.loading=false;s.ai.generation++;s.ai.requestTicket++;s.ai.consent=false;s.ai.key=null;}
const restricted=(s,a)=>!s.provenance.trustedDemo||a.context==='accepted';
export function selectAIContext(s,ctx,render){
 const a=s.ai??initAI(s);
 if(a.context!==ctx){
  invalidateAI(s);
  a.context=ctx;a.evidence=null;a.error='';a.question='';
  a.mode=restricted(s,a)?'local':a.preferred??(a.availability?.gemini?'gemini':'local');
 }
 if(render)render();
}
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
 const important={goal:['mastered','n','mastery_pct','post_pct'],comparison:['pair_count','a_gain_pp','b_gain_pp','contrast_pp'],planning:['hours','mastery_pct','total_before','total_after']}[e.context]??[];
 const rank=f=>{const k=important.indexOf(f.metric);return k<0||f.scope.language||f.scope.class_id?99:k;};
 const facts=[...new Map([...r.facts,...e.facts.filter(f=>e.anchors.includes(f.evidence_id))].map(f=>[f.evidence_id,f])).values()].sort((a,b)=>rank(a)-rank(b));
 const output=[entry.question,raw.explanation,...raw.recommendations,...r.exercises.map(x=>x.prompt+' · '+(x.expression??'')+' · '+(x.verified_answer??x.answer)),...raw.lesson.map(x=>x.minutes+' — '+x.activity),...raw.limitations,...facts.map(f=>scopeText(s,f)+' — '+displayFact(f))].join('\n');
 return el('article',{class:'panel ai-answer'},el('div',{class:'ai-answer-top'},el('div',{},el('div',{class:'inline'},chip('Gemini · генеративный ИИ','good'),stale?chip('Прежний контекст','warn'):chip('Текущий контекст','good')),el('h2',{},entry.question),el('small',{class:'muted'},contextLabels[e.context]+' · '+e.scope.goal_codes.join(', ')+' · '+e.scope.class_ids.map(x=>className(s,x)).join(', '))),button('Копировать',()=>copyText(output).then(()=>{a.notice='Ответ скопирован.';render();},()=>{a.notice='Копирование недоступно.';render();}),'secondary')),
 alert(title('Текст создан ИИ. Аналитические показатели ниже взяты из ядра; методические гипотезы и свободный текст требуют проверки учителем.','Мәтінді ЖИ құрастырды. Төмендегі талдау көрсеткіштері жүйеден алынған; әдістемелік ұсыныстарды мұғалім тексеруі тиіс.'),'info'),
 stale?alert('Ответ относится к прежнему снимку.','warn'):null,
 el('div',{class:'ai-section'},el('h3',{},title('Объяснение Gemini','Gemini түсіндірмесі')),el('p',{class:'generated-text'},raw.explanation)),
 facts.length?el('div',{class:'ai-section'},el('h3',{},title('Подтверждённые факты','Расталған деректер')),facts.slice(0,4).map(f=>factRow(s,f)),facts.length>4?details(title('Все факты','Барлық деректер')+' ('+facts.length+')',facts.slice(4).map(f=>factRow(s,f))):null):null,
 raw.recommendations.length?el('div',{class:'ai-section'},el('h3',{},title('Методические рекомендации','Әдістемелік ұсыныстар')),el('ul',{},raw.recommendations.map(x=>el('li',{},x)))):null,
 r.exercises.length?el('div',{class:'ai-section'},el('h3',{},title('Задания','Тапсырмалар')+' · '+r.exercises.length),r.exercises.map((x,i)=>el('div',{class:'generated-exercise'},el('strong',{},(i+1)+'. '+({basic:title('Базовый','Бастапқы'),medium:title('Средний','Орташа'),advanced:title('Сложный','Күрделі')})[x.level]),el('p',{},x.prompt),x.expression?el('div',{class:'exercise-expression'},x.expression):null,el('p',{},title('Ответ: ','Жауап: ')+ (x.verified_answer??x.answer)),chip(x.verification==='verified'?title('Вычисление проверено','Есептеу тексерілді'):x.verification==='corrected'?title('Ответ исправлен алгоритмом','Жауап алгоритммен түзетілді'):title('Проверить вручную','Қолмен тексеру қажет'),x.verification==='verified'?'good':'warn'))),muted(title('Проверяется выражение, а не весь смысл текста задачи.','Өрнек тексеріледі, есеп мәтінінің толық мағынасы емес.'))):null,
 raw.lesson.length?el('div',{class:'ai-section'},el('h3',{},title('План урока','Сабақ жоспары')+' · '+raw.lesson.reduce((a,x)=>a+x.minutes,0)+' '+title('мин','мин')),raw.lesson.map(x=>el('div',{class:'ai-fact'},el('span',{},x.activity),el('strong',{},x.minutes+' '+title('мин','мин'))))):null,
 el('div',{class:'ai-section'},el('h3',{},title('Ограничения','Шектеулер')),el('ul',{},[title('Демонстрационные данные синтетические. Выводы не доказывают причинность или гарантированный эффект.','Деректер синтетикалық. Қорытындылар себептілікті немесе кепілді нәтижені дәлелдемейді.'),...raw.limitations].map(x=>el('li',{},x)))),
 button(title('Подготовить повторный вопрос','Сұрақты қайта дайындау'),()=>{a.question=entry.question;a.duration=entry.duration;a.notice='Вопрос восстановлен. Проверьте текущую область перед отправкой.';render();document.getElementById('ai-question')?.focus();},'plain'),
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
 return el('article',{class:'panel ai-answer'},el('div',{class:'ai-answer-top'},el('div',{},el('div',{class:'inline'},chip(entry.mode==='local'?'Алгоритмический помощник':entry.mode==='gemini'?'Gemini · проверенный формат':'Groq · проверенный формат',entry.mode==='local'?'neutral':'good'),stale?chip('Прежний контекст','warn'):chip('Текущий контекст','good')),el('h2',{},entry.question),el('small',{class:'muted'},contextLabels[e.context]+' · '+e.scope.goal_codes.join(', ')+' · '+e.scope.class_ids.map(x=>className(s,x)).join(', '))),button('Копировать',copy,'secondary')),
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
 el('div',{class:'actions'},link(stale?'Открыть текущий аналитический раздел':'Открыть аналитический раздел',route[e.context],()=>go(route[e.context])),button('Восстановить вопрос',()=>{a.question=entry.question;a.duration=entry.duration;a.notice='Вопрос восстановлен. Проверьте выбранные данные перед отправкой.';render();},'secondary')),
 el('div',{class:'ai-follow'},r.followups.map(q=>button(q,()=>{a.question=q;a.consent=false;render();},'plain'))));
}
async function fetchStatus(){
 if(navigator.onLine===false)throw {code:'OFFLINE'};
 if(publicClient.enabled&&location.hostname!=='127.0.0.1'&&location.hostname!=='localhost')return publicClient.status();
 if(!['127.0.0.1','localhost'].includes(location.hostname)||location.port!=='8077')throw {code:'PRIVATE_MODE'};
 const res=await fetch(new URL('../../api/ai/status',import.meta.url),{cache:'no-store',signal:AbortSignal.timeout(5000)});
 if(!res.ok)throw {code:'SERVICE_UNAVAILABLE'};
 return res.json();
}
async function checkConnection(s,render){
 const a=s.ai;
 if(a.connection==='checking'||restricted(s,a)||a.busy)return;
 const id=++a.checkId;
 a.connection='checking';a.connectionError='';a.verified=false;
 try{
  const x=await fetchStatus();
  if(id!==a.checkId)return;
  if(x?.status&&x.status!=='READY')throw {code:['BUSY','DAY_LIMIT','BUDGET_LIMIT','DISABLED'].includes(x.status)?x.status:'INVALID_STATUS'};
  if(x?.schema_version!=='1.0'||x.gemini!==true||x.generative!==true||x.token_required!==false)throw {code:'INVALID_STATUS'};
  a.connection='ready';a.availability=x;
  if(!a.preferred&&!restricted(s,a)&&!a.busy&&!a.session.history.length){
   if(!a.question)a.mode='gemini';
   else if(a.mode==='local')a.notice='Связь установлена. Чтобы отправить вопрос, выберите Gemini в поле «Режим ответа».';
  }
 }catch(error){
  if(id!==a.checkId)return;
  a.connection='failed';a.availability=null;
  a.connectionError=typeof error?.code==='string'?error.code:error?.name==='TimeoutError'?'TIMEOUT':'NETWORK';
 }finally{if(id===a.checkId&&s.route==='ai')render()}
}
async function remoteRequest(a,{e,intent,duration,provider,signal,question,history,generative}){
 try{
  if(publicClient.enabled&&!['127.0.0.1','localhost'].includes(location.hostname)){if(!generative)throw Object.assign(Error(),{code:'LOCAL_ONLY'});const obj=await publicClient.chat({provider,descriptor:e.descriptor,context_fingerprint:e.fingerprint,duration,question,history},signal);return obj.response;}
  const res=await fetch(new URL(generative?'../../api/ai/chat':'../../api/ai/ask',import.meta.url),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({provider,descriptor:e.descriptor,context_fingerprint:e.fingerprint,duration,...(generative?{question,history}:{intent})}),signal:AbortSignal.any([signal,AbortSignal.timeout(generative?50000:20000)])});
  let obj;try{obj=await res.json();}catch{throw Object.assign(Error('Invalid gateway JSON'),{code:'INVALID_JSON'});}if(!res.ok)throw Object.assign(Error('Cloud'),{code:obj.error});
  return obj.response;
 }catch(e){throw Object.assign(Error('Cloud request failed'),{code:typeof e.code==='string'?e.code:(e.name==='TimeoutError'?'TIMEOUT':'NETWORK')});}
}
export function consumeConsent(a){const granted=a.consent===true;a.consent=false;return granted;}
export function aiPage(s,{render,go}){
 const a=s.ai??initAI(s);refresh(s,render);
 // Run once per visit. A check is read-only; dispatch is always a separate click.
 const localOnly=restricted(s,a);
 if(!localOnly&&a.connection==='idle')checkConnection(s,render);
 const e=a.evidence,simple=s.view==='simple',cloud=!localOnly&&a.mode==='gemini';
 const connected=a.connection==='ready',checking=a.connection==='checking';
 const chosen=s.goal.selected||s.filters.goal_codes||s.analysis().overall.problem_goals[0]||s.analysis().scope.goal_codes[0]||'';
 const focus=()=>requestAnimationFrame(()=>document.getElementById('ai-question')?.focus());
 const switchMode=v=>{
  invalidateAI(s);a.mode=v;if(!localOnly)a.preferred=v;render();
 };
 function cancel(){
  a.session.cancel();a.requestTicket++;a.busy=false;a.notice='Запрос отменён. Вопрос сохранён. Сервер уже мог учесть отправку в лимите.';render();
 }
 async function ask(){
  if(a.busy||!e||a.evidence!==e)return;
  a.notice='';a.lastFailure='';
  if(cloud){
   if(!connected||restricted(s,a)||!e.provenance.cloud_eligible||!a.availability?.gemini){a.notice='Проверьте подключение перед отправкой.';render();return}
   try{validateQuestion(a.question);requestSpec(a.question,chatHistory(a.session.history,e))}
   catch(error){a.notice=showError(error.code);render();return}
  }
  const intent=cloud?'explain':classify(a.question);
  if(!intent){a.notice='Помощник работает с образовательными вопросами. Локально доступны разбор данных и готовые материалы. Выберите действие выше.';render();return}
  if(!localOnly)a.preferred=a.mode;const ticket=++a.requestTicket;
  a.busy=true;render();
  try{
   const result=await a.session.ask({e,intent,duration:a.duration,provider:cloud?'gemini':'local',question:a.question,generative:cloud,fallback:false,remote:x=>remoteRequest(a,x)});
   if(!result||a.requestTicket!==ticket)return;
   if(cloud){a.connection='ready';a.verified=true;}
   a.question='';
   requestAnimationFrame(()=>{if(ticket===a.requestTicket&&s.route==='ai')document.querySelector('.ai-answer')?.scrollIntoView({block:'start'});});
  }catch(err){
   if(a.requestTicket!==ticket)return;
   if(cloud){
    a.lastFailure=err.code||'NETWORK';a.verified=false;
    if(['NETWORK','OFFLINE','TIMEOUT','SERVICE_UNAVAILABLE','QUOTA_UNAVAILABLE','PROVIDER_AUTH','PROVIDER_UNAVAILABLE','GATEWAY_LIMIT','RATE_LIMIT'].includes(a.lastFailure)){
     a.connection='failed';a.connectionError=a.lastFailure;
    }
   }else a.notice='Не удалось подготовить разбор. Проверьте выбранные данные.';
  }finally{
   if(ticket===a.requestTicket){a.busy=false;if(s.route==='ai')render();}
  }
 }
 const prepare=(ctx,q,localAction=false)=>{
  if(a.busy)return;
  const runLocal=localAction&&!cloud;
  if(ctx&&a.context!==ctx)selectAIContext(s,ctx);
  if(runLocal)a.mode='local';
  if(runLocal&&!localOnly)a.preferred='local';
  a.question=q;a.quickPending=runLocal;a.lastFailure='';
  a.notice=runLocal||cloud?'':'Вопрос подготовлен. Проверьте тему и классы перед отправкой.';
  render();if(!runLocal)focus();
 };
 if(a.quickPending&&e&&!cloud&&!a.busy&&!a.loading){
  a.quickPending=false;const generation=a.generation;
  queueMicrotask(()=>{if(s.route==='ai'&&a.generation===generation&&a.evidence===e&&a.mode==='local')ask()});
 }
 const check=()=>{checkConnection(s,render);render()};
 const status=localOnly?(!s.provenance.trustedDemo?'Облако отключено для импорта. Оценки, ответы и данные учеников остаются на устройстве. Для Gemini откройте встроенный пример.':'Принятый план хранится на устройстве. Его можно разобрать только локально.'):
  checking?'Проверяем связь с сервером Gemini…':connected?(a.verified?'Gemini ответил в этом сеансе.':a.availability?.status==='READY'?'Общий лимит не исчерпан.':'Ответ Gemini проверим при отправке.'):showError(a.connectionError);
 const modes=[['local','Локальный · алгоритмический'],...(!localOnly&&(connected||cloud)?[['gemini','Gemini · генеративный ИИ']]:[])];
 const controls=el('div',{class:'assistant-connection'},
  select('ai-mode','Режим ответа',modes,cloud?'gemini':'local',switchMode),
  el('div',{class:'assistant-status',role:'status',id:'ai-status'},chip(localOnly?'Только на устройстве':checking?'Проверка':connected?'Сервер на связи':a.connectionError==='PRIVATE_MODE'?'Локальная копия':'Gemini недоступен',localOnly||checking?'neutral':connected?'good':'warn'),el('span',{},status)),
  !localOnly&&a.connectionError!=='PRIVATE_MODE'?button(checking?'Проверка…':connected?'Проверить связь':'Повторить подключение',check,'secondary',{id:'ai-reconnect',disabled:checking||a.busy}):null);
 const chooseGoal=v=>{
  if(!v)return;
  if(s.filters.goal_codes&&s.filters.goal_codes!==v&&!window.confirm('Изменить тему в фильтре обзора и в помощнике?')){render();return}
  if(a.context!=='goal'){const question=localOnly?'':a.question;selectAIContext(s,'goal');a.question=question;}else invalidateAI(s);
  if(s.filters.goal_codes&&s.filters.goal_codes!==v)s.filters.goal_codes=v;
  s.goal.selected=v;a.notice='Выбрана одна тема. Фильтры классов сохранены.';render();
 };
 const context=select('ai-context','Данные для ответа',CONTEXTS.map(x=>[x,contextLabels[x]]),a.context,ctx=>{
  const question=a.question;
  selectAIContext(s,ctx);
  if(question&&ctx!=='accepted'&&!localOnly){a.question=question;a.notice='Область изменилась. Проверьте вопрос перед отправкой.';}
  render();
 });
 const goal=select('ai-goal','Тема для разбора',a.context==='goal'?goalOptions(s):[['','Перейти к одной теме…'],...goalOptions(s)],a.context==='goal'?chosen:'',chooseGoal);
 const duration=select('ai-duration','Длительность урока',DURATIONS.map(x=>[String(x),x+' минут']),String(a.duration),v=>{a.duration=Number(v);render()});
 const scope=e?el('div',{class:'ai-context-summary'},
  el('strong',{},originLabel(e.provenance)+' · '+contextLabels[e.context]),
  el('span',{},'Классы · '+(e.scope.class_ids.map(x=>className(s,x)).join(', ')||'нет в выборке')),
  el('span',{},'Темы · '+(e.scope.goal_codes.length===1?goalName(s,e.scope.goal_codes[0])+' · '+e.scope.goal_codes[0]:e.scope.goal_codes.join(', ')||'нет')),
  ['comparison','sensitivity'].includes(e.context)?muted([editionName(s,s.compare.a),editionName(s,s.compare.b),s.compare.caliper+' п. п.'].join(' · ')):null,
  e.context==='planning'?muted('Разбираем автоматическую рекомендацию, не ручной черновик.'):null,
  !simple?muted(e.facts.length+' фактов · снимок '+e.fingerprint.slice(0,12)):null):a.loading?alert('Подготавливаем данные…'):alert(a.error||'Нет данных.','warn');
 const tasks=[
  ['goal','Почему тема сложная?','Почему ученикам трудно освоить тему?'],
  ['goal','Что повторить?','Предложи задания для повторения темы'],
  ['goal','План урока','Составь план следующего урока'],
  ['goal','Задания с ответами',cloud?'Составь 3 задания по выбранной теме с ответами.':'Подготовь задания по дробям'],
  ['comparison','Сравнение учебников','Объясни результаты сравнения учебников'],
  ['planning','Перенос часа','Почему рекомендуется перенести один час?']
 ];
 const shortcuts=simple?el('div',{class:'assistant-tasks'},tasks.map(([ctx,t,q],i)=>button(t,()=>prepare(ctx,q,true),'secondary',{id:'ai-action-'+i,disabled:a.busy})))
  :el('div',{class:'ai-prompts'},prompts.map(([ctx,q])=>button(q,()=>prepare(ctx,q),'secondary',{disabled:a.busy})));
 const prompt=el('div',{class:'stack assistant-composer'},
  el('label',{class:'field',for:'ai-question'},cloud?'Вопрос или продолжение диалога':'Вопрос по выбранным данным',
   el('textarea',{id:'ai-question',rows:3,maxlength:MAX_QUESTION,disabled:a.busy,placeholder:cloud?'Например, как объяснить дроби с помощью пиццы?':'Например, почему тема сложная?',on:{input:event=>{a.question=event.target.value;}}},a.question)),
  muted(cloud?'Gemini получит вопрос, до 4 пар реплик и сводку по учебному примеру. Не вводите личные данные учеников.':'Алгоритмический помощник работает на устройстве. Для свободного диалога нужен Gemini.'),
  a.lastFailure?alert((a.connection==='failed'?'' :showError(a.lastFailure)+' ')+'Вопрос сохранён. Повторите отправку или выберите локальный режим.','warn'):null,
  a.notice?alert(a.notice):null,
  el('div',{class:'actions'},
   button(a.busy?'Готовим ответ…':cloud?(a.lastFailure?'Повторно отправить в Gemini':'Отправить в Gemini'):'Сформировать ответ',ask,'primary',{id:'ai-ask',disabled:a.busy||!e||cloud&&!connected}),
   a.busy?button('Отменить',cancel,'secondary',{id:'ai-cancel'}):null,
   cloud&&(a.lastFailure||!connected)?button('Перейти в локальный режим',()=>switchMode('local'),'secondary',{id:'ai-local'}):null,
   a.session.history.length?button('Очистить диалог',()=>{invalidateAI(s);a.session.history=[];a.question='';render();},'plain',{id:'ai-clear',disabled:a.busy}):null));
 const history=a.session.history.length?el('div',{class:'stack','aria-live':'polite'},a.session.history.map(x=>answer(s,x,render,go))):null;
 const settings=el('div',{class:'assistant-options'},context,goal,duration);
 for(const node of [controls,settings])if(a.busy)node.querySelectorAll('select').forEach(x=>x.disabled=true);
 if(simple){
  const actions=el('div',{class:'stack assistant-shortcuts'},el('strong',{},cloud?'Подготовить вопрос · отправка отдельно':'Получить локальный ответ по выбранной теме или разделу'),shortcuts);
  const mobile=window.matchMedia('(max-width:690px)').matches;
  return el('div',{class:'teacher-stack assistant-page'},
   el('section',{class:'teacher-panel stack'},controls,settings,scope,mobile?[prompt,actions]:[actions,prompt]),history);
 }
 return el('div',{class:'stack assistant-page'},controls,el('div',{class:'ai-workspace'},
  el('div',{class:'stack ai-controls'},section('Область анализа','Для новой области диалог начинается отдельно.',context,goal,duration,scope),section('Подготовить вопрос','Проверьте область перед отправкой.',shortcuts)),
  el('div',{class:'stack ai-main'},section('Вопрос методисту','Помощник не меняет оценки и план.',prompt),history)));
}
