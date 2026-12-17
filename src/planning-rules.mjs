import {Q} from './statistics.mjs';
import {compareIds,dict} from './normalization.mjs';
import {NeoMethodError,ScopeError} from './errors.mjs';

export const AUTO_CAP=1000;
export const DRAFT_EVENT_CAP=2000;
export const MAX_SCENARIOS=21;
const allowedSettings=['theta_pct','target_mastery_pct','donor_margin_pp','min_n','min_coverage_pct','max_transfers'];
export function plainRecord(input,keys,field='options',code='INVALID_PLANNING'){
  if(input===null||typeof input!=='object'||Array.isArray(input)||![null,Object.prototype].includes(Object.getPrototypeOf(input)))throw new ScopeError(code,field,'expected plain object');
  const out=Object.create(null);
  for(const k of Reflect.ownKeys(input)){
    const d=Object.getOwnPropertyDescriptor(input,k);
    if(!keys.includes(k)||!d.enumerable||!Object.hasOwn(d,'value'))throw new ScopeError(code,field,'unexpected or non-data property '+String(k));
    out[k]=d.value;
  }
  return out;
}
export function planningSettings(base,overrides={}){
  const o=plainRecord(overrides,allowedSettings,'settings','INVALID_SETTINGS');
  for(const [k,v] of Object.entries(o)){
    if(!Number.isSafeInteger(v)||v<(k==='min_n'?1:0)||(!['min_n','max_transfers'].includes(k)&&v>100))throw new ScopeError('INVALID_SETTINGS',k,'invalid integer override');
  }
  return Object.freeze({...base,...o});
}
export function reliability(s,cfg){
  const reasons=[];
  if(s.n===0||s.mastery_pct===null)reasons.push('no_diagnostics');
  if(s.n<cfg.min_n)reasons.push('small_sample');
  if(s.expected===null)reasons.push('unknown_expected');
  else if(s.coverage_pct===null)reasons.push('coverage_undefined');
  else if(s.coverage_pct.cmp(Q(cfg.min_coverage_pct))<0)reasons.push('low_coverage');
  return reasons;
}
export function initialState(ctx){return {hours:{...ctx.before},added:dict(ctx.goals.map(g=>[g,0])),removed:dict(ctx.goals.map(g=>[g,0]))};}
export function checkPlan(ctx,state){
  const {hours,added,removed}=state;
  let sum=0n, additions=0n, removals=0n;
  for(const g of ctx.goals){
    const h=hours[g],b=ctx.bounds[g];
    if(!Number.isSafeInteger(h)||h<b.min_hours||h>b.max_hours||((b.locked||!ctx.movable.has(g))&&h!==ctx.before[g])||
      !Number.isSafeInteger(added[g])||!Number.isSafeInteger(removed[g])||added[g]<0||removed[g]<0||
      BigInt(h)!==BigInt(ctx.before[g])+BigInt(added[g])-BigInt(removed[g]))throw new NeoMethodError('INVARIANT_VIOLATION',g,'plan bounds, lock or accounting');
    sum+=BigInt(h);additions+=BigInt(added[g]);removals+=BigInt(removed[g]);
  }
  if(sum!==BigInt(ctx.cfg.repeat_budget)||additions!==removals)throw new NeoMethodError('INVARIANT_VIOLATION','budget','budget changed');
}
export function transfer(ctx,state,donor,recipient){
  if(donor===recipient||!Object.hasOwn(state.hours,donor)||!Object.hasOwn(state.hours,recipient))throw new NeoMethodError('INVARIANT_VIOLATION','transfer','different known goals required');
  const next={hours:{...state.hours},added:{...state.added},removed:{...state.removed}};
  next.hours[donor]--;next.hours[recipient]++;
  next.removed[donor]++;next.added[recipient]++;
  checkPlan(ctx,next);return next;
}
/** Compute all role-specific constraints at this step, exact rational ranking. */
export function candidates(ctx,state){
  const cfg=ctx.cfg,T=Q(cfg.target_mastery_pct),threshold=T.add(Q(cfg.donor_margin_pp));
  return ctx.goals.map(g=>{
    const fact=ctx.facts[g],M=fact.pooled.mastery_pct,b=ctx.bounds[g],h=state.hours[g];
    const common=[...new Set(fact.per_class.flatMap(x=>x.reliability_reasons))];
    if(b.locked)common.push('locked');
    if(!ctx.movable.has(g))common.push('outside_movable_scope');
    const rec=[...common],don=[...common];
    if(h>=b.max_hours)rec.push('at_maximum');
    if(h<=b.min_hours)don.push('at_minimum');
    if(M!==null&&M.cmp(T)>=0)rec.push('target_met');
    if(M!==null&&M.cmp(threshold)<0)don.push('below_donor_threshold');
    if(fact.per_class.some(x=>x.stats.mastery_pct===null||x.stats.mastery_pct.cmp(T)<0))don.push('class_below_target_or_missing');
    // Scores are explanatory for all observed goals; null priority unless deficit > 0.
    const priority=M!==null&&M.cmp(T)<0?T.sub(M).divInt(1+state.added[g]):null;
    const risk=M===null?null:Q(100).sub(M).mulInt(1+state.removed[g]);
    return {goal_code:g,current_hours:h,added_hours:state.added[g],removed_hours:state.removed[g],
      priority,risk,recipient_eligible:rec.length===0&&priority!==null,donor_eligible:don.length===0&&M!==null,
      recipient_reasons:rec,donor_reasons:don};
  });
}
export function ranks(cs){
  const recipients=cs.filter(c=>c.recipient_eligible).sort((a,b)=>b.priority.cmp(a.priority)||compareIds(a.goal_code,b.goal_code));
  const donors=cs.filter(c=>c.donor_eligible).sort((a,b)=>a.risk.cmp(b.risk)||compareIds(a.goal_code,b.goal_code));
  return {recipients,donors};
}
export function stopReason(ctx,rank,count){
  if(count>=ctx.cfg.max_transfers)return 'transfer_limit_reached';
  if(!rank.recipients.length&&!rank.donors.length)return 'no_eligible_transfer';
  if(!rank.recipients.length)return 'no_eligible_recipient';
  if(!rank.donors.length)return 'no_eligible_donor';
  if(count>=AUTO_CAP)return 'technical_limit_reached';
  return null;
}
