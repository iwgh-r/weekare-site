'use strict';
const $=s=>document.querySelector(s), board=$('#board'), layer=$('#layer');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 작은 화살표·돋보기·톱니는 글꼴에 없는 기기(특히 Android)에서 네모(□)로 깨지므로 글자 대신 직접 그린 아이콘을 씁니다.
const glyphPaths={down:'<path d="M6 9l6 6 6-6"/>',up:'<path d="M6 15l6-6 6 6"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',child:'<path d="M6 4v7a4 4 0 0 0 4 4h9m-4-4 4 4-4 4"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'};
const glyph=name=>'<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">'+glyphPaths[name]+'</svg>';
const id=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join(''), date=s=>new Date(s+'T12:00:00'), key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'), add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n,12), monday=d=>add(d,-((d.getDay()+6)%7)), days='월화수목금토일';
let today=key(new Date());
// Per-device look: theme, accent color, text size, date and time format.
const lookKey='weekare.look.v1';
let look=(()=>{const base={theme:'light',accent:'#4f51d6',fs:1,dateFmt:'ko',timeFmt:'24'};try{return {...base,...JSON.parse(localStorage.getItem(lookKey)||'{}')}}catch{return base}})();
function applyLook(){
  const root=document.documentElement,dark=look.theme==='dark'||look.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme=dark?'dark':'light';
  root.style.setProperty('--today',look.accent);
  if(look.fs!==1){root.dataset.fs='';root.style.setProperty('--fs',look.fs)}else{delete root.dataset.fs;root.style.removeProperty('--fs')}
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',dark?'#151517':'#ffffff');
}
applyLook();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(look.theme==='system')applyLook()});
const pad2=n=>String(n).padStart(2,'0');
const monthName=d=>d.getFullYear()+'년 '+(d.getMonth()+1)+'월', short=d=>look.dateFmt==='slash'?(d.getMonth()+1)+'/'+d.getDate():look.dateFmt==='dot'?(d.getMonth()+1)+'.'+d.getDate():(d.getMonth()+1)+'월 '+d.getDate()+'일';
const longDate=d=>look.dateFmt==='slash'?d.getFullYear()+'/'+pad2(d.getMonth()+1)+'/'+pad2(d.getDate()):look.dateFmt==='dot'?d.getFullYear()+'.'+pad2(d.getMonth()+1)+'.'+pad2(d.getDate()):monthName(d)+' '+d.getDate()+'일';
const fmtTime=s=>{if(!s||look.timeFmt!=='12')return s||'';const [h,m]=s.split(':').map(Number);return (h<12?'오전 ':'오후 ')+(h%12||12)+':'+pad2(m)};
let workspaceView='',visibleMonth,returnWeek;
let start=monday(date(today)),monthly=false,fold=false,editing=null,menu='',draft='',picker,drag=null,screen='',ruleDraft,notifyTimer;
const palette=['#ffffff','#fff867','#ffcc94','#ffb2cb','#d14af8','#cbbafa','#aabfff','#abddff','#9de7c3','#d6ed8e'];
const task=(title,day)=>({id:id(),title,day,note:'',time:'',color:'',done:false,subs:[],repeat:'절대',reminder:false});
const device=window.DeviceCalendar;
let selectedCalendarIds=new Set(device?JSON.parse(device.calendarSelection()):[]);
function calendarTaskVisible(t){return !device || !t.device?.imported || selectedCalendarIds.has(String(t.device.calendar));}
/* 집중 기록 보호: 공부 시간 기록은 플래너와 별도로 한 벌 더 보관합니다(weekare.focus.v1).
   동기화·백업 복원·저장 실패로 플래너에서 기록이 빠져도, 저장할 때마다 빠진 기록을 다시 채워 넣습니다.
   집중 기록에는 삭제 기능이 없으므로 '빠진 기록 = 사고'로 보고 되살립니다. */
