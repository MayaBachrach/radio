# Cloud uploads (Cloudflare Worker + R2)

Friends upload MP3s at `studio/upload.html`; the schedule updates immediately, with no GitHub issue or redeploy. Songs inside an hour are shuffled, identically for every listener.

## One-time setup

1. Create a free account at <https://dash.cloudflare.com/sign-up>.
2. In the dashboard open **R2** and enable it. Cloudflare asks for a payment method even on the free tier; check the current limits and prices there.
3. Install Node.js 22 or newer, then from this folder:

```bash
npx wrangler login
npx wrangler r2 bucket create mayu-radio
npx wrangler deploy
npx wrangler secret put FRIEND_CODE   # pick a long code and share it only with friends
```

4. `deploy` prints an address such as `https://mayu-radio.NAME.workers.dev`. Put it, with a trailing `/`, in `extension/config.js`, then commit and push.

## Good to know

- Anyone with the friend code can upload and replace slots. Change it with `npx wrangler secret put FRIEND_CODE`.
- Uploaded songs are publicly streamable. Only upload recordings you have the right to share.
- Limits: 30 songs per playlist, 15 MB per song, 9 GB in total. Replaced playlists stay in storage until deleted in the dashboard.
- Once the first upload is made, the player follows the cloud schedule. It is seeded from the published `station.json`; later GitHub-issue bookings no longer reach the player.
