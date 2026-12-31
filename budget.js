'use strict';
// Money is stored as integer paise. Dates are local calendar strings, never UTC instants.
const Budget = (() => {
  const categories = {
    'House rent': ['house', '#128d7d'],
    Housing: ['house', '#4296b0'],
    'EMIs & loans': ['landmark', '#6488e9'],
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

  // Always use the original day. An EMI due on Jan 31 moves to Feb 28/29, then Mar 31.
  function due(item, m) {
    const span = index(m) - index(item.date);
    if (span < 0 || (span && (!item.every || span % item.every))) return null;
    const date = dayIn(m, +item.date.slice(-2));
    return item.end && date > item.end ? null : date;
  }
  function next(item, from) {
    if (!item.every) return null;
    const first = Math.max(0, Math.ceil((index(from)-index(item.date)) / item.every));
    for (let i = first; i <= first + item.paid.length + 1; i++) {
      const m = shift(item.date, i * item.every);
      if (m.length !== 7) return null;
      const date = due(item,m);
      if (!date) return null;
      if (date >= from && !item.paid.includes(m)) return date;
    }
    return null;
  }
  function summary(data, m) {
    const effective = Object.keys(data.salaries).filter(k => k <= m).sort().at(-1);
    const salary = data.salaries[effective] ?? 0;
    const scheduled = data.items.filter(item => due(item,m));
    const sources = scheduled.filter(x=>x.kind==='income')
      .sort((a,b)=>due(b,m).localeCompare(due(a,m)));
    const otherIncome = sum(sources);
    const income = salary + otherIncome;
    // Entries from the original tracker have no kind and are all expenses.
    const entries = scheduled.filter(x=>x.kind!=='income');
    const bills = entries.filter(x => x.every).sort((a,b) => due(a,m).localeCompare(due(b,m)));
    const daily = entries.filter(x => !x.every).reverse().sort((a,b) => b.date.localeCompare(a.date));
    const total = sum(entries);
    const groups = Object.keys(categories).map(name => ({
      name, amount:sum(entries.filter(x => x.category === name))
    })).filter(g => g.amount).sort((a,b) => b.amount - a.amount);
    if (groups.length > 6) {
      const top = groups.filter(g => g.name !== 'Other').slice(0,5);
      groups.splice(0,groups.length,...top,{name:'Other', amount:total-sum(top)});
    }
    return {salary, effective, sources, otherIncome, income, total, left:income-total,
      daily, bills, groups, fixed:sum(bills), spent:sum(daily)};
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
  function valid(data) {
    if (data?.version !== 1 || !data.salaries || typeof data.salaries !== 'object'
        || Array.isArray(data.salaries) || !Array.isArray(data.items)) return false;
    const ids = new Set();
    return Object.entries(data.salaries).every(([m,s]) => monthOK(m) && amountOK(s)) &&
      data.items.every(x => {
        if (!x || typeof x.id !== 'string' || !/^[\w-]{1,64}$/.test(x.id) || ids.has(x.id)) return false;
        ids.add(x.id);
        return typeof x.name === 'string' && x.name.trim() && x.name.length<=80
          && amountOK(x.amount) && x.amount>0
          && (x.kind==='income' ? x.category===undefined && x.paid?.length===0
            : x.kind===undefined && typeof x.category==='string' && Object.hasOwn(categories,x.category))
          && dateOK(x.date) && (!x.end ? x.end==='' : dateOK(x.end) && x.end>=x.date)
          && Number.isInteger(x.every) && x.every>=0 && x.every<=120
          && Array.isArray(x.paid) && x.paid.every(monthOK);
      });
  }
  return {categories,iso,local,shift,dayIn,sum,empty,due,next,summary,sample,valid,monthOK};
})();
if (typeof module !== 'undefined') module.exports = Budget;
