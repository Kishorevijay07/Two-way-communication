import {createClient} from '@supabase/supabase-js';
import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {parseBackup} from './storage.js';
import {formats,prefix,attachment,FileMessage,Sticker,StickerMenu} from './Media.jsx';
import EmojiMenu from './EmojiMenu.jsx';
import './style.css';

const url=import.meta.env.VITE_SUPABASE_URL, key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const db=url&&key?createClient(url,key):null;

function App(){
  const [account,select]=useState('kiss'),[password,setPassword]=useState(''),[user,setUser]=useState(null);
  const [busy,working]=useState(false),[notice,tell]=useState('');
  useEffect(()=>{
    if(!db)return;
    const {data}=db.auth.onAuthStateChange((_event,session)=>setUser(session?.user||null));
    return ()=>data.subscription.unsubscribe();
  },[]);
  async function login(e){
    e.preventDefault();working(true);tell('');
    try {
      if(!db)throw Error('Managed login has not been configured for this deployment.');
      const {error}=await db.auth.signInWithPassword({email:account+'@between-us.invalid',password});
      if(error)throw error;
      setPassword('');
    }catch(e){tell(e.message);}finally{working(false);}
  }
  if(user)return <Chat key={user.id} user={user}/>;
  return <main className="login-side"><form className="login-card" onSubmit={login}><h1>Between Us</h1><label>Account<select value={account} onChange={e=>select(e.target.value)}><option>kiss</option><option>divi</option></select></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/></label><button className="primary" disabled={busy}>Log in</button><p role="alert">{notice}</p></form></main>;
}
function Chat({user}){
  const [name,setName]=useState(''),[messages,setMessages]=useState([]),[draft,write]=useState(''),[query,search]=useState(''),[picker,pick]=useState('');
  const [busy,working]=useState(false),[notice,tell]=useState('');
  const backup=useRef(null),gif=useRef(null),bottom=useRef(null);
  useEffect(()=>{
    let active=true,channel,timer;
    async function open(){
      const {data:member,error}=await db.from('chat_members').select('name').eq('id',user.id).single();
      if(!active)return;
      if(error){tell('This account cannot access the conversation.');return;}
      setName(member.name);
      const rows=new Map();
      function merge(batch){
        if(!active)return;
        for(const r of batch){
          const own=r.sender===user.id;
          rows.set(r.id,{id:r.id,kind:r.kind,createdAt:r.created_at,text:r.kind==='gif'?'':r.body,media:r.kind==='gif'?r.body:undefined,outgoing:own,senderName:own?member.name:(member.name==='kiss'?'divi':'kiss')});
        }
        setMessages([...rows.values()].sort((a,b)=>a.createdAt.localeCompare(b.createdAt)));
      }
      let cursor,reading=false;
      async function catchUp(){
        if(reading)return;
        reading=true;
        try{
          while(active){
            let q=db.from('chat_messages').select('*').order('created_at').order('id').limit(100);
            if(cursor)q=q.or('created_at.gt.'+cursor.created_at+',and(created_at.eq.'+cursor.created_at+',id.gt.'+cursor.id+')');
            const {data,error}=await q;
            if(error)throw error;
            merge(data);
            if(data.length)cursor=data.at(-1);
            if(data.length<100)break;
          }
        }catch(e){if(active)tell(e.message);}finally{reading=false;}
      }
      channel=db.channel('conversation').on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages'},e=>merge([e.new])).subscribe(status=>{if(status==='SUBSCRIBED')catchUp();});
      catchUp();timer=setInterval(catchUp,5000);
    }
    open().catch(e=>active&&tell(e.message));
    return ()=>{active=false;clearInterval(timer);if(channel)db.removeChannel(channel);};
  },[user.id]);
  useEffect(()=>{bottom.current?.scrollIntoView();},[messages.length]);
  const online=!!name;
  async function send(text,kind='text',media){
    if(!online||busy||(!text.trim()&&!media))return;
    working(true);
    try{const {error}=await db.from('chat_messages').insert({kind,body:media||text});if(error)throw error;if(kind==='text')write('');pick('');}catch(e){tell(e.message);}finally{working(false);}
  }
  async function uploadFile(type,file){
    if(!file||busy)return;
    if(!formats[type].includes(file.type)||file.size>25*1024*1024){tell('Choose a supported '+type.toLowerCase()+' file up to 25 MB.');return;}
    working(true);
    const path=user.id+'/'+crypto.randomUUID();
    try{
      const {error}=await db.storage.from('chat-media').upload(path,file,{contentType:file.type});
      if(error)throw error;
      const body=prefix+JSON.stringify({type,path,name:file.name});
      const result=await db.from('chat_messages').insert({kind:'text',body});
      if(result.error)throw result.error;
      tell('');
    }catch(e){tell('Attachment could not be sent. '+e.message);}finally{working(false);}
  }
  async function importFile(file){
    if(!file)return;
    try{
      const items=parseBackup(JSON.parse(await file.text()));
      const known=new Set(messages.map(m=>m.id));
      const fresh=items.filter(m=>!known.has(m.id));
      if(!confirm('Share '+fresh.length+' imported messages as '+name+'?'))return;
      for(const m of fresh){
        const row={kind:m.kind,body:m.media||m.text};
        if(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(m.id))row.id=m.id;
        const {error}=await db.from('chat_messages').insert(row);
        if(error&&error.code!=='23505')throw error;
      }
      tell('Import complete.');
    }catch(e){tell(e.message);}
  }
  function exportFile(){const url=URL.createObjectURL(new Blob([JSON.stringify({version:3,messages},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='between-us.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  async function sendGif(file){if(!file)return;if(file.type!=='image/gif'||file.size>1000000){tell('Choose a GIF up to 1 MB.');return;}const reader=new FileReader();reader.onload=()=>send('','gif',reader.result);reader.onerror=()=>tell('Could not read the GIF.');reader.readAsDataURL(file);}

  return <main className="workspace"><section className="chat"><header><div><h1>Between Us</h1><p aria-live="polite">{name}</p></div><div><button onClick={async()=>{const {error}=await db.auth.signOut({scope:"local"});if(error)tell(error.message);}}>Log out</button> <button onClick={exportFile}>Export JSON</button> <button onClick={()=>backup.current.click()}>Import JSON</button></div></header>
  {notice&&<div role="status" className="toast">{notice}<button onClick={()=>tell('')}>Dismiss</button></div>}
  <input className="search-box" aria-label="Search history" placeholder="Search shared history" value={query} onChange={e=>search(e.target.value)}/>
  <div className="message-list">{messages.filter(m=>(m.text||'GIF').toLowerCase().includes(query.toLowerCase())).map(m=><article key={m.id} className={'message '+(m.outgoing?'own':'theirs')}><div className="sender-name">{m.senderName||'Saved message'}</div><div className={'bubble '+(m.kind==='sticker'?'sticker-bubble':'')}>{m.kind==='gif'?<img className="gif-message" alt="Shared GIF" src={m.media}/>:m.kind==='sticker'?<Sticker text={m.text}/>:attachment(m.text)?<FileMessage db={db} file={attachment(m.text)}/>:m.text}</div><small>{new Date(m.createdAt).toLocaleString()}</small></article>)}<div ref={bottom}/></div>
  <footer><div className="media-tools">{['Emoji','Stickers'].map(p=><button key={p} disabled={!online} onClick={()=>pick(picker===p?'':p)}>{p}</button>)}<button disabled={!online} onClick={()=>gif.current.click()}>Upload GIF</button>{Object.entries(formats).map(([type,types])=><label key={type} className="file-choice">{type}<input type="file" aria-label={'Send '+type} disabled={!online||busy} accept={types.join(',')} onChange={e=>{uploadFile(type,e.target.files[0]);e.target.value='';}}/></label>)}</div>
  {picker==='Emoji'&&online&&<EmojiMenu onSelect={emoji=>write(current=>current.length+emoji.length<=10000?current+emoji:current)}/>}
  {picker==='Stickers'&&online&&<StickerMenu onSend={send} busy={busy}/>}
  <form className="composer" onSubmit={e=>{e.preventDefault();send(draft.trim());}}><textarea aria-label="Message" placeholder={online?'Write a message…':'Connect to send messages'} disabled={!online} maxLength={10000} value={draft} onChange={e=>write(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(draft.trim());}}}/><button className="primary" disabled={!online||!draft.trim()}>Send</button></form></footer>
  <input hidden type="file" ref={backup} accept=".json" onChange={e=>{importFile(e.target.files[0]);e.target.value='';}}/><input hidden type="file" ref={gif} accept="image/gif" onChange={e=>{sendGif(e.target.files[0]);e.target.value='';}}/></section></main>;
}
createRoot(document.getElementById('root')).render(<App/>);
