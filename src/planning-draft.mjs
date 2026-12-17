import {ScopeError} from './errors.mjs';
import {toWire} from './statistics.mjs';
import {plainRecord,initialState,transfer,checkPlan,candidates,ranks,DRAFT_EVENT_CAP,AUTO_CAP} from './planning-rules.mjs';
import {snapshotBase,moveEvidence} from './planning-explanations.mjs';
/** Pure transactional draft handles: all edits return a new handle, previous handles survive unchanged. */
export function createDraft(ctx,autoMoves=[]){
  function replay(operations){
    let state=initialState(ctx);
    for(const p of operations)state=transfer(ctx,state,p.donor,p.recipient);
    checkPlan(ctx,state);return state;
  }
  function make(operations,events){
    const state=replay(operations);
    const snap=(accepted=false)=>toWire({...snapshotBase(ctx),status:'ok',plan_state:accepted?'accepted':'draft',
      after:state.hours,total_after:ctx.cfg.repeat_budget,accepted_plan:accepted?{...state.hours}:null,
      acceptance_scope:accepted?ctx.mode==='template'?'template_only':'class_only':null,
      moves:operations,history:accepted?[...events,{type:'accept',scope_mode:ctx.mode}]:events,candidates:candidates(ctx,state),
      implemented:false});
    function preview(input){
      const o=plainRecord(input,['donor','recipient','hours','justification'],'transfer','INVALID_TRANSFER');
      const {donor,recipient}=o,hours=Object.hasOwn(o,'hours')?o.hours:1,note=Object.hasOwn(o,'justification')?o.justification:'';
      if(typeof donor!=='string'||typeof recipient!=='string'||!ctx.goals.includes(donor)||!ctx.goals.includes(recipient))throw new ScopeError('UNKNOWN_ID','transfer','unknown goal code');
      if(typeof note!=='string'||note.length>2000)throw new ScopeError('INVALID_TRANSFER','justification','expected string of at most 2000 characters');
      const cs=candidates(ctx,state),a=cs.find(c=>c.goal_code===donor),b=cs.find(c=>c.goal_code===recipient);
      const hard=[];
      if(donor===recipient)hard.push('same_goal');
      if(hours!==1)hard.push('one_hour_required');
      if(ctx.bounds[donor].locked||ctx.bounds[recipient].locked)hard.push('locked');
      if(!ctx.movable.has(donor)||!ctx.movable.has(recipient))hard.push('outside_movable_scope');
      if(state.hours[donor]<=ctx.bounds[donor].min_hours)hard.push('at_minimum');
      if(state.hours[recipient]>=ctx.bounds[recipient].max_hours)hard.push('at_maximum');
      if(operations.length>=AUTO_CAP||events.length>=DRAFT_EVENT_CAP)hard.push('technical_limit_reached');
      const ranked=ranks(cs),warnings=[];
      for(const r of a.donor_reasons)warnings.push({role:'donor',reason:r});
      for(const r of b.recipient_reasons)warnings.push({role:'recipient',reason:r});
      if(ranked.donors[0]?.goal_code!==donor||ranked.recipients[0]?.goal_code!==recipient)warnings.push({role:'transfer',reason:'not_top_automatic_pair'});
      if(operations.length>=ctx.cfg.max_transfers)warnings.push({role:'transfer',reason:'auto_limit_reached_manual_allowed'});
      const needsNote=warnings.length>0&&!note.trim();
      const next=hard.length?null:transfer(ctx,state,donor,recipient);
      return {valid:hard.length===0,can_commit:hard.length===0&&!needsNote,hard_reasons:hard,warnings,requires_justification:warnings.length>0,
        missing_justification:needsNote,operation:next===null?null:moveEvidence(ctx,cs,state,next,donor,recipient,'manual',operations.length+1,note.trim()||null,warnings),
        projected_plan:next===null?null:next.hours};
    }
    const withEvent=(ops,event)=>{
      if(events.length>=DRAFT_EVENT_CAP)throw new ScopeError('LIMIT_EXCEEDED','history','start a new draft');
      return make(ops,[...events,event]);
    };
    return Object.freeze({
      snapshot:()=>snap(),
      preview:input=>toWire(preview(input)),
      move:input=>{const p=preview(input);if(!p.can_commit)throw new ScopeError('INVALID_TRANSFER','transfer',p.hard_reasons.join(',')||'justification_required');return withEvent([...operations,p.operation],{type:'move',operation:p.operation});},
      undo:()=>operations.length?withEvent(operations.slice(0,-1),{type:'undo',operation:operations.at(-1)}):make(operations,events),
      reset:()=>operations.length?withEvent([],{type:'reset',removed_operations:operations.length}):make(operations,events),
      accept:()=>snap(true)
    });
  }
  return make(autoMoves,autoMoves.map(operation=>({type:'automatic_move',operation})));
}
