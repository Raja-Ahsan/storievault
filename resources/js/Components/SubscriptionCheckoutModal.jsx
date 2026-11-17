import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import {
    Elements,
    PaymentElement,
    useElements,
    useStripe,
} from "@stripe/react-stripe-js";
import { router } from "@inertiajs/react";
import "@/assets/styles/subscription-checkout.css";

const formatMoney = (cents) => {
    const value = Number(cents || 0) / 100;
    return `$${value.toFixed(2)}`;
};

const csrfToken = () =>
    document.querySelector('meta[name="csrf-token"]')?.getAttribute("content") ||
    window.csrfToken ||
    "";

const appearance = {
    theme: "stripe",
    variables: {
        colorPrimary: "#fea257",
        colorBackground: "#ffffff",
        colorText: "#1f1914",
        colorDanger: "#9b2c2c",
        fontFamily: "Segoe UI, Tahoma, Geneva, Verdana, sans-serif",
        fontSizeBase: "14px",
        borderRadius: "10px",
        spacingUnit: "3px",
    },
    rules: {
        ".Input": {
            border: "1px solid rgba(43, 36, 28, 0.16)",
            boxShadow: "none",
        },
        ".Input:focus": {
            border: "1px solid #fea257",
            boxShadow: "0 0 0 3px rgba(254, 162, 87, 0.18)",
        },
        ".Label": {
            color: "#3d342b",
            fontWeight: "600",
        },
    },
};

function PaymentForm({
    amountDueCents,
    onError,
    returnUrl,
    processing,
    setProcessing,
}) {
    const stripe = useStripe();
    const elements = useElements();

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!stripe || !elements || processing) {
            return;
        }

        setProcessing(true);
        onError(null);

        const { error, paymentIntent } = await stripe.confirmPayment({
            elements,
            confirmParams: {
                return_url: returnUrl,
            },
            redirect: "if_required",
        });

        if (error) {
            onError(error.message || "Your payment could not be completed. Please try again.");
            setProcessing(false);
            return;
        }

        if (paymentIntent && ["succeeded", "processing"].includes(paymentIntent.status)) {
            window.location.href = returnUrl;
            return;
        }

        onError("Your payment is still processing. Please wait a moment and check your dashboard.");
        setProcessing(false);
    };

    return (
        <form onSubmit={handleSubmit}>
            <div className="sv-payment-shell">
                <PaymentElement
                    options={{
                        layout: "tabs",
                    }}
                />
            </div>
            <button
                type="submit"
                className="sv-pay-btn"
                disabled={!stripe || !elements || processing}
            >
                {processing
                    ? "Processing secure payment…"
                    : `Pay ${formatMoney(amountDueCents)} & Subscribe`}
            </button>
            <div className="sv-trust">
                <span>Encrypted checkout</span>
                <span>Powered by Stripe</span>
                <span>Cancel anytime in account settings</span>
            </div>
        </form>
    );
}

