import {Q} from './statistics.mjs';
/** Structured facts only; never predicts attainment or claims implementation. */
export function moveEvidence(ctx,cs,state,next,donor,recipient,kind,sequence,justification=null,warnings=[]){
  const a=cs.find(c=>c.goal_code===donor),b=cs.find(c=>c.goal_code===recipient);
  const detail=c=>({...ctx.facts[c.goal_code],...ctx.bounds[c.goal_code],...c,original_hours:ctx.before[c.goal_code],
    hours_before:state.hours[c.goal_code],hours_after:next.hours[c.goal_code]});
  return {sequence,kind,donor,recipient,hours:1,donor_mastery_pct:ctx.facts[donor].pooled.mastery_pct,
    recipient_mastery_pct:ctx.facts[recipient].pooled.mastery_pct,donor_detail:detail(a),recipient_detail:detail(b),
    target_mastery_pct:ctx.cfg.target_mastery_pct,donor_margin_pp:ctx.cfg.donor_margin_pp,donor_threshold_pct:ctx.cfg.target_mastery_pct+ctx.cfg.donor_margin_pp,
    recipient_priority:b.priority,donor_risk:a.risk,
    before:{...state.hours},after:{...next.hours},total_before:ctx.cfg.repeat_budget,total_after:ctx.cfg.repeat_budget,
    reasons:kind==='automatic'?['highest_eligible_priority','lowest_eligible_risk','lexical_tie_break','budget_and_bounds_preserved']:['manual_methodologist_choice','budget_and_bounds_preserved'],
    warnings,justification};
}
export function snapshotBase(ctx){
  return {planning_version:'5.0',dataset_id:ctx.meta.dataset_id,metadata:ctx.meta,
    scope:{class_ids:ctx.classIds,mode:ctx.mode,goal_codes:ctx.goals,movable_goal_codes:ctx.goals.filter(g=>ctx.movable.has(g)),excluded_goal_codes:ctx.goals.filter(g=>!ctx.movable.has(g))},
    settings:ctx.cfg,budget_unit:'academic_hour_per_class',status:ctx.status,reason:ctx.status==='incompatible_template'?'analyze_classes_separately':ctx.status==='ready'?null:ctx.status,
    incompatible_fields:ctx.incompatibilities,original_plan:ctx.originalRows,actual_hours:ctx.actualHours,
    plan_state:ctx.status==='ready'?'original':'not_available',accepted_plan:null,acceptance_scope:null,implemented:false,
    before:ctx.before,bounds:ctx.bounds,total_before:ctx.before===null?null:ctx.cfg.repeat_budget,
    interpretation:'recommendation_only_not_a_prediction',limitations:['heuristic_not_globally_optimized','no_predicted_learning_gain','requires_methodologist_acceptance','historical_hours_unchanged','new_diagnostics_needed_after_teaching',...(ctx.meta.source_kind==='synthetic'?['synthetic_data']:[])]};
}
export function goalFacts(goal,pooled,perClass,cfg){
  const M=pooled.mastery_pct,T=Q(cfg.target_mastery_pct);
  return {goal_code:goal.goal_code,label_ru:goal.label_ru,label_kk:goal.label_kk,pooled,per_class:perClass,
    deficit_pp:M===null?null:M.cmp(T)<0?T.sub(M):Q(0),reliable:perClass.every(c=>c.reliability_reasons.length===0)};
}
