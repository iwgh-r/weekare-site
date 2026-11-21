'use strict';

let syncWake, observedRevision = null, liveServer = false, watching = null;
let pendingSync = false, retryDelay = 1000, pairingBusy = false;
let invitation = '', incomingLink = '';
let baselineDb;
let syncHealthy = false, pairedDevices = null, devicesNote = '';

function deviceLabel() {
  const ua = navigator.userAgent;
  if(device) return 'Android 휴대폰';
  if(/iPhone|iPad|iPod/.test(ua) || /Macintosh/.test(ua) && navigator.maxTouchPoints>1) return 'iPhone/iPad';
  if(/Android/.test(ua)) return 'Android 브라우저';
  if(/Windows/.test(ua)) return location.protocol==='file:' ? 'Windows PC' : 'Windows 브라우저';
  if(/Macintosh/.test(ua)) return 'Mac';
  return '웹 브라우저';
}

function baselineStore() {
  if (!baselineDb) baselineDb = new Promise((resolve,reject) => {
    const request = indexedDB.open('weekare-sync',1);
    request.onupgradeneeded = () => request.result.createObjectStore('bases');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return baselineDb;
}

async function baseline(c, write, value) {
  const db = await baselineStore();
  return new Promise((resolve,reject) => {
    const tx = db.transaction('bases',write?'readwrite':'readonly');
    const store = tx.objectStore('bases');
    const id = c.url+' '+c.token;
    const req = !write ? store.get(id) : value ? store.put(value,id) : store.delete(id);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error || Error('동기화 기록을 저장하지 못했습니다.'));
  });
}

function disconnect() {
  const previous = connection;
  connection = null;
  if(previous) baseline(previous,true,null).catch(()=>{});
  localStorage.removeItem(syncKey);
  clearTimeout(syncWake);
  watching?.abort();
  observedRevision = null;
  liveServer = pendingSync = syncHealthy = false;
  pairedDevices = null;
  invitation = syncStatus = devicesNote = '';
}

// The server removed this device's key, so the connection is no longer valid.
function connectionLost() {
  disconnect();
  status('이 기기의 동기화 연결이 끊어졌습니다. 다시 연결하려면 다른 기기에서 초대 링크를 받으세요.');
  if(screen==='백업 및 동기화') storagePanel();
}

async function loadDevices() {
  const c = connection;
  if(!c) return;
  try {
    const result = await requestSync(c.url,'POST',c.token,{action:'devices',name:deviceLabel()},undefined,AbortSignal.timeout(12000));
    if(c!==connection) return;
    if(!Array.isArray(result.devices)) throw Error('기기 목록을 받지 못했습니다.');
    const now = Number(result.now) || Date.now();
    pairedDevices = result.devices.map(d=>({...d,ago:Math.max(0,now-(Number(d.seen)||0))}));
    devicesNote = '';
  } catch(e) {
    if(c!==connection) return;
    if(e.status===401) return connectionLost();
    pairedDevices = null;
    devicesNote = e.status===400 ? '이 서버는 기기 목록을 지원하지 않습니다. 아래 버튼으로 이 기기의 연결만 해제할 수 있습니다.' : '기기 목록을 불러오지 못했습니다. '+e.message;
  }
  if(screen==='백업 및 동기화') storagePanel(false);
}

async function revokeDevice(id, current) {
  const c = connection;
  if(!c) return;
  try {
    await requestSync(c.url,'POST',c.token,{action:'revoke',device:id},undefined,AbortSignal.timeout(12000));
  } catch(e) {
    if(e.status===401) return connectionLost();
    if(!current) { message('연결을 끊지 못했습니다. '+e.message); return; }
  }
  if(c!==connection) return;
  if(current) { disconnect(); status('이 기기의 동기화 연결을 해제했습니다.'); storagePanel(); return; }
  message('기기의 연결을 끊었습니다.');
  loadDevices();
}

function status(text) {
  syncStatus = text;
  const el = $('#sync-status');
  if(el) el.textContent = text;
}

function syncUrl(origin) {
  const u = new URL(origin);
  const local = ['localhost','127.0.0.1','[::1]'].includes(u.hostname);
  if(u.username || u.password || !(u.protocol==='https:' || local && u.protocol==='http:'))
    throw Error('HTTPS 서버 주소를 확인하세요.');
  return new URL('/api/planner',u.origin).href;
}

async function defaultUrl() {
  if(WEEKARE_SYNC_ORIGIN) return syncUrl(WEEKARE_SYNC_ORIGIN);
  const web = !device && ['http:','https:'].includes(location.protocol);
  const origin = web ? location.origin : WEEKARE_SITE_ORIGIN;
  try {
    const res=await fetch(origin+'/weekare-sync.json',{cache:'no-store',credentials:'omit',
      redirect:'error',signal:AbortSignal.timeout(5000)});
    if(res.ok) {
      const config=await res.json();
      if(config.origin) return syncUrl(config.origin);
    }
  } catch { /* Same-origin deployments serve the API directly. */ }
  return syncUrl(origin);
}

async function requestSync(url,method,token,body,revision,signal) {
  const headers = {};
  if(token) headers.Authorization = 'Bearer '+token;
  if(body !== undefined) headers['Content-Type'] = 'application/json';
  if(revision !== undefined) headers['If-Match'] = String(revision);
  const options = {method,headers,signal,cache:'no-store',credentials:'omit',redirect:'error'};
  if(body !== undefined) options.body = JSON.stringify(body);
  const res = await fetch(url,options);
  if(res.status===409 && method==='PUT') return null;
  if(res.status===204) return {};
  if(!res.ok) {
    const errors = {401:'연결 정보를 확인하세요.',410:'사용했거나 만료된 초대입니다. 새 초대를 만들어 주세요.',
      413:'플래너가 서버의 저장 용량을 초과했습니다.',429:'잠시 후 다시 연결해 주세요.'};
    const error = Error(errors[res.status] || '동기화 서버 응답 오류 ('+res.status+')');
    error.status = res.status;
    throw error;
  }
  if(!res.headers.get('Content-Type')?.includes('application/json'))
    throw Error('이 주소에 동기화 서버가 연결되어 있지 않습니다.');
  return res.json();
}

function soon(delay=150) {
  if(!connection) return;
  pendingSync = true;
  clearTimeout(syncWake);
  syncWake = setTimeout(synchronize,delay);
}

async function watch(c) {
  if(watching || document.hidden || !liveServer || c!==connection) return;
  const controller = new AbortController();
  watching = controller;
  let failed = false;
  try {
    while(c===connection && !document.hidden && !controller.signal.aborted) {
      const after = observedRevision;
      const timer = setTimeout(()=>controller.abort(),35000);
      let change;
      try {
        change = await requestSync(c.url+'?after='+after,'GET',c.token,undefined,undefined,controller.signal);
      } finally { clearTimeout(timer); }
      if(c!==connection || controller.signal.aborted) break;
      if(Number.isSafeInteger(change.revision) && observedRevision===after) {
        observedRevision = change.revision;
        soon(0);
      }
    }
  } catch(e) {
    failed = true;
    if(e.status===401 && c===connection) { if(watching===controller) watching=null; return connectionLost(); }
  } finally {
    if(watching===controller) watching=null;
    if(connection && !document.hidden) soon(failed?1000:0);
  }
}

async function synchronize() {
  if(!connection || document.hidden) return;
  if(syncing) { pendingSync=true; return; }
  if(editing && !byId(editing)?.title.trim() && !byId(editing)?.note.trim()) return;
  const c = connection;
  syncing=true;
  pendingSync=false;
  let delay=null;
  try {
    if(!Object.hasOwn(c,'base')) c.base=await baseline(c,false) || null;
    const remote=await requestSync(c.url,'GET',c.token,undefined,undefined,AbortSignal.timeout(12000));
    if(c!==connection) return;
    if(!Number.isSafeInteger(remote.revision) || !Object.hasOwn(remote,'data')) throw Error('서버 주소를 확인하세요.');
    const local=snapshot();
    const merged=remote.data ? combine(c.base,local,validate(remote.data)) : local;
    validate(merged);
    let revision=remote.revision;
    if(!equal(merged,remote.data)) {
      const ack=await requestSync(c.url,'PUT',c.token,merged,revision,AbortSignal.timeout(15000));
      if(!ack) { delay=100; return; }
      revision++;
    }
    if(c!==connection) return;
    const newerLocal=!equal(local,snapshot());
    const raced=newerLocal || Boolean(editing || $('.inline'));
    const nextBase=raced?local:merged;
    if(!raced && !equal(local,merged)) installSnapshot(merged,true);
    if(!equal(c.base,nextBase) || !c.separateBase) {
      await baseline(c,true,nextBase);
      if(c!==connection) return;
      c.base=nextBase;
      c.separateBase=true;
      localStorage.setItem(syncKey,JSON.stringify({url:c.url,token:c.token,separateBase:true}));
    }
    if(newerLocal) delay=200;
    else if(raced && !equal(local,merged)) delay=1200;
    observedRevision=revision;
    liveServer=remote.live===true;
    retryDelay=1000;
    const wasHealthy=syncHealthy;
    syncHealthy=true;
    status('마지막 동기화 '+new Date().toLocaleTimeString('ko-KR'));
    if(!wasHealthy && screen==='백업 및 동기화') storagePanel(false);
    if(liveServer) watch(c);
    else delay=8000;
  } catch(e) {
    if(c===connection && e.status===401) { syncing=false; return connectionLost(); }
    if(c===connection) {
      const wasHealthy=syncHealthy;
      syncHealthy=false;
      if(wasHealthy && screen==='백업 및 동기화') storagePanel(false);
      status('동기화 대기 · '+e.message);
      delay=retryDelay;
      retryDelay=Math.min(30000,retryDelay*2);
    }
  } finally {
    syncing=false;
    if(connection && (pendingSync || delay!==null)) soon(pendingSync?120:delay);
  }
}

function activateConnection(url,token) {
  if(typeof token!=='string' || !token.length) throw Error('연결 정보를 받지 못했습니다.');
  localStorage.setItem(syncKey,JSON.stringify({url,token}));
  connection={url,token,base:null};
  incomingLink=invitation='';
  status('일정을 합치는 중…');
  storagePanel();
  soon(0);
}

function readInvite(text) {
  const u=new URL(text.trim());
  const code=new URLSearchParams(u.hash.slice(1)).get('weekare-invite');
  if(!code || !/^[A-Za-z0-9_-]{32}$/.test(code)) throw Error('전체 초대 링크를 붙여넣어 주세요.');
  return {url:syncUrl(u.href),code};
}

async function pairing(action) {
  if(pairingBusy) return;
  pairingBusy=true;
  const original=connection;
  try {
    if(action==='invite' && original) {
      const result=await requestSync(original.url,'POST',original.token,{action:'invite'},undefined,AbortSignal.timeout(12000));
      if(connection!==original) return;
      invitation=new URL('/planner/#weekare-invite='+encodeURIComponent(result.invite),original.url).href;
      if(screen==='백업 및 동기화') storagePanel();
      return;
    }
    if(original) return;
    if(action==='join') {
      const {url,code}=readInvite($('#join-link').value);
      if(!confirm(new URL(url).host+'의 플래너와 이 기기의 일정을 합칠까요?')) return;
      const result=await requestSync(url,'POST',null,{action:'join',invite:code,name:deviceLabel()},undefined,AbortSignal.timeout(12000));
      activateConnection(url,result.token);
    } else {
      const url=action==='custom'?syncUrl($('#server-url').value.trim()):await defaultUrl();
      const existing=action==='custom' && $('#server-token').value.trim();
      if(existing) {
        await requestSync(url,'GET',existing,undefined,undefined,AbortSignal.timeout(12000));
        activateConnection(url,existing);
      } else {
        const result=await requestSync(url,'POST',null,{action:'create',name:deviceLabel()},undefined,AbortSignal.timeout(12000));
        activateConnection(url,result.token);
      }
    }
  } catch(e) {
    status('연결하지 못했습니다. '+e.message);
  } finally { pairingBusy=false; }
}

window.addEventListener('weekare-saved',()=>soon());
window.addEventListener('online',()=>soon(0));
window.addEventListener('focus',()=>soon(0));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) watching?.abort();
  else soon(0);
});
if(location.hash.startsWith('#weekare-invite=')) {
  incomingLink=location.href;
  history.replaceState(null,'',location.pathname+location.search);
  setTimeout(()=>{storagePanel();if(connection)status('이미 연결된 기기입니다. 다른 플래너로 바꾸려면 먼저 연결을 해제하세요.');},0);
}
if(connection) soon(0);
