import React from 'react';
import PartForm from '@/Components/Dashboard/PartForm';

export default function Create({ suppliers, categories }) {
    return <PartForm mode="create" suppliers={suppliers} categories={categories} />;
}
