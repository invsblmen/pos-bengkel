<?php
namespace App\Http\Controllers\Apps;
use App\Http\Controllers\Controller;
use App\Models\SdmsBatch;
use App\Models\ServiceOrder;
use App\Services\SdmsBatchPreviewService;
use App\Services\SdmsSyncService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class SdmsSyncController extends Controller {
    public function batchPage(Request $request, SdmsBatchPreviewService $preview) {
        $date = SdmsBatchPreviewService::normalizeDate($request->query('date'));
        return Inertia::render('Dashboard/SDMSBatch', ['batch' => $preview->preview($date)]);
    }
    public function preview(Request $request, SdmsBatchPreviewService $preview) {
        $date = SdmsBatchPreviewService::normalizeDate($request->input('date'));
        $data = $preview->preview($date);
        return response()->json(['success' => true, 'data' => [
            'date' => $data['date'], 'rows' => $data['rows'],
            'counts' => $data['summary'], 'truncated' => $data['truncated'],
            'execution' => $data['execution'],
        ]]);
    }
    public function storeBatch(Request $request, SdmsSyncService $sync) {
        $validated = $request->validate([
            'date' => ['nullable', 'date'],
            'service_order_ids' => ['nullable', 'array', 'max:500'],
            'service_order_ids.*' => ['integer'],
        ], ['service_order_ids.max' => 'Batch maksimal 500 order.']);
        $date = SdmsBatchPreviewService::normalizeDate($validated['date'] ?? null);
        $batch = $sync->executeBatch($date, $validated['service_order_ids'] ?? null, $request->user());
        return response()->json([
            'success' => true,
            'message' => 'Batch PKB SDMS dibuat. Baris siap masuk antrean lokal.',
            'data' => $sync->batchPayload($batch),
        ], 201);
    }
    public function showBatch(SdmsBatch $batch, SdmsSyncService $sync) {
        return response()->json(['success' => true, 'data' => $sync->batchPayload($batch)]);
    }
    public function retry(Request $request, $id, SdmsSyncService $sync) {
        $order = ServiceOrder::with(['customer', 'vehicle'])->findOrFail($id);
        $sync->queue($order);
        return response()->json([
            'success' => true,
            'message' => 'Order masuk antrean sinkron SDMS.',
            'data' => ['sdms_sync' => $sync->propFor($order->fresh(), $request->user())],
        ], 202);
    }
}
