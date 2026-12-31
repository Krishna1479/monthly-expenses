'use strict';
const {categories,iso,local,shift,dayIn,empty,due,next,summary,sample,valid,monthOK} = Budget;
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
const rhythm = n => ({1:'Monthly',3:'Every 3 months',6:'Every 6 months',12:'Yearly'}[n] || `Every ${n} months`);
const action = (a,label,cls='',more='') => `<button type="button" class="${cls}" data-action="${a}" ${more}>${label}</button>`;
const square = (a,i,label) => action(a,icon(i,19),'square',`aria-label="${label}" title="${label}"`);
const link = (href,label='View all') => `<a href="#${href}" class="link">${label} ${icon('arrow-right',16)}</a>`;
const warning = () => demo ? '<p class="hint">Saving starts your own budget and clears the sample entries.</p>' : '';
const options = (choices, value) => Object.entries(choices).map(([k,v])=>`<option value="${escapeHTML(k)}" ${k===String(value)?'selected':''}>${escapeHTML(v)}</option>`).join('');
const categoryNames = Object.fromEntries(Object.keys(categories).map(k=>[k,k]));
const navItems = {overview:['layout-dashboard','Overview'],income:['banknote','Income'],expenses:['receipt-text','Expenses'],recurring:['repeat-2','Recurring']};

function notify(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>el.classList.remove('visible'),3500);
}

function save(updated, message, m=month) {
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
  notify(message);
}
const editable = () => demo ? empty() : structuredClone(data);

function monthPicker() {
  return `<div class="monthPicker">
    ${square('prev','chevron-left','Previous month')}
    ${action('month',icon('calendar-days',17)+longMonth(month),'dateButton')}
    ${square('next','chevron-right','Next month')}</div>`;
}

function balance(s) {
  const ratio = s.income ? Math.max(0,s.left/s.income)*100 : 0;
  const stats = [
    ['arrow-down-left','Salary',s.salary,'salary'],
    ['banknote','Other income',s.otherIncome,'income'],
    ['repeat-2','Recurring bills',s.fixed,'recurring'],
    ['receipt-text','Daily expenses',s.spent,'expenses']
  ];
  return `<section class="hero">
    <div class="eyebrow">${s.left<0?'Over budget':'Left to spend'}
      ${square('mask',masked?'eye-off':'eye',masked?'Show amounts':'Hide amounts')}</div>
    <div class="amount ${money(s.left).length>9?'long':''}">${money(Math.abs(s.left))}</div>
    ${!s.income ? action('salary','Set monthly salary '+icon('arrow-right',15),'salaryLink') :
      `<span class="pill ${s.left<0?'red':''}">${Math.round(Math.abs(s.left/s.income)*100)}% ${s.left<0?'over income':'remaining'}</span>`}
    <div class="bar"><div style="width:${ratio}%"></div></div>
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
  </section>`;
}

function badge(item) {
  let [symbol,color] = categories[item.category];
  if (/grocer/i.test(item.name)) symbol = 'shopping-cart';
  if (/petrol|fuel/i.test(item.name)) symbol = 'fuel';
  if (/broadband|wi-fi/i.test(item.name)) symbol = 'wifi';
  return `<span class="badge" style="--tint:${color}">${icon(symbol,20)}</span>`;
}

function expenseRow(item) {
  const date = due(item,month);
  const info = item.every ? ' · '+(item.paid.includes(month)?'Paid':rhythm(item.every)) : '';
  return action(item.every?'bill':'edit',`${badge(item)}
    <span class="label">${escapeHTML(item.name)}<small>${escapeHTML(item.category)}${info}</small></span>
    <span class="when">${fmt(date)}</span><b>${masked?'':'−'}${money(item.amount)}</b>`,'row expense',`data-id="${item.id}" data-date="${date}"`);
}

