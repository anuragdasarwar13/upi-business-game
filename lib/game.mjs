import { randomInt } from 'node:crypto';

export const PROPS = [
  ['Mumbai',4000,600],['Delhi',3800,550],['Bengaluru',3500,500],
  ['Hyderabad',3000,420],['Chennai',2800,400],['Pune',2500,350],
  ['Kolkata',2400,320],['Ahmedabad',2200,300],['Jaipur',2000,260],
  ['Lucknow',1800,230],['Nagpur',1500,200],['Indore',1200,160]
];
export const SQ = ['Start',11,10,9,'Chance',8,7,6,'Chai break',5,4,3,'Chance',2,1,0];
export const AV = ['🦁','🐯','🦚','🐘','🦊','🐼'];
export const COL = ['#e5484d','#0a9d6e','#2979ff','#f59e0b','#a43ed6','#0891b2'];
const check = (ok, message) => { if (!ok) throw new Error(message); };
const alive = s => s.players.filter(p => !p.out);
const player = (s,id) => s.players.find(p => p.id === id);
const current = s => s.players[s.turn];
const rent = (s,i) => PROPS[i][2] * (1 + Math.floor(s.moves / (3 * s.players.length)));
const whole = n => Number.isSafeInteger(n) && n > 0;
const shares = (n,count) => count === 1 ? [n] : [Math.ceil(n/2), Math.floor(n/2)];
function transfer(s, from, to, amount, note) {
  if (!amount || from === to) return;
  if (from !== 'bank') {
    check(player(s,from)?.bal >= amount, 'Insufficient balance');
    player(s,from).bal -= amount;
  }
  if (to !== 'bank') player(s,to).bal += amount;
  s.tx.unshift({f:from,t:to,a:amount,note,at:Date.now()});
  s.tx = s.tx.slice(0,500);
}
function sell(s,i) {
  const owners = s.own[i];
  check(owners?.length, 'Property has no owner');
  delete s.own[i];
  shares(PROPS[i][1]/2,owners.length).forEach((n,k) =>
    transfer(s,'bank',owners[k],n,'Sold '+PROPS[i][0]));
}
function force(s,p,recipients) {
  const total = recipients.reduce((n,r) => n+r[1],0);
  for (const i of Object.keys(s.own)) {
    if (p.bal >= total) break;
    if (s.own[i].includes(p.id)) sell(s,i);
  }
  const short = p.bal < total;
  for (const [to,n,note] of recipients) transfer(s,p.id,to,Math.min(n,p.bal),note);
  if (short) {
    p.out = true; p.bal = 0; p.loan = 0;
    delete s.due[p.id];
    for (const i of Object.keys(s.own)) {
      s.own[i] = s.own[i].filter(id => id !== p.id);
      if (!s.own[i].length) delete s.own[i];
    }
    s.owe = null;
  }
}
function fund(s,p) {
  if (!p.funded) { p.funded = true; transfer(s,'bank',p.id,s.cap,'Starting money'); }
}
export function startGame(seats,cap=15000) {
  check(seats.length >= 2 && seats.length <= 6, 'Use 2 to 6 seats');
  check(Number.isSafeInteger(cap) && cap >= 1000 && cap <= 10000000, 'Invalid starting amount');
  const players = seats.map((p,i) => ({
    id:p.id || 'p'+i, name:String(p.name || (p.bot?'Computer ':'Player ')+(i+1)).trim().slice(0,18),
    av:AV[i],color:COL[i],bot:!!p.bot,upi:'player'+(i+1)+'@vyapar',bal:0,loan:0
  }));
  const s = {players,cap,tx:[],own:{},turn:0,due:{},pos:{},rolled:false,owe:null,die:0,moves:0,events:[]};
  // Every online seat can participate in a split from the first turn.
  players.forEach(p => fund(s,p));
  return s;
}
function event(s,message) { s.events.unshift(message); s.events = s.events.slice(0,20); }
function roll(s) {
  const p = current(s);
  check(!s.rolled && !p.out && alive(s).length > 1, 'Cannot roll now');
  s.rolled = true; s.die = randomInt(1,7);
  const before = s.pos[p.id] || 0;
  if (before+s.die >= SQ.length) transfer(s,'bank',p.id,2000,'Passed Start');
  s.pos[p.id] = (before+s.die)%SQ.length;
  const q = SQ[s.pos[p.id]];
  event(s,p.name+' rolled '+s.die+' and landed on '+(typeof q === 'number' ? PROPS[q][0] : q));
  if (q === 'Chance') {
    const e = randomInt(0,7);
    const messages = ['UPI Server Down! ₹200 due next turn.','Cashback ₹300.','Tax: pay 10% of cash.',
      'Diwali bonus ₹500.','Electricity bill ₹250.','FASTag recharge ₹100.','Shagun ₹100 from each player with enough cash.'];
    if (e === 0) s.due[p.id] = (s.due[p.id] || 0)+200;
    else if (e === 1 || e === 3) transfer(s,'bank',p.id,e===1?300:500,messages[e]);
    else if (e === 6) alive(s).filter(x => x !== p && x.bal >= 100).forEach(x => transfer(s,x.id,p.id,100,'Shagun'));
    else force(s,p,[['bank',e===2?Math.round(p.bal/10):e===4?250:100,messages[e]]]);
    event(s,'Chance: '+messages[e]);
  } else if (typeof q === 'number' && s.own[q] && !s.own[q].includes(p.id)) {
    s.owe = q;
  }
}
function next(s) {
  const p = current(s);
  check(s.rolled || p.out, 'Roll first');
  if (s.owe != null && !p.out && s.own[s.owe]) {
    const owners = s.own[s.owe], i = s.owe;
    check(p.bal < rent(s,i), 'Pay rent first');
    force(s,p,shares(rent(s,i),owners.length).map((n,k) => [owners[k],n,'Rent for '+PROPS[i][0]]));
  }
  s.owe = null; s.rolled = false; s.moves++;
  if (alive(s).length <= 1) return;
  do { s.turn = (s.turn+1)%s.players.length; } while (current(s).out);
  const q = current(s);
  fund(s,q);
  const due = s.due[q.id]; delete s.due[q.id];
  if (due) force(s,q,[['bank',due,'Server Down penalty']]);
  if (q.out && alive(s).length > 1) next(s);
}
export function play(s, id, action, data={}) {
  const p = current(s);
  if (action === 'respond' || action === 'cancel') {
    const q = s.proposal;
    check(q && (action === 'respond' ? q.partner === id : q.from === id), 'No request for this player');
    if (action === 'respond' && data.accept === true) {
      const a = player(s,q.from), b = player(s,q.partner);
      check(a && b && !a.out && !b.out, 'Player unavailable');
      const i = q.property, total = q.kind === 'buy' ? PROPS[i][1] : rent(s,i);
      const parts = shares(total,2);
      check(a.bal >= parts[0] && b.bal >= parts[1], 'Insufficient balance for split');
      if (q.kind === 'buy') {
        transfer(s,a.id,'bank',parts[0],'Bought '+PROPS[i][0]+' (split)');
        transfer(s,b.id,'bank',parts[1],'Bought '+PROPS[i][0]+' (split)');
        s.own[i] = [a.id,b.id];
      } else {
        const owners = s.own[i], owed = shares(total,owners.length);
        let k = 0;
        [a,b].forEach((payer,n) => {
          let left = parts[n];
          while (left > 0) {
            const part = Math.min(left,owed[k]);
            transfer(s,payer.id,owners[k],part,'Rent for '+PROPS[i][0]);
            left -= part; owed[k] -= part; if (!owed[k]) k++;
          }
        });
        s.owe = null;
      }
    }
    s.proposal = null;
    event(s,action === 'respond' && data.accept === true ? 'Split accepted.' : 'Split cancelled or declined.');
    runBots(s); return;
  }
  check(!s.proposal, 'Wait for the split request to be answered');
  check(alive(s).length > 1 && p.id === id && !p.bot && !p.out, 'It is not your turn');
  const i = Number(data.property), validProp = Number.isInteger(i) && i >= 0 && i < PROPS.length;
  if (action === 'roll') {
    roll(s);
    if (p.out && alive(s).length > 1) next(s);
  }
  else if (action === 'next') next(s);
  else if (action === 'propose') {
    const i = Number(data.property), partner = player(s,data.partner);
    check(Number.isInteger(i) && i >= 0 && i < PROPS.length && partner && partner.id !== p.id && !partner.bot && !partner.out, 'Invalid split partner');
    check(data.kind === 'buy' && s.rolled && SQ[s.pos[p.id]] === i && !s.own[i] ||
      data.kind === 'rent' && s.owe === i && s.own[i] && !s.own[i].includes(partner.id), 'Invalid split request');
    const total = data.kind === 'buy' ? PROPS[i][1] : rent(s,i);
    const parts = shares(total,2);
    check(p.bal >= parts[0] && partner.bal >= parts[1], 'Insufficient balance for split');
    s.proposal = {from:p.id,partner:partner.id,property:i,kind:data.kind};
  }
  else if (action === 'buy') {
    check(validProp && s.rolled && SQ[s.pos[p.id]] === i && !s.own[i], 'Cannot buy this property');
    const cost = PROPS[i][1];
    check(p.bal >= cost, 'Insufficient balance');
    transfer(s,p.id,'bank',cost,'Bought '+PROPS[i][0]); s.own[i] = [p.id];
  } else if (action === 'rent') {
    check(validProp && s.owe === i && s.own[i], 'No rent due here');
    const owners = s.own[i], amounts = shares(rent(s,i),owners.length);
    check(p.bal >= rent(s,i), 'Insufficient balance');
    owners.forEach((id,k) => transfer(s,p.id,id,amounts[k],'Rent for '+PROPS[i][0]));
    s.owe = null;
  } else if (action === 'sell') {
    check(validProp && s.own[i]?.includes(p.id), 'You do not own this property'); sell(s,i);
  } else if (action === 'pay') {
    check(whole(data.amount) && data.to !== p.id && (data.to === 'bank' || alive(s).some(x => x.id === data.to)), 'Invalid payment');
    transfer(s,p.id,data.to,data.amount,String(data.note || '').slice(0,60));
  } else if (action === 'borrow') {
    const max = Math.floor((s.cap/2-(p.loan||0))/1.1);
    check(whole(data.amount) && data.amount <= max, 'Invalid loan amount');
    p.loan = (p.loan||0)+Math.ceil(data.amount*11/10);
    transfer(s,'bank',p.id,data.amount,'Loan');
  } else if (action === 'repay') {
    check(whole(data.amount) && data.amount <= p.loan && data.amount <= p.bal, 'Invalid repayment');
    p.loan -= data.amount; transfer(s,p.id,'bank',data.amount,'Loan repayment');
  } else if (action === 'leave') {
    p.out = true; p.bal = 0; p.loan = 0;
    for (const j of Object.keys(s.own)) {
      s.own[j] = s.own[j].filter(x => x !== p.id);
      if (!s.own[j].length) delete s.own[j];
    }
    s.owe = null; s.rolled = true;
    if (alive(s).length > 1) next(s);
  } else throw new Error('Unknown action');
  runBots(s);
}
export function runBots(s) {
  for (let n=0; n<12 && alive(s).length > 1 && current(s).bot; n++) {
    const p = current(s);
    if (!s.rolled) roll(s);
    const i = SQ[s.pos[p.id]];
    if (!p.out && typeof i === 'number' && !s.own[i] && p.bal-PROPS[i][1] >= 2000) {
      transfer(s,p.id,'bank',PROPS[i][1],'Bought '+PROPS[i][0]); s.own[i] = [p.id];
    }
    if (s.owe != null && !p.out) {
      const j = s.owe, owners = s.own[j];
      if (owners) {
        const amounts = shares(rent(s,j),owners.length);
        force(s,p,owners.map((id,k) => [id,amounts[k],'Rent for '+PROPS[j][0]]));
      }
      s.owe = null;
    }
    if (alive(s).length > 1) next(s);
  }
}
