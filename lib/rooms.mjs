import { randomInt, randomUUID } from 'node:crypto';
import { startGame, play, runBots } from './game.mjs';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ttl = 86400;
const memory = new Map();
const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const local = !process.env.VERCEL && process.env.NODE_ENV !== 'production' && !url;
async function redis(command) {
  if (!url || !token) throw new Error('Room storage is not configured');
  const res = await fetch(url, {method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(command)});
  if (!res.ok) throw new Error('Room storage unavailable');
  const body = await res.json();
  if (body.error) throw new Error('Room storage unavailable');
  return body.result;
}
const key = code => 'vyapar:room:'+code;
async function read(code) {
  if (local) {
    const entry = memory.get(code);
    if (!entry || entry.expires < Date.now()) { memory.delete(code); return null; }
    return entry.raw;
  }
  return redis(['GET',key(code)]);
}
async function write(code,raw,previous) {
  if (local) {
    const entry = memory.get(code);
    const current = entry && entry.expires >= Date.now() ? entry.raw : null;
    if (current !== previous) return false;
    memory.set(code,{raw,expires:Date.now()+ttl*1000}); return true;
  }
  if (previous === null) return (await redis(['SET',key(code),raw,'EX',ttl,'NX'])) === 'OK';
  const script = "if redis.call('GET',KEYS[1]) == ARGV[1] then redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]); return 1 else return 0 end";
  return (await redis(['EVAL',script,1,key(code),previous,raw,ttl])) === 1;
}
function nameOf(value) {
  const name = String(value || '').trim().slice(0,18);
  if (!name) throw new Error('Enter a player name');
  return name;
}
function publicRoom(room,me) {
  return {code:room.code,phase:room.phase,host:room.members[0].id,me:me.id,
    cap:room.cap,bots:room.bots,members:room.members.map(({id,name,ready}) => ({id,name,ready})),
    game:room.game || null};
}
function settings(room,body) {
  const cap = Number(body.cap), bots = Number(body.bots);
  if (!Number.isSafeInteger(cap) || cap < 1000 || cap > 10000000) throw new Error('Invalid starting amount');
  if (!Number.isInteger(bots) || bots < 0 || bots > 5 || bots+room.members.length > 6) throw new Error('Too many seats');
  room.cap = cap; room.bots = bots;
}
export async function handleRoom(body) {
  const action = body.action;
  if (action === 'create') {
    const name = nameOf(body.name);
    for (let attempt=0; attempt<8; attempt++) {
      const code = Array.from({length:6},() => alphabet[randomInt(alphabet.length)]).join('');
      const secret = randomUUID(), me = {id:'p0',name,ready:true,secret};
      const room = {code,phase:'lobby',cap:15000,bots:0,members:[me],game:null};
      if (await write(code,JSON.stringify(room),null)) return {...publicRoom(room,me),secret};
    }
    throw new Error('Could not create room. Try again.');
  }
  const code = String(body.code || '').trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(code)) throw new Error('Enter a six-character room code');
  const raw = await read(code);
  if (!raw) throw new Error('Room not found or expired');
  const room = JSON.parse(raw);
  if (room.phase === 'closed') throw new Error('Room closed');
  let me = room.members.find(m => m.secret === body.secret);
  if (action === 'join') {
    if (me) return publicRoom(room,me);
    if (room.phase !== 'lobby') throw new Error('Game already started');
    if (room.members.length+room.bots >= 6) throw new Error('Room is full');
    const slot = Array.from({length:6},(_,i) => 'p'+i).find(id => !room.members.some(m => m.id === id));
    me = {id:slot,name:nameOf(body.name),ready:false,secret:randomUUID()};
    room.members.push(me);
  } else {
    if (!me) throw new Error('Rejoin using the device that joined this room');
    if (action === 'state') return publicRoom(room,me);
    if (room.phase === 'lobby') {
      if (action === 'leave') {
        room.members = room.members.filter(m => m !== me);
        if (!room.members.length) room.phase = 'closed';
        room.bots = Math.min(room.bots,6-room.members.length);
        if (!await write(code,JSON.stringify(room),raw)) throw new Error('Room changed. Refresh and try again.');
        return {left:true};
      }
      if (action === 'ready') me.ready = !!body.ready;
      else if (action === 'settings' && me === room.members[0]) settings(room,body);
      else if (action === 'start' && me === room.members[0]) {
        if (room.members.length+room.bots < 2) throw new Error('At least two seats are required');
        if (room.members.some(m => !m.ready)) throw new Error('Wait for everyone to be ready');
        const free = Array.from({length:6},(_,i) => 'p'+i).filter(id => !room.members.some(m => m.id === id));
        room.game = startGame([...room.members.map(m => ({id:m.id,name:m.name})),
          ...Array.from({length:room.bots},(_,i) => ({id:free[i],name:'Computer '+(i+1),bot:true}))],room.cap);
        room.phase = 'game'; runBots(room.game);
      } else throw new Error('Only the host can change room settings or start');
    } else if (action === 'play') {
      play(room.game,me.id,body.move,body.data || {});
    } else throw new Error('Unknown room action');
  }
  if (!await write(code,JSON.stringify(room),raw)) throw new Error('Room changed. Refresh and try again.');
  return {...publicRoom(room,me),...(action === 'join' ? {secret:me.secret} : {})};
}
