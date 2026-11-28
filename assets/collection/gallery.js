(() => {
  const gallery = document.getElementById('home-photos');
  const rail = gallery.querySelector('.portrait-strip');
  const wall = gallery.querySelector('.wallpapers');
  const viewer = document.getElementById('photo-viewer');
  const stage = viewer.querySelector('.photo-stage');
  const resize = viewer.querySelector('.image-size');
  const largeImage = resize.querySelector('img');
  const previous = viewer.querySelector('.previous');
  const next = viewer.querySelector('.next');
  const photos = window.journalPhotos;
  const ordered = [...photos.filter(photo => photo.height > photo.width),
                   ...photos.filter(photo => photo.height <= photo.width)];
  const pathFor = path => new URL(path, new URL('assets/collection/', document.baseURI)).href;
  let current = 0;
  let opener;

  const constrained = navigator.connection?.saveData ||
    /(^|-)2g$/.test(navigator.connection?.effectiveType || '');
  const margin = constrained ? 0 : 320;
  const waiting = new Map();
  let active = 0;

  function sourceSet(value) {
    return value.split(',').map(candidate => {
      const [file, width] = candidate.trim().split(/\s+/);
      return pathFor(file) + ' ' + width;
    }).join(', ');
  }
  function setWidth(image, width) {
    if (width <= 0) return;
    const size = Math.ceil(width) + 'px';
    image.sizes = size;
    const source = image.previousElementSibling;
    if (source?.tagName === 'SOURCE') source.sizes = size;
  }
  const sizeObserver = 'ResizeObserver' in window && new ResizeObserver(entries => {
    for (const entry of entries) setWidth(entry.target.querySelector('img'), entry.contentRect.width);
  });

  function loadPreview(button, photo, visible) {
    const image = button.querySelector('img');
    const fallback = pathFor(photo.thumb || photo.src);
    const picture = image.parentElement;
    return new Promise(resolve => {
      function finish() {
        image.onload = image.onerror = null;
        resolve();
      }
      image.onload = () => image.decode ? image.decode().then(finish, finish) : finish();
      image.onerror = () => {
        if (picture.querySelector('source')) {
          picture.querySelector('source').remove();
        } else if (image.hasAttribute('srcset') && image.currentSrc !== fallback) {
          image.removeAttribute('srcset');
        } else {
          finish();
        }
      };
      image.fetchPriority = visible ? 'auto' : 'low';
      image.loading = 'eager';
      if (photo.avif) {
        const source = document.createElement('source');
        source.type = 'image/avif';
        picture.prepend(source);
        setWidth(image, button.clientWidth);
        source.srcset = sourceSet(photo.avif);
      }
      setWidth(image, button.clientWidth);
      if (photo.webp) image.srcset = sourceSet(photo.webp);
      image.src = fallback;
      if (sizeObserver && (photo.webp || photo.avif)) sizeObserver.observe(button);
    });
  }
  function pumpQueue() {
    while (active < (constrained ? 1 : 2) && waiting.size) {
      let closest, distance = Infinity;
      for (const button of waiting.keys()) {
        const rect = button.getBoundingClientRect();
        const gap = Math.max(0, rect.top - innerHeight, -rect.bottom, rect.left - innerWidth, -rect.right);
        if (rect.width && gap <= margin && gap < distance) {
          closest = button;
          distance = gap;
        }
      }
      if (!closest) break;
      const photo = waiting.get(closest);
      waiting.delete(closest);
      photoObserver?.unobserve(closest);
      active++;
      loadPreview(closest, photo, distance === 0).finally(() => { active--; pumpQueue(); });
    }
  }
  const photoObserver = 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) waiting.set(entry.target, ordered[entry.target.dataset.index]);
          else waiting.delete(entry.target);
        }
        pumpQueue();
      }, {rootMargin: margin + 'px'})
    : null;

  function setZoom(zoomed) {
    resize.setAttribute('aria-pressed', String(zoomed));
    resize.setAttribute('aria-label', zoomed ? '适应屏幕' : '放大图片');
    stage.scrollTo(0, 0);
  }
  function showPhoto(index) {
    current = index;
    const photo = ordered[index];
    setZoom(false);
    resize.style.setProperty('--ratio', photo.width / photo.height);
    resize.style.setProperty('--natural-width', photo.width + 'px');
    largeImage.width = photo.width;
    largeImage.height = photo.height;
    largeImage.alt = photo.alt || '收藏图片';
    largeImage.src = pathFor(photo.src);
    previous.disabled = index === 0;
    next.disabled = index === ordered.length - 1;
  }
  function openPhoto(index, button) {
    opener = button;
    showPhoto(index);
    viewer.showModal();
    viewer.querySelector('.dismiss').focus({preventScroll: true});
  }
  ordered.forEach((photo, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'photo';
    button.style.setProperty('--ratio', photo.width / photo.height);
    // Reserve the correct image area even before the deferred src is assigned.
    button.style.aspectRatio = photo.width + ' / ' + photo.height;
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-label', '查看大图，' + (photo.alt || '收藏图片'));
    const image = document.createElement('img');
    image.width = photo.width;
    image.height = photo.height;
    image.style.aspectRatio = 'auto ' + photo.width + ' / ' + photo.height;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.alt = photo.alt || '';
    const picture = document.createElement('picture');
    image.draggable = false;
    picture.append(image);
    button.append(picture);
    button.dataset.index = index;
    button.addEventListener('click', () => openPhoto(index, button));
    (photo.height > photo.width ? rail : wall).append(button);
    if (photoObserver) {
      photoObserver.observe(button);
    } else {
      loadPreview(button, photo, true);
    }
  });

  // The preview and original may have different pixel dimensions.
  largeImage.addEventListener('load', () => {
    const photo = ordered[current];
    if (!photo || largeImage.currentSrc !== pathFor(photo.src) ||
        !largeImage.naturalWidth || !largeImage.naturalHeight) return;
    const w = largeImage.naturalWidth, h = largeImage.naturalHeight;
    largeImage.width = w;
    largeImage.height = h;
    resize.style.setProperty('--ratio', w / h);
    resize.style.setProperty('--natural-width', w + 'px');
  });

  resize.addEventListener('click', () => setZoom(resize.getAttribute('aria-pressed') !== 'true'));
  previous.addEventListener('click', () => showPhoto(current - 1));
  next.addEventListener('click', () => showPhoto(current + 1));
  viewer.querySelector('.dismiss').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target === stage || event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowLeft' && !previous.disabled) {
      event.preventDefault();
      showPhoto(current - 1);
    }
    if (event.key === 'ArrowRight' && !next.disabled) {
      event.preventDefault();
      showPhoto(current + 1);
    }
  });
  viewer.addEventListener('close', () => {
    largeImage.removeAttribute('src');
    if (!gallery.hidden) opener?.focus({preventScroll: true});
  });
  window.addEventListener('hashchange', () => {
    if (gallery.hidden && viewer.open) viewer.close();
  });

  // Pixel-based horizontal trackpad gestures and touch use native scrolling.
  // Vertical wheel steps are accumulated into a single, interruptible animation.
  let frame = 0;
  let target = 0;
  let lastTime = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function stopMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function advance(time) {
    const gap = target - rail.scrollLeft;
    const elapsed = Math.min(time - lastTime, 64);
    lastTime = time;
    if (Math.abs(gap) < 1) {
      rail.scrollLeft = target;
      frame = 0;
      return;
    }
    rail.scrollLeft += gap * (1 - Math.exp(-elapsed / 65));
    // Browsers that quantize scrollLeft to integral pixels must still settle.
    if (Math.abs(target - rail.scrollLeft) === Math.abs(gap)) rail.scrollLeft += Math.sign(gap);
    frame = requestAnimationFrame(advance);
  }
  rail.addEventListener('pointerdown', stopMotion, {passive: true});
  rail.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || !event.deltaY ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
      stopMotion();
      return;
    }
    const limit = rail.scrollWidth - rail.clientWidth;
    const direction = Math.sign(event.deltaY);
    const position = rail.scrollLeft;
    if (limit < 1 || (direction < 0 && position < 1) || (direction > 0 && position >= limit - 1)) {
      stopMotion();
      return;
    }
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rail.clientWidth : 1;
    // Reverse immediately even if a previous burst has yet to settle.
    if (!frame || Math.sign(target - position) !== direction) target = position;
    target = Math.max(0, Math.min(limit, target + event.deltaY * unit));
    if (reducedMotion.matches) {
      stopMotion();
      rail.scrollLeft = target;
    } else if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(advance);
    }
  }, {passive: false});
  rail.addEventListener('keydown', stopMotion);
  window.addEventListener('resize', stopMotion);
})();
