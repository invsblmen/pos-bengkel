import React from 'react';
import ServiceOrderForm from '@/Components/Dashboard/ServiceOrderForm';

// Pembungkus tipis: seluruh formulir tinggal di ServiceOrderForm agar
// Buat dan Edit tidak lagi duplikat dan tidak bisa saling menyimpang.
export default function Edit(props) {
    return <ServiceOrderForm mode="edit" {...props} />;
}
