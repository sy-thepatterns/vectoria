const configuredApiBase = (import.meta.env.VITE_API_BASE || '').trim().replace(/\/$/, '');
export const apiBase = configuredApiBase || '/api';
export const apiUrl = path => `${apiBase}${path.startsWith('/') ? path : `/${path}`}`;