export default function SubscriptionCheckoutModal({
    open,
    pkg,
    authUser,
    publishableKey,
    isAuthLoading = false,
    onClose,
}) {
    const [discountCode, setDiscountCode] = useState("");
    const [appliedCode, setAppliedCode] = useState("");
    const [quote, setQuote] = useState(null);
    const [quoteError, setQuoteError] = useState(null);
    const [promoMessage, setPromoMessage] = useState(null);
    const [promoError, setPromoError] = useState(null);
    const [isQuoting, setIsQuoting] = useState(false);
    const [isValidating, setIsValidating] = useState(false);
    const [clientSecret, setClientSecret] = useState(null);
    const [subscriptionId, setSubscriptionId] = useState(null);
    const [returnUrl, setReturnUrl] = useState(null);
    const [paymentError, setPaymentError] = useState(null);
    const [isPreparingPayment, setIsPreparingPayment] = useState(false);
    const [isProcessingPayment, setIsProcessingPayment] = useState(false);
    const discountInputRef = useRef(null);
    const intentKeyRef = useRef("");

    const stripePromise = useMemo(() => {
        if (!publishableKey || String(publishableKey).includes("${")) {
            return null;
        }
        return loadStripe(publishableKey);
    }, [publishableKey]);

    const resetState = useCallback(() => {
        setDiscountCode("");
        setAppliedCode("");
        setQuote(null);
        setQuoteError(null);
        setPromoMessage(null);
        setPromoError(null);
        setClientSecret(null);
        setSubscriptionId(null);
        setReturnUrl(null);
        setPaymentError(null);
        setIsPreparingPayment(false);
        setIsProcessingPayment(false);
        intentKeyRef.current = "";
    }, []);

    const fetchQuote = useCallback(
        async (code = "") => {
            if (!pkg?.id) {
                return null;
            }

            setIsQuoting(true);
            setQuoteError(null);

            try {
                const response = await fetch("/stripe/subscription/quote", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: {
                        "Content-Type": "application/json",
                        Accept: "application/json",
                        "X-CSRF-TOKEN": csrfToken(),
                    },
                    body: JSON.stringify({
                        package_id: pkg.id,
                        discount_code: code || null,
                    }),
                });

                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.error || "Unable to load pricing.");
                }

                setQuote(data.quote);
                if (data.quote?.promo_error) {
                    setPromoError(data.quote.promo_error);
                    setPromoMessage(null);
                }
                return data.quote;
            } catch (error) {
                setQuoteError(error.message || "Unable to load pricing.");
                return null;
            } finally {
                setIsQuoting(false);
            }
        },
        [pkg?.id]
    );

    const preparePaymentElement = useCallback(
        async (code = "") => {
            if (!pkg?.id || (pkg.price_cents || 0) <= 0) {
                return;
            }

            const key = `${pkg.id}|${code || ""}`;
            if (intentKeyRef.current === key && clientSecret) {
                return;
            }

            setIsPreparingPayment(true);
            setPaymentError(null);

            try {
                const response = await fetch("/stripe/subscription/payment-element", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: {
                        "Content-Type": "application/json",
                        Accept: "application/json",
                        "X-CSRF-TOKEN": csrfToken(),
                    },
                    body: JSON.stringify({
                        package_id: pkg.id,
                        discount_code: code || null,
                    }),
                });

                const data = await response.json();

                if (response.status === 401) {
                    router.visit(route("login"));
                    return;
                }

                if (response.status === 419) {
                    setPaymentError("Your session has expired. Refreshing…");
                    setTimeout(() => window.location.reload(), 900);
                    return;
                }

                if (!response.ok) {
                    throw new Error(data.error || "Unable to prepare secure payment.");
                }

                if (data.free && data.redirect) {
                    window.location.href = data.redirect;
                    return;
                }

                intentKeyRef.current = key;
                setClientSecret(data.client_secret);
                setSubscriptionId(data.subscription_id);
                setReturnUrl(data.return_url);
                if (data.quote) {
                    setQuote(data.quote);
                }
            } catch (error) {
                intentKeyRef.current = "";
                setClientSecret(null);
                setPaymentError(error.message || "Unable to prepare secure payment.");
            } finally {
                setIsPreparingPayment(false);
            }
        },
        [pkg?.id, pkg?.price_cents, clientSecret]
    );

    useEffect(() => {
        if (!open) {
            resetState();
            return;
        }

        if (!pkg?.id || !authUser?.id) {
            return;
        }

        if ((pkg.price_cents || 0) === 0) {
            fetchQuote("");
            return;
        }

        fetchQuote("").then(() => preparePaymentElement(""));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, pkg?.id, authUser?.id]);

    const handleClose = () => {
        if (isProcessingPayment || isPreparingPayment) {
            return;
        }
        onClose();
    };

    const handleOverlayClick = (event) => {
        if (event.target === event.currentTarget) {
            handleClose();
        }
    };

    const handleApplyPromo = async () => {
        const code = discountCode.trim();
        if (!code) {
            setPromoError("Please enter a discount code");
            setPromoMessage(null);
            return;
        }

        setIsValidating(true);
        setPromoError(null);
        setPromoMessage(null);

        try {
            const validateResponse = await fetch("/validate-discount-code", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-CSRF-TOKEN": csrfToken(),
                },
                body: JSON.stringify({ code }),
            });
            const validateData = await validateResponse.json();

            if (!validateData.success) {
                setPromoError(validateData.message || "Invalid discount code");
                setAppliedCode("");
                await fetchQuote("");
                await preparePaymentElement("");
                return;
            }

            const nextQuote = await fetchQuote(code);
            if (!nextQuote || nextQuote.promo_error) {
                setPromoError(nextQuote?.promo_error || "Invalid discount code");
                setAppliedCode("");
                return;
            }

            setAppliedCode(code);
            setPromoMessage(`${validateData.discount}% promo applied for the first billing cycle.`);
            await preparePaymentElement(code);
        } catch (_) {
            setPromoError("Error validating discount code");
        } finally {
            setIsValidating(false);
            requestAnimationFrame(() => discountInputRef.current?.focus());
        }
    };

    const handleFreeActivate = async () => {
        setIsPreparingPayment(true);
        setPaymentError(null);
        try {
            const response = await fetch("/stripe/subscription/payment-element", {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-CSRF-TOKEN": csrfToken(),
                },
                body: JSON.stringify({ package_id: pkg.id }),
            });
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.error || "Unable to activate package.");
            }
            if (data.redirect) {
                window.location.href = data.redirect;
            }
        } catch (error) {
            setPaymentError(error.message || "Unable to activate package.");
        } finally {
            setIsPreparingPayment(false);
        }
    };

    if (!open || !pkg || !authUser) {
        return null;
    }

    const amountDue = quote?.amount_due_today_cents ?? pkg.display_price_cents ?? pkg.price_cents ?? 0;
    const isFree = (pkg.price_cents || 0) === 0;

    return (
        <div
            className="sv-checkout-overlay"
            onClick={handleOverlayClick}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sv-checkout-title"
        >
            <div className="sv-checkout-modal" onClick={(e) => e.stopPropagation()}>
                <div className="sv-checkout-header">
                    <div>
                        <p className="sv-checkout-kicker">StorieVault Checkout</p>
                        <h3 id="sv-checkout-title" className="sv-checkout-title">
                            Complete your subscription
                        </h3>
                    </div>
                    <button
                        type="button"
                        className="sv-checkout-close"
                        onClick={handleClose}
                        aria-label="Close checkout"
                        disabled={isProcessingPayment}
                    >
                        ×
                    </button>
                </div>

                <div className="sv-checkout-body">
                    <div className="sv-checkout-summary">
                        <h4 className="sv-checkout-package-name">{pkg.name}</h4>
                        <p className="sv-checkout-billing">
                            {quote?.interval_label
                                ? `${quote.interval_label} billing`
                                : pkg.interval
                                  ? `${pkg.interval} billing`
                                  : "Subscription billing"}
                            {" · "}
                            Original {formatMoney(pkg.price_cents || 0)}
                        </p>
                        {pkg.discount_badge && (
                            <span className="sv-checkout-badge">{pkg.discount_badge}</span>
                        )}
                    </div>

                    {!isFree && (
                        <div>
                            <label className="sv-checkout-label" htmlFor="sv-discount-code">
                                Promo code
                            </label>
                            <div className="sv-promo-row">
                                <input
                                    ref={discountInputRef}
                                    id="sv-discount-code"
                                    className="sv-promo-input"
                                    type="text"
                                    value={discountCode}
                                    onChange={(e) => {
                                        setDiscountCode(e.target.value);
                                        setPromoError(null);
                                        setPromoMessage(null);
                                    }}
                                    placeholder="Enter your coupon code"
                                    disabled={isValidating || isPreparingPayment || isProcessingPayment}
                                    autoComplete="off"
                                />
                                <button
                                    type="button"
                                    className="sv-promo-apply"
                                    onClick={handleApplyPromo}
                                    disabled={isValidating || isPreparingPayment || isProcessingPayment}
                                >
                                    {isValidating ? "Checking…" : "Apply"}
                                </button>
                            </div>
                            {promoMessage && <p className="sv-feedback ok">{promoMessage}</p>}
                            {promoError && <p className="sv-feedback err">{promoError}</p>}
                        </div>
                    )}

                    <div className="sv-breakdown" aria-live="polite">
                        {(quote?.lines || []).map((line) => (
                            <div
                                key={line.key}
                                className={`sv-breakdown-row${line.emphasis ? " emphasis" : ""}${line.muted ? " muted" : ""}`}
                            >
                                <span>{line.label}</span>
                                <span>
                                    {line.muted
                                        ? "—"
                                        : formatMoney(line.amount_cents)}
                                </span>
                            </div>
                        ))}
                        {!quote && isQuoting && (
                            <p className="sv-loading-line">Calculating pricing…</p>
                        )}
                        {quote?.recurring_note && (
                            <p className="sv-recurring-note">{quote.recurring_note}</p>
                        )}
                        {quote?.applied_discount_source === "promo" && pkg.discount_active && (
                            <p className="sv-recurring-note">
                                Promo codes replace package discounts. They do not stack.
                            </p>
                        )}
                    </div>

                    {quoteError && <div className="sv-alert">{quoteError}</div>}
                    {paymentError && <div className="sv-alert">{paymentError}</div>}

                    {isFree ? (
                        <button
                            type="button"
                            className="sv-pay-btn"
                            onClick={handleFreeActivate}
                            disabled={isAuthLoading || isPreparingPayment || !authUser?.id}
                        >
                            {isPreparingPayment ? "Activating…" : "Activate free access"}
                        </button>
                    ) : (
                        <>
                            {isPreparingPayment && !clientSecret && (
                                <p className="sv-loading-line">Preparing secure card form…</p>
                            )}
                            {clientSecret && stripePromise && (
                                <Elements
                                    key={clientSecret}
                                    stripe={stripePromise}
                                    options={{
                                        clientSecret,
                                        appearance,
                                    }}
                                >
                                    <PaymentForm
                                        amountDueCents={amountDue}
                                        returnUrl={returnUrl || `/stripe/success?subscription_id=${subscriptionId}`}
                                        onError={setPaymentError}
                                        processing={isProcessingPayment}
                                        setProcessing={setIsProcessingPayment}
                                    />
                                </Elements>
                            )}
                            {!stripePromise && (
                                <div className="sv-alert">
                                    Stripe is not configured correctly. Please contact support.
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
