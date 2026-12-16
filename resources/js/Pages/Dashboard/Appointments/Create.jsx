import React from "react";
import { Head } from "@inertiajs/react";
import AppointmentForm from "@/Components/Dashboard/AppointmentForm";

export default function Create({ settings = null, selected_date = null }) {
    return (
        <>
            <Head title="Buat Booking" />
            <AppointmentForm mode="create" settings={settings} selectedDate={selected_date} />
        </>
    );
}
