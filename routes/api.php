<?php

use App\Http\Controllers\ApiProxyController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Development-only proxy endpoints for API documentation (forward to external SDMS API)
// POST /api/authenticate -> forwarded to {SDMS_API_BASE}/authenticate
Route::post('/authenticate', [ApiProxyController::class, 'proxy'])->middleware(['web', 'auth', 'permission:reports-access']);

// Proxy specific PKB endpoint so Swagger UI can call the local /api/reception/Pkb
Route::get('/reception/Pkb', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    // forward to external path that includes /api prefix
    return $controller->proxy($request, 'api/reception/Pkb');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

// Proxy specific DeliveryOrder endpoint so frontend can call local /api/part/DeliveryOrder
Route::get('/part/DeliveryOrder', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    return $controller->proxy($request, 'api/part/DeliveryOrder');
})->middleware(['web', 'auth', 'permission:reports-access']);

// Proxy specific Shipment endpoint so frontend can call local /api/part/Shipment
Route::get('/part/Shipment', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    return $controller->proxy($request, 'api/part/Shipment');
})->middleware(['web', 'auth', 'permission:reports-access']);

// Proxy specific ShipmentPackageNonMulia endpoint for SPG detail page
Route::get('/part/ShipmentPackageNonMulia', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    return $controller->proxy($request, 'api/part/ShipmentPackageNonMulia');
})->middleware(['web', 'auth', 'permission:reports-access']);

// Proxy specific OrderItem DO endpoint so frontend can call local /api/part/orderitemdo
Route::get('/part/orderitemdo', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    return $controller->proxy($request, 'api/part/orderitemdo');
})->middleware(['web', 'auth', 'permission:reports-access']);

// Proxy specific DeliveryOrderItem endpoint so frontend can call local /api/part/deliveryorderitem
Route::get('/part/deliveryorderitem', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    return $controller->proxy($request, 'api/part/deliveryorderitem');
})->middleware(['web', 'auth', 'permission:reports-access']);

// Proxy SPG item endpoint so frontend can call local /api/part/goodPartDetail/getpartspg
Route::get('/part/goodPartDetail/getpartspg', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    return $controller->proxy($request, 'api/part/goodPartDetail/getpartspg');
})->middleware(['web', 'auth', 'permission:reports-access']);

// Proxy ComparePartReceive endpoint (PUT) for SPG compare action
Route::put('/part/ComparePartReceive', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    return $controller->proxy($request, 'api/part/ComparePartReceive');
})->middleware(['web', 'auth', 'permission:reports-access']);

// Proxy ShipmentReceipt endpoint (submit SPG)
Route::post('/part/ShipmentReceipt', function (Request $request) {
    $controller = app(\App\Http\Controllers\ApiProxyController::class);
    return $controller->proxy($request, 'api/part/ShipmentReceipt');
})->middleware(['web', 'auth', 'permission:reports-access']);

// SPG local endpoints (no proxy, direct local processing)
Route::post('/spg/sparepart', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'storeSparepartFromSPG'])->middleware(['web', 'auth', 'permission:parts-create']);
Route::post('/spg/existing-parts', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'checkExistingSparepartsFromSPG'])->middleware(['web', 'auth', 'permission:parts-access']);
Route::post('/spg/part-purchase', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'storePartPurchaseFromSPG'])->middleware(['web', 'auth', 'permission:part-purchases-create']);

