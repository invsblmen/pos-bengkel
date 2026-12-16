import React from 'react';
import PartTransactionForm from '@/Components/Dashboard/PartTransactionForm';

export default function Edit({ sale, selectedCustomer = null, cashDenominations = [] }) {
    return (
        <PartTransactionForm
            kind="sale"
            transaction={sale}
            selectedParty={selectedCustomer}
            cashDenominations={cashDenominations}
        />
    );
}
