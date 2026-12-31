'use strict';
const {categories,iso,local,shift,dayIn,empty,due,next,adjacent,paymentDate,setPayment,summary,sample,valid,monthOK} = Budget;
const $ = selector => document.querySelector(selector);
const dialog = $('#dialog');
const key = 'spendwise:monthly-expenses:v1';
const today = iso(new Date());
const current = today.slice(0,7);
let month = current;
let page = 'overview';
let filter = '', query = '', masked = false, allBills = false;
let demo = true, data = sample(today), blocked = false;
let toastTimer;
try {
  const saved = localStorage.getItem(key);
  if (saved !== null) {
    const parsed = JSON.parse(saved);
    if (!valid(parsed)) throw Error();
    data = parsed;
    demo = false;
  }
} catch { blocked = true; }

const escapeHTML = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon = (name, size=18) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const money = n => masked ? '₹•••••' : (n<0?'−':'')+'₹'+(Math.abs(n)/100).toLocaleString('en-IN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2});
const fmt = (date, options={day:'numeric',month:'short'}) => local(date).toLocaleDateString('en-GB',options);
const longMonth = m => fmt(m,{month:'long',year:'numeric'});
const fullDate = date => fmt(date,{day:'numeric',month:'long',year:'numeric'});
const shortDate = date => fmt(date,{day:'numeric',month:'short',year:'numeric'});
const rhythm = n => ({1:'Monthly',3:'Every 3 months',6:'Every 6 months',12:'Yearly'}[n] || `Every ${n} months`);
function scheduleLabel(item,date) {
  if(!item.termMonths) return rhythm(item.every);
  const step=date && Budget.installmentNumber(item,date.slice(0,7));
  return step?`Monthly · ${step} of ${item.termMonths}`:`Monthly · ${item.termMonths} payments`;
}
const action = (a,label,cls='',more='') => `<button type="button" class="${cls}" data-action="${a}" ${more}>${label}</button>`;
const square = (a,i,label) => action(a,icon(i,19),'square',`aria-label="${label}" title="${label}"`);
const link = (href,label='View all') => `<a href="#${href}" class="link">${label} ${icon('arrow-right',16)}</a>`;
const warning = () => demo ? '<p class="hint">Saving starts your own budget and clears the sample entries.</p>' : '';
const options = (choices, value) => Object.entries(choices).map(([k,v])=>`<option value="${escapeHTML(k)}" ${k===String(value)?'selected':''}>${escapeHTML(v)}</option>`).join('');
const categoryNames = Object.fromEntries(Object.keys(categories).map(k=>[k,k]));
const navItems = {overview:['layout-dashboard','Overview'],income:['banknote','Income'],expenses:['receipt-text','Expenses'],recurring:['repeat-2','Recurring'],chitti:['piggy-bank','Chitti'],loans:['landmark','Loans']};

function notify(message,undo) {
  const el = $('#toast');
  el.textContent = message;
  if(undo) {
    const button=document.createElement('button');
    button.type='button';
    button.textContent='Undo';
    button.onclick=undo;
    el.append(button);
  }
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>{
    el.classList.remove('visible');
    el.replaceChildren();
  },undo?10000:3500);
}

function save(updated, message, m=month, undo) {
  if (!valid(updated)) { alert('Check the dates, amounts and names and try again.'); return; }
  try {
    if(blocked) throw Error();
    localStorage.setItem(key, JSON.stringify(updated));
  } catch {
    alert('Unable to save. Check browser storage permissions and available space. Your changes were not saved.');
    return;
  }
  demo = false;
  data = updated;
  month = m;
  filter = query = '';
  dialog.close();
  render();
  notify(message,undo);
}
const editable = () => demo ? empty() : structuredClone(data);

function monthPicker() {
  return `<div class="monthPicker">
    ${square('prev','chevron-left','Previous month')}
    ${action('month',icon('calendar-days',17)+longMonth(month),'dateButton')}
    ${square('next','chevron-right','Next month')}</div>`;
}

function balance(s) {
  const status = Budget.balanceStatus(s.left,s.income);
  const label = status==='over'?'Over budget':status==='low'?(s.left?'Low balance':'Budget used up'):'Left to spend';
  const ratio = s.income ? s.left/s.income*100 : 0;
  const percent = ratio && Math.abs(ratio)<1?'&lt;1':Math.round(Math.abs(ratio));
  const stats = [
    ['arrow-down-left','Salary',s.salary,'salary'],
    ['banknote','Other income',s.otherIncome,'income'],
    ['repeat-2','Recurring bills',s.fixed,'recurring'],
    ['receipt-text','Daily expenses',s.spent,'expenses']
  ];
  return `<section class="hero ${status}">
    <div class="eyebrow">${label}
      ${square('mask',masked?'eye-off':'eye',masked?'Show amounts':'Hide amounts')}</div>
    <div class="amount ${money(s.left).length>9?'long':''}">${money(s.left)}</div>
    ${!s.income ? action('salary','Set monthly salary '+icon('arrow-right',15),'salaryLink') :
      `<span class="pill">${percent}% ${status==='over'?'over income':'remaining'}</span>`}
    <div class="bar"><div style="width:${Math.max(0,ratio)}%"></div></div>
    <div class="stats ${stats.some(([, , value])=>money(value).length>9)?'long':''}">${stats.map(([i,title,value,a])=>
      action(a,`<span>${icon(i,16)}${title} ${a==='salary'?icon('pencil',13):''}</span><strong>${money(value)}</strong>`,'stat')).join('')}
    </div></section>`;
}

