let dbPromise;
const openDatabase = () => dbPromise ??= new Promise((resolve, reject) => {
  const request = indexedDB.open('note-to-self', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('messages', { keyPath: 'id' });
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
export async function transact(mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('messages', mode);
    const req = action(tx.objectStore('messages'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export const getMessages = () => transact('readonly', s => s.getAll());
export const saveMessages = messages => transact('readwrite', s => { for (const m of messages) s.put(m); });
export const removeMessage = id => transact('readwrite', s => s.delete(id));
export const clearMessages = () => transact('readwrite', s => s.clear());
export function parseBackup(value) {
  const items = Array.isArray(value) ? value : value?.messages;
  if (!Array.isArray(items) || items.length > 50000) throw new Error('Choose a valid backup with up to 50,000 messages.');
  return items.map(m => {
    const kind = m?.kind || 'text';
    const validText = typeof m?.text === 'string' && (kind === 'gif' ? m.text === '' : !!m.text.trim()) && m.text.length <= 10000;
    const validMedia = kind !== 'gif' || (typeof m.media === 'string' && /^data:image\/gif;base64,[A-Za-z0-9+/=]+$/.test(m.media) && m.media.length <= 1_400_000);
    if (!m || typeof m.id !== 'string' || !/^[\w-]{1,80}$/.test(m.id) || !['text', 'sticker', 'gif'].includes(kind) || !validText || !validMedia || typeof m.createdAt !== 'string' || !Number.isFinite(Date.parse(m.createdAt))) throw new Error('The backup contains an invalid message. Nothing was imported.');
    return { senderName: typeof m.senderName === 'string' ? m.senderName.slice(0,40) : '', outgoing: m.outgoing === true, id: m.id, kind, text: m.text, ...(kind === 'gif' ? { media: m.media } : {}), createdAt: new Date(m.createdAt).toISOString(), status: 'imported' };
  });
}
