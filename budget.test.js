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

const {setPayment,paymentDate,adjacent} = require('./budget');
test('Independent installments across a year boundary and short months',()=>{
  for(const day of [28,29,30,31]) {
    const emi={...bill,date:'2026-10-'+day,paid:[]};
    const data={...empty(),items:[emi]};
    const dec='2026-12-'+day, jan='2027-01-'+day;
    assert.equal(adjacent(emi,'2027-01',-1),dec);
    assert.equal(adjacent(emi,'2026-12',1),jan);
    assert.equal(due(emi,'2027-02'),'2027-02-28');
    assert.equal(due(emi,'2028-02'),'2028-02-'+Math.min(day,29));
    assert.equal(due(emi,'2028-03'),'2028-03-'+day);
    setPayment(emi,'2026-12',dec);
    setPayment(emi,'2026-12',dec);
    assert.equal(next(emi,'2026-12-01'),jan);
    assert.equal(paymentDate(emi,'2027-01'),null);
    assert.equal(summary(data,'2026-12').reserved,0);
    assert.equal(summary(data,'2026-12').paid,emi.amount);
    assert.equal(summary(data,'2027-01').reserved,emi.amount);
    assert.equal(summary(data,'2027-01').paid,0);
    assert.equal(summary(data,'2027-01').total,emi.amount);
    assert.ok(valid(JSON.parse(JSON.stringify(data))));
  }
});

test('Early, late, corrected and reversed payments are counted once',()=>{
  const emi={...bill,date:'2026-12-30',end:'2027-01-30',paid:[]};
  const data={...empty(),items:[emi]};
  function totals(expected) {
    const result=['2026-12','2027-01','2027-02'].map(m=>summary(data,m));
    assert.deepEqual(result.map(s=>s.total),expected);
    for(const s of result) {
      assert.equal(s.paid+s.reserved,s.total);
      assert.equal(s.fixed+s.spent,s.total);
      assert.equal(s.groups.reduce((a,g)=>a+g.amount,0),s.total);
    }
    assert.ok(valid(data));
  }
  setPayment(emi,'2026-12','2026-12-30');
  setPayment(emi,'2027-01','2026-12-31');
  totals([20000,0,0]);
  assert.equal(summary(data,'2026-12').charges[0].dueDate,'2027-01-30');
  setPayment(emi,'2027-01','2027-02-01');
  totals([10000,0,10000]);
  setPayment(emi,'2026-12','2027-01-01');
  totals([0,10000,10000]);
  setPayment(emi,'2026-12',null);
  setPayment(emi,'2027-01',null);
  totals([10000,10000,0]);
  assert.throws(()=>setPayment(emi,'2027-02','2027-02-10'));
  assert.throws(()=>setPayment(emi,'2027-01','2027-02-30'));
  assert.ok(!valid({...data,items:[{...emi,paidOn:{'2026-12':'2026-12-30'}}]}));
});

test('One-time backdated purchases, legacy paid flags, and non-monthly bills',()=>{
  const data=empty();
  const emi={...bill,date:'2026-11-30',paid:['2026-12']};
  const one={...bill,id:'once',date:'2026-12-30',every:0};
  const quarter={...bill,id:'quarter',date:'2026-10-30',every:3,paid:[]};
  data.items=[emi,one,quarter];
  assert.equal(paymentDate(emi,'2026-12'),'2026-12-30');
  assert.equal(adjacent(quarter,'2027-01',-1),'2026-10-30');
  assert.equal(adjacent(quarter,'2026-10',-1),null);
  setPayment(quarter,'2027-01','2026-12-28');
  assert.equal(summary(data,'2026-12').paid,30000);
  assert.equal(summary(data,'2027-01').total,10000);
  assert.equal(summary(data,'2027-01').scheduledTotal,20000);
  assert.equal(summary(data,'2027-01').spent,0);
  assert.equal(summary(data,'2027-01').paid,0);
});

test('A fixed EMI term counts consecutive months including the first and then stops',()=>{
  const {termEnd,installmentNumber}=require('./budget');
  for (const months of [1,3,6,8,12,25,360]) {
    const date='2026-12-30';
    const emi={...bill,date,termMonths:months,end:termEnd(date,months)};
    const data={...empty(),items:[emi]};
    assert.ok(valid(data));
    for(let i=0;i<months;i++) {
      const m=shift(date,i);
      assert.equal(installmentNumber(emi,m),i+1);
      assert.equal(summary(data,m).fixed,emi.amount);
    }
    assert.equal(due(emi,shift(date,months-1)),emi.end);
    assert.equal(next(emi,shift(date,months)+'-01'),null);
    assert.equal(summary(data,shift(date,months)).total,0);
    assert.ok(!valid({...data,items:[{...emi,every:3}]}));
    assert.ok(!valid({...data,items:[{...emi,end:''}]}));
  }
  assert.equal(termEnd('2027-01-05',3),'2027-03-05');
  assert.equal(termEnd('2026-12-30',3),'2027-02-28');
  assert.equal(termEnd('2027-12-31',3),'2028-02-29');
  assert.equal(termEnd('2027-01-05',6),'2027-06-05');
  assert.equal(termEnd('2027-01-05',0),null);
  assert.equal(termEnd('2027-01-05',2.5),null);
  assert.equal(termEnd('2199-12-31',2),null);
});

test('Removing one installment preserves neighboring payments, term and backup',()=>{
  const {removeInstallment}=require('./budget');
  const emi={...bill,date:'2026-11-30',termMonths:4,end:'2027-02-28',paid:[]};
  const data={...empty(),items:[emi]};
  setPayment(emi,'2026-12','2026-12-30');
  removeInstallment(emi,'2026-11');
  assert.equal(summary(data,'2026-11').total,0);
  assert.equal(summary(data,'2026-12').paid,emi.amount);
  assert.equal(next(emi,'2026-11-01'),'2027-01-30');
  assert.equal(adjacent(emi,'2026-12',-1),null);
  removeInstallment(emi,'2027-01');
  assert.equal(adjacent(emi,'2026-12',1),'2027-02-28');
  assert.equal(adjacent(emi,'2027-02',-1),'2026-12-30');
  assert.equal(next(emi,'2026-11-01'),'2027-02-28');
  assert.equal(summary(data,'2027-01').bills.length,0);
  assert.equal(summary(data,'2027-03').total,0);
  assert.ok(valid(JSON.parse(JSON.stringify(data))));
  assert.throws(()=>setPayment(emi,'2026-11','2026-11-30'));
  assert.ok(!valid({...data,items:[{...emi,excluded:['2026-12']}]}));
  assert.ok(!valid({...data,items:[{...emi,excluded:['invalid']}]}));
});

test('Removing an early paid installment clears its payment without changing the other charge',()=>{
  const {removeInstallment}=require('./budget');
  const emi={...bill,paid:[]};
  const data={...empty(),items:[emi]};
  setPayment(emi,'2027-01','2026-12-30');
  assert.equal(summary(data,'2026-12').total,2*emi.amount);
  removeInstallment(emi,'2027-01');
  assert.equal(summary(data,'2026-12').reserved,emi.amount);
  assert.equal(summary(data,'2026-12').paid,0);
  assert.equal(summary(data,'2027-01').total,0);
  assert.deepEqual(emi.paidOn,{});
  assert.ok(valid(data));
});
