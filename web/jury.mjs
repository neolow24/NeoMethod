// A curated navigation scope, not a calculation or source of numerical results.
export const JURY_GOAL='5.1.2.16';
export function juryNeedsReload(s){
 return !s.provenance.trustedDemo || JSON.stringify(s.settings)!==JSON.stringify(s.defaults) || !!s.settingsForm || s.hasPlanWork();
}
export function enterJury(s){
 if(juryNeedsReload(s)||!s.data.goals.some(g=>g.goal_code===JURY_GOAL))throw Error('Для сценария защиты нужен исходный демонстрационный набор без изменённого плана и настроек.');
 for(const k of Object.keys(s.filters))s.filters[k]='';
 s.goal.selected=JURY_GOAL;
 s.goal.search='';s.goal.quality='all';
 s.compare.a=s.data.editions[0]?.edition_id??'';
 s.compare.b=s.data.editions[1]?.edition_id??'';
 Object.assign(s.compare,{goal:JURY_GOAL,classes:null,language:'',period:'',caliper:s.defaults.caliper_pp});
 s.clearPlan();
 Object.assign(s.plan,{classes:s.data.classes.map(c=>c.class_id),mode:'template',limit:s.defaults.max_transfers});
 s.jury=true;s.view='simple';s.moreOpen=false;
}