function breakdown(s) {
  let start = 0;
  const arcs = s.groups.map(({name,amount})=>{
    const part = amount/s.total*100;
    const gap = s.groups.length>1?Math.min(part*.2,.58):0;
    const arc = `<circle cx="100" cy="100" r="85" pathLength="100" fill="none" stroke-width="26"
      stroke="${categories[name][1]}" stroke-dasharray="${part-gap} ${100-part+gap}" stroke-dashoffset="${-start}"/>`;
    start += part;
    return arc;
  }).join('');
  return `<section class="breakdown"><h2>Spending breakdown</h2>
    <div class="chart">
      <div class="donut ${money(s.total).length>9?'long':''}">
        <svg viewBox="0 0 200 200" aria-hidden="true"><g transform="rotate(-90 100 100)">
          <circle cx="100" cy="100" r="85" stroke-width="26" stroke="${s.total?'#fff':'#eef2f4'}" fill="none"/>${arcs}</g></svg>
        <div><small>Total expenses</small><b>${money(s.total)}</b></div>
      </div>
      <div class="legend">${s.groups.map(({name,amount})=>
        `<div><i style="background:${categories[name][1]}"></i>${escapeHTML(name)}<b>${money(amount)}</b></div>`).join('') ||
        '<p>Add a bill or expense to see your totals by category.</p>'}</div>
    </div>
    <div class="split"><span>Paid <b>${money(s.paid)}</b></span><span>Reserved <b>${money(s.reserved)}</b></span></div>
  </section>`;
}

function badge(item) {
  let [symbol,color] = categories[item.category];
  if (/grocer/i.test(item.name)) symbol = 'shopping-cart';
  if (/petrol|fuel/i.test(item.name)) symbol = 'fuel';
  if (/broadband|wi-fi/i.test(item.name)) symbol = 'wifi';
  return `<span class="badge" style="--tint:${color}">${icon(symbol,20)}</span>`;
}

function expenseRow({item,dueDate,date,paid}) {
  const info = item.every ? ' · '+(paid?'Paid':'Reserved')+(date!==dueDate?' · Due '+shortDate(dueDate):'') : '';
  const cmd=item.person?'personEntry':item.loan?'loanPayment':item.plan?.flexible?'editTransfer':item.every?'bill':'edit';
  return action(cmd,`${badge(item)}
    <span class="label">${escapeHTML(item.name)}<small>${escapeHTML(item.category)}${info}</small></span>
    <span class="when">${fmt(date)}</span><b>${masked?'':'−'}${money(item.amount)}</b>`,'row expense',`data-id="${item.id}" data-date="${dueDate}" data-entry="${item.entry??''}"`);
}

function incomePage(s) {
  const salary = action('salary',`<span class="badge" style="--tint:#128d7d">${icon('wallet',20)}</span>
    <span class="label">Take-home salary<small>Monthly</small></span><b>${money(s.salary)}</b>${icon('pencil',16)}`,'row');
  const sources = s.sources.map(item=>action(item.person?'personEntry':item.plan?'payout':'edit',`<span class="badge" style="--tint:#128d7d">${icon('banknote',20)}</span>
    <span class="label">${escapeHTML(item.name)}<small>${item.every?rhythm(item.every):'One time'} · ${fmt(due(item,month))}</small></span>
    <b>${money(item.amount)}</b>${icon('pencil',16)}`,'row',`data-id="${item.id}" data-entry="${item.entry??''}"`)).join('');
  return `<section class="list full incomeList">
    <div class="sectionHead"><h2>Total income · ${money(s.income)}</h2></div>
    ${salary}
    <h3>Other sources of income · ${money(s.otherIncome)}</h3>
    ${sources || `<p>Add money you receive outside your salary, such as a share of the rent. Record the full rent under Expenses.</p>
      ${action('newIncome',icon('plus',16)+' Add other income','link')}`}
    </section>`;
}

