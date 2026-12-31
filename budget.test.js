'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {shift,valid,empty,summary,due,next,sample} = require('./budget');

test('Balance warning uses the exact remainder and all income before rounding',()=>{
  const {balanceStatus}=require('./budget');
  assert.equal(balanceStatus(-1,10000),'over');
  assert.equal(balanceStatus(-1,0),'over');
  assert.equal(balanceStatus(0,0),'normal');
  assert.equal(balanceStatus(0,10000),'low');
  assert.equal(balanceStatus(1000,10000),'low');
  assert.equal(balanceStatus(1001,10000),'normal');
});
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

const {chittiStats,chittiBill,billSchedules}=require('./budget');
function group(id='first',amount=100000){
  return {id,name:'Group',amount,members:4,date:'2027-01-31',months:3,payments:{},payout:null};
}
test('Two chittis reserve separately, replace estimates with actuals and end on time',()=>{
  const one=group(),two=group('second',300000);
  const data={...empty(),chittis:[one,two]};
  assert.ok(valid(data));
  assert.equal(summary(data,'2027-01').reserved,400000);
  one.payments['2027-01']={amount:81000,fee:1000,date:'2027-01-30'};
  const s=summary(data,'2027-01');
  assert.equal(s.total,382000);
  assert.equal(s.fixed,s.total);
  assert.equal(s.reserved,300000);
  assert.equal(s.paid,82000);
  assert.equal(s.scheduledTotal,s.total);
  assert.deepEqual(s.groups,[{name:'Chitti',amount:382000}]);
  assert.equal(summary(data,'2027-04').total,0);
  assert.equal(billSchedules(data).length,2);
  assert.equal(next(chittiBill(one),'2027-01-01'),'2027-02-28');
  assert.equal(chittiStats(one).savings,18000);
  assert.equal(chittiStats(one).pool,400000);
  assert.equal(chittiStats(one).standard,300000);
  assert.equal(chittiStats(one).result,null);
  assert.deepEqual(summary(JSON.parse(JSON.stringify(data)),'2027-01'),s);
});
test('Net payout is received once and the final result waits for all installments',()=>{
  const plan=group();
  const data={...empty(),chittis:[plan]};
  plan.payout={date:'2027-01-15',amount:250000};
  assert.equal(summary(data,'2027-01').otherIncome,250000);
  assert.equal(summary(data,'2027-02').otherIncome,0);
  assert.equal(summary(data,'2027-03').reserved,100000);
  assert.equal(chittiStats(plan).result,null);
  for(const m of ['2027-01','2027-02','2027-03']) plan.payments[m]={date:m+'-20',amount:90000,fee:100};
  assert.ok(valid(data));
  const stats=chittiStats(plan);
  assert.equal(stats.paid,270300);
  assert.equal(stats.fees,300);
  assert.equal(stats.savings,29700);
  assert.equal(stats.result,-20300);
  plan.payout.amount=270300;
  assert.equal(chittiStats(plan).result,0);
  plan.payout.amount=290000;
  assert.equal(chittiStats(plan).result,19700);
  plan.payout=null;
  assert.equal(chittiStats(plan).result,null);
  assert.equal(summary(data,'2027-01').income,0);
});
test('Payments made in the same month retain the right installment amount',()=>{
  const plan=group();
  const data={...empty(),chittis:[plan]};
  plan.payments['2027-01']={date:'2027-02-01',amount:70001,fee:0};
  plan.payments['2027-02']={date:'2027-02-26',amount:80009,fee:2000};
  assert.equal(summary(data,'2027-01').total,0);
  const feb=summary(data,'2027-02');
  assert.equal(feb.paid,152010);
  assert.equal(feb.total,152010);
  assert.equal(feb.charges[1].dueDate,'2027-01-31');
  assert.equal(feb.charges[1].item.amount,70001);
  assert.equal(summary(data,'2027-03').total,100000);
  plan.payments['2027-03']={date:'2027-03-01',amount:0,fee:0};
  assert.equal(summary(data,'2027-03').total,0);
  assert.ok(valid(data));
});
test('Chitti import validation rejects invalid terms, dates and amounts',()=>{
  const data={...empty(),chittis:[group()]};
  assert.ok(!valid({...data,chittis:[group(),group()]}));
  assert.ok(!valid({...data,chittis:null}));
  for (const bad of [{months:0},{months:2.2},{amount:-1},{members:1},{id:'<bad>'},
    {payments:{'2027-04':{amount:1,date:'2027-04-01',fee:0}}},
    {payments:{'2027-01':{amount:1,date:'2027-01-01',fee:-10}}},
    {payout:{amount:123,date:'2027-02-29'}}]){
    assert.ok(!valid({...data,chittis:[{...group(),...bad}]}));
  }
});

