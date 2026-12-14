'use strict';
const APP_VERSION = '1.8.1';
const syncKey = 'weekare.sync.v1';
let connection = JSON.parse(localStorage.getItem(syncKey) || 'null');
let syncing = false, syncStatus = '';

let categoryPopup=null;
function dismissCategories(){if(categoryPopup){const quick=categoryPopup.owner.closest('.quick-task');categoryPopup.remove();categoryPopup=null;if(quick)setTimeout(()=>{if(!categoryPopup&&!quick.contains(document.activeElement))quick.finish()},0)}}
function categoryMenu(trigger,current,select,priority=false){
  dismissCategories();
  const box=document.createElement('div');categoryPopup=box;
  box.owner=trigger;box.className='category-menu';box.setAttribute('role','dialog');box.setAttribute('aria-label',priority?'우선순위 선택':'카테고리 선택');
  const addOption=(label,action,active=false)=>{
    const button=document.createElement('button');button.type='button';button.textContent=label;
    if(active)button.className='chosen';
    button.onclick=()=>{action()};box.append(button);return button;
  };
  const pick=value=>{dismissCategories();select(value);if(trigger.isConnected)(trigger.closest('.quick-task')?.querySelector('.inline')||trigger).focus({preventScroll:true})};
  if(priority){
    box.classList.add('priority-menu');
    for(let n=0;n<4;n++){const b=addOption(priorityLabel(n),()=>pick(n),current===n);b.insertAdjacentHTML('afterbegin',flagIcon(n));b.setAttribute('aria-pressed',String(current===n))}
  }else{
  for(const value of ['',...data.categories])addOption(value||'미분류',()=>pick(value),current===value);
  addOption('＋ 새 카테고리',()=>{
    const form=document.createElement('form');form.innerHTML='<input maxlength="40" aria-label="새 카테고리 이름" placeholder="이름"><button>추가</button>';
    box.replaceChildren(form);const input=form.querySelector('input');input.focus();
    form.onsubmit=e=>{e.preventDefault();const name=input.value.trim();if(!name||name==='__new__')return;if(!data.categories.includes(name))data.categories.push(name);pick(name);save()};
  });
  }
  document.body.append(box);
  const rect=trigger.getBoundingClientRect();
  box.style.left=Math.max(6,Math.min(innerWidth-box.offsetWidth-6,rect.right-box.offsetWidth))+'px';
  box.style.top=(rect.bottom+box.offsetHeight+6<=innerHeight?rect.bottom+4:Math.max(6,rect.top-box.offsetHeight-4))+'px';
  box.querySelector('.chosen')?.focus({preventScroll:true});
  box.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();dismissCategories();trigger.focus()}if(['ArrowDown','ArrowUp'].includes(e.key)){const buttons=[...box.querySelectorAll('button')];e.preventDefault();buttons[(buttons.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()}};
}
document.addEventListener('pointerdown',e=>{if(categoryPopup&&!categoryPopup.contains(e.target)&&!e.target.closest('.quick-category,#category'))dismissCategories()},true);
document.addEventListener('focusin',e=>{if(categoryPopup&&!categoryPopup.contains(e.target)&&!e.target.closest('.quick-category,#category'))dismissCategories()});
function snapshot() {
  const copy = structuredClone(data);
  for (const t of copy.tasks) {
    delete t.device;
    delete t.pendingCalendar;
    delete t.alerted;
  }
  return copy;
}

function validate(s) {
  function check(v) { if (!v) throw Error('지원하지 않는 백업 데이터입니다.'); }
  const string = v => typeof v==='string';
  const color = v => v==='' || /^#[\da-f]{6}$/i.test(v);
  const safeId = v => string(v) && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
  const time = v => v==='' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
  const checkSubs = (items,depth) => {
    check(Array.isArray(items) && depth<100);
    for (const i of items) {
      check(i && string(i.title) && typeof i.done==='boolean');
      if (i.subs) checkSubs(i.subs,depth+1);
    }
  };
  check(s && Array.isArray(s.tasks) && string(s.name) && safeId(s.cid) && s.settings && typeof s.settings==='object' && !Array.isArray(s.settings) && Array.isArray(s.rules));
  const ids=new Set();
  for (const t of s.tasks) {
    check(t && safeId(t.id) && !ids.has(t.id) && string(t.title) && string(t.note) && color(t.color) && time(t.time) && (!t.remindTime||time(t.remindTime)) && (t.day==='later'||/^\d{4}-\d\d-\d\d$/.test(t.day)&&key(date(t.day))===t.day));
    ids.add(t.id);
    checkSubs(t.subs,0);
    if(t.files!==undefined)check(Array.isArray(t.files)&&t.files.every(f=>f&&string(f.name)&&string(f.content)&&f.content.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(f.content)));
    check(!t.category||string(t.category));
    delete t.device; delete t.pendingCalendar; delete t.alerted;
  }
  check(s.rules.every(r=>r&&string(r.condition)&&color(r.color)));
  s.habits ||= []; s.focus ||= [];
  const day = v => string(v) && /^\d{4}-\d\d-\d\d$/.test(v);
  check(Array.isArray(s.habits) && s.habits.every(h=>h && safeId(h.id) && string(h.title) && color(h.color||'') && (!h.remind||time(h.remind)) &&
    (!h.days || Array.isArray(h.days) && h.days.every(d=>Number.isInteger(d)&&d>=0&&d<7)) && (!h.created||day(h.created)) &&
    (!h.log || typeof h.log==='object' && !Array.isArray(h.log) && Object.keys(h.log).every(day))));
  check(Array.isArray(s.focus) && s.focus.every(f=>f && safeId(f.id) && day(f.day) && Number.isFinite(f.minutes) && f.minutes>=0 && f.minutes<=1440 && (!f.start||time(f.start)) && (!f.task||string(f.task))));
  s.categories ||= [];
  check(Array.isArray(s.categories) && s.categories.every(c=>string(c)&&c.length>0&&c!=='__new__'));
  return s;
}

