import React,{useState} from 'react';

export const formats = {
  Image:['image/jpeg','image/png','image/webp','image/gif'],
  Video:['video/mp4','video/webm','video/quicktime'],
  Audio:['audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/x-wav','audio/webm','audio/aac']
};
export const prefix='between-us:file:';
export function attachment(text){
  if(!text?.startsWith(prefix)) return null;
  try{
    const file=JSON.parse(text.slice(prefix.length));
    if(!Object.hasOwn(formats,file.type)||typeof file.name!=='string'||!/^([a-f0-9-]{36})\/([a-f0-9-]{36})$/.test(file.path))return null;
    return file;
  }catch{return null;}
}
export function FileMessage({file,db}){
  const [url,setUrl]=useState(''),[error,report]=useState('');
  async function open(){
    try{
      const {data,error}=await db.storage.from('chat-media').createSignedUrl(file.path,3600);
      if(error)throw error;
      setUrl(data.signedUrl);report('');
    }catch{report('Could not open this attachment. Tap to retry.');}
  }
  return <div><button onClick={open}>{file.type} · {file.name}</button>{error&&<p role="alert">{error}</p>}{url&&(file.type==='Image'?<img className="gif-message" src={url} alt={file.name}/>:file.type==='Video'?<video className="gif-message" src={url} controls playsInline/>:<audio src={url} controls/>)}</div>;
}
const packs={
  Greetings:[['🐼','Hello!'],['☀️','Morning!'],['🌙','Sleep well'],['🐣','Hey you'],['🦦','Miss you'],['🫶','Big hug']],
  Reactions:[['🐸','Really?'],['🦊','Nice one'],['🙀','No way!'],['🐢','On my way'],['🦉','I see'],['🐙','Same here']],
  Cheers:[['🎂','Happy birthday'],['🚀','You got this'],['🥳','Woohoo!'],['🐝','Great work'],['💐','Thank you'],['🐯','Go team!']],
  Love:[['💖','Love you'],['🧸','For you'],['🐨','Cuddle time'],['🦋','Thinking of you'],['🍒','Sweet!'],['🌈','You made my day']]
};
export function Sticker({text}){
  const match=Object.entries(packs).flatMap(([pack,items])=>items.map(([icon,label])=>({pack,icon,label}))).find(s=>s.icon+' '+s.label===text);
  return match?<span className={'sticker-card '+match.pack}><span>{match.icon}</span><b>{match.label}</b></span>:text;
}
export function StickerMenu({onSend,busy}){
  const [pack,choose]=useState('Greetings');
  return <section className="sticker-menu"><div>{Object.keys(packs).map(p=><button key={p} aria-pressed={pack===p} onClick={()=>choose(p)}>{p}</button>)}</div><div>{packs[pack].map(([icon,label])=>{const text=icon+' '+label;return <button key={label} disabled={busy} aria-label={'Send '+label+' sticker'} onClick={()=>onSend(text,'sticker')}><Sticker text={text}/></button>;})}</div></section>;
}
