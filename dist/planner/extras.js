'use strict';
// Look settings, focus timer, habits and their statistics.
// Look settings and the running timer stay on this device; habits, focus records and timer lengths sync with the planner.

/* ---------- Shared helpers ---------- */
const nowTime=()=>{const d=new Date();return pad2(d.getHours())+':'+pad2(d.getMinutes())};
const weekdayIndex=day=>(date(day).getDay()+6)%7;
const weekdayNames=['월','화','수','목','금','토','일'];
const wkIcons={
  play:'<svg class="wk-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none"/></svg>',
  pause:'<svg class="wk-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5v14M15.5 5v14"/></svg>',
  skip:'<svg class="wk-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 9 7-9 7z"/><path d="M19 5v14"/></svg>',
  reset:'<svg class="wk-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.8-6.3L3.5 8.3"/><path d="M3.5 3.5v4.8h4.8"/></svg>',
  pip:'<svg class="wk-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><rect x="12" y="11" width="7" height="6" rx="1.2" fill="currentColor" stroke="none"/></svg>',
  check:'<svg class="wk-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4 8-9"/></svg>'
};
const popOnce=el=>{if(!el)return;el.classList.remove('wk-pop');void el.offsetWidth;el.classList.add('wk-pop')};
function chime(){
  try{
    const ctx=new (window.AudioContext||window.webkitAudioContext)();
    [0,.32,.64].forEach((at,i)=>{
      const osc=ctx.createOscillator(),gain=ctx.createGain();
      osc.type='sine';osc.frequency.value=[784,988,1175][i];
      gain.gain.setValueAtTime(0.0001,ctx.currentTime+at);
      gain.gain.exponentialRampToValueAtTime(0.18,ctx.currentTime+at+.02);
      gain.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+at+.28);
      osc.connect(gain).connect(ctx.destination);osc.start(ctx.currentTime+at);osc.stop(ctx.currentTime+at+.3);
    });
    setTimeout(()=>ctx.close(),1400);
  }catch{}
}
// A white card in the corner. Stays until the person answers or closes it.
function showAlert(title,text,actions=[]){
  document.querySelector('.soft-alert')?.remove();
  const box=document.createElement('div');
  box.className='soft-alert';box.setAttribute('role','alertdialog');box.setAttribute('aria-label',title);
  box.innerHTML='<b>'+esc(title)+'</b><p>'+esc(text)+'</p><div>'+actions.map((a,i)=>'<button type="button" class="'+(i===0?'go':'')+'" data-i="'+i+'">'+esc(a.label)+'</button>').join('')+'<button type="button" data-close>닫기</button></div>';
  box.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    box.classList.add('leaving');setTimeout(()=>box.remove(),200);
    if(b.dataset.i!=null)actions[+b.dataset.i].run();
  };
  document.body.append(box);
  chime();
  if(document.hidden&&window.Notification?.permission==='granted'){try{new Notification(title,{body:text,icon:document.querySelector('link[rel=icon]')?.href})}catch{}}
}
function askNotifications(){
  if(device?.requestNotifications)return device.requestNotifications();
  if(window.Notification?.permission==='default')Notification.requestPermission().catch(()=>{});
}

/* ---------- Look settings panel ---------- */
const accents=[['보라','#4f51d6'],['파랑','#2f6fe4'],['청록','#138a8a'],['초록','#2f9a5c'],['주황','#e0742b'],['분홍','#d2527f'],['먹색','#3a3a40']];
function saveLook(){try{localStorage.setItem(lookKey,JSON.stringify(look))}catch{}applyLook();render()}
function lookPanel(){
  screen='화면 설정';layer.hidden=false;
  const choice=(name,value,label)=>'<button type="button" class="seg-btn" aria-pressed="'+(look[name]===value)+'" data-look="'+name+'" data-value="'+esc(String(value))+'">'+label+'</button>';
  const sample=new Date();
  layer.innerHTML='<aside class="panel look-panel" role="dialog" aria-label="화면 설정"><div class="panelhead"><button class="back" aria-label="이전 화면으로 돌아가기">‹</button><b>화면 설정</b><button class="close" aria-label="닫기">×</button></div>'+
    '<b>테마</b><div class="seg">'+choice('theme','light','라이트')+choice('theme','dark','다크')+choice('theme','system','시스템')+'</div>'+
    '<b>강조 색</b><div class="accent-row">'+accents.map(([n,c])=>'<button type="button" class="accent-dot" aria-label="'+n+'" title="'+n+'" aria-pressed="'+(look.accent===c)+'" data-look="accent" data-value="'+c+'" style="--dot:'+c+'"></button>').join('')+'</div>'+
    '<b>글자 크기</b><div class="seg">'+[[0.9,'작게'],[1,'보통'],[1.12,'크게'],[1.25,'더 크게']].map(([v,l])=>choice('fs',v,l)).join('')+'</div>'+
    '<b>날짜 형식</b><div class="seg">'+[['ko','11월 21일'],['slash','11/21'],['dot','11.21']].map(([v,l])=>choice('dateFmt',v,l)).join('')+'</div>'+
    '<b>시간 형식</b><div class="seg">'+choice('timeFmt','24','15:30')+choice('timeFmt','12','오후 3:30')+'</div>'+
    '<p class="panelhint">미리 보기 · '+esc(longDate(sample)+' '+fmtTime(nowTime()))+'<br>화면 설정은 이 기기에만 적용됩니다.</p></aside>';
  $('.panel').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.matches('.back'))return panel(entryFrom['화면 설정']||'설정');
    if(b.matches('.close'))return close();
    if(b.dataset.look){const k=b.dataset.look;look[k]=k==='fs'?Number(b.dataset.value):b.dataset.value;saveLook();lookPanel()}
  };
}

