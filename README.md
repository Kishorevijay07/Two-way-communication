# Between Us

A static Vite app for two browsers. Enter a display name and create an invite. Send the invite privately to your friend, who selects Join with invite and returns a reply code. Paste their reply and keep both tabs open. Reloading or disconnecting requires new codes.

Messages, stickers and GIFs travel over an encrypted WebRTC data channel. A public Google STUN service helps browsers discover network addresses. There is no account server, message relay or offline delivery. Some network pairs require a TURN relay and cannot connect in this setup.

History stays in each browser's IndexedDB. Export JSON to back up history, including GIFs, and import it to merge by message ID. Incognito history is temporary. Existing server exports can be imported manually.

Run npm install and npm run dev locally. On the existing Vercel project use Vite, npm run build, and the dist output directory. No secrets or server setup are needed.
