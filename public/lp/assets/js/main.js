const LOGO_SRC   = "/lp/assets/images/logo-storie-vault.webp";
    const SIGNUP_URL = "https://storievault.com/register";
    const LOGIN_URL  = "https://storievault.com/login";

    // Use the supplied Storie Vault logo everywhere the legacy SVG was placed.
    document.querySelectorAll('.sv-logo-slot').forEach(slot => {
      const img = document.createElement('img');
      img.src = LOGO_SRC;
      img.alt = "Storie Vault";
      img.className = "sv-logo-img h-full w-auto object-contain drop-shadow";
      slot.replaceChildren(img);
    });

    const currentParams = new URLSearchParams(window.location.search);
    let selectedRole = "writer";

    // Safely enrich hrefs with UTMs WITHOUT blocking native <a href="..."> navigation
    function syncEmbeddedLinks() {
      document.querySelectorAll('[data-auth-link]').forEach(link => {
        const base = link.dataset.authLink === 'login' ? LOGIN_URL : SIGNUP_URL;
        try {
          const url = new URL(base);
          currentParams.forEach((value, key) => url.searchParams.set(key, value));
          if (selectedRole) url.searchParams.set("lp_role", selectedRole);
          link.href = url.toString();
        } catch (err) {
          link.href = base;
        }
      });
    }
    syncEmbeddedLinks();

    // Fire Meta Pixel cleanly on click without preventing default link navigation
    document.querySelectorAll('[data-auth-link="register"]').forEach(link => {
      link.addEventListener('click', () => {
        if (typeof fbq === 'function') {
          fbq('track', 'InitiateCheckout', {
            content_name: 'Storie Vault Sign Up Link Click',
            role_selected: selectedRole
          });
        }
      });
    });

    // SLIDING PILL TAB CONTROLLER
    function initSlidingTabs(trackId, onSelect) {
      const track = document.getElementById(trackId);
      if (!track) return null;
      const pill = track.querySelector('.tab-pill');
      const buttons = track.querySelectorAll('.tab-btn');

      function movePill(activeBtn) {
        if (!activeBtn || !pill) return;
        const trackRect = track.getBoundingClientRect();
        const btnRect = activeBtn.getBoundingClientRect();
        pill.style.width = `${btnRect.width}px`;
        pill.style.transform = `translateX(${btnRect.left - trackRect.left}px)`;
      }

      const initial = track.querySelector('.tab-btn.active') || buttons[0];
      requestAnimationFrame(() => movePill(initial));
      window.addEventListener('resize', () => movePill(track.querySelector('.tab-btn.active')));

      buttons.forEach(btn => {
        if (btn.tagName === 'A') {
          btn.addEventListener('mouseenter', () => movePill(btn));
          btn.addEventListener('mouseleave', () => movePill(track.querySelector('.tab-btn.active')));
          return;
        }
        btn.addEventListener('click', () => {
          buttons.forEach(b => {
            b.classList.remove('active', 'text-white');
            b.classList.add('text-slate-400');
          });
          btn.classList.add('active', 'text-white');
          btn.classList.remove('text-slate-400');
          movePill(btn);
          if (onSelect) onSelect(btn);
        });
      });

      return { movePill };
    }

    const roleDescriptions = {
      writer: 'Start your story from a single spark with <span class="text-amber-300 font-medium">Co/Script</span>, enter writing contests, and unlock ways to monetize your work.',
      reader: 'Explore curated <span class="text-amber-300 font-medium">Romance, Fantasy, Sci-Fi &amp; Mystery</span>, generate custom prompts, and help shape unfolding stories.',
      both: 'Read fresh voices daily, <span class="text-amber-300 font-medium">reimagine stories</span> your way, and collaborate with artists and writers in Co/Create.'
    };
    const roleLabels = {
      writer: 'Joining as: Writer',
      reader: 'Joining as: Reader',
      both: 'Joining as: Writer & Reader'
    };
    const roleCopyEl = document.getElementById('role-copy');
    const modalRoleBadge = document.getElementById('modal-role-badge');
    const hiddenRoleInput = document.getElementById('hidden-role');

    initSlidingTabs('role-tabs', (btn) => {
      selectedRole = btn.dataset.role;
      roleCopyEl.innerHTML = `<span class="animate-swap">${roleDescriptions[selectedRole]}</span>`;
      modalRoleBadge.textContent = roleLabels[selectedRole];
      if (hiddenRoleInput) hiddenRoleInput.value = selectedRole;
      syncEmbeddedLinks();
    });

    const featureCards = document.querySelectorAll('.feature-card');
    initSlidingTabs('feature-tabs', (btn) => {
      const filter = btn.dataset.filter;
      let delayIndex = 0;

      featureCards.forEach(card => {
        const match = filter === 'all' || card.dataset.category === filter;
        card.classList.remove('card-pop');

        if (match) {
          card.style.display = '';
          void card.offsetWidth;
          card.style.animationDelay = `${delayIndex * 60}ms`;
          card.classList.add('card-pop');
          delayIndex++;
        } else {
          card.style.display = 'none';
        }
      });
    });

    const modalAuthController = initSlidingTabs('modal-auth-tabs');

    // SCROLL REVEAL OBSERVER
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });

    document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

    // SIGN-UP MODAL CONTROLLER
    const modal = document.getElementById('signup-modal');
    const closeModalBtn = document.getElementById('close-modal');
    const signupForm = document.getElementById('modal-signup-form');

    function openSignupModal(source = 'cta') {
      modalRoleBadge.textContent = roleLabels[selectedRole];
      if (hiddenRoleInput) hiddenRoleInput.value = selectedRole;
      syncEmbeddedLinks();
      modal.classList.add('open');
      document.body.style.overflow = 'hidden';

      requestAnimationFrame(() => {
        const activeTab = document.querySelector('#modal-auth-tabs .tab-btn.active');
        if (modalAuthController && activeTab) modalAuthController.movePill(activeTab);
      });

      if (typeof fbq === 'function') {
        fbq('track', 'InitiateCheckout', {
          content_name: 'Storie Vault Sign Up Modal Opened',
          role_selected: selectedRole,
          cta_location: source
        });
      }

      setTimeout(() => document.getElementById('sv-fullname')?.focus(), 250);
    }

    function closeSignupModal() {
      modal.classList.remove('open');
      document.body.style.overflow = '';
    }

    document.querySelectorAll('[data-open-signup]').forEach(btn => {
      btn.addEventListener('click', () => openSignupModal(btn.dataset.openSignup));
    });

    closeModalBtn.addEventListener('click', closeSignupModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeSignupModal(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('open')) closeSignupModal();
    });

    signupForm.addEventListener('submit', () => {
      if (typeof fbq === 'function') {
        fbq('track', 'Lead', {
          content_name: 'Storie Vault Sign Up Modal Submitted',
          role_selected: selectedRole
        });
      }
    });

    // FLOATING ENGAGEMENT TOAST & DESKTOP EXIT-INTENT
    const toast = document.getElementById('floating-toast');
    const closeToastBtn = document.getElementById('close-toast');
    let toastDismissed = false;
    let exitIntentShown = false;

    window.addEventListener('scroll', () => {
      if (toastDismissed || modal.classList.contains('open')) return;
      const scrollPercent = (window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100;
      if (scrollPercent > 35) toast.classList.add('show');
    });

    closeToastBtn.addEventListener('click', () => {
      toastDismissed = true;
      toast.classList.remove('show');
    });

    document.addEventListener('mouseleave', (e) => {
      if (e.clientY <= 0 && !exitIntentShown && !modal.classList.contains('open')) {
        exitIntentShown = true;
        openSignupModal('exit_intent');
      }
    });