/* ---------- Focus timer state ---------- */
// The timer lives on this device and keeps running across screens and restarts:
// a countdown stores when it ends, a stopwatch stores when it started.
const timerKey='weekare.timer.v1';
const focusDefaults={focus:25,short:5,long:15,every:4,rest:10};
const focusSettings=()=>({...focusDefaults,...(data.settings.focus||{})});
let timer=(()=>{const base={mode:'pomodoro',phase:'focus',running:false,endAt:0,left:0,elapsed:0,startedAt:0,round:0,task:'',began:'',rev:0};try{return {...base,...JSON.parse(localStorage.getItem(timerKey)||'{}')}}catch{return base}})();
let ticking=null;
function phaseLength(){
  const f=focusSettings();
  if(timer.mode==='break')return f.rest*60000;
  return (timer.phase==='focus'?f.focus:timer.phase==='long'?f.long:f.short)*60000;
}
const counting=()=>timer.mode!=='stopwatch';
const remaining=()=>timer.running?Math.max(0,timer.endAt-Date.now()):(timer.left||phaseLength());
const elapsed=()=>timer.running?timer.elapsed+Date.now()-timer.startedAt:timer.elapsed;
const timerActive=()=>timer.running||timer.left>0||timer.elapsed>0;
const phaseName=()=>timer.mode==='pomodoro'?{focus:'집중',short:'짧은 휴식',long:'긴 휴식'}[timer.phase]:timer.mode==='break'?'휴식':'스톱워치';
function clock(ms){const s=Math.round(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+':'+pad2(m):pad2(m))+':'+pad2(s%60)}
const shownTime=()=>clock(counting()?remaining():elapsed());
function progress(){const total=counting()?phaseLength():3600000,left=counting()?remaining():elapsed();return counting()?1-left/total:(left%3600000)/3600000}
// One place after every change: save, schedule the end alarm, tell Android, repaint.
function timerChanged(full){
  timer.rev=(timer.rev||0)+1;
  try{localStorage.setItem(timerKey,JSON.stringify(timer))}catch{}
  syncAlarms();pushNative();
  if(full)paintFocus();else paintClock();
  paintMini();
}
function pushNative(){
  if(!device?.setTimer)return;
  const f=focusSettings(),t=timer.task&&byId(timer.task);
  try{device.setTimer(JSON.stringify({...timer,active:timerActive(),title:phaseName(),task:t?t.title:'',lengths:{focus:f.focus,short:f.short,long:f.long,every:f.every,rest:f.rest}}))}catch{}
}
// Buttons pressed in the Android notification or floating timer while the app was in the background.
function pullNative(){
  if(!device?.getTimer)return;
  let native;try{native=JSON.parse(device.getTimer()||'null')}catch{native=null}
  if(!native)return;
  for(const entry of native.logs||[]){
    if(entry.minutes>=1){data.focus||=[];data.focus.push({id:id(),day:entry.day||today,start:entry.start||nowTime(),minutes:entry.minutes,kind:entry.kind||'pomodoro',task:entry.task||''})}
  }
  if((native.logs||[]).length){trimFocus();save();device.clearTimerLogs?.()}
  if((native.rev||0)>(timer.rev||0)){
    for(const k of ['mode','phase','running','endAt','left','elapsed','startedAt','round','began','rev'])if(k in native)timer[k]=native[k];
    try{localStorage.setItem(timerKey,JSON.stringify(timer))}catch{}
    if(timer.running)ensureTick();
    paintFocus();paintMini();syncAlarms();
  }
}
function logFocus(minutes,kind){
  checkDayChange();
  if(minutes<1)return;
  data.focus||=[];
  const t=timer.task&&byId(timer.task);
  data.focus.push({id:id(),day:today,start:timer.began||nowTime(),minutes,kind,task:t?t.title:''});
  trimFocus();
  save();
}
function startTimer(){
  if(timer.running)return;
  if(counting()){
    if(!timer.left&&(timer.mode!=='pomodoro'||timer.phase==='focus'))timer.began=nowTime();
    timer.endAt=Date.now()+(timer.left||phaseLength());
  }else{if(!timer.elapsed)timer.began=nowTime();timer.startedAt=Date.now()}
  timer.running=true;ensureTick();timerChanged(true);
  askNotifications();askFloat();
}
// Android: the floating mini timer needs "다른 앱 위에 표시"; ask once, the first time a timer starts.
function askFloat(){
  if(!device?.canFloat||device.canFloat())return;
  try{if(localStorage.getItem('weekare.float.asked'))return;localStorage.setItem('weekare.float.asked','1')}catch{return}
  showAlert('미니 타이머','앱을 나가도 작은 타이머를 화면 위에 띄우려면 ‘다른 앱 위에 표시’를 허용해 주세요. 알림창에서는 허용하지 않아도 보입니다.',[{label:'허용하러 가기',run:()=>device.requestFloat()}]);
}
function pauseTimer(){
  if(!timer.running)return;
  if(counting())timer.left=Math.max(1000,timer.endAt-Date.now());
  else timer.elapsed+=Date.now()-timer.startedAt;
  timer.running=false;timerChanged(true);
}
const toggleTimer=()=>timer.running?pauseTimer():startTimer();
// Resetting keeps the minutes already focused: a stopped stopwatch or a cut-short pomodoro is still recorded.
function resetTimer(){
  if(timer.mode==='stopwatch')logFocus(Math.floor(elapsed()/60000),'stopwatch');
  else if(timer.mode==='pomodoro'&&timer.phase==='focus'&&(timer.running||timer.left))logFocus(Math.floor((phaseLength()-remaining())/60000),'pomodoro');
  Object.assign(timer,{running:false,left:0,elapsed:0,endAt:0,began:''});
  timerChanged(true);
}
function setMode(mode){
  if(mode===timer.mode)return;
  if(timerActive()){if(!confirm('진행 중인 타이머를 멈추고 바꿀까요?'+(timer.mode==='break'?'':' 지금까지 집중한 시간은 기록됩니다.')))return;resetTimer()}
  Object.assign(timer,{mode,phase:'focus'});timerChanged(true);
}
function skipPhase(){
  if(timer.mode==='pomodoro'){
    if(timer.phase==='focus'&&(timer.running||timer.left))logFocus(Math.floor((phaseLength()-remaining())/60000),'pomodoro');
    return nextPhase(false);
  }
  if(timer.mode==='break'){Object.assign(timer,{running:false,left:0,endAt:0});timerChanged(true)}
}
function nextPhase(completed){
  const f=focusSettings();
  if(timer.phase==='focus'){if(completed)timer.round++;timer.phase=timer.round&&timer.round%f.every===0?'long':'short'}
  else timer.phase='focus';
  Object.assign(timer,{running:false,left:0,endAt:0,began:''});timerChanged(true);
}
function finishCountdown(){
  if(timer.mode==='break'){
    Object.assign(timer,{running:false,left:0,endAt:0});timerChanged(true);
    return showAlert('휴식 끝','휴식 타이머가 끝났어요. 다시 시작해 볼까요?',[{label:'집중 시작',run:()=>{setMode('pomodoro');startTimer()}}]);
  }
  const wasFocus=timer.phase==='focus';
  if(wasFocus)logFocus(focusSettings().focus,'pomodoro');
  nextPhase(wasFocus);
  if(wasFocus)showAlert('집중 완료',(timer.phase==='long'?'긴 휴식':'휴식')+' 시간이에요. '+Math.round(phaseLength()/60000)+'분 쉬어 볼까요?',[{label:'휴식 시작',run:startTimer}]);
  else showAlert('휴식 끝','다시 '+focusSettings().focus+'분 집중해 볼까요?',[{label:'집중 시작',run:startTimer}]);
}
function ensureTick(){
  if(ticking)return;
  ticking=setInterval(()=>{
    if(!timer.running){clearInterval(ticking);ticking=null;return}
    // Android may already have finished it from the system alarm; adopt that first so nothing is counted twice.
    if(counting()&&Date.now()>=timer.endAt){pullNative();if(timer.running&&Date.now()>=timer.endAt)finishCountdown();return}
    paintClock();paintMini(true);
  },500);
}
// Digits change in place (no motion), so the numbers never jump; the ring follows smoothly.
function setDigits(el,text){if(el&&el.textContent!==text)el.textContent=text}
// 뽀모도로·휴식은 남은 비율(꽉 찬 링이 줄어듦), 스톱워치는 지난 비율(차오름)
function ringShown(){const p=Math.max(0,Math.min(1,progress()));return counting()?1-p:p}
function paintClock(){
  setDigits(document.getElementById('focus-clock'),shownTime());
  const live=document.getElementById('fr-live');
  if(live){setDigits(live,clockHMS((focusByDay()[today]||0)*60000+liveFocusMs()));const gt=focusGoalText(),bar=document.getElementById('fr-goal-bar');if(bar)bar.style.width=gt.pct+'%';setDigits(document.getElementById('fr-goal-text'),gt.text)}
  const ring=document.getElementById('focus-ring');
  if(ring){const shown=ringShown();ring.style.strokeDasharray='276.46';ring.style.strokeDashoffset=(276.46*(1-shown)).toFixed(2);ring.style.opacity=shown>0?'1':'0'}
}

