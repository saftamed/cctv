import axios from 'axios';

// ── Dynamic baseURL — reads from localStorage so Settings page takes effect ─
const DEFAULT_URL = 'http://192.168.1.17:3001';

const api = axios.create({ timeout: 10000 });

// Interceptor: pick up URL changes without reloading the app
api.interceptors.request.use(config => {
  config.baseURL = localStorage.getItem('backendUrl') || DEFAULT_URL;
  return config;
});

export { DEFAULT_URL };
export default api;

// ── Cameras ────────────────────────────────────────────────────────────────
export const getCameras     = ()             => api.get('/api/cameras').then(r => r.data);
export const createCamera   = (data)         => api.post('/api/cameras', data).then(r => r.data);
export const updateCamera   = (id, data)     => api.put(`/api/cameras/${id}`, data).then(r => r.data);
export const deleteCamera   = (id)           => api.delete(`/api/cameras/${id}`).then(r => r.data);

// ── Recordings ────────────────────────────────────────────────────────────
export const getRecordings      = (cameraId, date) => api.get(`/api/recordings/${cameraId}`, { params: { date } }).then(r => r.data);
export const getAvailableDates  = (cameraId)        => api.get(`/api/recordings/dates/${cameraId}`).then(r => r.data);
export const startRecording     = (cameraId)        => api.post(`/api/record/start/${cameraId}`).then(r => r.data);
export const stopRecording      = (cameraId)        => api.post(`/api/record/stop/${cameraId}`).then(r => r.data);

// ── Video helpers (direct paths) ───────────────────────────────────────────
export const getVideoUrl    = (cameraId, date, file) => {
  const base = localStorage.getItem('backendUrl') || 'http://192.168.1.17:3001';
  return `${base}/api/video/${cameraId}/${file}`;
};
export const getDownloadUrl = (cameraId, date, file) => {
  const base = localStorage.getItem('backendUrl') || 'http://192.168.1.17:3001';
  return `${base}/api/download/${cameraId}/${file}`;
};
export const clipRecording  = (data)                 => api.post('/api/video/clip', data).then(r => r.data);

// ── Motion ────────────────────────────────────────────────────────────────
export const saveMotionSnapshot  = (data)            => api.post('/api/motion/snapshot', data).then(r => r.data);
export const getMotionSnapshots  = (cameraId, date)  => api.get('/api/motion/snapshots', { params: { cameraId, date } }).then(r => r.data);
export const getMotionClips      = (params = {})     => api.get('/api/motion/clips', { params }).then(r => r.data);
export const getMotionVideoUrl   = (cameraId, date, file) => `/api/motion/video/${cameraId}/${date}/${file}`;
export const getMotionDownloadUrl= (cameraId, date, file) => `/api/motion/download/${cameraId}/${date}/${file}`;
export const captureFrame        = (cameraId)        => api.get(`/api/snapshot/${cameraId}`).then(r => r.data);

// ── Services ──────────────────────────────────────────────────────────────
export const getServiceStatus = () => api.get('/api/services/status').then(r => r.data);
export const getServiceLogs   = () => api.get('/api/services/logs').then(r => r.data);
export const restartServices  = () => api.post('/api/services/restart').then(r => r.data);
export const startServices    = () => api.post('/api/services/start').then(r => r.data);
export const stopServices     = () => api.post('/api/services/stop').then(r => r.data);

// ── Ngrok ─────────────────────────────────────────────────────────────────
export const startNgrok  = (authtoken) => api.post('/api/services/ngrok/start', { authtoken }).then(r => r.data);
export const stopNgrok   = ()          => api.post('/api/services/ngrok/stop').then(r => r.data);
export const getNgrokUrl = ()          => api.get('/api/services/ngrok/url').then(r => r.data);

// ── Settings ──────────────────────────────────────────────────────────────
export const getSettings   = ()      => api.get('/api/settings').then(r => r.data);
export const updateSettings= (data)  => api.put('/api/settings', data).then(r => r.data);
export const resetSettings = ()      => api.post('/api/settings/reset').then(r => r.data);

// ── Recording settings ────────────────────────────────────────────────────
export const getRecordingSettings   = ()      => api.get('/api/settings/recording').then(r => r.data);
export const updateRecordingSettings= (data)  => api.put('/api/settings/recording', data).then(r => r.data);
export const resetRecordingSettings = ()      => api.post('/api/settings/recording/reset').then(r => r.data);

// ── Auth ──────────────────────────────────────────────────────────────────
export const loginUser  = (creds) => api.post('/api/auth/login', creds).then(r => r.data);
export const logoutUser = ()      => api.post('/api/auth/logout').then(r => r.data);
export const getMe      = ()      => api.get('/api/auth/me').then(r => r.data);

// ── Users (admin only) ────────────────────────────────────────────────────
export const getUsers   = ()          => api.get('/api/users').then(r => r.data);
export const createUser = (data)      => api.post('/api/users', data).then(r => r.data);
export const updateUser = (id, data)  => api.patch(`/api/users/${id}`, data).then(r => r.data);
export const deleteUser = (id)        => api.delete(`/api/users/${id}`).then(r => r.data);
