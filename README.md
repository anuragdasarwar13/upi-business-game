# Vyapar Pay

An Indian city business board game with local play and online rooms for 2–6 seats.

## Play online

1. Open **Online rooms**, enter your name and create a room.
2. Share the six-character code. Other players open the same deployment on their devices and join with the code.
3. The host can set the starting balance and add computer players. Everyone marks themselves ready, then the host starts.
4. Turns, dice, purchases, payments and balances synchronize automatically. A split purchase or rent request requires the other player to accept.
5. Refreshing the same browser reconnects to its saved seat. Room data expires after 24 hours without a write. Leaving the lobby frees the seat. During a game, use **Leave game** on your turn to exit the game.

All money and UPI IDs are fictional. No bank or payment app is connected.

## Local development

Use Node.js 20 or newer.

```sh
npm test
npm run dev
```

Open http://localhost:3000. The development server stores rooms in memory, so restarting it clears them. For testing from another device on the same network, open the host computer’s LAN address on port 3000.

## Deploy on Vercel

Deploy the repository as a Vercel project with the default settings. The `api/room.js` function handles room requests. Online rooms require an Upstash Redis REST database available to the deployment.

Set these environment variables in the Vercel project, then redeploy.

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

Existing integrations providing `KV_REST_API_URL` and `KV_REST_API_TOKEN` are also supported. Keep these values on the server. Without room storage configured, local play remains available and online room requests return an error.

The online game state is updated by the server. Clients refresh room state every 2.5 seconds. Computer turns resolve on the server. The development and deployment implementations use the same game logic.
