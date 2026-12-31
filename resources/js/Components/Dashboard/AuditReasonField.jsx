import React, { useId } from 'react';
import TextArea from '@/Components/Dashboard/TextArea';

// Field alasan audit bersama untuk aksi sensitif (keputusan Dany,
// Papan Status id 93). Nilai dikirim sebagai audit_reason; server
// mencatatnya ke audit log. required=true memblokir submit kosong
// lewat validasi form pemanggil dan atribut required bawaan.
export default function AuditReasonField({
    value,
    onChange,
    errors,
    required = true,
    label = 'Alasan tindakan',
    hint = 'Wajib untuk tindakan sensitif. Alasan ini tercatat di audit log beserta nama Anda.',
    placeholder = 'Contoh: Harga naik dari supplier per 1 Januari',
}) {
    const hintId = useId();
    return (
        <div>
            <TextArea
                label={required ? `${label} *` : label}
                rows={2}
                value={value || ''}
                onChange={onChange}
                errors={errors}
                required={required}
                maxLength={500}
                placeholder={placeholder}
                aria-describedby={hintId}
            />
            <p id={hintId} className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {hint}
            </p>
        </div>
    );
}
