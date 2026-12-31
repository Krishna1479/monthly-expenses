'use strict';

const Loans=(()=>{
  const {loanTypes,loanState,loanCash,nextYear,yearlyInterest}=Budget;
  const types=Object.fromEntries(loanTypes.map(t=>[t,t]));
  const actions={renew:'Pay interest & renew',roll:'Add interest to principal',part:'Partial payment',close:'Close loan'};
  const historyLabels={emi:'Installment',renew:'Renewed',roll:'Interest added to principal',part:'Partial payment',close:'Closed'};
  const attrs=(x,i='')=>`data-id="${x.id}" data-entry="${i}"`;
  const metric=(name,amount)=>`<div><small>${name}</small><strong>${money(amount)}</strong></div>`;
  const amount=(name,label,value,min=0,optional=false)=>`<label>${label} (₹)
    <input type="number" inputmode="decimal" min="${min}" max="999999999.99" step="0.01" name="${name}"
      value="${value==null?'':value/100}" placeholder="${optional?'Optional':'0.00'}" ${optional?'':'required'}></label>`;
  const rate=n=>`<label>Annual rate (%)<input type="number" inputmode="decimal" min="0" max="100" step="any" required name="rate" value="${n??''}" placeholder="e.g. 8.5"></label>`;
  const day=(name,label,date)=>`<label>${label}<input type="date" name="${name}" min="1900-01-01" max="2199-12-31" required value="${escapeHTML(date)}"></label>`;
  const cash=s=>Math.round(Number(s||0)*100);
  const quote=s=>s?cash(s):null;
  const {fixedLoan,annualLoan}=Budget;
  const symbol=type=>({'Car loan':'car','House loan':'house','Bike loan':'bike','Gold loan':'landmark',
    'Education loan':'book-open','Credit card EMI':'credit-card','Agricultural loan':'house'}[type]||'banknote');
  const title=x=>`<div class="chitName"><span class="badge" style="--tint:${x.type===loanTypes[0]?'#d69224':'#118a73'}">${icon(symbol(x.type),22)}</span>
    <div><h2>${escapeHTML(x.name)}</h2><p>${escapeHTML([x.name===x.type?'':x.type,x.lender].filter(Boolean).join(' · '))}</p></div></div>`;
  const frequencies={'1':'Monthly EMI','3':'Quarterly','6':'Half-yearly','12':'Yearly installments',
    custom:'Custom interval',annual:'Yearly interest & renewal',flexible:'Flexible payments'};
  const tabs=()=>`<div class="loanTabs"><a href="#loans" ${page==='loans'?'aria-current="page"':''}>My loans</a>
    <a href="#people" ${page==='people'?'aria-current="page"':''}>Friends &amp; family</a></div>`;
  const loanDate=(s)=>s.dueDate?shortDate(s.dueDate):'Any date';
  function card(x,s) {
    const active=s.principal>0;
    const fixed=fixedLoan(x),annual=annualLoan(x);
    const overdue=active && s.dueDate && s.dueDate<today;
    const start=x.original||x.principal;
    const percent=Math.max(0,Math.min(100,Math.round(100*(start-s.principal)/start)));
    const label=annual?'Yearly interest':fixed?rhythm(x.every):'Flexible payments';
    const dueLabel=annual?s.estimated?'Estimated interest':'Interest due':x.every===1?'Next EMI':'Next installment';
    return `<section class="chitCard loanCard">
      <div class="sectionHead">${title(x)}${action('editLoan',icon('pencil',16)+' Edit','link',attrs(x))}</div>
      <div class="termInfo"><span>Outstanding principal</span><b>${active?label:'Closed'}</b></div>
      <strong class="principal">${money(s.principal)}</strong>
      <div class="progressInfo"><span>${percent}% repaid</span><span>${s.rate}% per year</span></div>
      <progress max="100" value="${percent}" aria-label="Principal repaid"></progress>
      ${active?`<div class="chitCurrent ${overdue?'warning':''}">
        <div>${s.dueDate?`<small>${overdue?'Overdue since':'Due'} ${loanDate(s)}</small>
        <strong>${money(annual?s.interestDue:s.pending[0].amount)}</strong><small>${dueLabel}</small>`:'<small>No fixed due date</small>'}</div>
        ${action('loanPayment',annual?'Pay / renew':fixed?'Record payment':'Add payment','primary',attrs(x))}</div>`:'<p class="chitResult">This loan is fully repaid.</p>'}
      <div class="chitNumbers">${metric('Principal paid',s.paidPrincipal)}${metric('Interest paid',s.paidInterest)}
      ${annual?metric('Interest rolled over',s.rolled):fixed?`<div><small>Payments left</small><strong>${s.pending.length}</strong></div>`:metric('Total paid',s.cash)}${metric('Fees paid',s.fees)}</div>
      ${fixed && active?`<p class="loanNote">Estimated finish ${shortDate(s.finish)} · Remaining interest ${money(s.futureInterest)}</p>
        ${action('extraLoan','Part payment or foreclosure','link loanExtra',attrs(x))}`:''}
      <div class="planLinks">${action('loanHistory','History ('+x.events.length+') '+icon('arrow-right',16),'link',attrs(x))}
        ${fixed?action('loanSchedule','View schedule','link',attrs(x)):'<span>Paid '+money(s.cash)+'</span>'}</div>
    </section>`;
  }
  function calendar(loans,states) {
    const months=Array.from({length:12},(_,i)=>shift(current,i));
    const rows=months.map(m=>{
      const list=[];
      loans.forEach((x,i)=>{
        const s=states[i];
        if(annualLoan(x) && s.dueDate?.startsWith(m) && s.interestDue) list.push({x,date:s.dueDate,amount:s.interestDue});
        if(fixedLoan(x)) {
          const row=s.pending.find(r=>r.date.startsWith(m));
          if(row) list.push({...row,x});
        }
      });
      list.sort((a,b)=>a.date.localeCompare(b.date));
      return `<div class="calendarMonth"><div><strong>${longMonth(m)}</strong><b>${money(Budget.sum(list))}</b></div>
        ${list.map(r=>action('loanPayment',`<span class="label">${escapeHTML(r.x.name)}<small>${r.date<today?'Overdue · ':''}${shortDate(r.date)}</small></span>
          <b>${money(r.amount)}</b>${icon('chevron-right',14)}`,'row',attrs(r.x)+` data-date="${r.date}"`)).join('')}</div>`;
    });
    modal('Payment calendar',`<p>Unpaid installments over the next 12 months. Interest-only loans show their next renewal.</p>
      <div>${rows.join('')}</div>${action('close','Done','secondary')}`);
  }
  function pageView(){
    const loans=data.loans||[];
    if(!loans.length) return `${tabs()}<section class="chitStart">
      <span class="badge" style="--tint:#118a73">${icon('landmark',31)}</span>
      <h2>Track a loan</h2>
      <p>Start with a new loan or enter the balance and installments left on an existing one.</p>
      <div class="loanChoices">${[3,4,5,0,1,6,7,8,2].map(i=>loanTypes[i]).map(t=>action('newLoan',icon(symbol(t),20)+t,'secondary',`data-type="${t}"`)).join('')}</div>
      <p class="chitCaption">Scheduled installments appear in Recurring automatically. Keep each loan in one place to avoid counting payments twice.</p></section>`;
    const states=loans.map(loanState);
    const total=k=>states.reduce((n,s)=>n+s[k],0);
    const active=states.filter(s=>s.principal>0);
    const salary=summary(data,current).salary;
    const monthly=states.reduce((sum,s,i)=>sum+(loans[i].every===1?s.rows?.find(r=>r.date.startsWith(current))?.amount||0:0),0);
    const finish=active.length && active.every(s=>s.finish)?shortDate(active.map(s=>s.finish).sort().at(-1)):active.length?'Open term':'Repaid';
    const overdue=states.filter(s=>s.dueDate && s.dueDate<today).length;
    return `${tabs()}<section class="chitTotals">${metric('Outstanding principal',total('principal'))}
      ${metric('Monthly EMIs · '+fmt(today,{month:'short'}),monthly)}${metric('Interest paid',total('paidInterest'))}
      ${metric('Principal paid',total('paidPrincipal'))}</section>
      <div class="portfolio">
        <div><small>EMIs / salary</small><b>${salary?(masked?'••':(monthly/salary*100).toFixed(1)+'%'):'Set salary'}</b></div>
        <div><small>Estimated payoff</small><b>${finish}</b></div>
        <div><small>Overdue loans</small><b class="${overdue?'lateText':''}">${overdue}</b></div>
        ${action('loanCalendar',icon('calendar-days',17)+' 12-month calendar','secondary')}</div>
      <div class="chitGrid">${loans.map((x,i)=>card(x,states[i])).join('')}</div>
      <details class="chitHelp"><summary>How do loan estimates and renewals work?</summary>
      <p>These totals cover loans entered here. Monthly EMIs use installments scheduled for this month and your take-home salary. Recorded payments reduce outstanding principal. Payments made before tracking began are excluded from paid totals.</p>
      <p>Fixed installments use the starting balance, annual rate divided into payment periods and remaining installments. Your bank amount overrides the calculation. The final installment settles the remainder. Extra principal can shorten the term. Estimates exclude future fees and rate changes.</p>
      <p>Yearly interest uses one year of simple interest or the lender’s quote. After renewal the next amount is reserved in the new due month. Interest added to principal increases your debt without a cash deduction.</p>
      <p>Flexible loans only count recorded payments. An open term means at least one loan has no fixed payoff date. Nothing here sends money or renews a bank loan.</p></details>`;
  }
  const numberField=(name,label,n,max=1200,optional=false)=>`<label>${label}<input name="${name}" type="number" min="1" max="${max}" step="1" inputmode="numeric" ${optional?'':'required'} value="${escapeHTML(n??'')}"></label>`;
  function form(x,type) {
    const t=x?.type || type || loanTypes[3];
    const defaultCycle=t=>[loanTypes[0],loanTypes[1]].includes(t)?'annual':'1';
    const cycle=x?annualLoan(x)?'annual':fixedLoan(x)?(frequencies[x.every]?String(x.every):'custom'):'flexible':defaultCycle(t);
    const locked=!!x?.events.length;
    modal(x?'Edit loan':'Add loan',`
      <div class="pair"><label>Loan type<select name="type">${options(types,t)}</select></label>
      <label>Repayment<select name="cycle" ${locked?'disabled':''}>${options(frequencies,cycle)}</select></label></div>
      <label>Loan name (optional)<input name="title" maxlength="80" value="${escapeHTML(x?.name||'')}" placeholder="e.g. Family car"></label>
      <div class="pair">${amount('principal',locked?'Opening balance':'Outstanding balance',x?.principal,.01)}${rate(x?.rate??0)}</div>
      <div id="customGap">${numberField('interval','Months between payments',x?.every||2,120)}</div>
      <div class="pair"><div id="firstDate">${day('due',locked?'First due date':'Next due date',x?.firstDue||'')}</div>
        <div id="termCount">${numberField('count',locked?'Starting installments':'Installments left',x?.count)}</div></div>
      <div id="emiBox">${amount('emi','Bank installment, if different',x?.emi,.01,true)}</div>
      <div id="annualQuote">${amount('quote','Interest quoted by lender',x?.quote,0,true)}</div>
      <p class="hint" id="loanEstimate" aria-live="polite"></p>
      <details class="loanFields" ${x?.setupFee?'open':''}><summary>Lender, original terms &amp; processing fee</summary>
        <label>Bank or lender<input name="lender" maxlength="80" value="${escapeHTML(x?.lender||'')}"></label>
        <div class="pair">${amount('original','Original loan',x?.original,.01,true)}
          <label>Loan start date<input type="date" name="opened" min="1900-01-01" max="2199-12-31" value="${x?.opened||''}"></label></div>
        <div id="tenure">${numberField('tenure','Original number of installments',x?.tenure,1200,true)}</div>
        <div class="pair">${amount('setupFee','Processing fee paid',x?.setupFee||null,0,true)}
          <div id="feeDate">${day('feeDate','Fee payment date',x?.setupFee?x.feeDate:today)}</div></div>
        <p>Only enter fees paid separately. They count once on the fee payment date.</p>
      </details>
      <p>${locked?'Editing starting terms recalculates unpaid dates. Recorded payments keep their actual amounts and dates.':'Use your current balance and remaining term for an existing loan. Skip loans already tracked in Recurring to avoid duplicates.'}</p>
      ${warning()}
      <div class="formActions">${x?action('deleteLoan',icon('trash-2',16)+' Delete','danger',attrs(x)):''}
        ${submitBtn(x?'Save changes':'Save loan')}</div>`,()=>{
      const updated=editable();
      updated.loans??=[];
      const loan=read();
      loan.id=x?.id||crypto.getRandomValues(new Uint32Array(4)).join('-');
      try { loanState(loan); } catch(err) {return alert(err.message);}
      if(loan.original && loan.original<loan.principal) return alert('Original amount must cover the opening balance.');
      if(loan.tenure && loan.tenure<loan.count) return alert('Original tenure must cover the remaining installments.');
      if(loan.opened && loan.firstDue && loan.opened>loan.firstDue) return alert('Loan start must be on or before the first due date.');
      if(x) updated.loans[updated.loans.findIndex(a=>a.id===x.id)]=loan;
      else updated.loans.push(loan);
      save(updated,'Loan saved');
    });
    const f=dialog.querySelector('form');
    const fields=f.elements;
    function read() {
      const v=Object.fromEntries(new FormData(f));
      const c=fields.cycle.value;
      const mode=['annual','flexible'].includes(c)?c:'installments';
      return {type:v.type,name:v.title.trim()||v.type,lender:v.lender.trim(),mode,principal:cash(v.principal),rate:Number(v.rate),
        original:quote(v.original),opened:v.opened||null,tenure:Number(v.tenure)||null,setupFee:cash(v.setupFee),feeDate:v.feeDate||null,
        quote:quote(v.quote),firstDue:v.due||null,events:x?.events||[],
        ...(mode==='installments'?{count:Number(v.count),every:Number(c==='custom'?v.interval:c),emi:quote(v.emi)}:{})};
    }
    function preview(){
      const c=fields.cycle.value;
      const fixed=c!=='annual' && c!=='flexible';
      for(const [id,visible] of Object.entries({customGap:c==='custom',firstDate:c!=='flexible',termCount:fixed,emiBox:fixed,
          annualQuote:c==='annual',tenure:fixed,feeDate:cash(fields.setupFee.value)>0})) {
        const box=$('#'+id);
        box.hidden=box.querySelector('input').disabled=!visible;
      }
      const loan=read();
      const out=$('#loanEstimate');
      if(!fixed) {
        out.textContent=c==='flexible'?'No monthly reserve. Enter the principal and interest paid on each payment date.':
          loan.quote!==null?'Using your lender’s quote of '+money(loan.quote)+'.':
          'Estimated yearly interest '+money(yearlyInterest(loan.principal,loan.rate))+'. Enter the lender’s quote for the exact amount.';
        return;
      }
      if(!loan.count || !loan.principal || !loan.every) {
        out.textContent='Enter the balance, rate and installments left to calculate the payment. Use 0% for an interest-free loan.';
        return;
      }
      try {
        const s=loanState({...loan,firstDue:loan.firstDue||today});
        const last=s.pending.at(-1);
        out.textContent=`Calculated ${loan.every===1?'EMI':'installment'} ${money(s.calculated)}. ${loan.emi?'Using bank amount '+money(loan.emi)+'. ':''}${last?'Final payment '+money(last.amount)+(loan.firstDue?' on '+shortDate(last.date):'')+'. Estimated remaining interest '+money(s.futureInterest)+'.':'Fully repaid.'}`;
      } catch(e) { out.textContent=e.message; }
    }
    let picked=!!x;
    fields.cycle.onchange=()=>{picked=true;preview();};
    fields.type.onchange=()=>{if(!picked) fields.cycle.value=defaultCycle(fields.type.value);preview();};
    f.oninput=preview;
    preview();
  }

  function payment(x,entry=''){
    const editing=entry!=='';
    const i=editing?Number(entry):x.events.length;
    const old=x.events[i];
    const renewal=old?.kind==='renew'||old?.kind==='roll'?old:null;
    const prior=loanState({...x,events:x.events.slice(0,i)});
    if(!prior.principal) return history(x);
    const suggested=nextYear(prior.dueDate);
    modal(editing?'Edit loan record':'Record payment or renewal',`
      ${title(x)}
      <p>Outstanding ${money(prior.principal)} · Due ${shortDate(prior.dueDate)}<br>${prior.estimated?'Estimated interest':'Interest due'} ${money(prior.interestDue)}</p>
      <label>Transaction<select name="kind">${options(actions,old?.kind || 'renew')}</select></label>
      <p id="eventInfo"></p>
      ${day('date','Transaction date',old?.date || today)}
      <div class="pair">${amount('interest','Interest paid',old?.interest??prior.interestDue)}
        ${amount('principal','Principal paid',old?.principal??0)}</div>
      <div id="carryBox">${amount('carry','Interest added to principal',old?.carry,.01)}</div>
      ${amount('fee','Fees paid separately',old?.fee,0,true)}
      <div id="nextTerms">
        <div class="pair">${day('nextDue','Next due date',renewal?.nextDue || suggested)}${rate(renewal?.rate??prior.rate)}</div>
        ${amount('quote','Next interest quoted by lender',renewal?.quote,0,true)}
      </div>
      <p id="eventPreview" class="hint" aria-live="polite"></p>
      <div class="formActions">${editing?action('deleteEvent',icon('trash-2',16)+' Delete','danger',attrs(x,i)):''}
        ${submitBtn('Save record')}</div>`,v=>{
      const updated=editable();
      const loan=updated.loans.find(a=>a.id===x.id);
      const event=read(v);
      loan.events[i]=event;
      try { loanState(loan); } catch(err) {return alert(err.message);}
      save(updated,'Loan record saved',page==='loans'?month:event.date.slice(0,7));
    });
    const f=dialog.querySelector('form');
    const fields=f.elements;
    let manualCarry=old?.kind==='roll';
    function read(v) {
      return {kind:v.kind,date:v.date,principal:cash(v.principal),interest:cash(v.interest),fee:cash(v.fee),
        carry:v.kind==='roll'?cash(v.carry):0,nextDue:v.nextDue||null,rate:Number(v.rate||0),quote:quote(v.quote)};
    }
    function configure(reset) {
      const kind=fields.kind.value;
      const renew=kind==='renew' || kind==='roll';
      $('#nextTerms').hidden=!renew;
      fields.nextDue.disabled=fields.rate.disabled=fields.quote.disabled=!renew;
      fields.carry.disabled=$('#carryBox').hidden=kind!=='roll';
      fields.principal.readOnly=kind==='close';
      fields.principal.max=prior.principal/100;
      if(reset) {
        manualCarry=false;
        fields.principal.value=kind==='close'?prior.principal/100:0;
        fields.interest.value=kind==='roll'||kind==='part'?0:prior.interestDue/100;
        fields.carry.value=kind==='roll'?prior.interestDue/100:'';
      }
      $('#eventInfo').textContent={
        renew:'Enter the actual interest paid. The remaining principal continues to the next due date.',
        roll:'Use this if your lender adds unpaid interest to the loan. Enter the interest paid in cash and check the suggested amount added to principal.',
        part:'Record a payment without renewing. Any unpaid interest stays due on the same date.',
        close:'Record the full principal and the final interest charged. This closes the loan.'
      }[kind];
      preview();
    }
    function preview(){
      const e=read(Object.fromEntries(new FormData(f)));
      const balance=prior.principal-e.principal+e.carry;
      const interest=e.kind==='part'?Math.max(0,prior.interestDue-e.interest):e.quote??yearlyInterest(balance,e.rate);
      $('#eventPreview').textContent=`Cash paid ${money(loanCash(e))} · New principal ${money(balance)}`+
        (e.kind==='close'?'':` · ${e.kind==='part'?'Interest left':e.quote===null?'Next estimate':'Next interest'} ${money(interest)}`);
    }
    fields.kind.onchange=()=>configure(true);
    f.oninput=event=>{
      if(fields.kind.value==='roll') {
        if(event.target===fields.carry) manualCarry=true;
        if(event.target===fields.interest && !manualCarry)
          fields.carry.value=Math.max(0,prior.interestDue-cash(fields.interest.value))/100;
      }
      preview();
    };
    configure(false);
  }

  function schedule(x) {
    const s=loanState(x);
    const rows=s.rows.map(r=>action('loanPayment',`<span class="label">${shortDate(r.date)}
      <small>${r.paidOn?'Paid '+shortDate(r.paidOn):r.date<today?'Overdue':'Due'} · Principal ${money(r.principal)} · Interest ${money(r.interest)}${r.fee?' · Fees '+money(r.fee):''}</small></span>
      <b>${money(r.amount)}</b>${icon('chevron-right',15)}`,'row',attrs(x,r.entry)+` data-date="${r.date}"`)).join('');
    modal('Payment schedule',`${title(x)}
      <p>${rhythm(x.every)} · ${s.paidCount} recorded · ${s.pending.length} remaining${x.tenure?' · '+x.tenure+' original installments':''}</p>
      <div class="chitHistory">${rows||'<p>No installments outstanding.</p>'}</div>
      <p>Choose a date to record or edit a payment. Unpaid amounts are estimates. See History for extra payments and foreclosure.</p>
      ${action('close','Done','secondary')}`);
  }

  function repayment(x,entry,date,extra) {
    const editing=entry!=='';
    const i=editing?Number(entry):x.events.length;
    const old=x.events[i];
    const s=loanState(x);
    const regular=editing?old.kind==='emi':fixedLoan(x)&&!extra;
    const row=regular?s.rows.find(r=>editing?r.entry===entry:r.date===date)||s.pending[0]:null;
    if(regular && !row) return schedule(x);
    const balance=s.principal+(old?.principal||0);
    if(!balance && !editing) return history(x);
    const reduction=old?.principal??row?.principal??0;
    const interest=old?.interest??row?.interest??0;
    modal(editing?'Edit payment':regular?'Record installment':'Record loan payment',`
      ${title(x)}<p>Outstanding before this payment ${money(balance)}</p>
      ${row?`<p>Installment ${row.slot+1} · Due ${fullDate(row.date)}</p>`:
        `<label>Transaction<select name="kind">${options({part:fixedLoan(x)?'Extra principal payment':'Partial payment',close:'Close loan / foreclosure'},old?.kind||'part')}</select></label>`}
      ${day('date','Payment date',old?.date||row?.date||today)}
      ${regular?amount('total','Installment paid',reduction+interest,.01):amount('principal','Principal paid',reduction||null)}
      <div class="pair">${amount('interest',regular?'Interest included':'Interest paid',interest)}
      ${amount('fee','Extra fees',old?.fee,0,true)}</div>
      <p class="hint" id="repayPreview" aria-live="polite"></p>
      <p>${regular?'Adjust the interest split to match your statement. This replaces the reserved installment on its payment date.':
        fixedLoan(x)?'Extra principal reduces the remaining term while keeping the installment amount. Interest savings assume unchanged rates and exclude fees.':'Only cash you pay counts against your budget.'}</p>
      <div class="formActions">${editing?action('deleteEvent',icon('trash-2',16)+' Delete','danger',attrs(x,i)):''}
        ${submitBtn('Save payment')}</div>`,()=>{
        const updated=editable();
        const target=updated.loans.find(a=>a.id===x.id);
        const e=read();
        target.events[i]=e;
        try { loanState(target); } catch(err) { return alert(err.message); }
        save(updated,'Loan payment saved',page==='loans'?month:e.date.slice(0,7));
      });
    const f=dialog.querySelector('form');
    const fields=f.elements;
    function read(){
      const v=Object.fromEntries(new FormData(f));
      const interest=cash(v.interest);
      return {kind:regular?'emi':v.kind,date:v.date,interest,fee:cash(v.fee),
        ...(regular?{slot:row.slot,principal:cash(v.total)-interest}:{principal:cash(v.principal)})};
    }
    function preview(){
      const e=read();
      const out=$('#repayPreview');
      if(e.principal<0 || (regular && !e.principal)) {
        out.textContent='The installment must be greater than the interest included.'; return;
      }
      if(!loanCash(e)) {out.textContent='Enter a payment to preview your remaining balance.';return;}
      const events=[...x.events];
      events[i]=e;
      try {
        const nextState=loanState({...x,events});
        const saving=s.futureInterest-nextState.futureInterest-e.interest;
        out.textContent=`Cash paid ${money(loanCash(e))} · Principal paid ${money(e.principal)} · New balance ${money(nextState.principal)}`+
          (fixedLoan(x)&&!regular&&!editing?` · Estimated interest saved ${money(saving)}${nextState.finish?' · New payoff '+shortDate(nextState.finish):''}`:'');
      } catch(err) {out.textContent=err.message;}
    }
    if(!regular) {
      fields.principal.readOnly=old?.kind==='close';
      fields.kind.onchange=()=>{
        fields.principal.readOnly=fields.kind.value==='close';
        fields.principal.value=fields.principal.readOnly?balance/100:'';
        preview();
      };
    }
    f.oninput=preview;
    preview();
  }

  function suggestions() {
    const yearly=Budget.yearlySuggestions(data,month);
    if(!yearly.length) return '';
    return `<section class="list annualGuide"><div class="sectionHead"><h2>Plan for yearly loans</h2>${link('loans','Loans')}</div>
      ${yearly.map(r=>`<div class="row">${badge({name:r.name,category:'EMIs & loans'})}
        <span class="label">${escapeHTML(r.name)}<small>${money(r.amount)} due ${shortDate(r.date)}</small></span>
        <span class="guideAmount"><b>${money(r.monthly)}/mo</b><small>for ${r.months} months</small></span></div>`).join('')}
      <p>Suggestion only, assuming you start this month and save through the due month. Your balance is unchanged.</p></section>`;
  }

  function history(x) {
    const rows=x.events.map((e,i)=>action('loanPayment',`
      <span class="label">${historyLabels[e.kind]}<small>${shortDate(e.date)} · Principal ${money(e.principal)} · Interest ${money(e.interest)}${e.carry?' · Rolled '+money(e.carry):''}${e.fee?' · Fees '+money(e.fee):''}</small></span>
      <b>${money(loanCash(e))}</b>${icon('pencil',15)}`,'row',attrs(x,i))).reverse().join('');
    modal('Loan history',`${title(x)}<p>Starting principal ${money(x.principal)} · ${x.rate}% per year</p>
      <div class="chitHistory">${rows||'<p>No payments or renewals recorded.</p>'}</div>${action('close','Done','secondary')}`);
  }
  function remove(x,entry) {
    const before=data;
    const updated=editable();
    if(entry==='') {
      if(!confirm('Delete this loan and all its payments and renewals?')) return;
      updated.loans=updated.loans.filter(a=>a.id!==x.id);
    } else {
      if(!confirm('Delete this transaction and recalculate the loan balance?')) return;
      const loan=updated.loans.find(a=>a.id===x.id);
      loan.events.splice(Number(entry),1);
      try { loanState(loan); } catch {return alert('Later payments depend on this record. Correct them first.');}
    }
    save(updated,'Deleted',month,()=>save(before,'Restored'));
  }
  function handle(a,x,button) {
    const entry=button.dataset.entry??'';
    if(a==='loanCalendar') return calendar(data.loans,data.loans.map(loanState));
    if(entry==='setup') return form(x);
    switch(a){
      case 'loanSchedule': return schedule(x);
      case 'extraLoan': return repayment(x,'','',true);
      case 'newLoan': return form(null,button.dataset.type);
      case 'editLoan': return form(x);
      case 'loanPayment': case 'bill': {
        if(annualLoan(x)) return payment(x,entry);
        const date=button.dataset.date;
        const row=fixedLoan(x) && date && loanState(x).rows.find(r=>r.date===date);
        return repayment(x,entry||row?.entry||'',date,false);
      }
      case 'loanHistory': return history(x);
      case 'deleteEvent': case 'deleteLoan': return remove(x,entry);
    }
  }
  return {page:pageView,handle,suggestions,tabs};
})();