/* ---------- Focus records: 오늘 누적 시간, 일·주·월·년 기록, 목표 ---------- */
let focusTab='day',focusCursor=today,goalEdit=false;
// 앱을 켜 둔 채 자정이 지나면 '오늘'을 새 날짜로 바꿉니다. 그래야 자정 이후 기록이 전날로 들어가지 않습니다.
function checkDayChange(){
  const k=key(new Date());if(k===today)return false;
  const was=today;today=k;
  if(focusCursor===was)focusCursor=today;
  if(!workspaceView&&!monthly&&key(start)===key(monday(date(was))))start=monday(date(today));
  render();return true;
}
setInterval(checkDayChange,20000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkDayChange()});
const focusGoal=()=>({day:180,month:0,...(data.settings.focusGoal||{})});
// 아직 기록되기 전인 지금 집중 중인 시간도 오늘 합계에 바로 보탭니다.
function liveFocusMs(){
  if(timer.mode==='stopwatch')return elapsed();
  if(timer.mode==='pomodoro'&&timer.phase==='focus'&&(timer.running||timer.left))return Math.max(0,phaseLength()-remaining());
  return 0;
}
// 날짜별 합계(분). 오래되어 접어 둔 합계(focusDays)도 함께 셉니다.
function focusByDay(){
  const m={...(data.focusDays||{})};
  for(const f of data.focus||[])m[f.day]=(m[f.day]||0)+f.minutes;
  return m;
}
// 개별 기록이 너무 많아지면 오래된 것을 날짜별 합계로 접어, 누적 시간은 그대로 남깁니다.
function trimFocus(){
  const list=data.focus||[];if(list.length<=3000)return;
  const cut=list.map(f=>f.day).sort()[list.length-3000];
  data.focusDays||={};
  data.focus=list.filter(f=>{if(f.day<cut){data.focusDays[f.day]=(data.focusDays[f.day]||0)+f.minutes;return false}return true});
}
const clockHMS=ms=>{const t=Math.max(0,Math.floor(ms/1000));return pad2(Math.floor(t/3600))+':'+pad2(Math.floor(t/60)%60)+':'+pad2(t%60)};
function shiftFocusCursor(n){
  const d=date(focusCursor);
  if(focusTab==='day')return key(add(d,n));
  if(focusTab==='week')return key(add(d,7*n));
  if(focusTab==='month')return key(new Date(d.getFullYear(),d.getMonth()+n,1,12));
  return key(new Date(d.getFullYear()+n,0,1,12));
}
function focusGoalText(){
  const g=focusGoal(),done=Math.floor(((focusByDay()[today]||0)*60000+liveFocusMs())/60000);
  if(!g.day)return {pct:0,text:'목표 없음'};
  const pct=Math.min(100,Math.round(done/g.day*100));
  return {pct,text:done>=g.day?'목표 '+minutesText(g.day)+' 달성!':'목표 '+minutesText(g.day)+' · '+pct+'% · '+minutesText(g.day-done)+' 남음'};
}
function focusRecordsHTML(){
  const by=focusByDay(),g=focusGoal(),live=Math.floor(liveFocusMs()/60000);
  const mins=d=>(by[d]||0)+(d===today?live:0);
  const lvl=m=>{if(!m)return 0;const r=m/(g.day||120);return r>=1?4:r>=.66?3:r>=.33?2:1};
  const stat=(label,value)=>'<div><small>'+label+'</small><b>'+value+'</b></div>';
  const bars=items=>'<div class="wk-bars fr-bars" style="grid-template-columns:repeat('+items.length+',1fr)" role="img" aria-label="'+esc(items.map(i=>i.label+' '+minutesText(i.m)).join(', '))+'">'+items.map(i=>{const peak=Math.max(1,...items.map(x=>x.m));return '<div class="'+(i.now?'now':'')+'" title="'+esc(i.label+' · '+minutesText(i.m))+'"><i><span style="--h:'+Math.round(i.m/peak*100)+'%"></span></i><small>'+i.label+'</small></div>'}).join('')+'</div>';
  const cur=date(focusCursor);
  let label,body,next;
  if(focusTab==='day'){
    label=longDate(cur)+(focusCursor===today?' · 오늘':'');next=key(add(cur,1));
    const recs=(data.focus||[]).filter(f=>f.day===focusCursor).sort((x,y)=>(x.start||'').localeCompare(y.start||''));
    const slots=new Array(144).fill(0);
    const mark=(st,m)=>{if(!st)return;const [h,mm]=st.split(':').map(Number);for(let t=h*60+mm,e=t+m;t<e&&t<1440;t++)slots[Math.floor(t/10)]++};
    for(const r of recs)mark(r.start,r.minutes);
    if(focusCursor===today&&live>0)mark(timer.began,live);
    const row=h=>'<div><small>'+h+'</small>'+slots.slice(h*6,h*6+6).map(v=>'<i data-l="'+(v?v>=10?4:v>=6?3:v>=3?2:1:0)+'"></i>').join('')+'</div>';
    const half=from=>'<div class="fr-time">'+Array.from({length:12},(_,i)=>row(from+i)).join('')+'</div>';
    body='<div class="fr-stats">'+stat('총 집중',minutesText(mins(focusCursor)))+stat('집중 횟수',recs.length+'회')+stat('가장 길게',minutesText(Math.max(0,...recs.map(r=>r.minutes))))+'</div>'+
      '<div class="fr-timeline" role="img" aria-label="시간대별 집중 기록, 한 칸은 10분">'+half(0)+half(12)+'</div>'+
      (recs.length?'<ul class="wk-recent fr-list">'+recs.slice().reverse().map(r=>'<li><span>'+esc(fmtTime(r.start)||'시간 없음')+'<small>'+esc(r.task||(r.kind==='stopwatch'?'스톱워치':'뽀모도로'))+'</small></span><b>'+minutesText(r.minutes)+'</b></li>').join('')+'</ul>':'<p class="wk-hint fr-empty">이날은 아직 기록이 없어요.</p>');
  }else if(focusTab==='week'){
    const mon=monday(cur),ds=Array.from({length:7},(_,i)=>key(add(mon,i)));next=key(add(mon,7));
    label=short(mon)+' – '+short(add(mon,6));
    const total=ds.reduce((n,d)=>n+mins(d),0),past=ds.filter(d=>d<=today).length||1;
    body='<div class="fr-stats">'+stat('합계',minutesText(total))+stat('하루 평균',minutesText(Math.round(total/past)))+stat('목표 달성',g.day?ds.filter(d=>mins(d)>=g.day).length+'일':'–')+'</div>'+
      bars(ds.map((d,i)=>({label:weekdayNames[i],m:mins(d),now:d===today})));
  }else if(focusTab==='month'){
    const y=cur.getFullYear(),mo=cur.getMonth(),n=new Date(y,mo+1,0).getDate(),first=new Date(y,mo,1,12);
    label=monthName(first);next=key(new Date(y,mo+1,1,12));
    const ds=Array.from({length:n},(_,i)=>key(new Date(y,mo,i+1,12))),total=ds.reduce((s2,d)=>s2+mins(d),0),past=ds.filter(d=>d<=today).length||1,best=Math.max(0,...ds.map(mins));
    const blanks=(first.getDay()+6)%7;
    body='<div class="fr-stats">'+stat('합계',minutesText(total))+stat('하루 평균',minutesText(Math.round(total/past)))+stat(g.day?'목표 달성':'최고 기록',g.day?ds.filter(d=>mins(d)>=g.day).length+'일':minutesText(best))+'</div>'+
      (g.month?'<div class="fr-goal"><div class="fr-bar"><i style="width:'+Math.min(100,Math.round(total/g.month*100))+'%"></i></div><small>이달 목표 '+minutesText(g.month)+' · '+Math.min(100,Math.round(total/g.month*100))+'%</small></div>':'')+
      '<div class="fr-cal">'+weekdayNames.map(w=>'<span class="fr-dow">'+w+'</span>').join('')+'<span></span>'.repeat(blanks)+
      ds.map((d,i)=>'<button type="button" data-fday="'+d+'" class="'+(d===today?'now':'')+'"'+(d>today?' disabled':'')+' title="'+esc(short(date(d))+' · '+minutesText(mins(d)))+'" aria-label="'+esc(short(date(d))+' '+minutesText(mins(d)))+'"><small>'+(i+1)+'</small><i data-l="'+lvl(mins(d))+'"></i></button>').join('')+'</div>'+
      '<p class="fr-legend"><span>적음</span><i data-l="1"></i><i data-l="2"></i><i data-l="3"></i><i data-l="4"></i><span>'+(g.day?'목표 이상':'많음')+'</span></p>';
  }else{
    const y=cur.getFullYear();label=y+'년';next=key(new Date(y+1,0,1,12));
    const ms=Array.from({length:12},(_,mo)=>{let t=0;const n=new Date(y,mo+1,0).getDate();for(let i=1;i<=n;i++)t+=mins(key(new Date(y,mo,i,12)));return t});
    const total=ms.reduce((a2,b2)=>a2+b2,0),nowMonth=y===date(today).getFullYear()?date(today).getMonth():-1,past=y<date(today).getFullYear()?12:nowMonth+1||1,best=ms.indexOf(Math.max(...ms));
    body='<div class="fr-stats">'+stat('합계',minutesText(total))+stat('월 평균',minutesText(Math.round(total/past)))+stat('가장 많은 달',total?(best+1)+'월':'–')+'</div>'+
      bars(ms.map((m,i)=>({label:(i+1)+'',m,now:i===nowMonth})))+'<p class="fr-unit">월</p>';
  }
  const gt=focusGoalText();
  return '<div class="wk-box fr-today">'+
      '<div class="fr-head"><small>오늘 집중한 시간</small><button type="button" class="fr-link" data-goal="edit" aria-expanded="'+goalEdit+'">'+(goalEdit?'완료':'목표 설정')+'</button></div>'+
      '<b id="fr-live" class="fr-live" role="timer">'+clockHMS((by[today]||0)*60000+liveFocusMs())+'</b>'+
      (g.day?'<div class="fr-goal"><div class="fr-bar"><i id="fr-goal-bar" style="width:'+gt.pct+'%"></i></div><small id="fr-goal-text">'+gt.text+'</small></div>':'<small class="fr-sub">목표를 정하면 오늘 달성률을 보여 드려요.</small>')+
      (goalEdit?'<div class="wk-steps fr-edit">'+
        '<div class="wk-step"><span>하루 목표</span><button type="button" data-goalstep="day" data-by="-1" aria-label="하루 목표 줄이기">−</button><b>'+(g.day?minutesText(g.day):'없음')+'</b><button type="button" data-goalstep="day" data-by="1" aria-label="하루 목표 늘리기">＋</button></div>'+
        '<div class="wk-step"><span>이달 목표</span><button type="button" data-goalstep="month" data-by="-1" aria-label="이달 목표 줄이기">−</button><b>'+(g.month?minutesText(g.month):'없음')+'</b><button type="button" data-goalstep="month" data-by="1" aria-label="이달 목표 늘리기">＋</button></div>'+
      '</div>':'')+
    '</div>'+
    '<div class="wk-box fr-records">'+
      '<div class="seg fr-tabs" role="group" aria-label="기록 기간">'+[['day','일'],['week','주'],['month','월'],['year','년']].map(([k,l])=>'<button type="button" class="seg-btn" data-ftab="'+k+'" aria-pressed="'+(focusTab===k)+'">'+l+'</button>').join('')+'</div>'+
      '<div class="fr-nav"><button type="button" data-fnav="-1" aria-label="이전">‹</button><b>'+esc(label)+'</b><button type="button" data-fnav="1" aria-label="다음"'+(next>today?' disabled':'')+'>›</button></div>'+
      body+
    '</div>';
}

