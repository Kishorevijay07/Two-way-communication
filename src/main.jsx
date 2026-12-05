import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {getMessages,saveMessages,parseBackup} from './storage.js';
import {peerSession} from './peer.js';
import './style.css';

function App(){
  const [name,setName]=useState(()=>localStorage.getItem('chat-name')||'');
  const [mode,setMode]=useState(''), [input,setInput]=useState(''), [output,setOutput]=useState('');
  const [state,status]=useState('Offline'), [busy,working]=useState(false), [notice,tell]=useState('');
  const [messages,setMessages]=useState([]), [draft,write]=useState(''), [query,search]=useState(''), [picker,pick]=useState('');
  const peer=useRef(null), backup=useRef(null), gif=useRef(null), bottom=useRef(null);
  async function reload(){setMessages((await getMessages()).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)));}
  useEffect(()=>{reload().catch(()=>tell('Browser storage is unavailable.'));return ()=>peer.current?.close();},[]);
  useEffect(()=>{bottom.current?.scrollIntoView();},[messages.length]);
  async function store(m){await saveMessages([m]);await reload();}
  function reset(){peer.current?.close();peer.current=null;setInput('');setOutput('');setMode('');status('Offline');tell('');}
  async function connect(action){
    if(!name.trim()) {tell('Enter your display name first.');return;}
    working(true);tell('');
    try{
      localStorage.setItem('chat-name',name.trim());
      if(action==='accept'){await peer.current.accept(input);setMode('waiting');setInput('');}
      else{
        peer.current?.close();
        peer.current=peerSession(status,m=>store(m).catch(()=>tell('Could not save the incoming message.')));
        const code=action==='invite'?await peer.current.invite():await peer.current.join(input);
        setOutput(code);setInput('');setMode(action==='invite'?'host':'guest');
      }
    }catch(e){tell(e.message);}finally{working(false);}
  }
  async function send(text,kind='text',media){
    if(!text.trim() && !media)return;
    const m={id:crypto.randomUUID(),createdAt:new Date().toISOString(),senderName:name.trim(),text,kind,...(media?{media}:{})};
    try{peer.current.send(m);if(kind==='text')write('');pick('');await store({...m,outgoing:true});}catch(e){tell(e.message);}
  }
  async function importFile(file){
    if(!file)return;
    try{const items=parseBackup(JSON.parse(await file.text()));const known=new Set((await getMessages()).map(m=>m.id));await saveMessages(items.filter(m=>!known.has(m.id)));await reload();tell('Backup imported into this browser.');}catch(e){tell(e.message);}
  }
  function exportFile(){const url=URL.createObjectURL(new Blob([JSON.stringify({version:3,messages},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='between-us.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  async function sendGif(file){if(!file)return;if(file.type!=='image/gif'||file.size>1000000){tell('Choose a GIF up to 1 MB.');return;}const reader=new FileReader();reader.onload=()=>send('','gif',reader.result);reader.onerror=()=>tell('Could not read the GIF.');reader.readAsDataURL(file);}
  const online=state==='Connected';
  return <main className="workspace"><section className="chat"><header><div><h1>Between Us</h1><p aria-live="polite">{state}</p></div><div><button onClick={exportFile}>Export JSON</button> <button onClick={()=>backup.current.click()}>Import JSON</button></div></header>
  {!online?<section className="pair"><label>Display name <input value={name} maxLength={40} onChange={e=>setName(e.target.value)}/></label>
  {!mode&&<><button disabled={busy} onClick={()=>connect('invite')}>Create invite</button><button disabled={busy} onClick={()=>setMode('join')}>Join with invite</button></>}
  {output&&mode!=='waiting'&&<label>Send this {mode==='host'?'invite':'reply'} code privately to your friend<textarea readOnly value={output} onFocus={e=>e.target.select()}/><button onClick={()=>navigator.clipboard.writeText(output).catch(()=>tell('Select the code and copy it manually.'))}>Copy code</button></label>}
  {['host','join'].includes(mode)&&<label>Paste your friend’s {mode==='host'?'reply':'invite'} code<textarea value={input} onChange={e=>setInput(e.target.value)}/><button disabled={busy||!input.trim()} onClick={()=>connect(mode==='host'?'accept':'join')}>{mode==='host'?'Connect':'Create reply'}</button></label>}
  {busy&&<span>Preparing connection…</span>}{['guest','waiting'].includes(mode)&&<span>Keep both tabs open. If connection fails, start again or try another network.</span>}
  {mode&&<button disabled={busy} onClick={reset}>Start again</button>}</section>:<div className="toolbar"><span>Chatting as {name}</span><button onClick={reset}>Disconnect</button></div>}
  {notice&&<div role="status" className="toast">{notice}<button onClick={()=>tell('')}>Dismiss</button></div>}
  <input className="search-box" aria-label="Search history" placeholder="Search local history" value={query} onChange={e=>search(e.target.value)}/>
  <div className="message-list">{messages.filter(m=>(m.text||'GIF').toLowerCase().includes(query.toLowerCase())).map(m=><article key={m.id} className={'message '+(m.outgoing?'own':'theirs')}><div className="sender-name">{m.senderName||'Saved message'}</div><div className={'bubble '+(m.kind==='sticker'?'sticker-bubble':'')}>{m.kind==='gif'?<img className="gif-message" alt="Shared GIF" src={m.media}/>:m.text}</div><small>{new Date(m.createdAt).toLocaleString()}</small></article>)}<div ref={bottom}/></div>
  <footer><div className="media-tools">{['Emoji','Stickers'].map(p=><button key={p} disabled={!online} onClick={()=>pick(picker===p?'':p)}>{p}</button>)}<button disabled={!online} onClick={()=>gif.current.click()}>Upload GIF</button></div>
  {picker&&online&&<div className="media-picker">{(picker==='Emoji'?['😀','😂','❤️','👍','🎉','👋']:['🥳','🤗','💖','🐻','🌈','💐']).map(x=><button key={x} onClick={()=>picker==='Emoji'?write((draft+x).slice(0,10000)):send(x,'sticker')}>{x}</button>)}</div>}
  <form className="composer" onSubmit={e=>{e.preventDefault();send(draft.trim());}}><textarea aria-label="Message" placeholder={online?'Write a message…':'Connect to send messages'} disabled={!online} maxLength={10000} value={draft} onChange={e=>write(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(draft.trim());}}}/><button className="primary" disabled={!online||!draft.trim()}>Send</button></form></footer>
  <input hidden type="file" ref={backup} accept=".json" onChange={e=>{importFile(e.target.files[0]);e.target.value='';}}/><input hidden type="file" ref={gif} accept="image/gif" onChange={e=>{sendGif(e.target.files[0]);e.target.value='';}}/></section></main>;
}
createRoot(document.getElementById('root')).render(<App/>);
