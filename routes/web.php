<?php

use App\Http\Controllers\Apps\AuditLogController;
use App\Http\Controllers\Apps\BusinessProfileController;
use App\Http\Controllers\Apps\CustomerController;
use App\Http\Controllers\Apps\PaymentSettingController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\PermissionController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\Reports\PartSalesProfitReportController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\UserController;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use App\Http\Controllers\Apps\ServiceCategoryController;
use App\Http\Controllers\Apps\PartCategoryController;
use App\Http\Controllers\Apps\ServiceController;
use App\Http\Controllers\Apps\VehicleController;
use App\Http\Controllers\Apps\PartPurchaseController;
use App\Http\Controllers\PartSaleController;
use App\Http\Controllers\Apps\PartSalesOrderController;
use App\Http\Controllers\Apps\PartPurchaseOrderController;
use App\Http\Controllers\Apps\PartStockHistoryController;
use App\Http\Controllers\Apps\StockOpnameController;
use App\Http\Controllers\Apps\LowStockAlertController;
use App\Http\Controllers\Apps\CashManagementController;
use App\Http\Controllers\Apps\VoucherController;
use App\Http\Controllers\Apps\DataImportController;
use App\Http\Controllers\Apps\WhatsAppLogController;
use App\Http\Controllers\Apps\WhatsAppSettingController;
use App\Http\Controllers\Apps\WhatsAppMessageController;
use App\Http\Controllers\Apps\WhatsAppGoController;
use App\Http\Controllers\Apps\WhatsAppDockerController;
use App\Http\Controllers\Webhooks\WhatsAppWebhookController;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;

// Include authentication routes
require __DIR__.'/auth.php';

Route::get('/', function () {
    return Inertia::render('Welcome', [
        'canLogin'       => Route::has('login'),
        'canRegister'    => Route::has('register'),
        'laravelVersion' => Application::VERSION,
        'phpVersion'     => PHP_VERSION,
    ]);
});

Route::get('/secure', function (Request $request) {
    abort_unless($request->isSecure(), 403, 'Halaman ini hanya bisa diakses lewat HTTPS.');

    return view('secure');
})->name('secure');

// Test route untuk cek permissions
Route::get('/test-permissions', function () {
    if (!Auth::check()) {
        return 'User not authenticated. Please login first.';
    }

    $user = Auth::user();
    $permissions = $user->getAllPermissions()->pluck('name');

    return [
        'user' => $user->name,
        'email' => $user->email,
        'roles' => $user->roles->pluck('name'),
        'permissions_count' => $permissions->count(),
        'permissions' => $permissions->sort()->values(),
    ];
})->middleware('auth');

// URL lama Mutasi Stok dari bundle/menu lama di laptop bengkel (Papan Status id 97).
Route::get('/stock-movements', function () {
    return redirect()->route('part-stock-history.index');
})->middleware(['auth', 'permission:part-stock-history-access|parts-stock-access'])->name('legacy.stock-movements');