/* ---------- Focus page ---------- */
function focusStats(){
  const list=data.focus||[],sum=day=>list.filter(f=>f.day===day).reduce((n,f)=>n+f.minutes,0);
  const week=Array.from({length:7},(_,i)=>key(add(monday(date(today)),i)));
  return {today:sum(today),week:week.map(d=>({d,m:sum(d)})),recent:list.slice(-5).reverse()};
}
const minutesText=m=>m>=60?Math.floor(m/60)+'시간'+(m%60?' '+m%60+'분':''):m+'분';
// Content fades in when a page or month is first shown, not on every repaint.
function enterClass(viewKey){return board.querySelector('.wk-page')?.dataset.key===viewKey?'':' wk-enter'}
function renderFocus(){
  $('#period').textContent='집중';$('#period').title='';$('#period').disabled=true;board.style.paddingTop='0';
  const f=focusSettings(),s=focusStats(),tasks=data.tasks.filter(t=>t.day===today&&!t.done&&t.title.trim());
  const weekTotal=s.week.reduce((n,w)=>n+w.m,0),peak=Math.max(1,...s.week.map(w=>w.m));
  const stepper=(k,label)=>'<div class="wk-step"><span>'+label+'</span><button type="button" data-step="'+k+'" data-by="-1" aria-label="'+label+' 줄이기">−</button><b>'+f[k]+(k==='every'?'회':'분')+'</b><button type="button" data-step="'+k+'" data-by="1" aria-label="'+label+' 늘리기">＋</button></div>';
  const pip=window.documentPictureInPicture&&!device?'<button type="button" class="wk-corner" data-act="pip" title="작은 창으로 띄우기" aria-label="작은 창으로 띄우기">'+wkIcons.pip+'</button>':'';
  board.innerHTML='<div class="wk-page wk-focus'+enterClass('focus')+'" data-key="focus">'+
    '<section class="wk-col">'+
      '<div class="seg wk-modes" role="group" aria-label="타이머 종류">'+[['pomodoro','뽀모도로'],['stopwatch','스톱워치'],['break','휴식 타이머']].map(([m,l])=>'<button type="button" class="seg-btn" aria-pressed="'+(timer.mode===m)+'" data-mode="'+m+'">'+l+'</button>').join('')+'</div>'+
      '<div class="wk-box wk-hero">'+pip+
        '<small>'+esc(phaseName())+(timer.mode==='pomodoro'?' '+(timer.round%f.every+1)+'/'+f.every:'')+(timer.task&&byId(timer.task)?' · '+esc(byId(timer.task).title):'')+'</small>'+
        '<div class="wk-dial'+(timer.mode!=='stopwatch'&&(timer.mode==='break'||timer.phase!=='focus')?' resting':'')+'"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="trk" cx="50" cy="50" r="44"/><circle id="focus-ring" class="val" cx="50" cy="50" r="44" style="stroke-dasharray:276.46;stroke-dashoffset:'+(276.46*(1-ringShown())).toFixed(2)+';opacity:'+(ringShown()>0?1:0)+'"/></svg><b id="focus-clock" role="timer"></b></div>'+
        '<div class="wk-ctrl"><button type="button" class="ghost" data-act="reset" aria-label="초기화" title="초기화">'+wkIcons.reset+'</button>'+
          '<button type="button" class="main" data-act="toggle" aria-label="'+(timer.running?'일시정지':'시작')+'" title="'+(timer.running?'일시정지':'시작')+'">'+(timer.running?wkIcons.pause:wkIcons.play)+'</button>'+
          '<button type="button" class="ghost" data-act="skip" aria-label="건너뛰기" title="건너뛰기"'+(timer.mode==='stopwatch'?' disabled':'')+'>'+wkIcons.skip+'</button></div>'+
      '</div>'+
      '<div class="wk-box wk-options">'+
        (timer.mode!=='break'?'<label class="wk-task"><span>집중할 작업</span><select id="focus-task"><option value="">선택 안 함</option>'+tasks.map(t=>'<option value="'+esc(t.id)+'" '+(timer.task===t.id?'selected':'')+'>'+esc(t.title)+'</option>').join('')+'</select></label>':'')+
        (timer.mode==='pomodoro'?'<div class="wk-steps">'+stepper('focus','집중')+stepper('short','짧은 휴식')+stepper('long','긴 휴식')+stepper('every','긴 휴식 주기')+'</div>':timer.mode==='break'?'<div class="wk-steps">'+stepper('rest','휴식')+'</div>':'<p class="wk-hint">스톱워치를 멈추고 초기화하면 1분 이상 집중한 시간이 기록됩니다.</p>')+
      '</div>'+
    '</section>'+
    '<section class="wk-col">'+focusRecordsHTML()+
    '</section></div>';
  paintClock();
}
function paintFocus(){if(workspaceView==='focus')renderFocus()}
board.addEventListener('click',e=>{
  if(workspaceView!=='focus')return;
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.mode)return setMode(b.dataset.mode);
  if(b.dataset.act==='pip')return openPip();
  if(b.dataset.ftab){focusTab=b.dataset.ftab;focusCursor=today;return renderFocus()}
  if(b.dataset.fnav){focusCursor=shiftFocusCursor(Number(b.dataset.fnav));if(focusCursor>today)focusCursor=today;return renderFocus()}
  if(b.dataset.fday){focusTab='day';focusCursor=b.dataset.fday;return renderFocus()}
  if(b.dataset.goal==='edit'){goalEdit=!goalEdit;return renderFocus()}
  if(b.dataset.goalstep){
    const k=b.dataset.goalstep,g=focusGoal(),step=k==='day'?30:600,max=k==='day'?960:30000;
    data.settings.focusGoal={...g,[k]:Math.min(max,Math.max(0,g[k]+Number(b.dataset.by)*step))};
    save();return renderFocus();
  }
  if(b.dataset.act){
    ({toggle:toggleTimer,reset:resetTimer,skip:skipPhase})[b.dataset.act]();return;
  }
  if(b.dataset.step){
    const k=b.dataset.step,f=focusSettings(),limits={focus:[5,120],short:[1,30],long:[5,60],every:[2,8],rest:[1,120]}[k];
    const step=k==='every'||f[k]<10?1:5;
    data.settings.focus={...f,[k]:Math.min(limits[1],Math.max(limits[0],f[k]+Number(b.dataset.by)*step))};
    save();timerChanged(true);
  }
});
board.addEventListener('change',e=>{if(e.target.id==='focus-task'){timer.task=e.target.value;timerChanged(true)}});
if(timer.running)ensureTick();

