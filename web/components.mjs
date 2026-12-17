import {goalDisplayName,goalOptionText} from './goal-labels.mjs';
// All content, even imported labels and errors, is appended as text nodes.
export function el(tag,attrs={},...children){
 const n=document.createElement(tag);
 for(const [k,v] of Object.entries(attrs)){
  if(v===undefined||v===null||v===false)continue;
  if(k==='class')n.className=v;else if(k==='on')for(const [event,fn] of Object.entries(v))n.addEventListener(event,fn);
  else if(k==='style')Object.assign(n.style,v);else if(k==='text')n.textContent=v;
  else if(k==='checked'||k==='disabled'||k==='selected'||k==='multiple'||k==='required')n[k]=Boolean(v);
  else n.setAttribute(k,String(v));
 }
 const add=x=>{if(x==null||x===false)return;if(Array.isArray(x))x.forEach(add);else n.append(x instanceof Node?x:document.createTextNode(String(x)));};
 children.forEach(add);return n;
}
const paths={ai:'M4 4h16v13H9l-5 4z M8 9h8 M8 13h5',overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',goals:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 11v2 M11 12h2',comparison:'M3 6h18 M3 18h18 M8 3l-3 3 3 3 M16 15l3 3-3 3',planning:'M4 7h16 M4 12h16 M4 17h16 M9 4v6 M15 9v6 M7 14v6',data:'M4 4h16v16H4z M4 9h16 M9 9v11 M4 14h16',methodology:'M5 4h11a3 3 0 0 1 3 3v13H7a2 2 0 0 1-2-2z M8 8h8 M8 12h8 M8 16h5',settings:'M4 7h16 M4 17h16 M8 4v6 M16 14v6',users:'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M20 21v-2a4 4 0 0 0-2-3.5 M16 3a4 4 0 0 1 0 8',book:'M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3z M12 7v14',arrow:'M5 12h14 M13 6l6 6-6 6',menu:'M3 6h18 M3 12h18 M3 18h18',check:'m5 12 4 4L19 6',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 10v6 M12 7h.01'};
export function icon(name){const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','icon');s.setAttribute('aria-hidden','true');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.7');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',paths[name]??paths.info);s.append(p);return s;}
export const button=(label,fn,kind='secondary',attrs={})=>el('button',{type:'button',class:'btn '+kind,on:{click:fn},...attrs},label);
export const link=(label,route,fn)=>el('a',{href:'#'+route,class:'text-link',on:fn?{click:e=>{e.preventDefault();fn();}}:null},label,icon('arrow'));
export const fmt=(v,d=1)=>v==null?'—':new Intl.NumberFormat('ru-RU',{maximumFractionDigits:d}).format(typeof v==='object'?v.decimal:v);
export const pct=v=>v==null?'—':fmt(v)+'%';
export const pp=(v,signed=true)=>v==null?'—':(signed&&(typeof v==='object'?v.decimal:v)>0?'+':'')+fmt(v)+' п. п.';
const ruPlural=new Intl.PluralRules('ru-RU');
export const countLabel=(n,one,few,many)=>n+' '+({one,few,many,other:many})[ruPlural.select(n)];
export const language=v=>({ru:'Русский',kk:'Казахский'})[v]??v;
export const chip=(text,kind='neutral')=>el('span',{class:'chip '+kind},text);
export const muted=t=>el('span',{class:'muted'},t);
export const strong=t=>el('strong',{},t);
export const section=(title,sub,...content)=>el('section',{class:'panel'},el('div',{class:'panel-header'},el('div',{},el('h2',{},title),sub?el('p',{class:'subtitle'},sub):null)),...content);
export const empty=(title,desc)=>el('div',{class:'empty',role:'status'},icon('info'),el('strong',{},title),el('p',{},desc));
export const alert=(text,kind='info')=>el('div',{class:'alert '+kind,role:kind==='error'?'alert':'status'},icon('info'),el('div',{},text));
export const card=(title,value,desc,ic)=>el('article',{class:'metric'},el('div',{class:'metric-label'},title,ic?el('span',{class:'metric-icon'},icon(ic)):null),el('div',{class:'metric-value'},value),el('div',{class:'metric-desc'},desc));
export function table(headers,rows,caption=''){
 const t=el('table',{},caption?el('caption',{class:'sr-only'},caption):null,el('thead',{},el('tr',{},headers.map(x=>el('th',{scope:'col'},x)))),el('tbody',{},rows.map(row=>el('tr',{},row.map(x=>el('td',{},x))))));
 return el('div',{class:'table-wrap',tabindex:'0',role:'region','aria-label':caption||'Таблица данных'},t);
}
export function select(id,label,options,value,change){
 const s=el('select',{id,on:{change:e=>change(e.target.value)}},options.map(([v,t])=>el('option',{value:v,selected:v===value},t)));
 return el('label',{class:'field',for:id},el('span',{},label),s);
}
export function input(id,label,value,onChange,attrs={}){return el('label',{class:'field',for:id},el('span',{},label),el('input',{id,value,on:{change:e=>onChange(e.target.value)},...attrs}));}
export const group=(...items)=>el('div',{class:'filters'},items);
export const details=(label,...children)=>el('details',{class:'details'},el('summary',{},label),el('div',{class:'detail-body'},children));
export const goalName=goalDisplayName;
export const className=(s,c)=>s.data.classes.find(x=>x.class_id===c)?.label??c;
export const editionName=(s,e)=>s.data.editions.find(x=>x.edition_id===e)?.label??e;
export const goalOptions=s=>s.data.goals.map(g=>[g.goal_code,goalOptionText(s,g.goal_code)]);
export const classOptions=s=>s.data.classes.map(c=>[c.class_id,c.label]);
const translations={empty_dataset:'Нет данных в наборе',empty_scope:'Пустая область анализа',no_complete_cases:'Нет учеников с полным набором пар',no_diagnostics:'Нет парной диагностики',no_matches:'Нет сопоставимых пар',edition_without_classes:'У издания нет классов',incompatible_template:'Несовместимые учебные планы',no_transfers:'Нет допустимых автоматических переносов',small_sample:'Малая выборка',low_coverage:'Низкое покрытие',unknown_expected:'Неизвестен ожидаемый состав',unknown_roster:'Неизвестен ожидаемый состав',coverage_undefined:'Покрытие не определено',low_observed_coverage:'Низкое покрытие списочного состава',observed_coverage:'Недостаточное наблюдаемое покрытие',stratum:'Различаются язык, класс обучения или период',incompatible_forms:'Несовместимые диагностические формы',empty:'Нет парных результатов',baseline_gap:'Входная дистанция превышает порог',selected:'Выбрана',eligible_not_selected:'Допустима, не выбрана',incompatible:'Несопоставима',locked:'Тема заблокирована',outside_movable_scope:'Вне области переноса',at_minimum:'Достигнут минимум часов',at_maximum:'Достигнут максимум часов',target_met:'Целевая доля достигнута',below_donor_threshold:'Освоение ниже донорского порога',class_below_target_or_missing:'В одном из классов цель не достигнута или нет данных',transfer_limit_reached:'Лимит автоматических переносов достигнут',no_eligible_recipient:'Нет допустимого получателя',no_eligible_donor:'Нет допустимого донора',no_eligible_transfer:'Нет допустимого донора и получателя',technical_limit_reached:'Достигнут технический предел',same_goal:'Выберите разные темы',one_hour_required:'Допустим перенос ровно одного часа',not_top_automatic_pair:'Не соответствует первому выбору алгоритма',auto_limit_reached_manual_allowed:'Автоматический лимит исчерпан; ручной перенос возможен',no_opposite_class:'Нет класса второго издания',not_in_optimal_matching:'Не выбран оптимальным сопоставлением',no_eligible_edge:'Нет допустимых пар',outside_scope:'Вне выбранной области',not_selected_edition:'Другое издание',INVALID_DATASET:'Набор не прошёл проверку',UNKNOWN_ID:'Неизвестный идентификатор',UNKNOWN_EDITION:'Неизвестное издание',SAME_EDITION:'Выберите два разных издания',INVALID_SETTINGS:'Некорректные настройки',INVALID_SCOPE:'Некорректная область',INVALID_COMPARISON:'Некорректное сравнение',INVALID_PLANNING:'Некорректная область планирования',INVALID_TRANSFER:'Перенос не разрешён',PLAN_UNAVAILABLE:'План недоступен',LIMIT_EXCEEDED:'Технический предел',INVARIANT_VIOLATION:'Нарушение инварианта',ok:'Доступно',ready:'Готово',analyze_classes_separately:'Анализируйте классы отдельно',language:'Язык',grade:'Класс обучения',period:'Период',before_hours:'Исходные часы',min_hours:'Минимум',max_hours:'Максимум'};
export const tr=k=>translations[k]??k??'—';
export const reasons=xs=>xs?.length?xs.map(tr).join(' · '):'—';
export const warningChips=xs=>xs?.length?el('div',{class:'chip-list'},xs.map(x=>chip(tr(x),'warn'))):chip('Порог качества соблюдён','good');
export function errorBox(e){return el('div',{class:'error-box'},alert(tr(e.code??'Ошибка выполнения')+'. '+(e.code?'Проверьте данные или параметры.':String(e.message??e)),'error'),details('Диагностические сведения',el('code',{},[e.code,e.path,e.reason].filter(Boolean).join(' · ')||String(e.message??e))));}
export function bar(v,kind='blue'){return el('div',{class:'bar-track','aria-hidden':'true'},el('div',{class:'bar-fill '+kind,style:{width:Math.max(0,Math.min(100,v?.decimal??v??0))+'%'}}));}
export function masteryChart(rows,target,onSelect){
 return el('div',{class:'mastery-chart',role:'group','aria-label':'Доля освоивших по целям, целевой порог '+target+'%'},el('div',{class:'chart-axis'},el('span',{},'Учебная цель'),el('span',{},'Доля освоивших'),el('span',{},'Выборка')),rows.map(r=>el('div',{class:'mastery-row'},el('div',{class:'goal-label'},onSelect?button(r.code,()=>onSelect(r.code),'plain'):strong(r.code),el('small',{},r.label),r.warnings?.length?el('small',{class:'chart-warning'},r.warnings.map(tr).join(' · ')):null),el('div',{class:'mastery-measure'},el('div',{class:'bar-track mastery-track'},el('div',{class:'target-marker',style:{left:target+'%'},title:'Цель '+target+'%'}),r.value==null?null:el('div',{class:'bar-fill '+(r.problem?'amber':'blue'),style:{width:Math.max(0,Math.min(100,r.value.decimal))+'%'}})),strong(pct(r.value))),el('span',{class:'mono muted'},r.n==null?'—':'n='+r.n))),el('div',{class:'legend'},el('span',{},el('i',{class:'dot blue'}),'Цель достигнута'),el('span',{},el('i',{class:'dot amber'}),'Ниже цели'),el('span',{},el('i',{class:'tick'}),'Целевой порог '+target+'%')));
}
export function groupedChart(rows){
 return el('div',{class:'group-chart',role:'group','aria-label':'Входные и итоговые результаты в процентах'},el('div',{class:'legend'},el('span',{},el('i',{class:'dot pale'}),'Вход'),el('span',{},el('i',{class:'dot blue'}),'Итог')),rows.map(r=>el('div',{class:'group-row'},strong(r.label),el('div',{class:'twin'},el('div',{class:'twin-line'},bar(r.pre,'pale'),el('span',{},pct(r.pre))),el('div',{class:'twin-line'},bar(r.post),el('span',{},pct(r.post)))),el('span',{class:'gain'},pp(r.gain)))),el('div',{class:'chart-scale'},'Шкала средних баллов: 0–100%'));
}
export function hoursMap(rows){const out=new Map();for(const r of rows)out.set(r.goal_code,(out.get(r.goal_code)??0)+r.actual_hours);return out;}