test('Annual comparison accounts for the timing of an early or late payout',()=>{
  const {compareChitti}=require('./budget');
  const plan={...group(),months:1,date:'2026-01-01'};
  assert.equal(compareChitti(plan,10),null);
  plan.payments['2026-01']={amount:99000,fee:1000,date:'2026-01-01'};
  plan.payout={amount:110000,date:'2027-01-01'};
  assert.equal(compareChitti(plan,0).difference,10000);
  assert.equal(compareChitti(plan,10).difference,0);
  assert.ok(compareChitti(plan,12).difference<0);
  plan.payout={amount:95000,date:'2025-01-01'};
  assert.equal(chittiStats(plan).result,-5000);
  assert.equal(compareChitti(plan,10).difference,4091);
  assert.equal(compareChitti(plan,-5),null);
});

const {loanState,loanCash,nextYear,monthlyPayments}=require('./budget');
function loanExample(){
  return {id:'testloan',name:'Farm',type:'Agricultural loan',principal:10000000,rate:7,
    firstDue:'2027-01-30',quote:null,events:[]};
}
function loanAction(changes={}) {
  return {kind:'renew',date:'2027-01-30',interest:700000,principal:0,carry:0,fee:0,
    nextDue:'2028-01-30',rate:7,quote:null,...changes};
}
test('Flexible installments use dates, not the monthly reserve or payment count',()=>{
  const flex={...group(),flexible:true,target:280000};
  const data={...empty(),chittis:[flex,group('monthly',50000)]};
  assert.ok(valid(data));
  assert.equal(summary(data,'2027-01').reserved,50000);
  assert.equal(billSchedules(data).length,1);
  flex.payments.t1={amount:60000,date:'2027-01-15',fee:101};
  flex.payments.t2={amount:120000,date:'2027-01-15',fee:0};
  flex.payout={amount:290000,date:'2027-01-30'};
  assert.equal(chittiStats(flex).remaining,100000);
  assert.equal(chittiStats(flex).result,null);
  assert.equal(chittiStats(flex).savings,0);
  assert.equal(summary(data,'2027-01').paid,180101);
  assert.equal(summary(data,'2027-01').otherIncome,290000);
  assert.equal(summary(data,'2027-02').total,50000);
  assert.equal(monthlyPayments(flex),null);
  flex.payments.t3={amount:100000,date:'2027-04-01',fee:0};
  assert.ok(valid(JSON.parse(JSON.stringify(data))));
  assert.equal(summary(data,'2027-04').paid,100000);
  assert.equal(chittiStats(flex).savings,19899);
  assert.equal(chittiStats(flex).result,9899);
  assert.equal(require('./budget').compareChitti(flex,0).difference,9899);
});
test('Changing payment modes preserves existing contributions and removes only future estimates',()=>{
  const plan=group();
  const data={...empty(),chittis:[plan]};
  plan.payments['2027-01']={amount:80000,fee:0,date:'2027-02-02'};
  assert.equal(summary(data,'2027-02').total,180000);
  plan.flexible=true;
  assert.equal(summary(data,'2027-02').total,80000);
  assert.deepEqual(monthlyPayments(plan),plan.payments);
  plan.payments.t5={amount:240000,fee:0,date:'2027-03-31'};
  assert.equal(chittiStats(plan).credit,20000);
  assert.equal(monthlyPayments(plan)['2027-03'].amount,240000);
  plan.target=-1;
  assert.ok(!valid(data));
});
test('Annual interest, lender override, early renewal, principal reduction and fees',()=>{
  const loan=loanExample();
  const data={...empty(),loans:[loan]};
  assert.equal(loanState(loan).interestDue,700000);
  assert.equal(summary(data,'2027-01').reserved,700000);
  loan.quote=600000;
  assert.equal(summary(data,'2027-01').reserved,600000);
  loan.events.push(loanAction({interest:600000,date:'2026-12-30',principal:1000000,fee:1000,rate:8}));
  const s=loanState(loan);
  assert.equal(s.principal,9000000);
  assert.equal(s.paidInterest,600000);
  assert.equal(loanCash(loan.events[0]),1601000);
  assert.equal(summary(data,'2026-12').total,1601000);
  assert.equal(summary(data,'2027-01').total,0);
  assert.equal(summary(data,'2028-01').reserved,720000);
  assert.equal(nextYear('2028-02-29'),'2029-02-28');
  assert.ok(valid(data));
});
test('Rolled interest increases debt without a cash charge, partial payment and closure reconcile',()=>{
  const loan=loanExample();
  loan.events.push(loanAction({kind:'roll',interest:0,carry:700000}));
  const data={...empty(),loans:[loan]};
  assert.ok(valid(data));
  assert.equal(loanState(loan).principal,10700000);
  assert.equal(loanState(loan).rolled,700000);
  assert.equal(summary(data,'2027-01').paid,0);
  assert.equal(summary(data,'2027-01').reserved,0);
  assert.equal(summary(data,'2028-01').reserved,749000);
  loan.events.push(loanAction({kind:'part',date:'2027-10-01',interest:200000}));
  assert.equal(loanState(loan).estimated,true);
  assert.equal(summary(data,'2028-01').reserved,549000);
  assert.equal(summary(data,'2027-10').total,200000);
  loan.events.push(loanAction({kind:'close',date:'2028-01-30',interest:549000,principal:10700000}));
  assert.equal(summary(data,'2028-01').total,11249000);
  assert.equal(loanState(loan).principal,0);
  assert.equal(billSchedules(data).length,0);
  assert.ok(valid(JSON.parse(JSON.stringify(data))));
  loan.events.push(loanAction());
  assert.ok(!valid(data));
});
test('A split renewal counts cash once and adds only the unpaid share to principal',()=>{
  const loan=loanExample();
  const data={...empty(),loans:[loan]};
  loan.events.push(loanAction({kind:'roll',interest:250000,carry:450000,fee:1500,quote:645000}));
  assert.equal(loanState(loan).principal,10450000);
  assert.equal(loanState(loan).cash,251500);
  assert.equal(summary(data,'2027-01').total,251500);
  assert.equal(summary(data,'2028-01').reserved,645000);
  assert.equal(loanState(loan).estimated,false);
  loan.events.pop();
  assert.equal(summary(data,'2027-01').reserved,700000);
  assert.equal(summary(data,'2028-01').total,0);
});
test('Invalid loan values and inconsistent histories are rejected',()=>{
  for(const change of [{principal:0},{rate:-1},{quote:-1},{firstDue:'2027-02-30'},{id:'<bad>'},
    {events:[loanAction({principal:11000000})]},{events:[loanAction({nextDue:'2027-01-25'})]},
    {events:[loanAction({kind:'close',principal:0})]}]){
    assert.ok(!valid({...empty(),loans:[{...loanExample(),...change}]}));
  }
});

