const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
function between(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i,`missing ${a}`);return html.slice(i,j)}
function load(source){
  const posted=[];
  const context={
    cashAcc:m=>m==='نقد'?'cash':'bank',
    ds:()=> '1405/08/01', todayJ:()=>[1405,8,1],
    jr:(d,t,l,ref)=>{posted.push({d,t,l,ref});return posted.length;}
  };
  vm.createContext(context);vm.runInContext(source,context);
  return {context,posted};
}
function assertBalanced(lines){
  assert.equal(lines.reduce((n,x)=>n+x[1],0),lines.reduce((n,x)=>n+x[2],0));
}
test('refund journal clears the student receivable credit and records cash/bank outflow',()=>{
  const u=load(between('function jRefund(', 'function jRemoveClaim('));
  u.context.jRefund('دانش‌آموز الف',500,'نقد','1405/08/01');
  const lines=u.posted[0].l;
  assert.deepEqual(JSON.parse(JSON.stringify(lines)),[['ar',500,0],['cash',0,500]]);
  assertBalanced(lines);
});
test('deleting a posted claim reverses revenue and transfers prior receipts to student credit liability',()=>{
  const u=load(between('function jRemoveClaim(', 'function jExp('));
  const fee={id:'f1',head:'شهریه',p:[{a:1000,pays:[{a:400}]}]};
  u.context.jRemoveClaim(fee,400,'دانش‌آموز الف');
  const lines=u.posted[0].l;
  assert.deepEqual(JSON.parse(JSON.stringify(lines)),[['i:شهریه',1000,0],['ar',400,0],['ar',0,1000],['student_credit',0,400]]);
  assertBalanced(lines);
});
