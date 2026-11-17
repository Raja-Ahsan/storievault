import React, { useState, useEffect } from "react";
import Layout from "@/Layouts/Layout";
import { Head, usePage, router } from "@inertiajs/react";
import { Icons } from "@/utils/icons";
import SubscriptionCheckoutModal from "@/Components/SubscriptionCheckoutModal";

const Packages = ({ packages = [], inviteMode = false, invitePackage = null }) => {
    const { auth, stripe_key: stripeKeyFromServer } = usePage().props;
    const publishableKey = stripeKeyFromServer || import.meta.env.VITE_STRIPE_KEY;
    const [selectedPackageId, setSelectedPackageId] = useState(null);
    const [showModal, setShowModal] = useState(false);
    const [isAuthLoading, setIsAuthLoading] = useState(false);
    const [activeTab, setActiveTab] = useState('monthly'); // Add tab state

    // Invite link: open the free/private package checkout modal automatically after login
    useEffect(() => {
        if (inviteMode && invitePackage?.id && auth.user?.id) {
            const autoOpen = sessionStorage.getItem('invitePackageAutoOpen');
            if (autoOpen === String(invitePackage.id)) {
                sessionStorage.removeItem('invitePackageAutoOpen');
                setSelectedPackageId(invitePackage.id);
                setShowModal(true);
            }
        }
    }, [inviteMode, invitePackage, auth.user]);

    // Check if user just registered and should be redirected back to packages
    useEffect(() => {
        if (auth.user && auth.user.id) {
            const intendedPackageId = sessionStorage.getItem('intendedPackageId');
            if (intendedPackageId) {
                // Clear the stored package ID
                sessionStorage.removeItem('intendedPackageId');
                // Set loading state to prevent premature interactions
                setIsAuthLoading(true);
                // Add a small delay to ensure authentication state is fully loaded
                setTimeout(() => {
                    // Double-check that user is still authenticated before opening modal
                    if (auth.user && auth.user.id) {
                        // Automatically open the modal for the intended package
                        setSelectedPackageId(parseInt(intendedPackageId));
                        setShowModal(true);
                    }
                    setIsAuthLoading(false);
                }, 100);
            }
        }
    }, [auth.user]);

    // Check if there's a retry package after CSRF token refresh
    useEffect(() => {
        if (auth.user && auth.user.id) {
            const retryPackage = sessionStorage.getItem('retryPackage');
            if (retryPackage) {
                try {
                    const packageData = JSON.parse(retryPackage);
                    sessionStorage.removeItem('retryPackage');
                    // Automatically open the modal for the retry package
                    setSelectedPackageId(packageData.id);
                    setShowModal(true);
                } catch (error) {
                    console.error('Error parsing retry package:', error);
                    sessionStorage.removeItem('retryPackage');
                }
            }
        }
    }, [auth.user]);

    const handleGetStarted = (packageId) => {
        // Check if user is authenticated
        if (!auth.user) {
            sessionStorage.setItem('intendedPackageId', packageId);
            if (inviteMode && invitePackage?.invite_token) {
                sessionStorage.setItem('invitePackageAutoOpen', String(packageId));
                const returnUrl = `/packages/invite/${invitePackage.invite_token}`;
                sessionStorage.setItem('invitePackageReturnUrl', returnUrl);
                router.visit(`/register?redirect=${encodeURIComponent(returnUrl)}`);
                return;
            }
            router.visit(route('register'));
            return;
        }
        
        // User is authenticated, proceed with normal flow
        setSelectedPackageId(packageId);
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        setSelectedPackageId(null);
    };

    const selectedPackage = packages.find((pkg) => pkg.id === selectedPackageId) || null;

    // Filter packages by active tab (invite mode shows the invited package as-is)
    const filteredPackages = inviteMode
        ? (packages || [])
        : (packages || []).filter(pkg => {
            if (activeTab === 'monthly') {
                return pkg.interval === 'month' || pkg.interval === 'monthly';
            } else if (activeTab === 'yearly') {
                return pkg.interval === 'year' || pkg.interval === 'yearly';
            }
            return true;
        });

    // Transform database packages to match the expected format
    const transformedPackages = filteredPackages.map((pkg, index) => {
        // Determine badge based on price
        // let badge = "best Selling";
        // if (pkg.price_cents > 0) {
        //     if (pkg.price_cents >= 1900) badge = "Pro";
        //     else if (pkg.price_cents >= 3800) badge = "Premium";
        //     else badge = "Standard";
        // }

        // Create features array from database features
        const features =
            pkg.features && Array.isArray(pkg.features)
                ? pkg.features.map((feature) => ({
                    text: feature,
                    isNegative: false,
                }))
                : [];

        // Add default features if none exist
        if (features.length === 0) {
            if (pkg.price_cents === 0) {
                features.push(
                    {

                        text: "Can read all published stories.",
                        isNegative: false,
                    },
                    {
                        text: "Cannot write, publish, or contribute to stories.",
                        isNegative: true,
                    },
                    { text: "Cannot read community stories", isNegative: true },
                    {
                        text: "Do not need to login login as a guest account",
                        isNegative: false,
                    },
                );
            } else {
                features.push(
                    { text: "Premium features included", isNegative: false },
                    { text: "Full access to all stories", isNegative: false },
                    { text: "Community story access", isNegative: false },
                );
            }
        }

        const hasDiscount = !!pkg.discount_active;
        const originalCents = pkg.price_cents || 0;
        const displayCents = hasDiscount
            ? (pkg.display_price_cents ?? originalCents)
            : originalCents;

        return {
            id: pkg.id,
            badge: pkg.badge,
            title: pkg.name,
            price: originalCents
                ? `$${(displayCents / 100).toFixed(2)}`
                : "$0",
            originalPrice: hasDiscount && originalCents
                ? `$${(originalCents / 100).toFixed(2)}`
                : null,
            discountBadge: pkg.discount_badge || null,
            renewalNote: pkg.renewal_note || null,
            monthlyAnualy: pkg.interval || null,
            words_limit: pkg.words_limit || 0,
            stories_limit: pkg.stories_limit || 0,
            icon: "Premium",
            features: features,
            ctaText: "Get Started Now",
            ctaLink: "/register",
            isPopular: index === 1 || index === 2, // Make 2nd and 3rd packages popular
            raw: pkg,
        };
    });

    return (
        <Layout headerClass="inner-header">
            <Head title="Packages" />

            <style>
                {`
          /* Package Tabs Styles */
          .package-tabs-wrapper {
            margin-bottom: 30px;
          }

          .package-tabs {
            display: flex;
            background: #f8f9fa;
            border-radius: 50px;
            padding: 8px;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
            border: 2px solid #e9ecef;
          }

          .package-tab {
            flex: 1;
            background: transparent;
            border: none;
            padding: 16px 24px;
            border-radius: 60px;
            cursor: pointer;
            transition: all 0.3s ease;
            position: relative;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
          }

          .package-tab:hover {
            transform: translateY(-2px);
            box-shadow: 0 6px 25px rgba(254, 162, 87, 0.3);
          }

          .package-tab.active {
            background: #fea257;
            color: white;
            box-shadow: 0 6px 25px rgba(254, 162, 87, 0.4);
            transform: translateY(-2px);
          }

          .package-tab:not(.active) {
            color: #6c757d;
          }

          .package-tab:not(.active):hover {
            color: #495057;
            background: rgba(254, 162, 87, 0.1);
          }

          .tab-text {
            font-size: 16px;
            font-weight: 600;
            line-height: 1.2;
          }

          .tab-badge {
            font-size: 11px;
            font-weight: 500;
            opacity: 0.9;
            text-transform: uppercase;
            letter-spacing: 0.5px;
          }

          .package-tab.active .tab-badge {
            opacity: 1;
          }

          .tab-count {
            font-size: 10px;
            font-weight: 400;
            opacity: 0.7;
            margin-top: 2px;
          }

          .package-tab.active .tab-count {
            opacity: 1;
          }

          /* Responsive adjustments */
          @media (max-width: 768px) {
            .package-tabs {
              flex-direction: column;
              border-radius: 25px;
              padding: 6px;
            }

            .package-tab {
              border-radius: 20px;
              padding: 14px 20px;
            }

            .tab-text {
              font-size: 14px;
            }

            .tab-badge {
              font-size: 10px;
            }
          }

          /* No Packages Message Styles */
          .no-packages-message {
            padding: 60px 20px;
            background: #f8f9fa;
            border-radius: 20px;
            border: 2px dashed #dee2e6;
          }

          .no-packages-message .fs-50 {
            font-size: 50px !important;
            opacity: 0.6;
          }

          .no-packages-message h4 {
            color: #6c757d !important;
          }

          .no-packages-message p {
            color: #6c757d !important;
            max-width: 400px;
            margin: 0 auto;
          }
        `}
            </style>

            <section className="pt-200 pb-100 sec-bg">
                <div className="container">
                    <div className="row text-center">
                        <div
                            className="col-12"
                            data-aos-duration="3000"
                            data-aos="fade-down"
                        >
                            <span className="fs-32 light-black ls-8">
                                Explore
                            </span>
                            <h2 className="heading mb-10">
                                {" "}
                                <span className="">Packages</span>
                            </h2>
                            <h5 className="secondry-font fs-30 light-black mb-20">
                                {inviteMode
                                    ? 'Your Special Invite Plan'
                                    : 'Choose Your Perfect Plan'}
                            </h5>
                            <p className="fs-20 mb-30">
                                {inviteMode
                                    ? 'This private link gives you access to a package that is not listed publicly.'
                                    : 'Select the subscription plan that best fits your writing goals and budget.'}
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Package Tabs — hidden on private invite links */}
            {!inviteMode && (
            <section className="sec-bg pb-50">
                <div className="container">
                    <div className="row justify-content-center">
                        <div className="col-md-8 col-lg-6">
                            <div className="package-tabs-wrapper">
                                <div className="package-tabs">
                                    <button
                                        className={`package-tab ${activeTab === 'monthly' ? 'active' : ''}`}
                                        onClick={() => setActiveTab('monthly')}
                                    >
                                        <span className="tab-text">Monthly Plans</span>
                                        <span className="tab-badge">Most Popular</span>
                                    </button>
                                    <button
                                        className={`package-tab ${activeTab === 'yearly' ? 'active' : ''}`}
                                        onClick={() => setActiveTab('yearly')}
                                    >
                                        <span className="tab-text">Yearly Plans</span>
                                        <span className="tab-badge">Save 20%</span>
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>
            )}
            <section className="sec-bg pb-100">
                <div className="container">
                    <div className="row row-gap-20 justify-content-center">
                        {transformedPackages.length > 0 ? (
                            transformedPackages.map((packageItem) => (
                                <div key={packageItem.id} className="col-md-4">
                                    <div className="publish-card package-card">
                                        {/* Discount badge — top left */}
                                        {packageItem.discountBadge && (
                                            <div className="package-discount-badge">
                                                {packageItem.discountBadge}
                                            </div>
                                        )}

                                        {/* Package badge — top right when discount takes left */}
                                        {packageItem.badge && (
                                            <div className={`package-badge${packageItem.discountBadge ? ' package-badge--right' : ''}`}>
                                                {packageItem.badge}
                                            </div>
                                        )}

                                        {/* Package Icon */}
                                        <div className="package-icon">
                                            <Icons.Premium className="fs-30 text-white" />
                                        </div>

                                        {/* Package Title */}
                                        <h2 className="hd-md mb-20 package-title">
                                            {packageItem.title}
                                        </h2>

                                        {/* Price */}
                                        <div className="mb-30">
                                            <span className="package-price">
                                                {packageItem.originalPrice && (
                                                    <span
                                                        className="me-2"
                                                        style={{
                                                            textDecoration: 'line-through',
                                                            opacity: 0.55,
                                                            fontSize: '27px',
                                                        }}
                                                    >
                                                        {packageItem.originalPrice}
                                                    </span>
                                                )}
                                                {packageItem.price}{" "}
                                                {packageItem.monthlyAnualy ? (
                                                    <span className="monthly-anualy">
                                                        /{" "}
                                                        {
                                                            packageItem.monthlyAnualy
                                                        }
                                                    </span>
                                                ) : (
                                                    ""
                                                )}
                                            </span>
                                            {packageItem.renewalNote && (
                                                <div className="small text-muted mt-2">
                                                    {packageItem.renewalNote}
                                                </div>
                                            )}
                                        </div>

                                        {/* Features List */}
                                        <div className="mb-40 package-features">
                                            {/* <div className="package-feature-item">
                                                {
                                                    packageItem.words_limit > 0 ? (
                                                        <div className={`feature-check-icon`}>
                                                            <svg
                                                                width="12"
                                                                height="12"
                                                                viewBox="0 0 24 24"
                                                                fill="white"
                                                            >
                                                                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                                                            </svg>
                                                        </div>

                                                    ) : (
                                                        ""Set up a full-stack Learning Management System (LMS) project using React + Laravel + MySQL + Tailwind + Vite. Configure the necessary packages and dependencies for React, Laravel (Backend API), MySQL, and Tailwind with Vite for fast development.
                                                    )
                                                }
                                                <span className="para-mid feature-text">
                                                {
                                                    packageItem.words_limit > 0 ? (
                                                        <>
                                                        can write {packageItem.words_limit} words per day
                                                        </>
                                                    ) : (
                                                        ""
                                                    )
                                                }
                                                </span>
                                            </div>
                                            <div className="package-feature-item">
                                                {
                                                    packageItem.stories_limit > 0 ? (
                                                        <div className={`feature-check-icon`}>
                                                            <svg
                                                                width="12"
                                                                height="12"
                                                                viewBox="0 0 24 24"
                                                                fill="white"
                                                            >
                                                                <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                                                            </svg>
                                                        </div>

                                                    ) : (
                                                        ""
                                                    )
                                                }
                                                <span className="para-mid feature-text">
                                                {   
                                                    packageItem.stories_limit > 0 ? (
                                                        <>
                                                        Can Post {packageItem.stories_limit} stories per month
                                                        </>
                                                    ) : (
                                                        ""
                                                    )
                                                }
                                                </span>
                                            </div> */}
                                            {packageItem.features.map(
                                                (feature, index) => (
                                                    <div
                                                        key={index}
                                                        className="package-feature-item"
                                                    >
                                                        {/* <div
                                                            className={`feature-check-icon ${feature.isNegative ? "feature-cross-icon" : ""}`}
                                                        >
                                                            {feature.isNegative ? (
                                                                <Icons.Cross className="text-white" />
                                                            ) : (
                                                                <svg
                                                                    width="12"
                                                                    height="12"
                                                                    viewBox="0 0 24 24"
                                                                    fill="white"
                                                                >
                                                                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                                                                </svg>
                                                            )}
                                                        </div> */}
                                                        {/* <span className="para-mid feature-text">
                                                            {feature.text}
                                                        </span> */}
                                                    </div>
                                                ),
                                            )}
                                        </div>

                                        {/* CTA Button */}
                                        <div className="d-grid">
                                            <button
                                                className="btn btn-primary btn-lg package-cta-button"
                                                onClick={() =>
                                                    handleGetStarted(
                                                        packageItem.id,
                                                    )
                                                }
                                            >
                                                {packageItem.ctaText}
                                            </button>
                                        </div>

                                        {/* Money Back Guarantee */}
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="col-12 text-center">
                                <div className="no-packages-message">
                                    <Icons.Package className="fs-50 text-muted mb-3" />
                                    <h4 className="text-muted mb-2">No {activeTab === 'monthly' ? 'Monthly' : 'Yearly'} Plans Available</h4>
                                    <p className="fs-18 text-muted mb-3">
                                        {activeTab === 'monthly' 
                                            ? 'Check out our yearly plans for better value, or contact us for custom options.'
                                            : 'Check out our monthly plans for flexibility, or contact us for custom options.'
                                        }
                                    </p>
                                    <button 
                                        className="btn btn-outline-primary"
                                        onClick={() => setActiveTab(activeTab === 'monthly' ? 'yearly' : 'monthly')}
                                    >
                                        View {activeTab === 'monthly' ? 'Yearly' : 'Monthly'} Plans
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <SubscriptionCheckoutModal
                open={showModal && !!selectedPackage && !!auth.user}
                pkg={selectedPackage}
                authUser={auth.user}
                publishableKey={publishableKey}
                isAuthLoading={isAuthLoading}
                onClose={closeModal}
            />
        </Layout>
    );
};

export default Packages;
