import { apiJson } from '@/lib/auth-client';
import type { Extracted, LaboratoryRequest, Report, TransferNAMIRequest } from './types';
const base = '/v2/assessments/diabetes';
export const diabetesApi = {
    history: (signal?: AbortSignal) => apiJson<Report[]>(`${base}/history`, { signal, cache: 'no-store' }),
    researchHistory: (signal?: AbortSignal) => apiJson<Report[]>(`${base}/research-history`, { signal, cache: 'no-store' }),
    extract: (file: File) => { const body = new FormData(); body.append('file', file); return apiJson<{ measurements: Extracted[]; confirmed: boolean }>(`${base}/extract`, { method: 'POST', body }); },
    save: (payload: LaboratoryRequest) => apiJson<Report>(`${base}/laboratory`, { method: 'POST', body: JSON.stringify(payload) }),
    aiRisk: (payload: TransferNAMIRequest) => apiJson<Report>(`${base}/ai-risk`, { method: 'POST', body: JSON.stringify(payload) })
};
