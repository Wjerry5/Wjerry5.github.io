/* Progressive visual enhancements; the page remains readable without JavaScript. */
(() => {
  'use strict';

  const root = document.documentElement;
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const toggle = document.querySelector('.effects-toggle');
  const progress = document.querySelector('.reading-progress');
  const topLink = document.querySelector('.back-to-top');
  const canvas = document.querySelector('.network-canvas');
  const context = canvas?.getContext('2d');
  const panel = canvas?.parentElement;
  let enabled = !motionPreference.matches;
  let inView = true;
  let animationFrame = 0;
  let lastFrame = 0;
  let phase = 0;
  let width = 0;
  let height = 0;
  let nodes = [];
  let pointer = null;

  try {
    // Respect the OS preference even if motion was previously enabled here.
    if (localStorage.getItem('ruijie-visual-effects') === 'off') enabled = false;
  } catch (_) { /* Storage can be unavailable in private or local-file contexts. */ }

  function drawNetwork() {
    if (!context || !width || !height) return;
    context.clearRect(0, 0, width, height);
    const points = nodes.map((node) => ({
      x: node.x * width + Math.sin(phase * 0.45 + node.seed) * 12,
      y: node.y * height + Math.cos(phase * 0.3 + node.seed) * 10,
      size: node.size
    }));
    const reach = Math.min(width * 0.28, 170);
    points.forEach((point, index) => {
      for (let j = index + 1; j < points.length; j++) {
        const other = points[j];
        const distance = Math.hypot(point.x - other.x, point.y - other.y);
        if (distance >= reach) continue;
        context.strokeStyle = `rgba(116, 185, 244, ${0.24 * (1 - distance / reach)})`;
        context.lineWidth = 0.7;
        context.beginPath();
        context.moveTo(point.x, point.y);
        context.lineTo(other.x, other.y);
        context.stroke();
      }
      if (pointer && Math.hypot(point.x - pointer.x, point.y - pointer.y) < 150) {
        context.strokeStyle = 'rgba(121, 228, 241, 0.33)';
        context.beginPath();
        context.moveTo(pointer.x, pointer.y);
        context.lineTo(point.x, point.y);
        context.stroke();
      }
      context.beginPath();
      context.arc(point.x, point.y, point.size, 0, Math.PI * 2);
      context.fillStyle = 'rgba(157, 211, 255, 0.65)';
      context.fill();
    });
  }

  function tick(now) {
    if (!enabled || !inView || document.hidden || !context) {
      animationFrame = 0;
      return;
    }
    if (now - lastFrame >= 1000 / 30) {
      phase += Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      drawNetwork();
    }
    animationFrame = requestAnimationFrame(tick);
  }

  function syncAnimation() {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    if (enabled && inView && !document.hidden && context) {
      lastFrame = performance.now();
      animationFrame = requestAnimationFrame(tick);
    } else {
      pointer = null;
      drawNetwork();
    }
  }

  function applyEffects() {
    root.dataset.effects = enabled ? 'on' : 'off';
    if (toggle) {
      toggle.hidden = false;
      toggle.textContent = enabled ? 'Pause effects' : 'Enable effects';
      toggle.setAttribute('aria-label', enabled ? 'Pause visual effects' : 'Enable visual effects');
    }
    syncAnimation();
  }

  toggle?.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem('ruijie-visual-effects', enabled ? 'on' : 'off'); } catch (_) { /* Optional persistence. */ }
    applyEffects();
  });
  motionPreference.addEventListener('change', () => {
    if (motionPreference.matches) {
      enabled = false;
      applyEffects();
    }
  });
  document.addEventListener('visibilitychange', syncAnimation);

  if (context && panel) {
    function resizeNetwork() {
      const bounds = panel.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      let seed = 42;
      const random = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      nodes = Array.from({ length: width < 500 ? 20 : 38 }, () => ({
        x: random(), y: random(), seed: random() * 12, size: 1 + random() * 1.4
      }));
      drawNetwork();
    }
    if ('ResizeObserver' in window) new ResizeObserver(resizeNetwork).observe(panel);
    else window.addEventListener('resize', resizeNetwork, { passive: true });
    resizeNetwork();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        syncAnimation();
      }).observe(panel);
    }
  }

  document.querySelectorAll('.fx-panel').forEach((surface) => {
    let frame = 0;
    let location = null;
    surface.addEventListener('pointermove', (event) => {
      if (!enabled || !finePointer.matches) return;
      const bounds = surface.getBoundingClientRect();
      location = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      if (frame) return;
      frame = requestAnimationFrame(() => {
        surface.style.setProperty('--pointer-x', `${location.x}px`);
        surface.style.setProperty('--pointer-y', `${location.y}px`);
        if (surface === panel) pointer = location;
        frame = 0;
      });
    }, { passive: true });
    surface.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame);
      frame = 0;
      surface.style.removeProperty('--pointer-x');
      surface.style.removeProperty('--pointer-y');
      if (surface === panel) pointer = null;
    });
  });

  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        reveal.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px 30px 0px', threshold: 0.02 });
    document.querySelectorAll('#layout-content > h2, #layout-content > .infoblock, .news-section, .publication-list > li').forEach((element, index) => {
      if (element.getBoundingClientRect().top < innerHeight || !enabled) return;
      element.classList.add('fx-reveal');
      element.style.setProperty('--reveal-delay', `${(index % 3) * 40}ms`);
      reveal.observe(element);
    });
  }

  const lightbox = document.querySelector('.team-lightbox');
  if (lightbox && typeof lightbox.showModal === 'function') {
    const photo = lightbox.querySelector('img');
    document.querySelectorAll('[data-team-photo]').forEach((link) => {
      link.addEventListener('click', (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        photo.src = link.href;
        photo.alt = link.querySelector('img').alt;
        lightbox.showModal();
      });
    });
    lightbox.addEventListener('click', (event) => {
      const bounds = lightbox.getBoundingClientRect();
      if (event.target === lightbox && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) lightbox.close();
    });
  }

  let scrollFrame = 0;
  function updateScroll() {
    const available = root.scrollHeight - innerHeight;
    if (progress) progress.style.transform = `scaleX(${available > 0 ? Math.min(1, Math.max(0, scrollY / available)) : 0})`;
    if (topLink) topLink.hidden = scrollY < 600;
    scrollFrame = 0;
  }
  window.addEventListener('scroll', () => {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateScroll);
  }, { passive: true });
  window.addEventListener('resize', updateScroll, { passive: true });
  document.querySelectorAll('details').forEach((element) => element.addEventListener('toggle', updateScroll));

  const about = document.querySelector('.about-section');
  if (about) {
    const tabs = [...about.querySelectorAll('[data-bio-language]')];
    const shortcut = document.querySelector('.bio-shortcut');
    const title = about.querySelector('#about-title');
    function selectBiography(language, focusTab = false) {
      about.dataset.language = language;
      title.textContent = language === 'zh' ? '中文简介' : 'About me';
      title.lang = language === 'zh' ? 'zh-CN' : 'en';
      tabs.forEach((tab) => {
        const selected = tab.dataset.bioLanguage === language;
        const content = document.getElementById(tab.getAttribute('aria-controls'));
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        content.hidden = !selected;
        content.setAttribute('role', 'tabpanel');
        content.setAttribute('aria-labelledby', tab.id);
        content.tabIndex = 0;
        if (selected && focusTab) tab.focus({ preventScroll: true });
      });
      if (shortcut) {
        shortcut.textContent = language === 'zh' ? 'English bio' : '中文简介';
        shortcut.lang = language === 'zh' ? 'en' : 'zh-CN';
        shortcut.href = language === 'zh' ? '#about-en' : '#about-zh';
      }
      updateScroll();
    }
    about.querySelector('.bio-tabs').hidden = false;
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectBiography(tab.dataset.bioLanguage));
      tab.addEventListener('keydown', (event) => {
        const destination = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
        if (destination === undefined) return;
        event.preventDefault();
        selectBiography(tabs[destination].dataset.bioLanguage, true);
      });
    });
    shortcut?.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      selectBiography(about.dataset.language === 'zh' ? 'en' : 'zh', true);
      about.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    window.addEventListener('hashchange', () => {
      if (location.hash === '#about-zh' || location.hash === '#about-en') selectBiography(location.hash === '#about-zh' ? 'zh' : 'en');
    });
    selectBiography(location.hash === '#about-zh' ? 'zh' : 'en');
  }
  updateScroll();
  applyEffects();
})();
