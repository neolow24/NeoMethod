import {Rational} from '../src/statistics.mjs';
import {contextProvenance,DEMO_FINGERPRINT} from './provenance.mjs';
import {CONTEXTS} from './context.mjs';
export const canonical=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export async function sha(value){
 const bytes=new TextEncoder().encode(canonical(value));
 const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
export const METRICS={
 acquisition:['Способ получения','category'],declared_origin:['Заявленное происхождение','category'],trust:['Доверие к набору','category'],cloud_eligible:['Облако разрешено','boolean'],source_kind:['Источник','category'],status:['Статус','category'],class_count:['Классы','class'],unique_students:['Уникальные ученики','student'],goal_count:['Цели','goal'],edition_count:['Издания','edition'],
 n:['Наблюдаемая выборка','student'],expected:['Ожидаемый состав','student'],coverage_pct:['Покрытие','percent'],observed_coverage_pct:['Покрытие состава','percent'],
 pre_pct:['Средний входной балл','percent'],post_pct:['Средний итоговый балл','percent'],gain_pp:['Прирост','pp'],mastered:['Достигли порога','student'],not_mastered:['Не достигли порога','student'],mastery_pct:['Доля освоивших','percent'],student_goal_mastery_pct:['Доля освоенных ученико-целей','percent'],
 deficit_pp:['Дефицит до цели','pp'],problematic:['Проблемная цель','boolean'],warnings:['Предупреждения','codes'],reliable:['Надёжность','boolean'],theta_pct:['Индивидуальный порог','percent'],target_mastery_pct:['Целевая доля','percent'],min_n:['Минимальная выборка','student'],min_coverage_pct:['Минимальное покрытие','percent'],caliper_pp:['Допустимая дистанция','pp'],donor_margin_pp:['Запас донора','pp'],
 pair_count:['Сопоставленные пары','pair'],distance_sum_pp:['Суммарная дистанция','pp'],n_a:['Выборка первого издания','student'],n_b:['Выборка второго издания','student'],weight_sum:['Суммарный вес','weight'],a_gain_pp:['Прирост первого издания','pp'],b_gain_pp:['Прирост второго издания','pp'],contrast_pp:['Разница приростов второго − первого','pp'],a_pre_pct:['Вход первого издания','percent'],a_post_pct:['Итог первого издания','percent'],b_pre_pct:['Вход второго издания','percent'],b_post_pct:['Итог второго издания','percent'],
 gap_pp:['Входная дистанция','pp'],pair_status:['Статус пары','category'],reasons:['Причины','codes'],actual_hours:['Фактические часы','academic_hour'],lost_languages:['Потерянные языки','codes'],lost_pairs:['Исключённые пары','pairs'],new_pairs:['Новые пары','pairs'],
 total_before:['Бюджет до','academic_hour_per_class'],total_after:['Бюджет после','academic_hour_per_class'],plan_state:['Состояние плана','category'],stop_reason:['Причина завершения','category'],hours_before:['Часы до','academic_hour_per_class'],hours_after:['Часы после','academic_hour_per_class'],min_hours:['Минимум','academic_hour_per_class'],max_hours:['Максимум','academic_hour_per_class'],locked:['Блокировка','boolean'],hours:['Перенос','academic_hour_per_class'],donor_threshold_pct:['Порог донора','percent'],recipient_priority:['Приоритет получателя','score'],donor_risk:['Риск донора','score'],implemented:['Внедрён','boolean'],donor_eligible:['Может отдавать часы','boolean'],recipient_eligible:['Может получать часы','boolean']
};
const statKeys=['n','expected','coverage_pct','observed_coverage_pct','pre_pct','post_pct','gain_pp','mastered','not_mastered','mastery_pct','student_goal_mastery_pct'];
const compKeys=['pair_count','distance_sum_pp','n_a','n_b','weight_sum','a_gain_pp','b_gain_pp','contrast_pp','a_pre_pct','a_post_pct','b_pre_pct','b_post_pct'];
const settingsKeys=['theta_pct','target_mastery_pct','min_n','min_coverage_pct','caliper_pp','donor_margin_pp'];
const scopeKeys=new Set(['class_id','goal_code','group','edition_a','edition_b','language','a','b','side','caliper_pp','move','donor','recipient','role']);
const safeScope=s=>s&&typeof s==='object'&&!Array.isArray(s)&&Object.entries(s).every(([k,v])=>scopeKeys.has(k)&&(typeof v==='string'||typeof v==='number'&&Number.isFinite(v)));
const safeVal=v=>v===null||typeof v==='boolean'||typeof v==='string'||Number.isSafeInteger(v)|| (typeof v==='number'&&Number.isFinite(v)) || (Array.isArray(v)&&v.every(x=>typeof x==='string'||Array.isArray(x)&&x.every(y=>typeof y==='string'))) || (v&&typeof v==='object'&&Object.keys(v).sort().join(',')==='decimal,denominator,numerator'&&/^-?\d+$/.test(v.numerator)&&/^[1-9]\d*$/.test(v.denominator)&&Number.isFinite(v.decimal));
function unitMatches(f){
 const {value:v,unit:u}=f;if(v===null)return true;
 if(u==='boolean')return typeof v==='boolean';
 if(u==='category')return typeof v==='string';
 if(u==='codes')return Array.isArray(v)&&v.every(x=>typeof x==='string');
 if(u==='pairs')return Array.isArray(v)&&v.every(x=>Array.isArray(x)&&x.length===2&&x.every(y=>typeof y==='string'));
 if(['percent','pp','score'].includes(u)){const n=typeof v==='number'?v:v?.decimal;if(typeof v==='object'&&v!==null&&new Rational(v.numerator,v.denominator).decimal()!==n)return false;return Number.isFinite(n)&&(u!=='percent'||n>=0&&n<=100);}
 return Number.isSafeInteger(v)&&v>=0;
}
export function validateEvidence(e){
 if(!e||Object.keys(e).sort().join(',')!=='anchors,context,dataset_fingerprint,descriptor,facts,fingerprint,provenance,schema_version,scope,source_kind'||!e.scope||!Array.isArray(e.scope.class_ids)||!Array.isArray(e.scope.goal_codes)||!e.scope.class_ids.every(x=>typeof x==='string')||!e.scope.goal_codes.every(x=>typeof x==='string')||!e.descriptor||e.descriptor.type!==e.context||!/^[a-f0-9]{64}$/.test(e.dataset_fingerprint)||e.schema_version!=='1.1'||!CONTEXTS.includes(e.context)||!['synthetic','imported'].includes(e.source_kind)||!Array.isArray(e.facts)||!e.facts.length||e.facts.length>100000||!/^[a-f0-9]{64}$/.test(e.fingerprint)||!Array.isArray(e.anchors)||!e.anchors.length)throw Error('INVALID_EVIDENCE');
 const ids=new Set();
 for(const f of e.facts){
  if(Object.keys(f).sort().join(',')!=='evidence_id,metric,scope,unit,value'||!Object.hasOwn(METRICS,f.metric)||f.unit!==METRICS[f.metric][1]||!/^e[0-9]+$/.test(f.evidence_id)||ids.has(f.evidence_id)||!safeScope(f.scope)||!safeVal(f.value)||!unitMatches(f))throw Error('INVALID_FACT');
  ids.add(f.evidence_id);
 }
 if(e.facts.filter(f=>f.metric==='source_kind').length!==1||e.facts.find(f=>f.metric==='source_kind').value!==e.source_kind)throw Error('INVALID_SOURCE');
 const p=e.provenance;if(!p||Object.keys(p).sort().join(',')!=='acquisition,cloud_eligible,declared_origin,trust'||!['builtin','imported','unverified'].includes(p.acquisition)||!['synthetic','user_supplied','unknown'].includes(p.declared_origin)||!['verified_builtin','untrusted'].includes(p.trust)||typeof p.cloud_eligible!=='boolean')throw Error('INVALID_PROVENANCE');
 const verified=p.acquisition==='builtin'&&p.trust==='verified_builtin'&&e.source_kind==='synthetic'&&e.dataset_fingerprint===DEMO_FINGERPRINT;if((p.acquisition==='builtin')!==verified||(p.trust==='verified_builtin')!==verified||p.cloud_eligible!==(verified&&e.context!=='accepted')||e.source_kind==='imported'&&p.acquisition!=='imported'||e.source_kind==='synthetic'&&p.declared_origin!=='synthetic')throw Error('INVALID_TRUST');
 for(const [k,v] of Object.entries(p)){const fs=e.facts.filter(f=>f.metric===k);if(fs.length!==1||fs[0].value!==v||Object.keys(fs[0].scope).length||!e.anchors.includes(fs[0].evidence_id))throw Error('INVALID_PROVENANCE_FACT');}
 if(new Set(e.anchors).size!==e.anchors.length||e.anchors.some(id=>!ids.has(id)))throw Error('INVALID_ANCHORS');
 return e;
}
export async function buildEvidence(d,s,datasetFingerprint,inputProvenance={}){
 d=structuredClone(d);const r=d.type==='sensitivity'?s.baseline:s;
 if(!r?.metadata||!['synthetic','imported'].includes(r.metadata.source_kind))throw Error('Нет проверенного аналитического снимка.');
 let facts=[],anchors=[];
 const add=(metric,value,scope={},anchor=false)=>{
  if(value===undefined)return;
  if(!safeVal(value))throw Error('Недопустимый аналитический факт '+metric);
  const evidence_id='e'+(facts.length+1);
  facts.push({evidence_id,metric,unit:METRICS[metric][1],scope:{...scope},value:structuredClone(value)});
  if(anchor)anchors.push(evidence_id);
 };
 const list=(obj,keys,scope,required=[])=>{for(const k of keys)add(k,obj?.[k],scope,required.includes(k));};
 const stats=(obj,scope,primary=false)=>list(obj,statKeys,scope,primary?['n','mastered','mastery_pct','pre_pct','post_pct','gain_pp','coverage_pct']:[]);
 const provenance=contextProvenance(r.metadata.source_kind,datasetFingerprint,inputProvenance,d.type);add('source_kind',r.metadata.source_kind,{},true);for(const [k,v] of Object.entries(provenance))add(k,v,{},true);add('status',r.status,{},true);
 list(r.settings,settingsKeys,{},['theta_pct','target_mastery_pct']);
 const scope={class_ids:[...(r.scope?.class_ids??[])],goal_codes:[...(r.scope?.goal_codes??[])]};
 if(d.type==='overview'||d.type==='goal'){
  const o=r.overall;
  list(o,['unique_students','class_count','goal_count','edition_count'],{},d.type==='overview'?['unique_students','class_count']:[]);
  if(d.type==='overview')stats(o.overall,{group:'complete_cases'},false);
  for(const code of [...scope.goal_codes].sort()){
   const g=o.goals[code],q=o.goal_quality[code];
   stats(g,{goal_code:code},d.type==='goal'||o.problem_goals[0]===code);
   if(q){list(q,['deficit_pp','problematic','warnings'],{goal_code:code},['deficit_pp','problematic','warnings']);add('reliable',q.meets_sample_and_coverage,{goal_code:code});}
   if(d.type==='goal')for(const id of [...scope.class_ids].sort()){stats(r.classes[id]?.goals[code],{goal_code:code,class_id:id});}
  }
  for(const h of r.actual_hours??[])add('actual_hours',h.actual_hours,{class_id:h.class_id,goal_code:h.goal_code});
 }else if(d.type==='comparison'||d.type==='sensitivity'){
  const pairScope={edition_a:r.edition_a,edition_b:r.edition_b};
  list(r,compKeys,pairScope,['pair_count','a_gain_pp','b_gain_pp','contrast_pp','weight_sum','n_a','n_b']);
  for(const lang of Object.keys(r.by_language??{}).sort())list(r.by_language[lang],compKeys,{...pairScope,language:lang},['contrast_pp','pair_count']);
  for(const e of r.eligible_edges??[]){
   const sc={a:e.a,b:e.b};
   add('pair_status',e.status,sc,true);add('gap_pp',e.baseline_gap_pp,sc,true);add('reasons',e.reasons,sc,true);add('warnings',e.warnings,sc);
   stats(e.a_stats,{...sc,side:'a'});stats(e.b_stats,{...sc,side:'b'});
  }
  for(const p of r.pairs??[]){
   for(const side of ['a','b'])for(const [goal_code,h] of Object.entries(p['actual_hours_'+side]??{}))add('actual_hours',h,{class_id:p[side],goal_code});
  }
  for(const x of r.unmatched_details??[])add('reasons',x.reasons??[],{class_id:x.class_id});
  if(d.type==='sensitivity')for(const p of s.points){list(p,['pair_count','contrast_pp','a_gain_pp','b_gain_pp','lost_languages','lost_pairs','new_pairs'],{caliper_pp:p.caliper_pp},['pair_count','contrast_pp','lost_languages']);}
 }else{
  list(r,['plan_state','total_before','total_after','implemented','stop_reason'],{},['plan_state','total_before','total_after','stop_reason','implemented']);
  for(const code of Object.keys(r.before??{}).sort()){
   const sc={goal_code:code};add('hours_before',r.before[code],sc);add('hours_after',r.after?.[code],sc,true);list(r.bounds[code],['min_hours','max_hours','locked'],sc);
  }
  for(const m of r.moves??[]){
   const sc={move:m.sequence,donor:m.donor,recipient:m.recipient};
   list(m,['hours','total_before','total_after','donor_threshold_pct','recipient_priority','donor_risk','reasons'],sc,['hours','total_before','total_after','donor_threshold_pct']);
   for(const [role,detail] of [['donor',m.donor_detail],['recipient',m.recipient_detail]]){
    if(!detail)continue;const g={...sc,role,goal_code:detail.goal_code};stats(detail.pooled,g,true);list(detail,['hours_before','hours_after','min_hours','max_hours','locked','reliable'],g,['hours_before','hours_after']);
    for(const x of detail.per_class??[])list(x.stats,['n','mastery_pct','coverage_pct'],{...g,class_id:x.class_id});
   }
  }
  for(const c of r.initial_candidates??r.candidates??[]){const g={goal_code:c.goal_code};list(c,['donor_eligible','recipient_eligible'],g);add('reasons',c.donor_reasons,{...g,role:'donor'});add('reasons',c.recipient_reasons,{...g,role:'recipient'});}
  for(const h of r.actual_hours??[])add('actual_hours',h.actual_hours,{class_id:h.class_id,goal_code:h.goal_code});
 }
 const body={schema_version:'1.1',context:d.type,source_kind:r.metadata.source_kind,provenance,scope,descriptor:d,dataset_fingerprint:datasetFingerprint,facts,anchors};
 const result=validateEvidence({...body,fingerprint:await sha(body)});const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};return freeze(result);
}