function billRow(item, date, compact=false) {
  if(date && item.loan) item=Budget.forInstallment(item,date.slice(0,7));
  const paid = date && item.paid.includes(date.slice(0,7));
  const label = !date?'Ended':paid?'Paid':date<today?'Overdue':date===today?'Due today':'Pending';
  const when = date ? `<span class="tile"><small>${fmt(date,{month:'short'})}</small>${date.slice(-2)}</span>` : badge(item);
  const paidOn = date && item.paidOn?.[date.slice(0,7)];
  const details = scheduleLabel(item,date)+(date && date.slice(0,4)!==month.slice(0,4)?' · '+date.slice(0,4):'')
    +(paidOn?' · Paid '+shortDate(paidOn):'');
  const status = `<span class="status ${paid?'paid':date && date<today?'late':''}">${label}</span>`;
  return action('bill',`${when}<span class="label">${escapeHTML(item.name)}<small>${details}</small></span>
    ${compact?'':status}<b>${money(item.amount)}</b>${icon('chevron-right',16)}`,
    'row bill',`data-id="${item.id}" data-date="${date||''}"`);
}

function emptyState(bills) {
  return `<div class="empty">${icon(bills?'calendar-clock':'receipt-text',28)}
    <b>${bills?'No bills scheduled':'No expenses found'}</b>
    ${action(bills?'newBill':'new',bills?'Add a recurring bill':'Add an expense','link')}</div>`;
}

function overview(s) {
  const from = month+'-01';
  const upcoming = Budget.billSchedules(data).map(x=>[x,next(x,from)]).filter(([,d])=>d)
    .sort((a,b)=>a[1].localeCompare(b[1])).slice(0,5);
  const overdue = s.bills.filter(x=>due(x,month)<today && !x.paid.includes(month));
  return `<div class="grid">
    ${balance(s)}${breakdown(s)}
    <section class="list"><div class="sectionHead"><h2>Monthly expenses</h2>${link('expenses')}</div>
      ${s.charges.slice(0,5).map(expenseRow).join('') || emptyState(false)}</section>
    <section class="list"><div class="sectionHead"><h2>Unpaid bills</h2>${link('schedules')}</div>
      ${overdue.length && month===current?link('recurring',overdue.length+' overdue this month'):''}
      ${upcoming.map(([x,d])=>billRow(x,d,true)).join('') || emptyState(true)}</section>
    ${Loans.suggestions()}
  </div>`;
}

function listRows(s) {
  if (page==='expenses') return s.charges.filter(({item:x}) => (!filter || filter===x.category)
    && (x.name+' '+x.category).toLowerCase().includes(query.trim().toLowerCase())).map(expenseRow).join('') || emptyState(false);
  if (!allBills) return s.bills.map(x=>billRow(x,due(x,month))).join('') || emptyState(true);
  return Budget.billSchedules(data).map(x=>[x,x.loan?Budget.loanState(x.loan).dueDate:next(x,month+'-01')])
    .sort((a,b)=>(a[1]||'z').localeCompare(b[1]||'z')).map(([x,d])=>billRow(x,d)).join('') || emptyState(true);
}

function list(s) {
  const bills = page==='recurring';
  const tools = bills ? `<div class="toggle">${action('thisMonth','Selected month',allBills?'':'selected')}
    ${action('all','All schedules',allBills?'selected':'')}</div>` :
    `<div class="filters"><label class="search">${icon('search')}<input id="search" placeholder="Search expenses" aria-label="Search expenses" value="${escapeHTML(query)}"></label>
    <select id="filter" aria-label="Filter categories">${options({'':'All categories',...categoryNames},filter)}</select></div>`;
  return `<section class="list full"><div class="sectionHead"><h2>${bills && allBills?'Next installments':(bills?'Bills due':'Total expenses')+' · <span class="outflow">'+money(bills?s.scheduledTotal:s.total)+'</span>'}</h2>
    ${tools}</div>
    ${bills?'<p>Choose a bill to record a payment. Unpaid bills reserve money in their due month. Paid bills count in the month you paid them.</p>':''}
    <div id="rows">${listRows(s)}</div></section>`;
}

