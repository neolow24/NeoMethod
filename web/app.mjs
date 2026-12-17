import {teacherHome,teacherGoals,teacherComparison} from './pages/teacher.mjs';
import {createState} from './state.mjs';
import {JURY_GOAL,juryNeedsReload,enterJury} from './jury.mjs';
import {el,icon,button,alert,errorBox} from './components.mjs';
import {dashboard,goalsPage} from './pages/analytics.mjs';
import {comparisonPage} from './pages/comparison.mjs';
import {planningPage} from './pages/planning.mjs';
import {aiPage,initAI,invalidateAI,selectAIContext} from './pages/ai.mjs';
import {sha} from '../ai/evidence.mjs';
import {cancelImport} from './pages/data-management.mjs';
import {dataPage,methodology,settingsPage} from './pages/support.mjs';

const ROUTES=[
 ['overview','Обзор','Образовательная аналитика для обоснованных решений',dashboard],
 ['goals','Учебные цели','Освоение, сложность и качество диагностических данных',goalsPage],
 ['comparison','Сравнение учебников','Сопоставление классов и наблюдаемый прирост',comparisonPage],
 ['planning','Планирование часов','Распределение бюджета повторения на основе освоения',planningPage],
 ['ai','AI-методист','Проверенные факты и методические рекомендации',aiPage],
 ['data','Исходные данные','Прозрачность и воспроизводимость аналитики',dataPage],
 ['methodology','Методология','Как рассчитываются результаты и где проходят границы выводов',methodology],
 ['settings','Настройки анализа','Пороговые значения для всех аналитических разделов',settingsPage]
];
const root=document.getElementById('app');
let s=null,loading=false;
const teacherTitles={overview:['Главная','Проверка знаний и план следующего урока'],goals:['Темы и результаты','Что ученики уже умеют и что стоит повторить'],comparison:['Сравнение учебников','Сравните изменения знаний при похожем начальном уровне'],planning:['Планирование уроков','Найдите время для темы, которую нужно повторить'],ai:['AI-помощник','Объяснения и материалы для следующего занятия'],data:['Данные и отчёты','Загрузите результаты или скачайте текущий отчёт'],methodology:['Как это работает','Формулы, правила сравнения и источники'],settings:['Настройки','Выберите правила, по которым оценивается освоение']};
const primary=['overview','comparison','planning','ai'];const teacherPages={overview:teacherHome,goals:teacherGoals,comparison:teacherComparison};
const routeFromHash=()=>{const k=location.hash.slice(1);return ROUTES.some(r=>r[0]===k)?k:'overview';};
const guard=()=>!s.hasPlanWork()||window.confirm('Текущая рекомендация, черновик или принятый снимок будут сброшены при изменении области или настроек. Продолжить?');
function go(route){if(loading&&s)return;if(s?.route==='ai'&&route!=='ai')invalidateAI(s);if(!ROUTES.some(r=>r[0]===route))return;s.mobile=false;if(location.hash==='#'+route){s.route=route;render();}else location.hash=route;window.scrollTo(0,0);}
function openGoal(code){s.goal.selected=code;s.goal.search='';s.goal.quality='all';go('goals');requestAnimationFrame(()=>document.getElementById('goal-detail')?.scrollIntoView({block:'start'}));}
function openComparison(code,filters=s.filters){s.compare.goal=code;s.compare.classes=filters.class_ids?Array.isArray(filters.class_ids)?[...filters.class_ids]:[filters.class_ids]:null;s.compare.language=filters.languages??'';s.compare.period=filters.periods??'';go('comparison');}
function openPlanning(ids){const same=JSON.stringify([...s.plan.classes].sort())===JSON.stringify([...ids].sort());if(!same){if(!guard())return;s.clearPlan();s.plan.classes=[...ids];s.plan.mode=ids.length===1?'class':'template';}go('planning');}
function openAI(ctx){
 if(ctx==='goal'&&!s.goal.selected)s.goal.selected=s.filters.goal_codes||s.analysis().overall.problem_goals[0]||s.analysis().scope.goal_codes[0]||'';
 selectAIContext(s,ctx);go('ai');
}
function openJuryLesson(){s.goal.selected=JURY_GOAL;openAI('goal');}
function startJury(){
 if(juryNeedsReload(s)){load(true,true);return;}
 if(Object.values(s.filters).some(Boolean)&&!window.confirm('Для защиты будет показан весь встроенный набор без фильтров. Продолжить?'))return;
 enterJury(s);go('overview');
 document.getElementById('jury-steps')?.scrollIntoView({block:'nearest'});
}
function juryStrip(){
 const labels=[['goals','1. Найти проблему',()=>openGoal(JURY_GOAL)],['comparison','2. Сравнить учебники',()=>{
  Object.assign(s.compare,{a:s.data.editions[0]?.edition_id,b:s.data.editions[1]?.edition_id,caliper:s.defaults.caliper_pp});openComparison(JURY_GOAL,{});
 }],['planning','3. Предложить решение',()=>openPlanning(s.data.classes.map(c=>c.class_id))]];
 return el('nav',{id:'jury-steps',class:'jury-strip','aria-label':'Сценарий защиты'},el('div',{},el('strong',{},'Сценарий защиты'),el('small',{class:'jury-caption'},'Встроенный пример · цель '+JURY_GOAL)),
 ...labels.map(([route,label,fn],i)=>button(label,fn,s.route===route?'primary':'secondary',{id:'jury-step-'+(i+1),'aria-current':s.route===route?'step':null})),
 s.route==='planning'&&(s.plan.draft?.snapshot().moves.length||s.plan.proposal?.moves.length)?button('Далее: план урока',openJuryLesson,'primary',{id:'jury-lesson'}):null,
 button('Завершить',()=>{s.jury=false;render();},'plain',{id:'jury-end'}));
}
function activate(candidate,notice,jury=false){if(s){cancelImport(s);invalidateAI(s);}const view=s?.view??'simple',guideOpen=s?.guideOpen??false; s=candidate;s.view=view;s.guideOpen=guideOpen;s.guideStep=0;initAI(s);s.route=routeFromHash();s.notice=notice;if(jury)enterJury(s);render();}
function replacementGuard(){if(!s)return true;if(s.hasUnsavedWork())return window.confirm('При переключении набора текущие данные, настройки, история AI, черновик и принятый снимок будут заменены. Экспортируйте нужные файлы заранее. Продолжить?');return true;}
function applyImport(result){if(loading)return;if(result?.status!=='ready'||s.importJob.result!==result)return;if(!replacementGuard())return;
 try{const start=performance.now(),candidate=createState(result.dataset,{...result.provenance,fingerprint:result.fingerprint});performance.measure('neomethod-import-switch',{start,end:performance.now()});activate(candidate,'Импортированный набор активирован. Фильтры, настройки, планы и AI-контекст обновлены.');}
 catch(e){s.notice='Не удалось активировать набор. Текущий набор сохранён: '+String(e.message).slice(0,300);render();}}