const {calculateEMI,yearlySuggestions,personBalance}=require('./budget');
function car(change={}) {
  return {...loanExample(),mode:'installments',name:'Vehicle',type:'Car loan',rate:12,
    firstDue:'2027-01-31',every:1,count:12,emi:null,...change};
}
test('Reducing-balance EMI, month ends, principal reconciliation and bank override',()=>{
  const x=car();
  assert.equal(calculateEMI(10000000,12,12),888488);
  const s=loanState(x);
  assert.equal(s.rows[0].interest,100000);
  assert.equal(s.rows[1].date,'2027-02-28');
  assert.equal(s.rows[2].date,'2027-03-31');
  assert.equal(s.finish,'2027-12-31');
  assert.equal(s.rows.reduce((n,r)=>n+r.principal,0),x.principal);
  assert.equal(s.principal,x.principal);
  const y=car({principal:1200000,rate:0,emi:101000});
  const data={...empty(),loans:[y]};
  assert.ok(valid(data));
  assert.equal(summary(data,'2027-01').reserved,101000);
  assert.equal(summary(data,'2027-12').reserved,89000);
  assert.equal(summary(data,'2028-01').total,0);
});
test('Annual plan reserves the exact months and suggestions have no budget impact',()=>{
  const x=car({firstDue:'2027-12-30',rate:0,principal:4800000,count:2,every:12});
  const data={...empty(),loans:[x]};
  const before=JSON.stringify(data);
  assert.equal(yearlySuggestions(data,'2027-01')[0].monthly,200000);
  assert.equal(yearlySuggestions(data,'2027-11')[0].months,2);
  assert.deepEqual(yearlySuggestions(data,'2027-12'),[]);
  assert.equal(summary(data,'2027-01').total,0);
  assert.equal(summary(data,'2027-12').reserved,2400000);
  assert.equal(summary(data,'2028-01').total,0);
  assert.equal(summary(data,'2028-12').reserved,2400000);
  assert.equal(summary(data,'2029-12').total,0);
  assert.equal(JSON.stringify(data),before);
  assert.equal(yearlySuggestions({...data,loans:[loanExample()]},'2026-12')[0].monthly,350000);
});
test('Existing balances, processing fee and early or late payments count once alongside recurring bills',()=>{
  const x=car({original:20000000,tenure:24,setupFee:4500,feeDate:'2026-12-31'});
  const data={...empty(),items:[{...bill}],loans:[x]};
  const s=loanState(x);
  const event=(i,date)=>({kind:'emi',slot:i,date,principal:s.rows[i].principal,interest:s.rows[i].interest,fee:0});
  x.events.push(event(0,'2026-12-30'),event(1,'2027-03-01'));
  assert.ok(valid(data));
  assert.equal(summary(data,'2026-12').paid,892988);
  assert.equal(summary(data,'2027-01').total,10000);
  assert.equal(summary(data,'2027-02').reserved,10000);
  assert.equal(summary(data,'2027-03').total,2*888488+10000);
  assert.equal(summary(data,'2027-03').paid,888488);
  assert.equal(summary(data,'2027-03').charges.find(r=>r.paid).item.entry,'1');
  assert.equal(loanState(x).principal,x.principal-s.rows[0].principal-s.rows[1].principal);
  assert.deepEqual(data.items,[bill]);
  x.events.push(event(1,'2027-03-04'));
  assert.equal(valid(data),false);
});
test('Extra principal shortens the term and saves interest, foreclosure removes future installments',()=>{
  const x=car(),data={...empty(),loans:[x]};
  const original=loanState(x);
  x.events.push({kind:'part',date:'2027-01-01',principal:5000000,interest:0,fee:0});
  const after=loanState(x);
  assert.ok(after.futureInterest<original.futureInterest);
  assert.ok(after.finish<original.finish);
  assert.equal(after.emi,original.emi);
  x.events.push({kind:'close',date:'2027-01-15',principal:5000000,interest:4000,fee:100});
  assert.ok(valid(data));
  assert.equal(summary(data,'2027-01').paid,10004100);
  assert.equal(summary(data,'2027-01').reserved,0);
  assert.equal(summary(data,'2027-02').total,0);
  assert.equal(loanState(x).principal,0);
});
test('Quarterly, half-yearly, custom and flexible modes',()=>{
  for(const every of [3,6,5,12]) {
    const x=car({every,count:3});
    const data={...empty(),loans:[x]};
    assert.ok(valid(data));
    for(let i=0;i<=3*every;i++) assert.equal(summary(data,shift(x.firstDue,i)).reserved>0,i%every===0&&i<3*every);
  }
  const x={...loanExample(),mode:'flexible',firstDue:null};
  const data={...empty(),loans:[x]};
  x.events.push({kind:'part',date:'2027-02-02',principal:600,interest:20,fee:0});
  assert.ok(valid(data));
  assert.equal(summary(data,'2027-01').total,0);
  assert.equal(summary(data,'2027-02').paid,620);
  assert.deepEqual(billSchedules(data),[]);
});
test('Friends & family balances, opt-out, repayment dates and backup consistency',()=>{
  const p={id:'a',direction:'lent',name:'Example',amount:90000,date:'2027-01-01',due:'2027-04-01',include:true,note:'',payments:[]};
  const q={...p,id:'b',direction:'borrowed',amount:40000,include:false,payments:[]};
  const data={...empty(),people:[p,q]};
  p.payments.push({amount:30000,date:'2027-02-28',include:true});
  q.payments.push({amount:40000,date:'2027-03-01',include:true});
  assert.equal(personBalance(p),60000);
  assert.equal(personBalance(q),0);
  assert.equal(summary(data,'2027-01').left,-90000);
  assert.equal(summary(data,'2027-02').otherIncome,30000);
  assert.equal(summary(data,'2027-03').total,40000);
  assert.equal(summary(data,'2027-04').total,0);
  assert.ok(valid(JSON.parse(JSON.stringify(data))));
  q.payments[0].amount+=1;
  assert.equal(valid(data),false);
});
