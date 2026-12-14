/* Weekare 생기 패치: 주간 보드에서 체크해 완료되면 그 줄에 짧은 반응을 줍니다. 기존 동작은 바꾸지 않습니다. */
(function(){
  var board=document.getElementById('board');
  if(!board)return;
  board.addEventListener('click',function(e){
    var check=e.target&&e.target.closest?e.target.closest('.task .check'):null;
    if(!check)return;
    var row=check.closest('[data-id]');
    if(!row)return;
    var id=row.getAttribute('data-id');
    // 원래 클릭 처리(완료 전환과 다시 그리기)가 끝난 뒤에 새 줄을 찾습니다.
    setTimeout(function(){
      try{
        var sel='.task[data-id="'+(window.CSS&&CSS.escape?CSS.escape(id):id)+'"]';
        var el=board.querySelector(sel);
        if(!el||!el.classList.contains('done'))return;
        el.classList.add('just-done');
        if(navigator.vibrate)try{navigator.vibrate(8)}catch(_){}
        setTimeout(function(){el.classList.remove('just-done')},650);
      }catch(_){}
    },0);
  },true);
})();
