import {resolveScope} from './filtering.mjs';
import {groupAnalytics} from './group-analytics.mjs';
import {metadata} from './comparison.mjs';
import {teachingHours} from './teaching-hours.mjs';
import {dict,sortedIds} from './normalization.mjs';
import {toWire} from './statistics.mjs';
import {ScopeError} from './errors.mjs';
import {plainRecord,planningSettings,reliability,initialState,checkPlan,transfer,candidates,ranks,stopReason,AUTO_CAP} from './planning-rules.mjs';
import {goalFacts,moveEvidence,snapshotBase} from './planning-explanations.mjs';
import {createDraft} from './planning-draft.mjs';
import {analyzeSensitivity} from './planning-sensitivity.mjs';

export function buildContext(idx,classIds,mode,movable,cfg){
  const goals=sortedIds(idx.goals.keys()),meta=metadata(idx.d);
  const originalRows=classIds.flatMap(c=>goals.map(g=>idx.plansByClass.get(c).get(g)));
  const actualHours=teachingHours(idx,{class_ids:classIds,goal_codes:goals}).actual_hours;
  const shared={classIds,mode,movable,cfg,goals,meta,originalRows,actualHours,incompatibilities:[],before:null,bounds:null,facts:null};
  if(!classIds.length)return {...shared,status:idx.classes.size?'empty_scope':'empty_dataset'};
  const first=idx.plansByClass.get(classIds[0]);
  for(const c of classIds.slice(1))for(const g of goals)for(const field of ['before_hours','min_hours','max_hours','locked']){
    const expected=first.get(g)[field],actual=idx.plansByClass.get(c).get(g)[field];
    if(expected!==actual)shared.incompatibilities.push({class_id:c,goal_code:g,field,reference_class_id:classIds[0],expected,actual});
  }
  if(shared.incompatibilities.length)return {...shared,status:'incompatible_template'};
  const before=dict(goals.map(g=>[g,first.get(g).before_hours]));
  const bounds=dict(goals.map(g=>[g,{min_hours:first.get(g).min_hours,max_hours:first.get(g).max_hours,locked:first.get(g).locked}]));
  // Only change analytical settings in temporary view; groupAnalytics is the established implementation.
  const effective={...idx,d:{...idx.d,settings:cfg}};
  const per=classIds.map(c=>[c,groupAnalytics(effective,[c],goals,null,idx.studentsByClass.get(c)??[]).goals]);
  const pooled=classIds.length===1?per[0][1]:groupAnalytics(effective,classIds,goals,null,sortedIds(classIds.flatMap(c=>idx.studentsByClass.get(c)??[]))).goals;
  const facts=dict(goals.map(g=>[g,goalFacts(idx.goals.get(g),pooled[g],per.map(([c,stats])=>({class_id:c,stats:stats[g],reliability_reasons:reliability(stats[g],cfg)})),cfg)]));
  const ctx={...shared,status:'ready',before,bounds,facts};checkPlan(ctx,initialState(ctx));return ctx;
}
export function recommend(ctx){
  const base=snapshotBase(ctx);
  if(ctx.status!=='ready')return {...base,after:null,total_after:null,moves:[],goals:[],initial_candidates:[],final_candidates:[],initial_eligible_pairs:[],stop_reason:ctx.status,accepted_plan:null,plan_state:'not_available',technical_cap:AUTO_CAP};
  let state=initialState(ctx);const initial=candidates(ctx,state);let current=initial;const moves=[];
  let reason;
  while(true){
    const ranked=ranks(current);reason=stopReason(ctx,ranked,moves.length);
    if(reason!==null)break;
    const donor=ranked.donors[0].goal_code,recipient=ranked.recipients[0].goal_code;
    const next=transfer(ctx,state,donor,recipient);
    moves.push(moveEvidence(ctx,current,state,next,donor,recipient,'automatic',moves.length+1));
    state=next;current=candidates(ctx,state);
  }
  checkPlan(ctx,state);
  if(moves.length>ctx.cfg.max_transfers||moves.length>AUTO_CAP)throw new Error('transfer limit invariant');
  const noData=ctx.goals.every(g=>ctx.facts[g].pooled.n===0);
  const {donors,recipients}=ranks(initial);
  return {...base,status:moves.length?'ok':'no_transfers',reason:moves.length?null:noData?'no_diagnostics':reason,
    after:state.hours,total_after:ctx.cfg.repeat_budget,moves,goals:ctx.goals.map(g=>ctx.facts[g]),
    initial_candidates:initial,final_candidates:current,
    initial_eligible_pairs:ctx.cfg.max_transfers===0?[]:donors.flatMap(a=>recipients.map(b=>[a.goal_code,b.goal_code])),
    stop_reason:reason,accepted_plan:null,plan_state:'proposed',technical_cap:AUTO_CAP};
}
export function preparePlanningIndexed(idx,options={}){
  const o=plainRecord(options,['class_ids','mode','movable_goal_codes','settings']);
  const filters=Object.hasOwn(o,'class_ids')?{class_ids:o.class_ids}:{};
  const classIds=resolveScope(idx,filters).class_ids;
  const selected=resolveScope(idx,Object.hasOwn(o,'movable_goal_codes')?{goal_codes:o.movable_goal_codes}:{}).goal_codes;
  const mode=Object.hasOwn(o,'mode')?o.mode:classIds.length===1?'class':'template';
  if(!['class','template'].includes(mode)||(classIds.length>0&&(mode==='class'?classIds.length!==1:classIds.length<2)))throw new ScopeError('INVALID_PLANNING','mode','class requires one class; template requires two or more');
  const movable=new Set(selected),cfg=planningSettings(idx.d.settings,Object.hasOwn(o,'settings')?o.settings:{});
  const ctx=buildContext(idx,classIds,mode,movable,cfg);
  const auto=()=>recommend(ctx);
  return Object.freeze({
    original:()=>toWire(snapshotBase(ctx)),
    candidates:()=>toWire(ctx.status==='ready'?candidates(ctx,initialState(ctx)):[]),
    recommend:()=>toWire(auto()),
    draft:(options={})=>{
      const d=plainRecord(options,['from']);
      const source=Object.hasOwn(d,'from')?d.from:'original';
      if(!['original','recommendation'].includes(source))throw new ScopeError('INVALID_PLANNING','from','expected original or recommendation');
      if(ctx.status!=='ready')throw new ScopeError('PLAN_UNAVAILABLE','scope',ctx.status);
      return createDraft(ctx,source==='recommendation'?auto().moves:[]);
    },
    sensitivity:scenarios=>toWire(analyzeSensitivity(cfg,auto,overrides=>recommend(buildContext(idx,classIds,mode,movable,overrides)),scenarios))
  });
}
