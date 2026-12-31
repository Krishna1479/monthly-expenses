'use strict';

const Loans=(()=>{
  const {loanTypes,loanState,loanCash,nextYear,yearlyInterest}=Budget;
  const types=Object.fromEntries(loanTypes.map(t=>[t,t]));
  const actions={renew:'Pay interest & renew',roll:'Add interest to principal',part:'Partial payment',close:'Close loan'};
  const historyLabels={renew:'Renewed',roll:'Interest added to principal',part:'Partial payment',close:'Closed'};
  const attrs=(x,i='')=>`data-id="${x.id}" data-entry="${i}"`;
  const metric=(name,amount)=>`<div><small>${name}</small><strong>${money(amount)}</strong></div>`;
  const amount=(name,label,value,min=0,optional=false)=>`<label>${label} (₹)
    <input type="number" inputmode="decimal" min="${min}" max="999999999.99" step="0.01" name="${name}"
      value="${value==null?'':value/100}" placeholder="${optional?'Optional':'0.00'}" ${optional?'':'required'}></label>`;
  const rate=n=>`<label>Annual rate (%)<input type="number" inputmode="decimal" min="0" max="100" step="any" required name="rate" value="${n??''}" placeholder="e.g. 8.5"></label>`;
  const day=(name,label,date)=>`<label>${label}<input type="date" name="${name}" min="1900-01-01" max="2199-12-31" required value="${date}"></label>`;
  const cash=s=>Math.round(Number(s||0)*100);
  const quote=s=>s?cash(s):null;
  const symbol=type=>type===loanTypes[0]?'landmark':type===loanTypes[1]?'house':'banknote';
  const title=x=>`<div class="chitName"><span class="badge" style="--tint:${x.type===loanTypes[0]?'#d69224':'#118a73'}">${icon(symbol(x.type),22)}</span>
    <div><h2>${escapeHTML(x.name)}</h2>${x.name===x.type?'':'<p>'+x.type+'</p>'}</div></div>`;

  function card(x,s) {
    const active=s.principal>0;
    const overdue=active && s.dueDate<today;
    return `<section class="chitCard loanCard">
      <div class="sectionHead">${title(x)}${action('editLoan',icon('pencil',16)+' Edit','link',attrs(x))}</div>
      <div class="termInfo"><span>Outstanding principal</span><b>${active?s.rate+'% per year':'Closed'}</b></div>
      <strong class="principal">${money(s.principal)}</strong>
      ${active?`<div class="chitCurrent ${overdue?'warning':''}">
        <div><small>${overdue?'Overdue since':'Due'} ${shortDate(s.dueDate)}</small>
        <strong>${money(s.interestDue)}</strong><small>${s.estimated?'Estimated interest':'Interest due'}</small></div>
        ${action('loanPayment','Pay / renew','primary',attrs(x))}</div>`:'<p class="chitResult">This loan is fully repaid.</p>'}
      <div class="chitNumbers">${metric('Principal paid',s.paidPrincipal)}${metric('Interest paid',s.paidInterest)}
      ${metric('Interest rolled over',s.rolled)}${metric('Fees paid',s.fees)}</div>
      <div class="planLinks">${action('loanHistory','History ('+x.events.length+') '+icon('arrow-right',16),'link',attrs(x))}
        <span>Paid ${money(s.cash)}</span></div>
    </section>`;
  }
  function page(){
    const loans=data.loans||[];
    if(!loans.length) return `<section class="chitStart">
      <span class="badge" style="--tint:#118a73">${icon('landmark',31)}</span>
      <h2>Track a loan</h2>
      <p>See what you owe, when the interest is due and how a renewal changes the outstanding balance.</p>
      <div class="loanChoices">${loanTypes.map(t=>action('newLoan',icon(symbol(t),20)+t,'secondary',`data-type="${t}"`)).join('')}</div>
      <p class="chitCaption">Only the next interest amount is reserved. Record actual payments and renewals here to keep your monthly budget up to date.</p></section>`;
    const states=loans.map(loanState);
    const total=k=>states.reduce((n,s)=>n+s[k],0);
    return `<section class="chitTotals">${metric('Outstanding principal',total('principal'))}
      ${metric('Next interest amounts',total('interestDue'))}${metric('Interest paid',total('paidInterest'))}
      ${metric('Total paid incl. fees',total('cash'))}</section>
      <div class="chitGrid">${loans.map((x,i)=>card(x,states[i])).join('')}</div>
      <details class="chitHelp"><summary>How do interest and renewals work?</summary>
      <p>Each estimate uses the principal at the start of the loan year × the annual rate. Enter your lender’s figure for a shorter term, subsidies, daily interest or special rates.</p>
      <p>The next interest amount is reserved in its due month. A partial payment reduces the reserve by the interest paid. Paying down principal changes future estimates at renewal. A renewal sets the next due date and amount.</p>
      <p>Cash payments, including principal and fees, count as spending on their transaction date. Interest added to principal increases your debt without a cash deduction. Nothing here sends money or renews a bank loan.</p></details>`;
  }
  function persist(updated,message) {
    if(!Budget.valid(updated)) return alert('Check your loan amounts and dates. No changes were saved.');
    save(updated,message);
  }
  function form(x,type) {
    const t=x?.type || type || loanTypes[0];
    modal(x?'Edit loan':'Add loan',`
      <label>Loan type<select name="type">${options(types,t)}</select></label>
      <label>Name or lender (optional)<input name="title" maxlength="80" value="${escapeHTML(x?.name||'')}" placeholder="e.g. Farm loan"></label>
      ${amount('principal','Starting principal',x?.principal,.01)}
      <div class="pair">${rate(x?.rate)}${day('due',x?'First interest due':'Next interest due',x?.firstDue||'')}</div>
      ${amount('quote','Interest quoted by lender',x?.quote,0,true)}
      <p class="hint" id="loanEstimate"></p>
      <p>${x?.events.length?'These are the starting terms. Later renewals keep their recorded dates and rates.':'Only the next interest amount is reserved in its due month. Do not add a duplicate recurring bill.'}</p>
      ${warning()}
      <div class="formActions">${x?action('deleteLoan',icon('trash-2',16)+' Delete','danger',attrs(x)):''}
        ${submitBtn(x?'Save changes':'Save loan')}</div>`,v=>{
      const updated=editable();
      updated.loans??=[];
      const loan={id:x?.id||crypto.getRandomValues(new Uint32Array(4)).join('-'),type:v.type,name:v.title.trim()||v.type,
        principal:cash(v.principal),rate:Number(v.rate),quote:quote(v.quote),firstDue:v.due,events:x?.events || []};
      try { loanState(loan); } catch {return alert('These terms conflict with your recorded payments. Check the starting balance and due date.');}
      if(x) updated.loans[updated.loans.findIndex(a=>a.id===x.id)]=loan;
      else updated.loans.push(loan);
      persist(updated,'Loan saved');
    });
    const f=dialog.querySelector('form');
    function preview(){
      const v=f.elements;
      const estimate=yearlyInterest(cash(v.principal.value),Number(v.rate.value));
      $('#loanEstimate').textContent=v.quote.value?'Using the lender’s interest amount of '+money(cash(v.quote.value))+'.':
        (v.principal.value && v.rate.value?'Estimated interest '+money(estimate)+'. ':'')+'The estimate assumes a full year of simple interest. Enter the lender’s amount to override it.';
    }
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
    switch(a){
      case 'newLoan': return form(null,button.dataset.type);
      case 'editLoan': return form(x);
      case 'loanPayment': case 'bill': return payment(x,entry);
      case 'loanHistory': return history(x);
      case 'deleteEvent': case 'deleteLoan': return remove(x,entry);
    }
  }
  return {page,handle};
})();
