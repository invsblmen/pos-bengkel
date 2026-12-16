import React from 'react';
import SupplierForm from '@/Components/Dashboard/SupplierForm';

export default function Edit({ supplier }) {
    return <SupplierForm mode="edit" supplier={supplier} />;
}
