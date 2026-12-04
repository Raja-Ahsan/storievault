import { Head } from '@inertiajs/react';
import { useEffect } from 'react';
import markup from './Lp/markup.html?raw';
import { initLpPage } from './Lp/main';

const BODY_CLASSES = [
    'bg-vault-950',
    'text-slate-100',
    'font-sans',
    'antialiased',
    'selection:bg-indigo-500',
    'selection:text-white',
    'pb-20',
    'md:pb-0',
];

function loadStylesheet(href) {
    if (document.querySelector(`link[data-lp-asset="${href}"]`)) {
        return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.dataset.lpAsset = href;
        link.onload = () => resolve();
        link.onerror = () => reject(new Error(`Failed to load ${href}`));
        document.head.appendChild(link);
    });
}

function loadScript(src) {
    return new Promise((resolve, reject) => {
        if (document.querySelector(`script[data-lp-asset="${src}"]`)) {
            resolve();
            return;
        }

        const script = document.createElement('script');
        script.src = src;
        script.dataset.lpAsset = src;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.body.appendChild(script);
    });
}

export default function Lp() {
    useEffect(() => {
        const htmlEl = document.documentElement;
        const bodyEl = document.body;
        const previousHtmlClass = htmlEl.className;
        const previousBodyClass = bodyEl.className;

        htmlEl.classList.add('scroll-smooth');
        bodyEl.classList.remove('tertiary-font');
        BODY_CLASSES.forEach((cls) => bodyEl.classList.add(cls));

        let cancelled = false;
        let cleanupInteractions = null;

        (async () => {
            try {
                await Promise.all([
                    loadStylesheet('/assets/lp/css/fonts.css'),
                    loadStylesheet('/assets/lp/css/styles.css'),
                ]);
                await loadScript('/assets/lp/js/tailwind.js');
                await loadScript('/assets/lp/js/tailwind-config.js');
                if (cancelled) return;
                cleanupInteractions = initLpPage();
            } catch (error) {
                console.error(error);
            }
        })();

        return () => {
            cancelled = true;
            cleanupInteractions?.();
            htmlEl.className = previousHtmlClass;
            bodyEl.className = previousBodyClass;
        };
    }, []);

    return (
        <>
            <Head title="Where Every Story Leaves a Mark">
                <meta
                    head-key="lp-description"
                    name="description"
                    content="Join Storie Vault. Write with Co/Script, collaborate with artists via Co/Create, explore curated genres, and publish original stories."
                />
                <meta
                    head-key="lp-og-title"
                    property="og:title"
                    content="Storie Vault — Where Every Story Leaves a Mark"
                />
                <meta
                    head-key="lp-og-description"
                    property="og:description"
                    content="Create, read, reimagine, and publish original stories in one connected community. Sign up for membership today."
                />
                <meta
                    head-key="lp-og-image"
                    property="og:image"
                    content="/assets/lp/images/banner-left-01.png"
                />
                <meta head-key="lp-og-type" property="og:type" content="website" />
                <meta head-key="lp-og-url" property="og:url" content="https://storievault.com/lp" />
                <link
                    head-key="lp-icon"
                    rel="icon"
                    type="image/webp"
                    href="/assets/lp/images/logo-storie-vault.webp"
                />
            </Head>

            <div id="lp-page" className="lp-page" dangerouslySetInnerHTML={{ __html: markup }} />
        </>
    );
}