function render() {
  const s = summary(data,month);
  $('#nav').innerHTML = Object.entries(navItems).map(([k,[i,label]])=>
    `<a href="#${k}" ${(page==='people'?'loans':page)===k?'aria-current="page"':''}>${icon(i)}${label}</a>`).join('');
  $('#actions').innerHTML = (demo?action('salary','<span>Sample data</span> Set up budget '+icon('arrow-right',15),'setup'):
    action('salary',icon('wallet',17)+' Salary','salaryBtn')) + square('settings','settings','Settings');
  const title = {overview:'Monthly overview',income:'Income',expenses:'Expenses',recurring:'Recurring bills',chitti:'Chitti',loans:'Loans',people:'Loans'}[page];
  const [cmd,label] = {income:['newIncome','Add income'],recurring:['newBill','Add bill'],
    chitti:['newPlan','Add chitti'],loans:['newLoan','Add loan'],people:['newPerson','Add transfer']}[page] || ['new','Add expense'];
  const views={overview,income:incomePage,expenses:list,recurring:list,chitti:Chitti.page,loans:Loans.page,people:People.page};
  document.title = 'Spendwise · '+title;
  $('#main').innerHTML = `${blocked?'<p class="warning">Browser storage is unavailable or unreadable. Saving is disabled to protect your data.</p>':''}
    <div class="toolbar"><h1>${title}</h1>
      ${page==='loans'||page==='people'?'':monthPicker()}
      ${page==='overview'?action('newIncome',icon('plus',20)+'Add income','secondary quickIncome'):''}
      ${action(cmd,icon('plus',20)+label,'primary')}</div>
    ${views[page](s)}
    <footer>${icon('lock-keyhole',14)} ${demo?'Sample data · Set up your budget to start tracking':'Saved in this browser only'} ${action('settings','Backup & restore','link')}</footer>`;
  if(page==='expenses') {
    $('#search').oninput = e => {query=e.target.value; $('#rows').innerHTML=listRows(s);};
    $('#filter').onchange = e => {filter=e.target.value; $('#rows').innerHTML=listRows(s);};
  }
}

function modal(title,body,submit) {
  dialog.innerHTML = `<form>
    <div class="sectionHead"><h2 id="heading">${title}</h2>${square('close','x','Close')}</div>
    ${body}</form>`;
  dialog.querySelector('form').onsubmit = event=>{
    event.preventDefault();
    if (submit) submit(Object.fromEntries(new FormData(event.target)));
  };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
  const field = dialog.querySelector('input:not([type=file])');
  if (field && field.name!=='paidOn') field.focus();
}
const submitBtn = text => `<button type="submit" class="primary">${text}</button>`;
const monthField = (value,label='Month')=> `<label>${label}<input name="month" type="month" required min="1900-01" max="2199-12" value="${value}"></label>`;
const amountField = (value,label='Amount') => `<label>${label} (₹)<input name="amount" inputmode="decimal" type="number" min="${label==='Amount'?'0.01':'0'}" max="999999999.99" step="0.01" placeholder="0.00" required value="${value==null?'':value/100}"></label>`;

function salaryForm() {
  const s = summary(data,month);
  modal(demo?'Set up your budget':'Monthly salary',`
    ${amountField(demo?null:s.salary,'Take-home salary')}
    ${monthField(month,'Starting month')}
    <p>This amount repeats each month until the next salary change. You can set a new amount for any month.</p>
    ${warning()}
    ${submitBtn(demo?'Start tracking':'Save salary')}
    ${demo?'':`<details><summary>Salary history</summary>${Object.entries(data.salaries).sort().reverse().map(([m,n])=>
      `<div class="history">${longMonth(m)}<b>${money(n)}</b>${action('removeSalary',icon('trash-2',16),'square',`aria-label="Delete salary change for ${m}" data-date="${m}"`)}</div>`).join('')||'<p>No salary set.</p>'}</details>`}
  `, values=>{
    const updated=editable();
    updated.salaries[values.month] = Math.round(Number(values.amount)*100);
    const first=demo;
    save(updated,'Salary saved',values.month);
    if(first && !demo) {
      modal('Your budget is ready',`<p>Add other income and recurring bills such as house rent, EMIs or subscriptions.</p>
        ${action('newBill','Add a recurring bill','primary')}
        ${action('newIncome','Add other income','secondary')}
        ${action('dashboard','Go to dashboard','secondary')}`);
    }
  });
}