function installSnapshot(s, fromPeer=false) {
  const next=validate(structuredClone(s));
  const old=new Map(data.tasks.map(t=>[t.id,t]));
  for (const t of next.tasks) {
    const same=old.get(t.id);
    for (const field of ['device','pendingCalendar','alerted']) if(same?.[field])t[field]=same[field];
  }
  if(fromPeer && device){
    const retained=new Set(next.tasks.map(t=>t.id));
    for(const t of old.values()){
      if(t.device && !retained.has(t.id)) device.hideEvent(String(t.device.calendar),String(t.device.id));
    }
  }
  persistPlanner(next);
  data=next;
  render();
  if(fromPeer && device) setTimeout(syncCalendar,0);
}

function backup() {
  const content=JSON.stringify({format:'weekare',schema:1,version:APP_VERSION,created:new Date().toISOString(),data:snapshot()},null,2);
  if(window.DeviceCalendar)return DeviceCalendar.exportFile('JSON',content);
  const url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='Weekare-'+key(new Date())+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}

async function restore(file) {
  if(!file)return;
  try {
    if(file.size>4*1024*1024)throw Error('4 MB 이하의 백업 파일을 선택하세요.');
    const envelope=JSON.parse(await file.text());
    if(envelope.format!=='weekare'||envelope.schema!==1)throw Error('Weekare 백업 파일을 선택하세요.');
    const next=validate(envelope.data);
    if(!confirm('백업의 작업 '+next.tasks.length+'개와 설정으로 현재 플래너를 복원할까요? 동기화 연결은 해제됩니다.'))return;
    installSnapshot(next);disconnect();storagePanel();message('백업을 복원했습니다.');
  }catch(e){message(e.message)}
}

const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Keep independent edits. When the same field changed on both devices,
// prefer the editing device. Remote deletion only wins over an untouched task.
// 날짜별 누적 합계는 줄어들 일이 없으므로 두 기기 중 큰 값을 남깁니다.
function mergeFocusDays(a,b){
  const out={...(b||{})};
  for(const [d,v] of Object.entries(a||{}))if(!(out[d]>=v))out[d]=v;
  return Object.keys(out).length?out:undefined;
}
function combine(base,local,remote) {
  const pick=(b,l,r)=>equal(l,b)?r:l;
  function fields(b,l,r) {
    const out={...r};
    for(const k of new Set([...Object.keys(b||{}),...Object.keys(l||{})])){
      const v=pick(b?.[k],l?.[k],r?.[k]);
      if(v===undefined)delete out[k];else out[k]=v;
    }
    return out;
  }
  // Items are matched by id. A habit's check marks merge day by day, so checks made on two devices both stay.
  function list(baseItems,localItems,remoteItems,deep){
    const b=new Map((baseItems||[]).map(t=>[t.id,t])),l=new Map((localItems||[]).map(t=>[t.id,t])),r=new Map((remoteItems||[]).map(t=>[t.id,t]));
    const out=[];
    for(const id of new Set([...r.keys(),...l.keys()])){
      const before=b.get(id),mine=l.get(id),theirs=r.get(id);
      if(mine&&theirs){const merged=fields(before,mine,theirs);if(deep)merged[deep]=fields(before?.[deep],mine[deep],theirs[deep]);out.push(merged)}
      else if(mine&&(!before||!equal(before,mine)))out.push(mine);
      else if(theirs&&(!before||!equal(before,theirs)))out.push(theirs);
    }
    return out;
  }
  const tasks=list(base?.tasks,local.tasks,remote.tasks);
  return {...remote,tasks,habits:list(base?.habits,local.habits,remote.habits,'log'),focus:list(base?.focus,local.focus,remote.focus),focusDays:mergeFocusDays(local.focusDays,remote.focusDays),settings:fields(base?.settings,local.settings,remote.settings),
    rules:base?pick(base.rules,local.rules,remote.rules):Array.from(new Map([...remote.rules,...local.rules].map(r=>[JSON.stringify(r),r])).values()),
    categories:[...new Set([...remote.categories,...local.categories])].filter(category=>
      !base?.categories?.includes(category) || remote.categories.includes(category) && local.categories.includes(category)),name:base?pick(base.name,local.name,remote.name):remote.name};
}

