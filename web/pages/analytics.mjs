import {el,icon,button,link,fmt,pct,pp,chip,muted,strong,section,empty,alert,card,table,select,group,details,goalName,className,editionName,goalOptions,classOptions,language,warningChips,masteryChart,groupedChart,hoursMap,tr,errorBox} from '../components.mjs';
import {compareWire,analysisSettings,planningSettings} from '../state.mjs';
const all=(label,options)=>[['',label],...options];
export function globalFilters(s,render){
 const f=s.filters,change=(k,v)=>{f[k]=v;render();};
 return el('div',{class:'filterbar'},group(
 select('filter-class','Класс',all('Все классы',classOptions(s)),f.class_ids,v=>change('class_ids',v)),
 select('filter-language','Язык обучения',all('Все языки',[['ru','Русский'],['kk','Казахский']]),f.languages,v=>change('languages',v)),
 select('filter-edition','Издание',all('Все издания',s.data.editions.map(e=>[e.edition_id,e.label])),f.edition_ids,v=>change('edition_ids',v)),
 select('filter-period','Период',all('Все периоды',[...new Set(s.data.classes.map(c=>c.period))].map(x=>[x,x])),f.periods,v=>change('periods',v)),
 select('filter-goal','Учебная цель',all('Все цели',goalOptions(s)),f.goal_codes,v=>{s.goal.selected='';change('goal_codes',v);}),
 button('Сбросить',()=>{for(const k of Object.keys(f))f[k]='';s.goal.selected='';render();})
 ));
}
const classRows=(s,a)=>Object.entries(a.classes).map(([id,c])=>({label:className(s,id),pre:c.overall.pre_pct,post:c.overall.post_pct,gain:c.overall.gain_pp}));
export function dashboard(s,{render,go,openGoal,openComparison,openPlanning}){
 const a=s.analysis(),o=a.overall,m=o.overall,q=o.goal_quality;
 const rows=a.scope.goal_codes.map(code=>({code,label:goalName(s,code),value:o.goals[code]?.mastery_pct,n:o.goals[code]?.n,problem:q[code]?.problematic,warnings:q[code]?.warnings??[]}));
 const emptyScope=a.status==='empty_scope'||a.status==='empty_dataset';
 const noData=emptyScope||m.n===0;
 const cards=[
 ['Ученики',emptyScope?'—':o.unique_students,'Списочный состав · '+o.diagnosed_students+' диагностированы','users'],
 ['Классы',emptyScope?'—':o.class_count,'В выбранном срезе','overview'],
 ['Учебные цели',emptyScope?'—':o.goal_count,'Математика · дроби','goals'],
 ['Издания',emptyScope?'—':o.edition_count,'Назначенные классам','book'],
 ['Входной результат',pct(m.pre_pct),'Средний балл · полные наблюдения','comparison'],
 ['Итоговый результат',pct(m.post_pct),'Средний балл · полные наблюдения','check'],
 ['Средний прирост',pp(m.gain_pp),'В процентных пунктах','arrow'],
 ['Освоенные ученико-цели',pct(m.student_goal_mastery_pct),m.student_goal_n?m.student_goal_mastered_n+' из '+m.student_goal_n+' наблюдений':'Нет наблюдений','goals']
 ];
 let quickCmp,quickPlan;const quickKey=JSON.stringify([a.scope.filters,s.settings]);if(s.quickSummary?.key===quickKey){({quickCmp,quickPlan}=s.quickSummary);}else {
 try{
  const [e1,e2]=s.data.editions;const f={...a.scope.filters};delete f.edition_ids;
  if(e1&&e2)quickCmp=s.engine.compare({edition_a:e1.edition_id,edition_b:e2.edition_id,filters:f,settings:analysisSettings(s.settings)});
 }catch(e){quickCmp=e;}
 try{quickPlan=s.engine.plan({class_ids:a.scope.class_ids,settings:planningSettings(s.settings)});}catch(e){quickPlan=e;}s.quickSummary={key:quickKey,quickCmp,quickPlan};}
 const problematic=o.problem_goals;
 const pRows=problematic.map(code=>el('div',{class:'list-row'},el('div',{},button(code,()=>openGoal(code),'plain'),el('small',{},goalName(s,code)),q[code].warnings.length?el('small',{},q[code].warnings.map(tr).join(' · ')):null),el('div',{},chip('−'+fmt(q[code].deficit_pp)+' п. п.','warn'),el('small',{},pct(o.goals[code].mastery_pct)+' освоили'))));
 const planMove=quickPlan?.moves?.[0];
 return el('div',{class:'stack'},
 globalFilters(s,render),
 noData?alert(tr(a.status==='ok'?'no_diagnostics':a.status)+'. Неопределённые показатели обозначены тире.','warn'):null,
 el('div',{class:'grid g4'},cards.map(c=>card(...c))),
 el('div',{class:'grid wide-narrow'},
 section('Освоение учебных целей','Доля учеников с итоговым баллом ≥ '+s.settings.theta_pct+'% · цель '+s.settings.target_mastery_pct+'% · покрытие полных пар '+pct(m.coverage_pct),
 rows.length&&!emptyScope?masteryChart(rows,s.settings.target_mastery_pct,openGoal):empty('Нет целей в срезе','Измените фильтры.'),el('div',{class:'list-row'},muted('Покрытие полной диагностики: '+pct(m.coverage_pct)+' · n='+m.n+' / '+(m.expected??'неизвестно')),link('Все цели','goals',()=>go('goals')))),
 section('Приоритетные темы',problematic.length+' целей ниже целевой доли',pRows.length?el('div',{class:'list-rows'},pRows):empty('Нет выявленных проблемных целей','Проверьте наличие диагностики и текущий порог.'))),
 el('div',{class:'grid g2'},
 section('Результаты по классам','Средние результаты по полным наблюдениям',classRows(s,a).length?groupedChart(classRows(s,a)):empty('Нет классов','Измените фильтры.'),el('div',{class:'list-row'},muted('Полностью освоили выбранные цели'),strong(pct(m.all_goals_mastered_pct)))),
 section('Сравнение учебников','Срез без фильтра издания · общие веса пар',
 quickCmp?.status==='ok'?el('div',{class:'stack'},groupedChart([{label:quickCmp.edition_a,pre:quickCmp.a_pre_pct,post:quickCmp.a_post_pct,gain:quickCmp.a_gain_pp},{label:quickCmp.edition_b,pre:quickCmp.b_pre_pct,post:quickCmp.b_post_pct,gain:quickCmp.b_gain_pp}]),el('div',{class:'inline'},chip(quickCmp.pair_count+' сопоставленных пар','blue'),muted('Разница B − A: '+pp(quickCmp.contrast_pp)))):quickCmp instanceof Error?errorBox(quickCmp):empty(tr(quickCmp?.status??'no_matches'),'Недостаточно совместимых классов.'),
 alert('Наблюдаемый прирост не устанавливает причинный эффект учебника.'),link('Открыть сравнение','comparison',()=>openComparison(s.filters.goal_codes||'')))),
 section('Рекомендация по часам','Полный план целей для классов выбранного среза',
 planMove?el('div',{class:'grid g2'},el('div',{class:'transfer'},el('div',{class:'transfer-block'},muted('Донор'),strong(planMove.donor),chip(pct(planMove.donor_mastery_pct),'good'),el('small',{},goalName(s,planMove.donor))),icon('arrow'),el('div',{class:'transfer-block'},muted('Получатель'),strong(planMove.recipient),chip(pct(planMove.recipient_mastery_pct),'warn'),el('small',{},goalName(s,planMove.recipient)))),el('div',{class:'stack'},el('div',{class:'budget-banner'},el('div',{},muted('Бюджет на класс'),el('div',{class:'budget-number'},quickPlan.total_before+' → '+quickPlan.total_after+' ч')),chip('Сохранён','good')),link('Открыть планировщик','planning',()=>openPlanning(a.scope.class_ids)))):quickPlan instanceof Error?errorBox(quickPlan):empty(tr(quickPlan?.reason??quickPlan?.status),'Откройте планировщик для проверки ограничений.'),el('p',{class:'section-note'},'Предложение не принято и не реализовано. Рост успеваемости не прогнозируется.'))
 );
}
export function goalsPage(s,{render,openComparison,openPlanning}){
 const a=s.analysis(),o=a.overall,q=o.goal_quality,hm=hoursMap(a.actual_hours),g=s.goal;
 const filter=code=>(!g.search||(code+' '+goalName(s,code)).toLocaleLowerCase('ru').includes(g.search.toLocaleLowerCase('ru')))&&(g.quality==='all'||(g.quality==='problem'?q[code]?.problematic===true:g.quality==='reliable'?q[code]?.meets_sample_and_coverage:q[code]?.warnings.length));
 const val=(code)=>g.sort==='code'?code:g.sort==='name'?goalName(s,code):g.sort==='deficit'?q[code]?.deficit_pp:g.sort==='hours'?hm.get(code):o.goals[code]?.[{mastery:'mastery_pct',n:'n',coverage:'coverage_pct',pre:'pre_pct',post:'post_pct',gain:'gain_pp',mastered:'mastered'}[g.sort]];
 const codes=a.scope.goal_codes.filter(filter).sort((x,y)=>{const A=val(x),B=val(y);if(A==null||B==null)return compareWire(A,B)||x.localeCompare(y);return (g.direction==='asc'?1:-1)*compareWire(A,B)||x.localeCompare(y);});
 const selected=g.selected&&a.scope.goal_codes.includes(g.selected)?g.selected:null;
 const focus=selected?o.goals[selected]:null;
 const search=el('input',{id:'goal-search',type:'search',value:g.search,placeholder:'Код или название','aria-label':'Поиск учебной цели'});
 const form=el('form',{class:'filters',on:{submit:e=>{e.preventDefault();g.search=search.value;render();}}},
 el('label',{class:'field'},'Поиск',search),select('goal-quality','Статус',[['all','Все цели'],['problem','Проблемные'],['reliable','Порог качества соблюдён'],['warning','С предупреждениями']],g.quality,v=>{g.quality=v;render();}),select('goal-sort','Сортировать',[['mastery','Доля освоивших'],['code','Код'],['name','Название'],['n','Выборка'],['coverage','Покрытие'],['pre','Вход'],['post','Итог'],['gain','Прирост'],['mastered','Освоили'],['deficit','Дефицит'],['hours','Часы']],g.sort,v=>{g.sort=v;render();}),select('goal-direction','Порядок',[['asc','По возрастанию'],['desc','По убыванию']],g.direction,v=>{g.direction=v;render();}),el('button',{class:'btn',type:'submit'},'Найти'),button('Очистить',()=>{g.search='';g.quality='all';render();}));
 const row=code=>{const m=o.goals[code],v=q[code];return [el('div',{class:'table-title'},button(code,()=>{g.selected=code;render();document.getElementById('goal-detail')?.scrollIntoView({block:'start'});},'plain'),el('small',{},goalName(s,code))),m.n,m.expected??'—',pct(m.coverage_pct),pct(m.pre_pct),pct(m.post_pct),pp(m.gain_pp),m.n?m.mastered:'—',el('div',{class:'progress-cell'},strong(pct(m.mastery_pct)),m.mastery_pct?el('div',{class:'bar-track'},el('div',{class:'bar-fill '+(v.problematic?'amber':'blue'),style:{width:m.mastery_pct.decimal+'%'}})):null),pp(v.deficit_pp,false),hm.get(code)??'—',warningChips(v.warnings)];};
 return el('div',{class:'stack'},globalFilters(s,render),
 section('Учебные цели','Выборка: парная диагностика по каждой цели · факт. часы не суммируются по ученикам',form,el('div',{class:'section-note',style:{margin:'12px 0'}},codes.length+' целей · порог ученика '+s.settings.theta_pct+'% · целевая доля '+s.settings.target_mastery_pct+'%'),codes.length?table(['Код и название','n','Ожид.','Покрытие','Вход','Итог','Прирост','Освоили','Доля','Дефицит','Факт. ч','Надёжность'],codes.map(row),'Результаты по учебным целям'):empty('Цели не найдены','Измените поиск, фильтры или статус.')),
 focus?el('section',{id:'goal-detail',class:'panel stack',tabindex:'-1'},el('div',{class:'panel-header'},el('div',{},chip(selected,'blue'),el('h2',{style:{marginTop:'7px'}},goalName(s,selected)),el('p',{class:'subtitle'},'Детализация выбранной цели')),button('Закрыть',()=>{g.selected='';render();})),
 el('div',{class:'grid g4'},card('Доля освоивших',pct(focus.mastery_pct),focus.n?focus.mastered+' из '+focus.n+' учеников':'Нет наблюдений','goals'),card('Вход',pct(focus.pre_pct),'n='+focus.n),card('Итог',pct(focus.post_pct),'Средний балл'),card('Прирост',pp(focus.gain_pp),'Процентные пункты')),
 focus.n?alert(q[selected].problematic?'Цель ниже целевой доли на '+pp(q[selected].deficit_pp,false)+'. Освоение — число учеников с итоговым баллом ≥ '+s.settings.theta_pct+'%, а не средний итоговый балл.':'Целевая доля освоивших достигнута.'):alert('Нет данных для выводов.','warn'),
 warningChips(q[selected].warnings),
 groupedChart(Object.entries(a.classes).map(([id,c])=>({label:className(s,id),pre:c.goals[selected]?.pre_pct,post:c.goals[selected]?.post_pct,gain:c.goals[selected]?.gain_pp}))),
 table(['Класс','n / ожид.','Покрытие','Вход','Итог','Прирост','Освоили','Доля','Фактические ч','Предупреждения'],Object.entries(a.classes).map(([id,c])=>{const m=c.goals[selected];return [className(s,id),m.n+' / '+(m.expected??'—'),pct(m.coverage_pct),pct(m.pre_pct),pct(m.post_pct),pp(m.gain_pp),m.n?m.mastered:'—',pct(m.mastery_pct),a.actual_hours.find(h=>h.class_id===id&&h.goal_code===selected)?.actual_hours??'—',warningChips(c.goal_quality[selected].warnings)];}),'Цель по классам'),
 el('div',{class:'actions'},button('Сравнить учебники',()=>openComparison(selected),'primary'),button('Планирование часов',()=>openPlanning(a.scope.class_ids)))):empty('Выберите учебную цель','Нажмите код в таблице, чтобы увидеть детализацию по классам.')
 );
}