/* ---------- Mini timer (other screens) ---------- */
let miniEl=null;
function miniMarkup(){
  return '<span class="wk-dot'+(timer.running?' live':'')+'"></span><button type="button" class="wk-time" data-mini="open" aria-label="집중 화면 열기">'+esc(shownTime())+'</button>'+
    '<button type="button" data-mini="toggle" aria-label="'+(timer.running?'일시정지':'다시 시작')+'">'+(timer.running?wkIcons.pause:wkIcons.play)+'</button>'+
    (timer.mode!=='stopwatch'?'<button type="button" data-mini="skip" aria-label="건너뛰기">'+wkIcons.skip+'</button>':'')+
    '<button type="button" data-mini="reset" aria-label="초기화">'+wkIcons.reset+'</button>';
}
function paintMini(tickOnly){
  const want=timerActive()&&workspaceView!=='focus';
  if(!want){
    if(miniEl){const el=miniEl;miniEl=null;el.classList.add('leaving');setTimeout(()=>el.remove(),220)}
  }else if(!miniEl){
    miniEl=document.createElement('div');miniEl.className='wk-mini';miniEl.setAttribute('role','group');miniEl.setAttribute('aria-label','집중 타이머');
    miniEl.innerHTML=miniMarkup();document.body.append(miniEl);
  }else if(tickOnly){miniEl.querySelector('.wk-time').textContent=shownTime()}
  else miniEl.innerHTML=miniMarkup();
  paintPip();
}
function miniAction(kind){
  if(kind==='open')return navigate('focus');
  ({toggle:toggleTimer,reset:resetTimer,skip:skipPhase})[kind]();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('.wk-mini [data-mini]');if(!b)return;
  miniAction(b.dataset.mini);
});