function incomePage(s) {
  const salary = action('salary',`<span class="badge" style="--tint:#128d7d">${icon('wallet',20)}</span>
    <span class="label">Take-home salary<small>Monthly</small></span><b>${money(s.salary)}</b>${icon('pencil',16)}`,'row');
  const sources = s.sources.map(item=>action('edit',`<span class="badge" style="--tint:#128d7d">${icon('banknote',20)}</span>
    <span class="label">${escapeHTML(item.name)}<small>${item.every?rhythm(item.every):'One time'} · ${fmt(due(item,month))}</small></span>
    <b>${money(item.amount)}</b>${icon('pencil',16)}`,'row',`data-id="${item.id}"`)).join('');
  return `<section class="list full incomeList">
    <div class="sectionHead"><h2>Total income · ${money(s.income)}</h2></div>
    ${salary}
    <h3>Other sources of income · ${money(s.otherIncome)}</h3>
    ${sources || `<p>Add money you receive outside your salary, such as a share of the rent. Record the full rent under Expenses.</p>
      ${action('newIncome',icon('plus',16)+' Add other income','link')}`}
    </section>`;
}

function billRow(item, date, compact=false) {
  const paid = date && item.paid.includes(date.slice(0,7));
  const label = !date?'Complete':paid?'Paid':date<today?'Overdue':date===today?'Due today':'Pending';
  const when = date ? `<span class="tile"><small>${fmt(date,{month:'short'})}</small>${date.slice(-2)}</span>` : badge(item);
  const details = `${rhythm(item.every)}${date && date.slice(0,4)!==month.slice(0,4)?' · '+date.slice(0,4):''}`;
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
  const from = month===current?today:month+'-01';
  const upcoming = data.items.filter(x=>x.kind!=='income').map(x=>[x,next(x,from)]).filter(([,d])=>d)
    .sort((a,b)=>a[1].localeCompare(b[1])).slice(0,5);
  const overdue = s.bills.filter(x=>due(x,month)<today && !x.paid.includes(month));
  return `<div class="grid">
    ${balance(s)}${breakdown(s)}
    <section class="list"><div class="sectionHead"><h2>Monthly expenses</h2>${link('expenses')}</div>
      ${monthlyExpenses(s).slice(0,5).map(expenseRow).join('') || emptyState(false)}</section>
    <section class="list"><div class="sectionHead"><h2>Upcoming bills</h2>${link('schedules')}</div>
      ${overdue.length && month===current?link('recurring',overdue.length+' overdue this month'):''}
      ${upcoming.map(([x,d])=>billRow(x,d,true)).join('') || emptyState(true)}</section>
  </div>`;
}

function monthlyExpenses(s) {
  return [...s.daily,...s.bills].sort((a,b)=>due(b,month).localeCompare(due(a,month)));
}

function listRows(s) {
  if (page==='expenses') return monthlyExpenses(s).filter(x => (!filter || filter===x.category)
    && (x.name+' '+x.category).toLowerCase().includes(query.trim().toLowerCase())).map(expenseRow).join('') || emptyState(false);
  if (!allBills) return s.bills.map(x=>billRow(x,due(x,month))).join('') || emptyState(true);
  return data.items.filter(x=>x.every && x.kind!=='income').map(x=>[x,next(x,today)])
    .sort((a,b)=>(a[1]||'z').localeCompare(b[1]||'z')).map(([x,d])=>billRow(x,d)).join('') || emptyState(true);
}

function list(s) {
  const bills = page==='recurring';
  const tools = bills ? `<div class="toggle">${action('thisMonth','Selected month',allBills?'':'selected')}
    ${action('all','All schedules',allBills?'selected':'')}</div>` :
    `<div class="filters"><label class="search">${icon('search')}<input id="search" placeholder="Search expenses" aria-label="Search expenses" value="${escapeHTML(query)}"></label>
    <select id="filter" aria-label="Filter categories">${options({'':'All categories',...categoryNames},filter)}</select></div>`;
  return `<section class="list full"><div class="sectionHead"><h2>${bills && allBills?'Next unpaid dates':(bills?'Bills due':'Total expenses')+' · '+money(bills?s.fixed:s.total)}</h2>
    ${tools}</div>
    ${bills?'<p>Each bill is reserved in full in its due month. Select a bill to mark it paid or change its schedule.</p>':''}
    <div id="rows">${listRows(s)}</div></section>`;
}