const focusVaultKey='weekare.focus.v1';
const focusVault=(()=>{try{const v=JSON.parse(localStorage.getItem(focusVaultKey)||'null');return {focus:Array.isArray(v?.focus)?v.focus.filter(f=>f&&typeof f.id==='string'&&typeof f.day==='string'&&Number.isFinite(f.minutes)):[],focusDays:v?.focusDays&&typeof v.focusDays==='object'&&!Array.isArray(v.focusDays)?v.focusDays:{}}}catch{return {focus:[],focusDays:{}}}})();
function guardFocus(planner){
  if(!Array.isArray(planner.focus))planner.focus=[];
  const days=planner.focusDays&&typeof planner.focusDays==='object'?planner.focusDays:{};
  // 보관본에만 있는 날짜별 합계: 플래너에 그날 기록이 전혀 없을 때만 되살립니다(이중 계산 방지).
  for(const [d,v] of Object.entries(focusVault.focusDays))if(!Object.hasOwn(days,d)&&!planner.focus.some(f=>f.day===d)){days[d]=v}
  if(Object.keys(days).length)planner.focusDays=days;
  const have=new Set(planner.focus.map(f=>f&&f.id));
  for(const f of focusVault.focus)if(!have.has(f.id)&&!Object.hasOwn(days,f.day))planner.focus.push(f);
  let changed=false;const kept=new Set(focusVault.focus.map(f=>f.id));
  for(const f of planner.focus)if(f&&f.id&&!kept.has(f.id)){focusVault.focus.push(f);changed=true}
  for(const [d,v] of Object.entries(days))if(focusVault.focusDays[d]!==v){focusVault.focusDays[d]=v;changed=true}
  if(changed){
    focusVault.focus=focusVault.focus.filter(f=>!Object.hasOwn(focusVault.focusDays,f.day));
    try{localStorage.setItem(focusVaultKey,JSON.stringify(focusVault))}catch{}
  }
}
let saveFailedNotice=false;
function persistPlanner(planner){
  guardFocus(planner);
  const json=JSON.stringify(planner);
  try{
    if(device?.savePlanner)device.savePlanner(json);
    else localStorage.setItem('weekare.v1',json);
    saveFailedNotice=false;
  }catch(e){
    // 조용히 실패하면 다시 열 때 기록이 사라진 것처럼 보입니다. 바로 알립니다.
    if(!saveFailedNotice){
      saveFailedNotice=true;
      const text='저장 공간이 부족해 마지막 변경을 저장하지 못했어요. 첨부 파일을 줄이거나 백업 파일을 저장해 주세요. 집중 기록은 따로 보관되어 있어요.';
      setTimeout(()=>{if(typeof showAlert==='function')showAlert('저장하지 못했어요',text,[]);else alert(text)},0);
    }
  }
}
const savedPlanner=device?.loadPlanner?.()||localStorage.getItem('weekare.v1');
let data=savedPlanner?JSON.parse(savedPlanner):{tasks:[],name:'내 캘린더',settings:{},rules:[],cid:id()};
{const before=(data.focus||[]).length;guardFocus(data);if((data.focus||[]).length!==before)persistPlanner(data)}
// Earlier releases recorded the exact initial tasks. Keep edits and independently created tasks.
const previousExamples=localStorage.getItem('weekare.examples');
if(previousExamples){
  let originals=[];
  try{originals=JSON.parse(previousExamples)}catch{}
  if(Array.isArray(originals)){
    const fingerprint=value=>JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
    const snapshots=new Map(originals.filter(t=>t?.id).map(t=>[t.id,fingerprint(t)]));
    const kept=data.tasks.filter(t=>!snapshots.has(t.id)||snapshots.get(t.id)!==fingerprint(t));
    if(kept.length!==data.tasks.length){data.tasks=kept;persistPlanner(data)}
  }
  localStorage.removeItem('weekare.examples');
}
data.categories ||= [];
if(!data.settings.starterCategoriesCleared){
  const starters=['개인','업무','공부'];
  if(starters.every((name,i)=>data.categories[i]===name)){
    const used=new Set(data.tasks.map(t=>t.category));
    data.categories=data.categories.filter((name,i)=>i>=starters.length||used.has(name));
  }
  data.settings.starterCategoriesCleared=true;
}
let syncTimer;
const save=()=>{persistPlanner(data);window.dispatchEvent(new Event('weekare-saved'));if(window.DeviceCalendar){clearTimeout(syncTimer);syncTimer=setTimeout(syncCalendar,450)}}, byId=k=>data.tasks.find(t=>t.id===k);
function message(s){$('#toast').textContent=s;clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>$('#toast').textContent='',2400)}
const icons={list:'<circle cx="4" cy="6" r="2"/><circle cx="4" cy="17" r="2"/><path d="M10 6h11M10 17h11"/>',repeat:'<path d="M3 11V9a3 3 0 0 1 3-3h14m-4-4 4 4-4 4M21 13v2a3 3 0 0 1-3 3H4m4 4-4-4 4-4"/>',color:'<path d="M21 10.5c0 3-2 4.5-4.6 4.5h-1.2c-1.3 0-2 .9-1.4 2.2.9 2-.2 3.8-2.6 3.8C6 21 2.5 17.1 2.5 12S6.6 2.8 12 2.8c5.1 0 9 3.5 9 7.7Z"/><g fill="currentColor" stroke="none"><circle cx="7" cy="11" r="1.3"/><circle cx="10" cy="7.4" r="1.3"/><circle cx="15" cy="7.6" r="1.3"/><circle cx="17.6" cy="11.2" r="1.3"/></g>',bell:'<path d="M5 17h14l-2-4V9a5 5 0 0 0-10 0v4ZM10 20q2 3 4 0"/>',more:'<circle cx="12" cy="4" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="20" r="1"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[k]+'</svg>';
// D-day: tasks marked as D-day show how many days are left (D-3), the day itself (D-Day), or days passed (D+2).
function ddayText(t){
  if(!t.dday||t.day==='later')return '';
  const n=Math.round((date(t.day)-date(today))/86400000);
  return n===0?'D-Day':n>0?'D-'+n:'D+'+(-n);
}
const ddayTag=t=>ddayText(t)?'<small class="dday-tag">'+ddayText(t)+'</small>':'';
function rows(k,small=false){let arr=data.tasks.filter(t=>calendarTaskVisible(t)&&t.day===k&&!(data.settings.hide&&t.done));arr.sort((a,b)=>(data.settings.sortDone&&(a.done-b.done))||(data.settings.sortTime&&(a.time||'99').localeCompare(b.time||'99'))||0);return arr.map(t=>'<div class="task '+(t.done?'done':'')+'" data-id="'+t.id+'" tabindex="0" role="button" draggable="true"><span class="label" style="background:'+esc(t.color)+'">'+(priorityIndex(t)<3?flagIcon(priorityIndex(t)):'')+ddayTag(t)+esc((t.time?fmtTime(t.time)+' ':'')+t.title)+'</span>'+(!small?'<button class="check" aria-label="완료 전환"><i>✓</i></button>':'')+'</div>').join('')}
function dayCol(d){let k=key(d);return '<section class="day '+(k===today?'today':'')+'" data-day="'+k+'"><div class="heading">'+short(d)+'<span>'+(k===today?'오늘':days[(d.getDay()+6)%7])+'</span></div><div class="lines" tabindex="0" aria-label="'+short(d)+' 작업 추가">'+rows(k)+'</div></section>'}
function monthCells(base,n){return Array.from({length:n},(_,i)=>{let d=add(base,i),k=key(d);return '<section class="cell '+(k===today?'today':'')+(d.getDate()<=7?' month-top':'')+(d.getDate()===1&&d.getDay()!==1?' month-start':'')+(d.getDate()===1?' month-first':'')+'" data-day="'+k+'" tabindex="0" aria-label="'+short(d)+' 작업 추가"><b>'+(d.getDate()===1?short(d):d.getDate())+'</b>'+rows(k,true)+'</section>'}).join('')}
function render(){if(typeof drawSidebar==='function')drawSidebar();if(workspaceView)return renderCollection();$('#period').disabled=false;let ds=Array.from({length:7},(_,i)=>add(start,i));$('#period').textContent=monthName(monthly?visibleMonth:start);$('#mode').textContent=monthly?'W':'M';$('#period').title=monthly?'주간 보기':'월간 보기';$('#mode').ariaLabel=monthly?'주간 보기':'월간 보기';board.style.paddingTop=monthly?'0':'';board.innerHTML=monthly?'<div class="month"><div class="dow">'+[...days].map(d=>'<b>'+d+'</b>').join('')+'</div><div class="calendar">'+monthCells(start,84)+'</div></div>':'<div class="week">'+ds.map(dayCol).join('')+'</div><div class="later"><section class="pool" data-day="later"><button class="heading" id="fold">NONDATE<span>'+glyph(fold?'down':'up')+'</span></button><div class="lines '+(fold?'collapsed':'')+'" tabindex="0" aria-label="NONDATE 작업 추가">'+rows('later')+'</div></section>'+'</div>';if(monthly){let sc=$('.month'),count=84;sc.onscroll=()=>{let cell=document.elementFromPoint(sc.clientWidth/2,sc.getBoundingClientRect().top+45)?.closest('.cell');if(cell){visibleMonth=date(cell.dataset.day);$('#period').textContent=monthName(visibleMonth)}if(sc.scrollHeight-sc.scrollTop-sc.clientHeight<240){$('.calendar').insertAdjacentHTML('beforeend',monthCells(add(start,count),42));count+=42}}}}
// Only navigation snapshots the screen. Editing and background refreshes render directly.
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let screenMotion=null;
function finishScreenMotion(){
  if(!screenMotion)return;
  const previous=screenMotion;
  screenMotion=null;
  previous.stop();
  previous.commit();
  delete document.documentElement.dataset.motionSurface;
  delete document.documentElement.dataset.motionDirection;
}
function changeScreen(surface, update, direction=0){
  finishScreenMotion();
  if(reducedMotion.matches || document.hidden){update();return}
  let committed=false;
  const motion={
    stop(){},
    commit(){if(!committed){committed=true;update()}}
  };
  screenMotion=motion;
  const root=document.documentElement;
  const done=()=>{
    if(screenMotion!==motion)return;
    screenMotion=null;
    delete root.dataset.motionSurface;
    delete root.dataset.motionDirection;
  };
  if(document.startViewTransition){
    root.dataset.motionSurface=surface===board?'board':'panel';
    root.dataset.motionDirection=direction>0?'next':direction<0?'previous':'fade';
    const transition=document.startViewTransition(motion.commit);
    // Skipping a superseded snapshot rejects ready even though its update still runs.
    transition.ready.catch(()=>{});
    motion.stop=()=>transition.skipTransition();
    transition.finished.then(done,done);
    return;
  }
  // Older WebViews use the same direction and a short fade through the page background.
  const target=()=>surface===board?board:layer.firstElementChild;
  const offset=12*direction;
  const out=target().animate([{opacity:1},{opacity:0,transform:'translateX('+(-offset)+'px)'}],
    {duration:90,easing:'ease-in',fill:'forwards'});
  motion.stop=()=>out.cancel();
  out.finished.then(()=>{
    if(screenMotion!==motion)return;
    out.cancel();
    motion.commit();
    const incoming=target().animate([{opacity:0,transform:'translateX('+offset+'px)'},{opacity:1,transform:'none'}],
      {duration:150,easing:'ease-out'});
    motion.stop=()=>incoming.cancel();
    incoming.finished.then(done,done);
  },done);
}
reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches)finishScreenMotion()});
function showMonth(d){
  visibleMonth=new Date(d.getFullYear(),d.getMonth(),1,12);
  start=monday(visibleMonth);
  render();
}
function toggleCalendarView(){
  workspaceView='';
  if(monthly){monthly=false;start=returnWeek||monday(date(today));render()}
  else{monthly=true;returnWeek=start;showMonth(start)}
}
function switchView(){changeScreen(board,toggleCalendarView)}
function movePage(n){
  changeScreen(board,()=>{
    if(monthly)showMonth(new Date(visibleMonth.getFullYear(),visibleMonth.getMonth()+n,1,12));
    else{start=add(start,n*7);render()}
  },n);
}
$('#prev').onclick=()=>movePage(-1);
// Single-key shortcuts on the board: N new task, T today, ←/→ previous/next, M week/month, / search.
function goToday(){if(workspaceView)return;changeScreen(board,()=>{if(monthly)showMonth(date(today));else{start=monday(date(today));render()}})}
document.addEventListener('keydown',e=>{
  if(!layer.hidden||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.target.closest('input,textarea,select,[contenteditable="true"]'))return;
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  const run={n:()=>insert(today),'ㅜ':()=>insert(today),t:goToday,'ㅅ':goToday,m:switchView,'ㅡ':switchView,'/':()=>panel('검색'),ArrowLeft:()=>movePage(-1),ArrowRight:()=>movePage(1)}[k];
  if(!run||e.target.closest('.task,.work-card')&&k.startsWith('Arrow'))return;
  e.preventDefault();run();
});
// Dialogs take keyboard focus when they open, keep Tab inside, and hand focus back when they close.
let focusBeforeLayer=null;
new MutationObserver(()=>{
  const box=layer.firstElementChild;
  if(layer.hidden){if(focusBeforeLayer?.isConnected)focusBeforeLayer.focus({preventScroll:true});focusBeforeLayer=null;return}
  if(!box||box.inert)return;
  box.setAttribute('aria-modal','true');
  if(!layer.contains(document.activeElement)){
    if(!focusBeforeLayer&&document.activeElement!==document.body)focusBeforeLayer=document.activeElement;
    if(!box.hasAttribute('tabindex'))box.tabIndex=-1;
    box.focus({preventScroll:true});
  }
}).observe(layer,{childList:true,attributes:true,attributeFilter:['hidden']});
document.addEventListener('keydown',e=>{
  if(e.key!=='Tab'||layer.hidden)return;
  const items=[...layer.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter(el=>!el.disabled&&el.offsetParent&&!el.closest('[inert]'));
  if(!items.length)return;
  const first=items[0],last=items[items.length-1];
  if(e.shiftKey&&(document.activeElement===first||!layer.contains(document.activeElement))){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
});
[['#create','새 작업 (N)'],['#prev','이전 (←)'],['#next','다음 (→)'],['#mode','주간/월간 전환 (M)']].forEach(([sel,tip])=>$(sel)?.setAttribute('title',tip));
$('#next').onclick=()=>movePage(1);
$('#period').onclick=$('#mode').onclick=switchView;
function applyRules(t){for(let r of data.rules)if(r.condition==='모든 작업'||(r.condition==='시간 있음'?!!t.time:!t.time)){if(r.color)t.color=r.color;if(r.reminder)t.reminder=true}}
function insert(k,fields={}){let t=Object.assign(task('',k),fields);markNew(t);applyRules(t);data.tasks.push(t);openTask(t.id)}
function nextOccurrence(t) {
  if(t.repeat==='절대'||t.day==='later')return null;
  const current=date(t.day);
  let next;
  if(t.repeat==='매월'||t.repeat==='매년'){
    const month=current.getMonth()+(t.repeat==='매월'?1:12);
    const last=new Date(current.getFullYear(),month+1,0,12);
    next=new Date(last.getFullYear(),last.getMonth(),Math.min(t.anchorDay||current.getDate(),last.getDate()),12);
  }else{
    next=add(current,t.repeat==='매주'?7:1);
    while(t.repeat==='평일'&&[0,6].includes(next.getDay()))next=add(next,1);
  }
  const day=key(next), end=t.repeatEnd;
  if(end?.mode==='count'&&end.count<=1||end?.mode==='until'&&day>end.until)return null;
  const copy={...structuredClone(t),origin:t.id,id:id(),done:false,day,subs:resetSubtasks(t.subs),anchorDay:t.anchorDay||current.getDate(),pendingCalendar:t.device?.calendar};
  delete copy.device;delete copy.alerted;
  if(end?.mode==='count')copy.repeatEnd.count--;
  return copy;
}

function refreshDays(daysChanged){
  if(workspaceView)return renderCollection();
  for(const el of board.querySelectorAll('[data-day]')){
    const k=el.dataset.day;
    if(daysChanged&&!daysChanged.includes(k))continue;
    if(monthly){
      el.querySelectorAll('.task').forEach(row=>row.remove());
      el.insertAdjacentHTML('beforeend',rows(k,true));
    }else{
      const list=el.querySelector('.lines');
      if(list)list.innerHTML=rows(k);
    }
  }
}
function toggle(t){
  t.done=!t.done;
  const next=t.done&&!data.tasks.some(x=>x.origin===t.id)?nextOccurrence(t):null;
  if(next)data.tasks.push(next);
  save();refreshDays([t.day,next?.day]);
}

let repeatChoice='';
function repeatLimitMarkup(t){
  const end=t.repeatEnd||{mode:'forever'};
  const selected=k=>end.mode===k?' checked':'';
  return '<fieldset class="repeat-limit"><legend>'+esc(repeatChoice)+' · 반복 종료</legend>'+
    '<label><input type="radio" name="limit" value="forever"'+selected('forever')+'>무한 반복</label>'+
    '<label><input type="radio" name="limit" value="count"'+selected('count')+'>총 <input aria-label="반복 횟수" id="limit-count" type="number" min="1" step="1" value="'+esc(end.count||5)+'"> 회</label>'+
    '<label><input type="radio" name="limit" value="until"'+selected('until')+'> <input aria-label="반복 종료일" id="limit-until" type="date" value="'+esc(end.until||key(add(date(t.day==='later'?today:t.day),30)))+'">까지</label></fieldset>'+opts(['적용하기']);
}
function commitRepeat(t){
  const mode=$('input[name=limit]:checked').value;
  const count=$('#limit-count').valueAsNumber,until=$('#limit-until').value;
  if(mode==='count'&&(!Number.isSafeInteger(count)||count<1)){message('1회 이상의 횟수를 입력하세요');return false}
  if(mode==='until'&&(!until||t.day!=='later'&&until<t.day)){message('작업 날짜 이후의 종료일을 선택하세요');return false}
  t.repeat=repeatChoice;t.anchorDay=t.day==='later'?null:date(t.day).getDate();
  t.repeatEnd=mode==='count'?{mode,count}:mode==='until'?{mode,until}:{mode};
  return true;
}
function inline(k,lines){
  document.querySelector('.quick-task')?.finish();
  const wrap=document.createElement('div');
  wrap.className='quick-task';
  wrap.innerHTML='<input class="inline" aria-label="작업 이름" placeholder="작업 추가"><button type="button" class="quick-category" aria-label="카테고리 선택"><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M3 3h6l8 8-6 6-8-8z"/><circle cx="6.8" cy="6.8" r="1"/></svg><span></span></button>';
  wrap.insertAdjacentHTML('beforeend',priorityButton(3));lines.append(wrap);
  const input=wrap.querySelector('input'), category=wrap.querySelector('.quick-category');
  let draftCategory='',finished=false,draftPriority=3;
  const flag=wrap.querySelector('.priority-button');flag.onclick=()=>categoryMenu(flag,draftPriority,n=>{draftPriority=n;flag.innerHTML=flagIcon(n);flag.ariaLabel='우선순위 '+priorityLabel(n)},true);
  wrap.finish=function(){
    if(finished)return;
    finished=true;
    if(input.value.trim()){
      const t=task(input.value.trim(),k);
      t.category=draftCategory;t.quadrant=draftPriority;markNew(t);applyRules(t);data.tasks.push(t);save();
    }
    wrap.remove();
    lines.innerHTML=rows(k);
  };
  category.onclick=()=>categoryMenu(category,draftCategory,value=>{draftCategory=value;category.querySelector('span').textContent=value});
  wrap.onfocusout=()=>setTimeout(()=>{if(!categoryPopup&&!wrap.contains(document.activeElement))wrap.finish()},0);
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return;
    if(e.key==='Escape'){input.value='';wrap.finish()}
    if(e.key==='Enter'){e.preventDefault();wrap.finish()}
  };
  input.focus();
}
board.onclick=e=>{let row=e.target.closest('[data-id]'),col=e.target.closest('[data-day]');if(e.target.closest('#fold')){fold=!fold;render()}else if(row){let t=byId(row.dataset.id);e.target.closest('.check')?toggle(t):openTask(t.id)}else if(col&&!e.target.closest('.quick-task,input')){if(monthly||!e.target.closest('.lines'))insert(col.dataset.day);else inline(col.dataset.day,e.target.closest('.lines'))}};
board.onkeydown=e=>{
  const pressed=e.key==='Enter'||e.key===' ';
  if(pressed&&e.target.matches('.task')){e.preventDefault();openTask(e.target.dataset.id);return}
  // Keyboard users add a task to the focused day the same way a click does.
  if(pressed&&e.target.matches('.lines')){e.preventDefault();inline(e.target.closest('[data-day]').dataset.day,e.target);return}
  if(pressed&&e.target.matches('.cell')){e.preventDefault();insert(e.target.dataset.day)}
};
board.ondragstart=e=>{drag=e.target.closest('[data-id]')?.dataset.id;if(drag)e.dataTransfer.setData('text/plain',drag)};board.ondragover=e=>{if(drag&&e.target.closest('[data-day]')){e.preventDefault();$('.over')?.classList.remove('over');e.target.closest('[data-day]').classList.add('over')}};board.ondrop=e=>{e.preventDefault();let k=e.target.closest('[data-day]')?.dataset.day;if(drag&&k&&!(byId(drag).device&&k==='later')){byId(drag).day=k;save();render()}drag=null};board.ondragend=()=>{drag=null;$('.over')?.classList.remove('over')};
let touch;board.addEventListener('touchstart',e=>{touch=e.touches[0]},{passive:true});board.addEventListener('touchend',e=>{if(!touch||editing||workspaceView)return;let dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5)movePage(dx<0?1:-1);touch=null},{passive:true});
let dialogExit=null;
function cancelDialogExit(){if(dialogExit){dialogExit.cancel();dialogExit=null}}
function close(){finishScreenMotion();dismissCategories();if(layer.hidden||layer.firstElementChild?.inert)return;if(editing){let t=byId(editing);if(t&&!t.title.trim()){if(t.note.trim())t.title=t.note.trim().split(/\r?\n/)[0].slice(0,100);else if(t.files?.length)t.title=t.files[0].name;else if(t.device)t.title=JSON.parse(t.device.base).title;else if(editingTitle.trim())t.title=editingTitle;else if(subTitle(t.subs))t.title=subTitle(t.subs);else data.tasks=data.tasks.filter(x=>x!==t)}save()}editing=null;menu=screen='';const leaving=layer.firstElementChild;
if(leaving&&!reducedMotion.matches){
  leaving.inert=true;
  const exit=dialogExit=layer.animate([{opacity:getComputedStyle(layer).opacity},{opacity:0}],{duration:145,easing:'ease-out'});
  exit.finished.then(()=>{
    if(dialogExit===exit){dialogExit=null;if(layer.firstElementChild===leaving){layer.hidden=true;layer.replaceChildren()}}
  }).catch(()=>{});
}else{layer.hidden=true;layer.replaceChildren()}
refreshDays();if(window.DeviceCalendar)setTimeout(syncCalendar,0)}
layer.addEventListener('click',e=>{if(e.target===layer)close()});function backFromDialog(){
 const dialog=document.querySelector('dialog[open]');if(dialog){dialog.close();return true}
  if(layer.hidden)return false;
  if(editing&&menu){
    if(actionDate){menu=actionDate;actionDate=null}
    else menu=['attach','move','copy'].includes(menu)?'more':'';
    editor();
  }else if(layer.querySelector('.panel .back')){
    layer.querySelector('.panel .back').click();
  }else close();
  return true;
}
document.onkeydown=e=>{if(e.key==='Escape'&&!layer.hidden)backFromDialog()};
// An existing task whose title was erased keeps its old title; only a brand-new empty task is discarded.
let editingTitle='';
const subTitle=items=>{for(const i of items||[]){const found=i.title?.trim()||subTitle(i.subs);if(found)return found.slice(0,100)}return ''};
function openTask(k){finishScreenMotion();cancelDialogExit();actionDate=null;editing=k;editingTitle=byId(k)?.title||'';screen='';menu='';editor();if(!byId(k).title)$('#title').focus()}
$('#create').onclick=()=>insert(today);
const opts=(arr,current,label=a=>a)=>arr.map(a=>'<button data-val="'+esc(a)+'">'+esc(label(a))+(a===current?'　✓':'')+'</button>').join('');
function pop(t){if(!menu)return '';let html='';if(menu==='cal'){let base=monday(new Date(picker.getFullYear(),picker.getMonth(),1,12));html='<div class="minihead"><button data-step="-1">‹</button><b>'+monthName(picker)+'</b><button data-step="1">›</button></div><div class="mini">'+[...days].map(x=>'<small>'+x+'</small>').join('')+Array.from({length:42},(_,i)=>{let d=add(base,i);return '<button data-date="'+key(d)+'" class="'+(key(d)===draft?'active':d.getMonth()!==picker.getMonth()?'outside':'')+'">'+d.getDate()+'</button>'}).join('')+'</div>'+opts(['NONDATE','적용하기'])}if(menu==='time')html=wheelMarkup(t);if(menu==='quadrant')html=opts(sections.map(s=>s[1]),sections[t.quadrant??3]?.[1]);if(menu==='limit')html=repeatLimitMarkup(t);if(menu==='repeat')html=opts(['절대','매일','평일','매주','매월','매년'],t.repeat,a=>a==='절대'?'반복안함':a);if(menu==='color')html=palette.map(c=>'<button class="swatch" aria-label="색상 '+c+'" data-color="'+c+'" style="background:'+c+'">'+((t.color||'#ffffff')===c?'✓':'')+'</button>').join('');if(menu==='color')html+=colorPicker(t.color,'직접 지정');if(menu==='bell')html=wheelMarkup(t);if(morePages[menu])return moreMarkup(t);return '<div class="popup">'+html+'</div>'}
function editor(){let t=byId(editing);layer.hidden=false;let day=t.day==='later'?'NONDATE':longDate(date(t.day))+' ('+days[(date(t.day).getDay()+6)%7]+')';const memoScroll=layer.querySelector('.memo')?.scrollTop||0;mountCard('<article role="dialog" aria-label="작업 편집" class="card'+(t.color&&t.color!=='#ffffff'?' tinted':'')+'" style="background:'+(t.color||'var(--card-bg)')+'"><div class="top"><button data-tool="cal">'+icon('cal')+' '+day+'</button><button aria-label="시간" data-tool="time">'+icon('time')+' '+esc(fmtTime(t.time))+'</button><button type="button" class="dday-toggle" data-dday aria-pressed="'+Boolean(t.dday)+'" title="이 일정에 디데이 표시">'+(ddayText(t)||'D-day')+'</button><button class="close" aria-label="닫기">×</button></div><div class="titleline"><input id="title" placeholder="작업 이름" aria-label="작업 이름"><button type="button" class="check" aria-label="일정 완료" aria-pressed="'+Boolean(t.done)+'"><i aria-hidden="true">✓</i></button></div><div class="writing-area"><textarea rows="1" class="memo" aria-label="메모" placeholder="여기에 메모를 추가합니다…"></textarea><div class="subtree">'+subRows(t.subs)+'</div><div class="attachments">'+attachmentRows(t)+'</div></div><div class="task-category">카테고리<button type="button" id="category">'+esc(t.category||'미분류')+' '+glyph('down')+'</button>'+priorityButton(priorityIndex(t))+'</div>'+pop(t)+'<div class="tools">'+['list','repeat','color','bell','more'].map((s,i)=>'<button data-tool="'+s+'" aria-label="'+['하위 작업 추가','반복','색상','알림','더 보기'][i]+'" class="'+(menu===s||s==='more'&&(morePages[menu]||actionDate)?'active':'')+'">'+icon(s)+'</button>').join('')+'</div></article>');if(menu==='color')bindColorPicker($('.card .ink-picker'),hex=>{t.color=hex;menu='';save();editor()});if(menu==='bell'||menu==='time')setupWheels(t);$('.card').onkeydown=e=>handleSubKey(e,t);$('.card').onbeforeinput=e=>{if(e.inputType==='deleteContentBackward'&&e.cancelable&&!e.isComposing&&e.target.matches('input[data-sub]')&&!e.target.value.trim()){e.preventDefault();removeSub(t,e.target.dataset.sub)}};$('#title').value=t.title;$('.memo').value=t.note;sizeMemo();$('.memo').scrollTop=memoScroll;$('.card').oninput=e=>{let a=e.target;if(a.id==='limit-count'||a.id==='limit-until')$('.repeat-limit input[value='+ (a.id==='limit-count'?'count':'until')+']').checked=true;if(a.id==='title')t.title=a.value;if(a.matches('.memo')){t.note=a.value;sizeMemo()}if(a.dataset.sub!=null)subAt(t,a.dataset.sub).title=a.value;if(a.dataset.subdone!=null)subAt(t,a.dataset.subdone).done=a.checked;save()};$('.card').onclick=e=>{let b=e.target.closest('button');if(!b){if(e.target.matches('.writing-area'))$('.memo').focus();return}if(b.dataset.actionItem)return chooseAction(t,b.dataset.actionItem);if(b.dataset.openFile!=null)return openAttachment(t.files[+b.dataset.openFile]);if(b.matches('.priority-button'))return categoryMenu(b,priorityIndex(t),n=>{t.quadrant=n;b.innerHTML=flagIcon(n);b.ariaLabel='우선순위 '+priorityLabel(n);save()},true);if(b.dataset.detach!=null){t.files.splice(+b.dataset.detach,1);save();editor();return}if(b.hasAttribute('data-dday')){if(t.day==='later')return message('디데이로 표시하려면 날짜를 먼저 지정하세요');t.dday=!t.dday;save();editor();render();return}if(b.id==='category')return categoryMenu(b,t.category||'',v=>{t.category=v;b.innerHTML=esc(v||'미분류')+' '+glyph('down');save()});if(b.matches('.close'))return close();if(b.matches('.check')){toggle(t);return editor()}let {tool,step,date:d,color,val}=b.dataset;if(b.dataset.removeSub!=null)return removeSub(t,b.dataset.removeSub);if(b.dataset.child!=null)return appendSub(t,b.dataset.child,true);if(tool==='list')return appendSub(t,null);if(tool){const wasOpen=menu===tool||tool==='more'&&(morePages[menu]||actionDate);actionDate=null;menu=wasOpen?'':tool;if(menu==='cal'){draft=t.day;picker=date(draft==='later'?today:draft)}}else if(step)picker=new Date(picker.getFullYear(),picker.getMonth()+Number(step),1,12);else if(d)draft=d;else if(color){t.color=color;menu=''}else if(val){if(menu==='quadrant')t.quadrant=sections.findIndex(s=>s[1]===val);if(menu==='cal'){const next=val==='NONDATE'?'later':draft;if(actionDate)return applyDestination(t,next,actionDate);if(t.device&&next==='later')return message('기기 캘린더 일정에는 날짜가 필요합니다');t.day=next}if(menu==='time'){t.time=val==='시간 지우기'?'':selectedReminder();applyRules(t)}if(menu==='repeat'){if(val==='절대'){t.repeat=val;delete t.repeatEnd;delete t.anchorDay}else{repeatChoice=val;menu='limit';editor();return}}if(menu==='limit'&&!commitRepeat(t))return;if(menu==='bell'){t.reminder=val==='적용하기';if(t.reminder){t.remindTime=selectedReminder();message(t.remindTime+' 알림 설정')}else delete t.remindTime}menu=''}save();editor()}}
const row=(label,action,end='›')=>'<button class="setting" data-action="'+action+'">'+label+'<span>'+end+'</span></button>',group=(...s)=>'<div class="group">'+s.join('')+'</div>',sw=(label,k)=>row(label,'switch-'+k,'<i style="display:block" class="switch '+(data.settings[k]?'on':'')+'"></i>'), inputName=()=>'<input class="setting name" id="name" aria-label="캘린더 이름" value="'+esc(data.name)+'">';
function panel(s){screen=s;layer.hidden=false;let title=s,html='',back='메뉴';if(s==='메뉴'){title='Weekare';back='';html='<small>캘린더</small>'+group(row(esc(data.name),'캘린더 설정',glyph('gear')))+group(row('오늘로 이동','today'),row(monthly?'주간 보기':'월간 보기','mode'))}
if(s==='설정'){back='';html=group(row('사이드바','사이드바'),row('화면 설정','화면 설정'),row('캘린더 설정','캘린더 설정'),row('자동규칙','자동규칙'))+(device?.setQuickBall?group(row('퀵볼','quick-ball','<i style="display:block" class="switch '+(device.quickBallOn()?'on':'')+'"></i>')):'')+group(row('기기 캘린더','기기 캘린더'),row('Google 캘린더','Google 캘린더'),row('백업 및 동기화','백업 및 동기화'))+group(row('기능 둘러보기','기능 둘러보기'),row('정보','정보'))}
if(s==='캘린더 설정'){back='설정';html=group(inputName())+group(sw('시간이 지정된 작업 정렬','sortTime'),sw('완료된 작업 정렬','sortDone'),sw('완료된 작업 숨기기','hide'))+group(row('캘린더 공유','캘린더 공유'),row('작업 내보내기','작업 내보내기'))+group(row('캘린더 ID<br><small>'+esc(data.cid)+'</small>','copy','<svg class="icon-copy" viewBox="0 0 24 24" aria-label="복사"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>'))}
if(s==='자동규칙'){back='설정';html=group(...data.rules.map((r,i)=>row(esc(r.condition),'rule-'+i,'●')),row('새 규칙','new','＋'))}
if(s==='새 규칙'){back='자동규칙';let r=ruleDraft;html=group('<label class="setting">작업 조건<select id="cond">'+['시간 있음','시간 없음','모든 작업'].map(v=>'<option '+(v===r.condition?'selected':'')+'>'+v+'</option>').join('')+'</select></label>')+group('<label class="setting">색상 지정<input id="usecolor" type="checkbox" '+(r.color?'checked':'')+'></label><input type="hidden" id="rulecolor" value="'+esc(r.color||'#595bde')+'">'+colorPicker(r.color,'색상')+'')+group('<label class="setting">알림 받기<input type="checkbox" id="rnotify" '+(r.reminder?'checked':'')+'></label>')+'<button class="primary" data-action="saverule">저장</button>'+(r.index!=null?row('규칙 삭제','delrule',''):'')+'<p style="text-align:center;color:#69616f">앞으로의 작업에만 적용됩니다.</p>'}
if(s==='작업 내보내기'){back='캘린더 설정';html=group('<label class="setting">전체 기간<input name="range" value="all" type="radio" checked></label><label class="setting">기간 지정<input name="range" value="custom" type="radio"></label><div class="setting" id="dates" style="display:none;flex-wrap:wrap"><input type="date" id="from" value="'+key(start)+'"><input type="date" id="to" value="'+key(add(start,6))+'"></div>')+group('<label class="setting">파일 형식<select id="format"><option>CSV</option><option>ICS</option></select></label>')+'<button class="primary" data-action="export">내보내기</button>'}
if(s==='캘린더 공유'){back=entryFrom[s]||'캘린더 설정';html='<p>날짜가 있는 작업을 캘린더 파일로 저장해 공유하거나 Outlook 등 다른 캘린더로 가져올 수 있습니다.</p><button class="primary" data-action="ics">ICS 파일 저장</button>'}
layer.innerHTML='<aside role="dialog" aria-label="'+title+'" class="panel"><div class="panelhead">'+(back?'<button class="back" data-action="'+back+'">‹</button>':'<span></span>')+'<div class="paneltitle"><b>'+title+'</b>'+(s==='새 규칙'||s==='작업 내보내기'?'<small>'+esc(data.name)+'</small>':'')+'</div><button class="close" data-action="close">×</button></div>'+html+'</aside>';if(s==='새 규칙')bindColorPicker($('.panel .ink-picker'),hex=>{$('#rulecolor').value=hex});$('.panel').oninput=e=>{if(e.target.id==='name'){data.name=e.target.value;save()}if(e.target.name==='range')$('#dates').style.display=e.target.value==='custom'?'flex':'none'};$('.panel').onclick=async e=>{let a=e.target.closest('[data-action]')?.dataset.action;if(!a)return;if(a==='close')return close();if(a==='today'||a==='mode'){close();$(a==='mode'?'#mode':'#period').click();return}if(a==='quick-ball'){const want=!device.quickBallOn(),on=device.setQuickBall(want);e.target.closest('button').querySelector('.switch').classList.toggle('on',on);if(want&&!on)message('다른 앱 위에 표시를 허용하고 돌아오면 퀵볼이 켜집니다');return}if(a.startsWith('switch-')){let k=a.slice(7);data.settings[k]=!data.settings[k];save();e.target.closest('button').querySelector('.switch').classList.toggle('on',data.settings[k]);return}if(a==='copy'){try{await navigator.clipboard.writeText(data.cid);message('캘린더 ID를 복사했습니다')}catch{message(data.cid)}return}if(a==='new'||a.startsWith('rule-')){ruleDraft=a==='new'?{condition:'시간 있음',color:'#595bde',reminder:false}:{...data.rules[+a.slice(5)],index:+a.slice(5)};return panel('새 규칙')}if(a==='delrule'){if(!await luxConfirm('자동규칙을 삭제할까요?'))return;data.rules.splice(ruleDraft.index,1);save();return panel('자동규칙')}if(a==='saverule'){let r={condition:$('#cond').value,color:$('#usecolor').checked?$('#rulecolor').value:'',reminder:$('#rnotify').checked};if(ruleDraft.index!=null)data.rules[ruleDraft.index]=r;else data.rules.push(r);save();return panel('자동규칙')}if(a==='export'||a==='ics'){let arr=data.tasks;if(a==='export'&&$('input[name=range]:checked').value==='custom'){if($('#from').value>$('#to').value)return message('종료일을 확인해 주세요');arr=arr.filter(t=>t.day>=$('#from').value&&t.day<=$('#to').value)}download(arr,a==='ics'?'ICS':$('#format').value);return}panel(a)}}
// Timed tasks last one hour in other calendars; all-day tasks end the next day.
function icsEnd(t){
  if(!t.time)return 'DTEND;VALUE=DATE:'+key(add(date(t.day),1)).replace(/-/g,'');
  const [h,m]=t.time.split(':').map(Number),day=h===23?key(add(date(t.day),1)):t.day;
  return 'DTEND:'+day.replace(/-/g,'')+'T'+String((h+1)%24).padStart(2,'0')+String(m).padStart(2,'0')+'00';
}
// Only the open occurrence carries the rule; finished copies stay single events.
function icsRepeat(t){
  const rules={'매일':'FREQ=DAILY','평일':'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR','매주':'FREQ=WEEKLY','매월':'FREQ=MONTHLY','매년':'FREQ=YEARLY'};
  if(!rules[t.repeat]||t.done||data.tasks.some(x=>x.origin===t.id))return [];
  let rule=rules[t.repeat];
  const anchor=t.anchorDay||date(t.day).getDate();
  if(t.repeat==='매월')rule+=anchor>28?';BYMONTHDAY='+Array.from({length:anchor-27},(_,i)=>28+i).join(',')+';BYSETPOS=-1':';BYMONTHDAY='+anchor;
  const end=t.repeatEnd;
  if(end?.mode==='count'&&end.count>0)rule+=';COUNT='+end.count;
  if(end?.mode==='until'&&end.until)rule+=';UNTIL='+end.until.replace(/-/g,'')+(t.time?'T235959':'');
  return ['RRULE:'+rule];
}
function download(arr,format){let csv=v=>'"'+String(v??'').replace(/"/g,'""')+'"',ical=v=>String(v??'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/[,;]/g,c=>'\\'+c),str=format==='CSV'?'\uFEFF'+[['날짜','시간','작업','메모','완료','색상','반복'],...arr.map(t=>[t.day==='later'?'언젠가':t.day,t.time,t.title,t.note,t.done,t.color,t.repeat])].map(r=>r.map(csv).join(',')).join('\r\n'):['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//weekare//KO',...arr.filter(t=>t.day!=='later').flatMap(t=>['BEGIN:VEVENT','UID:'+t.id+'@weekare','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z',(t.time?'DTSTART:':'DTSTART;VALUE=DATE:')+t.day.replace(/-/g,'')+(t.time?'T'+t.time.replace(':','')+'00':''),icsEnd(t),...icsRepeat(t),'SUMMARY:'+ical(t.title),'DESCRIPTION:'+ical(t.note),'END:VEVENT']),'END:VCALENDAR'].join('\r\n');if(window.DeviceCalendar){window.DeviceCalendar.exportFile(format,str);return}let url=URL.createObjectURL(new Blob([str],{type:format==='CSV'?'text/csv;charset=utf-8':'text/calendar'})),a=document.createElement('a');a.href=url;a.download='Weekare.'+format.toLowerCase();a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
save();render();
setInterval(()=>{let d=new Date(),now=d.toTimeString().slice(0,5);for(let t of data.tasks)if(t.day===key(d)&&(t.remindTime||t.time)===now&&t.reminder&&!t.done&&t.alerted!==t.day+now){t.alerted=t.day+now;message(now+' '+t.title);save()}},10000);
const originalPanel=panel;
panel=function(s){
 finishScreenMotion();
 cancelDialogExit();
 if(layer.hidden||screen===s||!layer.querySelector('.panel'))return showPanel(s);
 changeScreen(layer,()=>showPanel(s));
};
// Leaf screens return to the hub they were opened from.
const entryFrom={};
function showPanel(s){
 if(['메뉴','설정','캘린더 설정'].includes(screen))entryFrom[s]=screen;
 if(s==='백업 및 동기화')return storagePanel();if(s==='사이드바')return sidebarSettings();if(s==='기기 캘린더')return devicePanel();if(s==='화면 설정')return lookPanel();if(s==='Google 캘린더')return googlePanel();if(s==='기능 둘러보기')return guide();if(!['메뉴','검색','정보'].includes(s))return originalPanel(s);
 screen=s;layer.hidden=false;
 const tiles=()=>'<button class="menusearch" data-open="검색">'+glyph('search')+' 검색</button><div class="tiles">'+[['캘린더 공유','<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>','공유'],['캘린더 설정','<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>','설정'],['정보','<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>','정보'],['mode','<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',monthly?'주간 보기':'월간 보기']].map(([a,i,l])=>'<button data-open="'+a+'"><b><svg viewBox="0 0 24 24" aria-hidden="true">'+i+'</svg></b>'+l+'</button>').join('')+'</div>';
 layer.innerHTML='<aside class="panel" role="dialog"><div class="panelhead">'+(s==='정보'?'<button class="back" data-open="'+(entryFrom['정보']||'설정')+'" aria-label="이전 화면으로 돌아가기">‹</button>':'')+'<b>'+(s==='메뉴'?'Weekare':s)+'</b>'+(s==='메뉴'?'<button class="guidebtn" data-open="기능 둘러보기">기능 둘러보기</button>':'')+'<button class="close">×</button></div>'+(s==='메뉴'?tiles():s==='검색'?'<input class="menusearch" id="search" placeholder="작업 검색"><div id="results"></div>':'<div class="group"><div class="setting">앱 버전<b>'+APP_VERSION+'</b></div><div class="setting">문의<a href="mailto:mismakeid@gmail.com">mismakeid@gmail.com</a></div></div>')+'</aside>';
 $('.panel').onclick=e=>{if(e.target.closest('.close'))return close();let b=e.target.closest('[data-open]'),r=e.target.closest('[data-result]');if(r)return openTask(r.dataset.result);if(!b)return;if(b.dataset.open==='mode'){close();return switchView()}panel(b.dataset.open)};
 if(s==='검색'){const results=()=>{let q=$('#search').value.trim().toLocaleLowerCase();let hits=data.tasks.filter(t=>calendarTaskVisible(t)&&(t.title+' '+t.note+' '+(t.category||'')).toLocaleLowerCase().includes(q));$('#results').innerHTML=hits.map(t=>'<button class="setting" data-result="'+t.id+'">'+esc(t.title)+'<small>'+esc(t.day==='later'?'NONDATE':t.day)+'</small></button>').join('')||'<p>검색 결과가 없습니다.</p>'};$('#search').oninput=results;results();$('#search').focus()}
};
let holdTimer,heldId,suppressUntil=0;
board.addEventListener('touchstart',e=>{let row=e.target.closest('.task,.work-card');if(!row||e.target.closest('.check'))return;clearTimeout(holdTimer);holdTimer=setTimeout(()=>{heldId=row.dataset.id;row.classList.add('held');navigator.vibrate?.(15)},380)},{passive:true});
board.addEventListener('touchmove',e=>{let p=e.touches[0];if(!heldId){if(touch&&Math.hypot(p.clientX-touch.clientX,p.clientY-touch.clientY)>8)clearTimeout(holdTimer);return}e.preventDefault();$('.over')?.classList.remove('over');const hit=document.elementFromPoint(p.clientX,p.clientY);hit?.closest('[data-day],[data-section],[data-quadrant]')?.classList.add('over');const sc=board.querySelector('.kanban-board');if(sc){const box=sc.getBoundingClientRect();if(p.clientX<box.left+36)sc.scrollLeft-=25;else if(p.clientX>box.right-36)sc.scrollLeft+=25}},{passive:false});
board.addEventListener('touchend',e=>{clearTimeout(holdTimer);if(!heldId)return;let p=e.changedTouches[0],k=document.elementFromPoint(p.clientX,p.clientY)?.closest('[data-day]')?.dataset.day;const group=workspaceView&&document.elementFromPoint(p.clientX,p.clientY)?.closest('[data-section],[data-quadrant]');if(group)Object.assign(byId(heldId),assignment(group));if(k&&!(byId(heldId).device&&k==='later'))byId(heldId).day=k;heldId=touch=null;suppressUntil=Date.now()+400;save();render()},{capture:true});
board.addEventListener('touchcancel',()=>{clearTimeout(holdTimer);heldId=null;render()});
board.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
if(location.protocol!=='file:'&&'serviceWorker' in navigator)fetch('./sw.js',{method:'HEAD',cache:'no-store'}).then(r=>{if(r.ok)return navigator.serviceWorker.register('./sw.js')}).catch(()=>{});
const guidePages=[
 ['색상 태그','작업마다 색상을 지정해 한눈에 구분하세요.','#f6edcd'],
 ['알림','시간을 지정한 작업은 앱을 열어 둔 동안 알림을 받을 수 있습니다.','#d7eafa'],
 ['하위 작업 추가','작업을 작은 단계로 나누고 완료한 항목을 표시하세요.','#f5e9e1'],
 ['아이디어를 일정으로','NONDATE 목록에 적어 둔 작업을 원하는 날짜로 옮기세요.','#d6f4e8']
];
function guide(i=0){const [title,desc,bg]=guidePages[i];screen='guide';layer.hidden=false;layer.innerHTML='<aside role="dialog" class="panel guide" style="background:'+bg+'"><button class="close">×</button><div class="phone"><b>'+title+'</b><div aria-hidden="true"><p></p><p></p><p></p></div><div class="phonebar">'+['list','repeat','color','bell','more'].map(icon).join('')+'</div></div><div class="dots">'+guidePages.map((_,j)=>'<button aria-label="'+(j+1)+'번째 기능" data-slide="'+j+'">'+(j===i?'●':'•')+'</button>').join('')+'</div><h2>'+title+'</h2><p>'+desc+'</p><button class="primary" data-next>다음 기능　›</button></aside>';let p=$('.guide'),x;p.ontouchstart=e=>x=e.touches[0].clientX;p.ontouchend=e=>{let d=e.changedTouches[0].clientX-x;if(Math.abs(d)>40)changeScreen(layer,()=>guide((i+(d<0?1:3))%4))};p.onclick=e=>{let b=e.target.closest('button');if(!b)return;if(b.matches('.close'))return close();changeScreen(layer,()=>guide(b.dataset.slide!=null?+b.dataset.slide:(i+1)%4))}}


function subRows(items, prefix = [], depth = 0) {
  return items.map((item, i) => {
    const path = [...prefix, i].join('.');
    return '<div class="sub" style="--depth:'+Math.min(depth,8)+'"><label class="subcheck"><input type="checkbox" aria-label="하위 작업 완료" data-subdone="'+path+'" '+(item.done?'checked':'')+'><span></span></label><input data-sub="'+path+'" placeholder="하위 작업" aria-label="하위 작업 이름" value="'+esc(item.title)+'"><button data-child="'+path+'" aria-label="이 항목에 하위 작업 추가" title="이 항목에 하위 작업 추가">'+glyph('child')+' 하위 추가</button><button type="button" class="sub-delete" data-remove-sub="'+path+'" aria-label="하위 작업 삭제" title="하위 작업 삭제"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 10v7m4-7v7"/></svg></button></div>'+subRows(item.subs||[], [...prefix,i], depth+1);
  }).join('');
}
function subAt(t, path) {
  return path.split('.').reduce((parent,i)=>parent.subs[Number(i)],t);
}
function appendSub(t, path, child=false) {
  if(menu){menu='';editor()}
  const parts=path==null?[]:path.split('.');
  const parentPath=child?parts:parts.slice(0,-1);
  const parent=parentPath.length?subAt(t,parentPath.join('.')):t;
  const items=parent.subs ||= [];
  const index=child||!parts.length?items.length:Number(parts.at(-1))+1;
  items.splice(index,0,{title:'',done:false,subs:[]});
  save();
  $('.subtree').innerHTML=subRows(t.subs);
  $('[data-sub="'+[...parentPath,index].join('.')+'"]').focus();
}
function handleSubKey(event, t) {
  const input=event.target;
  if(!input.matches('input[data-sub]')||event.isComposing||event.keyCode===229)return;
  if(event.key==='Enter'){
    event.preventDefault();
    appendSub(t,input.dataset.sub,event.shiftKey);
  }else if(event.key==='Backspace'&&!input.value.trim()){
    event.preventDefault();
    if(!event.repeat)removeSub(t,input.dataset.sub);
  }
}
function removeSub(t,path){
  const tree=$('.subtree');
  const fields=[...tree.querySelectorAll('input[data-sub]')];
  const position=fields.findIndex(input=>input.dataset.sub===path);
  if(position<0)return;
  const parts=path.split('.');
  const index=Number(parts.pop());
  const siblings=parts.length?subAt(t,parts.join('.')).subs:t.subs;
  // Remove just this row, retaining its children at the same position.
  siblings.splice(index,1,...(siblings[index].subs||[]));
  save();
  tree.innerHTML=subRows(t.subs);
  const remaining=tree.querySelectorAll('input[data-sub]');
  const target=remaining[Math.max(0,position-1)];
  if(target){target.focus();target.setSelectionRange(target.value.length,target.value.length)}
  else $('.tools [data-tool="list"]').focus();
}
function resetSubtasks(items){
  return items.map(s=>({...s,done:false,subs:resetSubtasks(s.subs||[])}));
}
function wheelMarkup(t) {
  const values=[['오전','오후'],Array.from({length:12},(_,i)=>String(i+1)),Array.from({length:60},(_,i)=>String(i).padStart(2,'0'))];
  return '<div class="wheelset">'+values.map((vs,col)=>'<div class="wheel" tabindex="0" role="listbox" aria-label="'+['오전 또는 오후','시','분'][col]+'">'+vs.map((v,i)=>'<button tabindex="-1" role="option" data-index="'+i+'">'+v+'</button>').join('')+'</div>').join('')+'</div>'+opts([menu==='time'?'시간 지우기':'알림 끄기','적용하기']);
}
function setupWheels(t) {
  const [h,m]=((menu==='bell'?t.remindTime:'')||t.time||'09:00').split(':').map(Number);
  const indexes=[Number(h>=12),(h+11)%12,m];
  document.querySelectorAll('.wheel').forEach((wheel,i)=>{
    wheel.scrollTop=indexes[i]*36;
    const mark=()=>{let current=Math.round(wheel.scrollTop/36); for(const b of wheel.children)b.setAttribute('aria-selected',String(+b.dataset.index===current))};
    wheel.onscroll=mark;mark();
    wheel.onkeydown=e=>{if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();wheel.scrollBy({top:e.key==='ArrowDown'?36:-36})}};
    wheel.onclick=e=>{const b=e.target.closest('button');if(b){e.stopPropagation();wheel.scrollTo({top:+b.dataset.index*36})}};
  });
}
function selectedReminder(){
  const [period,h,m]=[...document.querySelectorAll('.wheel')].map(w=>Math.round(w.scrollTop/36));
  return [((h+1)%12)+period*12,m].map(n=>String(n).padStart(2,'0')).join(':');
}
function mountCard(markup){
  const old=layer.querySelector('.card');
  if(!old||old.inert){
    layer.innerHTML=markup;
    layer.firstElementChild.dataset.task=editing;
    layer.firstElementChild.dataset.menu=menu;
    return;
  }
  const template=document.createElement('template');
  template.innerHTML=markup;
  const next=template.content.firstElementChild;
  const previousMenu=old.dataset.menu;
  const before=old.querySelector('.popup:not([inert])'),after=next.querySelector('.popup');
  if(before&&!after&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    const ghost=before.cloneNode(true);
    ghost.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    ghost.inert=true;ghost.setAttribute('aria-hidden','true');
    const animation=()=>ghost.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(4px)'}],{duration:100,fill:'forwards'}).finished.then(()=>ghost.remove()).catch(()=>ghost.remove());
    next.append(ghost);requestAnimationFrame(animation);
  }else if(after&&previousMenu===menu)after.style.animation='none';
  if(old.dataset.task===editing){
    const area=old.querySelector('.writing-area'),replacement=next.querySelector('.writing-area');
    const position=area.scrollTop;
    const files=area.querySelector('.attachments'),newFiles=replacement.querySelector('.attachments');
    if(files.innerHTML!==newFiles.innerHTML)files.replaceChildren(...newFiles.childNodes);
    replacement.replaceWith(area);
    requestAnimationFrame(()=>{if(area.isConnected)area.scrollTop=position});
    const oldTools=old.querySelector('.tools'),newTools=next.querySelector('.tools');
    [...oldTools.children].forEach((button,i)=>button.className=newTools.children[i].className);
    newTools.replaceWith(oldTools);
  }
  old.style.background=next.style.background;old.classList.toggle('tinted',next.classList.contains('tinted'));old.dataset.task=editing;old.dataset.menu=menu;
  old.replaceChildren(...next.childNodes);
}

