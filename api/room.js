import { handleRoom } from '../lib/rooms.mjs';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if (req.method !== 'POST') return res.status(405).json({error:'Use POST'});
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || typeof body !== 'object') throw new Error('Invalid request');
    return res.status(200).json(await handleRoom(body));
  } catch (error) {
    return res.status(400).json({error:error.message || 'Room request failed'});
  }
}
