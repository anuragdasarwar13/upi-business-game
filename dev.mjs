import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import handler from './api/room.js';

createServer(async (req,res) => {
  const path = new URL(req.url,'http://localhost').pathname;
  if (path === '/api/room') {
    let data = '';
    for await (const chunk of req) {
      data += chunk;
      if (data.length > 16384) { res.writeHead(413).end(); return; }
    }
    try { req.body = JSON.parse(data || '{}'); } catch { req.body = {}; }
    res.status = n => { res.statusCode = n; return res; };
    res.json = obj => { res.setHeader('Content-Type','application/json'); res.end(JSON.stringify(obj)); };
    await handler(req,res); return;
  }
  const files = {'/':'index.html','/index.html':'index.html','/online.js':'online.js'};
  if (!files[path]) { res.writeHead(404).end(); return; }
  try {
    res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8');
    res.end(await readFile(new URL(files[path],import.meta.url)));
  } catch { res.writeHead(404).end(); }
}).listen(process.env.PORT || 3000,'0.0.0.0',() => console.log('Vyapar Pay on port '+(process.env.PORT || 3000)));