function calendarChoice(c,destination){
  const checked=selectedCalendarIds.has(c.id);
  const detail=[c.account,c.writable?(destination===c.id?'새 일정 저장':''):'읽기 전용'].filter(Boolean).map(esc).join(' · ');
  const dot=/^#[0-9a-f]{6}$/i.test(c.color||'')?'<i aria-hidden="true" style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:7px;background:'+c.color+'"></i>':'';
  return '<button class="setting" role="switch" aria-checked="'+checked+'" data-calendar="'+esc(c.id)+'"><span>'+dot+esc(c.name||'캘린더')+(detail?'<br><small>'+detail+'</small>':'')+'</span><i aria-hidden="true" style="display:block;flex:none" class="switch '+(checked?'on':'')+'"></i></button>';
}
// Selecting and clearing set an explicit state, so a repeated tap never flips the choice back.
function chooseCalendar(id,refresh){
  const on=!selectedCalendarIds.has(id);
  const saved=device.setCalendar?device.setCalendar(id,on):device.toggleCalendar(id);
  if(!saved)return message(on?'캘린더를 선택하지 못했습니다. 권한을 확인한 뒤 다시 시도하세요.':'캘린더 선택을 해제하지 못했습니다.');
  selectedCalendarIds=new Set(JSON.parse(device.calendarSelection()));
  if(on&&!selectedCalendarIds.has(id))return message('캘린더를 선택하지 못했습니다.');
  refresh();render();syncCalendar();
}
function devicePanel(){
  screen='기기 캘린더';layer.hidden=false;
  let content;
  if(!device)content='<p>삼성 캘린더 등 기기의 일정을 연결하려면 Android용 Weekare에서 이 메뉴를 여세요.</p>';
  else if(!device.allowed())content='<p>기기의 캘린더를 선택하려면 일정 읽기 및 쓰기 권한이 필요합니다.</p><button class="primary" data-permission>캘린더 접근 허용</button>';
  else{
    const calendars=JSON.parse(device.calendars());
    selectedCalendarIds=new Set(JSON.parse(device.calendarSelection()));
    const destination=device.current();
    if(calendars===null)content='<p>기기에서 캘린더 목록을 읽지 못했습니다.</p><button class="primary" data-retry>다시 불러오기</button>';
    else {
      const choices=calendars.map(c=>calendarChoice(c,destination));
      const targets=calendars.filter(c=>c.writable&&selectedCalendarIds.has(c.id));
      const saveTo=targets.length&&device.setWriteCalendar?'<b>새 일정 저장 캘린더</b>'+group(...targets.map(c=>'<button class="setting" role="radio" aria-checked="'+(destination===c.id)+'" data-write="'+esc(c.id)+'"><span>'+esc(c.name||'캘린더')+(c.account?'<br><small>'+esc(c.account)+'</small>':'')+'</span><span aria-hidden="true">'+(destination===c.id?'✓':'')+'</span></button>')):'';
      content=(choices.length?group(...choices):'<p>이 기기에 읽을 수 있는 캘린더가 없습니다.</p>')+saveTo+
        '<p class="panelhint">스위치를 눌러 불러올 캘린더를 켜거나 끄세요. 언제든 다시 켤 수 있습니다. 일정 색상은 삼성 캘린더와 함께 맞춰집니다. 새 일정은 ‘새 일정 저장 캘린더’에서 고른 캘린더에 저장됩니다. 반복 일정은 제외됩니다.</p>'+
        (device.canWrite()?'':'<button class="primary" data-permission>캘린더 쓰기 권한 요청</button>');
    }
  }
  layer.innerHTML='<aside class="panel" role="dialog"><div class="panelhead"><button class="back">‹</button><b>기기 캘린더</b><button class="close">×</button></div>'+content+'</aside>';
  $('.panel').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.matches('.back'))return panel(entryFrom['기기 캘린더']||'설정');
    if(b.matches('.close'))return close();
    if(b.hasAttribute('data-permission'))return device.request();
    if(b.hasAttribute('data-retry')){devicePanel();syncCalendar();return;}
    if(b.dataset.calendar!=null)chooseCalendar(b.dataset.calendar,devicePanel);
    if(b.dataset.write!=null){if(!device.setWriteCalendar(b.dataset.write))return message('저장할 캘린더를 바꾸지 못했습니다.');devicePanel()}
  };
}
function googlePanel(){
  screen='Google 캘린더';layer.hidden=false;
  let content;
  if(device){
    if(!device.allowed())content='<p>Google 캘린더는 이 휴대폰에 로그인한 Google 계정을 통해 바로 연결됩니다. 먼저 캘린더 접근을 허용하세요.</p><button class="primary" data-permission>캘린더 접근 허용</button>';
    else{
      const calendars=JSON.parse(device.calendars());
      selectedCalendarIds=new Set(JSON.parse(device.calendarSelection()));
      const destination=device.current();
      const google=(calendars||[]).filter(c=>c.type==='com.google');
      content=google.length?
        '<p class="panelhint">연결할 Google 캘린더의 스위치를 켜세요. 일정은 양방향으로 반영되며 Google 캘린더 앱과 삼성 캘린더에도 함께 표시됩니다.</p>'+group(...google.map(c=>calendarChoice(c,destination)))+
        '<button class="primary" data-google-account>다른 Google 계정 추가</button>':
        '<p>이 휴대폰에 Google 계정이 없습니다. 아래 버튼으로 Google 계정을 추가하면 캘린더가 이 목록에 표시됩니다.</p><button class="primary" data-google-account>Google 계정 추가</button><p class="panelhint">계정을 추가한 뒤 캘린더 동기화가 끝나면 자동으로 목록이 새로 고쳐집니다.</p>';
      if(!device.canWrite())content+='<button class="primary" data-permission>캘린더 쓰기 권한 요청</button>';
    }
  }else{
    content='<p>날짜가 있는 작업을 Google 캘린더로 보냅니다.</p><ol class="steps"><li>아래 버튼을 누르면 Weekare.ics 파일이 저장되고 Google 캘린더 가져오기 화면이 열립니다.</li><li>‘컴퓨터에서 파일 선택’에서 방금 저장한 Weekare.ics를 고릅니다.</li><li>‘가져오기’를 누릅니다.</li></ol><button class="primary" data-google-send>Google 캘린더로 보내기</button>'+
      '<p class="panelhint">휴대폰용 Weekare에서는 Google 계정 캘린더를 직접 연결할 수 있습니다.</p>';
  }
  layer.innerHTML='<aside class="panel" role="dialog"><div class="panelhead"><button class="back">‹</button><b>Google 캘린더</b><button class="close">×</button></div>'+content+'</aside>';
  $('.panel').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.matches('.back'))return panel(entryFrom['Google 캘린더']||'설정');
    if(b.matches('.close'))return close();
    if(b.hasAttribute('data-permission'))return device.request();
    if(b.hasAttribute('data-google-account')){if(device.addGoogleAccount)device.addGoogleAccount();else message('기기 설정 → 계정에서 Google 계정을 추가하세요');return}
    if(b.hasAttribute('data-google-send')){
      download(data.tasks,'ICS');
      setTimeout(()=>window.open('https://calendar.google.com/calendar/u/0/r/settings/export','_blank','noopener'),400);
      return;
    }
    if(b.dataset.calendar!=null)chooseCalendar(b.dataset.calendar,googlePanel);
  };
}
function linkTask(t){
  if(!device?.allowed()||device.current()==='-1'){close();return panel('기기 캘린더')}
  if(t.day==='later'||!t.title.trim())return message('날짜와 작업 이름을 먼저 지정하세요');
  t.pendingCalendar=device.current();save();close();
}
function syncCalendar(){
  if(!device?.allowed()||!selectedCalendarIds.size)return;
  const result=JSON.parse(device.reconcile(editing||''));
  if(result.failed)message('캘린더를 동기화하지 못했습니다. 연결 상태와 권한을 확인하세요.');
  if(!result.changed?.length&&!result.removed?.length)return;
  const removed=new Set(result.removed), existing=new Map(data.tasks.map(t=>[t.id,t]));
  data.tasks=data.tasks.filter(t=>!removed.has(t.id));
  for(const updated of result.changed){
    const t=existing.get(updated.id);
    if(t){Object.assign(t,updated);delete t.pendingCalendar}
    else data.tasks.push(updated);
  }
  window.dispatchEvent(new Event('weekare-saved'));
  if(!$('.inline'))render();
}
function markNew(t){const target=device?.allowed()?device.current():'-1';if(target!=='-1')t.pendingCalendar=target;}
window.addEventListener('calendar-permission',()=>{if(screen==='기기 캘린더')devicePanel();if(screen==='Google 캘린더')googlePanel();syncCalendar()});
window.addEventListener('calendar-change',()=>{if(screen==='Google 캘린더')googlePanel()});
window.addEventListener('calendar-change',syncCalendar);
if(device)setTimeout(syncCalendar,500);

