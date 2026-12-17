import {normalizeDataset,keyOf,sortedIds} from './normalization.mjs';
import {validateStructure} from './schema-validation.mjs';
import {validateSettings} from './settings.mjs';
import {requireData,fail} from './errors.mjs';
const MAX=BigInt(Number.MAX_SAFE_INTEGER);
const total = (rows,field)=>rows.reduce((a,r)=>a+BigInt(r[field]),0n);
const path=(table,...ids)=>(table.startsWith('$')?table:'$.'+table)+'['+ids.map(x=>JSON.stringify(x)).join(',')+']';
function unique(rows,table,fields) {
  const out=new Map();
  for(const r of rows){
    const ids=fields.map(f=>r[f]), k=ids.length===1?ids[0]:keyOf(...ids);
    requireData(!out.has(k),path(table,...ids),'duplicate key '+fields.join(','));
    out.set(k,r);
  }
  return out;
}
function fk(m,k,p) { requireData(m.has(k),p,'unknown referenced identifier '+JSON.stringify(k));return m.get(k); }
function push(m,k,x){if(!m.has(k))m.set(k,[]);m.get(k).push(x);}
function equal(a,b){return JSON.stringify(a)===JSON.stringify(b);}
/** Full relational validation, indexed passes. Accept an empty class roster with a nonempty goal catalog. */
export function validateSemantics(d) {
  const sources=unique(d.sources,'sources',['source_id']), goals=unique(d.goals,'goals',['goal_code']);
  const editions=unique(d.editions,'editions',['edition_id']), classes=unique(d.classes,'classes',['class_id']);
  const students=unique(d.students,'students',['student_id']), forms=unique(d.forms,'forms',['form_id']);
  const items=unique(d.items,'items',['item_id']), results=unique(d.item_results,'item_results',['student_id','item_id']);
  const diagnoses=unique(d.diagnoses,'diagnoses',['student_id','goal_code']);
  const hours=unique(d.teaching_hours,'teaching_hours',['class_id','goal_code']);
  const plans=unique(d.review_plan,'review_plan',['class_id','goal_code']);
  requireData(goals.size>0,'$.goals','at least one catalog goal required');
  for(const g of goals.keys()) requireData(['5.1.2.14','5.1.2.15','5.1.2.16','5.1.2.17','5.1.2.18'].includes(g),path('goals',g)+'.goal_code','invalid canonical goal code');
  validateSettings(d.settings);
  requireData(d.classes.reduce((a,c)=>a+BigInt(c.expected_students??0),0n)<=MAX,'$.classes.expected_students','aggregate exceeds safe integer');
  requireData(total(d.teaching_hours,'actual_hours')<=MAX,'$.teaching_hours.actual_hours','aggregate exceeds safe integer');
  for(const g of goals.values()) fk(sources,g.source_id,path('goals',g.goal_code)+'.source_id');
  const byForm=new Map(), partsByItem=new Map();
  for(const i of items.values()){
    const p=path('items',i.item_id);
    fk(forms,i.form_id,p+'.form_id');fk(goals,i.goal_code,p+'.goal_code');
    const ps=unique(i.parts,p+'.parts',['part_id']);partsByItem.set(i.item_id,ps);
    requireData(total(i.parts,'points')===BigInt(i.max_score),p+'.max_score','sum of part points differs');
    push(byForm,keyOf(i.form_id,i.goal_code),i);
  }
  const signatures=new Map(), maxima=new Map();
  for(const f of forms.values()){
    const rows=[];
    for(const g of sortedIds(goals.keys())){
      const k=keyOf(f.form_id,g), a=byForm.get(k)??[];
      a.sort((x,y)=>x.slot-y.slot);
      requireData(equal(a.map(i=>i.slot),[1,2,3,4,5]),path('forms',f.form_id,g)+'.slots','required slots 1–5 exactly once');
      const max=total(a,'max_score');
      requireData(max<=MAX,path('forms',f.form_id,g)+'.max_score','goal maximum exceeds safe integer');
      maxima.set(k,max);
      rows.push([g,a.map(i=>[i.slot,i.max_score,i.parts.map(p=>[p.kind,p.points])])]);
    }
    signatures.set(f.form_id,JSON.stringify([f.family,f.blueprint_id,f.version,f.grade,f.declared_parallel,rows]));
  }
  for(const c of classes.values()){
    const p=path('classes',c.class_id);
    fk(editions,c.edition_id,p+'.edition_id');
    for(const phase of ['pre','post']){
      const k=phase+'_form_id',f=fk(forms,c[k],p+'.'+k);
      requireData(f.phase===phase && f.language===c.language && f.grade===c.grade,p+'.'+k,'form phase/language/grade mismatch');
    }
    requireData(forms.get(c.pre_form_id).declared_parallel && signatures.get(c.pre_form_id)===signatures.get(c.post_form_id),p+'.post_form_id','incompatible paired forms');
  }
  const counts=new Map();
  for(const s of students.values()){
    fk(classes,s.class_id,path('students',s.student_id)+'.class_id');
    counts.set(s.class_id,(counts.get(s.class_id)??0)+1);
  }
  for(const c of classes.values()) requireData(c.expected_students===null || (counts.get(c.class_id)??0)<=c.expected_students,path('classes',c.class_id)+'.expected_students','roster exceeds expected');
  // Each student/item unique; assigned form validated. Slot catalog is complete, hence
  // exactly 5 distinct assigned results is equivalent to the complete form-goal set.
  const phases=new Map();
  for(const r of results.values()){
    const p=path('item_results',r.student_id,r.item_id);
    const s=fk(students,r.student_id,p+'.student_id'), i=fk(items,r.item_id,p+'.item_id');
    const c=classes.get(s.class_id), f=forms.get(i.form_id);
    requireData(c[f.phase+'_form_id']===i.form_id,p+'.item_id','result does not belong to assigned phase/form');
    const ats=unique(r.attempts,p+'.attempts',['part_id']), parts=partsByItem.get(i.item_id);
    requireData(ats.size===parts.size,p+'.attempts','part IDs differ from rubric');
    for(const a of ats.values()){
      const q=fk(parts,a.part_id,p+'.attempts.part_id');
      requireData(a.points===(a.answer===q.answer?q.points:0),p+'.attempts['+JSON.stringify(a.part_id)+'].points','rubric score mismatch');
    }
    requireData(total(r.attempts,'points')===BigInt(r.score) && r.score<=i.max_score,p+'.score','item score/max mismatch');
    const k=keyOf(r.student_id,i.goal_code,f.phase);
    const a=phases.get(k)??{n:0,score:0n};
    a.n++;a.score+=BigInt(r.score);phases.set(k,a);
  }
  for(const r of diagnoses.values()){
    fk(students,r.student_id,path("diagnoses",r.student_id,r.goal_code)+".student_id");
    fk(goals,r.goal_code,path("diagnoses",r.student_id,r.goal_code)+".goal_code");
  }
  let nPairs=0;
  for(const s of students.values()){
    const c=classes.get(s.class_id);
    for(const g of goals.keys()){
      const p=path('diagnoses',s.student_id,g), a=phases.get(keyOf(s.student_id,g,'pre')),b=phases.get(keyOf(s.student_id,g,'post'));
      for(const [phase,v] of [['pre',a],['post',b]]) requireData(!v || v.n===5,p+'.'+phase,'partial observed diagnostic phase');
      const pair=diagnoses.get(keyOf(s.student_id,g));
      if(a&&b){
        nPairs++;requireData(!!pair,p,'missing aggregate pair');
        requireData(BigInt(pair.pre_score)===a.score,p+'.pre_score','aggregate mismatch');
        requireData(BigInt(pair.post_score)===b.score,p+'.post_score','aggregate mismatch');
        requireData(BigInt(pair.max_score)===maxima.get(keyOf(c.pre_form_id,g)),p+'.max_score','aggregate maximum mismatch');
      }else requireData(!pair,p,'pair supplied without both complete phases');
    }
  }
  requireData(nPairs===diagnoses.size,'$.diagnoses','foreign student/goal or orphan aggregate');
  for(const [table,map] of [['teaching_hours',hours],['review_plan',plans]]){
    for(const r of map.values()){
      fk(classes,r.class_id,path(table,r.class_id,r.goal_code)+'.class_id');
      fk(goals,r.goal_code,path(table,r.class_id,r.goal_code)+'.goal_code');
    }
    for(const c of classes.keys())for(const g of goals.keys())requireData(map.has(keyOf(c,g)),path(table,c,g),'missing class-goal row');
  }
  for(const c of classes.values()){
    const pp=[];
    for(const g of goals.keys()){
      const r=plans.get(keyOf(c.class_id,g));pp.push(r);
      requireData(r.min_hours<=r.before_hours && r.before_hours<=r.max_hours,path('review_plan',c.class_id,g)+'.before_hours','outside min/max bounds');
    }
    requireData(total(pp,'before_hours')===BigInt(d.settings.repeat_budget),path('review_plan',c.class_id)+'.before_hours','plan budget mismatch');
  }
}
/** Return a detached, deeply frozen, structurally and semantically valid dataset or throw DataValidationError. */
export function validateDataset(input){
  const d=normalizeDataset(input);validateStructure(d);validateSemantics(d);return d;
}
