import React from 'react';
import PartTransactionForm from '@/Components/Dashboard/PartTransactionForm';

export default function Create({ selectedCustomer = null, salesOrder = null, cashDenominations = [] }) {
    return (
        <PartTransactionForm
            kind="sale"
            selectedParty={selectedCustomer}
            salesOrder={salesOrder}
            cashDenominations={cashDenominations}
        />
    );
}