// Lucian UX/UI Prompt #479 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#479
// 색상 선택기: 채도·명도 사각형, 색상 막대, HEX 칸, 견본 네 개. 접힌 줄(summary)과 적용 버튼, 화면 색 추출은 Weekare 것을 그대로 씁니다
const inkSwatches=['#de4646','#f2ad16','#4c73e8','#61636a'];
function colorPicker(value, label) {
  const hex=/^#[0-9a-f]{6}$/i.test(value)?value:'#595bde';
  return '<details class="ink-picker" style="--ink:'+hex+'"><summary><span>'+label+'</span><i></i><b aria-hidden="true">'+glyph('down')+'</b></summary>'+
    '<div class="ink-body u479-c" data-hex="'+hex+'">'+
    '<div class="u479-sv"><span class="u479-h" role="slider" tabindex="0" aria-label="채도와 명도"></span></div>'+
    '<div class="u479-hue"><span class="u479-h" role="slider" tabindex="0" aria-label="색상" aria-valuemin="0" aria-valuemax="360"></span></div>'+
    '<div class="u479-row"><span class="u479-pv" role="img" aria-label="미리보기">Aa</span>'+
    '<label class="u479-hx"><span aria-hidden="true">#</span><input class="ink-hex" type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="HEX 색상 코드"></label>'+
    '<ul class="u479-sws" aria-label="견본">'+inkSwatches.map(c=>'<li><button type="button" class="u479-sw" style="--u479-s:'+c+'" data-hex="'+c.slice(1).toUpperCase()+'" aria-label="'+c+'"></button></li>').join('')+'</ul></div>'+
    '<div class="u479-ft">'+(window.EyeDropper?'<button class="ink-sample" type="button" aria-label="화면에서 색상 추출" title="화면에서 색상 추출"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6 4 4M6 15l9-9 3 3-9 9-5 2zM16 5l2-2a2 2 0 0 1 3 3l-2 2"/></svg></button>':'')+
    '<button type="button" class="ink-apply">적용</button></div></div></details>';
}
function bindColorPicker(root, apply) {
  if(!root)return;
  const body=root.querySelector('.u479-c'), sv=body.querySelector('.u479-sv'), hue=body.querySelector('.u479-hue');
  const hs=sv.querySelector('.u479-h'), hh=hue.querySelector('.u479-h'), pv=body.querySelector('.u479-pv');
  const hxw=body.querySelector('.u479-hx'), hx=hxw.querySelector('input'), sws=[...body.querySelectorAll('.u479-sw')];
  let H=0,S=0,V=0;
  const hsv2rgb=(h,s,v)=>[5,3,1].map(n=>{const k=(n+h/60)%6;return Math.round((v-v*s*Math.max(0,Math.min(k,4-k,1)))*255)});
  function rgb2hsv(r,g,b){r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;if(d)h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return [(h*60+360)%360,mx?d/mx:0,mx]}
  const hex=rgb=>rgb.map(x=>('0'+x.toString(16)).slice(-2)).join('').toUpperCase();
  const lum=rgb=>{const c=rgb.map(x=>{x/=255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)});return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]};
  // 화면에 반영: 손잡이 자리, 사각형의 순수 색상, 미리보기 칩의 글자색(대비가 큰 쪽), HEX 칸, 견본 표시
  function draw(fromInput){
    const rgb=hsv2rgb(H,S,V),h6=hex(rgb);
    root.style.setProperty('--ink','#'+h6);body.style.setProperty('--u479-c','#'+h6);
    sv.style.setProperty('--u479-hc','#'+hex(hsv2rgb(H,1,1)));
    hs.style.setProperty('--u479-x',S.toFixed(4));hs.style.setProperty('--u479-y',(1-V).toFixed(4));
    hh.style.setProperty('--u479-x',(H/360).toFixed(4));hh.style.setProperty('--u479-c','#'+hex(hsv2rgb(H,1,1)));
    const L=lum(rgb);pv.style.setProperty('--u479-fg',(L+0.05)/0.05>1.05/(L+0.05)?'#16151B':'#FFFFFF');
    if(!fromInput)hx.value=h6;
    hs.setAttribute('aria-valuetext','채도 '+Math.round(S*100)+'%, 명도 '+Math.round(V*100)+'%');
    hh.setAttribute('aria-valuenow',String(Math.round(H)));
    sws.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hex===h6)));
  }
  function setHex(h6,fromInput){
    const m=/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(h6);if(!m)return false;
    const s=m[1].length===3?m[1].replace(/./g,'$&$&'):m[1];
    const v=rgb2hsv(parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4,6),16));
    // 회색처럼 색상이 정해지지 않는 색은 색상 손잡이를 그 자리에 둡니다
    if(v[1]>0&&v[2]>0)H=v[0];S=v[1];V=v[2];draw(fromInput);return true;
  }
  // 끌기: 누른 순간에는 손잡이가 그 자리로 출렁이며 가고, 움직이기 시작하면 바로 따라옵니다
  function dragger(area,handle,applyPos){
    let on=false,x0=0,y0=0;
    const at=e=>{const r=area.getBoundingClientRect();applyPos(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height)));draw()};
    area.addEventListener('pointerdown',e=>{if(e.button!==0)return;on=true;x0=e.clientX;y0=e.clientY;handle.classList.add('is-press');try{area.setPointerCapture(e.pointerId)}catch{}at(e);handle.focus({preventScroll:true});e.preventDefault()});
    area.addEventListener('pointermove',e=>{if(!on)return;if(Math.abs(e.clientX-x0)+Math.abs(e.clientY-y0)>3)handle.classList.add('is-drag');at(e)});
    const end=()=>{if(!on)return;on=false;handle.classList.remove('is-press','is-drag')};
    area.addEventListener('pointerup',end);area.addEventListener('pointercancel',end);area.addEventListener('lostpointercapture',end);
  }
  dragger(sv,hs,(x,y)=>{S=x;V=1-y});
  dragger(hue,hh,x=>{H=Math.min(359.9,x*360)});
  function keys(e){
    const k=e.shiftKey?10:1,d={ArrowLeft:[-k,0],ArrowRight:[k,0],ArrowUp:[0,k],ArrowDown:[0,-k]}[e.key];
    if(!d&&e.key!=='Home'&&e.key!=='End')return null;
    e.preventDefault();return d||(e.key==='Home'?[-1000,-1000]:[1000,1000]);
  }
  hs.addEventListener('keydown',e=>{const d=keys(e);if(!d)return;S=Math.max(0,Math.min(1,S+d[0]/100));V=Math.max(0,Math.min(1,V+d[1]/100));draw()});
  hh.addEventListener('keydown',e=>{const d=keys(e);if(!d)return;H=Math.max(0,Math.min(359,H+d[0]+d[1]));draw()});
  hx.addEventListener('input',()=>{hxw.classList.remove('is-bad');if(/^#?[0-9a-f]{6}$/i.test(hx.value.trim()))setHex(hx.value.trim(),true)});
  function check(){if(setHex(hx.value.trim(),false))return true;hxw.classList.remove('is-bad');void hxw.offsetWidth;hxw.classList.add('is-bad');draw();return false}
  hx.addEventListener('blur',check);
  sws.forEach(b=>b.addEventListener('click',()=>setHex(b.dataset.hex,false)));
  root.onclick=e=>e.stopPropagation();
  function commit(){if(!check())return;root.open=false;apply('#'+hex(hsv2rgb(H,S,V)).toLowerCase())}
  root.querySelector('.ink-apply').onclick=commit;
  hx.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();commit()}});
  const sample=root.querySelector('.ink-sample');
  if(sample)sample.onclick=async()=>{try{const result=await new EyeDropper().open();if(root.isConnected)setHex(result.sRGBHex,false)}catch(error){if(error.name!=='AbortError')message('화면에서 색상을 가져올 수 없습니다.')}};
  // 접혀 있는 동안에는 크기가 0이라, 처음 펼칠 때 손잡이를 제자리에 놓습니다
  setHex(body.dataset.hex,false);
}