const setView=v=>{s.view=v;s.mobile=false;render();};
const handlers={render,openAI,go,openGoal,openComparison,openPlanning,guard,applyImport,reload:()=>load(true),startJury,expert:()=>setView('expert')};
function render(){
 if(!s)return;
 const start=performance.now(),focused=document.activeElement?.id,oldFocusTag=document.activeElement?.tagName;
 const route=ROUTES.find(r=>r[0]===s.route)??ROUTES[0];
 const simple=s.view==='simple',title=simple?teacherTitles[route[0]]:[route[1],route[2]];
 const navItem=([k,label])=>el('a',{href:'#'+k,class:k===route[0]?'active':'','aria-current':k===route[0]?'page':null,on:{click:e=>{e.preventDefault();
  if(k==='ai'&&['goals','comparison','planning','overview'].includes(s.route)){
   openAI(s.route==='goals'?'goal':s.route);return;
  }
  go(k);}}},icon(k),simple?teacherTitles[k][0]:label);
 const more=el('details',{class:'nav-more'},el('summary',{},'Дополнительно'),ROUTES.filter(r=>!primary.includes(r[0])).map(navItem));more.open=!simple||s.moreOpen||!primary.includes(route[0]);more.querySelector('summary').addEventListener('click',()=>{s.moreOpen=!more.open;});
 const nav=el('nav',{class:'nav','aria-label':'Основная навигация'},ROUTES.filter(r=>primary.includes(r[0])).map(navItem),more);
 const sidebar=el('aside',{id:'sidebar',class:'sidebar'+(s.mobile?' open':'')},el('div',{class:'brand'},el('div',{class:'brand-mark','aria-hidden':'true'},'N'),el('div',{},el('div',{class:'brand-title'},'NeoMethod ',el('span',{},'AI')),el('div',{class:'brand-sub'},'Помощник учителя'))),el('div',{class:'nav-label'},'Рабочее пространство'),nav,el('div',{class:'sidebar-foot'},el('div',{class:'side-status'},el('i',{}),'Расчёты на устройстве'),el('div',{},'N TEAM · NeoMethod AI'),el('div',{},'Версия 1.0.3')));
 let content;
 try{content=(simple&&teacherPages[route[0]]?teacherPages[route[0]]:route[3])(s,handlers);}catch(e){content=errorBox(e);}
 const main=el('main',{id:'content',class:'main',tabindex:'-1'},el('div',{class:'heading'},el('div',{},el('h1',{},title[0]),el('p',{},title[1])),el('div',{class:'actions'},(!simple||route[0]!=='overview')&&['overview','goals','comparison','planning'].includes(route[0])?button('Объяснить методистом',()=>openAI(({overview:'overview',goals:'goal',comparison:'comparison',planning:'planning'})[route[0]]),'secondary',{id:'open-ai'}):null,!simple&&route[0]==='overview'?button('Открыть приоритетную цель',()=>{const code=s.analysis().overall.problem_goals[0];if(code)openGoal(code);else go('goals');},'secondary',{id:'demo-scenario'}):null)),s.notice?el('div',{class:'notice'},alert(s.notice)):null,s.jury?juryStrip():null,content,el('footer',{class:'footer'},'NeoMethod AI · N TEAM'));
 const menuButton=button(icon('menu'),()=>{s.mobile=!s.mobile;render();},'secondary mobile-menu',{id:'mobile-menu','aria-label':s.mobile?'Закрыть меню':'Открыть меню','aria-expanded':String(s.mobile),'aria-controls':'sidebar'});
 root.replaceChildren(el('div',{class:'layout '+(simple?'simple-view':'expert-view')+(s.jury?' jury-active':'')},sidebar,el('button',{class:'mobile-overlay'+(s.mobile?' open':''),type:'button','aria-label':'Закрыть меню',tabindex:s.mobile?'0':'-1',on:{click:()=>{s.mobile=false;render();}}}),el('div',{class:'workspace'},el('header',{class:'topbar'},el('div',{class:'crumb'},menuButton,el('span',{},'NeoMethod AI'),el('span',{},'/'),el('b',{},title[0])),el('div',{class:'top-right'},el('div',{class:'mode-switch','aria-label':'Режим интерфейса'},button('Простой',()=>setView('simple'),simple?'primary':'secondary',{id:'mode-simple','aria-pressed':String(simple)}),button('Экспертный',()=>setView('expert'),!simple?'primary':'secondary',{id:'mode-expert','aria-pressed':String(!simple)})),el('span',{class:'section-note'},s.data.classes.length&&new Set(s.data.classes.map(c=>c.grade)).size===1?'Математика · '+s.data.classes[0].grade+' класс':'Математика'),el('span',{class:'source-pill'},s.provenance.trustedDemo?'Синтетические данные':s.provenance.declared_source_kind==='synthetic'?'Импорт · синтетические данные':'Импортированный источник'))),main)));
 document.title=title[0]+' · NeoMethod AI';
 if(focused&&['INPUT','SELECT','BUTTON','TEXTAREA'].includes(oldFocusTag)){const target=document.getElementById(focused);if(target&&!target.disabled)target.focus({preventScroll:true});}
 if(s.mobile)document.getElementById('sidebar').querySelector('[aria-current="page"]')?.focus({preventScroll:true});
 if(performance.getEntriesByName('neomethod-render').length>=100)performance.clearMeasures('neomethod-render');
 performance.measure('neomethod-render',{start,end:performance.now()});
}
async function load(reload=false,jury=false){
 if(loading)return;
 if(reload&&!replacementGuard())return;
 loading=true;
 if(!s)root.replaceChildren(el('main',{class:'boot','aria-busy':'true'},el('div',{class:'brand-mark'},'N'),el('h1',{},'NeoMethod AI'),el('p',{},'Загрузка проверенного набора данных…')));
 try{
  const response=await fetch(new URL('../data/demo.json',import.meta.url),{cache:'no-cache'});
  if(!response.ok)throw Error('HTTP '+response.status);
  const raw=await response.json();const start=performance.now();const fingerprint=await sha(raw);if(fingerprint!=='d1369cb28655a0935da2a96c05d275212d379eb3c00c6ee5dc1f9018aee7455a'||raw.metadata.source_kind!=='synthetic')throw Error('Встроенный набор не прошёл проверку контрольного отпечатка.');const candidate=createState(raw,{trustedDemo:true,declared_source_kind:'synthetic',original_fingerprint:fingerprint,fingerprint});performance.measure('neomethod-prepare',{start,end:performance.now()});activate(candidate,reload?'Встроенный набор загружен. Настройки восстановлены.':'',jury);
 }catch(e){if(s){s.notice='Не удалось загрузить встроенный набор. Текущие данные сохранены.';render();return;}root.replaceChildren(el('main',{class:'boot'},el('h1',{},'Не удалось загрузить данные'),errorBox(e),button('Повторить',()=>load(false),'primary'),el('p',{class:'section-note'},'Откройте приложение через локальный HTTP-сервер или статический hosting.')));}
 finally{loading=false;}
}
window.addEventListener('hashchange',()=>{if(s){if(s.route==='ai'&&routeFromHash()!=='ai'){invalidateAI(s);s.ai.checkId++;s.ai.connection='idle';s.ai.verified=false;}s.route=routeFromHash();s.mobile=false;s.notice='';render();window.scrollTo(0,0);document.getElementById('content')?.focus({preventScroll:true});}});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&s?.mobile){s.mobile=false;render();document.getElementById('mobile-menu')?.focus();}});
window.addEventListener('beforeunload',e=>{if(s?.hasUnsavedWork()){e.preventDefault();e.returnValue='';}});
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();document.getElementById('content')?.focus();});
load();
