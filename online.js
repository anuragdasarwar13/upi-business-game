// Online rooms use the same board and dialogs as local play.
const ROOM_KEY = 'vyapar-room-v1';
let roomBusy = false, roomTimer, prefs = {sound:S.sound,dark:S.dark};
const localSetup = setup, localRender = render;
const localActions = {roll, nextTurn, buy, payRent, sell, doPay, borrow, repay, leave, pause};

async function roomRequest(action, extra={}) {
  const response = await fetch((window.VYAPAR_API_BASE || '') + '/api/room', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,code:online?.code,secret:online?.secret,...extra})
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Room request failed');
  return data;
}
function rememberRoom() {
  try { localStorage.setItem(ROOM_KEY,JSON.stringify({code:online.code,secret:online.secret})); } catch {}
}
function updateRoom(room, force=false) {
  const changed = force || JSON.stringify(online.room) !== JSON.stringify(room);
  online.room = room;
  if (!changed) return;
  if (room.phase === 'game') {
    S = {...room.game,...prefs};
    moving = false;
  }
  render();
}
async function roomAction(action, extra={}, after) {
  if (roomBusy) return false;
  roomBusy = true;
  try {
    const room = await roomRequest(action,extra);
    if (room.left) { disconnectRoom(); return true; }
    if (dlg.open) dlg.close();
    updateRoom(room);
    if (after) after(room);
    return true;
  } catch (e) {
    const message = e.message || 'Could not reach the room';
    if (dlg.open) {
      let error = dlg.querySelector('[role="alert"]');
      if (!error) { error = document.createElement('p'); error.setAttribute('role','alert'); dlg.prepend(error); }
      error.textContent = message;
    } else toast(message);
    return false;
  }
  finally { roomBusy = false; }
}
function sendMove(move,data={},after) {
  return roomAction('play',{move,data},after);
}
async function pollRoom() {
  if (!online || roomBusy) return;
  roomBusy = true;
  const session = online;
  try {
    const room = await roomRequest('state');
    if (online !== session) return;
    if (JSON.stringify(session.room) !== JSON.stringify(room)) {
      if (dlg.open) dlg.close();
      updateRoom(room);
    }
  } catch (e) {
    if (e.message.includes('expired') || e.message.includes('Room closed') || e.message.includes('Rejoin')) {
      disconnectRoom(); toast(e.message);
    }
  } finally { roomBusy = false; }
}
function enterRoom(room,secret) {
  online = {code:room.code,secret:secret || room.secret,room:null};
  prefs = {sound:S.sound,dark:S.dark};
  delete room.secret;
  rememberRoom();
  $('#pau').style.display = 'none'; $('#rst').style.display = 'none';
  if (dlg.open) dlg.close();
  tab = 'Board';
  updateRoom(room,true);
  clearInterval(roomTimer);
  roomTimer = setInterval(pollRoom,2500);
}
function disconnectRoom() {
  clearInterval(roomTimer);
  online = null;
  $('#pau').style.display = ''; $('#rst').style.display = '';
  try { localStorage.removeItem(ROOM_KEY); } catch {}
  moving = false; tab = 'Board';
  try { S = JSON.parse(localStorage.getItem(KEY)) || {players:[],tx:[],own:{},turn:0,due:{}}; }
  catch { S = {players:[],tx:[],own:{},turn:0,due:{}}; }
  S = {...S,...prefs}; S.pos = S.pos || {}; S.cap = S.cap || START;
  if (dlg.open) dlg.close();
  render();
}
function roomMenu() {
  if (online) return roomInfo();
  if (moving || botBusy) return toast('Wait for the current turn to finish');
  open(`<h2>Online multiplayer</h2><p>Create a private room or join with a code.</p>
    <label>Your name<input id="roomName" maxlength="18" placeholder="Player name"></label>
    <label>Room code to join<input id="roomCode" maxlength="6" placeholder="ABC234" style="text-transform:uppercase"></label>
    <div class="row"><button class="pri" onclick="enterFromMenu('create')">Create room</button>
    <button onclick="enterFromMenu('join')">Join room</button></div>`);
}
async function enterFromMenu(action) {
  if (roomBusy) return;
  const name = $('#roomName').value.trim(), code = $('#roomCode').value.trim().toUpperCase();
  if (!name) return toast('Enter your name');
  if (action === 'join' && !/^[A-Z2-9]{6}$/.test(code)) return toast('Enter a six-character room code');
  roomBusy = true;
  try { const room = await roomRequest(action,{name,code}); enterRoom(room); }
  catch (e) {
    let error = dlg.querySelector('[role="alert"]');
    if (!error) { error = document.createElement('p'); error.setAttribute('role','alert'); dlg.prepend(error); }
    error.textContent = e.message || 'Could not reach the room';
  }
  finally { roomBusy = false; }
}
function roomInfo() {
  open(`<h2>Room ${esc(online.code)}</h2><p>Share this code with the other players. Your seat can be resumed on this browser.</p>
    <div class="row"><button onclick="copyRoomCode()">Copy code</button>
    <button onclick="disconnectRoom()">Return to local game</button></div>
    <p><small>Returning to local play keeps your online seat for reconnection.</small></p>`);
}
async function copyRoomCode() {
  try { await navigator.clipboard.writeText(online.code); toast('Room code copied'); }
  catch { toast('Room code: '+online.code); }
}
function lobby() {
  const r = online.room, host = r.me === r.host, me = r.members.find(m => m.id === r.me);
  $('#nav').innerHTML = '';
  $('#app').innerHTML = `<div class="card"><h2>Multiplayer lobby</h2>
    <p>Room code <strong style="font-size:1.5rem;letter-spacing:.15em">${esc(r.code)}</strong>
    <button onclick="copyRoomCode()">Copy</button></p>
    <div class="grid">${r.members.map(m=>`<div class="card"><h3>${esc(m.name)} ${m.id===r.me?'(you)':''}</h3>
    <small>${m.id===r.host?'Host · ':''}${m.ready?'Ready':'Waiting'}</small></div>`).join('')}</div>
    <div class="row"><button class="pri" onclick="roomAction('ready',{ready:${!me.ready}})">${me.ready?'Not ready':'I’m ready'}</button>
    <button onclick="roomAction('leave')">Leave lobby</button></div>
    ${host?`<hr><h3>Host settings</h3><label>Starting amount (₹)
    <input id="roomCap" type="number" min="1000" value="${r.cap}"></label>
    <label>Computer players <select id="roomBots">${Array.from({length:7-r.members.length},(_,i)=>`<option value="${i}" ${r.bots===i?'selected':''}>${i}</option>`).join('')}</select></label>
    <div class="row"><button onclick="saveRoomSettings()">Save settings</button>
    <button class="pri" onclick="roomAction('start')">Start game</button></div>`:'<p>Waiting for the host to start.</p>'}
    <p><small>2–6 seats. Everyone must be ready before the host starts.</small></p></div>`;
}
function saveRoomSettings() {
  roomAction('settings',{cap:Number($('#roomCap').value),bots:Number($('#roomBots').value)},()=>toast('Settings saved'));
}
render = function() {
  if (online?.room?.phase === 'lobby') {
    document.body.className = prefs.dark?'dark':'';
    $('#snd').textContent = prefs.sound?'🔊 Soundbox on':'🔇 Soundbox off';
    lobby(); return;
  }
  localRender();
  if (!online || online.room?.phase !== 'game') return;
  const r = online.room, q = S.proposal;
  let html = `<div class="card" style="margin:12px 0"><div class="row"><b>Online room ${esc(r.code)}</b>
    <button onclick="roomInfo()">Room options</button></div>`;
  if (q) {
    const from = P(q.from), partner = P(q.partner), city = PROPS[q.property][0];
    const total = q.kind === 'buy' ? PROPS[q.property][1] : rentOf(q.property);
    html += `<p>${esc(from.name)} requests a 50:50 split with ${esc(partner.name)} for ${city}. Your share is ${inr(Math.floor(total/2))}.</p>`;
    if (r.me === q.partner) html += `<div class="row"><button class="pri" onclick="sendMove('respond',{accept:true})">Accept</button>
      <button onclick="sendMove('respond',{accept:false})">Decline</button></div>`;
    if (r.me === q.from) html += '<button onclick="sendMove(\'cancel\')">Cancel request</button>';
  }
  if (S.events?.length) html += `<small>${esc(S.events[0])}</small>`;
  const city = SQ[S.pos[r.me]||0];
  if (cur().id === r.me && S.rolled && !q && !winner() && typeof city === 'number') {
    if (S.owe === city || !S.own[city]) html += `<div class="row"><button class="pri" onclick="propModal(${city})">${S.owe===city?'Pay rent':'View purchase'}</button></div>`;
  }
  html += '</div>';
  $('#app').insertAdjacentHTML('afterbegin',html);
};
setup = function(n=2) {
  localSetup(n);
  $('#app').insertAdjacentHTML('afterbegin',`<div class="card" style="margin-bottom:12px"><h2>Play online</h2>
    <p>Create a room or join friends on another device.</p><button class="pri" onclick="roomMenu()">Create or join room</button></div>`);
};
const localPropModal = propModal;
propModal = function(i) {
  if (online && (!S.rolled || cur().id !== online.room.me || S.proposal)) return;
  return localPropModal(i);
};
roll = function() {
  if (!online) return localActions.roll();
  return sendMove('roll',{},() => {
    if (winner() || cur().id !== online.room.me) return;
    const q = SQ[S.pos[cur().id]||0];
    if (typeof q === 'number' && (!S.own[q] || S.owe === q)) propModal(q);
    else if (q === 'Chance') open(`<h2>Chance</h2><p>${esc(S.events[0]||'Chance resolved')}</p>`);
  });
};
nextTurn = function() { return online ? sendMove('next') : localActions.nextTurn(); };
buy = function(i) {
  if (!online) return localActions.buy(i);
  const partner = $('#b')?.value;
  return partner ? sendMove('propose',{kind:'buy',property:i,partner},()=>toast('Split request sent'))
    : sendMove('buy',{property:i},()=>success(PROPS[i][1],PROPS[i][0]+' is now yours'));
};
payRent = function(i) {
  if (!online) return localActions.payRent(i);
  const partner = $('#b')?.value;
  return partner ? sendMove('propose',{kind:'rent',property:i,partner},()=>toast('Split request sent'))
    : sendMove('rent',{property:i},()=>success(rentOf(i),'Rent paid for '+PROPS[i][0]));
};
sell = function(i) { return online ? sendMove('sell',{property:i},()=>toast('Property sold')) : localActions.sell(i); };
doPay = function() {
  if (!online) return localActions.doPay();
  const to = $('#to').value, amount = Number($('#amt').value), note = $('#note').value.trim();
  return sendMove('pay',{to,amount,note},()=>success(amount,'To '+P(to).name));
};
borrow = function() {
  if (!online) return localActions.borrow();
  const amount = Number($('#la').value);
  return sendMove('borrow',{amount},()=>loanModal());
};
repay = function() {
  if (!online) return localActions.repay();
  const amount = Number($('#la').value);
  return sendMove('repay',{amount},()=>loanModal());
};
leave = function() { return online ? sendMove('leave') : localActions.leave(); };
pause = function() { return online ? roomInfo() : localActions.pause(); };
const roomButton = document.createElement('button');
roomButton.textContent = '🌐 Online rooms';
roomButton.onclick = roomMenu;
$('#rst').before(roomButton);
$('#rst').onclick = () => online ? roomInfo() : open('<h2>Start a new game?</h2><p>This erases balances, properties and the passbook.</p><button class="pri" onclick="wipe()">Erase and restart</button>');
$('#pau').onclick = () => { if (online) roomInfo(); else if (S.players.length) pause(); };
$('#snd').onclick = () => {
  S.sound = !S.sound; prefs.sound = S.sound; save();
  $('#snd').textContent = S.sound?'🔊 Soundbox on':'🔇 Soundbox off';
};
$('#thm').onclick = () => {
  S.dark = !S.dark; prefs.dark = S.dark; save(); document.body.className = S.dark?'dark':'';
};
render();
// Restore a previously joined room on this browser.
try {
  const savedRoom = JSON.parse(localStorage.getItem(ROOM_KEY));
  if (savedRoom?.code && savedRoom?.secret) {
    roomRequest('state',savedRoom).then(r=>enterRoom(r,savedRoom.secret)).catch(()=>{});
  }
} catch {}
