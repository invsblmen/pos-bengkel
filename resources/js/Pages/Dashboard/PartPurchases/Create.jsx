import React from 'react';
import PartTransactionForm from '@/Components/Dashboard/PartTransactionForm';

export default function Create({ cashDenominations = [] }) {
    return <PartTransactionForm kind="purchase" cashDenominations={cashDenominations} />;
}
