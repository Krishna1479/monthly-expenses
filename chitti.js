'use strict';
const Chitti = (() => {
  const attrs=(plan,date='')=>`data-id="${plan.id}" data-date="${date}"`;
  const metric=(label,value)=>`<div><small>${label}</small><strong>${value}</strong></div>`;
  const presets=[1000,2000,5000,10000,15000,20000,25000,50000];
  const rupees=n=>'₹'+n.toLocaleString('en-IN');
  const value=n=>n==null?'':n/100;
  const paise=s=>Math.round(Number(s)*100);
  const amountInput=(name,label,amount,min=0,required=true)=>`<label>${label} (₹)
    <input name="${name}" type="number" inputmode="decimal" placeholder="0.00" min="${min}" max="999999999.99" step="0.01" ${required?'required':''} value="${value(amount)}"></label>`;
  const dateInput=(label,date)=>`<label>${label}<input name="date" type="date" min="1900-01-01" max="2199-12-31" required value="${date}"></label>`;
  const monthName=d=>fmt(d,{month:'short',year:'numeric'});
  const presetButtons=()=>`<div class="chitPresets">${presets.map(n=>action('newPlan',rupees(n),'',`data-amount="${n}"`)).join('')}</div>`;
  const title=plan=>`<div class="chitName"><span class="badge" style="--tint:#118a73">${icon('piggy-bank',22)}</span>
    <div><h2>${escapeHTML(plan.name)}</h2><p>${money(plan.amount)} per month · ${plan.members} members</p></div></div>`;

  function resultPanel(plan,stats) {
    const {result,remaining,atFullRate,paid}=stats;
    if (result!==null) {
      const label=result===0?'Break-even':result>0?'Net gain':'Net loss';
      const ratio=paid && !masked?' ('+(Math.abs(result)*100/paid).toLocaleString('en-IN',{maximumFractionDigits:2})+'%)':'';
      return `<div class="chitResult ${result<0?'loss':''}"><b>${label} · ${money(Math.abs(result))}${ratio}</b>
        <p>Net payout ${money(plan.payout.amount)} minus total paid ${money(paid)}, including fees. This is the result over ${plan.months} month${plan.months===1?'':'s'}, before adjusting for timing.</p>
        ${action('comparePlan',icon('chart-no-axes-column',15)+' Compare with an annual rate','link',attrs(plan))}</div>`;
    }
    if(!remaining) return `<p class="chitResult">All installments recorded. A payout of ${money(paid)} would break even. Enter the net payout to see your final result.</p>`;
    if(plan.payout) return `<p class="chitResult">Payout received. You have ${remaining} installments left to record. Your final result will appear after the last payment.</p>`;
    return `<p class="chitResult">You would need ${money(atFullRate)} to break even if all remaining payments are at the standard amount with no extra fees.</p>`;
  }

  function planCard(plan) {
    const bill=Budget.chittiBill(plan);
    const stats=Budget.chittiStats(plan);
    const date=due(bill,month);
    const p=plan.payments[month];
    const payLabel=p?'Edit payment':'Log payment';
    const nextDate=next(bill,plan.date);
    const focusDate=date || nextDate;
    const recorded=focusDate && plan.payments[focusDate.slice(0,7)];
    const row=focusDate?`<div class="chitCurrent">
      <div><small>${date?(p?'Paid '+shortDate(p.date):'Due '+shortDate(date)):'Unrecorded · '+monthName(focusDate)}</small>
      <strong>${money(recorded?recorded.amount+recorded.fee:plan.amount)}${!recorded?' <small>reserved</small>':''}</strong></div>
      ${action('contribution',payLabel,p?'secondary':'primary',attrs(plan,focusDate))}
    </div>`:'';
    return `<section class="chitCard">
      <div class="sectionHead">${title(plan)}${action('editPlan',icon('pencil',16)+' Edit','link',attrs(plan))}</div>
      <div class="termInfo"><span>${monthName(plan.date)} – ${monthName(bill.end)}</span><b>${stats.count} of ${plan.months} paid</b></div>
      <progress max="${plan.months}" value="${stats.count}" aria-label="Installments recorded"></progress>
      ${row}
      <div class="chitNumbers">
        ${metric('Paid incl. fees',money(stats.paid))}
        ${metric('Saved so far',money(stats.savings))}
        ${metric('Standard total',money(stats.standard))}
        ${metric('Group pool',money(stats.pool))}
      </div>
      <div class="chitPayout"><span>${plan.payout?'Payout · '+shortDate(plan.payout.date):'Net payout'}</span>
        ${action('payout',plan.payout?money(plan.payout.amount)+' '+icon('pencil',14):icon('plus',15)+' Record payout','link',attrs(plan))}</div>
      ${resultPanel(plan,stats)}
      ${action('historyPlan','View all months '+icon('arrow-right',16),'link allMonths',attrs(plan))}
    </section>`;
  }

  function page() {
    const plans=data.chittis || [];
    if(!plans.length) return `<section class="chitStart">
      <span class="badge" style="--tint:#118a73">${icon('piggy-bank',31)}</span>
      <h2>Track your first chitti</h2>
      <p>Choose the standard monthly installment. You can enter the exact amount you pay each month after the auction discount.</p>
      ${presetButtons()}
      ${action('newPlan','Enter a different amount '+icon('arrow-right',15),'link')}
      <p class="chitCaption">Add each chitti separately to compare your payments, savings and final payout.</p>
    </section>`;
    const stats=plans.map(Budget.chittiStats);
    const sumOf=key=>stats.reduce((sum,x)=>sum+x[key],0);
    const payouts=plans.reduce((sum,x)=>sum+(x.payout?.amount||0),0);
    const finished=stats.every(x=>x.result!==null);
    return `<section class="chitTotals" aria-label="All chitti plans">
      ${metric('Paid to date',money(sumOf('paid')))}
      ${metric('Installment savings',money(sumOf('savings')))}
      ${metric('Payouts received',money(payouts))}
      ${metric(finished?'Net gain / loss':'Plans settled',finished?money(sumOf('result')):stats.filter(x=>x.result!==null).length+' of '+plans.length)}
    </section>
    <div class="chitGrid">${plans.map(planCard).join('')}</div>
    <details class="chitHelp"><summary>How are savings and the final result calculated?</summary>
      <p>Totals cover each plan’s full history. The month picker selects the installment to log. Savings compare recorded installments with the standard payment for those months, after any extra fees. A negative amount means you paid more.</p>
      <p>The group pool assumes each member contributes one standard installment. Your standard total is the monthly amount times the number of months. Neither figure is a guaranteed payout.</p>
      <p>Final gain or loss is the net payout minus all your payments and extra fees. The percentage uses total paid as the base. An early payout may be useful as financing even if the result is negative. Use the optional rate comparison to account for timing.</p>
      <p>Spendwise reserves the standard amount until you enter an actual payment. The actual payment and any extra fees count once on the payment date. The net payout appears under Other income when received.</p>
    </details>`;
  }

  function planForm(plan,preset) {
    const first=plan?.date || (month===current?today:month+'-01');
    const suggested=plan?.amount || (preset?Number(preset)*100:null);
    modal(plan?'Edit chitti':'Add chitti',`
      ${amountInput('amount','Standard monthly installment',suggested,.01)}
      <label>Plan name (optional)<input name="title" maxlength="80" value="${escapeHTML(plan?.name || '')}" placeholder="e.g. Family chitti"></label>
      <div class="pair"><label>Months<input name="months" type="number" inputmode="numeric" required min="1" max="1200" placeholder="e.g. 20" value="${plan?.months || ''}"></label>
      <label>Members<input name="members" type="number" inputmode="numeric" required min="2" max="10000" placeholder="e.g. 20" value="${plan?.members || ''}"></label></div>
      ${dateInput('First due date',first)}
      <p class="hint" id="planPreview" aria-live="polite"></p>
      <p>Each month starts with the standard amount reserved. Log the actual payment in Chitti to replace it. Avoid adding a separate bill.</p>
      ${warning()}
      <div class="formActions">${plan?action('deletePlan',icon('trash-2',16)+' Delete','danger',attrs(plan)):''}
      ${submitBtn(plan?'Save changes':'Create chitti')}</div>`,v=>{
        const end=Budget.termEnd(v.date,Number(v.months));
        if(!end) return alert('Choose dates ending by December 2199.');
        const updated=editable();
        updated.chittis ??= [];
        const amount=paise(v.amount);
        const record={id:plan?.id || crypto.getRandomValues(new Uint32Array(4)).join('-'),
          amount,name:v.title.trim() || rupees(amount/100)+' chitti',date:v.date,
          months:Number(v.months),members:Number(v.members),payments:plan?.payments || {},payout:plan?.payout || null};
        if(plan) {
          if(Object.keys(record.payments).some(m=>!due(Budget.chittiBill(record),m)))
            return alert('This change would leave recorded payments outside the plan. Correct those payments first.');
          updated.chittis[updated.chittis.findIndex(x=>x.id===plan.id)]=record;
        } else updated.chittis.push(record);
        const target=due(Budget.chittiBill(record),month)?month:v.date.slice(0,7);
        save(updated,plan?'Chitti updated':'Chitti created',target);
      });
    const fields=dialog.querySelector('form').elements;
    function preview(){
      const amount=paise(fields.amount.value);
      const months=Number(fields.months.value);
      const members=Number(fields.members.value);
      const end=Budget.termEnd(fields.date.value,months);
      $('#planPreview').textContent=amount>0 && end && members>=2?
        `Group pool ${money(members*amount)} · Standard total ${money(months*amount)} · Last due ${shortDate(end)}`:
        'The group pool is the standard amount multiplied by the number of members.';
    }
    dialog.querySelector('form').oninput=preview;
    preview();
  }


  function compare(plan) {
    modal('Compare your result',`${title(plan)}
      <p>Use a savings rate if you saved up for a late payout, or a borrowing rate if you took the money early.</p>
      <label>Effective annual rate (%)<input name="rate" inputmode="decimal" type="number" min="0" step="any" required placeholder="Enter a rate"></label>
      <p id="comparison" class="hint" aria-live="polite">Enter a rate to compare your actual payments and payout.</p>
      <p>This uses the dates you recorded, annual compounding and a 365-day year. It excludes taxes, inflation and the risk of missed payments by other members.</p>
      ${action('close','Done','secondary')}`);
    const field=dialog.querySelector('[name="rate"]');
    field.oninput=()=>{
      const result=Budget.compareChitti(plan,field.valueAsNumber);
      const output=$('#comparison');
      if(!result) { output.textContent='Enter a rate of zero or higher.'; return; }
      const {first,difference}=result;
      output.textContent=difference===0?'The chitti broke even at this rate.':
        `Your chitti was ${money(Math.abs(difference))} ${difference>0?'ahead of':'behind'} this rate when all payments and the payout are valued on ${fullDate(first)}.`;
    };
  }

  function history(plan) {
    const bill=Budget.chittiBill(plan);
    const stats=Budget.chittiStats(plan);
    const rows=Array.from({length:plan.months},(_,i)=>{
      const m=shift(plan.date,i);
      const d=due(bill,m);
      const r=plan.payments[m];
      const total=r?r.amount+r.fee:0;
      return action('contribution',`<span class="label">${monthName(d)}<small>${r?'Paid '+shortDate(r.date):'Due '+fmt(d)}</small></span>
        <span>${r?money(total):'Log'}</span><span>${r?money(plan.amount-total):'–'}</span>${icon(r?'pencil':'plus',15)}`,
        'row chitMonth'+(m===month?' chosen':''),attrs(plan,d));
    }).join('');
    modal('Monthly payments',`${title(plan)}
      <p>Paid ${money(stats.paid)} including ${money(stats.fees)} in fees. Savings compare each payment to ${money(plan.amount)}.</p>
      <div class="chitHistory"><div class="chitMonth"><span>Month</span><span>Paid</span><span>Saved</span></div>${rows}</div>
      ${action('close','Done','secondary')}`);
  }

  function contribution(plan,date) {
    const m=date.slice(0,7);
    const existing=plan.payments[m];
    modal(existing?'Edit payment':'Log payment',`${title(plan)}
      <p>Installment ${Budget.installmentNumber(Budget.chittiBill(plan),m)} of ${plan.months} · Due ${fullDate(date)}</p>
      ${amountInput('amount','Actual installment after discount',existing?.amount)}
      ${amountInput('fee','Extra fees, if paid separately',existing?.fee,0,false)}
      ${dateInput('Payment date',existing?.date || date)}
      <p class="hint" id="chitPreview" aria-live="polite"></p>
      <div class="formActions">${existing?action('removeContribution',icon('trash-2',16)+' Remove','danger',attrs(plan,date)):''}
      ${submitBtn('Save payment')}</div>
      ${action('historyPlan','View all months','link',attrs(plan))}`,v=>{
        const updated=editable();
        const entry=updated.chittis.find(x=>x.id===plan.id);
        entry.payments[m]={amount:paise(v.amount),fee:paise(v.fee),date:v.date};
        save(updated,'Payment saved · '+shortDate(v.date),page==='chitti'||page==='recurring'?m:v.date.slice(0,7));
      });
    const form=dialog.querySelector('form');
    function preview(){
      const f=form.elements;
      const amount=paise(f.amount.value)+paise(f.fee.value);
      const diff=plan.amount-amount;
      $('#chitPreview').textContent=!f.amount.value?'Enter what you actually paid. Leave fees blank if already included.':
        `Total paid ${money(amount)} · ${diff<0?'Above standard':'Saved'} ${money(Math.abs(diff))}${f.date.value?' · Counts in '+longMonth(f.date.value.slice(0,7)):''}`;
    }
    form.oninput=preview;
    preview();
  }

  function payout(plan) {
    modal(plan.payout?'Edit payout':'Record payout',`${title(plan)}
      ${amountInput('amount','Net amount received',plan.payout?.amount)}
      ${dateInput('Date received',plan.payout?.date || today)}
      <p>Enter the amount received after any deductions. It counts once as Other income. Keep logging installments after an early payout.</p>
      <div class="formActions">${plan.payout?action('removePayout',icon('trash-2',16)+' Remove','danger',attrs(plan)):''}
      ${submitBtn('Save payout')}</div>`,v=>{
        const updated=editable();
        updated.chittis.find(x=>x.id===plan.id).payout={amount:paise(v.amount),date:v.date};
        save(updated,'Payout saved',page==='chitti'?month:v.date.slice(0,7));
      });
  }

  function remove(actionName,plan,date) {
    const before=data;
    const updated=editable();
    const record=updated.chittis.find(x=>x.id===plan.id);
    if(actionName==='removeContribution') {
      if(!confirm('Remove this payment? The standard amount will be reserved again.')) return;
      delete record.payments[date.slice(0,7)];
    } else if(actionName==='removePayout') {
      if(!confirm('Remove this payout and its income entry?')) return;
      record.payout=null;
    } else {
      if(!confirm(`Delete “${plan.name}” including all payments and the payout?`)) return;
      updated.chittis=updated.chittis.filter(x=>x.id!==plan.id);
    }
    save(updated,'Removed',month,()=>save(before,'Restored'));
  }

  function handle(a,plan,date,button) {
    switch(a) {
      case 'openChitti': location.hash='chitti'; return;
      case 'newPlan': return planForm(null,button.dataset.amount);
      case 'editPlan': return planForm(plan);
      case 'comparePlan': return compare(plan);
      case 'historyPlan': return history(plan);
      case 'contribution': case 'bill': return date?contribution(plan,date):history(plan);
      case 'payout': return payout(plan);
      case 'deletePlan': case 'removeContribution': case 'removePayout': return remove(a,plan,date);
    }
  }
  return {page,handle};
})();
