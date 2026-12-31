'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {shift,valid,empty,summary,due,next,sample} = require('./budget');
const bill = {name:'Loan',category:'EMIs & loans',date:'2024-01-31',amount:10000,every:1,id:'loan',paid:[],end:''};

test('Month ends, leap years and inclusive schedule end',()=>{
  assert.equal(due(bill,'2024-02'),'2024-02-29');
  assert.equal(due(bill,'2024-03'),'2024-03-31');
  assert.equal(due(bill,'2025-02'),'2025-02-28');
  assert.equal(due(bill,'2023-12'),null);
  assert.equal(due({...bill,end:'2025-02-28'},'2025-02'),'2025-02-28');
  assert.equal(due({...bill,end:'2025-02-27'},'2025-02'),null);
  assert.equal(next({...bill,end:'2025-02-28'},'2025-03-01'),null);
  assert.equal(shift('2026-01',-1),'2025-12');
});
test('Three-month recharge, yearly insurance and one-time payments',()=>{
  const data=empty();
  data.items=[{...bill,every:3,id:'phone'},{...bill,every:12,id:'insurance'},{...bill,every:0,id:'once'}];
  for (const [offset,expected] of [[-1,0],[0,30000],[1,0],[3,10000],[7,0],[12,20000],[36,20000]]) {
    assert.equal(summary(data,shift('2024-01',offset)).total,expected);
  }
  assert.equal(next(data.items[0],'2024-02-01'),'2024-04-30');
  assert.equal(next(data.items[1],'2024-02-01'),'2025-01-31');
});
test('Salary changes, negative balances and payments only counted once',()=>{
  const data=empty();
  data.salaries={'2024-01':8000,'2024-04':20000};
  data.items=[{...bill,paid:['2024-02','2024-03']}];
  assert.equal(summary(data,'2024-02').left,-2000);
  assert.equal(summary(data,'2024-04').left,10000);
  assert.equal(summary(data,'2023-12').salary,0);
  assert.equal(next(data.items[0],'2024-02-02'),'2024-04-30');
  assert.equal(summary(data,'2024-02').total,summary(data,'2024-04').total);
});
test('Sample and backup validation, category amounts add up',()=>{
  const data=sample('2026-12-31');
  assert.ok(valid(JSON.parse(JSON.stringify(data))));
  const s=summary(data,'2026-12');
  assert.equal(s.groups.reduce((t,x)=>t+x.amount,0),s.total);
  assert.equal(s.total,s.fixed+s.spent);
  assert.equal(s.left,4033300);
  assert.ok(!valid({...data,items:[bill,bill]}));
  for(const value of [{date:'2026-02-31'},{amount:0},{id:'"bad'},{category:'<foo>'},{every:-1},{paid:[1]}]){
    assert.ok(!valid({...data,items:[{...bill,...value}]}));
  }
});

test('Rent contributions increase income, only full rent enters spending',()=>{
  const data=empty();
  data.salaries={'2026-01':5000000};
  const rent={...bill,id:'rent',name:'Home',category:'House rent',amount:1200000,date:'2026-01-01'};
  const transfer={kind:'income',id:'transfer',name:'Rent share',amount:600000,date:'2026-01-31',every:1,end:'2026-02-28',paid:[]};
  const once={...transfer,id:'bonus',amount:20000,every:0,end:''};
  data.items=[rent,transfer,once];
  assert.ok(valid(JSON.parse(JSON.stringify(data))));
  const jan=summary(data,'2026-01');
  assert.equal(jan.income,5620000);
  assert.equal(jan.otherIncome,620000);
  assert.equal(jan.left,4420000);
  assert.deepEqual(jan.bills,[rent]);
  assert.equal(jan.spent,0);
  assert.deepEqual(jan.groups,[{name:'House rent',amount:1200000}]);
  rent.paid=['2026-01'];
  assert.equal(summary(data,'2026-01').left,jan.left);
  assert.equal(summary(data,'2026-02').left,4400000);
  assert.equal(summary(data,'2026-03').left,3800000);
  assert.ok(!valid({...data,items:[{...transfer,kind:'unknown'}]}));
  assert.ok(!valid({...data,items:[{...rent,kind:'income'}]}));
});

test('Old housing records and new income without salary work together',()=>{
  const data={version:1,salaries:{},items:[{...bill,category:'Housing'}]};
  assert.ok(valid(data));
  assert.equal(summary(data,'2026-10').left,-10000);
  data.items.push({id:'a',kind:'income',name:'Share',date:'2026-10-01',amount:10000,every:0,end:'',paid:[]});
  assert.equal(summary(data,'2026-10').left,0);
  assert.equal(summary(data,'2026-11').left,-10000);
});
