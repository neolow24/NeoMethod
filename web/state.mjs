import {isIntegerToken} from '../io/contracts.mjs';
import {prepareDataset,validateSettings} from '../src/index.mjs';
export const SETTINGS=[
 ['theta_pct','Индивидуальный порог освоения','%','Минимальный итоговый нормализованный балл ученика.'],
 ['target_mastery_pct','Целевая доля освоивших','%','Ниже этой доли цель считается проблемной.'],
 ['caliper_pp','Допустимая входная дистанция','п. п.','Максимальная разница входных средних в паре классов.'],
 ['min_n','Минимальный размер выборки','уч.','Для сравнения — предупреждение; для автоматического плана — требование.'],
 ['min_coverage_pct','Минимальное покрытие','%','Доля наблюдений от ожидаемого состава.'],
 ['donor_margin_pp','Запас донорской темы','п. п.','Добавляется к целевой доле освоивших.'],
 ['max_transfers','Лимит автоматических переносов','ч','Не ограничивает ручные переносы; технический предел 1000.']
];
const take=(value,keys)=>Object.fromEntries(keys.map(k=>[k,value[k]]));
export const analysisSettings=s=>take(s,SETTINGS.slice(0,5).map(x=>x[0]));
export const planningSettings=s=>take(s,SETTINGS.filter(x=>x[0]!=='caliper_pp').map(x=>x[0]));
export const filtersFrom=(f,comparison=false)=>Object.fromEntries(Object.entries(f).filter(([k,v])=>v!==''&&v!==null&&(!comparison||k!=='edition_ids')).map(([k,v])=>[k,Array.isArray(v)?v:[v]]));
export const settingsFrom=(base,values)=>{
 const next={...base};
 for(const [k] of SETTINGS){const v=values[k];if(!isIntegerToken(String(v)))throw Error('Введите целые числа без дробей и экспоненты.');next[k]=Number(v);}
 validateSettings(next);return next;
};
export function createState(raw,provenance={trustedDemo:false,declared_source_kind:raw.metadata?.source_kind??null,original_fingerprint:null}){
 const engine=prepareDataset(raw),data=structuredClone(raw),defaults={...raw.settings};
 const state={engine,data,defaults,provenance:Object.freeze({...provenance}),importJob:{status:"idle",delimiter:",",worker:null,ticket:0},settings:{...defaults},filters:{class_ids:'',languages:'',edition_ids:'',periods:'',goal_codes:''},
  goal:{selected:'',search:'',sort:'mastery',direction:'asc',quality:'all'},compare:{a:raw.editions[0]?.edition_id??'',b:raw.editions[1]?.edition_id??'',goal:'',language:'',classes:null,period:'',caliper:defaults.caliper_pp},
  plan:{mode:raw.classes.length>1?'template':'class',classes:raw.classes.map(c=>c.class_id),limit:defaults.max_transfers,planner:null,baseline:null,proposal:null,draft:null,accepted:null,preview:null,manual:{donor:'',recipient:'',justification:''}},
  source:{entity:'classes',page:0,search:''},route:'overview',mobile:false,notice:'',settingsForm:null,metrics:{validations:1,analyses:0,comparisons:0,planningPreparations:0}};
 let analysisCache=null,comparisonCache=null;
 state.analysis=()=>{const f=filtersFrom(state.filters),s=analysisSettings(state.settings),key=JSON.stringify([f,s]);if(analysisCache?.key!==key){analysisCache={key,result:engine.analyze(f,s)};state.metrics.analyses++;}return analysisCache.result;};
 state.comparison=()=>{const c=state.compare;const settings={...analysisSettings(state.settings),caliper_pp:c.caliper};
  const f=filtersFrom({class_ids:c.classes,languages:c.language,periods:c.period,goal_codes:c.goal},true);
  // Prepared comparison depends on all settings except the adjustable caliper.
  const key=JSON.stringify([c.a,c.b,f,{...settings,caliper_pp:state.settings.caliper_pp}]);
  if(comparisonCache?.key!==key){comparisonCache={key,handle:engine.prepareComparison({edition_a:c.a,edition_b:c.b,filters:f,settings:{...settings,caliper_pp:state.settings.caliper_pp}})};state.metrics.comparisons++;}
  return comparisonCache.handle;
 };
 state.getPlanner=()=>{const p=state.plan;if(!p.planner){p.planner=engine.preparePlanning({class_ids:p.classes,mode:p.mode,settings:{...planningSettings(state.settings),max_transfers:p.limit}});state.metrics.planningPreparations++;}return p.planner;};
 state.hasUnsavedWork=()=>!state.provenance.trustedDemo||state.hasPlanWork()||JSON.stringify(state.settings)!==JSON.stringify(state.defaults)||!!state.settingsForm||!!state.ai?.session.history.length;
 state.hasPlanWork=()=>!!(state.plan.proposal||state.plan.draft||state.plan.accepted);
 state.clearPlan=()=>{Object.assign(state.plan,{planner:null,baseline:null,proposal:null,draft:null,accepted:null,preview:null,manual:{donor:'',recipient:'',justification:''}});};
 return state;
}
export function paginate(rows,page,size=20){const pages=Math.max(1,Math.ceil(rows.length/size)),current=Math.max(0,Math.min(page,pages-1));return {rows:rows.slice(current*size,(current+1)*size),page:current,pages,total:rows.length};}
export function compareWire(a,b){
 if(a==null)return b==null?0:1;if(b==null)return -1;
 if(typeof a==='object'&&typeof b==='object'){const l=BigInt(a.numerator)*BigInt(b.denominator),r=BigInt(b.numerator)*BigInt(a.denominator);return l<r?-1:l>r?1:0;}
 return typeof a==='string'?a.localeCompare(b,'ru'):a-b;
}
