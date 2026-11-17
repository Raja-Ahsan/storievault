import React from "react";
import { Head, Link } from "@inertiajs/react";
import Layout from "@/Layouts/Layout";
import { Icons } from "@/utils/icons";
import "@/assets/styles/subscription-success.css";

const formatMoney = (cents, currency = "USD") => {
    if (cents === null || cents === undefined || Number.isNaN(Number(cents))) {
        return "—";
    }
    const value = Number(cents) / 100;
    try {
        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: currency || "USD",
        }).format(value);
    } catch (_) {
        return `$${value.toFixed(2)}`;
    }
};

const formatDate = (timestamp) => {
    if (!timestamp) return "—";
    return new Date(timestamp * 1000).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
    });
};

const safeRoute = (routeName, fallback = "#") => {
    try {
        if (typeof route === "function") {
            return route(routeName);
        }
    } catch (_) {
        // fall through
    }
    return fallback;
};

const SubscriptionSuccess = ({
    package: packageData,
    subscription,
    payment,
    user,
    error,
}) => {
    if (error) {
        return (
            <Layout headerClass="inner-header">
                <Head title="Payment Verification" />
                <section className="sv-success-page">
                    <div className="sv-success-error">
                        <div className="sv-success-icon" style={{ background: "#9b2c2c" }}>
                            !
                        </div>
                        <h2>Payment could not be verified</h2>
                        <p>{error}</p>
                        <div className="sv-success-actions">
                            <Link href={safeRoute("packages", "/packages")} className="sv-success-cta">
                                Back to Packages
                            </Link>
                            <Link
                                href={safeRoute("user-dashboard.user.dashboard", "/user-dashboard")}
                                className="sv-success-secondary"
                            >
                                Go to Dashboard
                            </Link>
                        </div>
                    </div>
                </section>
            </Layout>
        );
    }

    const currency = payment?.currency || "USD";
    const intervalLabel = payment?.interval_label || packageData?.interval || "month";
    const amountPaid = payment?.amount_paid_cents;
    const original = payment?.original_cents ?? packageData?.price_cents;
    const nextAmount = payment?.next_billing_cents ?? original;
    const discountLines = payment?.discount_lines || [];

    return (
        <Layout headerClass="inner-header">
            <Head title="Subscription Confirmed" />
            <section className="sv-success-page">
                <div className="sv-success-shell">
                    <div className="sv-success-hero">
                        <div className="sv-success-icon" aria-hidden="true">
                            ✓
                        </div>
                        <p className="sv-success-kicker">StorieVault Membership</p>
                        <h1 className="sv-success-title">You&apos;re all set</h1>
                        <p className="sv-success-lead">
                            Welcome{user?.name ? `, ${user.name}` : ""}. Your subscription is active and
                            ready — start writing, publishing, and exploring community stories.
                        </p>
                    </div>

                    <div className="sv-success-grid">
                        <article className="sv-success-card">
                            <div className="sv-success-card-header">Payment summary</div>
                            <div className="sv-success-card-body">
                                <div className="sv-success-row">
                                    <span>Package</span>
                                    <strong>{packageData?.name || "Subscription"}</strong>
                                </div>
                                <div className="sv-success-row">
                                    <span>Billing</span>
                                    <strong className="text-capitalize">{intervalLabel}</strong>
                                </div>
                                <div className="sv-success-row">
                                    <span>Original price</span>
                                    <strong>{formatMoney(original, currency)}</strong>
                                </div>

                                {discountLines.length === 0 && (
                                    <div className="sv-success-row">
                                        <span>Discounts</span>
                                        <strong>None</strong>
                                    </div>
                                )}

                                {discountLines.map((line, index) => (
                                    <div className="sv-success-row" key={`${line.label}-${index}`}>
                                        <span>
                                            {line.label}
                                            {line.percent ? ` (${line.percent}% off)` : ""}
                                            {line.source === "promo" ? " · promo" : ""}
                                            {line.source === "package" ? " · package" : ""}
                                        </span>
                                        <strong>
                                            -{formatMoney(line.amount_off_cents, currency)}
                                        </strong>
                                    </div>
                                ))}

                                <div className="sv-success-row emphasis">
                                    <span>Amount paid today</span>
                                    <strong>{formatMoney(amountPaid, currency)}</strong>
                                </div>

                                <div className="sv-success-row">
                                    <span>Next billing amount</span>
                                    <strong>{formatMoney(nextAmount, currency)}</strong>
                                </div>
                                <div className="sv-success-row">
                                    <span>Next billing date</span>
                                    <strong>{formatDate(subscription?.current_period_end || payment?.next_billing_at)}</strong>
                                </div>

                            </div>
                        </article>

                        <article className="sv-success-card">
                            <div className="sv-success-card-header">Subscription details</div>
                            <div className="sv-success-card-body">
                                <div className="sv-success-row">
                                    <span>Member</span>
                                    <strong>
                                        {user?.name || "—"}
                                        <div style={{ fontWeight: 500, color: "#6b6258", fontSize: 12 }}>
                                            {user?.email}
                                        </div>
                                    </strong>
                                </div>
                                <div className="sv-success-row">
                                    <span>Status</span>
                                    <strong>
                                        <span className="sv-success-badge">
                                            {subscription?.status || "active"}
                                        </span>
                                    </strong>
                                </div>
                                <div className="sv-success-row">
                                    <span>Started</span>
                                    <strong>{formatDate(subscription?.current_period_start || payment?.started_at)}</strong>
                                </div>
                                <div className="sv-success-row">
                                    <span>Daily word limit</span>
                                    <strong>
                                        {packageData?.words_limit
                                            ? Number(packageData.words_limit).toLocaleString()
                                            : "Unlimited"}
                                    </strong>
                                </div>
                                <div className="sv-success-row">
                                    <span>Monthly stories</span>
                                    <strong>
                                        {packageData?.stories_limit
                                            ? Number(packageData.stories_limit).toLocaleString()
                                            : "Unlimited"}
                                    </strong>
                                </div>
                                {payment?.local_coupon_code && (
                                    <div className="sv-success-row">
                                        <span>Promo used</span>
                                        <strong>{payment.local_coupon_code}</strong>
                                    </div>
                                )}
                            </div>
                        </article>
                    </div>

                    <div className="sv-success-actions">
                        <a
                            href={safeRoute("user-dashboard.user.dashboard", "/user-dashboard")}
                            className="sv-success-cta"
                        >
                            <Icons.Dashboard />
                            Go to Dashboard
                        </a>
                        <Link href={safeRoute("packages", "/packages")} className="sv-success-secondary">
                            View packages
                        </Link>
                    </div>
                </div>
            </section>
        </Layout>
    );
};

export default SubscriptionSuccess;
