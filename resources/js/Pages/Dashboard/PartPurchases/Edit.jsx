import React from 'react';
import PartTransactionForm from '@/Components/Dashboard/PartTransactionForm';

export default function Edit({ purchase, cashDenominations = [] }) {
    return (
        <PartTransactionForm
            kind="purchase"
            transaction={purchase}
            selectedParty={purchase?.supplier || null}
            cashDenominations={cashDenominations}
        />
    );
}
