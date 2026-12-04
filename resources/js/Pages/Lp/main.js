export function initLpPage() {
    const LOGO_SRC = '/assets/lp/images/logo-storie-vault.webp';
    const SIGNUP_URL = 'https://storievault.com/register';
    const LOGIN_URL = 'https://storievault.com/login';

    document.querySelectorAll('.sv-logo-slot').forEach((slot) => {
        const img = document.createElement('img');
        img.src = LOGO_SRC;
        img.alt = 'Storie Vault';
        img.className = 'sv-logo-img h-full w-auto object-contain drop-shadow';
        slot.replaceChildren(img);
    });

    const currentParams = new URLSearchParams(window.location.search);
    let selectedRole = 'writer';

    function syncEmbeddedLinks() {
        document.querySelectorAll('[data-auth-link]').forEach((link) => {
            const base = link.dataset.authLink === 'login' ? LOGIN_URL : SIGNUP_URL;
            try {
                const url = new URL(base);
                currentParams.forEach((value, key) => url.searchParams.set(key, value));
                if (selectedRole) url.searchParams.set('lp_role', selectedRole);
                link.href = url.toString();
            } catch (err) {
                link.href = base;
            }
        });
    }
    syncEmbeddedLinks();

    document.querySelectorAll('[data-auth-link="register"]').forEach((link) => {
        link.addEventListener('click', () => {
            if (typeof fbq === 'function') {
                fbq('track', 'InitiateCheckout', {
                    content_name: 'Storie Vault Sign Up Link Click',
                    role_selected: selectedRole,
                });
            }
        });
    });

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

        buttons.forEach((btn) => {
            if (btn.tagName === 'A') {
                btn.addEventListener('mouseenter', () => movePill(btn));
                btn.addEventListener('mouseleave', () => movePill(track.querySelector('.tab-btn.active')));
                return;
            }
            btn.addEventListener('click', () => {
                buttons.forEach((b) => {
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
        writer:
            'Start your story from a single spark with <span class="text-amber-300 font-medium">Co/Script</span>, enter writing contests, and unlock ways to monetize your work.',
        reader:
            'Explore curated <span class="text-amber-300 font-medium">Romance, Fantasy, Sci-Fi &amp; Mystery</span>, generate custom prompts, and help shape unfolding stories.',
        both: 'Read fresh voices daily, <span class="text-amber-300 font-medium">reimagine stories</span> your way, and collaborate with artists and writers in Co/Create.',
    };
    const roleLabels = {
        writer: 'Joining as: Writer',
        reader: 'Joining as: Reader',
        both: 'Joining as: Writer & Reader',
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

        featureCards.forEach((card) => {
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

    const revealObserver = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    revealObserver.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.12 },
    );

    document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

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
                cta_location: source,
            });
        }

        setTimeout(() => document.getElementById('sv-fullname')?.focus(), 250);
    }

    function closeSignupModal() {
        modal.classList.remove('open');
        document.body.style.overflow = '';
    }

    const openSignupHandlers = [];
    document.querySelectorAll('[data-open-signup]').forEach((btn) => {
        const handler = () => openSignupModal(btn.dataset.openSignup);
        btn.addEventListener('click', handler);
        openSignupHandlers.push([btn, handler]);
    });

    const onCloseModal = () => closeSignupModal();
    const onModalBackdrop = (e) => {
        if (e.target === modal) closeSignupModal();
    };
    const onKeydown = (e) => {
        if (e.key === 'Escape' && modal.classList.contains('open')) closeSignupModal();
    };

    closeModalBtn?.addEventListener('click', onCloseModal);
    modal?.addEventListener('click', onModalBackdrop);
    document.addEventListener('keydown', onKeydown);

    const onSignupSubmit = () => {
        if (typeof fbq === 'function') {
            fbq('track', 'Lead', {
                content_name: 'Storie Vault Sign Up Modal Submitted',
                role_selected: selectedRole,
            });
        }
    };
    signupForm?.addEventListener('submit', onSignupSubmit);

    const toast = document.getElementById('floating-toast');
    const closeToastBtn = document.getElementById('close-toast');
    let toastDismissed = false;
    let exitIntentShown = false;

    const onScroll = () => {
        if (toastDismissed || modal?.classList.contains('open')) return;
        const scrollPercent = (window.scrollY / (document.body.scrollHeight - window.innerHeight)) * 100;
        if (scrollPercent > 35) toast?.classList.add('show');
    };

    const onCloseToast = () => {
        toastDismissed = true;
        toast?.classList.remove('show');
    };

    const onMouseLeave = (e) => {
        if (e.clientY <= 0 && !exitIntentShown && !modal?.classList.contains('open')) {
            exitIntentShown = true;
            openSignupModal('exit_intent');
        }
    };

    window.addEventListener('scroll', onScroll);
    closeToastBtn?.addEventListener('click', onCloseToast);
    document.addEventListener('mouseleave', onMouseLeave);

    return () => {
        revealObserver.disconnect();
        openSignupHandlers.forEach(([btn, handler]) => btn.removeEventListener('click', handler));
        closeModalBtn?.removeEventListener('click', onCloseModal);
        modal?.removeEventListener('click', onModalBackdrop);
        document.removeEventListener('keydown', onKeydown);
        signupForm?.removeEventListener('submit', onSignupSubmit);
        window.removeEventListener('scroll', onScroll);
        closeToastBtn?.removeEventListener('click', onCloseToast);
        document.removeEventListener('mouseleave', onMouseLeave);
        document.body.style.overflow = '';
    };
}
