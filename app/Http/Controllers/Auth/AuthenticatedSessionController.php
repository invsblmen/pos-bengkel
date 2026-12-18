<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\Response;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class AuthenticatedSessionController extends Controller
{
    use RespondsWithJsonOrRedirect;
    /**
     * Display the login view.
     */
    public function create(): Response
    {
        return Inertia::render('Auth/Login', [
            'canResetPassword' => Route::has('password.request'),
            'status' => session('status'),
        ]);
    }

    /**
     * Handle an incoming authentication request.
     */
    public function store(LoginRequest $request)
    {
        $request->authenticate();

        $request->session()->regenerate();

        return $this->jsonOrRedirect('dashboard', [], 'Berhasil login');
    }

    /**
     * Destroy an authenticated session.
     */
    public function destroy(Request $request)
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();

        $request->session()->regenerateToken();

        // Sesudah sesi diganti: halaman berikutnya membersihkan
        // history browser agar data pelanggan tidak terlihat lagi.
        Inertia::clearHistory();

        return $this->jsonOrRedirect('/', [], 'Berhasil logout');
    }
}
