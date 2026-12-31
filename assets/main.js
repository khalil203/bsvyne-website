/* BS VYNE — shared interactions */
(function () {
  const motionOK = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const header = document.querySelector('.site-header');
  const hamburger = document.querySelector('.hamburger');
  const drawer = document.querySelector('.mobile-drawer');
  const langSwitch = document.querySelector('.lang-switch');
  const langBtn = document.querySelector('.lang-btn');
  const langMenu = document.querySelector('.lang-menu');

  // Header scroll
  function onScroll() {
    if (!header) return;
    header.classList.toggle('scrolled', window.scrollY > 20);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Mobile menu
  if (hamburger && drawer) {
    hamburger.addEventListener('click', () => {
      const open = drawer.classList.toggle('open');
      hamburger.classList.toggle('open', open);
      hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    drawer.querySelectorAll('a.nav-link').forEach(a => {
      a.addEventListener('click', () => {
        drawer.classList.remove('open');
        hamburger.classList.remove('open');
        hamburger.setAttribute('aria-expanded', 'false');
      });
    });
    if (!drawer.id) drawer.id = 'mobile-navigation';
    hamburger.setAttribute('aria-controls', drawer.id);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && drawer.classList.contains('open')) {
        drawer.classList.remove('open');
        hamburger.classList.remove('open');
        hamburger.setAttribute('aria-expanded', 'false');
        hamburger.focus();
      }
    });
    document.addEventListener('click', event => {
      if (drawer.classList.contains('open') && !drawer.contains(event.target) && !hamburger.contains(event.target)) {
        drawer.classList.remove('open');
        hamburger.classList.remove('open');
        hamburger.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Desktop lang dropdown
  if (langBtn && langSwitch) {
    langBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      langSwitch.classList.toggle('open');
      langBtn.setAttribute('aria-expanded', langSwitch.classList.contains('open') ? 'true' : 'false');
    });
    document.addEventListener('click', () => {
      langSwitch.classList.remove('open');
      if (langBtn) langBtn.setAttribute('aria-expanded', 'false');
    });
    if (langMenu) langMenu.addEventListener('click', e => e.stopPropagation());
  }

  // Language handling
  const supported = ['en', 'th', 'ar', 'fr'];
  function getLang() {
    const p = new URLSearchParams(window.location.search).get('lang');
    if (supported.includes(p)) return p;
    try { const s = localStorage.getItem('bsvyne_lang'); if (supported.includes(s)) return s; } catch (e) {}
    return 'en';
  }
  function setLang(lang, push) {
    if (!supported.includes(lang)) lang = 'en';
    try { localStorage.setItem('bsvyne_lang', lang); } catch (e) {}
    const url = new URL(window.location.href);
    if (lang === 'en') url.searchParams.delete('lang'); else url.searchParams.set('lang', lang);
    if (push) { window.history.replaceState({}, '', url); }
    applyLang(lang);
    // update links to preserve lang
    document.querySelectorAll('a[data-preserve-lang]').forEach(a => {
      const u = new URL(a.getAttribute('href'), window.location.origin);
      if (lang === 'en') u.searchParams.delete('lang'); else u.searchParams.set('lang', lang);
      a.setAttribute('href', u.pathname + u.search + u.hash);
    });
  }
  function applyLang(lang) {
    document.documentElement.lang = lang === 'ar' ? 'ar' : lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body.classList.toggle('rtl', lang === 'ar');
    // swap text nodes
    document.querySelectorAll('[data-i18n],[data-i18n-html]').forEach(el => {
      const key = el.getAttribute('data-i18n') || el.getAttribute('data-i18n-html');
      const val = (window.I18N && window.I18N[lang] && window.I18N[lang][key]) ||
                  (window.I18N && window.I18N.en && window.I18N.en[key]);
      if (val != null) {
        if (el.hasAttribute('data-i18n-html')) el.innerHTML = val;
        else el.textContent = val;
      }
    });
    // placeholders
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      const val = (window.I18N && window.I18N[lang] && window.I18N[lang][key]) ||
                  (window.I18N && window.I18N.en && window.I18N.en[key]);
      if (val != null) el.setAttribute('placeholder', val);
    });
    // options
    document.querySelectorAll('[data-i18n-option]').forEach(el => {
      const key = el.getAttribute('data-i18n-option');
      const val = (window.I18N && window.I18N[lang] && window.I18N[lang][key]) ||
                  (window.I18N && window.I18N.en && window.I18N.en[key]);
      if (val != null) el.textContent = val;
    });
    // active states
    document.querySelectorAll('[data-lang]').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-lang') === lang);
    });
    const label = { en: '🇬🇧 EN', th: '🇹🇭 TH', ar: '🇸🇦 AR', fr: '🇫🇷 FR' };
    const current = document.querySelector('.lang-current');
    if (current) current.textContent = label[lang] || label.en;
    // title
    const titleKey = document.body.getAttribute('data-page-title-key');
    if (titleKey && window.I18N && window.I18N[lang] && window.I18N[lang][titleKey]) {
      document.title = window.I18N[lang][titleKey];
    }
  }

  // wire up lang buttons
  document.querySelectorAll('[data-lang]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const lang = btn.getAttribute('data-lang');
      setLang(lang, true);
      if (langSwitch) langSwitch.classList.remove('open');
      if (drawer && hamburger) { drawer.classList.remove('open'); hamburger.classList.remove('open'); }
    });
  });

  // init
  const initial = getLang();
  setLang(initial, true);

  // Reveal on scroll
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) { entry.target.classList.add('visible'); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12 });
    revealEls.forEach(el => io.observe(el));
  } else {
    revealEls.forEach(el => el.classList.add('visible'));
  }

  // Portfolio filter
  const filterBtns = document.querySelectorAll('.filter-btn[data-filter]');
  const projCards = document.querySelectorAll('.proj-card[data-cat]');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const f = btn.getAttribute('data-filter');
      filterBtns.forEach(b => b.classList.toggle('active', b === btn));
      projCards.forEach(card => {
        const cat = card.getAttribute('data-cat');
        const show = f === 'all' || cat === f;
        card.style.display = show ? '' : 'none';
      });
    });
  });

  // Contact form (demo handler)
  const form = document.getElementById('contactForm');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const status = document.getElementById('formStatus');
      const name = form.querySelector('[name="name"]');
      const email = form.querySelector('[name="email"]');
      const msg = form.querySelector('[name="message"]');
      if (!name.value.trim() || !email.value.trim() || !msg.value.trim()) {
        if (status) { status.textContent = (window.I18N && window.I18N[getLang()] || {}).form_required || 'Please fill in required fields.'; status.className = 'form-status err'; }
        return;
      }
      // mailto fallback
      const subject = encodeURIComponent('BS VYNE Inquiry - ' + (form.querySelector('[name="service"]')?.value || 'General'));
      const body = encodeURIComponent(
        'Name: ' + name.value + '\n' +
        'Business: ' + (form.querySelector('[name="business"]')?.value || '') + '\n' +
        'Email: ' + email.value + '\n' +
        'Phone/WhatsApp: ' + (form.querySelector('[name="phone"]')?.value || '') + '\n' +
        'Country: ' + (form.querySelector('[name="country"]')?.value || '') + '\n' +
        'Service: ' + (form.querySelector('[name="service"]')?.value || '') + '\n' +
        'Budget: ' + (form.querySelector('[name="budget"]')?.value || '') + '\n\n' +
        msg.value
      );
      window.location.href = 'mailto:hello@bsvyne.com?subject=' + subject + '&body=' + body;
      if (status) { status.textContent = (window.I18N && window.I18N[getLang()] || {}).form_ok || 'Your email app will open to send the inquiry.'; status.className = 'form-status ok'; }
      form.reset();
    });
  }

  // Portfolio carousel
  const pfTrack = document.getElementById('pfTrack');
  if (pfTrack) {
    const pfCarousel = document.getElementById('pfCarousel');
    const pfPrev = pfCarousel && pfCarousel.querySelector('.car-arrow.prev');
    const pfNext = pfCarousel && pfCarousel.querySelector('.car-arrow.next');
    const pfDots = Array.from(document.querySelectorAll('#pfDots button'));
    const rtl = () => getComputedStyle(pfTrack).direction === 'rtl';
    const step = () => pfTrack.clientWidth * 0.85;
    const go = (dir) => pfTrack.scrollBy({ left: (rtl() ? -dir : dir) * step(), behavior: 'smooth' });
    if (pfPrev) pfPrev.addEventListener('click', () => go(-1));
    if (pfNext) pfNext.addEventListener('click', () => go(1));
    pfTrack.addEventListener('scroll', () => {
      const max = pfTrack.scrollWidth - pfTrack.clientWidth;
      let ratio = max > 0 ? Math.abs(pfTrack.scrollLeft) / max : 0;
      const i = Math.min(pfDots.length - 1, Math.round(ratio * (pfDots.length - 1)));
      pfDots.forEach((d, k) => d.classList.toggle('active', k === i));
    }, { passive: true });
    pfDots.forEach((d, i) => d.addEventListener('click', () => {
      const max = pfTrack.scrollWidth - pfTrack.clientWidth;
      const left = (i / (pfDots.length - 1)) * max;
      pfTrack.scrollTo({ left: rtl() ? -left : left, behavior: 'smooth' });
    }));
  }

  // Back to top
  const topBtn = document.getElementById('backToTop');
  if (topBtn) {
    window.addEventListener('scroll', () => { topBtn.classList.toggle('show', window.scrollY > 600); }, { passive: true });
    topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  // Phoenix drag interaction is independent of WebGL so it also works on fallback devices.
  const phoenixStage = document.querySelector('.phoenix-stage');
  if (phoenixStage && motionOK) {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    let dragging = false, startX = 0, startY = 0, dragX = 0, dragY = 0;
    let baseX = 0, baseY = 0;
    const applyPose = () => {
      phoenixStage.style.setProperty('--tilt-x', (baseX + dragY).toFixed(2) + 'deg');
      phoenixStage.style.setProperty('--tilt-y', (baseY + dragX).toFixed(2) + 'deg');
    };
    phoenixStage.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      dragging = true; startX = event.clientX; startY = event.clientY;
      phoenixStage.classList.add('is-dragging');
      if (phoenixStage.setPointerCapture) phoenixStage.setPointerCapture(event.pointerId);
    }, { passive: true });
    phoenixStage.addEventListener('pointermove', event => {
      const rect = phoenixStage.getBoundingClientRect();
      const x = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const y = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      phoenixStage.style.setProperty('--pointer-x', (x * 100 + 50).toFixed(1) + '%');
      phoenixStage.style.setProperty('--pointer-y', (y * 100 + 50).toFixed(1) + '%');
      if (dragging) {
        dragX = Math.max(-16, Math.min(16, (event.clientX - startX) * 0.12));
        dragY = Math.max(-12, Math.min(12, (event.clientY - startY) * -0.10));
      } else if (finePointer) {
        baseX = Math.max(-7, Math.min(7, -y * 12));
        baseY = Math.max(-9, Math.min(9, x * 16));
      }
      applyPose();
    }, { passive: true });
    const releasePose = () => {
      dragging = false; dragX = 0; dragY = 0; baseX = 0; baseY = 0;
      phoenixStage.classList.remove('is-dragging'); applyPose();
    };
    phoenixStage.addEventListener('pointerup', releasePose, { passive: true });
    phoenixStage.addEventListener('pointercancel', releasePose, { passive: true });
    phoenixStage.addEventListener('lostpointercapture', releasePose, { passive: true });
    phoenixStage.addEventListener('pointerleave', () => {
      if (!dragging) {
        baseX = 0; baseY = 0; applyPose();
        phoenixStage.style.setProperty('--pointer-x', '50%');
        phoenixStage.style.setProperty('--pointer-y', '50%');
      }
    }, { passive: true });
  }

  // Shared interaction layer: tactile card depth, soft spotlight and scroll progress.
  if (motionOK && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const tiltTargets = document.querySelectorAll('.svc-card,.pf-card,.proj-card,.content-block,.solution-card,.why-card,.trust-card');
    tiltTargets.forEach(card => {
      card.addEventListener('pointermove', event => {
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
        const y = (event.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
        card.style.setProperty('--ux-rx', (-y * 4.5).toFixed(2) + 'deg');
        card.style.setProperty('--ux-ry', (x * 5.5).toFixed(2) + 'deg');
        card.style.setProperty('--ux-x', (x * 100 + 50).toFixed(1) + '%');
        card.style.setProperty('--ux-y', (y * 100 + 50).toFixed(1) + '%');
      }, { passive: true });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--ux-rx', '0deg');
        card.style.setProperty('--ux-ry', '0deg');
      }, { passive: true });
    });
  }

  // Lightweight reading progress indicator, updated with a passive scroll listener.
  const progress = document.createElement('div');
  progress.className = 'reading-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.appendChild(progress);
  let progressQueued = false;
  const updateProgress = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = 'scaleX(' + Math.max(0, Math.min(1, window.scrollY / max)) + ')';
    progressQueued = false;
  };
  window.addEventListener('scroll', () => {
    if (!progressQueued) {
      progressQueued = true;
      window.requestAnimationFrame(updateProgress);
    }
  }, { passive: true });
  window.addEventListener('resize', updateProgress, { passive: true });
  updateProgress();

})();