function entryForm(item=null, recurring=false, income=item?.kind==='income', installment='') {
  const every = item?.every ?? (recurring?1:0);
  const cycle = [0,1,3,6,12].includes(every)?every:'custom';
  const presets=[3,6,9,12,18,24,36,48,60];
  const term=item?.termMonths;
  const duration=term ? (presets.includes(term)?term:'custom') : 'open';
  const label = income?'other income':every?'bill':'expense';
  modal(item?(demo?'Use sample '+label:'Edit '+label):'Add '+label,`
    ${!item && !income?`<div class="formActions">${action('rent',icon('house',16)+' House rent','rentPreset')}${action('openChitti',icon('piggy-bank',16)+' Chitti','rentPreset')}</div>`:''}
    <label>${income?'Source of income':'Name'}<input name="title" maxlength="80" placeholder="${income?'e.g. Rent contribution':every?'e.g. Car EMI':'e.g. Groceries'}" required pattern=".*\\S.*" value="${escapeHTML(item?.name||'')}"></label>
    <div class="${income?'':'pair'}">
      ${amountField(item?.amount)}
      ${income?'':`<label>Category<select name="category" required>${options(categoryNames,item?.category||(every?'EMIs & loans':'Food & dining'))}</select></label>`}
    </div>
    ${income?'':`<div id="termFields">
      <label><span id="termTitle">EMI duration</span><select name="duration">
        <option value="open">Ongoing or set end date</option>
        ${presets.map(n=>`<option value="${n}" ${n===duration?'selected':''}>${n} months</option>`).join('')}
        <option value="custom" ${duration==='custom'?'selected':''}>Custom months</option>
      </select></label>
      <label id="customTerm">Number of months<input name="months" type="number" inputmode="numeric" min="1" step="1" required placeholder="e.g. 8" value="${duration==='custom'?term:''}"></label>
    </div>`}
    <label id="frequency">${income?'Repeat':'Payment frequency'}<select name="cycle">${options({0:'Does not repeat',1:'Monthly',3:'Once per quarter',6:'Twice a year',12:'Yearly',custom:'Custom interval'},cycle)}</select></label>
    <label id="custom">Repeat every (months)<input name="interval" type="number" min="1" max="120" required value="${every||2}"></label>
    <div id="dates">
      <label><span id="dateLabel">Date</span><input name="date" required type="date" min="1900-01-01" max="2199-12-31" value="${item?.date || (month===current?today:month+'-01')}"></label>
      <label id="end">End date (optional)<input name="end" type="date" max="2199-12-31" value="${item?.end||''}"></label>
    </div>
    <div id="schedulePreview" class="hint" aria-live="polite" hidden></div>
    ${!income && (!item?.every || demo)?`<label id="already" class="checkLine">
      <input type="checkbox" name="alreadyPaid">First installment already paid</label>
      <label id="firstPaid">Payment date<input name="firstPaidOn" type="date" required min="1900-01-01" max="2199-12-31"></label>`:''}
    <p id="explain">${income?'This amount counts toward your budget in each scheduled month.':'Enter the amount per payment. Shorter months use their last day if needed.'}${item?.every?' Editing affects the entire series. To keep past installments, set an end date and add a new entry.':''}</p>
    ${warning()}
    <div class="formActions">${item && !demo?action('remove',icon('trash-2',17)+(item.every?' Delete series':' Delete'),'danger',`data-id="${item.id}"`):''}
    ${submitBtn(item && !demo?'Save changes':'Save '+label)}</div>`, v=>{
      const updated = editable();
      const months = v.duration==='custom'?Number(v.months):Number(v.duration)||0;
      const n = months?1:v.cycle==='custom'?Number(v.interval):Number(v.cycle);
      const record = {id:item && !demo?item.id:crypto.getRandomValues(new Uint32Array(4)).join('-'), name:v.title.trim(), amount:Math.round(+v.amount*100),
        date:v.date,every:n,end:n?v.end:'',paid:[]};
      if(income) record.kind='income';
      else record.category=v.category;
      if(months) {
        record.termMonths=months;
        record.end=Budget.termEnd(v.date,months);
        if(!record.end) return alert('Choose a duration that ends by December 2199.');
      }
      if (item && !demo) {
        if(n && item.excluded) record.excluded=item.excluded.filter(m=>due(record,m));
        record.paid = n?item.paid.filter(m=>due(record,m)):[];
        const lost=item.paid.length-record.paid.length;
        if(lost && !confirm(`This change removes ${lost} recorded payment(s) outside the new schedule. Continue?`)) return;
        if(item.paidOn) record.paidOn=Object.fromEntries(Object.entries(item.paidOn).filter(([m])=>record.paid.includes(m)));
        updated.items[updated.items.findIndex(x=>x.id===item.id)] = record;
      } else updated.items.push(record);
      const start=record.date.slice(0,7);
      if(v.alreadyPaid) setPayment(record,start,v.firstPaidOn);
      const viewed=installment.slice(0,7) || month;
      const keepView=item && !demo && item.date===record.date && item.every===n && due(record,viewed);
      const target = v.alreadyPaid ? v.firstPaidOn.slice(0,7) : keepView ? viewed : start;
      const dest = income?'income':n && page==='recurring' && (!v.alreadyPaid || start===target)?'recurring':'expenses';
      save(updated,(income?'Income saved':n?'Bill saved':'Expense saved')+' · '+longMonth(target),target);
      if(!dialog.open && page!=='overview' && (page!==dest || allBills)) location.hash=dest;
    });
  const fields = dialog.querySelector('form').elements;
  function refresh() {
    const repeat = fields.cycle.value!=='0';
    const fixed = !income && repeat && fields.duration.value!=='open';
    if(!income) {
      fields.duration.disabled=$('#termFields').hidden=!repeat;
      $('#termTitle').textContent=fields.category.value==='EMIs & loans'?'EMI duration':'Monthly payment duration';
      fields.months.disabled=$('#customTerm').hidden=!fixed || fields.duration.value!=='custom';
      if(fixed) fields.cycle.value='1';
    }
    $('#frequency').hidden=fixed;
    fields.interval.disabled = $('#custom').hidden = fields.cycle.value!=='custom';
    $('#dateLabel').textContent = repeat?(income?'First payment date':'First due date'):'Date';
    $('#dates').className = repeat && !fixed?'pair':'';
    if(!item || demo) dialog.querySelector('[type="submit"]').textContent=income?'Save income':repeat?'Save bill':'Save expense';
    fields.end.disabled = $('#end').hidden = !repeat || fixed;
    $('#explain').hidden = (!repeat || fixed) && !item?.every;
    fields.end.min = fields.date.value;
    const preview=$('#schedulePreview');
    preview.hidden=true;
    if(fixed) {
      const count=Number(fields.duration.value==='custom'?fields.months.value:fields.duration.value);
      const last=Budget.termEnd(fields.date.value,count);
      const amount=Math.round(Number(fields.amount.value)*100);
      preview.hidden=false;
      const removed=last && item?.excluded?.filter(m=>m>=fields.date.value.slice(0,7) && m<=last.slice(0,7)).length || 0;
      const payments=count-removed;
      preview.innerHTML=last?`<b>${payments} monthly payment${payments===1?'':'s'}${amount>0?' of '+money(amount):''}</b>
        <br>${removed?removed+' deleted · Term ends':'Last payment on'} ${fullDate(last)}${amount>0?' · Total '+money(amount*payments):''}`:
        'Enter the first due date and number of months. Payments are monthly.';
    } else if(!income && repeat && fields.cycle.value!=='1') {
      const spacing=Number(fields.cycle.value==='custom'?fields.interval.value:fields.cycle.value);
      if(spacing>1 && Number.isInteger(spacing)) {
        preview.hidden=false;
        preview.textContent=`One payment every ${spacing} months. For monthly installments, choose a duration above.`;
      }
    }
    if(fields.alreadyPaid) {
      fields.alreadyPaid.disabled=$('#already').hidden=!repeat;
      fields.firstPaidOn.disabled=$('#firstPaid').hidden=!repeat || !fields.alreadyPaid.checked;
      if(!fields.firstPaidOn.value || fields.firstPaidOn.value===fields.date.dataset.last) fields.firstPaidOn.value=fields.date.value;
      fields.date.dataset.last=fields.date.value;
    }
  }
  fields.cycle.onchange=fields.date.onchange=refresh;
  fields.date.oninput=fields.amount.oninput=fields.interval.oninput=refresh;
  if(!income) {
    fields.duration.onchange=fields.months.oninput=refresh;
    fields.category.onchange=()=>{
      if(fields.category.value==='Chitti') {
        fields.category.value=item?.category || (every?'EMIs & loans':'Food & dining');
        if(confirm('Open the Chitti tab to track monthly contributions? Unsaved changes in this form will be lost.')) location.hash='chitti';
        return;
      }
      if(!item && fields.category.value==='House rent') return presetRent();
      if(fields.category.value==='EMIs & loans' && fields.cycle.value==='0') fields.cycle.value='1';
      refresh();
    };
  }
  if(fields.alreadyPaid) fields.alreadyPaid.onchange=refresh;
  function presetRent() {
    fields.category.value='House rent';
    if(!fields.title.value.trim()) fields.title.value='House rent';
    fields.cycle.value='1';
    fields.duration.value='open';
    refresh();
    fields.amount.focus();
  }
  if(!item && !income) dialog.querySelector('.rentPreset').onclick=presetRent;
  refresh();
}

