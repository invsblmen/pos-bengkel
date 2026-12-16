import React from "react";
import { Head } from "@inertiajs/react";
import AppointmentForm from "@/Components/Dashboard/AppointmentForm";

export default function Edit({ appointment = null, settings = null, selected_date = null }) {
    return (
        <>
            <Head title="Edit Booking" />
            <AppointmentForm mode="edit" appointment={appointment} settings={settings} selectedDate={selected_date} />
        </>
    );
}
