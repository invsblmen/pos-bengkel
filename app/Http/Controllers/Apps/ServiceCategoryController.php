<?php

namespace App\Http\Controllers\Apps;

use App\Events\ServiceCategoryCreated;
use App\Events\ServiceCategoryUpdated;
use App\Events\ServiceCategoryDeleted;
use App\Http\Controllers\Controller;
use App\Models\ServiceCategory;
use App\Support\DispatchesBroadcastSafely;
use Illuminate\Http\Request;
use Inertia\Inertia;
use App\Http\Controllers\Concerns\RespondsWithJsonOrRedirect;
use Illuminate\Validation\ValidationException;

class ServiceCategoryController extends Controller
{
    use DispatchesBroadcastSafely;
    use RespondsWithJsonOrRedirect;

    public function index(Request $request)
    {
        $q = trim((string) $request->query('q', ''));
        $sorts = ['latest', 'name-asc', 'name-desc', 'order-asc', 'order-desc'];
        $sort = in_array($request->query('sort'), $sorts, true) ? $request->query('sort') : 'order-asc';
        $perPage = in_array((int) $request->query('per_page'), [10, 15, 25, 50], true)
            ? (int) $request->query('per_page') : 15;

        $query = ServiceCategory::query()
            ->with('parent:id,name')
            ->withCount(['services', 'children']);
        if ($q !== '') {
            $query->where(function ($sub) use ($q) {
                $sub->where('name', 'like', "%{$q}%")
                    ->orWhere('description', 'like', "%{$q}%");
            });
        }

        // Ringkasan atas seluruh hasil pencarian, bukan halaman ini.
        $summary = [
            'total' => (clone $query)->count(),
            'with_services' => (clone $query)->has('services')->count(),
        ];
        $summary['empty'] = $summary['total'] - $summary['with_services'];

        match ($sort) {
            'latest' => $query->orderByDesc('updated_at')->orderByDesc('id'),
            'name-asc' => $query->orderBy('name'),
            'name-desc' => $query->orderByDesc('name'),
            'order-desc' => $query->orderByDesc('sort_order')->orderBy('name'),
            default => $query->orderBy('sort_order')->orderBy('name'),
        };

        $categories = $query->paginate($perPage)->withQueryString();
        $categories->transform(fn (ServiceCategory $category) => [
            'id' => $category->id,
            'name' => $category->name,
            'description' => $category->description,
            'icon' => $category->icon,
            'sort_order' => $category->sort_order,
            'parent' => $category->parent
                ? ['id' => $category->parent->id, 'name' => $category->parent->name]
                : null,
            'services_count' => $category->services_count,
            'children_count' => $category->children_count,
        ]);

        return Inertia::render('Dashboard/ServiceCategories/Index', [
            'categories' => $categories,
            'summary' => $summary,
            'filters' => ['q' => $q, 'sort' => $sort, 'per_page' => $perPage],
        ]);
    }

    public function create()
    {
        $categories = ServiceCategory::query()
            ->with('parent')
            ->orderBy('sort_order', 'asc')
            ->orderBy('name', 'asc')
            ->get()
            ->map(fn ($cat) => [
                'id' => $cat->id,
                'name' => $cat->name,
                'depth' => $cat->getDepth(),
            ]);

        return Inertia::render('Dashboard/ServiceCategories/Create', [
            'parentCategories' => $categories,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'parent_id' => 'nullable|exists:service_categories,id',
            'name' => 'required|string|unique:service_categories,name',
            'description' => 'nullable|string',
            'icon' => 'nullable|string',
            'sort_order' => 'nullable|integer|min:0',
        ]);

        $category = ServiceCategory::create($data);

        $this->dispatchBroadcastSafely(
            fn () => ServiceCategoryCreated::dispatch($category->toArray()),
            'ServiceCategoryCreated'
        );

        return $this->jsonOrRedirect('service-categories.index', [], 'Service category created successfully', $category, 201);
    }

    public function edit(ServiceCategory $serviceCategory)
    {
        $categories = ServiceCategory::query()
            ->whereKeyNot($serviceCategory->id)
            ->with('parent')
            ->orderBy('sort_order', 'asc')
            ->orderBy('name', 'asc')
            ->get()
            ->map(fn ($cat) => [
                'id' => $cat->id,
                'name' => $cat->name,
                'depth' => $cat->getDepth(),
            ]);

        return Inertia::render('Dashboard/ServiceCategories/Edit', [
            'category' => $serviceCategory,
            'parentCategories' => $categories,
        ]);
    }

    public function update(Request $request, ServiceCategory $serviceCategory)
    {
        $data = $request->validate([
            'parent_id' => 'nullable|exists:service_categories,id|not_in:' . $serviceCategory->id,
            'name' => 'required|string|unique:service_categories,name,' . $serviceCategory->id,
            'description' => 'nullable|string',
            'icon' => 'nullable|string',
            'sort_order' => 'nullable|integer|min:0',
        ]);

        // Induk tidak boleh keturunan sendiri (lingkaran kategori).
        $ancestor = $data['parent_id'] ? ServiceCategory::find($data['parent_id']) : null;
        while ($ancestor) {
            if ($ancestor->id === $serviceCategory->id) {
                throw ValidationException::withMessages([
                    'parent_id' => 'Kategori induk tidak boleh subkategori dari kategori ini sendiri.',
                ]);
            }
            $ancestor = $ancestor->parent_id ? ServiceCategory::find($ancestor->parent_id) : null;
        }

        $serviceCategory->update($data);

        $this->dispatchBroadcastSafely(
            fn () => ServiceCategoryUpdated::dispatch($serviceCategory->toArray()),
            'ServiceCategoryUpdated'
        );

        return $this->jsonOrRedirect('service-categories.index', [], 'Service category updated successfully', $serviceCategory->toArray());
    }

    public function destroy(ServiceCategory $serviceCategory)
    {
        // Cek apakah ada services yang menggunakan kategori ini
        if ($serviceCategory->services()->count() > 0) {
            throw ValidationException::withMessages(['error' => 'Cannot delete category that has services']);
        }

        // Cek apakah ada subkategori yang masih terkait
        if ($serviceCategory->children()->count() > 0) {
            throw ValidationException::withMessages(['error' => 'Cannot delete category that has subcategories']);
        }

        $categoryId = $serviceCategory->id;
        ServiceCategory::destroy($categoryId);

        $this->dispatchBroadcastSafely(
            fn () => ServiceCategoryDeleted::dispatch($categoryId),
            'ServiceCategoryDeleted'
        );

        return $this->jsonOrRedirect('service-categories.index', [], 'Service category deleted successfully');
    }
}