// PC: an always-on-top mini window (Document Picture-in-Picture in Edge and Chrome).
let pipWin=null;
async function openPip(){
  if(!window.documentPictureInPicture)return;
  try{
    pipWin=await documentPictureInPicture.requestWindow({width:236,height:58});
    const style=pipWin.document.createElement('style');
    style.textContent=[...document.styleSheets].map(sheet=>{try{return [...sheet.cssRules].map(r=>r.cssText).join('\n')}catch{return ''}}).join('\n')+
      'html,body{margin:0;height:100%;background:var(--wk-bg,#fff)}body{display:grid;place-items:center;font:14px/1.4 Inter,Arial,"Malgun Gothic",sans-serif}.wk-mini{position:static;box-shadow:none;animation:none}';
    pipWin.document.head.append(style);
    pipWin.document.documentElement.dataset.theme=document.documentElement.dataset.theme;
    pipWin.document.body.innerHTML='<div class="wk-mini" role="group" aria-label="집중 타이머"></div>';
    pipWin.document.body.addEventListener('click',e=>{const b=e.target.closest('[data-mini]');if(!b)return;if(b.dataset.mini==='open'){window.focus();navigate('focus');return}miniAction(b.dataset.mini)});
    pipWin.addEventListener('pagehide',()=>{pipWin=null});
    paintPip();
  }catch{message('작은 창을 열 수 없습니다')}
}
function paintPip(){
  const box=pipWin?.document.querySelector('.wk-mini');if(!box)return;
  box.innerHTML=miniMarkup();
}

