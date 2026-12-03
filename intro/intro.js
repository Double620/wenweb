(() => {
  'use strict';
  const scenes = [...document.querySelectorAll('.scene')];
  const tabs = [...document.querySelectorAll('[data-page]')];
  const advance = document.querySelector('.advance');
  const stage = document.querySelector('#sequence');
  const labels = ['个人介绍', '项目与作品', '联系方式'];
  const homeUrl = new URL('../', location.href);
  homeUrl.search = location.search;
  homeUrl.hash = 'home';
  document.querySelectorAll('.home-link').forEach(link => { link.href = homeUrl.href; });

  // Returning with Back from a project should open the journal as well.
  document.querySelector('.works').addEventListener('click', event => {
    if (event.target.closest('a') && !event.defaultPrevented && event.button === 0 &&
        !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      history.replaceState({leftForProject: true}, '');
    }
  });
  window.addEventListener('pageshow', () => {
    if (history.state?.leftForProject) location.replace(homeUrl.href);
  });

  // Project the photographed facade's top and bottom vertices into the cover crop.
  function alignType() {
    const scene = scenes[0];
    const {width, height} = scene.getBoundingClientRect();
    const scale = Math.max(width / 1920, height / 800);
    const crop = parseFloat(getComputedStyle(scene).getPropertyValue('--crop')) / 100;
    const offsetX = (width - 1920 * scale) * crop;
    const offsetY = (height - 800 * scale) / 2;
    function edgeX(y) {
      return offsetX + 1348 * scale + (355 - 1348) * (y - offsetY) / 800;
    }
    scene.style.setProperty('--edge-top', edgeX(0) + 'px');
    scene.style.setProperty('--edge-bottom', edgeX(height) + 'px');
  }
  alignType();
  new ResizeObserver(alignType).observe(stage);
  let page = 0;
  let requested = 0;
  const frames = scenes.map(scene => scene.querySelector('.still').decode().catch(() => {}));
  async function show(next) {
    if (next < 0 || next >= scenes.length) return;
    requested = next;
    if (page === next) return;
    await frames[next];
    if (requested !== next || page === next) return;
    const focusLeaving = scenes[page].contains(document.activeElement);
    if (focusLeaving) tabs[next].focus({preventScroll:true});
    page = next;
    document.body.dataset.scene = String(page);
    scenes.forEach((scene, i) => {
      scene.inert = i !== page;
      scene.setAttribute('aria-hidden', String(i !== page));
      scene.classList.toggle('active', i === page);
      if (i === page) tabs[i].setAttribute('aria-current', 'step');
      else tabs[i].removeAttribute('aria-current');
    });
    advance.classList.toggle('replay', page === 2);
    advance.firstElementChild.textContent = page === 2 ? '重看片头' : '下一幕';
    document.querySelector('#announcement').textContent = '第 ' + (page + 1) + ' 页，共 3 页。' + labels[page];
  }
  tabs.forEach((tab, i) => tab.addEventListener('click', () => show(i)));
  advance.addEventListener('click', () => show((page + 1) % scenes.length));
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return;
    const directions = {ArrowDown:1, ArrowRight:1, PageDown:1, ArrowUp:-1, ArrowLeft:-1, PageUp:-1};
    if (Object.hasOwn(directions, event.key)) {
      event.preventDefault();
      show(page + directions[event.key]);
    }
  });
  let lastWheel = -Infinity;
  let lastWheelStep = -Infinity;
  let wheelSum = 0;
  let wheelUsed = false;
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheel > 180 || Math.sign(wheelSum) !== Math.sign(event.deltaY)) {
      wheelSum = 0;
      wheelUsed = false;
    }
    lastWheel = now;
    wheelSum += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    if (!wheelUsed && Math.abs(wheelSum) >= 32) {
      wheelUsed = true;
      if (now - lastWheelStep < 550) return;
      lastWheelStep = now;
      show(page + Math.sign(wheelSum));
    }
  }, {passive:false});

  let start = null;
  window.addEventListener('touchstart', e => {
    const t = e.touches[0];
    start = e.touches.length === 1 ? {x:t.clientX, y:t.clientY} : null;
  }, {passive:true});
  window.addEventListener('touchcancel', () => { start = null; });
  window.addEventListener('touchend', e => {
    if (!start) return;
    const t = e.changedTouches[0];
    const dy = start.y - t.clientY;
    const dx = start.x - t.clientX;
    start = null;
    if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx) * 1.2) show(page + Math.sign(dy));
  }, {passive:true});
})();
