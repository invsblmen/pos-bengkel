import React from 'react';
import PartForm from '@/Components/Dashboard/PartForm';

export default function Edit({ part, suppliers, categories }) {
    return <PartForm mode="edit" part={part} suppliers={suppliers} categories={categories} />;
}