function render() {
  const s = summary(data,month);
  $('#nav').innerHTML = Object.entries(navItems).map(([k,[i,label]])=>
    `<a href="#${k}" ${page===k?'aria-current="page"':''}>${icon(i)}${label}</a>`).join('');
  $('#actions').innerHTML = (demo?action('salary','<span>Sample data</span> Set up budget '+icon('arrow-right',15),'setup'):
    action('salary',icon('wallet',17)+' Salary','salaryBtn')) + square('settings','settings','Settings');
  const recurring = page==='recurring';
  const title = {overview:'Monthly overview',income:'Income',expenses:'Expenses',recurring:'Recurring bills'}[page];
  const addIncome = action('newIncome',icon('plus',20)+'Add income',page==='income'?'primary':'secondary quickIncome');
  document.title = 'Spendwise · '+title;
  $('#main').innerHTML = `${blocked?'<p class="warning">Browser storage is unavailable or unreadable. Saving is disabled to protect your data.</p>':''}
    <div class="toolbar"><h1>${title}</h1>
      ${recurring&&allBills?'':monthPicker()}
      ${page==='overview'?addIncome:''}
      ${page==='income'?addIncome:action(recurring?'newBill':'new',icon('plus',20)+(recurring?'Add bill':'Add expense'),'primary')}</div>
    ${page==='overview'?overview(s):page==='income'?incomePage(s):list(s)}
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
  if (field) field.focus();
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

function entryForm(item=null, recurring=false, income=item?.kind==='income') {
  const every = item?.every ?? (recurring?1:0);
  const cycle = [0,1,3,6,12].includes(every)?every:'custom';
  const label = income?'other income':every?'bill':'expense';
  modal(item?(demo?'Use sample '+label:'Edit '+label):'Add '+label,`
    ${!item && !income?action('rent',icon('house',16)+' House rent','rentPreset'):''}
    <label>${income?'Source of income':'Name'}<input name="title" maxlength="80" placeholder="${income?'e.g. Rent contribution':every?'e.g. Car EMI':'e.g. Groceries'}" required pattern=".*\\S.*" value="${escapeHTML(item?.name||'')}"></label>
    <div class="${income?'':'pair'}">
      ${amountField(item?.amount)}
      ${income?'':`<label>Category<select name="category" required>${options(categoryNames,item?.category||(every?'EMIs & loans':'Food & dining'))}</select></label>`}
    </div>
    <label>Repeat<select name="cycle">${options({0:'Does not repeat',1:'Monthly',3:'Every 3 months',6:'Every 6 months',12:'Yearly',custom:'Custom interval'},cycle)}</select></label>
    <label id="custom">Repeat every (months)<input name="interval" type="number" min="1" max="120" required value="${every||2}"></label>
    <div id="dates">
      <label><span id="dateLabel">Date</span><input name="date" required type="date" min="1900-01-01" max="2199-12-31" value="${item?.date || (month===current?today:month+'-01')}"></label>
      <label id="end">End date (optional)<input name="end" type="date" max="2199-12-31" value="${item?.end||''}"></label>
    </div>
    <p id="explain">${income?'This amount counts toward your budget in each scheduled month.':'Enter the full bill amount. It will be reserved on the schedule above.'}${item?.every?' Editing affects the entire series, including past months. To preserve history, set an end date and add a new entry.':''}</p>
    ${warning()}
    <div class="formActions">${item && !demo?action('remove',icon('trash-2',17)+' Delete','danger',`data-id="${item.id}"`):''}
    ${submitBtn(item && !demo?'Save changes':'Save '+label)}</div>`, v=>{
      const updated = editable();
      const n = v.cycle==='custom'?Number(v.interval):Number(v.cycle);
      const record = {id:item && !demo?item.id:crypto.getRandomValues(new Uint32Array(4)).join('-'), name:v.title.trim(), amount:Math.round(+v.amount*100),
        date:v.date,every:n,end:n?v.end:'',paid:[]};
      if(income) record.kind='income';
      else record.category=v.category;
      if (item && !demo) {
        record.paid = n?item.paid.filter(m=>due(record,m)):[];
        updated.items[updated.items.findIndex(x=>x.id===item.id)] = record;
      } else updated.items.push(record);
      const target = n && due(record,month) ? month : record.date.slice(0,7);
      const dest = income?'income':n && page==='recurring'?'recurring':'expenses';
      save(updated,income?'Income saved':n?'Bill saved':'Expense saved',target);
      if(!dialog.open && page!=='overview' && page!==dest) location.hash=dest;
    });
  const fields = dialog.querySelector('form').elements;
  function refresh() {
    const repeat = fields.cycle.value!=='0';
    fields.interval.disabled = $('#custom').hidden = fields.cycle.value!=='custom';
    $('#dateLabel').textContent = repeat?(income?'First payment date':'First due date'):'Date';
    $('#dates').className = repeat?'pair':'';
    if(!item || demo) dialog.querySelector('[type="submit"]').textContent=income?'Save income':repeat?'Save bill':'Save expense';
    fields.end.disabled = $('#end').hidden = !repeat;
    $('#explain').hidden = !repeat && !item?.every;
    fields.end.min = fields.date.value;
  }
  fields.cycle.onchange=fields.date.onchange=refresh;
  if(!item && !income) {
    function presetRent() {
      fields.category.value='House rent';
      if(!fields.title.value.trim()) fields.title.value='House rent';
      fields.cycle.value='1';
      refresh();
      fields.amount.focus();
    }
    dialog.querySelector('.rentPreset').onclick=presetRent;
    fields.category.onchange=()=>{if(fields.category.value==='House rent') presetRent();};
  }
  refresh();
}

function showBill(item,date) {
  const m = date?.slice(0,7);
  const paid = item.paid.includes(m);
  const fullDate = date => fmt(date,{day:'numeric',month:'long',year:'numeric'});
  modal('Bill details',`<div class="billDetail">${badge(item)}<span class="label">${escapeHTML(item.name)}
    <small>${escapeHTML(item.category)} · ${rhythm(item.every)}</small></span><b>${money(item.amount)}</b></div>
    <p>${date?(paid?'Paid for ':'Due on ')+fullDate(date):'No future unpaid bills'}</p>
    <p>Starts ${fullDate(item.date)}${item.end?' · Ends '+fullDate(item.end):''}</p>
    ${demo?'<p class="hint">This is a sample bill. Payment changes are temporary.</p>':''}
    ${date?action('pay',paid?'Mark unpaid':icon('check')+' Mark paid','primary',`data-date="${date}" data-id="${item.id}"`):''}
    ${action('edit',demo?'Use this bill':'Edit schedule','secondary',`data-id="${item.id}"`)}`);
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
    <p>Left to spend is your salary plus other income for the month, minus recurring bills and one-time expenses. Paid bills stay in the total. Avoid recording them again as expenses. Unused money doesn’t carry forward.</p>
    <p>The chart combines smaller categories under Other when there are more than six categories. Upcoming bills show the next unpaid date per schedule from today or the start of the selected month.</p></details>`);
  $('#restore').onchange = async e=>{
    const file=e.target.files[0];
    if(!file) return;
    try {
      const backup=JSON.parse(await file.text());
      if (!valid(backup)) throw Error();
      if(confirm(`Restore ${backup.items.length} entries and ${Object.keys(backup.salaries).length} salary records? This will replace the budget in this browser.`))
        save(backup,'Backup restored');
    } catch { alert('Invalid Spendwise backup. No changes made.'); }
    e.target.value='';
  };
}

