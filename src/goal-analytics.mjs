import {Q} from './statistics.mjs';
import {compareIds,dict} from './normalization.mjs';
/** No-data goals never get a numeric deficit or problem classification. */
export function goalQuality(stats,settings){
  const q=Q(settings.target_mastery_pct);
  const detail=dict(Object.entries(stats).map(([g,s])=>{
    const warnings=[];
    if(!s.n)warnings.push('no_diagnostics');
    if(s.n<settings.min_n)warnings.push('small_sample');
    if(s.expected===null){
      warnings.push('unknown_expected');
      if(s.observed_coverage_pct!==null&&s.observed_coverage_pct.cmp(Q(settings.min_coverage_pct))<0)warnings.push('low_observed_coverage');
    }
    else if(s.coverage_pct===null)warnings.push('coverage_undefined');
    else if(s.coverage_pct.cmp(Q(settings.min_coverage_pct))<0)warnings.push('low_coverage');
    const problem=s.mastery_pct===null?null:s.mastery_pct.cmp(q)<0;
    return [g,{problematic:problem,deficit_pp:problem===null?null:problem?q.sub(s.mastery_pct):Q(0),warnings,
      meets_sample_and_coverage:s.n>=settings.min_n&&s.coverage_pct!==null&&s.coverage_pct.cmp(Q(settings.min_coverage_pct))>=0}];
  }));
  const ranked=Object.keys(stats).filter(g=>stats[g].mastery_pct!==null).sort((a,b)=>stats[a].mastery_pct.cmp(stats[b].mastery_pct)||stats[b].n-stats[a].n||compareIds(a,b));
  return {goal_quality:detail,ranked_goals:ranked,problem_goals:ranked.filter(g=>detail[g].problematic)};
}
