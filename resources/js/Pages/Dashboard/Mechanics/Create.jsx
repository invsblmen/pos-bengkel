import React from 'react';
import MechanicForm from '@/Components/Dashboard/MechanicForm';

export default function Create({ canViewManagerial }) {
    return <MechanicForm mode="create" canViewManagerial={canViewManagerial} />;
}