function showBill(item,date) {
  const m = date?.slice(0,7);
  const paid = item.paid.includes(m);
  const recorded = item.paidOn?.[m];
  const attrs = d => `data-date="${d || ''}" data-id="${item.id}"`;
  function nearby(direction) {
    const day = adjacent(item,m,direction);
    if (!day) return '<span></span>';
    const prev=direction<0;
    const text=prev?icon('chevron-left',15)+shortDate(day):shortDate(day)+icon('chevron-right',15);
    return action('bill',text,'link',attrs(day)+` aria-label="${prev?'Previous':'Next'} installment, ${fullDate(day)}"`);
  }
  function record(key,paidOn) {
    const updated=structuredClone(data);
    setPayment(updated.items.find(x=>x.id===item.id),key,paidOn);
    const target=paidOn?.slice(0,7) || key;
    if (demo) {
      data=updated;
      month=target;
      dialog.close();
      render();
      notify('Sample payment updated');
      return;
    }
    save(updated,paidOn?'Paid on '+shortDate(paidOn):'Marked unpaid · '+longMonth(key),target);
    if (!dialog.open && key!==target && page==='recurring') location.hash='expenses';
    else if (!dialog.open && allBills) location.hash='recurring';
  }
  modal('Bill details',`<div class="billDetail">${badge(item)}<span class="label">${escapeHTML(item.name)}
    <small>${escapeHTML(item.category)} · ${scheduleLabel(item,date)}</small></span><b>${money(item.amount)}</b></div>
    ${date?`<div class="installment">
      <div>Due on ${fullDate(date)}<span class="status ${paid?'paid':''}">${paid?'Paid':'Unpaid'}</span></div>
      <div>${nearby(-1)}${nearby(1)}</div>
    </div>
    ${paid && !recorded?'<p>Only the paid status was saved. The due date is used until you enter the actual date.</p>':''}
    <label>Payment date<input required name="paidOn" type="date" min="1900-01-01" max="2199-12-31" value="${recorded || date}"></label>
    <div id="paymentHint"></div>
    ${demo?'<p class="hint">This is a sample bill. Payment changes are temporary.</p>':''}
    <button type="submit" class="primary" data-action="pay">${icon('check')} ${paid?'Save payment date':'Mark paid'}</button>
    ${paid?action('unpay','Mark unpaid','link'):''}`:'<p>No future unpaid bills. Select a past month in Recurring to see earlier payments.</p>'}
    <p class="scheduleDates">Starts ${fullDate(item.date)}${item.end?' · Ends '+fullDate(item.end):''}</p>
    <div class="billActions">
      ${action('deleteBill',icon('trash-2',17)+' Delete','danger',attrs(date))}
      ${action('edit',demo?'Use this bill':'Edit schedule','secondary',attrs(date))}
    </div>`,v=>{
      if(date) record(v.applyTo || m,v.paidOn);
    });
  if(!date) return;
  if(paid) dialog.querySelector('[data-action="unpay"]').onclick=()=>record(m,null);
  const input=dialog.querySelector('[name="paidOn"]');
  function updateHint() {
    const key=input.value.slice(0,7);
    const hint=$('#paymentHint');
    hint.innerHTML='';
    if(!monthOK(key)) return;
    const other=due(item,key);
    if(key!==m && !paid && other && !item.paid.includes(key)) {
      hint.innerHTML=`<label>Which installment did you pay?
        <select name="applyTo" required>${options({'':'Choose installment',[key]:fullDate(other),[m]:fullDate(date)},'')}</select></label>
        <p>The payment counts in ${longMonth(key)}. The other installment stays unpaid.</p>`;
    } else if(key!==m) {
      hint.innerHTML=`<p>The ${longMonth(m)} installment counts in ${longMonth(key)} only.${other?' That month has its own separate installment.':''}</p>`;
    } else {
      hint.innerHTML=`<p>Counts once in ${longMonth(m)}. Other installments stay unchanged.</p>`;
    }
  }
  input.oninput=updateHint;
  updateHint();
}

