(() => {
  'use strict';

  const COPY = {
    lt: {
      copied: 'Nukopijuota',
      qrMissing: 'Nepavyko įkelti QR kodo'
    },
    en: {
      copied: 'Copied',
      qrMissing: 'Could not load QR code'
    }
  };

  const lang = document.documentElement.lang === 'en' ? 'en' : 'lt';
  const i18n = COPY[lang];

  /* Toast */
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2200);
  }

  /* Generic Modal Controller */
  const closeTimers = new WeakMap();
  let lastFocused = null;
  const reducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function openModal(modal) {
    if (!modal) return;
    const prevTimer = closeTimers.get(modal);
    if (prevTimer) {
      clearTimeout(prevTimer);
      closeTimers.delete(modal);
    }
    lastFocused = document.activeElement;
    modal.classList.add('is-mounted');
    modal.setAttribute('aria-hidden', 'false');
    void modal.offsetWidth;
    requestAnimationFrame(() => {
      modal.classList.add('is-open');
      const focusTarget = modal.querySelector('[data-close-modal], button, a');
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    });
  }

  function closeModal(modal) {
    if (!modal || !modal.classList.contains('is-mounted')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');

    const finish = () => {
      modal.classList.remove('is-mounted');
      closeTimers.delete(modal);
      if (modal.id === 'lightbox-modal') resetZoom();
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus({ preventScroll: true });
        lastFocused = null;
      }
    };

    if (reducedMotion()) {
      finish();
      return;
    }

    const timer = setTimeout(finish, 300);
    closeTimers.set(modal, timer);
  }

  document.querySelectorAll('[data-open-modal]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const id = trigger.getAttribute('data-open-modal');
      openModal(document.getElementById(id));
    });
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeModal(btn.closest('.modal-backdrop'));
    });
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  /* Copy buttons (email & link) */
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.getAttribute('data-copy');
      const text = value === 'CURRENT_URL' ? window.location.href : value;
      const doneLabel = btn.getAttribute('data-copy-done') || i18n.copied;

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(text)
          .then(() => showToast(doneLabel))
          .catch(() => fallbackCopy(text, doneLabel));
      } else {
        fallbackCopy(text, doneLabel);
      }
    });
  });

  function fallbackCopy(text, doneLabel) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      showToast(doneLabel);
    } catch {
      showToast(text);
    }
    document.body.removeChild(area);
  }

  /* QR image error guard */
  const qrImg = document.getElementById('qr-image');
  const qrFallback = document.getElementById('qr-fallback');
  const qrDownload = document.getElementById('qr-download');
  let qrAvailable = true;

  if (qrImg) {
    qrImg.addEventListener('error', () => {
      qrAvailable = false;
      qrImg.style.display = 'none';
      if (qrFallback) qrFallback.classList.add('is-visible');
    });
  }

  if (qrDownload) {
    qrDownload.addEventListener('click', (e) => {
      if (!qrAvailable) {
        e.preventDefault();
        showToast(i18n.qrMissing);
      }
    });
  }

  /* Photo Stack & Lightbox */
  const stackEl = document.getElementById('photo-stack');
  const stackCards = stackEl ? Array.from(stackEl.querySelectorAll('.stack-card')) : [];
  const stackCounter = document.getElementById('stack-counter');
  const stackPrev = document.getElementById('stack-prev');
  const stackNext = document.getElementById('stack-next');
  let activeIndex = 0;

  function formatCounter(index, total) {
    return `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  }

  function updateStack() {
    const total = stackCards.length;
    if (!total) return;
    stackCards.forEach((card, idx) => {
      const pos = (idx - activeIndex + total) % total;
      card.setAttribute('data-pos', String(pos));
      card.setAttribute('aria-hidden', pos === 0 ? 'false' : 'true');
    });
    if (stackCounter) {
      stackCounter.textContent = formatCounter(activeIndex, total);
    }
  }

  function nextCard() {
    if (!stackCards.length) return;
    activeIndex = (activeIndex + 1) % stackCards.length;
    updateStack();
  }

  function prevCard() {
    if (!stackCards.length) return;
    activeIndex = (activeIndex - 1 + stackCards.length) % stackCards.length;
    updateStack();
  }

  if (stackNext) stackNext.addEventListener('click', nextCard);
  if (stackPrev) stackPrev.addEventListener('click', prevCard);

  /* Lightbox */
  const lightbox = document.getElementById('lightbox-modal');
  const lightboxStage = document.getElementById('lightbox-stage');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCounter = document.getElementById('lightbox-counter');
  const lightboxZoomBtn = document.getElementById('lightbox-zoom-btn');
  const lightboxZoomBadge = document.getElementById('lightbox-zoom-badge');
  const lightboxPrevButtons = document.querySelectorAll('[data-lb-prev]');
  const lightboxNextButtons = document.querySelectorAll('[data-lb-next]');

  const gallery = stackCards
    .map((card) => card.querySelector('img'))
    .filter(Boolean)
    .map((img) => ({ src: img.getAttribute('src'), alt: img.getAttribute('alt') || '' }));

  let lbIndex = 0;
  let isZoomed = false;

  function resetZoom() {
    isZoomed = false;
    if (lightboxStage) lightboxStage.classList.remove('is-zoomed');
    if (lightboxImg) {
      lightboxImg.style.setProperty('--zx', '50%');
      lightboxImg.style.setProperty('--zy', '50%');
    }
    if (lightboxZoomBadge) lightboxZoomBadge.textContent = '1x';
  }

  function toggleZoom(clientX, clientY) {
    if (!lightboxStage || !lightboxImg) return;
    if (isZoomed) {
      resetZoom();
      return;
    }
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      const rect = lightboxImg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const px = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
        const py = Math.min(100, Math.max(0, ((clientY - rect.top) / rect.height) * 100));
        lightboxImg.style.setProperty('--zx', `${px.toFixed(1)}%`);
        lightboxImg.style.setProperty('--zy', `${py.toFixed(1)}%`);
      }
    }
    isZoomed = true;
    lightboxStage.classList.add('is-zoomed');
    if (lightboxZoomBadge) lightboxZoomBadge.textContent = '1.85x';
  }

  function renderLightbox() {
    if (!gallery.length || !lightboxImg) return;
    resetZoom();
    const item = gallery[lbIndex];
    lightboxImg.src = item.src;
    lightboxImg.alt = item.alt;
    if (lightboxCounter) {
      lightboxCounter.textContent = formatCounter(lbIndex, gallery.length);
    }
  }

  function openLightbox(index) {
    if (!lightbox || !gallery.length) return;
    lbIndex = (index + gallery.length) % gallery.length;
    renderLightbox();
    openModal(lightbox);
  }

  function lbNext() {
    if (!gallery.length) return;
    lbIndex = (lbIndex + 1) % gallery.length;
    renderLightbox();
  }

  function lbPrev() {
    if (!gallery.length) return;
    lbIndex = (lbIndex - 1 + gallery.length) % gallery.length;
    renderLightbox();
  }

  if (lightboxZoomBtn) {
    lightboxZoomBtn.addEventListener('click', () => toggleZoom());
  }
  if (lightboxImg) {
    lightboxImg.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleZoom(e.clientX, e.clientY);
    });
  }
  if (lightboxStage) {
    lightboxStage.addEventListener('click', (e) => {
      if (e.target === lightboxStage) closeModal(lightbox);
    });
    if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      lightboxStage.addEventListener('mousemove', (e) => {
        if (!isZoomed || !lightboxImg) return;
        const rect = lightboxStage.getBoundingClientRect();
        const px = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
        const py = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
        lightboxImg.style.setProperty('--zx', `${px.toFixed(1)}%`);
        lightboxImg.style.setProperty('--zy', `${py.toFixed(1)}%`);
      });
    }
    let lbTouchX = 0;
    lightboxStage.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches && e.touches.length) lbTouchX = e.touches[0].clientX;
      },
      { passive: true }
    );
    lightboxStage.addEventListener(
      'touchend',
      (e) => {
        if (isZoomed || !e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - lbTouchX;
        if (Math.abs(dx) > 40) {
          if (dx < 0) lbNext();
          else lbPrev();
        }
      },
      { passive: true }
    );
  }

  lightboxPrevButtons.forEach((btn) => btn.addEventListener('click', lbPrev));
  lightboxNextButtons.forEach((btn) => btn.addEventListener('click', lbNext));

  if (stackEl) {
    let startX = 0;
    let swiped = false;

    stackEl.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches && e.touches.length) {
          startX = e.touches[0].clientX;
          swiped = false;
        }
      },
      { passive: true }
    );

    stackEl.addEventListener(
      'touchend',
      (e) => {
        if (e.changedTouches && e.changedTouches.length) {
          const dx = e.changedTouches[0].clientX - startX;
          if (Math.abs(dx) > 36) {
            swiped = true;
            if (dx < 0) nextCard();
            else prevCard();
          }
        }
      },
      { passive: true }
    );

    stackCards.forEach((card, idx) => {
      card.addEventListener('click', () => {
        if (swiped) {
          swiped = false;
          return;
        }
        const pos = Number(card.getAttribute('data-pos'));
        if (pos === 0) {
          openLightbox(idx);
        } else {
          nextCard();
        }
      });
    });

    stackEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') nextCard();
      else if (e.key === 'ArrowLeft') prevCard();
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openLightbox(activeIndex);
      }
    });

    updateStack();
  }

  /* Global keyboard navigation */
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop.is-mounted').forEach(closeModal);
    } else if (lightbox && lightbox.classList.contains('is-mounted')) {
      if (e.key === 'ArrowRight') lbNext();
      else if (e.key === 'ArrowLeft') lbPrev();
    }
  });

  /* Copyright year */
  const yearEl = document.getElementById('current-year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  /* Service Worker */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  /* Optional PWA install prompt button */
  let deferredPrompt = null;
  const pwaBtn = document.getElementById('pwa-install-btn');

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (pwaBtn) pwaBtn.classList.add('is-visible');
  });

  if (pwaBtn) {
    pwaBtn.addEventListener('click', () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(() => {
        deferredPrompt = null;
        pwaBtn.classList.remove('is-visible');
      });
    });
  }
})();
