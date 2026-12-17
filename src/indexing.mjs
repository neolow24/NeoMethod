import {compareIds} from './normalization.mjs';
import {normalizeScore} from './statistics.mjs';
const add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v);};
/** Internal only; caller supplies a fully validated, detached dataset. */
export function buildIndex(d){
  const classes=new Map(d.classes.map(r=>[r.class_id,r])), goals=new Map(d.goals.map(r=>[r.goal_code,r]));
  const students=new Map(d.students.map(r=>[r.student_id,r])), studentsByClass=new Map();
  for(const s of students.values())add(studentsByClass,s.class_id,s.student_id);
  for(const xs of studentsByClass.values())xs.sort(compareIds);
  const byStudent=new Map();
  for(const r of d.diagnoses){
    if(!byStudent.has(r.student_id))byStudent.set(r.student_id,new Map());
    byStudent.get(r.student_id).set(r.goal_code,{raw:r,pre:normalizeScore(r.pre_score,r.max_score),post:normalizeScore(r.post_score,r.max_score)});
  }
  const hoursByClass=new Map();
  for(const h of d.teaching_hours){
    if(!hoursByClass.has(h.class_id))hoursByClass.set(h.class_id,new Map());
    hoursByClass.get(h.class_id).set(h.goal_code,h);
  }
  const plansByClass=new Map();
  for(const r of d.review_plan){
    if(!plansByClass.has(r.class_id))plansByClass.set(r.class_id,new Map());
    plansByClass.get(r.class_id).set(r.goal_code,r);
  }
  return {d,classes,goals,students,studentsByClass,byStudent,hoursByClass,plansByClass};
}
