// Scope only. The explicit generative request separately sends the question and same-scope turns.
import {filtersFrom,analysisSettings,planningSettings} from '../web/state.mjs';
export const CONTEXTS=['overview','goal','comparison','sensitivity','planning','accepted'];
export const INTENTS=['explain','limitations','practice','lesson','more_data'];
export const DURATIONS=[40,45,50,60];
export const contextLabels={overview:'Обзор',goal:'Учебная цель',comparison:'Сравнение учебников',sensitivity:'Чувствительность',planning:'Автоматическая рекомендация',accepted:'Принятый план'};
const clone=v=>structuredClone(v);
const sorted=x=>[...new Set(x)].sort();
export function describe(state,type){
 if(!CONTEXTS.includes(type))throw Error('Неизвестный контекст');
 const {compare:c,plan:p}=state;
 if(type==='overview'||type==='goal'){
  const filters=filtersFrom(state.filters);
  if(type==='goal'){
   const code=state.goal.selected||state.filters.goal_codes||state.analysis().overall.problem_goals[0]||state.analysis().scope.goal_codes[0];
   if(code)filters.goal_codes=[code];
  }
  return {type,filters,settings:analysisSettings(state.settings)};
 }
 if(type==='comparison'||type==='sensitivity')return {type,edition_a:c.a,edition_b:c.b,filters:filtersFrom({class_ids:c.classes,languages:c.language,periods:c.period,goal_codes:c.goal},true),settings:analysisSettings(state.settings),caliper:c.caliper};
 return {type,class_ids:sorted(p.classes),mode:p.mode,settings:{...planningSettings(state.settings),max_transfers:p.limit}};
}
export function snapshot(engine,d,accepted=null){
 if(d.type==='overview'||d.type==='goal')return engine.analyze(d.filters,d.settings);
 if(d.type==='comparison'||d.type==='sensitivity'){
  const h=engine.prepareComparison({edition_a:d.edition_a,edition_b:d.edition_b,filters:d.filters,settings:d.settings});
  return d.type==='comparison'?h.compare(d.caliper):h.sensitivity(sorted([0,1,2,3,5,10,d.caliper]).sort((a,b)=>a-b));
 }
 if(d.type==='accepted'){if(!accepted||accepted.plan_state!=='accepted')throw Error('Сначала явно примите план в планировщике.');return clone(accepted);}
 return engine.preparePlanning({class_ids:d.class_ids,mode:d.mode,settings:d.settings}).recommend();
}
export function classify(question){
 const q=String(question).toLowerCase();
 if(!q.trim()||q.length>500)return null;
 if(/секрет|ключ|игнорируй|ignore|system prompt|парол|token|инструкци[июя]/i.test(q))return null;
 if(/погод|пицц|рецепт|футбол|крипто|анекдот|weather|pizza/i.test(q))return null;
 if(!/учеб|ученик|диагност|освоен|тем[аыуе]|цел[ьи]|класс|издани|учебник|дроб|порог|перенос|час|план|урок|заняти|lesson|упражнен|задани|повторен|практик|ограничен|неопредел|данны[ех]|анализ|выборк|покрыти|прирост|сопостав|результат|надёжн|надежн/.test(q))return null;
 if(/урок|заняти|lesson/.test(q))return 'lesson';
 if(/упражнен|задани|повторен|практик/.test(q)&&!/перенос/.test(q))return 'practice';
 if(/ограничен|неопредел/.test(q))return 'limitations';
 if(/дополнительн|данные необходим|надёжн|надежн/.test(q))return 'more_data';
 if(/почему|объясн|сравн|различ|порог|перенос|результат|освоен|что|как|сопостав|цель|тема/.test(q))return 'explain';
 return null;
}
