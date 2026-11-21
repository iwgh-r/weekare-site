const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match, Cache-Control, Pragma',
  'Access-Control-Max-Age': '600',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff'
};
const listeners = new Map();
const maxSize = 4 * 1024 * 1024;
function reply(status, data) {
  return new Response(data === undefined ? null : JSON.stringify(data), {status, headers:cors});
}
function random(bytes) {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...raw)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
async function hash(value) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b=>b.toString(16).padStart(2,'0')).join('');
}
async function issue(bucket, room) {
  const token = random(32);
  await bucket.put('devices/'+await hash(token),room);
  return reply(200,{token});
}
async function identify(bucket, request) {
  const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('Authorization') || '');
  if (!match) return null;
  const device = await bucket.get('devices/'+await hash(match[1]));
  return device && device.text();
}
async function parseBody(request, limit) {
  if (Number(request.headers.get('Content-Length')) > limit) throw new RangeError();
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let length=0, text='';
  for (;;) {
    const {value,done} = await reader.read();
    if (done) break;
    length+=value.byteLength;
    if (length>limit) { await reader.cancel(); throw new RangeError(); }
    text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
}
async function allowCreation(bucket, request) {
  const ip=request.headers.get('CF-Connecting-IP') || 'shared';
  const key='create-limits/'+await hash(ip);
  const now=Math.floor(Date.now()/3600000);
  const previous=await bucket.get(key);
  const entry=previous && await previous.json();
  const count=entry?.hour===now ? entry.count+1 : 1;
  if(count>60) return false;
  const condition=previous ? {etagMatches:previous.etag} : {etagDoesNotMatch:'*'};
  return Boolean(await bucket.put(key,JSON.stringify({hour:now,count}),{onlyIf:condition}));
}
async function pairing(bucket, request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return reply(415);
  const input=await parseBody(request,1024);
  if (input?.action==='create') {
    if(!await allowCreation(bucket,request)) return reply(429);
    const room=random(12);
    return issue(bucket,room);
  }
  if (input?.action==='invite') {
    const room=await identify(bucket,request);
    if(!room) return reply(401);
    const invite=room+random(12);
    await bucket.put('invites/'+room, JSON.stringify({hash:await hash(invite), expires:Date.now()+600000}));
    return reply(200,{invite});
  }
  if(input?.action==='join' && /^[A-Za-z0-9_-]{32}$/.test(input.invite)) {
    const room=input.invite.slice(0,16);
    const key='invites/'+room;
    const previous=await bucket.get(key);
    const entry=previous && await previous.json();
    if(!entry || entry.expires<=Date.now() || entry.hash!==await hash(input.invite)) return reply(410);
    if(!await bucket.put(key,'null',{onlyIf:{etagMatches:previous.etag}})) return reply(410);
    return issue(bucket,room);
  }
  return reply(400);
}
function waitForWrite(room, ms, signal) {
  return new Promise(resolve=>{
    const group=listeners.get(room) || new Set();
    listeners.set(room,group);
    function done() {
      clearTimeout(timer);
      group.delete(done);
      if(!group.size) listeners.delete(room);
      signal.removeEventListener('abort',done);
      resolve();
    }
    const timer=setTimeout(done,ms);
    group.add(done);
    signal.addEventListener('abort',done,{once:true});
    if(signal.aborted) done();
  });
}
async function planner(bucket, request, url) {
  const room=await identify(bucket, request);
  if(!room) return reply(401);
  const key='planners/'+room;
  if(request.method==='GET' && !url.searchParams.has('after')) {
    const obj=await bucket.get(key);
    return obj ? new Response(obj.body,{headers:cors}) : reply(200,{revision:0,data:null,live:true});
  }
  if(request.method==='GET') {
    const after=Number(url.searchParams.get('after'));
    if(!Number.isSafeInteger(after) || after<0) return reply(400);
    const until=Date.now()+20000;
    while(!request.signal.aborted) {
      const head=await bucket.head(key);
      const revision=Number(head?.customMetadata?.revision || 0);
      if(revision!==after) return reply(200,{revision});
      const left=until-Date.now();
      if(left<=0) break;
      await waitForWrite(room,Math.min(3000,left),request.signal);
    }
    return reply(204);
  }
  const expected=request.headers.get('If-Match');
  if(!/^(0|[1-9]\d*)$/.test(expected || '') || !Number.isSafeInteger(Number(expected))) return reply(400);
  const data=await parseBody(request,maxSize);
  if(!data || !Array.isArray(data.tasks)) return reply(400);
  const previous=await bucket.head(key);
  if(Number(expected)!==Number(previous?.customMetadata?.revision || 0)) return reply(409);
  const revision=Number(expected)+1;
  const onlyIf=previous ? {etagMatches:previous.etag} : {etagDoesNotMatch:'*'};
  const stored=await bucket.put(key,JSON.stringify({revision,data,live:true}),{onlyIf, customMetadata:{revision:String(revision)}});
  if(!stored) return reply(409);
  for(const done of listeners.get(room) || []) done();
  return reply(200,{saved:true});
}
export async function handleSync(request, env, url) {
  if(request.method==='OPTIONS') return reply(204);
  try {
    if(request.method==='POST') return await pairing(env.BUCKET,request);
    if(request.method==='GET' || request.method==='PUT') return await planner(env.BUCKET,request,url);
    return reply(405);
  } catch(e) {
    if(e instanceof SyntaxError) return reply(400);
    if(e instanceof RangeError) return reply(413);
    return reply(503,{error:'storage_unavailable'});
  }
}
