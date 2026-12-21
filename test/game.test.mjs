import test from 'node:test';
import assert from 'node:assert/strict';
import {startGame,play,SQ} from '../lib/game.mjs';
import {handleRoom} from '../lib/rooms.mjs';

test('online game supports purchases, loans and turn ownership', () => {
  const s = startGame([{id:'p0',name:'Asha'},{id:'p1',name:'Ravi'}]);
  assert.equal(s.players[1].bal,15000);
  assert.throws(() => play(s,'p1','roll'),/turn/);
  s.rolled = true; s.pos.p0 = SQ.indexOf(11);
  play(s,'p0','buy',{property:11});
  assert.deepEqual(s.own[11],['p0']);
  assert.equal(s.players[0].bal,13800);
  play(s,'p0','borrow',{amount:1000});
  assert.equal(s.players[0].loan,1100);
  play(s,'p0','repay',{amount:1100});
  assert.equal(s.players[0].loan,0);
  play(s,'p0','next');
  assert.equal(s.turn,1);
  assert.throws(() => play(s,'p0','pay',{to:'p1',amount:1}),/turn/);
});

test('split purchases require the other player to agree', () => {
  const s = startGame([{name:'Asha'},{name:'Ravi'}]);
  s.rolled = true; s.pos.p0 = SQ.indexOf(11);
  play(s,'p0','propose',{kind:'buy',property:11,partner:'p1'});
  assert.equal(s.own[11],undefined);
  assert.throws(() => play(s,'p0','respond',{accept:true}),/request/);
  play(s,'p1','respond',{accept:true});
  assert.deepEqual(s.own[11],['p0','p1']);
  assert.equal(s.players[0].bal,14400);
  assert.equal(s.players[1].bal,14400);
});

test('room creation, joining, readiness and reconnection', async () => {
  const a = await handleRoom({action:'create',name:'Asha'});
  const b = await handleRoom({action:'join',code:a.code,name:'Ravi'});
  assert.notEqual(a.secret,b.secret);
  await assert.rejects(handleRoom({action:'start',code:a.code,secret:a.secret}),/ready/);
  await handleRoom({action:'ready',code:a.code,secret:b.secret,ready:true});
  const game = await handleRoom({action:'start',code:a.code,secret:a.secret});
  assert.equal(game.phase,'game');
  const resumed = await handleRoom({action:'state',code:a.code,secret:b.secret});
  assert.equal(resumed.me,'p1');
  assert.equal(resumed.game.players.length,2);
  const rolled = await handleRoom({action:'play',code:a.code,secret:a.secret,move:'roll'});
  assert.equal(rolled.game.rolled,true);
  await assert.rejects(handleRoom({action:'play',code:a.code,secret:b.secret,move:'roll'}),/turn/);
});

test('lobby host transfers when leaving', async () => {
  const a = await handleRoom({action:'create',name:'Asha'});
  const b = await handleRoom({action:'join',code:a.code,name:'Ravi'});
  await handleRoom({action:'leave',code:a.code,secret:a.secret});
  const c = await handleRoom({action:'join',code:a.code,name:'Meera'});
  assert.equal(c.host,b.me);
  assert.notEqual(c.me,b.me);
});
