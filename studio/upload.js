"use strict";
(() => {
  const $=id=>document.getElementById(id);
  const DAYS=["יום א׳","יום ב׳","יום ג׳","יום ד׳","יום ה׳","יום ו׳","שבת"];
  DAYS.forEach((name,i)=>$('day').add(new Option(name,i)));
  for(let h=0;h<24;h++)$('hour').add(new Option(String(h).padStart(2,'0')+':00',h,h===20,h===20));
  const say=message=>$('status').textContent=message;
  if(!MAYU_API){say('ההעלאה עדיין לא הופעלה.');$('send').disabled=true;return;}
  const duration=file=>new Promise((resolve,reject)=>{
    const audio=new Audio(),url=URL.createObjectURL(file);
    const done=()=>URL.revokeObjectURL(url);
    audio.onloadedmetadata=()=>{done();resolve(audio.duration);};
    audio.onerror=()=>{done();reject(Error('לא ניתן לקרוא את '+file.name));};
    audio.preload='metadata';audio.src=url;
  });
  async function api(path,options){
    const response=await fetch(new URL(path,MAYU_API),{...options,headers:{...options.headers,Authorization:'Bearer '+$('code').value}});
    const body=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(body.error||'HTTP '+response.status);
    return body;
  }
  $('upload').addEventListener('submit',async event=>{
    event.preventDefault();
    const files=[...$('files').files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    if(!files.length||files.length>30){say('בחרו בין שיר אחד ל-30.');return;}
    const big=files.find(f=>f.size>15*1024*1024);
    if(big){say('הקובץ גדול מדי: '+big.name);return;}
    $('send').disabled=true;
    try{
      const uploadId=[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');
      const tracks=[];
      for(const [i,file] of files.entries()){
        say(`מעלה ${i+1} מתוך ${files.length}…`);
        const name=String(i+1).padStart(2,'0')+'.mp3';
        const base=file.name.replace(/\.mp3$/i,'').replace(/^\d+\s*-\s*/,'');
        const [artist,...rest]=base.split(' - ');
        tracks.push({file:name,title:rest.length?rest.join(' - '):base,artist:rest.length?artist:'',duration:await duration(file)});
        await api(`api/tracks/${uploadId}/${name}`,{method:'PUT',headers:{'Content-Type':'audio/mpeg'},body:file});
      }
      await api('api/schedule',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        uploadId,tracks,name:$('name').value,curator:$('curator').value,day:Number($('day').value),hour:Number($('hour').value),
        replace:$('replace').checked,rights:$('rights').checked})});
      say('הפלייליסט בלוח השידורים.');
    }catch(error){say(error.message);}
    finally{$('send').disabled=false;}
  });
})();