function deleteEntry(item,date) {
  const before=data;
  const updated=structuredClone(data);
  if(date) Budget.removeInstallment(updated.items.find(x=>x.id===item.id),date.slice(0,7));
  else updated.items=updated.items.filter(x=>x.id!==item.id);
  const message=date?`Deleted ${shortDate(date)} installment`:item.every?'Schedule deleted':'Entry deleted';
  if(demo) {
    data=updated;
    dialog.close();
    render();
    notify(message,()=>{data=before; render(); notify('Restored');});
  } else {
    save(updated,message,month,()=>save(before,'Restored'));
  }
}

function confirmBillDeletion(item,date) {
  const m=date?.slice(0,7);
  const paid=m && item.paid.includes(m);
  const paidDate=paid && item.paidOn?.[m];
  modal('Delete bill?',`
    <div class="billDetail">${badge(item)}<span class="label">${escapeHTML(item.name)}
      <small>${escapeHTML(item.category)} · ${rhythm(item.every)}</small></span><b>${money(item.amount)}</b></div>
    ${date?`<label class="deleteChoice"><input type="radio" name="scope" value="one" checked>
      <span>Only ${fullDate(date)}<small>${paid?'Also removes the payment'+(paidDate?' from '+fullDate(paidDate):'')+'. ':''}All other installments stay unchanged.</small></span></label>`:''}
    <label class="deleteChoice"><input type="radio" name="scope" value="all" ${date?'':'checked'}>
      <span>Entire schedule<small>Removes every installment, including past payments and future bills.</small></span></label>
    <div class="billActions">
      ${action('bill','Cancel','secondary',`data-id="${item.id}" data-date="${date || ''}"`)}
      <button type="submit" class="primary confirmDelete"></button>
    </div>`,v=>deleteEntry(item,v.scope==='one'?date:null));
  const form=dialog.querySelector('form');
  form.onchange=()=>{
    form.querySelector('.confirmDelete').textContent=form.elements.scope.value==='one'?'Delete installment':'Delete schedule';
  };
  form.onchange();
}

