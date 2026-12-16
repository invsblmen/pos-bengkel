import React from 'react';
import PartForm from '@/Components/Dashboard/PartForm';

export default function Create({ supplier_options, categories }) {
    return <PartForm mode="create" supplierOptions={supplier_options} categories={categories} />;
}
