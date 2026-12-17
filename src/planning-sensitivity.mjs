import {MAX_SCENARIOS,planningSettings} from './planning-rules.mjs';
import {ScopeError} from './errors.mjs';
import {keyOf} from './normalization.mjs';
/** Each scenario is independent relative to prepared base settings, never cumulative. */
export function analyzeSensitivity(base,baselineFn,run,scenarios){
  if(!Array.isArray(scenarios)||scenarios.length<1||scenarios.length>MAX_SCENARIOS||Reflect.ownKeys(scenarios).length!==scenarios.length+1)throw new ScopeError('INVALID_SETTINGS','scenarios','expected dense array of 1–21 overrides');
  const settings=[];
  for(let i=0;i<scenarios.length;i++){
    const d=Object.getOwnPropertyDescriptor(scenarios,String(i));
    if(!d||!d.enumerable||!Object.hasOwn(d,'value'))throw new ScopeError('INVALID_SETTINGS','scenarios','expected data elements');
    settings.push(planningSettings(base,d.value));
  }
  const baseline=baselineFn(),keys=ps=>new Map(ps.map(p=>[keyOf(...p),p])),pairs=r=>keys(r.initial_eligible_pairs);
  const count=r=>{const m=new Map();for(const p of r.moves){const k=keyOf(p.donor,p.recipient);const q=m.get(k)??{donor:p.donor,recipient:p.recipient,count:0};q.count++;m.set(k,q);}return m;};
  const old=pairs(baseline),oldMoves=count(baseline);
  const first=r=>r.moves[0]??null;
  return {baseline,scenarios:settings.map(s=>{
    const result=run(s),now=pairs(result),nm=count(result),changes=[];
    for(const k of new Set([...oldMoves.keys(),...nm.keys()])){
      const a=oldMoves.get(k),b=nm.get(k),delta=(b?.count??0)-(a?.count??0);
      if(delta)changes.push({donor:(a??b).donor,recipient:(a??b).recipient,delta});
    }
    const compact={status:result.status,reason:result.reason,stop_reason:result.stop_reason,after:result.after,total_after:result.total_after,initial_candidates:result.initial_candidates,final_candidates:result.final_candidates,
      moves:result.moves.map(p=>({donor:p.donor,recipient:p.recipient,hours:p.hours,recipient_priority:p.recipient_priority,donor_risk:p.donor_risk}))};
    return {settings:s,result:compact,new_eligible_pairs:[...now].filter(([k])=>!old.has(k)).map(([,p])=>p),lost_eligible_pairs:[...old].filter(([k])=>!now.has(k)).map(([,p])=>p),
      recommended_pair_count_changes:changes,move_count_change:result.moves.length-baseline.moves.length,
      first_donor_changed:(first(result)?.donor??null)!==(first(baseline)?.donor??null),
      first_recipient_changed:(first(result)?.recipient??null)!==(first(baseline)?.recipient??null),reason:result.reason,stop_reason:result.stop_reason};
  })};
}