const morePages={
  more:[['파일 추가','attach','chevron'],['이동','move','chevron'],['복사','copy','chevron'],['삭제','delete','trash']],
  attach:[['카메라','camera','camera'],['보관함','gallery','gallery'],['파일 추가','file','file']],
  move:[['다음 날','tomorrow','arrow'],['다음 주','week','week'],['날짜 선택','date','chevron'],['NONDATE로 이동','later','down']],
  copy:[['같은 날짜','same','copy'],['다음 날','tomorrow','arrow'],['다음 주','week','week'],['날짜 선택','date','chevron'],['NONDATE로 복사','later','down']]
};
const actionPaths={
 chevron:'<path d="m9 5 7 7-7 7"/>', arrow:'<path d="M3 12h17m-6-6 6 6-6 6"/>',
 week:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v5m10-5v5M4 9h16m-12 6h8m-3-3 3 3-3 3"/>',
 down:'<path d="M12 3v16m-7-6 7 7 7-7" stroke-dasharray="1 3"/>',
 copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H3v13h2"/>',
 gallery:'<rect x="5" y="3" width="16" height="16" rx="3"/><path d="m7 15 4-4 3 3 2-2 3 4M2 8v13h14"/><circle cx="10" cy="8" r="1"/>',
 file:'<path d="M5 2h9l5 5v15H5zM14 2v6h5"/>',camera:'<path d="m8 5 2-3h4l2 3h4v15H3V5z"/><circle cx="12" cy="12" r="4"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15"/>'
};
let actionDate=null;
function moreMarkup(t){
 const actions=[...morePages[menu]];
 if(menu==='move'&&window.DeviceCalendar&&t.day!=='later')actions.push(['기기 캘린더에 연결','link','week']);
 return '<div class="popup action-pop" role="group" aria-label="작업 옵션">'+actions.map(([label,action,glyph])=>
 '<button type="button" class="action-line '+(action==='delete'?'danger':'')+'" data-action-item="'+action+'">'+label+'<svg viewBox="0 0 24 24" aria-hidden="true">'+actionPaths[glyph]+'</svg></button>').join('')+'</div>';
}
function applyDestination(t,day,operation){
 if(operation==='move'&&day==='later'&&t.device){message('기기 캘린더 일정에는 날짜가 필요합니다');return false}
 if(operation==='copy'){
   const copy={...structuredClone(t),id:id(),day};
   delete copy.origin;delete copy.device;delete copy.pendingCalendar;delete copy.alerted;
   markNew(copy);data.tasks.push(copy);
   try{save()}catch{data.tasks.pop();message('저장 공간이 부족해 복사할 수 없습니다');return false}
   editing=copy.id;
 }else{t.day=day;save()}
 menu='';actionDate=null;editor();return true;
}
async function chooseAction(t,action){
 if(menu==='more'){
   if(action==='delete'){
     if(t.device){
       const {calendar,id:eventId}=t.device;
       const connected=device?.allowed() && selectedCalendarIds.has(String(calendar));
       if(connected && !await luxConfirm('기기 캘린더에서도 삭제할까요?'))return;
       if(!connected || !device.remove(String(calendar),String(eventId))){
         if(!await luxConfirm('Weekare에서만 삭제할까요?'))return;
         if(device && !device.hideEvent(String(calendar),String(eventId)))return message('삭제 내용을 저장하지 못했습니다. 다시 시도해 주세요.');
       }
     }else if(!await luxConfirm('삭제할까요?',t.title.trim()||'제목 없는 작업'))return;
     data.tasks=data.tasks.filter(x=>x!==t);close();return;
   }
   menu=action;editor();return;
 }
 if(menu==='attach')return pickAttachment(t,action);
 if(action==='link')return linkTask(t);
 if(action==='date'){actionDate=menu;menu='cal';draft=t.day==='later'?today:t.day;picker=date(draft);editor();return}
 const day=action==='later'?'later':action==='same'?t.day:key(add(date(t.day==='later'?today:t.day),action==='week'?7:1));
 applyDestination(t,day,menu);
}
function flagIcon(level){
 const colors=['#de4646','#f2ad16','#4c73e8','#61636a'];
 return '<svg class="priority-icon" viewBox="0 0 24 24" aria-hidden="true" style="color:'+colors[level]+'"><path d="M5 3v18m0-17h14l-3 5 3 5H5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="'+(level===3?'none':'currentColor')+'"/></svg>';
}
function priorityIndex(t){return [0,1,2,3].includes(t.quadrant)?t.quadrant:3}
function priorityLabel(n){return ['높음','중간','낮음','없음'][n]}
function priorityButton(n){
 return '<button type="button" class="priority-button" title="우선순위 선택" aria-label="우선순위 '+priorityLabel(n)+'">'+flagIcon(n)+'</button>';
}
function fileFormat(f){
 const ext=f.name.toLowerCase().split('.').pop();
 const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',avif:'image/avif',bmp:'image/bmp',pdf:'application/pdf',txt:'text/plain',md:'text/plain',csv:'text/plain',json:'text/plain',log:'text/plain',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',ogg:'audio/ogg'};
 return Object.values(types).includes(f.type)?f.type:(Object.hasOwn(types,ext)?types[ext]:'application/octet-stream');
}
function fileText(content,limit){
 const encoded=limit?content.slice(0,limit):content;
 return new TextDecoder().decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
}
function attachmentRows(t){
 return (t.files||[]).map((f,i)=>{
   const type=fileFormat(f),ext=f.name.includes('.')?f.name.split('.').pop().slice(0,8).toUpperCase():'파일';
   let thumb='<span class="file-badge">'+esc(ext)+'</span>';
   if(type.startsWith('image/'))thumb='<img class="file-thumb" alt="" src="data:'+type+';base64,'+esc(f.content)+'">';
   const sample=type==='text/plain'?fileText(f.content,256).trim():'';
   return '<div class="attachment"><button class="file-card" data-open-file="'+i+'" title="파일 열기">'+thumb+'<span><b>'+esc(f.name)+'</b><small>'+esc(sample||ext+' · '+Math.ceil(f.content.length*.75/1024)+' KB')+'</small></span></button><button data-detach="'+i+'" aria-label="첨부 제거">×</button></div>';
 }).join('');
}
function openAttachment(file){
 const dialog=document.createElement('dialog');dialog.className='file-dialog';
 dialog.innerHTML='<header><b></b><button type="button" aria-label="닫기">×</button></header><div class="file-content"></div><footer><button data-save>파일 저장</button></footer>';
 dialog.querySelector('b').textContent=file.name;
 const body=dialog.querySelector('.file-content'),type=fileFormat(file);
 const bytes=Uint8Array.from(atob(file.content),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type}));
 let el;
 if(type.startsWith('image/')){el=new Image();el.alt=file.name;el.src=url}
 else if(type.startsWith('audio/')||type.startsWith('video/')){el=document.createElement(type.split('/')[0]);el.controls=true;el.src=url}
 else if(type==='text/plain'){el=document.createElement('pre');el.textContent=new TextDecoder().decode(bytes)}
 else if(type==='application/pdf'&&!window.DeviceCalendar){el=document.createElement('iframe');el.title=file.name;el.src=url}
 else if(window.DeviceCalendar?.openAttachment){URL.revokeObjectURL(url);DeviceCalendar.openAttachment(file.name,file.content);return}
 else if(/\.(docx|xlsx|pptx)$/i.test(file.name)){
   el=document.createElement('pre');el.textContent='문서를 여는 중…';
   officeText(bytes,file.name.split('.').pop().toLowerCase()).then(text=>el.textContent=text||'표시할 텍스트가 없습니다.').catch(()=>el.textContent='본문을 표시할 수 없습니다. 파일을 저장해 문서 앱에서 열어 주세요.');
 }
 else{el=document.createElement('p');el.textContent='이 형식은 파일을 저장한 뒤 기기의 앱에서 열 수 있습니다.'}
 body.append(el);dialog.querySelector('[data-save]').onclick=()=>downloadAttachment(file);
 dialog.querySelector('[aria-label="닫기"]').onclick=()=>dialog.close();
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 dialog.onclose=()=>{dialog.remove();URL.revokeObjectURL(url)};
 document.body.append(dialog);dialog.showModal();
}
function pickAttachment(t,source){
 const input=document.createElement('input');input.type='file';
 if(source!=='file')input.accept='image/*';
 if(source==='camera')input.setAttribute('capture','environment');
 input.onchange=async()=>{
   const file=input.files?.[0];if(!file||!byId(t.id))return;
   try{
     let blob=file;
     if(file.size>1024*1024&&source!=='file'&&file.type.startsWith('image/')){
       const bitmap=await createImageBitmap(file);const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
       const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
       canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
       blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.83));if(!blob)throw Error();
     }
     if(blob.size>2*1024*1024)throw Error('2 MB 이하의 파일을 선택하세요.');
     const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob)});
     if(!byId(t.id))return;
     const entry={name:blob===file?file.name:file.name.replace(/\.[^.]+$/,'')+'.jpg',type:blob.type,content:encoded};
     t.files ||= [];t.files.push(entry);
     try{if(new Blob([JSON.stringify(data)]).size>3*1024*1024)throw Error();save()}catch{t.files.pop();throw Error('첨부를 저장할 공간이 부족합니다.')}
     if(editing===t.id){menu='';editor()}
   }catch(e){message(e.message||'파일을 첨부할 수 없습니다.')}
 };
 input.click();
}
function downloadAttachment(file){
 if(window.DeviceCalendar?.saveAttachment){DeviceCalendar.saveAttachment(file.name,file.content);return}
 const bytes=Uint8Array.from(atob(file.content),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes]));
 const a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function sizeMemo(){
 const memo=$('.memo');if(!memo||CSS.supports('field-sizing','content'))return;
 memo.style.height='0px';memo.style.height=memo.scrollHeight+'px';
}

