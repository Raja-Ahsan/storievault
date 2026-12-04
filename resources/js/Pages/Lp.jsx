import { Head } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import '@/assets/lp/lp-tailwind.css';
import '@/assets/lp/fonts.css';
import '@/assets/lp/styles.css';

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

function buildAuthUrl(path, role) {
  const url = new URL(path, window.location.origin);
  const current = new URLSearchParams(window.location.search);
  current.forEach((value, key) => url.searchParams.set(key, value));
  if (role) url.searchParams.set('lp_role', role);
  return url.pathname + url.search;
}

export default function Lp() {
  const [selectedRole, setSelectedRole] = useState('writer');
  const [featureFilter, setFeatureFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastDismissed, setToastDismissed] = useState(false);
  const [rolePillStyle, setRolePillStyle] = useState({});
  const [featurePillStyle, setFeaturePillStyle] = useState({});
  const roleBtnRefs = useRef({});
  const featureBtnRefs = useRef({});
  const exitIntentShown = useRef(false);

  const loginUrl = useMemo(() => buildAuthUrl('/login', selectedRole), [selectedRole]);
  const signupUrl = useMemo(() => buildAuthUrl('/register', selectedRole), [selectedRole]);

  const openSignupModal = () => setModalOpen(true);
  const closeSignupModal = () => setModalOpen(false);
  const dismissToast = () => {
    setToastDismissed(true);
    setToastVisible(false);
  };

  useEffect(() => {
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const prevHtml = htmlEl.className;
    const prevBody = bodyEl.className;
    htmlEl.classList.add('scroll-smooth');
    bodyEl.classList.remove('tertiary-font');
    bodyEl.classList.add(
      'bg-vault-950',
      'text-slate-100',
      'font-sans',
      'antialiased',
      'selection:bg-indigo-500',
      'selection:text-white',
      'pb-20',
      'md:pb-0',
    );
    return () => {
      htmlEl.className = prevHtml;
      bodyEl.className = prevBody;
      bodyEl.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = modalOpen ? 'hidden' : '';
  }, [modalOpen]);

  useEffect(() => {
    const movePill = (btn, setStyle) => {
      if (!btn?.parentElement) return;
      const track = btn.parentElement;
      const trackRect = track.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      setStyle({
        width: `${btnRect.width}px`,
        transform: `translateX(${btnRect.left - trackRect.left}px)`,
      });
    };
    movePill(roleBtnRefs.current[selectedRole], setRolePillStyle);
    movePill(featureBtnRefs.current[featureFilter], setFeaturePillStyle);
    const onResize = () => {
      movePill(roleBtnRefs.current[selectedRole], setRolePillStyle);
      movePill(featureBtnRefs.current[featureFilter], setFeaturePillStyle);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [selectedRole, featureFilter, modalOpen]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 },
    );
    document.querySelectorAll('#lp-page .reveal').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onScroll = () => {
      if (toastDismissed || modalOpen) return;
      const max = document.body.scrollHeight - window.innerHeight;
      const pct = max > 0 ? (window.scrollY / max) * 100 : 0;
      if (pct > 35) setToastVisible(true);
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && modalOpen) closeSignupModal();
    };
    const onLeave = (e) => {
      if (e.clientY <= 0 && !exitIntentShown.current && !modalOpen) {
        exitIntentShown.current = true;
        openSignupModal();
      }
    };
    window.addEventListener('scroll', onScroll);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [toastDismissed, modalOpen]);

  return (
    <>
      <Head title="Where Every Story Leaves a Mark">
        <meta
          head-key="lp-description"
          name="description"
          content="Join Storie Vault. Write with Co/Script, collaborate with artists via Co/Create, explore curated genres, and publish original stories."
        />
        <meta head-key="lp-og-title" property="og:title" content="Storie Vault — Where Every Story Leaves a Mark" />
        <meta
          head-key="lp-og-description"
          property="og:description"
          content="Create, read, reimagine, and publish original stories in one connected community. Sign up for membership today."
        />
        <meta head-key="lp-og-image" property="og:image" content="/assets/lp/images/banner-left-01.png" />
        <meta head-key="lp-og-type" property="og:type" content="website" />
        <meta head-key="lp-og-url" property="og:url" content="https://storievault.com/lp" />
        <link head-key="lp-icon" rel="icon" type="image/webp" href="/assets/lp/images/logo-storie-vault.webp" />
      </Head>

      <div id="lp-page" className="lp-page">
{/* Top Announcement Marquee */}
  <aside className="announcement-bar" aria-label="Announcements">
    <div className="announcement-marquee" role="marquee" aria-live="off">
      <div className="announcement-group">
        <span className="announcement-item">Welcome to the brand-new Storie Vault - your fresh home for captivating, unforgettable stories. Our first stories are finding their way onto the shelves, start exploring today.</span>
      </div>
      <div className="announcement-group" aria-hidden="true">
        <span className="announcement-item">Welcome to the brand-new Storie Vault - your fresh home for captivating, unforgettable stories. Our first stories are finding their way onto the shelves, start exploring today.</span>
      </div>
    </div>
  </aside>

  {/* =========================================================
       HEADER WITH DIRECT EMBEDDED SIGN IN & SIGN UP TABS
  ========================================================== */}
  <header id="site-header" className="sticky z-40 border-b border-white/10 bg-vault-950/90 backdrop-blur-md">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
      <a href="#top" className="flex items-center gap-2.5 group shrink-0">
        <div className="sv-logo-slot h-11 sm:h-14 flex items-center transition group-hover:scale-105"><img src="/assets/lp/images/logo-storie-vault.webp" alt="Storie Vault" className="sv-logo-img h-full w-auto object-contain drop-shadow" /></div>
      </a>

      <div className="flex items-center gap-4">
        <a href="#stories" className="hidden md:inline-block text-sm text-slate-300 hover:text-white transition">Stories</a>
        <a href="#features" className="hidden md:inline-block text-sm text-slate-300 hover:text-white transition">Features</a>
        <a href="#how-it-works" className="hidden lg:inline-block text-sm text-slate-300 hover:text-white transition">How It Works</a>

        {/* Sign In Tab -> https://storievault.com/login | Sign Up Tab -> https://storievault.com/register */}
        <nav aria-label="Account navigation" className="inline-flex items-center p-1 rounded-full bg-vault-900 border border-white/15 shadow-inner">
          <a href={loginUrl}
             className="px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold text-slate-300 hover:text-white hover:bg-white/5 transition">
            Sign In
          </a>
          <a href={signupUrl}
             className="px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 transition transform hover:-translate-y-0.5 active:scale-95">
            Sign Up
          </a>
        </nav>
      </div>
    </div>
  </header>

  {/* Hero Section */}
  <section id="top" className="relative overflow-hidden pt-10 pb-16 sm:pt-16 sm:pb-24">
    <div className="pointer-events-none absolute -top-24 left-1/3 w-[640px] h-[360px] bg-indigo-600/20 blur-[130px] rounded-full"></div>

    <div className="relative max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
      {/* Left Column */}
      <div className="lg:col-span-7 text-center lg:text-left">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs sm:text-sm text-amber-300 font-medium mb-5">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
          Independent Writers &amp; Passionate Readers
        </div>

        <h1 className="font-serif text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight text-white leading-[1.1] mb-5">
          Where Every Story <span className="text-white">Leaves a Mark.</span>
        </h1>

        <p className="max-w-2xl mx-auto lg:mx-0 text-base sm:text-lg text-slate-300 leading-relaxed mb-7">
          Create, read, reimagine, and publish original stories in one connected community. Develop your voice with <strong className="text-white">Co/Script</strong>, team up with artists via <strong className="text-white">Co/Create</strong>, and publish without needing a traditional deal.
        </p>

        {/* Animated Role Tabs Box */}
        <div className="max-w-xl mx-auto lg:mx-0 bg-vault-900/95 border border-white/10 rounded-2xl p-4 sm:p-5 shadow-2xl mb-6">
          <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-3">Choose how you want to start:</p>

          <div className="tab-track grid grid-cols-3 bg-vault-950/80 border border-white/10 rounded-xl p-1 mb-4" id="role-tabs">
            <div className="tab-pill" style={rolePillStyle} />
            {['writer','reader','both'].map((role) => (
              <button
                key={role}
                type="button"
                ref={(el) => { roleBtnRefs.current[role] = el; }}
                onClick={() => setSelectedRole(role)}
                className={`tab-btn py-2.5 px-2 rounded-lg text-xs sm:text-sm font-semibold ${selectedRole === role ? 'active text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {role === 'writer' ? '✍️ Write' : role === 'reader' ? '📖 Read' : '✨ Both'}
              </button>
            ))}
          </div>

          <p className="text-sm text-slate-300 mb-4 min-h-[42px] flex items-center justify-center lg:justify-start">
            <span className="animate-swap" dangerouslySetInnerHTML={{ __html: roleDescriptions[selectedRole] }} />
          </p>

          <button type="button" onClick={() => openSignupModal("hero_signup")}
             className="w-full inline-flex items-center justify-center gap-2 px-7 py-4 rounded-xl text-base font-bold bg-amber-500 hover:bg-amber-400 text-white shadow-lg shadow-amber-500/20 transition transform hover:-translate-y-0.5 active:scale-[0.99]">
            Create Your Account
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7l5 5m0 0l-5 5m5-5H6"/></svg>
          </button>
          <p className="text-xs text-slate-400 mt-3 text-center">
            Instant member access • Takes under 60 seconds •
            <a href={loginUrl} className="text-indigo-300 hover:text-indigo-200 underline">Already a member? Sign In</a>
          </p>
        </div>
      </div>

      {/* Right Column: Real Storie Vault Artwork */}
      <div className="lg:col-span-5 relative">
        <div className="relative rounded-3xl overflow-hidden border border-white/15 bg-vault-900 shadow-2xl float-visual">
          <img src="/assets/lp/images/banner-left-01.png"
               alt="Storie Vault creative storytelling showcase"
               className="w-full h-[320px] sm:h-[400px] object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-vault-950 via-vault-950/30 to-transparent"></div>

          {/* Top-Right Watermark Logo Badge */}
          <div className="sv-logo-slot absolute top-4 right-4 h-10 bg-vault-950/80 backdrop-blur-md border border-white/15 rounded-xl px-2.5 py-1.5 flex items-center shadow-lg"><img src="/assets/lp/images/logo-storie-vault.webp" alt="Storie Vault" className="sv-logo-img h-full w-auto object-contain drop-shadow" /></div>

          {/* Overlay Story Preview Card */}
          <div className="absolute bottom-4 inset-x-4 bg-vault-950/85 backdrop-blur-md border border-white/15 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 text-[11px] font-semibold">
                Story of the Month
              </span>
              <span className="text-[11px] text-slate-400">Curated Library</span>
            </div>
            <p className="font-serif text-lg font-bold text-white">The Fog at Willow Moor</p>
            <p className="text-xs text-slate-300 line-clamp-2 mt-1">
              “The village of Fallow End never expected to make the papers… honey-colored cottages with mossy slate roofs…”
            </p>
          </div>
        </div>

        {/* Floating Thumbnail Preview */}
        <div className="hidden sm:flex items-center gap-3 absolute -bottom-20 -left-6 bg-vault-900/95 backdrop-blur-md border border-indigo-500/30 rounded-2xl p-3 shadow-2xl">
          <img src="/assets/lp/images/5529HtBych0MDlcN2O5jBlzNDlCJFgcWxrJqvqiS.png"
               alt="Storie Vault Fantasy Cover"
               className="w-12 h-14 rounded-lg object-cover border border-white/10" />
          <div>
            <p className="text-xs font-bold text-white">20+ Curated Genres</p>
            <p className="text-[11px] text-indigo-300">Fantasy • Sci-Fi • Romance • Mystery</p>
          </div>
        </div>
      </div>
    </div>
  </section>

  {/* Visual Stories & Covers Showcase */}
  <section id="stories" className="py-14 border-y border-white/10 bg-vault-900/45">
    <div className="max-w-6xl mx-auto px-4 sm:px-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 reveal">
        <div>
          <p className="text-xs uppercase tracking-widest text-amber-300 font-semibold mb-2">Inside Storie Vault</p>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white">Stories &amp; Worlds Waiting for You</h2>
        </div>
        <a href={signupUrl} className="text-sm font-semibold text-indigo-300 hover:text-indigo-200 transition self-start sm:self-auto">
          Unlock Full Library →
        </a>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        <a href={signupUrl} className="reveal block group rounded-2xl overflow-hidden bg-vault-900 border border-white/10 hover:border-indigo-500/50 transition">
          <div className="relative h-56 overflow-hidden">
            <img src="/assets/lp/images/5529HtBych0MDlcN2O5jBlzNDlCJFgcWxrJqvqiS.png"
                 alt="Epic Fantasy Stories on Storie Vault"
                 className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
            <div className="absolute inset-0 bg-gradient-to-t from-vault-900 via-transparent to-transparent"></div>
            <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-indigo-600/90 text-white text-xs font-semibold">Fantasy</span>
          </div>
          <div className="p-5">
            <h3 className="font-serif text-xl font-bold text-white mb-2">Beyond the Last Map</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-4">
              Explore original fantasy realms—from world-shattering quests to quiet tales of enchanted villages.
            </p>
            <span className="text-xs font-bold text-amber-300 group-hover:underline">Read &amp; Reimagine →</span>
          </div>
        </a>

        <a href={signupUrl} className="reveal block group rounded-2xl overflow-hidden bg-vault-900 border border-white/10 hover:border-indigo-500/50 transition" style={{ transitionDelay: '80ms' }}>
          <div className="relative h-56 overflow-hidden">
            <img src="/assets/lp/images/dHWcZkMYQNmgMn8aA2hsQNIuLxGvbpjvi1r0D6XT.webp"
                 alt="Custom Prompt Generator & Mystery Stories on Storie Vault"
                 className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
            <div className="absolute inset-0 bg-gradient-to-t from-vault-900 via-transparent to-transparent"></div>
            <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-purple-600/90 text-white text-xs font-semibold">Mystery &amp; Custom Prompts</span>
          </div>
          <div className="p-5">
            <h3 className="font-serif text-xl font-bold text-white mb-2">Stories Shaped by You</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-4">
              Use our Custom Prompt Story Generator to describe a mood, clue, or twist—or dive into gripping mysteries.
            </p>
            <span className="text-xs font-bold text-amber-300 group-hover:underline">Try Prompt Generator →</span>
          </div>
        </a>

        <a href={signupUrl} className="reveal block group rounded-2xl overflow-hidden bg-vault-900 border border-white/10 hover:border-indigo-500/50 transition" style={{ transitionDelay: '160ms' }}>
          <div className="relative h-56 overflow-hidden">
            <img src="/assets/lp/images/banner-left-01.png"
                 alt="Craft Your Story in Your Own Way on Storie Vault"
                 className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
            <div className="absolute inset-0 bg-gradient-to-t from-vault-900 via-transparent to-transparent"></div>
            <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-amber-500/90 text-slate-950 text-xs font-bold">Write &amp; Publish</span>
          </div>
          <div className="p-5">
            <h3 className="font-serif text-xl font-bold text-white mb-2">Craft Your Story, Your Way</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-4">
              Draft with Co/Script, collaborate with artists in Co/Create, and share your narrative with readers worldwide.
            </p>
            <span className="text-xs font-bold text-amber-300 group-hover:underline">Start Publishing →</span>
          </div>
        </a>
      </div>

      {/* Reader Reviews */}
      <div className="grid md:grid-cols-2 gap-4 mt-8 reveal">
        <div className="bg-vault-950/80 border border-white/10 rounded-2xl p-5">
          <p className="text-sm italic text-slate-300 leading-relaxed">
            “A chilling, atmospheric mystery that kept me guessing until the final page. ‘Death At Fallow End’ is a must-read for fans of classic British crime fiction.”
          </p>
          <p className="text-xs font-semibold text-amber-300 mt-3">— Storie Vault Reader Review</p>
        </div>
        <div className="bg-vault-950/80 border border-white/10 rounded-2xl p-5">
          <p className="text-sm italic text-slate-300 leading-relaxed">
            “I couldn’t put it down. The setting is haunting, the characters are deeply layered, and the twists just keep coming.”
          </p>
          <p className="text-xs font-semibold text-amber-300 mt-3">— James Holloway, Author of The Ashcroft Files</p>
        </div>
      </div>
    </div>
  </section>

  {/* Animated Tabbed Feature Showcase */}
  <section id="features" className="py-16 sm:py-24">
    <div className="max-w-6xl mx-auto px-4 sm:px-6">
      <div className="text-center max-w-2xl mx-auto mb-10 reveal">
        <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white mb-4">Built to Support Your Voice—Not Replace It</h2>
        <p className="text-slate-300 text-base">Switch tabs below to explore tools crafted for storytellers, readers, and collaborative worlds.</p>
      </div>

      <div className="flex justify-center mb-10 reveal">
        <div className="tab-track inline-grid grid-cols-3 bg-vault-900 border border-white/10 rounded-xl p-1 shadow-lg" id="feature-tabs">
          <div className="tab-pill" style={featurePillStyle} />
          {[
            ['all', 'All Features'],
            ['writers', 'For Writers'],
            ['readers', 'For Readers'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              ref={(el) => { featureBtnRefs.current[key] = el; }}
              onClick={() => setFeatureFilter(key)}
              className={`tab-btn px-4 sm:px-6 py-2.5 rounded-lg text-xs sm:text-sm font-semibold ${featureFilter === key ? 'active text-white' : 'text-slate-400 hover:text-slate-200'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6" id="feature-grid">
        <div data-category="writers" className={`feature-card reveal ${featureFilter === 'all' || featureFilter === 'writers' ? '' : 'hidden'} bg-vault-900 border border-white/10 rounded-2xl p-6 hover:border-indigo-500/50 hover:-translate-y-1 transition duration-300`}>
          <div className="w-11 h-11 rounded-xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center text-xl mb-4">📝</div>
          <h3 className="text-lg font-bold text-white mb-2">Co/Script Story Studio</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Develop a story from your initial idea with structured tools and optional AI assistance for grammar and pacing—keeping your unique voice front and center.
          </p>
        </div>

        <div data-category="writers" className={`feature-card reveal ${featureFilter === 'all' || featureFilter === 'writers' ? '' : 'hidden'} bg-vault-900 border border-white/10 rounded-2xl p-6 hover:border-indigo-500/50 hover:-translate-y-1 transition duration-300`}>
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center text-xl mb-4">🎨</div>
          <h3 className="text-lg font-bold text-white mb-2">Co/Create Multimedia Program</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Connect with artists, musicians, and designers to expand your written chapters into a richer, multimedia storytelling experience.
          </p>
        </div>

        <div data-category="readers" className={`feature-card reveal ${featureFilter === 'all' || featureFilter === 'readers' ? '' : 'hidden'} bg-vault-900 border border-white/10 rounded-2xl p-6 hover:border-indigo-500/50 hover:-translate-y-1 transition duration-300`}>
          <div className="w-11 h-11 rounded-xl bg-purple-500/15 text-purple-400 flex items-center justify-center text-xl mb-4">⚡</div>
          <h3 className="text-lg font-bold text-white mb-2">Custom Prompt Generator</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Craving a specific mood, scenario, or twist? Describe what you want to explore and generate custom story prompts on demand.
          </p>
        </div>

        <div data-category="writers" className={`feature-card reveal ${featureFilter === 'all' || featureFilter === 'writers' ? '' : 'hidden'} relative bg-vault-900 border border-white/10 rounded-2xl p-6 hover:border-indigo-500/50 hover:-translate-y-1 transition duration-300`}>
          <span className="absolute top-4 right-4 rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-950">Coming Soon</span>
          <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center text-xl mb-4">🏆</div>
          <h3 className="text-lg font-bold text-white mb-2">Writing Contests &amp; Discovery</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            New and established writers can enter platform contests to showcase their stories organically—without relying on pay-to-play algorithms.
          </p>
        </div>

        <div data-category="readers" className={`feature-card reveal ${featureFilter === 'all' || featureFilter === 'readers' ? '' : 'hidden'} bg-vault-900 border border-white/10 rounded-2xl p-6 hover:border-indigo-500/50 hover:-translate-y-1 transition duration-300`}>
          <div className="w-11 h-11 rounded-xl bg-pink-500/15 text-pink-400 flex items-center justify-center text-xl mb-4">💬</div>
          <h3 className="text-lg font-bold text-white mb-2">Interactive Reimagined Stories</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Readers don’t just scroll silently—follow your favorite authors, join ongoing story conversations, and help shape tales as they unfold.
          </p>
        </div>

        <div data-category="writers" className={`feature-card reveal ${featureFilter === 'all' || featureFilter === 'writers' ? '' : 'hidden'} bg-vault-900 border border-white/10 rounded-2xl p-6 hover:border-indigo-500/50 hover:-translate-y-1 transition duration-300`}>
          <div className="w-11 h-11 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center text-xl mb-4">💎</div>
          <h3 className="text-lg font-bold text-white mb-2">Built-In Monetization Paths</h3>
          <p className="text-sm text-slate-300 leading-relaxed">
            Grow your audience with built-in social tools and unlock creator revenue opportunities through subscriptions.
          </p>
        </div>
      </div>
    </div>
  </section>

  {/* How It Works */}
  <section id="how-it-works" className="py-16 bg-vault-900/60 border-y border-white/10">
    <div className="max-w-5xl mx-auto px-4 sm:px-6">
      <div className="text-center mb-12 reveal">
        <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white mb-3">Start Your Journey in 3 Steps</h2>
        <p className="text-slate-300">No gatekeepers. No massive following required to begin.</p>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="text-center reveal">
          <div className="w-12 h-12 mx-auto rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-lg mb-4 shadow-lg shadow-indigo-600/30">1</div>
          <h3 className="text-lg font-bold text-white mb-2">Create Your Account</h3>
          <p className="text-sm text-slate-300">Enter your details, choose your membership plan, and unlock immediate access to the Storie Vault library and studio.</p>
        </div>

        <div className="text-center reveal" style={{ transitionDelay: '80ms' }}>
          <div className="w-12 h-12 mx-auto rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-lg mb-4 shadow-lg shadow-indigo-600/30">2</div>
          <h3 className="text-lg font-bold text-white mb-2">Explore, Write or Reimagine</h3>
          <p className="text-sm text-slate-300">Dive into curated genres, use the custom prompt generator, or start drafting your own original series in Co/Script.</p>
        </div>

        <div className="text-center reveal" style={{ transitionDelay: '160ms' }}>
          <div className="w-12 h-12 mx-auto rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-lg mb-4 shadow-lg shadow-indigo-600/30">3</div>
          <h3 className="text-lg font-bold text-white mb-2">Publish &amp; Grow Together</h3>
          <p className="text-sm text-slate-300">Collaborate through Co/Create, build loyal readers, enter contests, and unlock creator monetization as you grow.</p>
        </div>
      </div>

      <div className="text-center mt-12 reveal">
        <a href={signupUrl}
           className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl text-base font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20 transition transform hover:-translate-y-0.5 active:scale-95">
          Sign Up on Storie Vault Now
        </a>
      </div>
    </div>
  </section>

  {/* FAQ Section */}
  <section className="py-16 sm:py-20">
    <div className="max-w-3xl mx-auto px-4 sm:px-6 reveal">
      <h2 className="font-serif text-3xl font-bold text-center text-white mb-10">Frequently Asked Questions</h2>

      <div className="space-y-4">
        <details className="group bg-vault-900 border border-white/10 rounded-xl p-5" open>
          <summary className="flex items-center justify-between cursor-pointer font-semibold text-white list-none">
            <span>What is included with a Storie Vault subscription?</span>
            <span className="text-indigo-400 group-open:rotate-45 transition duration-300 text-xl">+</span>
          </summary>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            Your subscription unlocks full access to our curated multi-genre story library, the Co/Script writing studio, the Custom Prompt Generator, writing contests, and the Co/Create collaboration community.
          </p>
        </details>

        <details className="group bg-vault-900 border border-white/10 rounded-xl p-5">
          <summary className="flex items-center justify-between cursor-pointer font-semibold text-white list-none">
            <span>Do I need a publishing deal or large following to publish?</span>
            <span className="text-indigo-400 group-open:rotate-45 transition duration-300 text-xl">+</span>
          </summary>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            Not at all. Storie Vault is built so independent writers at every stage can publish their stories, enter contests for visibility, and build an audience organically.
          </p>
        </details>

        <details className="group bg-vault-900 border border-white/10 rounded-xl p-5">
          <summary className="flex items-center justify-between cursor-pointer font-semibold text-white list-none">
            <span>Does Storie Vault use AI to replace writers?</span>
            <span className="text-indigo-400 group-open:rotate-45 transition duration-300 text-xl">+</span>
          </summary>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            No. Storie Vault is built around the belief that every great story starts with a real person. AI tools inside Co/Script are optional helpers for tasks like grammar and structure—supporting your voice rather than replacing it.
          </p>
        </details>

        <details className="group bg-vault-900 border border-white/10 rounded-xl p-5">
          <summary className="flex items-center justify-between cursor-pointer font-semibold text-white list-none">
            <span>Can writers earn money on the platform?</span>
            <span className="text-indigo-400 group-open:rotate-45 transition duration-300 text-xl">+</span>
          </summary>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            As you grow your audience, Storie Vault supports multiple monetization paths including subscriptions, ad revenue, merchandise, and licensing opportunities—all within one platform.
          </p>
        </details>
      </div>
    </div>
  </section>

  {/* Final CTA */}
  <section id="final-cta" className="py-16 px-4 sm:px-6 reveal">
    <div className="max-w-4xl mx-auto rounded-3xl overflow-hidden relative border border-indigo-500/30 p-8 sm:p-12 text-center shadow-2xl">
      <img src="/assets/lp/images/banner-left-01.png" alt="" className="absolute inset-0 w-full h-full object-cover opacity-20" />
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/90 via-vault-900/95 to-amber-950/80"></div>

      <div className="relative z-10">
        <div className="sv-logo-slot h-12 flex justify-center mb-4"><img src="/assets/lp/images/logo-storie-vault.webp" alt="Storie Vault" className="sv-logo-img h-full w-auto object-contain drop-shadow" /></div>
        <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white mb-4">Your Next Favorite Story Starts Here.</h2>
        <p className="text-slate-300 max-w-xl mx-auto mb-8">
          Join writers, artists, and readers turning first drafts into unforgettable worlds. Create your Storie Vault account today.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <a href={signupUrl}
             className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl text-base font-bold bg-white text-vault-950 hover:bg-slate-100 shadow-xl transition transform hover:-translate-y-0.5 active:scale-95">
            Sign Up at StorieVault.com
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7l5 5m0 0l-5 5m5-5H6"/></svg>
          </a>
          <a href={loginUrl}
             className="w-full sm:w-auto inline-flex items-center justify-center px-6 py-4 rounded-xl text-sm font-semibold border border-white/25 text-white hover:bg-white/10 transition">
            Sign In
          </a>
        </div>
      </div>
    </div>
  </section>

  {/* Footer */}
  <footer className="border-t border-white/10 py-8 text-center text-xs text-slate-500">
    <div className="max-w-6xl mx-auto px-4 flex flex-col items-center gap-3">
      <div className="sv-logo-slot h-10 flex items-center justify-center opacity-90"><img src="/assets/lp/images/logo-storie-vault.webp" alt="Storie Vault" className="sv-logo-img h-full w-auto object-contain drop-shadow" /></div>
      <p>
        © 2026 Storie Vault •
        <a href={signupUrl} className="hover:text-slate-300 underline">Sign Up</a> •
        <a href={loginUrl} className="hover:text-slate-300 underline">Sign In</a> •
        <a href="/" className="hover:text-slate-300 underline">storievault.com</a>
      </p>
    </div>
  </footer>

  {/* Sticky Mobile Bottom CTA Bar */}
  <div className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-vault-950/95 backdrop-blur-md border-t border-white/10 p-3 flex gap-2">
    <a href={loginUrl}
       className="px-4 py-3.5 rounded-xl text-sm font-semibold border border-white/15 bg-vault-900 text-slate-200 flex items-center justify-center">
      Sign In
    </a>
    <a href={signupUrl}
       className="flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl text-sm font-bold bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 active:scale-[0.99] transition">
      Sign Up — Join Storie Vault
    </a>
  </div>

  {/* Subtle Floating Engagement Toast Pop-up (Desktop) */}
  <div id="floating-toast" className={`toast-popup hidden md:flex fixed bottom-6 left-6 z-40 max-w-sm bg-vault-900/95 backdrop-blur-md border border-indigo-500/40 rounded-2xl p-3.5 shadow-2xl items-center gap-3 ${toastVisible ? 'show' : ''}`}>
    <img src="/assets/lp/images/dHWcZkMYQNmgMn8aA2hsQNIuLxGvbpjvi1r0D6XT.webp"
         alt="Storie Vault"
         className="w-12 h-14 shrink-0 rounded-xl object-cover border border-white/10" />
    <div className="flex-1">
      <p className="text-sm font-semibold text-white">Ready to start your story?</p>
      <p className="text-xs text-slate-300 mt-0.5 mb-2">Unlock Co/Script, custom prompts &amp; curated genres today.</p>
      <a href={signupUrl} className="text-xs font-bold text-amber-300 hover:text-amber-200 underline underline-offset-2">
        Sign Up Now →
      </a>
    </div>
    <button type="button" onClick={dismissToast} aria-label="Dismiss notification" className="self-start text-slate-400 hover:text-white text-lg leading-none px-1">&times;</button>
  </div>

  {/* =========================================================
       SIGN UP / SIGN IN POP-UP MODAL
  ========================================================== */}
  <div id="signup-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"
       onClick={(e) => { if (e.target === e.currentTarget) closeSignupModal(); }}
       className={`modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm ${modalOpen ? 'open' : ''}`}>

    <div className="modal-panel relative w-full max-w-md bg-vault-900 border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto">
      <button type="button" onClick={closeSignupModal} aria-label="Close pop-up"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center transition">
        ✕
      </button>

      {/* Modal Brand Header */}
      <div className="text-center mb-4">
        <div className="sv-logo-slot h-12 flex justify-center mb-3"><img src="/assets/lp/images/logo-storie-vault.webp" alt="Storie Vault" className="sv-logo-img h-full w-auto object-contain drop-shadow" /></div>

        {/* Direct Embedded Links on Sign Up & Sign In Tabs */}
        <div className="tab-track grid grid-cols-2 bg-vault-950/90 border border-white/10 rounded-xl p-1 mb-4" id="modal-auth-tabs">
          <div className="tab-pill"></div>
          <a href={signupUrl}
             className="tab-btn active py-2 rounded-lg text-xs sm:text-sm font-semibold text-white text-center">
            Sign Up
          </a>
          <a href={loginUrl}
             className="tab-btn py-2 rounded-lg text-xs sm:text-sm font-semibold text-slate-400 hover:text-white text-center">
            Sign In
          </a>
        </div>

        <span className="inline-block px-3 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 text-xs font-semibold mb-2">
          {roleLabels[selectedRole]}
        </span>
        <h3 id="modal-title" className="font-serif text-2xl sm:text-3xl font-bold text-white">Create Your Account</h3>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">Start writing, reading &amp; reimagining on Storie Vault.</p>
      </div>

      {/* Quick Start Form -> Submits directly to https://storievault.com/register */}
      <form id="modal-signup-form" action={signupUrl} method="GET" className="space-y-3.5">
        <input type="hidden" name="lp_role" value={selectedRole} />

        <div>
          <label htmlFor="sv-fullname" className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">Full Name</label>
          <input id="sv-fullname" name="name" type="text" required placeholder="e.g. Elena Vance"
                 className="w-full px-4 py-2.5 rounded-xl bg-vault-950 border border-white/10 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-white placeholder-slate-500 text-sm outline-none transition" />
        </div>

        <div>
          <label htmlFor="sv-username" className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">Username</label>
          <input id="sv-username" name="username" type="text" required minLength="3" placeholder="e.g. writer123"
                 className="w-full px-4 py-2.5 rounded-xl bg-vault-950 border border-white/10 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-white placeholder-slate-500 text-sm outline-none transition" />
        </div>

        <div>
          <label htmlFor="sv-email" className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">Email Address</label>
          <input id="sv-email" name="email" type="email" required placeholder="you@example.com"
                 className="w-full px-4 py-2.5 rounded-xl bg-vault-950 border border-white/10 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-white placeholder-slate-500 text-sm outline-none transition" />
        </div>

        <button type="submit"
                className="w-full py-3.5 rounded-xl text-sm sm:text-base font-bold bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white shadow-lg shadow-indigo-600/30 transition transform active:scale-[0.99]">
          Continue to Sign Up →
        </button>

        <p className="text-[11px] text-center text-slate-400 leading-relaxed">
          Unlock full member access. By signing up, you agree to Storie Vault’s Terms &amp; Privacy Policy.
        </p>
      </form>

      <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between text-xs">
        <a href={signupUrl} className="text-indigo-300 hover:text-indigo-200 underline underline-offset-2">
          storievault.com/register →
        </a>
        <a href={loginUrl} className="text-amber-300 hover:text-amber-200 underline underline-offset-2">
          Sign In →
        </a>
      </div>
    </div>
  </div>

  
      </div>
    </>
  );
}
