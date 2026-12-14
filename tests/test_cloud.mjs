// Runs the upload service against an in-memory stand-in for R2, plus the shuffle.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
import worker from '../worker/index.js';
globalThis.crypto ??= webcrypto;

const store=new Map();let version=0;
const wrap=(key,o,bytes=o.bytes)=>({key,size:o.bytes.length,etag:o.etag,body:bytes,text:async()=>Buffer.from(bytes).toString()});
const MUSIC={
  head:async k=>store.has(k)?wrap(k,store.get(k)):null,
  get:async(k,o)=>{const v=store.get(k);if(!v)return null;return wrap(k,v,o?.range?v.bytes.slice(o.range.offset,o.range.offset+o.range.length):v.bytes);},
  put:async(k,value,o={})=>{const old=store.get(k);
    if(o.onlyIf?.etagMatches&&old?.etag!==o.onlyIf.etagMatches)return null;
    if(o.onlyIf?.etagDoesNotMatch==='*'&&old)return null;
    store.set(k,{bytes:new Uint8Array(Buffer.from(value)),etag:String(++version)});return {};},
  list:async({prefix})=>({objects:[...store].filter(([k])=>k.startsWith(prefix)).map(([k,v])=>({key:k,size:v.bytes.length})),truncated:false}),
};
const env={MUSIC,FRIEND_CODE:'test-code'};
const call=(path,init={})=>worker.fetch(new Request('https://radio.test'+path,init),env);
const auth={Authorization:'Bearer test-code'};
const mp3=new Uint8Array([0x49,0x44,0x33,1,2,3,4,5,6,7]);
const id='0123456789abcdef';

assert.equal((await call('/station.json')).status,404);
assert.equal((await call(`/api/tracks/${id}/01.mp3`,{method:'PUT',body:mp3})).status,401);
assert.equal((await call(`/api/tracks/${id}/01.mp3`,{method:'PUT',headers:auth,body:'not audio'})).status,415);
assert.equal((await call(`/api/tracks/${id}/01.mp3`,{method:'PUT',headers:auth,body:mp3})).status,201);
assert.equal((await call(`/api/tracks/${id}/01.mp3`,{method:'PUT',headers:auth,body:mp3})).status,409);

const body={uploadId:id,day:0,hour:20,name:'Night',curator:'Test',replace:false,rights:true,tracks:[{file:'01.mp3',title:'Song',artist:'A',duration:30}]};
const post=b=>call('/api/schedule',{method:'POST',headers:auth,body:JSON.stringify(b)});
assert.equal((await post({...body,rights:false})).status,400);
assert.equal((await post({...body,tracks:[{...body.tracks[0],file:'02.mp3'}]})).status,400);
assert.equal((await post(body)).status,200);
assert.equal((await post(body)).status,409);
assert.equal((await post({...body,replace:true})).status,200);
const station=await (await call('/station.json')).json();
assert.equal(station.schedule.length,1);assert.equal(station.shuffle,true);

const range=await call(`/media/${id}/01.mp3`,{headers:{Range:'bytes=3-5'}});
assert.equal(range.status,206);assert.equal(range.headers.get('Content-Range'),'bytes 3-5/10');
assert.deepEqual([...new Uint8Array(await range.arrayBuffer())],[1,2,3]);
assert.equal((await call(`/media/${id}/01.mp3`,{headers:{Range:'bytes=50-'}})).status,416);

// Shuffle: two listeners agree; the order differs between weeks; every song still plays.
const source=readFileSync(new URL('../extension/audio.js',import.meta.url),'utf8').split('class Receiver')[0];
const sandbox={document:{},location:{href:'https://x.test/a/b.js'},URL,Intl};vm.createContext(sandbox);
vm.runInContext(source+';this.broadcast=mayuBroadcast;',sandbox);
const tracks=Array.from({length:8},(_,i)=>({src:'t'+i,duration:100}));
const config={shuffle:true,playlists:{p:{tracks}},schedule:[{days:[0,1,2,3,4,5,6],start:'00:00',playlist:'p',durationMinutes:60}],timeZone:'UTC'};
const hour=week=>Array.from({length:8},(_,i)=>sandbox.broadcast(config,new Date(Date.UTC(2026,11,13+7*week,0,0,i*100+50,123))).track.src).join();
assert.equal(hour(0),hour(0));assert.notEqual(hour(0),hour(1));
assert.equal(new Set(hour(0).split(',')).size,8);
console.log('cloud tests passed');
