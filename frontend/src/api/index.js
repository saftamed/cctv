import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:3001',
  // baseURL: 'http://10.21.127.245:3001',
  timeout: 10000,
});

export const getCameras = () => api.get('/api/cameras').then((r) => r.data);

export const getRecordings = (cameraId, date) =>
  api.get(`/api/recordings/${cameraId}`, { params: { date } }).then((r) => r.data);

export const getAvailableDates = (cameraId) =>
  api.get(`/api/recordings/dates/${cameraId}`).then((r) => r.data);

export const startRecording = (cameraId) =>
  api.post(`/api/record/start/${cameraId}`).then((r) => r.data);

export const stopRecording = (cameraId) =>
  api.post(`/api/record/stop/${cameraId}`).then((r) => r.data);

export const getVideoUrl = (cameraId, date, file) =>
  `http://localhost:3001/api/video/${cameraId}/${file}`;

export const getDownloadUrl = (cameraId, date, file) =>
  `http://localhost:3001/api/download/${cameraId}/${file}`;

export const createCamera = (data) => api.post('/api/cameras', data).then((r) => r.data);

export const updateCamera = (id, data) => api.put(`/api/cameras/${id}`, data).then((r) => r.data);

export const deleteCamera = (id) => api.delete(`/api/cameras/${id}`).then((r) => r.data);

export const getServiceStatus = () => api.get('/api/services/status').then(r => r.data);
export const getServiceLogs = () => api.get('/api/services/logs').then(r => r.data);
export const restartServices = () => api.post('/api/services/restart').then(r => r.data);
export const startServices = () => api.post('/api/services/start').then(r => r.data);
export const stopServices = () => api.post('/api/services/stop').then(r => r.data);

export const clipRecording = (data) => api.post('/api/video/clip', data).then((r) => r.data);

export const saveMotionSnapshot = (data) => api.post('/api/motion/snapshot', data).then((r) => r.data);
export const getMotionSnapshots = (cameraId, date) => api.get('/api/motion/snapshots', { params: { cameraId, date } }).then((r) => r.data);

export const getMotionClips = (params = {}) => api.get('/api/motion/clips', { params }).then((r) => r.data);
export const getMotionVideoUrl = (cameraId, date, file) =>
  `http://localhost:3001/api/motion/video/${cameraId}/${date}/${file}`;
export const getMotionDownloadUrl = (cameraId, date, file) =>
  `http://localhost:3001/api/motion/download/${cameraId}/${date}/${file}`;
export const captureFrame = (cameraId) => api.get(`/api/snapshot/${cameraId}`).then((r) => r.data);

export default api;

// ── Auth API ─────────────────────────────────────────────────────────────────
export const loginUser   = (creds)       => api.post('/api/auth/login', creds).then(r => r.data);
export const logoutUser  = ()            => api.post('/api/auth/logout').then(r => r.data);
export const getMe       = ()            => api.get('/api/auth/me').then(r => r.data);

// ── Users API (admin only) ────────────────────────────────────────────────────
export const getUsers    = ()            => api.get('/api/users').then(r => r.data);
export const createUser  = (data)        => api.post('/api/users', data).then(r => r.data);
export const updateUser  = (id, data)    => api.patch(`/api/users/${id}`, data).then(r => r.data);
export const deleteUser  = (id)          => api.delete(`/api/users/${id}`).then(r => r.data);
