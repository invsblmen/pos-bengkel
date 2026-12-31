<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use App\Http\Requests\UserRequest;
use Inertia\Inertia;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;
use App\Http\Controllers\Controller;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class UserController extends Controller
{
    use RespondsWithJsonOrRedirect;
    /**
     * Display a listing of the resource.
     */
    public function index()
    {
        // get all users data
        $users = User::query()
            ->with('roles')
            ->when(request()->search, fn($query) => $query->where(fn($q) => $q->where('name', 'like', '%' . request()->search . '%')->orWhere('email', 'like', '%' . request()->search . '%')))
            ->select('id', 'name', 'avatar', 'email')
            ->latest()
            ->paginate(7)
            ->withQueryString();

        // render view
        return Inertia::render('Dashboard/Users/Index', [
            'users' => $users,
            'filters' => ['search' => request()->search],
        ]);
    }

    /**
     * Show the form for creating a new resource.
     */
    public function create()
    {
        // get all role data
        $roles = Role::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get();

        // render view
        return Inertia::render('Dashboard/Users/Create', [
            'roles' => $roles
        ]);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(UserRequest $request)
    {
        // create new user data
        $user = User::create([
            'name' => $request->name,
            'email' => $request->email,
            'password' => bcrypt($request->password),
        ]);

        // assign role to user
        $user->assignRole($request->selectedRoles);
        AuditLogger::recordRoleAssignment($user, [], $user->getRoleNames()->all(), $request->input('audit_reason'));

        // render view
        return $this->jsonOrRedirect('users.index', [], 'Pengguna berhasil dibuat', $user, 201);
    }

    /**
     * Show the form for editing the specified resource.
     */
    public function edit(User $user)
    {
        // get all role data
        $roles = Role::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get();

        // load relationship
        $user->load(['roles' => fn($query) => $query->select('id', 'name'), 'roles.permissions' => fn($query) => $query->select('id', 'name')]);

        // render view
        return Inertia::render('Dashboard/Users/Edit', [
            'roles' => $roles,
            'user' => $user
        ]);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(UserRequest $request, User $user)
    {
        // check if user send request password
        if ($request->password)
            // update user data password
            $user->update([
                'password' => bcrypt($request->password),
            ]);

        $user->update([
            'name' => $request->name,
            'email' => $request->email,
        ]);

        // assign role to user
        $oldRoles = $user->getRoleNames()->all();
        $user->syncRoles($request->selectedRoles);
        AuditLogger::recordRoleAssignment($user, $oldRoles, $user->getRoleNames()->all(), $request->input('audit_reason'));

        // render view
        return $this->jsonOrRedirect('users.index', [], 'Pengguna berhasil diperbarui', $user);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy($id)
    {
        $ids = array_filter(explode(',', $id));

        if (in_array((string) auth()->id(), $ids, true)) {
            throw ValidationException::withMessages([
                'user' => 'Anda tidak dapat menghapus akun sendiri.',
            ]);
        }

        // Hapus per model agar audit log mencatat tiap pengguna.
        User::whereIn('id', $ids)->get()->each->delete();

        // render view
        return $this->jsonOrRedirect('users.index', [], 'Pengguna berhasil dihapus');
    }
}
