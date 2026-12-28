<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Izin route roles-create/roles-update yang menjaga.
    }

    public function rules(): array
    {
        $role = $this->route('role');

        return [
            'name' => ['required', 'string', 'max:255', Rule::unique('roles', 'name')->ignore($role?->id)],
            'selectedPermission' => ['nullable', 'array'],
            'selectedPermission.*' => ['integer', Rule::exists('permissions', 'id')],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Nama grup wajib diisi.',
            'name.unique' => 'Nama grup sudah dipakai.',
            'selectedPermission.*.exists' => 'Hak akses yang dipilih tidak ditemukan.',
        ];
    }
}
