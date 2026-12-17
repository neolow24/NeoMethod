import {preparePlanningIndexed} from './planning.mjs';
import {prepareComparisonIndexed,metadata} from './comparison.mjs';
import {effectiveSettings} from './settings.mjs';
import {validateDataset} from './validation.mjs';
import {buildIndex} from './indexing.mjs';
import {resolveScope} from './filtering.mjs';
import {groupAnalytics} from './group-analytics.mjs';
import {studentAnalytics} from './student-analytics.mjs';
import {teachingHours} from './teaching-hours.mjs';
import {toWire} from './statistics.mjs';
import {dict,sortedIds} from './normalization.mjs';
/** Internal analysis over prebuilt index, snapshot is detached, JSON-safe and deterministic. */
export function analyzeIndexed(idx,filters={}){
  const scope=resolveScope(idx,filters);
  const roster=sortedIds(scope.class_ids.flatMap(c=>idx.studentsByClass.get(c)??[]));
  const overall=groupAnalytics(idx,scope.class_ids,scope.goal_codes,scope.state,roster);
  const classes=dict(scope.class_ids.map(c=>[c,groupAnalytics(idx,[c],scope.goal_codes,scope.state,idx.studentsByClass.get(c)??[])]));
  const evaluations=roster.map(s=>studentAnalytics(idx,s,scope.goal_codes,idx.d.settings.theta_pct));
  return toWire({snapshot_version:'4.0',dataset_id:idx.d.metadata.dataset_id,metadata:metadata(idx.d),status:overall.status,
    scope,settings:idx.d.settings,
    dataset_counts:{unique_students:idx.students.size,class_count:idx.classes.size,edition_count:new Set(idx.d.classes.map(c=>c.edition_id)).size,edition_catalog_count:idx.d.editions.length,goal_count:idx.goals.size},
    overall,classes,students:evaluations.map(e=>e.student),individual:evaluations.flatMap(e=>e.individual),
    ...teachingHours(idx,scope)});
}
/** Prepare once for repeated filters. The normalized dataset and Maps are closed over, not exposed. */
export function prepareDataset(input){
  const idx=buildIndex(validateDataset(input));
  return Object.freeze({analyze:(filters={},overrides={})=>analyzeIndexed({...idx,d:{...idx.d,settings:effectiveSettings(idx.d.settings,overrides)}},filters),prepareComparison:(options={})=>prepareComparisonIndexed(idx,options),compare:(options={})=>prepareComparisonIndexed(idx,options).compare(),preparePlanning:(options={})=>preparePlanningIndexed(idx,options),plan:(options={})=>preparePlanningIndexed(idx,options).recommend()});
}
/** Validate, index, calculate an independent JSON-safe snapshot. */
export function analyzeDataset(input,filters={},overrides={}){return prepareDataset(input).analyze(filters,overrides);}

export const prepareComparison=(input,options={})=>prepareDataset(input).prepareComparison(options);
export const compareEditions=(input,options={})=>prepareDataset(input).compare(options);

export const preparePlanning=(input,options={})=>prepareDataset(input).preparePlanning(options);
export const planReviewHours=(input,options={})=>prepareDataset(input).plan(options);
