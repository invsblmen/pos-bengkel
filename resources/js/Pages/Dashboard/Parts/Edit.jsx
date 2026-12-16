import React from 'react';
import PartForm from '@/Components/Dashboard/PartForm';

export default function Edit({ part, supplier_options, categories }) {
    return <PartForm mode="edit" part={part} supplierOptions={supplier_options} categories={categories} />;
}
