import React, { useMemo, useState } from 'react';
import { Head } from '@inertiajs/react';
import axios from 'axios';

// Halaman diagnostik lokal: "Postman mini" untuk API SDMS. Request hanya
// dikirim ke rute /api/docs-proxy/* yang sudah masuk allowlist, dengan
// mode _proxy_debug=1 milik ApiProxyController, supaya respons mentah
// SDMS (status + body) tampil apa adanya. Halaman ini hanya dirender
// server di environment local.

const parseLines = (text) => {
    const params = new URLSearchParams();
    (text || '').split('\n').forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const idx = trimmed.indexOf('=');
        if (idx === -1) {
            params.append(trimmed, '');
        } else {
            params.append(trimmed.slice(0, idx).trim(), trimmed.slice(idx + 1).trim());
        }
    });
    return params;
};

const prettyBody = (body) => {
    if (body === null || body === undefined) return '';
    if (typeof body === 'string') return body;
    try {
        return JSON.stringify(body, null, 2);
    } catch {
        return String(body);
    }
};

export default function SDMSProxyLab({ qrAgent = {} }) {
    const presets = useMemo(() => [
        {
            label: 'QR Code — checkQrCode (POST)',
            method: 'POST',
            path: 'reception/qrcode/checkQrCode',
            query: '',
            bodyMode: 'form',
            body: [
                'activitydescription=PKB',
                `agentfrom=${qrAgent.code || ''}`,
                `agentto=${qrAgent.code || ''}`,
                'code=3b59eac741631b99202091a3cb455c92',
                'datetime=',
                'documentno=PKB',
                'flag=IN',
                `funloccode=${qrAgent.code || ''}`,
                `funloccodeto=${qrAgent.code || ''}`,
                `lat=${qrAgent.lat || ''}`,
                `lng=${qrAgent.lng || ''}`,
                'usertype="Front Desk PKB"',
            ].join('\n'),
        },
        {
            label: 'Cari Kendaraan — vehicleidentification (GET)',
            method: 'GET',
            path: 'reception/vehicleidentification',
            query: 'page=1\nsize=10\nfilterData={"vehiclenumber":"AG 8778","SearchType":"Old","IdTypePkb":1}',
            bodyMode: 'form',
            body: '',
        },
        {
            label: 'Tanggal Faktur — GetDateBuy (GET)',
            method: 'GET',
            path: 'reception/vehicleidentification/GetDateBuy',
            query: 'idmachine=JM01E1229887\nidframe=JM0115MK230878',
            bodyMode: 'form',
            body: '',
        },
        {
            label: 'Warna — lov/color (GET)',
            method: 'GET',
            path: 'lov/color',
            query: 'idVehicleType=LNL',
            bodyMode: 'form',
            body: '',
        },
    ], [qrAgent]);

    const [method, setMethod] = useState(presets[0].method);
    const [path, setPath] = useState(presets[0].path);
    const [query, setQuery] = useState(presets[0].query);
    const [bodyMode, setBodyMode] = useState(presets[0].bodyMode);
    const [body, setBody] = useState(presets[0].body);
    const [sending, setSending] = useState(false);
    const [result, setResult] = useState(null);

    const applyPreset = (preset) => {
        setMethod(preset.method);
        setPath(preset.path);
        setQuery(preset.query);
        setBodyMode(preset.bodyMode);
        setBody(preset.body);
        setResult(null);
    };

    const send = async () => {
        setSending(true);
        setResult(null);
        try {
            const queryParams = parseLines(query);
            queryParams.set('_proxy_debug', '1');
            const url = `/api/docs-proxy/${path.replace(/^\/+/, '')}?${queryParams.toString()}`;

            let response;
            if (method === 'GET') {
                response = await axios.get(url);
            } else if (bodyMode === 'json') {
                let jsonBody = {};
                try {
                    jsonBody = body.trim() ? JSON.parse(body) : {};
                } catch {
                    setResult({ error: 'Body JSON tidak valid — periksa lagi sebelum mengirim.' });
                    setSending(false);
                    return;
                }
                response = await axios({ method, url, data: jsonBody });
            } else {
                const formParams = parseLines(body);
                // datetime kosong pada preset QR diisi waktu kirim, seperti SPA SDMS.
                if (formParams.has('datetime') && !formParams.get('datetime')) {
                    formParams.set('datetime', new Date().toISOString());
                }
                response = await axios({ method, url, data: formParams });
            }

            const data = response.data;
            if (data && typeof data === 'object' && 'target' in data && 'body' in data) {
                setResult({ target: data.target, status: data.status, headers: data.headers, body: data.body });
            } else {
                setResult({ target: url, status: response.status, headers: response.headers, body: data });
            }
        } catch (error) {
            if (error.response) {
                const data = error.response.data;
                if (data && typeof data === 'object' && 'target' in data && 'body' in data) {
                    setResult({ target: data.target, status: data.status, headers: data.headers, body: data.body });
                } else {
                    setResult({ target: path, status: error.response.status, headers: error.response.headers, body: data });
                }
            } else {
                setResult({ error: error.message || 'Request gagal terkirim' });
            }
        } finally {
            setSending(false);
        }
    };

    const inputClass = 'block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-success-400 focus:ring-2 focus:ring-success-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
    const labelClass = 'mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300';

    return (
        <>
            <Head title="SDMS Proxy Lab" />
            <div className="space-y-5">
                <div>
                    <h1 className="text-xl font-bold text-slate-900 dark:text-white">SDMS Proxy Lab</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Halaman diagnostik lokal. Request diteruskan lewat proxy aplikasi ke SDMS asli dengan sesi yang
                        sedang aktif, dan respons mentahnya ditampilkan apa adanya. Hanya endpoint yang sudah masuk
                        allowlist <code>/api/docs-proxy</code> yang bisa dipanggil — di luar itu hasilnya 404.
                        Hati-hati: endpoint tulis (POST/PUT/DELETE) benar-benar dijalankan di SDMS.
                    </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                    <label className={labelClass}>Preset</label>
                    <div className="flex flex-wrap gap-2">
                        {presets.map((preset) => (
                            <button
                                key={preset.label}
                                type="button"
                                onClick={() => applyPreset(preset)}
                                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    <div className="mt-5 grid gap-4 md:grid-cols-[140px_1fr]">
                        <div>
                            <label className={labelClass}>Method</label>
                            <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value)}>
                                <option>GET</option>
                                <option>POST</option>
                                <option>PUT</option>
                                <option>DELETE</option>
                            </select>
                        </div>
                        <div>
                            <label className={labelClass}>Path SDMS (setelah /api/docs-proxy/)</label>
                            <input className={inputClass} value={path} onChange={(e) => setPath(e.target.value)} placeholder="reception/vehicleidentification" />
                        </div>
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <div>
                            <label className={labelClass}>Query params (satu per baris, kunci=nilai)</label>
                            <textarea className={`${inputClass} font-mono text-xs`} rows={6} value={query} onChange={(e) => setQuery(e.target.value)} />
                        </div>
                        <div>
                            <label className={labelClass}>
                                Body{' '}
                                <span className="ml-2 inline-flex gap-1 text-xs">
                                    <button type="button" onClick={() => setBodyMode('form')} className={`rounded-lg px-2 py-0.5 font-semibold ${bodyMode === 'form' ? 'bg-success-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>Form</button>
                                    <button type="button" onClick={() => setBodyMode('json')} className={`rounded-lg px-2 py-0.5 font-semibold ${bodyMode === 'json' ? 'bg-success-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>JSON</button>
                                </span>
                            </label>
                            <textarea className={`${inputClass} font-mono text-xs`} rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder={bodyMode === 'form' ? 'kunci=nilai per baris' : '{ "kunci": "nilai" }'} disabled={method === 'GET'} />
                        </div>
                    </div>

                    <div className="mt-5">
                        <button
                            type="button"
                            onClick={send}
                            disabled={sending || !path.trim()}
                            className="rounded-xl bg-success-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-success-700 disabled:opacity-60"
                        >
                            {sending ? 'Mengirim...' : 'Kirim ke SDMS'}
                        </button>
                    </div>
                </div>

                {result && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Respons</h2>
                        {result.error ? (
                            <p className="mt-3 text-sm text-red-600">{result.error}</p>
                        ) : (
                            <>
                                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                                    <span className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold ${result.status >= 200 && result.status < 300 ? 'bg-success-100 text-success-700' : 'bg-red-100 text-red-700'}`}>
                                        HTTP {result.status}
                                    </span>
                                    <span className="break-all font-mono text-xs text-slate-500">{result.target}</span>
                                </div>
                                <pre className="mt-4 max-h-[480px] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">{prettyBody(result.body)}</pre>
                                {result.headers && (
                                    <details className="mt-3">
                                        <summary className="cursor-pointer text-xs font-semibold text-slate-500">Header respons</summary>
                                        <pre className="mt-2 overflow-auto rounded-xl bg-slate-100 p-3 font-mono text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">{prettyBody(result.headers)}</pre>
                                    </details>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>
        </>
    );
}
