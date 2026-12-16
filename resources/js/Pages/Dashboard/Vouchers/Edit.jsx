import React from 'react';
import VoucherForm from '@/Components/Dashboard/VoucherForm';

export default function Edit({ voucher }) {
    return <VoucherForm mode="edit" voucher={voucher} />;
}