window.addEventListener('resize',sizeMemo);
async function officeText(bytes,ext){
 // Office Open XML files store their text in ZIP members. Read only the XML
 // needed for the viewer; never execute linked resources or embedded objects.
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),decoder=new TextDecoder();
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 let end=bytes.length-22;
 while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--;
 if(end<0||u32(end)!==0x06054b50)throw Error();
 const entries=new Map();let pos=u32(end+16),budget=8*1024*1024;
 for(let i=0;i<u16(end+10);i++){
   if(u32(pos)!==0x02014b50)throw Error();
   const size=u16(pos+28),name=decoder.decode(bytes.subarray(pos+46,pos+46+size));
   entries.set(name,{offset:u32(pos+42),method:u16(pos+10),len:u32(pos+20)});
   pos+=46+size+u16(pos+30)+u16(pos+32);
 }
 async function xml(name){
   const e=entries.get(name);if(!e||u32(e.offset)!==0x04034b50)throw Error();
   const start=e.offset+30+u16(e.offset+26)+u16(e.offset+28);
   let stream=new Blob([bytes.subarray(start,start+e.len)]).stream();
   if(e.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));else if(e.method!==0)throw Error();
   const reader=stream.getReader(),parts=[];
   while(true){const {done,value}=await reader.read();if(done)break;budget-=value.length;if(budget<0){await reader.cancel();throw Error()}parts.push(value)}
   const doc=new DOMParser().parseFromString(await new Blob(parts).text(),'application/xml');
   if(doc.getElementsByTagName('parsererror').length)throw Error();return doc;
 }
 const nodes=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag));
 const text=n=>nodes(n,'t').map(i=>i.textContent).join('');
 if(ext==='docx')return nodes(await xml('word/document.xml'),'p').map(text).join('\n');
 const slides=ext==='pptx',pattern=slides?/^ppt\/slides\/slide\d+\.xml$/:/^xl\/worksheets\/sheet\d+\.xml$/;
 const members=[...entries.keys()].filter(n=>pattern.test(n)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 if(!members.length)throw Error();
 const strings=!slides&&entries.has('xl/sharedStrings.xml')?nodes(await xml('xl/sharedStrings.xml'),'si').map(text):[];
 const out=[];
 for(const [i,name] of members.entries()){
   const doc=await xml(name);
   const lines=slides?nodes(doc,'p').map(text):nodes(doc,'row').map(row=>nodes(row,'c').map(cell=>{
     const v=nodes(cell,'v')[0]?.textContent||'';
     return cell.getAttribute('t')==='s'?(strings[Number(v)]||''):v||text(cell);
   }).join('\t'));
   out.push((slides?'슬라이드 ':'시트 ')+(i+1)+'\n\n'+lines.join('\n'));
 }
 return out.join('\n\n');
}
// Quick ball (Android): tasks typed in the floating quick-add card arrive here and are added like any new task.
window.weekareQuickAdd=items=>{let open=null;for(const f of items){if(byId(f.id)){if(f.open)open=f.id;continue}const t=task(String(f.title||''),f.day||'later');t.id=f.id;t.note=f.note||'';t.time=f.time||'';if(f.category)t.category=f.category;if([0,1,2].includes(f.quadrant))t.quadrant=f.quadrant;if(f.repeat&&f.repeat!=='절대'){t.repeat=f.repeat;t.anchorDay=t.day==='later'?null:date(t.day).getDate();t.repeatEnd={mode:'forever'}}markNew(t);applyRules(t);if(f.color)t.color=f.color;if(f.reminder){t.reminder=true;if(f.remindTime)t.remindTime=f.remindTime}if(Array.isArray(f.files)&&f.files.length)t.files=f.files.slice();data.tasks.push(t);if(t.files&&new Blob([JSON.stringify(data)]).size>3*1024*1024){delete t.files;message('첨부를 저장할 공간이 부족합니다.')}if(f.open)open=t.id}save();render();if(open)openTask(open);return true};
