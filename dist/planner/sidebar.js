'use strict';

const sideItems = {
  tasks: ['할 일 목록','<rect x="3" y="3" width="18" height="18" rx="4" fill="currentColor" stroke="none"/><path d="m7 12 3 3 7-8" stroke="var(--icon-cut)"/>'],
  month: ['월 캘린더','<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4"/>'],
  week: ['주 캘린더','<path d="m2 5 4 14 6-9 6 9 4-14" stroke-width="4" />'],
  focus: ['집중','<circle cx="12" cy="13.5" r="8"/><path d="M12 9.5v4l2.6 2.2M9.5 2.5h5M19 5.5l1.5 1.5"/>'],
  habits: ['습관','<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20.5 4.5V9H16"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>'],
  matrix: ['아이젠하워 매트릭스','<g fill="currentColor" stroke="none"><rect x="2" y="2" width="9" height="9" rx="3"/><rect x="13" y="2" width="9" height="9" rx="3"/><rect x="2" y="13" width="9" height="9" rx="3"/><rect x="13" y="13" width="9" height="9" rx="3"/></g>'],
  search: ['검색','<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>'],
  settings: ['설정','<path d="m10 2 4 0 1 3 3 .6 2 3.4-2 2v2l2 2-2 3.4-3 .6-1 3h-4l-1-3-3-.6L4 15l2-2v-2L4 9l2-3.4L9 5z" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="3" fill="var(--icon-cut)" stroke="none"/>']
};
const sections = [
  ['Ⅰ','중요하고 급한 일','#e66570'],['Ⅱ','중요하지만 급하지 않은 일','#d99c23'],
  ['Ⅲ','중요하지 않지만 급한 일','#507dda'],['Ⅳ','중요하지도 급하지도 않은 일','#24a994']
];
function sideIcon(key){
  return '<svg aria-hidden="true" viewBox="0 0 24 24">'+sideItems[key][1]+'</svg>';
}
// Menus added in 1.8 join a customized sidebar once, before Search.
if(Array.isArray(data.settings.sideOrder)&&!data.settings.sideAdded18){
  const order=data.settings.sideOrder.filter(k=>k!=='focus'&&k!=='habits'),at=order.includes('search')?order.indexOf('search'):order.length;
  order.splice(at,0,'focus','habits');data.settings.sideOrder=order;data.settings.sideAdded18=true;
}
function visibleItems(){
  const order=data.settings.sideOrder;
  return Array.isArray(order)?[...new Set([...order.filter(k=>Object.hasOwn(sideItems,k)),'settings'])]:Object.keys(sideItems);
}
function drawSidebar(){
  const rail=$('#side-rail'), selected=workspaceView||(monthly?'month':'week');
  document.body.classList.toggle('collections',!!workspaceView);
  document.body.dataset.view=workspaceView||(monthly?'month':'week');
  rail.innerHTML=visibleItems().map(k=>'<button type="button" data-nav="'+k+'" title="'+sideItems[k][0]+'" aria-label="'+sideItems[k][0]+'" '+(selected===k?'aria-current="page"':'')+'>'+sideIcon(k)+'</button>').join('');
}
function navigate(k){
  if(k==='search')return panel('검색');
  if(k==='settings')return panel('설정');
  finishScreenMotion();
  if(k===(workspaceView||(monthly?'month':'week')))return;
  changeScreen(board,()=>{
    workspaceView=['tasks','matrix','focus','habits'].includes(k)?k:'';
    if(!workspaceView&&monthly!==(k==='month'))toggleCalendarView();
    else render();
  });
}
$('#side-rail').onclick=e=>{const b=e.target.closest('[data-nav]');if(b)navigate(b.dataset.nav)};
function sidebarSettings(){
  screen='사이드바';layer.hidden=false;
  layer.innerHTML='<aside class="panel side-editor" role="dialog" aria-label="사이드바 설정"><div class="panelhead"><button class="back" data-go="설정" aria-label="설정으로 돌아가기">‹</button><b>사이드바</b><button class="close" aria-label="닫기">×</button></div><div class="side-rows"></div></aside>';
  const box=$('.side-editor'),rowsBox=box.querySelector('.side-rows');
  function paint(){
    const shown=visibleItems(),hidden=Object.keys(sideItems).filter(k=>!shown.includes(k));
    function row(k,inBar){
      const label=sideItems[k][0];
      return '<div class="side-row" data-key="'+k+'"><button '+(k==='settings'?'disabled ':'')+'class="visibility '+(inBar?'shown':'')+'" aria-label="'+label+(inBar?' 숨기기':' 추가')+'">'+(inBar?'−':'＋')+'</button>'+sideIcon(k)+'<span>'+label+'</span>'+(inBar?'<button class="grip" aria-label="'+label+' 순서 이동" title="길게 눌러 이동 · 키보드는 위아래 방향키"><i></i><i></i><i></i></button>':'')+'</div>';
    }
    rowsBox.innerHTML=(shown.length?group(...shown.map(k=>row(k,true))):'')+(hidden.length?'<small>추가할 메뉴</small>'+group(...hidden.map(k=>row(k,false))):'');
  }
  function storeOrder(order){data.settings.sideOrder=order;save();drawSidebar();paint()}
  box.onclick=e=>{
    if(e.target.closest('.close'))return close();
    const go=e.target.closest('[data-go]');if(go)return panel(go.dataset.go);
    if(e.target.closest('.visibility')){
      const k=e.target.closest('.side-row').dataset.key,order=visibleItems();
      storeOrder(order.includes(k)?order.filter(x=>x!==k):[...order,k]);
    }
  };
  rowsBox.onkeydown=e=>{
    const grip=e.target.closest('.grip');
    if(!grip||!['ArrowDown','ArrowUp'].includes(e.key))return;
    e.preventDefault();const k=grip.parentElement.dataset.key,order=visibleItems(),i=order.indexOf(k),j=i+(e.key==='ArrowDown'?1:-1);
    if(j<0||j>=order.length)return;
    [order[i],order[j]]=[order[j],order[i]];storeOrder(order);rowsBox.querySelector('[data-key="'+k+'"] .grip').focus();
  };
  rowsBox.onpointerdown=e=>{
    const grip=e.target.closest('.grip');if(!grip||e.button!==0)return;
    const row=grip.parentElement;let active=false;
    grip.setPointerCapture(e.pointerId);
    const timer=setTimeout(()=>{active=true;row.classList.add('lifting')},230);
    grip.onpointermove=ev=>{
      if(!active)return;
      const near=[...rowsBox.querySelectorAll('.side-row:has(.grip)')].find(r=>{const bounds=r.getBoundingClientRect();return ev.clientY>=bounds.top&&ev.clientY<bounds.bottom});
      if(!near||near===row)return;
      if(row.compareDocumentPosition(near)&Node.DOCUMENT_POSITION_FOLLOWING)near.after(row);else near.before(row);
      grip.setPointerCapture(ev.pointerId);
    };
    function finish(ev){
      clearTimeout(timer);grip.onpointermove=grip.onpointerup=grip.onpointercancel=null;
      if(grip.hasPointerCapture(ev.pointerId))grip.releasePointerCapture(ev.pointerId);
      if(active&&ev.type==='pointerup')storeOrder([...rowsBox.querySelectorAll('.side-row:has(.grip)')].map(r=>r.dataset.key));else paint();
    }
    grip.onpointerup=grip.onpointercancel=finish;
  };
  paint();
}
function itemCard(t,compact){
  return '<article class="work-card '+(t.done?'finished':'')+'" draggable="true" data-id="'+esc(t.id)+'" tabindex="0" role="button"><button class="check" aria-label="완료 전환">'+(t.done?'✓':'')+'</button><div class="work-text"><strong>'+(priorityIndex(t)<3?flagIcon(priorityIndex(t)):'')+ddayTag(t)+esc(t.title||'메모')+'</strong>'+(!compact&&t.note?'<p>'+esc(t.note)+'</p>':'')+'</div>'+(t.day==='later'?'':'<small>'+esc(short(date(t.day))+(t.time?' '+fmtTime(t.time):''))+'</small>')+'</article>';
}
function renderCollection(){
  if(workspaceView==='focus')return renderFocus();
  if(workspaceView==='habits')return renderHabits();
  const kanban=workspaceView==='tasks';
  const horizontal=$('.kanban-board')?.scrollLeft||0;
  const assigned=t=>[0,1,2,3].includes(t.quadrant)?t.quadrant:3;
  const visible=data.tasks.filter(t=>calendarTaskVisible(t)&&!(t.done&&data.settings.hide));
  // Tasks dated before today: hidden in the matrix, and gathered in their own column in the list.
  const past=t=>t.day!=='later'&&t.day<today;
  function column(label,key,items,index){
    const attribute=kanban?'data-section':'data-quadrant';
    return '<section class="work-column" '+attribute+'="'+esc(key)+'" '+(!kanban?'style="--accent:'+sections[index][2]+'"':'')+'><div class="work-heading">'+(!kanban?'<b>'+sections[index][0]+'</b>':'')+'<strong>'+esc(label)+'</strong>'+(kanban?'<small>'+items.length+'</small>':'')+'<button data-add-item aria-label="'+esc(label)+'에 추가">＋</button></div><div class="work-items">'+items.map(t=>itemCard(t,!kanban)).join('')+(!items.length&&!kanban?'<span class="empty-quadrant">할 일이 없어요</span>':'')+'</div></section>';
  }
  $('#period').textContent=sideItems[workspaceView][0];$('#period').title='';$('#period').disabled=true;
  board.style.paddingTop='0';
  if(kanban){
    const current=visible.filter(t=>!past(t));
    const categories=[...new Set(['',...data.categories,...current.map(t=>t.category||'')])];
    // Unfinished first, then the most recent date first.
    const earlier=visible.filter(past).sort((a,b)=>(a.done-b.done)||b.day.localeCompare(a.day)||(b.time||'').localeCompare(a.time||''));
    const pastColumn=earlier.length?'<section class="work-column past-column" data-past><div class="work-heading"><strong>지난 일정</strong><small>'+earlier.length+'</small></div><div class="work-items">'+earlier.map(t=>itemCard(t,false)).join('')+'</div></section>':'';
    board.innerHTML='<div class="kanban-board">'+categories.map((c,i)=>column(c||'미분류',c,current.filter(t=>(t.category||'')===c),i)).join('')+pastColumn+'<div class="new-section"><button data-new-section>＋ 새로운 섹션</button></div></div>';
    $('.kanban-board').scrollLeft=horizontal;
  }else board.innerHTML='<div class="matrix-board">'+sections.map((s,i)=>column(s[1],i,visible.filter(t=>!past(t)&&assigned(t)===i),i)).join('')+'</div>';
}
function workGroup(el){return el.closest('[data-section],[data-quadrant]')}
function assignment(el){return el.hasAttribute('data-section')?{category:el.dataset.section}:{quadrant:Number(el.dataset.quadrant)}}
board.addEventListener('click',e=>{
  if(!workspaceView)return;
  if(e.target.closest('[data-add-item]'))insert('later',assignment(workGroup(e.target)));
  if(e.target.closest('[data-new-section]')){
    const dialog=document.createElement('dialog');dialog.className='section-dialog';dialog.setAttribute('aria-labelledby','column-title');
    dialog.innerHTML='<form><b id="column-title">새로운 열</b><input maxlength="40" aria-label="열 이름" placeholder="열 이름" autofocus><div><button type="button">취소</button><button type="submit" disabled>확인</button></div></form>';
    const input=dialog.querySelector('input'),confirm=dialog.querySelector('[type=submit]');
    input.oninput=()=>{input.setCustomValidity('');confirm.disabled=!input.value.trim()};
    dialog.querySelector('[type=button]').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=ev=>{
      ev.preventDefault();const name=input.value.trim();if(!name)return;
      if(name==='__new__'||name==='미분류'||data.categories.includes(name)){input.setCustomValidity('다른 열 이름을 입력하세요.');input.reportValidity();return}
      data.categories.push(name);save();dialog.close();renderCollection();
      [...board.querySelectorAll('[data-section]')].find(col=>col.dataset.section===name)?.scrollIntoView({block:'nearest',inline:'nearest'});
    };
    dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
  }
});
board.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.work-card')){e.preventDefault();openTask(e.target.dataset.id)}});
board.addEventListener('dragover',e=>{const target=workGroup(e.target);if(workspaceView&&target&&drag){e.preventDefault();board.querySelector('.drop-here')?.classList.remove('drop-here');target.classList.add('drop-here')}});
board.addEventListener('drop',e=>{
  if(!workspaceView)return;const target=workGroup(e.target),id=e.dataTransfer.getData('text/plain'),t=byId(id);
  if(target&&t){e.preventDefault();Object.assign(t,assignment(target));save();renderCollection()}
});
board.addEventListener('dragend',()=>board.querySelector('.drop-here')?.classList.remove('drop-here'));
drawSidebar();