// SDMS proxy untuk fitur PKB: hanya dua endpoint yang benar-benar dipakai
// aplikasi yang boleh diteruskan (allowlist). Rute generik docs-proxy
// dihapus - endpoint SDMS lain tidak lagi bisa dijangkau lewat aplikasi.
Route::get('/docs-proxy/reception/VehicleLookup', function (Request $request) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/VehicleLookup');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

Route::post('/docs-proxy/reception/Pkb', function (Request $request) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/Pkb');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

// Satu-satunya endpoint POST tambahan untuk wizard: checkQrCode bersifat
// baca (kode QR -> data kendaraan) walau memakai POST, dan memang dipakai
// tombol QR Code di formulir. Dibuka atas keputusan pemilik aplikasi.
// (vehicleservicehistory/dwh/history sempat dibuka lalu dicabut lagi:
// sumber riwayat servis ternyata GET VehicleServiceHistory biasa.)
Route::post('/docs-proxy/reception/qrcode/checkQrCode', function (Request $request) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/qrcode/checkQrCode');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

// Save and Print CAD di Step 6 memang MENULIS ke SDMS: insertCadPrint
// membuat record CAD dan membalas idmpmcad, yang lalu dipakai membuka
// PDF print_CAD/CetakCAD. Dibuka atas keputusan pemilik aplikasi agar
// tombol itu berfungsi persis seperti di SDMS; endpoint tulis CAD lain
// (insertCad, cancelCad, savePart) tetap tertutup.
Route::post('/docs-proxy/reception/Cad/insertCadPrint', function (Request $request) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/Cad/insertCadPrint');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

// DELETE reception/Cad/{idmpmcad} (dibuka 2026-12-09 atas keputusan
// pemilik aplikasi): di alur SDMS sendiri rekaman CAD lama dihapus
// sebelum simpan ulang (terbukti dari rekaman HAR: DELETE di antara
// siklus Save and Print), jadi hanya ada satu rekaman CAD aktif per
// kendaraan; dibuka agar aplikasi bisa membersihkan rekaman CAD
// lama/uji dengan cara yang sama.
Route::delete('/docs-proxy/reception/Cad/{id}', function (Request $request, $id) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/Cad/' . $id);
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

// insertNewCustomer adalah langkah pertama alur Save and Print CAD di
// SDMS: ia mendaftarkan draf PKB (TabKendaraan + TabDataKonsumen) dan
// insertCadPrint gagal (HTTP 500 dari SDMS) tanpanya. Sama-sama bagian
// dari alur simpan CAD yang disetujui pemilik aplikasi.
Route::post('/docs-proxy/reception/Cad/insertNewCustomer', function (Request $request) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/Cad/insertNewCustomer');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

// Simpan final PKB (keputusan pemilik aplikasi 2026-12-09): POST
// reception/pkb/create menerbitkan PKB sungguhan di SDMS (payloadnya
// amplop yang sama dengan draf insertNewCustomer ditambah TabPekerjaan,
// TabEstimasi, TabLcr dan idmpmcad; terbukti dari rekaman HAR alur SDMS
// sendiri, PKB terbit dengan nomor resmi). PUT reception/pkb/cancel
// membatalkan PKB berdasarkan IdPkb numerik - dibuka agar PKB hasil uji
// bisa dibersihkan dan pengguna bisa membatalkan dari aplikasi. Endpoint
// tulis PKB lain (saveLCR, jadwalservice) tetap tertutup.
Route::post('/docs-proxy/reception/pkb/create', function (Request $request) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/pkb/create');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

Route::put('/docs-proxy/reception/pkb/cancel', function (Request $request) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/pkb/cancel');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

// PUT reception/vehicleidentification/validate (dibuka 2026-12-09 atas
// keputusan pemilik aplikasi): di alur SDMS sendiri endpoint ini dipanggil
// setelah checkQrCode dan sebelum insertNewCustomer, membalas
// {isValid, isqr}; dibuka untuk menguji apakah ia prasyarat simpan final
// PKB (create membalas HTTP 500 tanpa sebab yang terlihat di payload).
Route::put('/docs-proxy/reception/vehicleidentification/validate', function (Request $request) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/vehicleidentification/validate');
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);


// Allowlist GET tambahan untuk wizard pembuatan PKB: endpoint referensi dan
// lookup yang dipakai langkah-langkah formulir PKB di SDMS (sumber: koleksi
// Postman project, folder "PKB/Create PKB"). Hanya GET yang dibuka di sini.
// Endpoint tulis lain yang juga dipakai wizard - PUT
// reception/vehicleidentification/validate, POST reception/pkb/jadwalservice,
// POST reception/vehicleservicehistory/dwh/history - sengaja TIDAK dibuka;
// membuka mereka perlu keputusan terpisah.
$pkbWizardGetProxy = [
    // Daftar PKB di SDMS (dipakai aplikasi SDMS sendiri untuk list PKB;
    // dibuka 2026-12-09 agar daftar & status PKB bisa dicek dari aplikasi)
    'reception/Pkb/readPkb' => 'api/reception/Pkb/readPkb',
    // Langkah 1 - Data Kendaraan
    'lov/color' => 'api/lov/color',
    'reception/vehicleidentification' => 'api/reception/vehicleidentification',
    'reception/vehicleidentification/GetDateBuy' => 'api/reception/vehicleidentification/GetDateBuy',
    // Langkah 2 - Data Konsumen
    'LOV/province' => 'API/LOV/province',
    'LOV/city' => 'API/LOV/city',
    'LOV/district' => 'API/LOV/district',
    'LOV/village' => 'API/LOV/village',
    'LOV/custtype' => 'API/LOV/custtype',
    'LOV/relation' => 'API/LOV/relation',
    'LOV/reason' => 'API/LOV/reason',
    'LOV/customername' => 'API/LOV/customername',
    'LOV/nik' => 'API/LOV/nik',
    'reception/customertab1' => 'API/reception/customertab1',
    'reception/pkb/validateNik' => 'api/reception/pkb/validateNik',
    'loyalty/check-tier' => 'api/loyalty/check-tier',
    // Langkah 3 - LCR
    'lov/stepslcr' => 'api/lov/stepslcr',
    'reception/pkb/checkLCR' => 'api/reception/pkb/checkLCR',
    'reception/pkb/historyLCR' => 'api/reception/pkb/historyLCR',
    'master/BookingSlot/ReadSlots' => 'api/master/BookingSlot/ReadSlots',
    // Langkah 4 - Riwayat Service
    'reception/VehicleServiceHistory' => 'api/reception/VehicleServiceHistory',
    // Langkah 5 - Suggest Pekerjaan
    'reception/service/JobSuggestService' => 'API/reception/service/JobSuggestService',
    // Langkah 6 - CAD (Condition And Diagnose)
    'template-cad' => 'api/template-cad',
    'template-cad-lov-product' => 'api/template-cad-lov-product',
    'reception/Cad/getdatatemplate' => 'api/reception/Cad/getdatatemplate',
    'reception/Cad/getPartCad' => 'api/reception/Cad/getPartCad',
    'lov/RemPartOli' => 'api/lov/RemPartOli',
    'lov/RemPartAvailable' => 'api/lov/RemPartAvailable',
    'lov/RemPartByVehicle' => 'api/lov/RemPartByVehicle',
    'print_CAD/CetakCAD' => 'api/print_CAD/CetakCAD',
    'reception/Part/GetListPartByCategory' => 'api/reception/Part/GetListPartByCategory',
    'master/MasterProduct/GetProductByCategory' => 'api/master/MasterProduct/GetProductByCategory',
    // Langkah 7 - Pekerjaan
    'reception/GroupService' => 'api/reception/GroupService',
    'reception/ProductCategory/Services/Detail' => 'api/reception/ProductCategory/Services/Detail',
    'reception/part' => 'api/reception/part',
    'reception/part/detail' => 'api/reception/part/detail',
    'lov/rempart' => 'api/lov/rempart',
    'reception/keluhanai/pull' => 'api/reception/keluhanai/pull',
    'reception/part/checkItemBlacklist' => 'api/reception/part/checkItemBlacklist',
    'reception/price/standardrate' => 'api/reception/price/standardrate',
    'master/MasterServiceKpbDigital/service/getdata' => 'api/master/MasterServiceKpbDigital/service/getdata',
    'lov/PromoImage' => 'api/lov/PromoImage',
    'master/ActPromotion/getActProm' => 'api/master/ActPromotion/getActProm',
    'master/ActPromotion/getActPromDefault' => 'api/master/ActPromotion/getActPromDefault',
    // Langkah 8 - Estimasi
    'lov/queueType' => 'api/lov/queueType',
    'part/deposit' => 'api/part/deposit',
    'part/deposit/GetIsDeposit' => 'api/part/deposit/GetIsDeposit',
    // Langkah 9 - Info Booking
    'booking/BookingSlot/InfoBookEst' => 'api/booking/BookingSlot/InfoBookEst',
    'booking/BookingSlot/InfoFromBook' => 'api/booking/BookingSlot/InfoFromBook',
    'booking/BookingSlot/GetReason' => 'api/booking/BookingSlot/GetReason',
    'booking/BookingSlot/GetVehicleNumber' => 'api/booking/BookingSlot/GetVehicleNumber',
    'booking/brompit/lamentation' => 'api/booking/brompit/lamentation',
    'booking/brompit/check/booking' => 'api/booking/brompit/check/booking',
    'booking/brompit/check-booking-brompit' => 'api/booking/brompit/check-booking-brompit',
    'setting/isactive' => 'api/setting/isactive',
];

foreach ($pkbWizardGetProxy as $localPath => $sdmsPath) {
    Route::get('/docs-proxy/' . $localPath, function (Request $request) use ($sdmsPath) {
        $controller = app(ApiProxyController::class);
        return $controller->proxy($request, $sdmsPath);
    })->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);
}

// Endpoint wizard dengan parameter di path-nya.
Route::get('/docs-proxy/lov/MasterKaryawan/check-is-employee/{machine}/{nik}', function (Request $request, $machine, $nik) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/lov/MasterKaryawan/check-is-employee/' . $machine . '/' . $nik);
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

Route::get('/docs-proxy/reception/pkb/jobsuggest/{id}', function (Request $request, $id) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/pkb/jobsuggest/' . $id);
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

Route::get('/docs-proxy/booking/brompit/GetDataBookingAmount/{machine}', function (Request $request, $machine) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/booking/brompit/GetDataBookingAmount/' . $machine);
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

Route::get('/docs-proxy/template-cad-detail/{id}', function (Request $request, $id) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/template-cad-detail/' . $id);
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

Route::get('/docs-proxy/reception/ProductCategory/Services/Lov/{id}', function (Request $request, $id) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/reception/ProductCategory/Services/Lov/' . $id);
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);

Route::get('/docs-proxy/booking/brompit/GetDataBookingAmount/{machine}', function (Request $request, $machine) {
    $controller = app(ApiProxyController::class);
    return $controller->proxy($request, 'api/booking/brompit/GetDataBookingAmount/' . $machine);
})->middleware(['web', 'auth', 'permission:sdms-pkb-manage']);