/* ---------- Habits ---------- */
const habits=()=>(data.habits||=[]);
const scheduled=(h,day)=>!h.days?.length||h.days.includes(weekdayIndex(day));
let habitView='week',habitMonth=today.slice(0,7);
function habitRate(h,days){
  let due=0,done=0;
  for(const k of days){if(k>today||h.created&&k<h.created||!scheduled(h,k))continue;due++;if(h.log?.[k])done++}
  return {due,done,pct:due?Math.round(done/due*100):0};
}
function monthDays(ym){const [y,m]=ym.split('-').map(Number),n=new Date(y,m,0).getDate();return Array.from({length:n},(_,i)=>ym+'-'+pad2(i+1))}
function dayState(h,k){
  if(k>today)return 'f';
  if(h.created&&k<h.created||!scheduled(h,k))return 'n';
  return h.log?.[k]?'o':'x';
}
function ringSvg(pct){
  return '<span class="wk-ring" role="img" aria-label="달성률 '+pct+'%"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="trk" cx="18" cy="18" r="15.5"/><circle class="val" cx="18" cy="18" r="15.5" style="stroke-dasharray:97.39;stroke-dashoffset:'+(97.39*(100-pct)/100).toFixed(2)+'"/></svg><b>'+pct+'%</b></span>';
}
function renderHabits(){
  $('#period').textContent='습관';$('#period').title='';$('#period').disabled=true;board.style.paddingTop='0';
  const list=habits(),viewKey='habits:'+habitView+':'+habitMonth,fresh=enterClass(viewKey);
  const head='<div class="wk-habit-head"><div class="seg" role="group" aria-label="보기">'+[['week','주간'],['month','월간']].map(([v,l])=>'<button type="button" class="seg-btn" aria-pressed="'+(habitView===v)+'" data-hview="'+v+'">'+l+'</button>').join('')+'</div><button type="button" class="wk-add" data-habit-new>＋ 새 습관</button></div>';
  let body;
  if(!list.length)body='<div class="wk-box wk-empty"><b>첫 습관을 만들어 보세요</b><p>매일 체크하고, 정해진 시간에 알림을 받을 수 있어요.</p><button type="button" class="wk-primary" data-habit-new>＋ 새 습관</button></div>';
  else if(habitView==='week'){
    const week=Array.from({length:7},(_,i)=>key(add(monday(date(today)),i)));
    const rate=list.reduce((acc,h)=>{const r=habitRate(h,week);acc.due+=r.due;acc.done+=r.done;return acc},{due:0,done:0});
    body='<div class="wk-box wk-week"><table><thead><tr><th></th>'+week.map((d,i)=>'<th class="'+(d===today?'now':'')+'">'+weekdayNames[i]+'</th>').join('')+'</tr></thead><tbody>'+
      list.map(h=>'<tr><td><button type="button" class="wk-hname" data-habit-edit="'+esc(h.id)+'">'+esc(h.title)+(h.remind?'<small>'+esc(fmtTime(h.remind))+'</small>':'')+'</button></td>'+
        week.map(d=>{const s=dayState(h,d);return '<td><button type="button" class="wk-cell'+(s==='o'?' on':'')+(d===today?' now':'')+'" data-habit="'+esc(h.id)+'" data-hday="'+d+'" aria-label="'+esc(h.title)+' '+weekdayNames[weekdayIndex(d)]+'요일 '+(s==='o'?'완료':'미완료')+'" aria-pressed="'+(s==='o')+'"'+(s==='n'||s==='f'?' disabled':'')+'></button></td>'}).join('')+'</tr>').join('')+
      '</tbody></table><div class="wk-foot"><span>이번 주 <b data-week-rate>'+(rate.due?Math.round(rate.done/rate.due*100):0)+'%</b></span><button type="button" data-hview="month">월간 보기 ›</button></div></div>';
  }else{
    const days=monthDays(habitMonth),[y,m]=habitMonth.split('-').map(Number);
    body='<div class="wk-month-nav"><button type="button" data-hmonth="-1" aria-label="이전 달">‹</button><b>'+y+'년 '+m+'월</b><button type="button" data-hmonth="1" aria-label="다음 달"'+(habitMonth>=today.slice(0,7)?' disabled':'')+'>›</button></div>'+
      '<div class="wk-cards">'+list.map(h=>{const r=habitRate(h,days);return '<article class="wk-box wk-stampcard" data-card="'+esc(h.id)+'"><div class="wk-card-head">'+ringSvg(r.pct)+'<div><button type="button" class="wk-hname" data-habit-edit="'+esc(h.id)+'">'+esc(h.title)+'</button><small><span data-done>'+r.done+'</span>회 · 해야 할 날 '+r.due+'일</small></div></div>'+
        '<div class="wk-stamps">'+days.map((k,i)=>{const s=dayState(h,k);return '<button type="button" class="wk-stamp '+s+'" data-stamp="'+esc(h.id)+'" data-hday="'+k+'" aria-label="'+(i+1)+'일 '+({o:'완료',x:'안 함',n:'쉬는 날',f:'예정'}[s])+'"'+(s==='n'||s==='f'?' disabled':'')+'><span>'+(i+1)+'</span></button>'}).join('')+'</div></article>'}).join('')+'</div>'+
      '<p class="wk-legend"><span><i class="wk-stamp o"></i>한 날</span><span><i class="wk-stamp x"></i>안 한 날</span><span><i class="wk-stamp n">7</i>쉬는 날·예정</span></p>';
  }
  board.innerHTML='<div class="wk-page wk-habits'+fresh+'" data-key="'+viewKey+'">'+head+body+'</div>';
}
// Checking updates the cell in place so its pop animation plays.
function toggleHabit(h,day){
  if(!h||day>today)return;
  h.log||={};
  if(h.log[day])delete h.log[day];else h.log[day]=true;
  save();syncAlarms();
  if(workspaceView!=='habits')return;
  const done=Boolean(h.log[day]);
  for(const el of board.querySelectorAll('[data-hday="'+day+'"]')){
    if(el.dataset.habit!==h.id&&el.dataset.stamp!==h.id)continue;
    if(el.dataset.stamp!=null){el.classList.toggle('o',done);el.classList.toggle('x',!done)}else el.classList.toggle('on',done);
    el.setAttribute('aria-pressed',String(done));popOnce(el);
  }
  const card=board.querySelector('[data-card="'+h.id+'"]');
  if(card){const r=habitRate(h,monthDays(habitMonth));card.querySelector('.wk-ring').outerHTML=ringSvg(r.pct);card.querySelector('[data-done]').textContent=r.done}
  const weekRate=board.querySelector('[data-week-rate]');
  if(weekRate){const week=Array.from({length:7},(_,i)=>key(add(monday(date(today)),i)));const t=habits().reduce((a,x)=>{const r=habitRate(x,week);a.due+=r.due;a.done+=r.done;return a},{due:0,done:0});weekRate.textContent=(t.due?Math.round(t.done/t.due*100):0)+'%'}
}
board.addEventListener('click',e=>{
  if(workspaceView!=='habits')return;
  const b=e.target.closest('button');if(!b||b.disabled)return;
  const find=v=>habits().find(h=>h.id===v);
  if(b.dataset.habit)return toggleHabit(find(b.dataset.habit),b.dataset.hday);
  if(b.dataset.stamp)return toggleHabit(find(b.dataset.stamp),b.dataset.hday);
  if(b.dataset.habitEdit)return habitPanel(b.dataset.habitEdit);
  if(b.hasAttribute('data-habit-new'))return habitPanel();
  if(b.dataset.hview){habitView=b.dataset.hview;return renderHabits()}
  if(b.dataset.hmonth){const [y,m]=habitMonth.split('-').map(Number),d=new Date(y,m-1+Number(b.dataset.hmonth),1);habitMonth=d.getFullYear()+'-'+pad2(d.getMonth()+1);return renderHabits()}
});
function habitPanel(habitId){
  const existing=habitId&&habits().find(h=>h.id===habitId);
  const h=existing?structuredClone(existing):{id:id(),title:'',color:'',days:[],remind:'',log:{},created:today};
  screen='습관 편집';layer.hidden=false;
  async function onClick(e){
    const b=e.target.closest('button');if(!b)return;
    if(b.matches('.close'))return close();
    if(b.hasAttribute('data-every')){h.days=[];paint();return}
    if(b.dataset.wd!=null){const i=+b.dataset.wd;h.days=h.days.includes(i)?h.days.filter(x=>x!==i):[...h.days,i].sort();if(h.days.length===7)h.days=[];paint();return}
    if(b.hasAttribute('data-remind-toggle')){h.remind=h.remind?'':'09:00';if(h.remind)askNotifications();paint();return}
    if(b.hasAttribute('data-delete')){
      if(!await luxConfirm('삭제할까요?',existing.title))return;
      data.habits=habits().filter(x=>x.id!==h.id);save();syncAlarms();close();render();return;
    }
    if(b.hasAttribute('data-save')){
      h.title=h.title.trim();
      if(!h.title){message('습관 이름을 입력하세요');return}
      const i=habits().findIndex(x=>x.id===h.id);
      if(i>=0)data.habits[i]=h;else data.habits.push(h);
      save();syncAlarms();close();render();
    }
  }
  function paint(){
    layer.innerHTML='<aside class="panel habit-panel" role="dialog" aria-label="습관 편집"><div class="panelhead"><span></span><b>'+(existing?'습관 편집':'새 습관')+'</b><button class="close" aria-label="닫기">×</button></div>'+
      '<input class="habit-title" maxlength="40" placeholder="예: 물 한 잔 마시기" aria-label="습관 이름" value="'+esc(h.title)+'">'+
      '<b>반복 요일</b><div class="day-chips"><button type="button" class="chip" aria-pressed="'+!h.days.length+'" data-every>매일</button>'+weekdayNames.map((n,i)=>'<button type="button" class="chip" aria-pressed="'+(h.days.includes(i))+'" data-wd="'+i+'">'+n+'</button>').join('')+'</div>'+
      '<b>알림</b><div class="remind-row"><button type="button" class="setting" data-remind-toggle><span>정해진 시간에 알림</span><i style="display:block" class="switch '+(h.remind?'on':'')+'"></i></button>'+(h.remind?'<input type="time" class="habit-time" value="'+esc(h.remind)+'" aria-label="알림 시간">':'')+'</div>'+
      '<button type="button" class="primary" data-save>저장</button>'+(existing?'<button type="button" class="habit-delete" data-delete>습관 삭제</button>':'')+'</aside>';
    layer.querySelector('.panel').onclick=onClick;
    const title=layer.querySelector('.habit-title');
    title.oninput=()=>{h.title=title.value};
    if(!existing&&!h.title)title.focus();
    const time=layer.querySelector('.habit-time');if(time)time.onchange=()=>{h.remind=time.value||h.remind};
  }
  paint();
}

