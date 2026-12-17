/** Unique class-goal hours, unaffected by number of diagnostic records. */
export function teachingHours(idx,scope){
  const rows=[];
  for(const c of scope.class_ids)for(const g of scope.goal_codes)rows.push(idx.hoursByClass.get(c).get(g));
  return {actual_hours:rows,teaching_hours_total:rows.length?rows.reduce((n,r)=>n+r.actual_hours,0):null};
}
