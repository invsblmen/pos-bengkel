<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Http\Requests\RoleRequest;
use Inertia\Inertia;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Models\Role;
use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use Spatie\Permission\Models\Permission;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;

class RoleController extends Controller
{
    use RespondsWithJsonOrRedirect;
    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        // get all role data
        $roles = Role::query()
            ->with('permissions')
            ->when(request()->search, fn($query) => $query->where('name', 'like', '%' . request()->search . '%'))
            ->select('id', 'name')
            ->latest()
            ->paginate(7)
            ->withQueryString();

        // get all permission data
        $permissions = Permission::query()
            ->select('id', 'name')
            ->orderBy('name')
            ->get();

        // render view
        return Inertia::render('Dashboard/Roles/Index', [
            'roles' => $roles,
            'permissions' => $permissions,
            'filters' => ['search' => request()->search],
        ]);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(RoleRequest $request)
    {
        // create new role data
        $role = Role::create(['name' => $request->name]);

        // give permissions to role
        $role->givePermissionTo($request->selectedPermission);
        AuditLogger::recordRolePermissions($role, [], $role->getPermissionNames()->all(), $request->input('audit_reason'));

        // render view
        return $this->jsonOrRedirect(null, [], 'Role berhasil dibuat', $role, 201);
    }

    /**
     * Update the specified resource in storage.
     */
    public function update(RoleRequest $request, Role $role)
    {
        if ($role->name === 'super-admin' && $request->name !== $role->name) {
            throw ValidationException::withMessages([
                'name' => 'Nama grup super-admin tidak dapat diubah.',
            ]);
        }

        // update role data
        $role->update(['name' => $request->name]);

        // sync role permissions
        $oldPermissions = $role->getPermissionNames()->all();
        $role->syncPermissions($request->selectedPermission);
        AuditLogger::recordRolePermissions($role, $oldPermissions, $role->getPermissionNames()->all(), $request->input('audit_reason'));

        // render view
        return $this->jsonOrRedirect(null, [], 'Role berhasil diperbarui', $role);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(Role $role)
    {
        if ($role->name === 'super-admin') {
            throw ValidationException::withMessages([
                'role' => 'Grup super-admin tidak dapat dihapus.',
            ]);
        }

        // delete role data
        $role->delete();

        // render view
        return $this->jsonOrRedirect(null, [], 'Role berhasil dihapus');
    }
}
