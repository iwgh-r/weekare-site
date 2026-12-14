// Lucian UX/UI 요소를 Weekare 앱에 맞춰 옮긴 동작입니다. 다른 스크립트 뒤에 불러옵니다.
(function () {
  var rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Lucian UX/UI Prompt #433 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#433
  // 스위치: 스위치가 든 버튼을 누르는 동안 손잡이가 늘어납니다
  var pressed = null;
  function unpress() { if (pressed) { pressed.classList.remove('lux-press'); pressed = null; } }
  document.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    var b = e.target.closest && e.target.closest('button');
    if (b && b.querySelector('.switch')) { unpress(); pressed = b; b.classList.add('lux-press'); }
  }, true);
  ['pointerup', 'pointercancel', 'blur'].forEach(function (t) { addEventListener(t, unpress, true); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== ' ') return;
    var b = document.activeElement;
    if (b && b.tagName === 'BUTTON' && b.querySelector('.switch')) { unpress(); pressed = b; b.classList.add('lux-press'); }
  }, true);
  document.addEventListener('keyup', function (e) { if (e.key === ' ') unpress(); }, true);

  // Lucian UX/UI Prompt #416 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#416
  // 선택 탭(.seg): 앱이 패널을 새로 그려도 직전 위치에서 새 위치로 손잡이가 미끄러지도록 위치를 기억합니다
  var last = {};
  function segKey(seg) {
    var b = seg.querySelector('.seg-btn');
    if (!b) return '';
    if (b.dataset.look) return 'look:' + b.dataset.look;
    if (b.dataset.mode) return 'mode';
    if (b.dataset.hview) return 'hview';
    return seg.getAttribute('aria-label') || '';
  }
  function place(th, p, dir) {
    // 움직이는 쪽 끝은 빠르게, 반대쪽 끝은 조금 늦게 따라와 늘어났다 줄어듭니다
    th.style.setProperty('--tl', dir > 0 ? '.62s' : '.38s');
    th.style.setProperty('--tr', dir > 0 ? '.38s' : '.62s');
    th.style.setProperty('--l', p.l + 'px');
    th.style.setProperty('--r', p.r + 'px');
  }
  function sync(seg) {
    var btns = Array.prototype.filter.call(seg.children, function (c) { return c.classList.contains('seg-btn'); });
    if (!btns.length) return;
    var i = btns.findIndex(function (b) { return b.getAttribute('aria-pressed') === 'true'; });
    var th = seg.querySelector(':scope>.lux-th'), fresh = !th;
    if (fresh) {
      th = document.createElement('span'); th.className = 'lux-th'; th.setAttribute('aria-hidden', 'true');
      seg.insertBefore(th, seg.firstChild); seg.classList.add('lux-seg');
    }
    th.style.opacity = i < 0 ? '0' : '';
    var W = seg.clientWidth;
    if (i < 0 || !W) return;
    var b = btns[i], p = { l: b.offsetLeft, r: W - b.offsetLeft - b.offsetWidth, i: i, W: W };
    var k = segKey(seg), prev = fresh ? last[k] : seg._lux;
    if (fresh) {
      th.style.transition = 'none';
      place(th, prev && prev.W === W && !rm ? prev : p, 1);
      void th.offsetWidth; th.style.transition = '';
    }
    if (!prev || prev.l !== p.l || prev.r !== p.r) place(th, p, prev && p.i < prev.i ? -1 : 1);
    seg._lux = last[k] = p;
  }
  function syncAll() { document.querySelectorAll('.seg').forEach(sync); }
  new MutationObserver(syncAll).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  addEventListener('resize', syncAll);
  syncAll();

  // Lucian UX/UI Prompt #435 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#435
  // 알림: 앱의 message()를 그대로 쓰되, 나타날 때와 사라질 때 움직임을 더합니다
  var toast = document.getElementById('toast'), hideT = 0;
  if (toast) {
    window.message = function (s) {
      clearTimeout(hideT);
      var showing = toast.textContent !== '' && !toast.classList.contains('lux-out');
      toast.classList.remove('lux-out');
      toast.textContent = s;
      if (!showing && !rm) { toast.classList.add('lux-pre'); void toast.offsetWidth; toast.classList.remove('lux-pre'); }
      hideT = setTimeout(function () {
        toast.classList.add('lux-out');
        hideT = setTimeout(function () { toast.textContent = ''; toast.classList.remove('lux-out'); }, rm ? 0 : 320);
      }, 2400);
    };
  }

  // Lucian UX/UI Prompt #436 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#436
  // 삭제 확인: confirm() 대신 쓰는 창. 아이콘과 한 줄 문장만 보여 주고, 삭제를 고르면 휴지통 움직임이 끝난 뒤 true로 끝납니다
  // luxConfirm(문장, 이름) — 이름이 있으면 문장 앞에 한 줄로 붙고, 길면 말줄임표로 줄어듭니다
  var uidN = 0;
  window.luxConfirm = function (text, name) {
    return new Promise(function (resolve) {
      var uid = 'luxcf' + (++uidN), back = document.activeElement;
      var root = document.createElement('div');
      root.className = 'lux-cf is-pre';
      root.innerHTML =
        '<div class="lux-cf-d" role="alertdialog" aria-modal="true" tabindex="-1" aria-labelledby="' + uid + 't">' +
        '<div class="lux-cf-ic" aria-hidden="true"><svg viewBox="0 0 32 32"><defs><clipPath id="' + uid + 'c"><rect x="-10" y="-30" width="52" height="40.5"/></clipPath></defs>' +
        '<g clip-path="url(#' + uid + 'c)"><g class="doc"><path d="M12.5 -1.5h5l3 3v8h-8z"/><path d="M14.5 3.5h3.5M14.5 6h3.5" stroke-width="1.2"/></g></g>' +
        '<g class="lid"><path d="M5.5 9.5h21"/><path d="M12.5 9V7a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 19.5 7v2"/></g>' +
        '<g class="bd"><path d="M8 10.5l1.3 14.6a2.4 2.4 0 0 0 2.4 2.2h8.6a2.4 2.4 0 0 0 2.4-2.2L24 10.5"/><path d="M13.5 15v7.5M18.5 15v7.5"/></g></svg></div>' +
        '<h3 id="' + uid + 't"><span class="lux-cf-nm"></span><span class="lux-cf-tx"></span></h3>' +
        '<div class="lux-cf-bs"><button type="button" class="lux-cf-no">취소</button><button type="button" class="lux-cf-ok"></button></div></div>';
      var nm = root.querySelector('.lux-cf-nm');
      if (name) nm.textContent = '‘' + name + '’'; else nm.remove();
      root.querySelector('.lux-cf-tx').textContent = text;
      var no = root.querySelector('.lux-cf-no'), ok = root.querySelector('.lux-cf-ok'), d = root.querySelector('.lux-cf-d');
      ok.textContent = '삭제';
      document.body.appendChild(root);
      void root.offsetWidth; root.classList.remove('is-pre');
      no.focus({ preventScroll: true });
      var busy = false;
      function lock() { [ok, no].forEach(function (b) { b.setAttribute('aria-disabled', 'true'); }); }
      function finish(v) {
        root.classList.add('is-gone');
        setTimeout(function () {
          root.remove();
          if (back && back.isConnected) back.focus({ preventScroll: true });
          resolve(v);
        }, rm ? 0 : 320);
      }
      function cancel() { if (busy) return; busy = true; lock(); finish(false); }
      no.addEventListener('click', cancel);
      root.addEventListener('click', function (e) { if (e.target === root) cancel(); });
      ok.addEventListener('click', function () {
        if (busy) return;
        busy = true; lock();
        root.classList.add('is-del');
        setTimeout(function () { finish(true); }, rm ? 0 : 1350);
      });
      root.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); return; }
        // 창 안에서만 Tab이 돕니다
        if (e.key === 'Tab') {
          var a = document.activeElement;
          if (e.shiftKey && (a === no || a === d)) { e.preventDefault(); ok.focus({ preventScroll: true }); }
          else if (!e.shiftKey && a === ok) { e.preventDefault(); no.focus({ preventScroll: true }); }
        }
      });
    });
  };
  // Lucian UX/UI Prompt #459 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#459
  // 집중 타이머 아일랜드: 다른 화면에서 쓰던 미니 타이머 자리를 검은 알약이 맡습니다.
  // 접힌 모양은 링과 남은 시간, 누르면 펼쳐져 일시정지·건너뛰기·초기화 버튼과 큰 시간이 나옵니다. 큰 시간을 누르면 집중 화면으로 갑니다
  if (typeof paintMini === 'function' && typeof timerActive === 'function') {
    document.documentElement.classList.add('lux-island');
    var IC = {
      pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="u459-st" d="M8.5 6v12M15.5 6v12"/></svg>',
      play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="u459-fl" d="M8 5.6v12.8c0 .6.6.9 1.1.6l9.9-6.4c.5-.3.5-.9 0-1.2L9.1 5c-.5-.3-1.1 0-1.1.6Z"/></svg>',
      skip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="u459-fl" d="M3.5 6.6v10.8c0 .6.6.9 1.1.6l7.4-5.2v4.6c0 .6.6.9 1.1.6l7.6-5.4c.4-.3.4-.9 0-1.2L13.1 6c-.5-.3-1.1 0-1.1.6v4.6L4.6 6c-.5-.3-1.1 0-1.1.6Z"/></svg>',
      reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="u459-st" d="M7.5 7.5l9 9M16.5 7.5l-9 9"/></svg>'
    };
    // 모양별 크기: [폭, 높이, 모서리]
    var SIZE = { c: [206, 36, 18], e: [316, 84, 42] };
    var at = null, isl, tap, live, ex = false, lastKey = '';
    function build() {
      at = document.createElement('div');
      at.className = 'u459-at is-pre';
      at.innerHTML =
        '<div class="u459-i" role="group" aria-label="집중 타이머"><button type="button" class="u459-tap" aria-expanded="false"></button>' +
        '<div class="u459-v u459-cp" data-v="c"><svg class="u459-ring" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle class="fg" cx="12" cy="12" r="9"/></svg><small></small><b class="u459-tt" aria-hidden="true"></b></div>' +
        '<div class="u459-v u459-xp" data-v="e"><div class="u459-bs"></div><button type="button" class="u459-tr" data-a="open" aria-label="집중 화면 열기"><small></small><b class="u459-tt"></b></button></div>' +
        '</div><p class="u459-live" role="status"></p>';
      document.body.appendChild(at);
      isl = at.querySelector('.u459-i'); tap = at.querySelector('.u459-tap'); live = at.querySelector('.u459-live');
      isl.style.transition = 'none'; render(); void isl.offsetWidth; isl.style.transition = '';
      void at.offsetWidth; at.classList.remove('is-pre');
      isl.addEventListener('click', function (e) {
        var bt = e.target.closest('.u459-v button');
        if (bt) {
          var a = bt.dataset.a, had = document.activeElement === bt;
          if (a === 'open') { ex = false; render(); navigate('focus'); return; }
          ({ toggle: toggleTimer, skip: skipPhase, reset: resetTimer })[a]();
          if (had && at && at.isConnected) (at.querySelector('[data-a="' + a + '"]') || tap).focus({ preventScroll: true });
          return;
        }
        ex = !ex; render(true);
      });
      isl.addEventListener('pointerdown', function (e) { if (e.button === 0 && !e.target.closest('.u459-v button')) isl.classList.add('is-press'); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { isl.addEventListener(t, function () { isl.classList.remove('is-press'); }); });
      tap.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ex) { e.preventDefault(); e.stopPropagation(); ex = false; render(true); } });
    }
    // 바깥을 누르면 접힙니다
    document.addEventListener('pointerdown', function (e) { if (ex && at && !at.contains(e.target)) { ex = false; render(); } }, true);
    function label() { return phaseName() + ' ' + shownTime() + (timer.running ? '' : ', 멈춤') + (ex ? ', 펼침' : ''); }
    function texts() {
      var t = shownTime();
      at.querySelectorAll('.u459-tt').forEach(function (e) { e.textContent = t; });
      at.querySelectorAll('.u459-v small').forEach(function (e) { e.textContent = phaseName(); });
      at.querySelector('.u459-ring .fg').style.strokeDashoffset = (56.55 * (1 - ringShown())).toFixed(2);
      isl.classList.toggle('is-paused', !timer.running);
      tap.setAttribute('aria-label', label());
    }
    function buttons() {
      // 버튼 모양이 바뀔 때만 다시 그립니다(1초마다 그리면 누르는 중인 버튼이 사라집니다)
      var k = (timer.running ? 'r' : 'p') + (timer.mode === 'stopwatch' ? 's' : '');
      if (k === lastKey) return;
      lastKey = k;
      at.querySelector('.u459-bs').innerHTML =
        '<button type="button" class="u459-cb is-wht" data-a="toggle" aria-label="' + (timer.running ? '일시정지' : '다시 시작') + '">' + (timer.running ? IC.pause : IC.play) + '</button>' +
        (timer.mode !== 'stopwatch' ? '<button type="button" class="u459-cb is-gry" data-a="skip" aria-label="건너뛰기">' + IC.skip + '</button>' : '') +
        '<button type="button" class="u459-cb is-gry" data-a="reset" aria-label="초기화">' + IC.reset + '</button>';
    }
    // 알약 모양: 크기와 모서리가 스프링으로 바뀌고, 지금 모양의 내용만 흐림을 걷어 내며 나타납니다
    function render(announce) {
      var sz = SIZE[ex ? 'e' : 'c'];
      at.querySelectorAll('.u459-v').forEach(function (l) { l.classList.toggle('is-on', l.dataset.v === (ex ? 'e' : 'c')); });
      isl.style.width = sz[0] + 'px'; isl.style.height = sz[1] + 'px'; isl.style.borderRadius = sz[2] + 'px';
      tap.setAttribute('aria-expanded', ex ? 'true' : 'false');
      buttons(); texts();
      if (announce) live.textContent = label();
    }
    function island(tickOnly) {
      var want = timerActive() && workspaceView !== 'focus';
      if (!want) {
        if (at) { var el = at; at = null; ex = false; lastKey = ''; el.classList.add('is-gone'); setTimeout(function () { el.remove(); }, rm ? 0 : 550); }
        return;
      }
      if (!at) build();
      else if (tickOnly) texts();
      else render();
    }
    var basePaintMini = paintMini;
    window.paintMini = function (tickOnly) { basePaintMini(tickOnly); island(tickOnly); };
    island();
  }
})();