/* ---------- Reminders ---------- */
// Android hands reminders to the system alarm so they arrive with the app closed. The PC and web apps check while open.
function syncAlarms(){
  if(!device?.setAlarms)return;
  const alarms=[],now=Date.now();
  for(const h of habits()){
    if(!h.remind)continue;
    const [hh,mm]=h.remind.split(':').map(Number);
    for(let i=0;i<7;i++){
      const day=add(date(today),i),k=key(day);
      if(!scheduled(h,k)||i===0&&h.log?.[k])continue;
      const at=new Date(day.getFullYear(),day.getMonth(),day.getDate(),hh,mm).getTime();
      if(at<=now)continue;
      alarms.push({id:'h-'+h.id+'-'+weekdayIndex(k),at,title:h.title,text:'오늘의 습관을 체크할 시간이에요',weekly:true});
    }
  }
  if(timer.running&&counting()){
    const resting=timer.mode==='break'||timer.phase!=='focus';
    alarms.push({id:'timer',at:timer.endAt,title:resting?'휴식 끝':'집중 완료',text:resting?'다시 시작해 볼까요?':'잠시 쉬어 볼까요?',weekly:false,timer:true});
  }
  try{device.setAlarms(JSON.stringify(alarms))}catch{}
}
const alertedKey='weekare.habit.alerted';
setInterval(()=>{
  if(device?.setAlarms)return;
  const time=nowTime();let seen;
  try{seen=JSON.parse(localStorage.getItem(alertedKey)||'{}')}catch{seen={}}
  for(const h of habits()){
    if(!h.remind||h.remind!==time||!scheduled(h,today)||h.log?.[today]||seen[h.id]===today)continue;
    seen[h.id]=today;
    showAlert(h.title,'오늘의 습관을 체크할 시간이에요',[{label:'완료',run:()=>toggleHabit(h,today)}]);
  }
  try{localStorage.setItem(alertedKey,JSON.stringify(seen))}catch{}
},15000);

/* ---------- Month view: the line between months shows only while scrolling ---------- */
let monthScrollTimer=null;
document.addEventListener('scroll',e=>{
  const box=e.target;if(!box.classList?.contains('month'))return;
  box.classList.add('scrolling');clearTimeout(monthScrollTimer);
  monthScrollTimer=setTimeout(()=>box.classList.remove('scrolling'),650);
},true);

/* ---------- Hooks into the existing app ---------- */
$('#create').onclick=()=>workspaceView==='habits'?habitPanel():insert(today);
window.addEventListener('calendar-change',pullNative);
window.addEventListener('weekare-timer',pullNative);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pullNative()});
pullNative();syncAlarms();pushNative();paintMini();
// The mini timer follows view changes.
new MutationObserver(()=>paintMini()).observe(document.body,{attributes:true,attributeFilter:['data-view']});
