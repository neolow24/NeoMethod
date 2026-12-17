/** Coverage denominators: known expected and actually listed roster, not the same. */
export function coverage(n,expected,roster,status,percent){
  if(status==='empty_dataset'||status==='empty_scope')return {coverage_pct:null,observed_coverage_pct:null};
  return {coverage_pct:percent(n,expected),observed_coverage_pct:percent(n,roster)};
}
