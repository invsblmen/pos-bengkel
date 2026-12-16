import React from 'react';
import ServiceForm from '@/Components/Dashboard/ServiceForm';

export default function Edit(props) {
    return <ServiceForm mode="edit" {...props} />;
}
