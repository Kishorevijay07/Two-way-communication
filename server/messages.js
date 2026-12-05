import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';

const dataDir = path.resolve(process.env.DATA_DIR || 'data');
const file = path.join(dataDir, 'messages.json');
let messages = [];
let queue = Promise.resolve();

export async function loadMessages() {
  await mkdir(dataDir, { recursive: true });
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('Invalid messages file');
    messages = parsed;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
export const allMessages = () => [...messages];
function persist() {
  const snapshot = JSON.stringify(messages);
  const temp = `${file}.${process.pid}.tmp`;
  queue = queue.catch(() => {}).then(async () => {
    await writeFile(temp, snapshot, { mode: 0o600 });
    await rename(temp, file);
  });
  return queue;
}
export async function addMessage(message) {
  const existing = messages.find(m => m.id === message.id);
  if (existing) return { message: existing, created: false };
  messages.push(message);
  try { await persist(); } catch (error) { messages.pop(); throw error; }
  return { message, created: true };
}
export async function importMessages(items) {
  const ids = new Set(messages.map(m => m.id));
  const fresh = items.filter(m => { if (ids.has(m.id)) return false; ids.add(m.id); return true; });
  if (!fresh.length) return [];
  messages.push(...fresh);
  try { await persist(); } catch (error) { messages.splice(-fresh.length); throw error; }
  return fresh;
}
