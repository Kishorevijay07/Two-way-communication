import { randomBytes, scryptSync } from 'node:crypto';
import { writeFile, readFile } from 'node:fs/promises';
import readline from 'node:readline';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl._writeToOutput = function (value) { if (!this.hidden) process.stdout.write(value); };
const ask = prompt => new Promise(resolve => rl.question(prompt, resolve));
try {
  let old = '';
  try { old = await readFile('.env', 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const users = {};
  for (const key of ['me', 'friend']) {
    const name = (await ask(`${key === 'me' ? 'Your' : 'Friend'} display name: `)).trim();
    if (!name || name.length > 40 || /[\r\n]/.test(name)) throw new Error('Names must have 1–40 characters on one line.');
    rl.hidden = true;
    const password = await ask(`Password for ${name} (at least 12 characters; hidden): `);
    rl.hidden = false; process.stdout.write('\n');
    if (password.length < 12) throw new Error('Each password must have at least 12 characters.');
    const salt = randomBytes(16).toString('hex');
    users[key] = { name, hash: `${salt}:${scryptSync(password, salt, 64).toString('hex')}` };
  }
  if (users.me.name === users.friend.name) throw new Error('Use different display names.');
  const retained = old.split('\n').filter(line => line && !/^(PASSWORD_HASH|USERS_JSON|PORT|DATA_DIR)=/.test(line));
  await writeFile('.env', `USERS_JSON=${JSON.stringify(users)}\nPORT=3001\nDATA_DIR=data\n${retained.join('\n')}${retained.length ? '\n' : ''}`, { mode: 0o600 });
  console.log('Two accounts configured. Restart the server.');
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { rl.close(); }
