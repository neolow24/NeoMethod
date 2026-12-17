import {average,mastered,percent,summarize} from './statistics.mjs';
import {dict} from './normalization.mjs';
import {goalQuality} from './goal-analytics.mjs';
/** Aggregate fixed selected goals with equal weight, then equal weight over complete students. */
export function groupAnalytics(idx,classIds,goals,state,roster){
  const cfg=idx.d.settings, theta=cfg.theta_pct;
  const cs=classIds.map(c=>idx.classes.get(c));
  const expected=cs.some(c=>c.expected_students===null)?null:cs.reduce((n,c)=>n+c.expected_students,0);
  const byGoal=new Map(goals.map(g=>[g,[]])), complete=[];
  let allK=0, totalN=0, totalK=0, diagnosed=0;
  for(const sid of roster){
    const r=idx.byStudent.get(sid), obs=[];
    for(const g of goals){
      const pair=r?.get(g);
      if(pair){
        byGoal.get(g).push(pair);obs.push(pair);totalN++;
        if(mastered(pair.post,theta))totalK++;
      }
    }
    if(obs.length)diagnosed++;
    if(goals.length&&obs.length===goals.length){
      complete.push({pre:average(obs.map(x=>x.pre)),post:average(obs.map(x=>x.post))});
      if(obs.every(x=>mastered(x.post,theta)))allK++;
    }
  }
  const perGoal=dict(goals.map(g=>[g,summarize(byGoal.get(g),expected,roster.length,theta,state)]));
  const overall=summarize(complete,expected,roster.length,theta,state??(totalN&&!complete.length?'no_complete_cases':null));
  Object.assign(overall,{all_goals_mastered_n:allK,all_goals_mastered_pct:percent(allK,complete.length),student_goal_mastery_pct:percent(totalK,totalN),student_goal_n:totalN,student_goal_mastered_n:totalK});
  return {status:state??(!totalN?'no_diagnostics':!complete.length?'no_complete_cases':'ok'),
    unique_students:roster.length,diagnosed_students:diagnosed,complete_case_students:complete.length,class_count:cs.length,edition_count:new Set(cs.map(c=>c.edition_id)).size,goal_count:goals.length,
    goals:perGoal,overall,...goalQuality(perGoal,cfg)};
}
