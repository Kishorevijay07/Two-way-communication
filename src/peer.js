import { parseBackup } from './storage.js';

export function decodeCode(code, type) {
  try {
    const value = JSON.parse(atob(code.trim()));
    if (value.type === type && typeof value.sdp === 'string' && value.sdp.startsWith('v=0')) return value;
  } catch {}
  throw Error('Paste the complete ' + (type === 'offer' ? 'invite' : 'reply') + ' code.');
}

export function peerSession(onState, onMessage) {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  let channel, incoming = '', closed = false;
  function bind(dc) {
    channel = dc;
    dc.onopen = () => !closed && onState('Connected');
    dc.onclose = () => !closed && onState('Disconnected');
    dc.onmessage = ({data}) => {
      if (typeof data !== 'string' || data.length > 8192 || incoming.length + data.length > 1500000) { dc.close(); return; }
      if (data !== '') { incoming += data; return; }
      const frame = incoming;
      incoming = '';
      try {
        const raw = JSON.parse(frame);
        const [message] = parseBackup([raw]);
        onMessage({...message, outgoing:false});
      } catch { dc.close(); }
    };
  }
  pc.ondatachannel = e => bind(e.channel);
  pc.onconnectionstatechange = () => {
    if (!closed && ['failed','disconnected'].includes(pc.connectionState)) onState('Disconnected');
    if (!closed && pc.connectionState === 'connected' && channel?.readyState === 'open') onState('Connected');
  };
  async function code(description) {
    await pc.setLocalDescription(description);
    const deadline = Date.now() + 10000;
    while (!closed && pc.iceGatheringState !== 'complete' && Date.now() < deadline) await new Promise(r => setTimeout(r, 100));
    if (closed || !pc.localDescription.sdp.includes('a=candidate:')) throw Error('No connection address found. Try again on another network.');
    return btoa(JSON.stringify(pc.localDescription.toJSON()));
  }
  return {
    async invite() { bind(pc.createDataChannel('chat')); return code(await pc.createOffer()); },
    async join(input) { await pc.setRemoteDescription(decodeCode(input,'offer')); return code(await pc.createAnswer()); },
    accept(input) { return pc.setRemoteDescription(decodeCode(input,'answer')); },
    send(message) {
      if (channel?.readyState !== 'open') throw Error('Connect with your friend first.');
      if (channel.bufferedAmount > 2000000) throw Error('Wait for the previous message to finish sending.');
      const data = JSON.stringify(message);
      for (let i = 0; i < data.length; i += 4096) {
        let end = Math.min(i + 4096, data.length);
        if (end < data.length && /[\uD800-\uDBFF]/.test(data[end-1])) end--;
        channel.send(data.slice(i,end));
        i = end - 4096;
      }
      channel.send('');
    },
    close() { closed = true; channel?.close(); pc.close(); }
  };
}