function seenText(ms){
  if(ms<3*60000)return '온라인';
  if(ms<3600000)return Math.round(ms/60000)+'분 전 접속';
  if(ms<86400000)return Math.round(ms/3600000)+'시간 전 접속';
  return Math.round(ms/86400000)+'일 전 접속';
}
function devicesList(){
  if(!pairedDevices)return (devicesNote?'<p class="storage-status">'+esc(devicesNote)+'</p>'+group(row('이 기기 연결 해제','disconnect')):'<p class="storage-status">연결된 기기를 불러오는 중…</p>');
  const items=[...pairedDevices].sort((a,b)=>(b.current-a.current)||(a.ago-b.ago)).map(d=>
    '<div class="setting device-row"><span>'+esc(d.name||'이름 없는 기기')+(d.current?' <small>(이 기기)</small>':'')+'<br><small>'+(d.current?(syncHealthy?'연결됨':'서버에 연결 중…'):esc(seenText(d.ago)))+'</small></span>'+
    '<button type="button" class="device-revoke" data-revoke="'+esc(d.id)+'"'+(d.current?' data-current':'')+'>연결 끊기</button></div>');
  return items.length?group(...items):'<p class="storage-status">연결된 기기가 없습니다.</p>';
}
function storagePanel(fetchDevices=true){
  screen='백업 및 동기화';layer.hidden=false;
  const join='<form class="storage-form group" id="join-form"><label>다른 기기에서 받은 초대 링크<input id="join-link" required type="url" autocomplete="off" placeholder="초대 링크 붙여넣기" value="'+esc(incomingLink)+'"></label><button class="secondary">이 기기 연결</button></form>';
  const advanced='<details><summary>개인 서버 연결</summary><form class="storage-form group" id="custom-server"><label>서버 주소<input required type="url" id="server-url" placeholder="https://…"></label><label>기존 연결 키 (선택)<input type="password" id="server-token" autocomplete="off"></label><button class="primary">연결하고 일정 합치기</button></form></details>';
  const share=invitation?'<label class="storage-form">10분간 한 번 사용할 수 있는 초대 링크<input id="outgoing-link" readonly value="'+esc(invitation)+'"></label>'+group(row('링크 복사','copy-invite')):'';
  const controls=connection?'<b>연결된 기기</b>'+devicesList()+group(row('다른 기기 초대','invite'),row('지금 동기화','sync'))+share:
    '<button class="primary" data-action="create-sync">첫 기기에서 동기화 시작</button>'+join+advanced;
  layer.innerHTML='<aside role="dialog" aria-label="백업 및 동기화" class="panel"><div class="panelhead"><button class="back">‹</button><b>백업 및 동기화</b><button class="close">×</button></div>'+group(row('백업 파일 저장','backup'),row('백업에서 복원','restore'))+'<input hidden id="backup-file" type="file" accept=".json,application/json"><b>기기 간 동기화</b><p class="storage-status">'+(connection?(syncHealthy?'연결됨 · 일정을 저장하면 연결된 기기에 자동으로 반영합니다.':'서버와 연결을 확인하는 중입니다. 연결되지 않으면 아래에 이유가 표시됩니다.'):'첫 기기에서 시작한 후 다른 기기에 초대 링크를 붙여넣으세요.')+'</p>'+controls+'<p class="storage-status" id="sync-status" role="status"></p></aside>';
  status(syncStatus);
  $('#backup-file').onchange=e=>restore(e.target.files[0]);
  $('.panel').onclick=async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.revoke){
      const current=b.hasAttribute('data-current');
      if(!confirm(current?'이 기기의 동기화 연결을 끊을까요? 이 기기의 일정은 그대로 남습니다.':'이 기기와의 동기화 연결을 끊을까요? 해당 기기는 더 이상 일정을 받지 않습니다.'))return;
      b.disabled=true;return revokeDevice(b.dataset.revoke,current);
    }
    if(b.matches('.back'))return panel(entryFrom['백업 및 동기화']||'설정');
    if(b.matches('.close'))return close();
    switch(b.dataset.action){
      case 'backup': return backup();
      case 'restore': return $('#backup-file').click();
      case 'sync': return soon(0);
      case 'disconnect': disconnect(); return storagePanel();
      case 'create-sync': return pairing('create');
      case 'invite': return pairing('invite');
      case 'copy-invite':
        try{await navigator.clipboard.writeText(invitation);message('초대 링크를 복사했습니다.');}
        catch{const field=$('#outgoing-link');field.focus();field.select();if(!document.execCommand('copy'))message('선택한 링크를 복사해 주세요.');}
    }
  };
  if(connection&&fetchDevices)loadDevices();
  if(!connection){
    $('#join-form').onsubmit=e=>{e.preventDefault();pairing('join')};
    $('#custom-server').onsubmit=e=>{e.preventDefault();pairing('custom')};
  }
}
