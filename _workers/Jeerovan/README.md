# Jeerovan Connect

Cloudflare runs only the pairing service. The static site loads
`assets/js/connect/hub.js` when a connected tool opens. One verified
WebRTC connection carries separate ordered channels for File Transfer,
Shared Clipboard, Shared Whiteboard and media controls. Disconnecting,
reloading or closing the tab ends the connection.

When both people open the same media tool, the inviter negotiates video
and audio transceivers without opening either device. The browsers exchange
the updated session descriptions over the verified data channel. The Worker
still accepts only the initial data-only offer and answer.

Screen Sharing and Remote Camera send video only after the viewer accepts.
Private Video Call lets each person choose their camera and mic settings.
Each browser starts capture on local approval and publishes only when both
have joined. During calls the browser adjusts video limits using available
outgoing bandwidth, packet loss and round-trip time. Ending a call or leaving
the tool stops capture and restores the sender settings for the next use.

## Environments

| Worker | Allowed browser origins |
| --- | --- |
| `jeerovan` | `https://jeerovan.github.io` |
| `jeerovan-dev` | `http://127.0.0.1:8080`, `http://localhost:8080` |

Each deployment has separate room storage and rate-limit counters. Preview
URLs are disabled. Browser origin checks reject other sites. Standalone
clients can set their own Origin header, so this is not client authentication.
The Worker limits attempts to 20 per client IP and 300 overall per minute
per Cloudflare location. Cloudflare rate limits are approximate. They do
not cap the account's bill.

A host opens `/v1/create`. The Worker issues a random, single-use 12-character
code. A guest joins via `/v1/join` with the code in the WebSocket subprotocol.
Invitation links use a URL fragment. Never log the subprotocol, SDP or code.
A room expires after five minutes. It forwards a data-channel offer and answer
and closes both sockets. An alarm and hibernating sockets let idle rooms expire.
The browser uses Cloudflare STUN without TURN. Compare the verification digits
on the two devices before accepting. Pair again if the direct connection fails.

## Testing from the repository root

Use Node, Wrangler 4 and the project's Edge test setup with playwright-core.
Start `node tests/server.cjs` in a separate terminal. The local website uses
the disposable deployment. Its links and QR codes resolve to the same computer.
For a local Worker instead, start another terminal running
`wrangler dev --config _workers/Jeerovan/wrangler.jsonc --env dev --port 8787`
and omit `--remote` from the first two checks below.

```powershell
node tests/connect.cjs --remote --expiry
node tests/transfer.cjs --remote --large
node tests/clipboard.cjs
node tests/whiteboard.cjs
node tests/sharing.cjs
node tests/call-quality.mjs
node tests/call.cjs
node tests/connect-origins.cjs --production
```

The video checks use synthetic capture sources with real WebRTC transport.
Use localhost or HTTPS to test capture manually. The optional expiry check
waits five minutes. The large transfer uses a real
257 MiB browser file with the native picker replaced by a temporary storage
handle. The origin check uses the deployed services and public homepage.

## Deployment

Deploy each environment separately from the repository root. No GitHub Pages
push is needed to update just the signaling code.

```powershell
wrangler deploy --config _workers/Jeerovan/wrangler.jsonc --env dev
wrangler deploy --config _workers/Jeerovan/wrangler.jsonc --env=
```

After manual review the disposable Worker can be removed independently.
Select only `jeerovan-dev` and its associated room namespace. Its removal
disables local pairing until the dev deployment is recreated.
