'use strict';

const People=(()=>{
  const balance=Budget.personBalance;
  const attrs=(x,entry='')=>`data-id="${x.id}" data-entry="${entry}"`;
  const borrowed=x=>x.direction==='borrowed';
  const tag=x=>borrowed(x)?'I owe':'Owed to me';
  const metric=(label,value)=>`<div><small>${label}</small><strong>${value}</strong></div>`;
  const label=x=>`<div class="chitName"><span class="badge" style="--tint:${borrowed(x)?'#c78531':'#128d7d'}">
    ${icon(borrowed(x)?'arrow-up-right':'arrow-down-left',21)}</span><div>
    <h2>${escapeHTML(x.name)}</h2><p>${borrowed(x)?'Borrowed':'Lent'} ${shortDate(x.date)}</p></div></div>`;
  function card(x) {
    const left=balance(x);
    const late=left && x.due && x.due<today;
    return `<section class="chitCard loanCard">
      <div class="sectionHead">${label(x)}${action('editPerson',icon('pencil',16)+' Edit','link',attrs(x))}</div>
      <div class="termInfo"><span>${tag(x)}</span><b class="${late?'lateText':''}">${!left?'Settled':x.due?(late?'Overdue · ':'Due ')+shortDate(x.due):'No due date'}</b></div>
      <strong class="principal">${money(left)}</strong>
      <div class="chitNumbers">${metric('Original amount',money(x.amount))}${metric(borrowed(x)?'Repaid':'Received back',money(x.amount-left))}</div>
      ${x.note?`<p class="loanNote">${escapeHTML(x.note)}</p>`:''}
      <div class="planLinks">${action('personHistory','History ('+x.payments.length+') '+icon('arrow-right',15),'link',attrs(x))}
      ${left?action('newRepayment',borrowed(x)?'Record repayment':'Record receipt','primary',attrs(x)):icon('circle-check')}</div>
    </section>`;
  }
  function pageView() {
    const list=data.people||[];
    const total=direction=>list.filter(x=>x.direction===direction).reduce((n,x)=>n+balance(x),0);
    return Loans.tabs()+(!list.length?`<section class="chitStart">
      <span class="badge" style="--tint:#118a73">${icon('wallet-cards',31)}</span>
      <h2>Money borrowed and lent</h2>
      <p>Track what you owe and what friends or family owe you. Record repayments in full or in parts.</p>
      <div class="loanChoices">${action('newPerson',icon('arrow-down-left')+' I borrowed','secondary','data-direction="borrowed"')}
      ${action('newPerson',icon('arrow-up-right')+' I lent','secondary','data-direction="lent"')}</div></section>`:
      `<section class="chitTotals">${metric('I owe',money(total('borrowed')))}${metric('Owed to me',money(total('lent')))}
       ${metric('Overdue',list.filter(x=>balance(x)&&x.due&&x.due<today).length)}
       ${metric('Settled',list.filter(x=>!balance(x)).length)}</section>
       <div class="chitGrid">${list.map(card).join('')}</div>
       <details class="chitHelp"><summary>How do transfers affect my budget?</summary>
       <p>Each transfer has its own budget switch. Included money received appears in Other income. Included money sent appears in Expenses. For an existing balance, switch off the original transfer to avoid counting old cash again. Due dates are reminders only.</p></details>`);
  }
  const inputs=(p,amount)=>`<div class="pair"><label>Amount (₹)<input type="number" inputmode="decimal" name="amount" value="${amount==null?'':amount/100}" required min=".01" step=".01" max="999999999.99"></label>
    <label>Transfer date<input type="date" name="date" min="1900-01-01" max="2199-12-31" value="${p?.date||today}" required></label></div>`;
  const toggle=p=>`<label class="deleteChoice"><input type="checkbox" name="include" ${p?.include===false?'':'checked'}>
    <span>Include this transfer in my budget<small id="cashDirection"></small></span></label>`;
  const read=v=>({date:v.date,amount:Math.round(Number(v.amount)*100),include:!!v.include});
  function hint(incoming) {
    $('#cashDirection').textContent=(incoming?'Adds money to Other income.':'Counts as an expense.')+' Switch off for transfers already recorded or an opening balance.';
  }
  function form(x,direction) {
    modal(x?'Edit transfer':'Add transfer',`<label>Direction<select name="direction" ${x?.payments.length?'disabled':''}>
      ${options({borrowed:'I borrowed',lent:'I lent'},x?.direction||direction)}</select></label>
      <label>Person’s name<input name="title" maxlength="80" required value="${escapeHTML(x?.name||'')}"></label>
      ${inputs(x,x?.amount)}
      <label>Due date (optional)<input type="date" min="1900-01-01" max="2199-12-31" name="due" value="${x?.due||''}"></label>
      <label>Note (optional)<input name="note" maxlength="200" value="${escapeHTML(x?.note||'')}"></label>
      ${toggle(x)}${warning()}
      <div class="formActions">${x?action('deletePerson',icon('trash-2',16)+' Delete','danger',attrs(x)):''}${submitBtn('Save transfer')}</div>`,v=>{
      const updated=editable();
      updated.people??=[];
      const record={id:x?.id||crypto.getRandomValues(new Uint32Array(4)).join('-'),direction:v.direction||x?.direction,
        name:v.title.trim(),note:v.note.trim(),due:v.due,payments:x?.payments||[],...read(v)};
      if(record.due && record.due<record.date) return alert('The due date must be on or after the transfer.');
      if(balance(record)<0 || record.payments.some(p=>p.date<record.date)) return alert('The amount or transfer date conflicts with a recorded repayment.');
      if(x) updated.people[updated.people.findIndex(a=>a.id===x.id)]=record;
      else updated.people.push(record);
      save(updated,'Transfer saved',page==='people'?month:v.date.slice(0,7));
    });
    const field=dialog.querySelector('[name=direction]');
    field.onchange=()=>hint(field.value==='borrowed');
    field.onchange();
  }
  function payment(x,entry) {
    const old=x.payments[entry];
    const max=balance(x)+(old?.amount||0);
    modal(old?'Edit repayment':borrowed(x)?'Record repayment':'Record receipt',`${label(x)}
      <p>${tag(x)} ${money(max)} before this payment. Enter any amount up to this balance.</p>
      ${inputs(old,old?.amount??max)}${toggle(old)}
      <div class="formActions">${old?action('deletePerson',icon('trash-2',16)+' Delete','danger',attrs(x,entry)):''}
        ${submitBtn('Save payment')}</div>`,v=>{
      const updated=editable();
      const person=updated.people.find(a=>a.id===x.id);
      const record=read(v);
      if(record.amount>max) return alert('The payment exceeds the balance.');
      if(record.date<x.date) return alert('Choose a date on or after the original transfer.');
      person.payments[old?Number(entry):person.payments.length]=record;
      save(updated,'Payment saved',page==='people'?month:v.date.slice(0,7));
    });
    hint(!borrowed(x));
    dialog.querySelector('[name=amount]').max=max/100;
    dialog.querySelector('[name=date]').min=x.date;
  }
  function history(x) {
    const rows=x.payments.map((p,i)=>({p,i})).sort((a,b)=>b.p.date.localeCompare(a.p.date));
    modal('Repayment history',`${label(x)}<p>${tag(x)} ${money(balance(x))}</p><div class="chitHistory">
      ${rows.map(({p,i})=>action('personEntry',`<span class="label">${shortDate(p.date)}<small>${p.include?'Included in budget':'Excluded from budget'}</small></span>
      <b>${money(p.amount)}</b>${icon('pencil',15)}`,'row',attrs(x,i))).join('')||'<p>No repayments yet.</p>'}</div>${action('close','Done','secondary')}`);
  }
  function handle(a,x,button) {
    const entry=button.dataset.entry??'';
    if(a==='deletePerson') {
      if(!confirm(entry===''?'Delete this transfer and all repayments?':'Delete this repayment?')) return;
      const before=data,updated=editable();
      if(entry==='') updated.people=updated.people.filter(p=>p.id!==x.id);
      else updated.people.find(p=>p.id===x.id).payments.splice(Number(entry),1);
      return save(updated,'Deleted',month,()=>save(before,'Restored'));
    }
    if(a==='personHistory') return history(x);
    if(a==='newRepayment'||entry!=='') return payment(x,entry);
    return form(x,button.dataset.direction);
  }
  return {page:pageView,handle};
})();
