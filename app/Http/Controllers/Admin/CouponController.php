<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use App\Services\CouponService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;

class CouponController extends Controller
{
    public function __construct(protected CouponService $coupons)
    {
    }

    public function index()
    {
        $coupons = Coupon::with('user')
            ->orderBy('created_at', 'desc')
            ->get();

        return Inertia::render('admin/coupons/Index', [
            'coupons' => $coupons,
        ]);
    }

    public function create()
    {
        return Inertia::render('admin/coupons/Create', [
            'users' => $this->coupons->eligibleCustomers(),
        ]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'code' => 'required|string|max:40',
            'discount_value' => 'required|numeric|min:1|max:100',
            'users' => 'required|array|min:1',
            'users.*' => 'integer|exists:users,id',
        ]);

        $result = $this->coupons->createAndSend(
            $request->code,
            $request->discount_value,
            $request->users,
            (int) Auth::id()
        );

        if (! empty($result['duplicate'])) {
            return redirect()->back()->with('error', $result['message']);
        }

        if ($result['created'] === 0 && $result['emailed'] === 0) {
            return redirect()->back()->with('error', $result['message']);
        }

        $flashKey = $result['email_failed'] > 0 ? 'error' : 'success';

        if ($result['email_failed'] > 0 && $result['created'] > 0) {
            return redirect()->back()
                ->with('success', $result['message'])
                ->with('error', $result['email_failed'].' email(s) failed to send. Coupons were still created.');
        }

        return redirect()->back()->with($flashKey, $result['message']);
    }

    public function update(Request $request, $id)
    {
        $coupon = Coupon::findOrFail($id);

        $request->validate([
            'is_used' => 'required|boolean',
        ]);

        $coupon->update([
            'is_used' => $request->is_used,
        ]);

        return redirect()->back()->with('success', 'Coupon status updated successfully!');
    }

    public function destroy($id)
    {
        $coupon = Coupon::findOrFail($id);
        $coupon->delete();

        return redirect()->back()->with('success', 'Coupon deleted successfully!');
    }

    public function validateDiscountCode(Request $request)
    {
        $request->validate([
            'code' => 'required|string',
        ]);

        $user = $request->user();
        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'Please log in to apply a discount code',
            ], 401);
        }

        $coupon = $this->coupons->findRedeemableForUser($request->code, $user);

        if (! $coupon) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid or expired discount code',
            ]);
        }

        return response()->json([
            'success' => true,
            'discount' => $coupon->discount,
            'message' => 'Discount code applied successfully!',
        ]);
    }
}
