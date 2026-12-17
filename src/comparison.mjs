import {groupAnalytics} from './group-analytics.mjs';
import {resolveScope} from './filtering.mjs';
import {effectiveSettings} from './settings.mjs';
import {ScopeError} from './errors.mjs';
import {compareIds,sortedIds,keyOf,dict} from './normalization.mjs';
import {Q,toWire,average} from './statistics.mjs';
import {solveMatching,MAX_CLASSES} from './matching.mjs';
const fail=(code,field,reason)=>{throw new ScopeError(code,field,reason);};
const unique=xs=>sortedIds(new Set(xs));
const limitations=['observational_not_causal','few_class_clusters','teaching_hours_may_differ','teacher_and_method_uncontrolled','language_heterogeneity','baseline_distribution_may_differ','ceiling_effect','incomplete_coverage_possible','psychometric_equivalence_not_established'];
function plain(value,keys,field){
  if(!value||typeof value!=='object'||![null,Object.prototype].includes(Object.getPrototypeOf(value)))fail('INVALID_COMPARISON',field,'expected plain object');
  const out=Object.create(null);
  for(const k of Reflect.ownKeys(value)){const d=Object.getOwnPropertyDescriptor(value,k);if(!keys.includes(k)||!d.enumerable||!Object.hasOwn(d,'value'))fail('INVALID_COMPARISON',field,'unknown or non-data property');out[k]=d.value;}
  return out;
}
export function metadata(d){const m=d.metadata;return {dataset_id:m.dataset_id,schema_version:m.schema_version,generator_version:m.generator_version,seed:m.seed,source_kind:m.source_kind,title:m.title};}
function signature(idx,c,goals){
  const selected=new Set(goals);
  return ['pre','post'].map(phase=>{
    const f=idx.d.forms.find(f=>f.form_id===c[phase+'_form_id']);
    return [f.family,f.blueprint_id,f.version,f.declared_parallel,idx.d.items.filter(i=>i.form_id===f.form_id&&selected.has(i.goal_code)).sort((a,b)=>compareIds(a.goal_code,b.goal_code)||a.slot-b.slot).map(i=>[i.goal_code,i.slot,i.max_score,i.parts.map(p=>[p.kind,p.points])])];
  });
}
export function collectClasses(idx,ids,goals){
  return ids.map(id=>{
    const c=idx.classes.get(id),roster=idx.studentsByClass.get(id)??[];
    return {...c,stats:groupAnalytics(idx,[id],goals,goals.length?null:'empty_scope',roster).overall,
      actual_hours:dict(goals.map(g=>[g,idx.hoursByClass.get(id).get(g).actual_hours])),signature:signature(idx,c,goals)};
  });
}
/** Independent of post results except paired-observation availability; no outcome-based scoring. */
export function candidateFacts(left,right,cfg){
  const facts=[];
  for(const a of left)for(const b of right){
    const u=a.stats,v=b.stats,reasons=[],warnings=[],stratum_mismatches=['language','grade','period'].filter(k=>a[k]!==b[k]);
    if(stratum_mismatches.length)reasons.push('stratum');
    if(JSON.stringify(a.signature)!==JSON.stringify(b.signature)||!a.signature.every(s=>s[3]))reasons.push('incompatible_forms');
    if(!u.n||!v.n)reasons.push('empty');
    for(const z of [u,v]){
      if(z.expected===null){warnings.push('unknown_roster');if(z.observed_coverage_pct===null||z.observed_coverage_pct.cmp(Q(cfg.min_coverage_pct))<0)reasons.push('observed_coverage');}
      else if(z.coverage_pct===null||z.coverage_pct.cmp(Q(cfg.min_coverage_pct))<0)reasons.push('low_coverage');
      if(z.n<cfg.min_n)warnings.push('small_sample');
    }
    facts.push({a:a.class_id,b:b.class_id,a_stats:u,b_stats:v,baseline_gap_pp:null,reasons:unique(reasons),warnings:unique(warnings),stratum_mismatches});
  }
  return facts;
}
export function computeDistances(facts){return facts.map(e=>({...e,baseline_gap_pp:e.a_stats.n&&e.b_stats.n?e.a_stats.pre_pct.sub(e.b_stats.pre_pct).abs():null}));}
export function applyCaliper(facts,caliper){
  return facts.map(e=>{const reasons=unique([...e.reasons,...(e.baseline_gap_pp!==null&&e.baseline_gap_pp.cmp(Q(caliper))>0?['baseline_gap']:[])]);return {...e,reasons,eligible:!reasons.length};});
}
function aggregate(pairs){
  const w=pairs.reduce((s,p)=>s+p.weight,0);
  const weighted=(side,k)=>w?pairs.reduce((a,p)=>a.add(p[side+'_stats'][k].mulInt(p.weight)),Q(0)).divInt(w):null;
  const ea=weighted('a','gain_pp'),eb=weighted('b','gain_pp');
  return {pair_count:pairs.length,distance_sum_pp:pairs.length?pairs.reduce((a,p)=>a.add(p.gap_pp),Q(0)):null,
    n_a:pairs.reduce((s,p)=>s+p.a_stats.n,0),n_b:pairs.reduce((s,p)=>s+p.b_stats.n,0),weight_sum:w,a_gain_pp:ea,b_gain_pp:eb,
    a_pre_pct:weighted('a','pre_pct'),a_post_pct:weighted('a','post_pct'),b_pre_pct:weighted('b','pre_pct'),b_post_pct:weighted('b','post_pct'),contrast_pp:w?eb.sub(ea):null};
}
export function assemble(context,edges,selected,caliper){
  const {scope,cfg,classes,left,right,edition_a,edition_b,missing_editions,empty_status,excluded_classes,meta}=context;
  const evidence=new Map(edges.map(e=>[keyOf(e.a,e.b),e]));
  const chosen=new Set(selected.map(e=>keyOf(e.a,e.b))),byId=new Map(classes.map(c=>[c.class_id,c])),used=new Set(selected.flatMap(e=>[e.a,e.b]));
  const pairs=selected.map(e=>{const a=byId.get(e.a),b=byId.get(e.b),u=a.stats,v=b.stats;return {a:e.a,b:e.b,language:a.language,a_stats:u,b_stats:v,gap_pp:e.gap,contrast_pp:v.gain_pp.sub(u.gain_pp),weight:Math.min(u.n,v.n),actual_hours_a:a.actual_hours,actual_hours_b:b.actual_hours,warnings:evidence.get(keyOf(e.a,e.b)).warnings};});
  const unmatched=sortedIds(classes.map(c=>c.class_id).filter(c=>!used.has(c)));
  const unmatched_details=unmatched.map(class_id=>{
    const adjacent=edges.filter(e=>e.a===class_id||e.b===class_id);
    return {class_id,reason:!adjacent.length?'no_opposite_class':adjacent.some(e=>e.eligible)?'not_in_optimal_matching':'no_eligible_edge',reasons:unique(adjacent.flatMap(e=>e.reasons)),warnings:unique(adjacent.flatMap(e=>e.warnings))};
  });
  const result={comparison_version:'4.0',dataset_id:meta.dataset_id,metadata:meta,scope,settings:{...cfg,caliper_pp:caliper},edition_a,edition_b,
    status:empty_status??(pairs.length?'ok':'no_matches'),missing_editions,classes:classes.map(({signature,...c})=>c),pairs,
    eligible_edges:edges.map(e=>({...e,status:chosen.has(keyOf(e.a,e.b))?'selected':e.eligible?'eligible_not_selected':'incompatible'})),
    unmatched,unmatched_details,excluded_classes,...aggregate(pairs),by_language:dict(['ru','kk'].map(l=>[l,aggregate(pairs.filter(p=>p.language===l))])),
    interpretation:'observational; not causal',limitations:[...limitations,...(meta.source_kind==='synthetic'?['synthetic_data']:[])]};
  return result;
}
function validateCaliper(c){if(!Number.isSafeInteger(c)||c<0||c>100)fail('INVALID_SETTINGS','caliper_pp','expected integer 0–100');return c;}
export function prepareComparisonIndexed(idx,options={}){
  const o=plain(options,['edition_a','edition_b','filters','settings'],'options'),edition_a=Object.hasOwn(o,'edition_a')?o.edition_a:'A',edition_b=Object.hasOwn(o,'edition_b')?o.edition_b:'B';
  const known=new Set(idx.d.editions.map(e=>e.edition_id));
  for(const [k,v] of [['edition_a',edition_a],['edition_b',edition_b]]){if(typeof v!=='string')fail('INVALID_COMPARISON',k,'expected string');if(!known.has(v))fail('UNKNOWN_EDITION',k,JSON.stringify(v));}
  if(edition_a===edition_b)fail('SAME_EDITION','editions','select distinct editions');
  const filters=Object.hasOwn(o,'filters')?o.filters:{};
  if(filters&&Object.hasOwn(filters,'edition_ids'))fail('INVALID_COMPARISON','filters.edition_ids','comparison editions are selected independently');
  const scope=resolveScope(idx,filters);scope.filters={...scope.filters,goal_codes:scope.goal_codes};const cfg=effectiveSettings(idx.d.settings,Object.hasOwn(o,'settings')?o.settings:{});
  const local={...idx,d:{...idx.d,settings:cfg}};
  const ids=scope.class_ids.filter(c=>[edition_a,edition_b].includes(idx.classes.get(c).edition_id));
  if(ids.length>MAX_CLASSES)fail('LIMIT_EXCEEDED','classes','maximum 100 classes');
  const classes=collectClasses(local,ids,scope.goal_codes),left=classes.filter(c=>c.edition_id===edition_a),right=classes.filter(c=>c.edition_id===edition_b);
  const missing_editions=[edition_a,edition_b].filter(e=>!idx.d.classes.some(c=>c.edition_id===e));
  const empty_status=scope.state??(missing_editions.length?'edition_without_classes':!left.length||!right.length?'empty_scope':null);
  const excluded_classes=sortedIds(idx.classes.keys()).filter(c=>!ids.includes(c)).map(class_id=>({class_id,edition_id:idx.classes.get(class_id).edition_id,reason:!scope.class_ids.includes(class_id)?'outside_scope':'not_selected_edition'}));
  const ctx={scope,cfg,classes,left,right,edition_a,edition_b,missing_editions,empty_status,excluded_classes,meta:metadata(idx.d)};
  const facts=empty_status?[]:computeDistances(candidateFacts(left,right,cfg));
  function compare(caliper=cfg.caliper_pp){
    validateCaliper(caliper);
    const edges=applyCaliper(facts,caliper);
    const selected=solveMatching(left.map(c=>c.class_id),right.map(c=>c.class_id),edges.filter(e=>e.eligible).map(e=>({a:e.a,b:e.b,gap:e.baseline_gap_pp})));
    return assemble(ctx,edges,selected,caliper);
  }
  return Object.freeze({buildCandidates:(c=cfg.caliper_pp)=>toWire(applyCaliper(facts,validateCaliper(c))),compare:(c=cfg.caliper_pp)=>toWire(compare(c)),
    sensitivity:(calipers)=>toWire(sensitivity(compare,calipers,cfg.caliper_pp))});
}
function sensitivity(compare,calipers,base){
  if(!Array.isArray(calipers)||!calipers.length||calipers.length>21||Reflect.ownKeys(calipers).length!==calipers.length+1)fail('INVALID_SETTINGS','calipers','expected 1–21 integer thresholds');
  const values=[];for(let i=0;i<calipers.length;i++){const d=Object.getOwnPropertyDescriptor(calipers,String(i));if(!d||!d.enumerable||!Object.hasOwn(d,'value'))fail('INVALID_SETTINGS','calipers','expected dense data array');values.push(validateCaliper(d.value));}
  const thresholds=[...new Set(values)].sort((a,b)=>a-b);
  const baseline=compare(base),sign=x=>x===null?null:x.cmp(Q(0)),pairs=r=>new Map(r.pairs.map(p=>[keyOf(p.a,p.b),[p.a,p.b]]));
  const delta=(a,b)=>a===null||b===null?null:a.sub(b);
  return {baseline_caliper_pp:base,baseline,points:thresholds.map(c=>{
    const r=compare(c),p=pairs(r),q=pairs(baseline);
    return {caliper_pp:c,status:r.status,pair_count:r.pair_count,pair_count_change:r.pair_count-baseline.pair_count,new_pairs:[...p].filter(([k])=>!q.has(k)).map(([,v])=>v),lost_pairs:[...q].filter(([k])=>!p.has(k)).map(([,v])=>v),
      distance_sum_pp:r.distance_sum_pp,distance_change_pp:delta(r.distance_sum_pp,baseline.distance_sum_pp),a_gain_pp:r.a_gain_pp,b_gain_pp:r.b_gain_pp,contrast_pp:r.contrast_pp,
      a_gain_change_pp:delta(r.a_gain_pp,baseline.a_gain_pp),b_gain_change_pp:delta(r.b_gain_pp,baseline.b_gain_pp),contrast_change_pp:delta(r.contrast_pp,baseline.contrast_pp),sign:sign(r.contrast_pp),sign_changed:r.contrast_pp!==null&&baseline.contrast_pp!==null&&sign(r.contrast_pp)!==sign(baseline.contrast_pp),
      lost_languages:['ru','kk'].filter(l=>baseline.by_language[l].pair_count&&!r.by_language[l].pair_count),comparison_impossible:r.status!=='ok'};
  })};
}
