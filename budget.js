'use strict';
// Money is stored as integer paise. Dates are local calendar strings, never UTC instants.
const Budget = (() => {
  const categories = {
    'House rent': ['house', '#128d7d'],
    Housing: ['house', '#4296b0'],
    'EMIs & loans': ['landmark', '#6488e9'],
    Chitti: ['piggy-bank', '#208879'],
    'Food & dining': ['utensils', '#f5a34a'],
    Shopping: ['shopping-bag', '#a385e9'],
    Transport: ['car', '#f37d79'],
    Utilities: ['lightbulb', '#3eabc6'],
    Subscriptions: ['tv', '#e46891'],
    Recharges: ['smartphone', '#4e9f93'],
    Insurance: ['shield-check', '#6276b9'],
    Health: ['heart-pulse', '#d5586c'],
    Entertainment: ['clapperboard', '#916bcc'],
    Education: ['book-open', '#ce8435'],
    Travel: ['plane', '#699e53'],
    Other: ['ellipsis', '#8999ad']
  };
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const local = date => new Date(date + (date.length === 7 ? '-01' : '') + 'T12:00:00');
  const index = m => Number(m.slice(0,4)) * 12 + Number(m.slice(5,7)) - 1;
  const shift = (m, n) => {
    const i = index(m) + n;
    return `${Math.floor(i / 12)}-${pad(i % 12 + 1)}`;
  };
  const lastDay = m => new Date(+m.slice(0,4), +m.slice(5,7), 0).getDate();
  const dayIn = (m, day) => m + '-' + pad(Math.min(lastDay(m), day));
  const sum = entries => entries.reduce((total, item) => total + item.amount, 0);
  const empty = () => ({version:1, salaries:{}, items:[]});

  // A three-month EMI has three monthly installments, including the first.
  function termEnd(first,months) {
    if (!dateOK(first) || !Number.isInteger(months) || months<1) return null;
    const last=shift(first,months-1);
    return monthOK(last) ? dayIn(last,+first.slice(-2)) : null;
  }
  function installmentNumber(item,m) {
    return due(item,m) && item.every ? (index(m)-index(item.date))/item.every+1 : null;
  }
  // Always use the original day. An EMI due on Jan 31 moves to Feb 28/29, then Mar 31.
  function scheduledDate(item, m) {
    const span = index(m) - index(item.date);
    if (span < 0 || (span && (!item.every || span % item.every))) return null;
    const date = dayIn(m, +item.date.slice(-2));
    return item.end && date > item.end ? null : date;
  }
  function due(item,m) {
    return item.excluded?.includes(m) ? null : scheduledDate(item,m);
  }
  // Delete by installment, even when payment was made in a different month.
  // Keep the original schedule anchor and the last installment unchanged.
  function removeInstallment(item,m) {
    setPayment(item,m,null);
    item.excluded ??= [];
    item.excluded.push(m);
  }
  function next(item, from) {
    if (!item.every) return null;
    const first = Math.max(0, Math.ceil((index(from)-index(item.date)) / item.every));
    for (let i = first; i <= first + item.paid.length + (item.excluded?.length || 0) + 1; i++) {
      const m = shift(item.date, i * item.every);
      if (!monthOK(m)) return null;
      const date = scheduledDate(item,m);
      if (!date) return null;
      if (date >= from && !item.paid.includes(m) && !item.excluded?.includes(m)) return date;
    }
    return null;
  }

  // The key is the installment's due month. A different payment date never
  // moves the schedule. Older records only have a paid flag for each month.
  function paymentDate(item,m) {
    return item.paid.includes(m) ? item.paidOn?.[m] || due(item,m) : null;
  }
  function setPayment(item,m,date) {
    if (!item.every || item.kind==='income' || !monthOK(m) || !due(item,m)
        || (date!==null && !dateOK(date))) throw Error('Invalid installment or payment date');
    item.paid=item.paid.filter(key=>key!==m);
    if (date) {
      item.paid.push(m);
      item.paidOn ??= {};
      item.paidOn[m]=date;
    } else if (item.paidOn) {
      delete item.paidOn[m];
    }
  }
  function adjacent(item,m,direction) {
    if(!item.every || ![-1,1].includes(direction)) return null;
    let target=shift(m,item.every*direction);
    while(item.excluded?.includes(target)) target=shift(target,item.every*direction);
    return monthOK(target) ? due(item,target) : null;
  }
  // Chitti plans are stored once. Derive their budget entries so changes to
  // an installment or payout never leave a second entry behind.
  function chittiBill(plan) {
    const paid=Object.keys(plan.payments);
    return {id:plan.id,name:plan.name,category:'Chitti',plan,amount:plan.amount,
      date:plan.date,every:1,termMonths:plan.months,end:termEnd(plan.date,plan.months),
      paid,paidOn:Object.fromEntries(paid.map(m=>[m,plan.payments[m].date]))};
  }
  function billSchedules(data) {
    return [...data.items.filter(x=>x.kind!=='income' && x.every),
      ...(data.chittis || []).filter(x=>!x.flexible).map(chittiBill),
      ...(data.loans || []).map(loanBill).filter(Boolean)];
  }
  // Monthly payments use installment keys. Flexible payments may share dates.
  // Keep existing installment keys when converting, including early payments.
  function monthlyPayments(plan) {
    const result={};
    for(const [key,p] of Object.entries(plan.payments)) {
      const m=monthOK(key)?key:p.date.slice(0,7);
      if(result[m] || index(m)<index(plan.date) || index(m)>=index(plan.date)+plan.months) return null;
      result[m]=p;
    }
    return result;
  }
  function chittiStats(plan) {
    const payments=Object.values(plan.payments);
    const installments=sum(payments);
    const fees=payments.reduce((n,x)=>n+x.fee,0);
    const paid=installments+fees;
    const count=payments.length;
    if(plan.flexible) {
      const standard=plan.amount*plan.months;
      const target=plan.target ?? standard;
      const remaining=Math.max(0,target-installments);
      const complete=remaining===0;
      return {count,installments,paid,fees,standard,pool:plan.members*plan.amount,target,
        remaining,credit:Math.max(0,installments-target),complete,
        savings:complete?standard-paid:0,result:complete && plan.payout?plan.payout.amount-paid:null};
    }
    const remaining=plan.months-count;
    const savings=plan.amount*count-paid;
    const result=!remaining && plan.payout ? plan.payout.amount-paid : null;
    return {count,remaining,paid,fees,savings,result,standard:plan.amount*plan.months,
      pool:plan.amount*plan.members,atFullRate:paid+plan.amount*remaining};
  }
  // Discount the payout and each payment to the first transaction date.
  // Using ISO days in UTC keeps the intervals independent of daylight saving.
  function compareChitti(plan,rate) {
    const payments=Object.values(plan.payments);
    if (chittiStats(plan).result===null || !Number.isFinite(rate) || rate<0) return null;
    const first=payments.reduce((d,p)=>p.date<d?p.date:d,plan.payout.date);
    const factor=date=>(1+rate/100)**((Date.parse(first)-Date.parse(date))/(365*86400000));
    const cost=payments.reduce((sum,p)=>sum+(p.amount+p.fee)*factor(p.date),0);
    return {first,difference:Math.round(plan.payout.amount*factor(plan.payout.date)-cost)};
  }
  function forInstallment(item,m) {
    const payment=item.plan?.payments[m];
    return payment ? {...item,amount:payment.amount+payment.fee} : item;
  }
  const loanTypes=['Gold loan','Agricultural loan','Other loan'];
  function nextYear(date) {
    const m=shift(date,12);
    return monthOK(m)?dayIn(m,Number(date.slice(-2))):'';
  }
  const yearlyInterest=(principal,rate)=>Math.round(principal*rate/100);
  const loanCash=e=>e.interest+e.principal+e.fee;
  // Replay renewals in order. A rollover increases the debt, never cash spent.
  function loanState(loan) {
    let {principal,rate,firstDue:dueDate,quote}=loan;
    let estimated=quote===null;
    let paidInterest=0,paidPrincipal=0,fees=0,rolled=0,previous='';
    for(const e of loan.events) {
      if(!principal || !e || !dateOK(e.date) || e.date<previous ||
        ![e.interest,e.principal,e.fee,e.carry].every(amountOK) || e.principal>principal)
        throw Error('Check the payment date and outstanding principal.');
      if(!['part','renew','roll','close'].includes(e.kind) || (e.kind==='roll')!==(e.carry>0))
        throw Error('Enter the interest the lender added to the loan.');
      const dueAmount=quote ?? yearlyInterest(principal,rate);
      principal=principal-e.principal+e.carry;
      if(!amountOK(principal) || (e.kind==='close')!==(principal===0))
        throw Error('Use Close loan to repay the entire principal.');
      if(e.kind==='part') {
        if(!loanCash(e) || e.interest>dueAmount)
          throw Error('Enter a payment with interest no higher than the amount due.');
        // Retain the current year's estimate after principal changes mid-year.
        quote=dueAmount-e.interest;
      } else if(e.kind==='close') {
        dueDate=null;
        quote=0;
        estimated=false;
      } else {
        if(!dateOK(e.nextDue) || e.nextDue<=e.date || e.nextDue<=dueDate || !validRate(e.rate)
            || !(e.quote===null || amountOK(e.quote)))
          throw Error('Choose a new due date after the previous due date and the payment date.');
        dueDate=e.nextDue;
        rate=e.rate;
        quote=e.quote;
        estimated=quote===null;
      }
      paidInterest+=e.interest;
      paidPrincipal+=e.principal;
      fees+=e.fee;
      rolled+=e.carry;
      previous=e.date;
    }
    return {principal,rate,dueDate,quote,estimated,interestDue:quote ?? yearlyInterest(principal,rate),
      paidInterest,paidPrincipal,fees,rolled,cash:paidInterest+paidPrincipal+fees};
  }
  function loanBill(loan) {
    const state=loanState(loan);
    if(!state.dueDate || !state.interestDue) return null;
    return {id:loan.id,name:loan.name+(state.estimated?' · Est. interest':' · Interest'),category:'EMIs & loans',loan,
      amount:state.interestDue,date:state.dueDate,end:state.dueDate,every:12,paid:[]};
  }
  // Each installment uses exactly one month's budget, even for early or
  // late payments. Keep its due date so the row opens the right installment.
  function chargesIn(records,m) {
    const charges=[];
    for (const item of records) {
      if (item.kind==='income') continue;
      const dueDate=due(item,m);
      if (dueDate) {
        const paidOn=item.every ? paymentDate(item,m) : dueDate;
        if (!paidOn || paidOn.startsWith(m)) {
          charges.push({item:forInstallment(item,m),dueDate,date:paidOn || dueDate,paid:!!paidOn});
        }
      }
      for (const [key,date] of Object.entries(item.paidOn || {})) {
        if (key!==m && date.startsWith(m)) {
          charges.push({item:forInstallment(item,key),dueDate:due(item,key),date,paid:true});
        }
      }
    }
    return charges.reverse().sort((a,b)=>b.date.localeCompare(a.date));
  }
  function summary(data, m) {
    const effective = Object.keys(data.salaries).filter(k => k <= m).sort().at(-1);
    const salary = data.salaries[effective] ?? 0;
    const records=[...data.items];
    for(const loan of data.loans || []) {
      const bill=loanBill(loan);
      if(bill) records.push(bill);
      loan.events.forEach((event,i)=>{
        if(loanCash(event)>0) records.push({id:loan.id,loan,entry:String(i),name:loan.name,
          category:'EMIs & loans',date:event.date,amount:loanCash(event),every:0,end:''});
      });
    }
    for(const plan of data.chittis || []) {
      if(plan.flexible) {
        for(const [entry,p] of Object.entries(plan.payments)) {
          records.push({id:plan.id,plan,entry,name:plan.name,category:'Chitti',
            date:p.date,amount:p.amount+p.fee,every:0,end:''});
        }
      } else records.push(chittiBill(plan));
      if(plan.payout) records.push({kind:'income',plan,id:plan.id,name:plan.name+' · Chitti payout',
        date:plan.payout.date,amount:plan.payout.amount,every:0,end:''});
    }
    const scheduled = records.filter(item => due(item,m));
    const sources = scheduled.filter(x=>x.kind==='income')
      .sort((a,b)=>due(b,m).localeCompare(due(a,m)));
    const otherIncome = sum(sources);
    const income = salary + otherIncome;
    // Entries from the original tracker have no kind and are all expenses.
    const bills = scheduled.filter(x=>x.kind!=='income' && x.every).map(x=>forInstallment(x,m))
      .sort((a,b) => due(a,m).localeCompare(due(b,m)));
    const charges = chargesIn(records,m);
    const entries = charges.map(x=>x.item);
    const daily = entries.filter(x => !x.every);
    const reserved = sum(bills.filter(x=>!x.paid.includes(m)));
    const total = sum(entries);
    const groups = Object.keys(categories).map(name => ({
      name, amount:sum(entries.filter(x => x.category === name))
    })).filter(g => g.amount).sort((a,b) => b.amount - a.amount);
    if (groups.length > 6) {
      const top = groups.filter(g => g.name !== 'Other').slice(0,5);
      groups.splice(0,groups.length,...top,{name:'Other', amount:total-sum(top)});
    }
    return {salary, effective, sources, otherIncome, income, total, left:income-total,
      daily, bills, groups, charges, reserved, paid:total-reserved,
      scheduledTotal:sum(bills), fixed:total-sum(daily), spent:sum(daily)};
  }
  function sample(today) {
    const m = today.slice(0,7);
    const data = empty();
    data.salaries[shift(m,-12)] = 8500000;
    function add(name, rupees, category, day, every=0) {
      const start = every ? shift(m, -every) : m;
      const paid = every && day < +today.slice(-2) ? [start,m] : every ? [start] : [];
      data.items.push({id:'demo'+data.items.length, name, amount:rupees*100, category,
        date:dayIn(start,day), every, end:'', paid});
    }
    add('House rent',15000,'House rent',2,1);
    add('Car EMI',10500,'EMIs & loans',5,1);
    add('Netflix',649,'Subscriptions',12,1);
    add('Mobile recharge',899,'Recharges',18,3);
    add('Health insurance',3200,'Insurance',22,12);
    add('Broadband',799,'Utilities',26,1);
    const day = back => Math.max(1,+today.slice(-2)-back);
    add('Monthly groceries',4500,'Food & dining',day(10));
    add('Metro pass',1350,'Transport',day(8));
    add('Shoes',1850,'Shopping',day(7));
    add('Dinner out',850,'Food & dining',day(4));
    add('Petrol',1400,'Transport',day(3));
    add('Amazon order',2100,'Shopping',day(2));
    add('Uber ride',320,'Transport',day(1));
    add('Groceries',1250,'Food & dining',day(0));
    return data;
  }
  const monthOK = m => typeof m === 'string' && /^(19|20|21)\d\d-(0[1-9]|1[012])$/.test(m);
  const dateOK = d => typeof d === 'string' && d.length === 10 && monthOK(d.slice(0,7)) && iso(local(d)) === d;
  const amountOK = n => Number.isSafeInteger(n) && n>=0 && n<=99999999999;
  const validRate = n => Number.isFinite(n) && n>=0 && n<=100;
  function validLoan(loan) {
    if(!loanTypes.includes(loan.type) || typeof loan.name!=='string' || !loan.name.trim() || loan.name.length>80
        || !amountOK(loan.principal) || !loan.principal || !validRate(loan.rate) || !dateOK(loan.firstDue)
        || !(loan.quote===null || amountOK(loan.quote)) || !Array.isArray(loan.events)) return false;
    try { loanState(loan); return true; } catch { return false; }
  }
  function validPlan(plan) {
    return typeof plan.name==='string' && plan.name.trim() && plan.name.length<=80
      && amountOK(plan.amount) && plan.amount>0 && dateOK(plan.date)
      && Number.isInteger(plan.members) && plan.members>=2 && plan.members<=10000
      && Number.isInteger(plan.months) && plan.months>=1 && plan.months<=1200
      && termEnd(plan.date,plan.months)
      && plan.payments && typeof plan.payments==='object' && !Array.isArray(plan.payments)
      && (plan.flexible===undefined || typeof plan.flexible==='boolean')
      && (plan.target==null || (plan.flexible && Number.isSafeInteger(plan.target) && plan.target>0 && plan.target<=99999999999*1200))
      && Object.entries(plan.payments).every(([m,p])=>(plan.flexible ? monthOK(m) || /^t[0-9-]{1,64}$/.test(m)
        : monthOK(m) && index(m)>=index(plan.date) && index(m)<index(plan.date)+plan.months)
        && p && dateOK(p.date) && amountOK(p.amount) && amountOK(p.fee))
      && (plan.payout===null || (plan.payout && dateOK(plan.payout.date) && amountOK(plan.payout.amount)));
  }
  function valid(data) {
    if (data?.version !== 1 || !data.salaries || typeof data.salaries !== 'object'
        || Array.isArray(data.salaries) || !Array.isArray(data.items)) return false;
    const ids = new Set();
    if(data.loans!==undefined && (!Array.isArray(data.loans) || !data.loans.every(loan=>{
      if(!loan || typeof loan.id!=='string' || !/^[\w-]{1,64}$/.test(loan.id) || ids.has(loan.id)) return false;
      ids.add(loan.id);
      return validLoan(loan);
    }))) return false;
    if (data.chittis!==undefined && (!Array.isArray(data.chittis) || !data.chittis.every(plan=>{
      if(!plan || typeof plan.id!=='string' || !/^[\w-]{1,64}$/.test(plan.id) || ids.has(plan.id)) return false;
      ids.add(plan.id);
      return validPlan(plan);
    }))) return false;
    return Object.entries(data.salaries).every(([m,s]) => monthOK(m) && amountOK(s)) &&
      data.items.every(x => {
        if (!x || x.plan!==undefined || x.loan!==undefined || x.entry!==undefined || typeof x.id !== 'string' || !/^[\w-]{1,64}$/.test(x.id) || ids.has(x.id)) return false;
        ids.add(x.id);
        return typeof x.name === 'string' && x.name.trim() && x.name.length<=80
          && amountOK(x.amount) && x.amount>0
          && (x.kind==='income' ? x.category===undefined && x.paid?.length===0
            : x.kind===undefined && typeof x.category==='string' && Object.hasOwn(categories,x.category))
          && dateOK(x.date) && (!x.end ? x.end==='' : dateOK(x.end) && x.end>=x.date)
          && Number.isInteger(x.every) && x.every>=0 && x.every<=120
          && (x.termMonths===undefined || (x.every===1 && x.kind!=='income' && termEnd(x.date,x.termMonths)===x.end))
          && Array.isArray(x.paid) && x.paid.every(monthOK)
          && (x.excluded===undefined || (Array.isArray(x.excluded) && x.every && x.kind!=='income'
            && x.excluded.every(m=>monthOK(m) && !x.paid.includes(m) && scheduledDate(x,m))))
          && (x.paidOn===undefined || (x.paidOn && typeof x.paidOn==='object' && !Array.isArray(x.paidOn)
            && Object.entries(x.paidOn).every(([m,d])=>x.every && x.paid.includes(m) && due(x,m) && dateOK(d))));
      });
  }
  return {categories,iso,local,shift,dayIn,sum,empty,due,next,adjacent,paymentDate,setPayment,removeInstallment,termEnd,installmentNumber,summary,sample,valid,monthOK,
    chittiBill,chittiStats,billSchedules,compareChitti,monthlyPayments,
    loanTypes,loanState,nextYear,yearlyInterest,loanCash};
})();
if (typeof module !== 'undefined') module.exports = Budget;
