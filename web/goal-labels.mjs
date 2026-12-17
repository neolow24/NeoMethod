// Presentation aliases only: official labels, identifiers and all data stay intact.
export const SHORT_GOAL_LABELS=Object.freeze({
 '5.1.2.14':'Сокращение дробей',
 '5.1.2.15':'Приведение дробей к новому знаменателю',
 '5.1.2.16':'Сравнение дробей',
 '5.1.2.17':'Сложение и вычитание дробей с одинаковыми знаменателями',
 '5.1.2.18':'Сложение и вычитание дробей с разными знаменателями'
});
export function goalDisplayName(state,code){
 const goal=state.data.goals.find(g=>g.goal_code===code);
 if(!goal)return code;
 return state.view==='simple'&&Object.hasOwn(SHORT_GOAL_LABELS,code)?SHORT_GOAL_LABELS[code]:goal.label_ru??code;
}
export function goalOptionText(state,code){
 const name=goalDisplayName(state,code);
 return name===code?code:state.view==='simple'?name+' · '+code:code+' · '+name;
}