function navigate(){
  const route=location.hash.slice(1);
  allBills=route==='schedules';
  page=allBills?'recurring':Object.hasOwn(navItems,route)?route:'overview';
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
  switch(a){
    case 'dashboard': location.hash='overview'; dialog.close(); return;
    case 'close': return dialog.close();
    case 'new': return entryForm();
    case 'newBill': return entryForm(null,true);
    case 'newIncome': return entryForm(null,false,true);
    case 'edit': return entryForm(item);
    case 'bill': return showBill(item,date);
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
      const updated=editable();
      updated.items=updated.items.filter(x=>x.id!==id);
      return save(updated,'Deleted');
    }
    case 'removeSalary': {
      if(!confirm('Remove the salary change for '+longMonth(date)+'?')) return;
      const updated=editable();
      delete updated.salaries[date];
      return save(updated,'Salary updated');
    }
    case 'pay': {
      const m=date.slice(0,7);
      const updated=structuredClone(data);
      const bill=updated.items.find(x=>x.id===id);
      const paid=bill.paid.includes(m);
      bill.paid=paid?bill.paid.filter(x=>x!==m):[...bill.paid,m];
      if (demo) { data=updated; dialog.close(); notify('Sample payment updated'); break; }
      return save(updated,paid?'Marked unpaid':'Marked paid');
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
