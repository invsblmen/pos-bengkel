import React from 'react';
import MechanicForm from '@/Components/Dashboard/MechanicForm';

export default function Edit({ mechanic, canViewManagerial }) {
    return <MechanicForm mode="edit" mechanic={mechanic} canViewManagerial={canViewManagerial} />;
}
