const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
function element() {
    return {value:'',textContent:'',children:[],events:{},style:{},dataset:{},classList:{add(){},remove(){}},
        append(...nodes){this.children.push(...nodes)},appendChild(node){this.children.push(node)},
        replaceChildren(){this.children=[]},querySelectorAll(){return []},
        addEventListener(name,fn){this.events[name]=fn},focus(){this.focused=true}};
}
const elements = new Map();
let calls=0, confirmations=0, allowReplace=false;
const c=vm.createContext({state:{isProcessing:false,subject:'数学',learning:{goals:[]}},
    $: id=>{if(!elements.has(id))elements.set(id,element());return elements.get(id)},
    document:{createElement:element},msgInput:element(),autoGrow(){},
    confirm(){confirmations++;return allowReplace},callAI(){calls++;throw Error('Unexpected model request')},
    currentGoal:()=>c.state.learning.goals[0],console});
vm.runInContext(readFileSync(join(__dirname,'..','quiz.js'),'utf8'),c);
const ids=['concept','procedure','correction','transfer','boundary'];
function fixture(){
    const goal={id:'g1',title:'分数',status:'needs_work',taughtTurns:[0],
        expected:'PRIVATE_GOAL_REFERENCE',exam:{paper:{before:[],after:ids.map(id=>({id,question:'题目_'+id,reference:'PRIVATE_REFERENCE',rubric:'PRIVATE_RUBRIC'}))},runs:[
            {phase:'after',status:'complete',taughtCount:1,score:3,config:{studentModel:'A',examinerModel:'B'},
                answers:ids.map(id=>({id,answer:'学生作答_'+id})),
                grades:ids.map((id,i)=>({id,pass:i>1,reason:'PRIVATE_GRADING_REASON',evidence:'PRIVATE_EVIDENCE'}))}
        ]}};
    c.state.learning.goals=[goal];c.state.isProcessing=false;c.msgInput.value='';return goal;
}
let goal=fixture(), snapshot=JSON.stringify(goal);
assert.equal(c.examReviewItems(goal).length,2);
c.renderExamPanel();
function descendants(el){return [el,...el.children.flatMap(descendants)]}
const button=descendants(c.$('examWorkspace')).find(el=>el.textContent==='准备错题复讲草稿');
assert(button);button.events.click();
assert(c.msgInput.value.includes('题目_concept'));assert(c.msgInput.value.includes('学生作答_procedure'));
assert(!c.msgInput.value.includes('题目_transfer'));assert(!c.msgInput.value.includes('PRIVATE_'));
assert.equal(JSON.stringify(goal),snapshot,'draft must not change scores, status or attempts');
assert.equal(calls,0);assert(c.msgInput.focused);
c.msgInput.value='未发送的讲解';c.draftExamReview('g1');
assert.equal(c.msgInput.value,'未发送的讲解');assert.equal(confirmations,1);
allowReplace=true;c.draftExamReview('g1');assert(c.msgInput.value.includes('题目_concept'));
c.msgInput.value='保持';c.state.isProcessing=true;c.draftExamReview('g1');assert.equal(c.msgInput.value,'保持');
c.state.isProcessing=false;c.draftExamReview('other');assert.equal(c.msgInput.value,'保持');
goal=fixture();goal.taughtTurns.push(1);assert.equal(c.examReviewItems(goal).length,0,'new teaching invalidates old review');
goal=fixture();goal.exam.runs.push({phase:'after',status:'incomplete'});assert.equal(c.examReviewItems(goal).length,0,'failed latest attempt must not reuse old score');
goal=fixture();goal.exam.runs[0].phase='before';assert.equal(c.examReviewItems(goal).length,0,'no follow-up from baseline');
goal=fixture();goal.exam.runs[0].grades.forEach(g=>g.pass=true);assert.equal(c.examReviewItems(goal).length,0);
goal=fixture();goal.exam.runs[0].answers[0].answer='长'.repeat(4000);c.draftExamReview('g1');
assert(c.msgInput.value.includes('后文已截取'));assert(c.msgInput.value.length<3500);
console.log('PASS: review rendering/click, failed dimensions only, reference isolation, unchanged learning state, draft preservation, busy/stale guards, bounded excerpts and zero API calls.');
