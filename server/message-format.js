export function validMessage(message) {
  if (!message || typeof message.id !== 'string' || !/^[\w-]{1,80}$/.test(message.id)) return false;
  const kind = message.kind || 'text';
  if (kind === 'text') return typeof message.text === 'string' && !!message.text.trim() && message.text.length <= 10000;
  if (kind === 'sticker') return typeof message.text === 'string' && /^[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]{1,16}$/u.test(message.text);
  if (kind === 'gif') return message.text === '' && typeof message.media === 'string' && /^data:image\/gif;base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(message.media) && message.media.length <= 1_400_000;
  return false;
}
