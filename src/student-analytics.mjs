import {average,mastered} from './statistics.mjs';
/** Per-roster student, never fabricate zero for a missing pair. */
export function studentAnalytics(idx,sid,goals,theta){
  const bag=idx.byStudent.get(sid);
  const pairs=[], individual=[];
  for(const g of goals){
    const r=bag?.get(g);
    if(!r)continue;
    pairs.push(r);
    individual.push({student_id:sid,goal_code:g,pre_pct:r.pre,post_pct:r.post,gain_pp:r.post.sub(r.pre),
      pre_score:r.raw.pre_score,post_score:r.raw.post_score,max_score:r.raw.max_score,
      pre_mastered:mastered(r.pre,theta),mastered:mastered(r.post,theta)});
  }
  const complete=goals.length>0&&pairs.length===goals.length;
  const pre=complete?average(pairs.map(p=>p.pre)):null,post=complete?average(pairs.map(p=>p.post)):null;
  const student={student_id:sid,class_id:idx.students.get(sid).class_id,
    status:!goals.length?'empty_scope':complete?'ok':pairs.length?'incomplete':'no_diagnostics',
    selected_goal_count:goals.length,observed_goal_count:pairs.length,
    complete_case:complete,pre_pct:pre,post_pct:post,gain_pp:complete?post.sub(pre):null,
    all_goals_mastered:complete?pairs.every(p=>mastered(p.post,theta)):null};
  return {student,individual};
}