Route::group(['prefix' => 'dashboard', 'middleware' => ['auth']], function () {
    Route::get('/notifications', [NotificationController::class, 'index'])->name('notifications.index');
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead'])->name('notifications.read-all');
    Route::post('/notifications/mark-read', [NotificationController::class, 'markRead'])->name('notifications.read');
    Route::post('/notifications/delete', [NotificationController::class, 'destroy'])->name('notifications.destroy');
    Route::get('/whatsapp/go', WhatsAppGoController::class)->middleware('permission:whatsapp-access')->name('whatsapp.go.index');
    Route::post('/whatsapp/go/docker/start', [WhatsAppDockerController::class, 'start'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.go.docker.start');
    Route::post('/whatsapp/go/docker/stop', [WhatsAppDockerController::class, 'stop'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.go.docker.stop');
    Route::post('/whatsapp/go/docker/restart', [WhatsAppDockerController::class, 'restart'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.go.docker.restart');
    Route::get('/whatsapp/go/docker/status', [WhatsAppDockerController::class, 'status'])->middleware('permission:whatsapp-access')->name('whatsapp.go.docker.status');
    // Local binary control (non-Docker)
    Route::post('/whatsapp/go/local/start', [WhatsAppDockerController::class, 'localStart'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.go.local.start');
    Route::post('/whatsapp/go/local/stop', [WhatsAppDockerController::class, 'localStop'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.go.local.stop');
    Route::get('/whatsapp/go/local/status', [WhatsAppDockerController::class, 'localStatus'])->middleware('permission:whatsapp-access')->name('whatsapp.go.local.status');
    Route::get('/whatsapp/overview', [WhatsAppLogController::class, 'overview'])->middleware('permission:whatsapp-access')->name('whatsapp.overview');
    Route::get('/whatsapp/device', [WhatsAppLogController::class, 'device'])->middleware('permission:whatsapp-access')->name('whatsapp.device');
    Route::get('/whatsapp/logs', [WhatsAppLogController::class, 'index'])->middleware('permission:whatsapp-access')->name('whatsapp.logs.index');
    Route::get('/whatsapp/queue-monitor', [WhatsAppLogController::class, 'queueMonitor'])->middleware('permission:whatsapp-access')->name('whatsapp.queue-monitor.index');
    Route::get('/whatsapp/settings', [WhatsAppSettingController::class, 'edit'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.settings.edit');
    Route::put('/whatsapp/settings', [WhatsAppSettingController::class, 'update'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.settings.update');
    Route::get('/whatsapp/health/check', [WhatsAppLogController::class, 'healthCheck'])->middleware('permission:whatsapp-access')->name('whatsapp.health.check');
    Route::post('/whatsapp/worker/run-once', [WhatsAppLogController::class, 'runWorkerOnce'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.worker.run-once');
    Route::post('/whatsapp/worker/restart', [WhatsAppLogController::class, 'restartWorkers'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.worker.restart');
    Route::post('/whatsapp/logs/outbound/{outbound}/retry', [WhatsAppLogController::class, 'retry'])->middleware('permission:whatsapp-access')->name('whatsapp.logs.retry');
    Route::get('/whatsapp/messages', [WhatsAppMessageController::class, 'index'])->middleware('permission:whatsapp-access')->name('whatsapp.messages.index');
    Route::post('/whatsapp/messages/broadcast', [WhatsAppMessageController::class, 'broadcast'])->middleware('permission:whatsapp-settings-access')->name('whatsapp.messages.broadcast');
    Route::post('/whatsapp/messages/appointments/{appointment}/reminder', [WhatsAppMessageController::class, 'sendReminder'])->middleware('permission:appointments-update')->name('whatsapp.messages.reminder');

    Route::get('/', [DashboardController::class, 'index'])->middleware(['auth', 'verified', 'permission:dashboard-access'])->name('dashboard');
    Route::get('/permissions', [PermissionController::class, 'index'])->middleware('permission:permissions-access')->name('permissions.index');
    // Audit log baca-saja, hanya super-admin; tanpa rute ubah/hapus.
    Route::get('/audit-logs', [AuditLogController::class, 'index'])->middleware('permission:audit-logs-access')->name('audit-logs.index');
    // roles route
    Route::resource('/roles', RoleController::class)
        ->except(['create', 'edit', 'show'])
        ->middlewareFor('index', 'permission:roles-access')
        ->middlewareFor('store', 'permission:roles-create')
        ->middlewareFor('update', 'permission:roles-update')
        ->middlewareFor('destroy', 'permission:roles-delete');
    // users route
    Route::resource('/users', UserController::class)
        ->except('show')
        ->middlewareFor('index', 'permission:users-access')
        ->middlewareFor(['create', 'store'], 'permission:users-create')
        ->middlewareFor(['edit', 'update'], 'permission:users-update')
        ->middlewareFor('destroy', 'permission:users-delete');

    // customers search (AJAX) - MUST be before resource route to avoid conflict
    Route::get('/customers/search', [CustomerController::class, 'search'])->middleware('permission:customers-access|appointments-create|appointments-update|vehicles-create|vehicles-edit|whatsapp-access|service-orders-create|service-orders-update')->name('customers.search');

    Route::resource('customers', CustomerController::class)
        ->middlewareFor(['index', 'show'], 'permission:customers-access')
        ->middlewareFor(['create', 'store'], 'permission:customers-create')
        ->middlewareFor(['edit', 'update'], 'permission:customers-edit')
        ->middlewareFor('destroy', 'permission:customers-delete');
    Route::post('/customers/{customer}/whatsapp/check', [CustomerController::class, 'checkWhatsApp'])->middleware('permission:customers-access')->name('customers.whatsapp.check');

    // Vehicles Management
    Route::resource('vehicles', VehicleController::class)
        ->middlewareFor(['index', 'show'], 'permission:vehicles-access')
        ->middlewareFor(['create', 'store'], 'permission:vehicles-create')
        ->middlewareFor(['edit', 'update'], 'permission:vehicles-edit')
        ->middlewareFor('destroy', 'permission:vehicles-delete');
    Route::post('/vehicles/{vehicle}/transfer-ownership', [VehicleController::class, 'transferOwnership'])
        ->middleware('permission:vehicles-edit')
        ->name('vehicles.transfer-ownership');
    Route::get('/vehicles/{vehicle}/maintenance-insights', [VehicleController::class, 'maintenanceInsights'])
        ->middleware('permission:vehicles-access')
        ->name('vehicles.maintenance.insights');
    Route::get('/vehicles/{vehicle}/with-history', [VehicleController::class, 'getWithHistory'])
        ->middleware('permission:vehicles-access')
        ->name('vehicles.with-history');
    Route::get('/vehicles/{vehicle}/service-history', [VehicleController::class, 'getServiceHistory'])
        ->middleware('permission:vehicles-access')
        ->name('vehicles.service-history');

    // Recommendations
    Route::get('/vehicles/{vehicle}/recommendations', [\App\Http\Controllers\Apps\RecommendationController::class, 'getVehicleRecommendations'])
        ->middleware('permission:vehicles-access')
        ->name('vehicles.recommendations');
    Route::get('/vehicles/{vehicle}/maintenance-schedule', [\App\Http\Controllers\Apps\RecommendationController::class, 'getMaintenanceSchedule'])
        ->middleware('permission:vehicles-access')
        ->name('vehicles.maintenance-schedule');

    // Tipe Motor (master lintas merek)
    Route::get('/vehicle-types', [\App\Http\Controllers\Apps\VehicleTypeController::class, 'index'])->middleware('permission:vehicle-types-access')->name('vehicle-types.index');
    Route::post('/vehicle-types', [\App\Http\Controllers\Apps\VehicleTypeController::class, 'store'])->middleware('permission:vehicle-types-create')->name('vehicle-types.store');
    Route::put('/vehicle-types/{vehicleType}', [\App\Http\Controllers\Apps\VehicleTypeController::class, 'update'])->middleware('permission:vehicle-types-update')->name('vehicle-types.update');
    Route::delete('/vehicle-types/{vehicleType}', [\App\Http\Controllers\Apps\VehicleTypeController::class, 'destroy'])->middleware('permission:vehicle-types-delete')->name('vehicle-types.destroy');

    // Service Categories
    Route::resource('service-categories', ServiceCategoryController::class)
        ->except(['show'])
        ->middlewareFor(['index'], 'permission:service-categories-access')
        ->middlewareFor(['create', 'store'], 'permission:service-categories-create')
        ->middlewareFor(['edit', 'update'], 'permission:service-categories-edit')
        ->middlewareFor('destroy', 'permission:service-categories-delete');

    // Part Categories
    Route::resource('part-categories', PartCategoryController::class)
        ->except(['show'])
        ->middlewareFor(['index'], 'permission:part-categories-access')
        ->middlewareFor(['create', 'store'], 'permission:part-categories-create')
        ->middlewareFor(['edit', 'update'], 'permission:part-categories-edit')
        ->middlewareFor('destroy', 'permission:part-categories-delete');
    Route::post('part-categories/storeAjax', [PartCategoryController::class, 'storeAjax'])->middleware('permission:part-categories-create')->name('part-categories.storeAjax');

    // Services Management (ekspor sebelum resource agar tidak tertangkap show)
    Route::get('services/trigger-search', [ServiceController::class, 'triggerSearch'])
        ->middleware('permission:services-create|services-edit')
        ->name('services.trigger-search');
    Route::get('services/export', [ServiceController::class, 'export'])
        ->middleware('permission:reports-access')
        ->name('services.export');
    Route::resource('services', ServiceController::class)
        ->except(['show'])
        ->middlewareFor(['index'], 'permission:services-access')
        ->middlewareFor(['create', 'store'], 'permission:services-create')
        ->middlewareFor(['edit', 'update'], 'permission:services-edit')
        ->middlewareFor('destroy', 'permission:services-delete');

    // Vouchers Management
    // Picker kelayakan form voucher: pencarian server terbatas,
    // permission pengelola voucher yang sudah ada.
    Route::get('vouchers/eligibility-search', [VoucherController::class, 'eligibilitySearch'])
        ->middleware('permission:vouchers-create|vouchers-edit')
        ->name('vouchers.eligibility-search');
    Route::resource('vouchers', VoucherController::class)
        ->except(['show'])
        ->middlewareFor(['index'], 'permission:vouchers-access')
        ->middlewareFor(['create', 'store'], 'permission:vouchers-create')
        ->middlewareFor(['edit', 'update'], 'permission:vouchers-edit')
        ->middlewareFor('destroy', 'permission:vouchers-delete');
    // Preview dipakai kasir saat penjualan service/part, bukan hanya pengelola voucher.
    Route::post('vouchers/preview', [VoucherController::class, 'preview'])
        ->middleware('permission:vouchers-use|vouchers-access|service-orders-create|service-orders-update|part-sales-create|part-sales-edit')
        ->name('vouchers.preview');
    Route::patch('vouchers/{voucher}/status', [VoucherController::class, 'updateStatus'])
        ->middleware('permission:vouchers-edit')
        ->name('vouchers.status');
    Route::get('vouchers/{voucher}/usages', [VoucherController::class, 'usages'])
        ->middleware('permission:vouchers-access')
        ->name('vouchers.usages.index');
    Route::get('vouchers/{voucher}/usages/export', [VoucherController::class, 'usagesExport'])
        ->middleware('permission:vouchers-access')
        ->name('vouchers.usages.export');

    // Data import management
    Route::get('/imports', [DataImportController::class, 'index'])
        ->middleware('permission:imports-access')
        ->name('imports.index');
    Route::post('/imports', [DataImportController::class, 'store'])
        ->middleware('permission:imports-create')
        ->name('imports.store');
    Route::get('/imports/templates/{type}', [DataImportController::class, 'template'])
        ->middleware('permission:imports-access')
        ->name('imports.template');

    // SDMS API authentication page (Inertia)
    Route::get('/sdms-auth', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'index'])
        ->middleware('permission:sdms-access')
        ->name('sdms.auth.index');

    Route::post('/sdms-auth', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'login'])
        ->middleware('permission:sdms-access')
        ->name('sdms.auth.login');

    // SDMS dashboard (shows token & quick links)
    Route::get('/sdms', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'dashboard'])
        ->middleware('permission:sdms-access')
        ->name('sdms.dashboard');

    // SDMS PKB list (Inertia page)
    Route::get('/sdms/pkb', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'pkb'])
        ->middleware('permission:sdms-pkb-manage')
        ->name('sdms.pkb.index');

    // Batch PKB SDMS: pratinjau lokal siap/dilewati/sudah aktif
    Route::get('/sdms/batch', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'batch'])
        ->middleware('permission:sdms-access')
        ->name('sdms.pkb-batch');

    // Backend antrean sinkron SDMS (kontrak Mek): pratinjau, eksekusi
    // batch hanya baris ready, dan retry per order. Pengirim SDMS mati
    // secara bawaan (SDMS_SYNC_ENABLED), antrean tidak menulis produksi.
    Route::get('/sdms/batch-pkb', [\App\Http\Controllers\Apps\SdmsSyncController::class, 'batchPage'])
        ->middleware('permission:sdms.batch.view|sdms-access')->name('sdms.batch-pkb.index');
    Route::post('/sdms/batch-pkb/preview', [\App\Http\Controllers\Apps\SdmsSyncController::class, 'preview'])
        ->middleware('permission:sdms.batch.view|sdms-access')->name('sdms.batch-pkb.preview');
    Route::post('/sdms/batch-pkb', [\App\Http\Controllers\Apps\SdmsSyncController::class, 'storeBatch'])
        ->middleware('permission:sdms.batch.create')->name('sdms.batch-pkb.store');
    Route::get('/sdms/batch-pkb/{batch}', [\App\Http\Controllers\Apps\SdmsSyncController::class, 'showBatch'])
        ->middleware('permission:sdms.batch.view|sdms-access')->name('sdms.batch-pkb.show');
    Route::post('/service-orders/{id}/sdms-sync/retry', [\App\Http\Controllers\Apps\SdmsSyncController::class, 'retry'])
        ->middleware('permission:sdms.sync.retry')->name('service-orders.sdms-sync.retry');

    Route::get('/sdms/pkb/create', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'createPkb'])
        ->middleware('permission:sdms-pkb-manage')
        ->name('sdms.pkb.create');

    Route::get('/sdms/pkb/{id}/edit', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'editPkb'])
        ->middleware('permission:sdms-pkb-manage')
        ->name('sdms.pkb.edit');

    // SDMS Proxy Lab (diagnostik lokal; controller menolak di luar local)
    Route::get('/sdms/proxy-lab', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'proxyLab'])
        ->middleware('permission:sdms-pkb-manage')
        ->name('sdms.proxy-lab');

    // SDMS Delivery Orders (List Pemesanan) - Inertia page
    Route::get('/sdms/delivery-orders', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'deliveryOrders'])
        ->middleware('permission:sdms-access')
        ->name('sdms.delivery.index');

    // SDMS SPG detail page
    Route::get('/sdms/spg', [\App\Http\Controllers\Apps\SDMSAuthController::class, 'spg'])
        ->middleware('permission:sdms-access')
        ->name('sdms.spg.index');

    Route::post('services/bulk-status', [ServiceController::class, 'bulkStatus'])
        ->middleware('permission:services-edit')
        ->name('services.bulk-status');
    Route::post('services/bulk-delete', [ServiceController::class, 'bulkDelete'])
        ->middleware('permission:services-delete')
        ->name('services.bulk-delete');
    // mechanics management
    Route::get('/mechanics', [\App\Http\Controllers\Apps\MechanicController::class, 'index'])->middleware('permission:mechanics-access')->name('mechanics.index');
    Route::post('/mechanics', [\App\Http\Controllers\Apps\MechanicController::class, 'store'])->middleware('permission:mechanics-create')->name('mechanics.store');
    Route::patch('/mechanics/{id}', [\App\Http\Controllers\Apps\MechanicController::class, 'update'])->middleware('permission:mechanics-update')->name('mechanics.update');
    Route::patch('/mechanics/{id}/status', [\App\Http\Controllers\Apps\MechanicController::class, 'updateStatus'])->middleware('permission:mechanics-update')->name('mechanics.status');
    Route::delete('/mechanics/{id}', [\App\Http\Controllers\Apps\MechanicController::class, 'destroy'])->middleware('permission:mechanics-delete')->name('mechanics.destroy');

    //suppliers management
    Route::get('/suppliers', [\App\Http\Controllers\Apps\SupplierController::class, 'index'])->middleware('permission:suppliers-access')->name('suppliers.index');
    Route::post('/suppliers', [\App\Http\Controllers\Apps\SupplierController::class, 'store'])->middleware('permission:suppliers-create')->name('suppliers.store');
    // Tambah supplier cepat di tengah transaksi: pengguna pembelian
    // cukup, tidak perlu permission master supplier.
    Route::post('/suppliers/storeAjax', [\App\Http\Controllers\Apps\SupplierController::class, 'storeAjax'])->middleware('permission:suppliers-create|part-purchases-create|part-purchases-update')->name('suppliers.storeAjax');
    Route::patch('/suppliers/{id}', [\App\Http\Controllers\Apps\SupplierController::class, 'update'])->middleware('permission:suppliers-update')->name('suppliers.update');
    Route::patch('/suppliers/{id}/status', [\App\Http\Controllers\Apps\SupplierController::class, 'updateStatus'])->middleware('permission:suppliers-update')->name('suppliers.status');
    Route::delete('/suppliers/{id}', [\App\Http\Controllers\Apps\SupplierController::class, 'destroy'])->middleware('permission:suppliers-delete')->name('suppliers.destroy');

    // parts management
    Route::get('/parts', [\App\Http\Controllers\Apps\PartController::class, 'index'])->middleware('permission:parts-access')->name('parts.index');
    Route::get('/parts/low-stock', [LowStockAlertController::class, 'index'])->middleware('permission:parts-access')->name('parts.low-stock');
    Route::get('/parts/sdms-price-check', [\App\Http\Controllers\Apps\PartController::class, 'sdmsPriceCheck'])->middleware('permission:parts-access|parts-create|parts-update')->name('parts.sdms-price-check');
    Route::get('/parts/create', [\App\Http\Controllers\Apps\PartController::class, 'create'])->middleware('permission:parts-create')->name('parts.create');
    // parts stock / movements (redirect to unified history)
    Route::get('/parts/stock', function () {
        return redirect()->route('part-stock-history.index');
    })->middleware('permission:parts-stock-access|part-stock-history-access')->name('parts.stock.index');
    Route::get('/parts/stock/in', [\App\Http\Controllers\Apps\PartStockController::class, 'createIn'])->middleware('permission:parts-stock-in')->name('parts.stock.in.create');
    Route::post('/parts/stock/in', [\App\Http\Controllers\Apps\PartStockController::class, 'storeIn'])->middleware('permission:parts-stock-in')->name('parts.stock.in.store');
    Route::get('/parts/stock/out', [\App\Http\Controllers\Apps\PartStockController::class, 'createOut'])->middleware('permission:parts-stock-out')->name('parts.stock.out.create');
    Route::post('/parts/stock/out', [\App\Http\Controllers\Apps\PartStockController::class, 'storeOut'])->middleware('permission:parts-stock-out')->name('parts.stock.out.store');
    Route::get('/parts/stock/part-info', [\App\Http\Controllers\Apps\PartStockController::class, 'partInfo'])->middleware('permission:parts-stock-in|parts-stock-out|parts-stock-opname|part-stock-history-access|parts-stock-access')->name('parts.stock.part-info');
    Route::get('/parts/{id}', [\App\Http\Controllers\Apps\PartController::class, 'show'])->middleware('permission:parts-access')->name('parts.show');
    Route::get('/parts/{id}/edit', [\App\Http\Controllers\Apps\PartController::class, 'edit'])->middleware('permission:parts-update')->name('parts.edit');
    Route::post('/parts', [\App\Http\Controllers\Apps\PartController::class, 'store'])->middleware('permission:parts-create|part-sales-create|part-sales-edit|part-purchases-create|part-purchases-update')->name('parts.store');
    Route::patch('/parts/{id}', [\App\Http\Controllers\Apps\PartController::class, 'update'])->middleware('permission:parts-update')->name('parts.update');
    Route::delete('/parts/{id}', [\App\Http\Controllers\Apps\PartController::class, 'destroy'])->middleware('permission:parts-delete')->name('parts.destroy');

    // Part Purchases
    Route::get('/part-purchases', [PartPurchaseController::class, 'index'])->middleware('permission:part-purchases-access')->name('part-purchases.index');
    Route::get('/part-purchases/export', [PartPurchaseController::class, 'export'])->middleware('permission:part-purchases-export')->name('part-purchases.export');
    Route::get('/part-purchases/create', [PartPurchaseController::class, 'create'])->middleware('permission:part-purchases-create')->name('part-purchases.create');
    Route::post('/part-purchases', [PartPurchaseController::class, 'store'])->middleware('permission:part-purchases-create')->name('part-purchases.store');
    Route::get('/part-purchases/{id}', [PartPurchaseController::class, 'show'])->middleware('permission:part-purchases-access')->name('part-purchases.show');
    Route::get('/part-purchases/{id}/print', [PartPurchaseController::class, 'print'])->middleware('permission:part-purchases-access')->name('part-purchases.print');
    Route::get('/part-purchases/{id}/edit', [PartPurchaseController::class, 'edit'])->middleware('permission:part-purchases-update')->name('part-purchases.edit');
    Route::put('/part-purchases/{id}', [PartPurchaseController::class, 'update'])->middleware('permission:part-purchases-update')->name('part-purchases.update');
    Route::post('/part-purchases/{id}/due-date', [PartPurchaseController::class, 'updateDueDate'])->middleware('permission:part-purchases-update')->name('part-purchases.due-date');
    Route::post('/part-purchases/{id}/update-payment', [PartPurchaseController::class, 'updatePayment'])->middleware('permission:part-purchases-update')->name('part-purchases.update-payment');
    Route::post('/part-purchases/{id}/update-status', [PartPurchaseController::class, 'updateStatus'])->middleware('permission:part-purchases-update')->name('part-purchases.update-status');
    // Retur pembelian boleh kasir beralasan (keputusan Dany
    // 2026-12-31); koreksi detail tetap khusus super-admin.
    Route::post('/part-purchases/{id}/details/{detailId}/return', [PartPurchaseController::class, 'returnDetail'])->middleware('permission:part-purchases-return')->name('part-purchases.details.return');
    Route::post('/part-purchases/{id}/details/{detailId}/correct', [PartPurchaseController::class, 'correctDetail'])->middleware('role:super-admin')->name('part-purchases.details.correct');

    // Part Sales Orders - DISABLED
    // Route::get('/part-sales-orders', [PartSalesOrderController::class, 'index'])->middleware('permission:part-sales-orders-access')->name('part-sales-orders.index');
    // Route::get('/part-sales-orders/create', [PartSalesOrderController::class, 'create'])->middleware('permission:part-sales-orders-create')->name('part-sales-orders.create');
    // Route::post('/part-sales-orders', [PartSalesOrderController::class, 'store'])->middleware('permission:part-sales-orders-create')->name('part-sales-orders.store');
    // Route::get('/part-sales-orders/{id}', [PartSalesOrderController::class, 'show'])->middleware('permission:part-sales-orders-access')->name('part-sales-orders.show');
    // Route::post('/part-sales-orders/{id}/update-status', [PartSalesOrderController::class, 'updateStatus'])->middleware('permission:part-sales-orders-update')->name('part-sales-orders.update-status');

    // Part Sales (Direct Sales & Invoices)
    Route::get('/part-sales', [PartSaleController::class, 'index'])->middleware('permission:part-sales-access')->name('part-sales.index');
    Route::get('/part-sales/export', [PartSaleController::class, 'export'])->middleware('permission:part-sales-export')->name('part-sales.export');
    Route::get('/part-sales/create', [PartSaleController::class, 'create'])->middleware('permission:part-sales-create')->name('part-sales.create');
    Route::post('/part-sales', [PartSaleController::class, 'store'])->middleware('permission:part-sales-create')->name('part-sales.store');
    Route::get('/part-sales/warranties', [PartSaleController::class, 'warranties'])->middleware('permission:part-sales-access')->name('part-sales.warranties.index');
    Route::get('/part-sales/warranties/export', [PartSaleController::class, 'exportWarranties'])->middleware('permission:part-sales-export')->name('part-sales.warranties.export');
    Route::get('/part-sales/{partSale}', [PartSaleController::class, 'show'])->middleware('permission:part-sales-show')->name('part-sales.show');
    Route::get('/part-sales/{partSale}/print', [PartSaleController::class, 'print'])->middleware('permission:part-sales-show')->name('part-sales.print');
    Route::get('/part-sales/{partSale}/edit', [PartSaleController::class, 'edit'])->middleware('permission:part-sales-edit')->name('part-sales.edit');
    Route::put('/part-sales/{partSale}', [PartSaleController::class, 'update'])->middleware('permission:part-sales-edit')->name('part-sales.update');
    Route::delete('/part-sales/{partSale}', [PartSaleController::class, 'destroy'])->middleware('permission:part-sales-delete')->name('part-sales.destroy');
    Route::post('/part-sales/{partSale}/update-payment', [PartSaleController::class, 'updatePayment'])->middleware('permission:part-sales-edit')->name('part-sales.update-payment');
    Route::post('/part-sales/{partSale}/update-status', [PartSaleController::class, 'updateStatus'])->middleware('permission:part-sales-edit')->name('part-sales.update-status');
    Route::post('/part-sales/{id}/whatsapp/notify-ready', [PartSaleController::class, 'sendWhatsAppReadyNotification'])->middleware('permission:part-sales-edit')->name('part-sales.whatsapp.notify-ready');
    Route::post('/part-sales/{partSale}/details/{detail}/return', [PartSaleController::class, 'returnDetail'])->middleware('permission:part-sales-edit')->name('part-sales.details.return');
    Route::post('/part-sales/{partSale}/details/{detail}/claim-warranty', [PartSaleController::class, 'claimWarranty'])->middleware('permission:part-sales-warranty-claim')->name('part-sales.details.claim-warranty');
    Route::post('/part-sales/create-from-order', [PartSaleController::class, 'createFromOrder'])->middleware('permission:part-sales-create')->name('part-sales.create-from-order');

    // Part Purchase Orders - DISABLED
    // Route::get('/part-purchase-orders', [PartPurchaseOrderController::class, 'index'])->middleware('permission:part-purchase-orders-access')->name('part-purchase-orders.index');
    // Route::get('/part-purchase-orders/create', [PartPurchaseOrderController::class, 'create'])->middleware('permission:part-purchase-orders-create')->name('part-purchase-orders.create');
    // Route::post('/part-purchase-orders', [PartPurchaseOrderController::class, 'store'])->middleware('permission:part-purchase-orders-create')->name('part-purchase-orders.store');
    // Route::get('/part-purchase-orders/{partPurchaseOrder}', [PartPurchaseOrderController::class, 'show'])->middleware('permission:part-purchase-orders-access')->name('part-purchase-orders.show');
    // Route::post('/part-purchase-orders/{partPurchaseOrder}/update-status', [PartPurchaseOrderController::class, 'updateStatus'])->middleware('permission:part-purchase-orders-update')->name('part-purchase-orders.update-status');

    // Part Stock History
    // URL lama dari bundle/menu lama diarahkan ke rute sebenarnya (Papan Status id 97).
    Route::get('/stock-movements', function () {
        return redirect()->route('part-stock-history.index');
    })->middleware('permission:part-stock-history-access|parts-stock-access')->name('legacy.dashboard-stock-movements');
    Route::get('/part-stock-history', [PartStockHistoryController::class, 'index'])->middleware('permission:part-stock-history-access|parts-stock-access')->name('part-stock-history.index');
    Route::get('/part-stock-history/export', [PartStockHistoryController::class, 'export'])->middleware('permission:part-stock-history-export')->name('part-stock-history.export');
    Route::post('/part-stock-history/{movement}/reverse', [PartStockHistoryController::class, 'reverse'])->middleware('permission:parts-stock-adjust')->name('part-stock-history.reverse');

    // Opname stok per rak: hitung, ajukan, persetujuan selisih manajerial.
    Route::get('/part-stock-opname', [StockOpnameController::class, 'index'])->middleware('permission:parts-stock-opname')->name('part-stock-opname.index');
    Route::post('/part-stock-opname', [StockOpnameController::class, 'store'])->middleware('permission:parts-stock-opname')->name('part-stock-opname.store');
    Route::get('/part-stock-opname/{session}', [StockOpnameController::class, 'show'])->middleware('permission:parts-stock-opname')->name('part-stock-opname.show');
    Route::post('/part-stock-opname/{session}/count', [StockOpnameController::class, 'countItem'])->middleware('permission:parts-stock-opname')->name('part-stock-opname.count');
    Route::post('/part-stock-opname/{session}/submit', [StockOpnameController::class, 'submit'])->middleware('permission:parts-stock-opname')->name('part-stock-opname.submit');
    Route::post('/part-stock-opname/{session}/approve', [StockOpnameController::class, 'approve'])->middleware('permission:parts-stock-opname-approve')->name('part-stock-opname.approve');
    Route::post('/part-stock-opname/{session}/cancel', [StockOpnameController::class, 'cancel'])->middleware('permission:parts-stock-opname')->name('part-stock-opname.cancel');


    // suppliers create route
    Route::get('/suppliers/create', [\App\Http\Controllers\Apps\SupplierController::class, 'create'])->middleware('permission:suppliers-create')->name('suppliers.create');
    Route::get('/suppliers/{id}', [\App\Http\Controllers\Apps\SupplierController::class, 'show'])->middleware('permission:suppliers-access')->name('suppliers.show');
    Route::get('/suppliers/{id}/edit', [\App\Http\Controllers\Apps\SupplierController::class, 'edit'])->middleware('permission:suppliers-update')->name('suppliers.edit');

    // mechanics create route
    Route::get('/mechanics/create', [\App\Http\Controllers\Apps\MechanicController::class, 'create'])->middleware('permission:mechanics-create')->name('mechanics.create');
    Route::get('/mechanics/{id}/edit', [\App\Http\Controllers\Apps\MechanicController::class, 'edit'])->middleware('permission:mechanics-update')->name('mechanics.edit');

    // mechanics performance dashboard
    Route::get('/mechanics/performance/dashboard', [\App\Http\Controllers\Apps\MechanicPerformanceController::class, 'dashboard'])->middleware('permission:mechanics-access')->name('mechanics.performance.dashboard');
    Route::get('/mechanics/{id}', [\App\Http\Controllers\Apps\MechanicPerformanceController::class, 'show'])->middleware('permission:mechanics-access')->name('mechanics.show');
    Route::get('/mechanics/{id}/performance', [\App\Http\Controllers\Apps\MechanicPerformanceController::class, 'show'])->middleware('permission:mechanics-access')->name('mechanics.performance.show');
    Route::get('/mechanics/performance/export', [\App\Http\Controllers\Apps\MechanicPerformanceController::class, 'export'])->middleware('permission:reports-access')->name('mechanics.performance.export');

    //route customer store via AJAX (no redirect)
    Route::post('/customers/store-ajax', [CustomerController::class, 'storeAjax'])->middleware('permission:customers-create|part-sales-create|part-sales-edit|appointments-create|appointments-update')->name('customers.storeAjax');

    // Pencarian katalog server untuk formulir Order Service; hasil
    // terbatas, katalog part tidak pernah dimuat seluruhnya.
    Route::get('/catalog/search/parts', [\App\Http\Controllers\Apps\CatalogSearchController::class, 'parts'])->middleware('permission:service-orders-create|service-orders-update|part-sales-create|part-sales-edit|part-purchases-create|part-purchases-update|parts-stock-in|parts-stock-out|parts-stock-access|part-stock-history-access|parts-stock-opname|reports-access')->name('catalog.search.parts');
    Route::get('/catalog/search/services', [\App\Http\Controllers\Apps\CatalogSearchController::class, 'services'])->middleware('permission:service-orders-create|service-orders-update|appointments-create|appointments-update')->name('catalog.search.services');
    Route::get('/catalog/search/customers', [\App\Http\Controllers\Apps\CatalogSearchController::class, 'customers'])->middleware('permission:part-sales-create|part-sales-edit|appointments-create|appointments-update')->name('catalog.search.customers');
    Route::get('/catalog/search/suppliers', [\App\Http\Controllers\Apps\CatalogSearchController::class, 'suppliers'])->middleware('permission:part-purchases-create|part-purchases-update|parts-create|parts-update|parts-stock-in')->name('catalog.search.suppliers');
    Route::get('/catalog/search/vehicle-types', [\App\Http\Controllers\Apps\CatalogSearchController::class, 'vehicleTypes'])->middleware('permission:service-orders-create|service-orders-update|vehicles-create|vehicles-edit|parts-create|parts-update|services-create|services-edit|vehicle-types-access')->name('catalog.search.vehicle-types');

    // Pencarian global Cmd+K: rute cukup login, tiap kelompok hasil
    // digerbang permission modulnya di controller.
    Route::get('/global-search', \App\Http\Controllers\Apps\GlobalSearchController::class)->name('global-search');

    // service orders
    Route::get('/service-orders', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'index'])->middleware('permission:service-orders-access')->name('service-orders.index');
    Route::get('/service-orders/create', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'create'])->middleware('permission:service-orders-create')->name('service-orders.create');
    Route::get('/service-orders/quick-intake', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'createQuick'])->middleware('permission:service-orders-create')->name('service-orders.quick-intake.create');
    Route::post('/service-orders/quick-intake', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'storeQuick'])->middleware('permission:service-orders-create')->name('service-orders.quick-intake.store');
    Route::get('/service-orders/local-search', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'localSearch'])->middleware('permission:service-orders-create|service-orders-update')->name('service-orders.local-search');
    Route::get('/service-orders/plate-owner', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'plateOwner'])->middleware('permission:service-orders-create')->name('service-orders.plate-owner');
    Route::post('/service-orders/identity', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'saveIdentity'])->middleware('permission:service-orders-create|service-orders-update')->name('service-orders.save-identity');
    Route::get('/service-orders/{id}/print', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'print'])->middleware('permission:service-orders-access')->name('service-orders.print');
    Route::get('/service-orders/{id}', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'show'])->middleware('permission:service-orders-access')->name('service-orders.show');
    Route::post('/service-orders/{id}/whatsapp/send', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'sendWhatsAppSummary'])->middleware('permission:service-orders-access')->name('service-orders.whatsapp.send');
    Route::get('/service-orders/{id}/edit', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'edit'])->middleware('permission:service-orders-update')->name('service-orders.edit');
    Route::post('/service-orders', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'store'])->middleware('permission:service-orders-create')->name('service-orders.store');
    Route::put('/service-orders/{id}', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'update'])->middleware('permission:service-orders-update')->name('service-orders.update');
    Route::post('/service-orders/{id}/status', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'updateStatus'])->middleware('permission:service-orders-update')->name('service-orders.update-status');
    Route::post('/service-orders/{id}/pkb-status', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'updatePkbStatus'])->middleware('permission:service-orders-update')->name('service-orders.update-pkb-status');
    Route::post('/service-orders/{id}/payment', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'updatePayment'])->middleware('permission:service-orders-update')->name('service-orders.update-payment');
    Route::post('/service-orders/{id}/details/{detailId}/claim-warranty', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'claimWarranty'])->middleware('permission:service-orders-update')->name('service-orders.details.claim-warranty');
    Route::delete('/service-orders/{id}', [\App\Http\Controllers\Apps\ServiceOrderController::class, 'destroy'])->middleware('permission:service-orders-delete')->name('service-orders.destroy');

    // Booking janji jam kedatangan. Urutan penting: segmen tetap
    // (calendar/create/slots) sebelum {id}.
    Route::get('/appointments', [\App\Http\Controllers\Apps\AppointmentController::class, 'index'])->middleware('permission:appointments-access')->name('appointments.index');
    Route::get('/appointments/calendar', [\App\Http\Controllers\Apps\AppointmentController::class, 'calendar'])->middleware('permission:appointments-access')->name('appointments.calendar');
    Route::get('/appointments/create', [\App\Http\Controllers\Apps\AppointmentController::class, 'create'])->middleware('permission:appointments-create')->name('appointments.create');
    Route::get('/appointments/slots', [\App\Http\Controllers\Apps\AppointmentController::class, 'getAvailableSlots'])->middleware('permission:appointments-create|appointments-update')->name('appointments.available-slots');
    Route::get('/appointments/{id}/edit', [\App\Http\Controllers\Apps\AppointmentController::class, 'edit'])->middleware('permission:appointments-update')->name('appointments.edit');
    // Terima (check-in) butuh KEDUA permission: koma pada spatie adalah
    // guard, jadi dipakai dua middleware permission terpisah (AND).
    Route::get('/appointments/{id}/check-in', [\App\Http\Controllers\Apps\AppointmentController::class, 'checkIn'])->middleware(['permission:appointments-update', 'permission:service-orders-create'])->name('appointments.check-in');
    Route::post('/appointments', [\App\Http\Controllers\Apps\AppointmentController::class, 'store'])->middleware('permission:appointments-create')->name('appointments.store');
    Route::put('/appointments/{id}', [\App\Http\Controllers\Apps\AppointmentController::class, 'update'])->middleware('permission:appointments-update')->name('appointments.update');
    Route::patch('/appointments/{id}/status', [\App\Http\Controllers\Apps\AppointmentController::class, 'updateStatus'])->middleware('permission:appointments-update')->name('appointments.updateStatus');
    Route::delete('/appointments/{id}', [\App\Http\Controllers\Apps\AppointmentController::class, 'destroy'])->middleware('permission:appointments-delete')->name('appointments.destroy');
    Route::get('/appointments/{id}/export', [\App\Http\Controllers\Apps\AppointmentController::class, 'exportIcs'])->middleware('permission:appointments-access')->name('appointments.export');

    Route::get('/settings/payments', [PaymentSettingController::class, 'edit'])->middleware('permission:payment-settings-access')->name('settings.payments.edit');
    Route::put('/settings/payments', [PaymentSettingController::class, 'update'])->middleware('permission:payment-settings-access')->name('settings.payments.update');
    Route::get('/settings/business-profile', [BusinessProfileController::class, 'edit'])->middleware('permission:payment-settings-access')->name('settings.business-profile.edit');
    Route::put('/settings/business-profile', [BusinessProfileController::class, 'update'])->middleware('permission:payment-settings-access')->name('settings.business-profile.update');

    //reports
    Route::get('/reports/part-sales-profit', [PartSalesProfitReportController::class, 'index'])->middleware('permission:reports-access')->name('reports.part-sales-profit.index');
    Route::get('/reports/part-sales-profit/export', [PartSalesProfitReportController::class, 'export'])->middleware('permission:reports-access')->name('reports.part-sales-profit.export');
    Route::get('/reports/part-sales-profit/by-supplier', [PartSalesProfitReportController::class, 'bySupplier'])->middleware('permission:reports-access')->name('reports.part-sales-profit.by-supplier');

    // Service Reports
    Route::get('/reports/overall', [\App\Http\Controllers\Apps\ServiceReportController::class, 'overall'])->middleware('permission:reports-access')->name('reports.overall.index');
    Route::get('/reports/daily-finance', [\App\Http\Controllers\Apps\ServiceReportController::class, 'dailyFinance'])->middleware('permission:reports-access')->name('reports.daily-finance.index');
    Route::get('/reports/service-revenue', [\App\Http\Controllers\Apps\ServiceReportController::class, 'revenue'])->middleware('permission:reports-access')->name('reports.service-revenue.index');
    Route::get('/reports/mechanic-productivity', [\App\Http\Controllers\Apps\ServiceReportController::class, 'mechanicProductivity'])->middleware('permission:reports-access')->name('reports.mechanic-productivity.index');
    Route::get('/reports/mechanic-payroll', [\App\Http\Controllers\Apps\ServiceReportController::class, 'mechanicPayroll'])->middleware('permission:reports-access')->name('reports.mechanic-payroll.index');
    Route::get('/reports/parts-inventory', [\App\Http\Controllers\Apps\ServiceReportController::class, 'partsInventory'])->middleware('permission:reports-access')->name('reports.parts-inventory.index');
    Route::get('/reports/outstanding-payments', [\App\Http\Controllers\Apps\ServiceReportController::class, 'outstandingPayments'])->middleware('permission:reports-access')->name('reports.outstanding-payments.index');
    // URL lama laporan dari bundle/menu lama diarahkan ke rute sebenarnya (Papan Status id 97).
    Route::get('/reports/inventory', function () {
        return redirect()->route('reports.parts-inventory.index');
    })->middleware('permission:reports-access')->name('legacy.reports-inventory');
    Route::get('/reports/overdue', function () {
        return redirect()->route('reports.outstanding-payments.index');
    })->middleware('permission:reports-access')->name('legacy.reports-overdue');
    Route::get('/reports/export', [\App\Http\Controllers\Apps\ServiceReportController::class, 'exportCsv'])->middleware('permission:reports-access')->name('reports.export');

    // cash accounting
    Route::get('/cash-management', [CashManagementController::class, 'index'])
        ->middleware('permission:cash-management-access')
        ->name('cash-management.index');
    Route::post('/cash-management/stock', [CashManagementController::class, 'updateStock'])
        ->middleware('permission:cash-management-correction-approve')
        ->name('cash-management.stock.update');
    Route::post('/cash-management/transactions', [CashManagementController::class, 'storeTransaction'])
        ->middleware('permission:cash-management-record|cash-management-correction-approve')
        ->name('cash-management.transactions.store');
    Route::post('/cash-management/transactions/{transaction}/correction-request', [CashManagementController::class, 'requestCorrection'])
        ->middleware('permission:cash-management-correction-request|cash-management-correction-approve')
        ->name('cash-management.transactions.correction-request');
    Route::post('/cash-management/transactions/{transaction}/correction-request/reject', [CashManagementController::class, 'rejectCorrectionRequest'])
        ->middleware('permission:cash-management-correction-approve')
        ->name('cash-management.transactions.correction-request.reject');
    Route::post('/cash-management/transactions/{transaction}/reverse', [CashManagementController::class, 'reverseTransaction'])
        ->middleware('permission:cash-management-correction-approve')
        ->name('cash-management.transactions.reverse');
    Route::post('/cash-management/exchange', [CashManagementController::class, 'exchangeDenominations'])
        ->middleware('permission:cash-management-record')
        ->name('cash-management.exchange');
    Route::post('/cash-management/change/suggest', [CashManagementController::class, 'suggestChange'])
        ->middleware('permission:cash-management-record|part-sales-create|part-sales-edit|part-purchases-create|part-purchases-update')
        ->name('cash-management.change.suggest');
    Route::post('/cash-management/sale/settle', [CashManagementController::class, 'settleSaleCash'])
        ->middleware('permission:cash-management-record')
        ->name('cash-management.sale.settle');

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
});

Route::post('/webhooks/whatsapp', WhatsAppWebhookController::class)
    ->withoutMiddleware([PreventRequestForgery::class])
    ->name('webhooks.whatsapp');