function settings() {
  modal('Settings',`
    ${action('salary',icon('wallet')+' Monthly salary '+icon('chevron-right'),'secondary')}
    <h3>Local data</h3>
    <p>Your entries stay in this browser on this device. Clearing site data removes them. Export a backup before switching devices or clearing data. Keep the file private.</p>
    ${demo?'<p class="hint">You’re viewing sample data. Set up your budget or restore a saved backup.</p>':action('export',icon('download')+' Export backup','primary')}
    ${action('import',icon('upload')+' Restore backup','secondary')}
    <input hidden type="file" id="restore" accept=".json,application/json">
    <details><summary>How is the balance calculated?</summary>
    <p>Left to spend is your salary plus other income for the month, minus one-time expenses, payments made this month and unpaid bills due this month. An early or late payment counts only in its payment month. Avoid recording them again as expenses. Unused money doesn’t carry forward.</p>
    <p>Monthly chittis and loan installments reserve money on their due dates. Annual interest is reserved for the next renewal. Flexible plans count only recorded payments. Savings suggestions never change your balance.</p>
    <p>The chart combines smaller categories under Other when there are more than six categories. Unpaid bills show the next unpaid date per schedule from the start of the selected month.</p></details>`);
  $('#restore').onchange = async e=>{
    const file=e.target.files[0];
    if(!file) return;
    try {
      const backup=JSON.parse(await file.text());
      if (!valid(backup)) throw Error();
      if(confirm(`Restore ${backup.items.length} entries, ${backup.chittis?.length || 0} chitti plans, ${backup.loans?.length || 0} loans, ${backup.people?.length || 0} personal transfers and ${Object.keys(backup.salaries).length} salary records? This will replace the budget in this browser.`))
        save(backup,'Backup restored');
    } catch { alert('Invalid Spendwise backup. No changes made.'); }
    e.target.value='';
  };
}

function navigate(){
  const route=location.hash.slice(1);
  allBills=route==='schedules';
  page=allBills?'recurring':route==='people'||Object.hasOwn(navItems,route)?route:'overview';
  filter=query='';
  dialog.close();
  render();
  window.scrollTo(0,0);
}

document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-action]');
  if (!button) return;
  const {action:a,id,date} = button.dataset;
  const item=data.items.find(x=>x.id===id);
  const plan=data.chittis?.find(x=>x.id===id);
  const loan=data.loans?.find(x=>x.id===id);
  const person=data.people?.find(x=>x.id===id);
  if(person || a==='newPerson') return People.handle(a,person,button);
  if(loan || a==='newLoan'||a==='loanCalendar') return Loans.handle(a,loan,button);
  if(plan || a==='newPlan' || a==='openChitti') return Chitti.handle(a,plan,date,button);
  switch(a){
    case 'dashboard': location.hash='overview'; dialog.close(); return;
    case 'pay': case 'unpay': return;
    case 'close': return dialog.close();
    case 'new': return entryForm();
    case 'newBill': return entryForm(null,true);
    case 'newIncome': return entryForm(null,false,true);
    case 'edit': return entryForm(item,false,item.kind==='income',date);
    case 'bill': return showBill(item,date);
    case 'deleteBill': return confirmBillDeletion(item,date);
    case 'salary': return salaryForm();
    case 'settings': return settings();
    case 'all': case 'thisMonth': location.hash=a==='all'?'schedules':'recurring'; return;
    case 'income': case 'expenses': case 'recurring': location.hash=a; return;
    case 'mask': masked=!masked; break;
    case 'next': case 'prev': {
      const m = shift(month,a==='next'?1:-1);
      if(monthOK(m)) month=m;
      break;
    }
    case 'month': return modal('Choose month',monthField(month)+submitBtn('View month')+
      action('today','Go to this month','secondary'),v=>{
        if(monthOK(v.month)){ month=v.month; dialog.close(); render(); }
      });
    case 'today': month=current; dialog.close(); break;
    case 'remove': {
      if(!confirm(item.every?'Delete this entire schedule, including past entries?':item.kind==='income'?'Delete this income entry?':'Delete this expense?')) return;
      return deleteEntry(item);
    }
    case 'removeSalary': {
      if(!confirm('Remove the salary change for '+longMonth(date)+'?')) return;
      const updated=editable();
      delete updated.salaries[date];
      return save(updated,'Salary updated');
    }
    case 'import': return $('#restore').click();
    case 'export': {
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      a.download='spendwise-'+today+'.json';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),5000);
      return;
    }
  }
  render();
});
window.addEventListener('hashchange',navigate);
window.addEventListener('storage',event=>{if(event.key===key || !event.key) location.reload();});
navigate();
