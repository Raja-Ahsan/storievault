import React, { useState, useEffect, useMemo } from "react";
import { Head, useForm, Link } from "@inertiajs/react";
import DashboardLayout from "../../../Layouts/DashboardLayout";
import { Icons } from "../../../utils/icons";
import Swal from 'sweetalert2';
import {
    CButton,
    CCard,
    CCardBody,
    CCardHeader,
    CCol,
    CForm,
    CFormInput,
    CFormLabel,
    CRow,
    CInputGroup,
    CInputGroupText,
    CFormCheck,
    CPagination,
    CPaginationItem,
} from "@coreui/react";

const themeColors = {
    primary: '#FEA257',
    secondary: '#74989E',
};

const PER_PAGE = 25;

const displayName = (user) => user.full_name || user.name || 'Unnamed user';

const Create = ({ users = [], flash }) => {
    const { data, setData, post, processing, errors, reset } = useForm({
        code: "",
        discount_type: "percentage",
        discount_value: "",
        users: [],
    });

    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);

    useEffect(() => {
        if (flash?.success) {
            Swal.fire({
                icon: 'success',
                title: 'Coupons processed',
                text: flash.success,
                confirmButtonColor: themeColors.primary,
                background: '#fff',
            });
        }
        if (flash?.error) {
            Swal.fire({
                icon: 'error',
                title: 'Attention needed',
                text: flash.error,
                confirmButtonColor: themeColors.primary,
                background: '#fff',
            });
        }
    }, [flash?.success, flash?.error]);

    useEffect(() => {
        const handleBeforeUnload = (e) => {
            if (data.code || data.discount_value || data.users.length) {
                e.preventDefault();
                e.returnValue = '';
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [data]);

    const filteredUsers = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) {
            return users;
        }

        return users.filter((user) => {
            const haystack = [
                displayName(user),
                user.name,
                user.full_name,
                user.email,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            return haystack.includes(term);
        });
    }, [users, search]);

    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PER_PAGE));

    useEffect(() => {
        setPage(1);
    }, [search]);

    useEffect(() => {
        if (page > totalPages) {
            setPage(totalPages);
        }
    }, [page, totalPages]);

    const pagedUsers = useMemo(() => {
        const start = (page - 1) * PER_PAGE;
        return filteredUsers.slice(start, start + PER_PAGE);
    }, [filteredUsers, page]);

    const validateForm = () => {
        if (!data.code || data.code.trim() === "") {
            return false;
        }

        if (!data.discount_value || isNaN(data.discount_value) || data.discount_value <= 0) {
            return false;
        }

        if (data.discount_value > 100 || data.discount_value < 0) {
            return false;
        }

        if (data.users.length === 0) {
            return false;
        }

        return true;
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        if (!validateForm()) {
            Swal.fire({
                icon: 'error',
                title: 'Validation Error!',
                text: 'Please check your input and select at least one customer.',
                confirmButtonColor: themeColors.primary,
                background: '#fff',
            });
            return;
        }

        if (processing) {
            return;
        }

        Swal.fire({
            title: 'Creating coupons...',
            allowOutsideClick: false,
            didOpen: () => {
                Swal.showLoading();
            }
        });

        setData("code", data.code.trim().toUpperCase());

        post(route("admin-dashboard.coupons.store"), {
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setSearch('');
                setPage(1);
                // Flash success/error is shown via the flash useEffect above.
            },
            onError: (formErrors) => {
                let errorMessage = 'Please check your input.';
                if (formErrors.code) errorMessage = formErrors.code;
                else if (formErrors.discount_value) errorMessage = formErrors.discount_value;
                else if (formErrors.users) errorMessage = formErrors.users;
                else if (formErrors.error) errorMessage = formErrors.error;

                Swal.fire({
                    icon: 'error',
                    title: 'Error creating coupon!',
                    text: errorMessage,
                    confirmButtonColor: themeColors.primary,
                    background: '#fff',
                });
            },
        });
    };

    const handleUserSelection = (userId, isChecked) => {
        if (isChecked) {
            if (!data.users.includes(userId)) {
                setData("users", [...data.users, userId]);
            }
        } else {
            setData("users", data.users.filter((id) => id !== userId));
        }
    };

    const selectAllUsers = () => {
        setData("users", filteredUsers.map((user) => user.id));
    };

    const deselectAllUsers = () => {
        setData("users", []);
    };

    const generateCouponCode = () => {
        const prefixes = ['SAVE', 'DISCOUNT', 'OFFER', 'DEAL', 'PROMO', 'SPECIAL'];
        const randomPrefix = prefixes[Math.floor(Math.random() * prefixes.length)];
        const randomNumber = Math.floor(Math.random() * 9999) + 1000;
        const randomSuffix = Math.random().toString(36).substring(2, 5).toUpperCase();
        setData("code", `${randomPrefix}${randomNumber}${randomSuffix}`);
    };

    useEffect(() => {
        if (!data.code) {
            generateCouponCode();
        }
    }, []);

    return (
        <DashboardLayout>
            <Head title="Create Coupon" />
            <CRow>
                <CCol xs={12}>
                    <CCard className="mb-4">
                        <CCardHeader className="d-flex justify-content-between align-items-center">
                            <div className="d-flex align-items-center">
                                <Link href={route("admin-dashboard.coupons.index")}>
                                    <CButton className="me-2 arrow-redirect-btn">
                                        <Icons.ArrowLeft />
                                    </CButton>
                                </Link>
                                <strong>Create New Coupon</strong>
                            </div>
                        </CCardHeader>
                        <CCardBody>
                            <CForm onSubmit={handleSubmit}>
                                <CRow className="mb-3">
                                    <CCol md={6}>
                                        <CFormLabel htmlFor="code">
                                            Coupon Code *
                                        </CFormLabel>
                                        <CInputGroup>
                                            <CFormInput
                                                id="code"
                                                value={data.code}
                                                readOnly
                                                invalid={!!errors.code}
                                                placeholder="Coupon code will be auto-generated"
                                                style={{ backgroundColor: '#f8f9fa', cursor: 'not-allowed' }}
                                            />
                                            <CButton
                                                color="info"
                                                variant="outline"
                                                onClick={generateCouponCode}
                                                type="button"
                                                title="Generate new coupon code"
                                            >
                                                <i className="fas fa-sync-alt me-1"></i>
                                                Generate New
                                            </CButton>
                                        </CInputGroup>
                                        <small className="text-muted">
                                            Base code is auto-generated. Each selected user gets a unique code (e.g. SAVE1234_U42).
                                        </small>
                                        {errors.code && (
                                            <div className="text-danger">{errors.code}</div>
                                        )}
                                    </CCol>

                                    <CCol md={6}>
                                        <CFormLabel htmlFor="discount_value">
                                            Discount Percentage *
                                        </CFormLabel>
                                        <CInputGroup>
                                            <CInputGroupText>%</CInputGroupText>
                                            <CFormInput
                                                id="discount_value"
                                                type="number"
                                                value={data.discount_value}
                                                onChange={(e) =>
                                                    setData("discount_value", e.target.value)
                                                }
                                                invalid={!!errors.discount_value}
                                                placeholder="20"
                                                min="1"
                                                max="100"
                                                step="1"
                                            />
                                        </CInputGroup>
                                        <small className="text-muted">
                                            Enter percentage (e.g., 20 for 20% discount)
                                        </small>
                                        {errors.discount_value && (
                                            <div className="text-danger">{errors.discount_value}</div>
                                        )}
                                    </CCol>
                                </CRow>

                                <CRow className="mb-3">
                                    <CCol md={12}>
                                        <CFormLabel>
                                            Select Customers to Send Coupons *
                                        </CFormLabel>
                                        <CFormInput
                                            className="mb-2"
                                            type="search"
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            placeholder="Search by name or email..."
                                            aria-label="Search customers"
                                        />
                                        <div className="d-flex flex-wrap gap-2 mb-2 align-items-center">
                                            <CButton
                                                color="success"
                                                size="sm"
                                                variant="outline"
                                                onClick={selectAllUsers}
                                                type="button"
                                                disabled={filteredUsers.length === 0}
                                            >
                                                Select All{search.trim() ? ' Filtered' : ''}
                                            </CButton>
                                            <CButton
                                                color="secondary"
                                                size="sm"
                                                variant="outline"
                                                onClick={deselectAllUsers}
                                                type="button"
                                            >
                                                Deselect All
                                            </CButton>
                                            <small className="text-muted">
                                                {data.users.length} selected · {filteredUsers.length} shown · {users.length} total
                                            </small>
                                        </div>
                                        <div
                                            className="border rounded p-3"
                                            style={{ maxHeight: '360px', overflowY: 'auto' }}
                                        >
                                            {pagedUsers.length === 0 ? (
                                                <div className="text-muted">No customers match your search.</div>
                                            ) : (
                                                pagedUsers.map((user) => (
                                                    <div key={user.id} className="mb-2 pb-2 border-bottom">
                                                        <CFormCheck
                                                            id={`user-${user.id}`}
                                                            label={
                                                                <div>
                                                                    <strong>{displayName(user)}</strong>
                                                                    <br />
                                                                    <small className="text-muted">{user.email}</small>
                                                                </div>
                                                            }
                                                            checked={data.users.includes(user.id)}
                                                            onChange={(e) =>
                                                                handleUserSelection(user.id, e.target.checked)
                                                            }
                                                        />
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                        {totalPages > 1 && (
                                            <CPagination className="mt-2" aria-label="Customer pages">
                                                <CPaginationItem
                                                    disabled={page <= 1}
                                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                                    style={{ cursor: page <= 1 ? 'default' : 'pointer' }}
                                                >
                                                    Previous
                                                </CPaginationItem>
                                                <CPaginationItem active>
                                                    {page} / {totalPages}
                                                </CPaginationItem>
                                                <CPaginationItem
                                                    disabled={page >= totalPages}
                                                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                                    style={{ cursor: page >= totalPages ? 'default' : 'pointer' }}
                                                >
                                                    Next
                                                </CPaginationItem>
                                            </CPagination>
                                        )}
                                        {errors.users && (
                                            <div className="text-danger">{errors.users}</div>
                                        )}
                                        <small className="text-muted d-block mt-2">
                                            All registered customer accounts are listed. Each selected user receives a unique coupon by email for subscription or publish checkout.
                                        </small>
                                    </CCol>
                                </CRow>

                                <CRow>
                                    <CCol md={12} className="d-flex gap-2">
                                        <CButton
                                            type="submit"
                                            color="primary"
                                            disabled={processing}
                                            style={{
                                                backgroundColor: "#fea257",
                                                borderColor: "#fea257",
                                            }}
                                        >
                                            {processing
                                                ? "Creating..."
                                                : "Create Coupon & Send to Users"}
                                        </CButton>
                                        <Link href={route("admin-dashboard.coupons.index")}>
                                            <CButton color="secondary" variant="outline">
                                                Cancel
                                            </CButton>
                                        </Link>
                                    </CCol>
                                </CRow>
                            </CForm>
                        </CCardBody>
                    </CCard>
                </CCol>
            </CRow>
        </DashboardLayout>
    );
};

export default Create;
