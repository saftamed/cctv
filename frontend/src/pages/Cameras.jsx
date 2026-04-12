import { useState, useEffect } from 'react';
import { getCameras, createCamera, updateCamera, deleteCamera } from '../api';

export default function Cameras() {
  const [cameras, setCameras] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCamera, setEditingCamera] = useState(null);
  
  // Form State
  const [formData, setFormData] = useState({ name: '', url: '', type: 'h264', motion_enabled: false, telegram_enabled: false });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchCameras();
  }, []);

  const fetchCameras = async () => {
    try {
      const data = await getCameras();
      setCameras(data);
    } catch (error) {
      console.error('Failed to load cameras', error);
    } finally {
      setLoading(false);
    }
  };

  const openAddModal = () => {
    setEditingCamera(null);
    setFormData({ name: '', url: '', type: 'h264', motion_enabled: false, telegram_enabled: false });
    setIsModalOpen(true);
  };

  const openEditModal = (cam) => {
    setEditingCamera(cam);
    setFormData({ 
      name: cam.name, 
      url: cam.url || cam.rtsp || '', 
      type: cam.type || 'h264',
      motion_enabled: cam.motion_enabled === 1 || cam.motion_enabled === true,
      telegram_enabled: cam.telegram_enabled === 1 || cam.telegram_enabled === true
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCamera(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingCamera) {
        await updateCamera(editingCamera.id, formData);
      } else {
        await createCamera(formData);
      }
      await fetchCameras();
      closeModal();
    } catch (error) {
      console.error('Failed to save camera', error);
      alert('Failed to save camera. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to delete this camera?')) {
      try {
        await deleteCamera(id);
        await fetchCameras();
      } catch (error) {
        console.error('Failed to delete camera', error);
        alert('Failed to delete camera.');
      }
    }
  };

  return (
    <div className="cameras-page">
      <div className="page-header" style={{ marginBottom: 24 }}>
        <div>
          <h1 className="page-title">Manage Cameras</h1>
          <p className="page-sub">Add, edit, or remove RTSP cameras from your system</p>
        </div>
        <button className="btn btn-primary" onClick={openAddModal}>
          <span style={{ fontSize: 18, lineHeight: 1 }}>+</span> Add Camera
        </button>
      </div>

      {loading ? (
        <div className="flex-center mt-16"><div className="spinner" /></div>
      ) : cameras.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📷</div>
          <div className="empty-state-text">No cameras configured yet.<br/>Click Add Camera to get started.</div>
        </div>
      ) : (
        <div className="camera-grid grid-4">
          {cameras.map(cam => (
            <div key={cam.id} className="card camera-settings-card">
              <div className="card-header">
                <div className="card-title">🎥 {cam.name}</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {(cam.motion_enabled === 1 || cam.motion_enabled === true) && (
                    <div className="badge badge-recording">🏃 Motion</div>
                  )}
                  {(cam.telegram_enabled === 1 || cam.telegram_enabled === true) && (
                    <div className="badge" style={{ background: 'rgba(36,160,237,0.15)', color: '#24a0ed', border: '1px solid #24a0ed', borderRadius: 4, fontSize: 11, padding: '2px 7px', fontWeight: 600 }}>✈️ Telegram</div>
                  )}
                  <div className="badge badge-online">{cam.type || 'h264'}</div>
                </div>
              </div>
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4, fontWeight: 600 }}>Source URL</div>
                  <div style={{ fontSize: 13, background: 'var(--bg-base)', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', wordBreak: 'break-all', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                    {cam.url || cam.rtsp || 'N/A'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 4, fontWeight: 600 }}>System ID</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cam.id}</div>
                </div>
                
                <div className="divider" style={{ margin: '8px 0' }} />
                
                <div className="flex" style={{ gap: 8, justifyContent: 'flex-end' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => openEditModal(cam)}>Edit</button>
                  <button className="btn btn-danger btn-sm" onClick={() => handleDelete(cam.id)}>Delete</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Basic Modal */}
      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title">{editingCamera ? 'Edit Camera' : 'Add New Camera'}</h2>
              <button className="modal-close" onClick={closeModal}>&times;</button>
            </div>
            <div className="modal-body">
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="form-group">
                  <label>Camera Name</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="e.g. Front Door" 
                    value={formData.name} 
                    onChange={e => setFormData({...formData, name: e.target.value})} 
                    required 
                  />
                </div>
                
                <div className="form-group">
                  <label>RTSP / Source URL</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="rtsp://user:pass@ip:port/stream" 
                    value={formData.url} 
                    onChange={e => setFormData({...formData, url: e.target.value})} 
                    required 
                  />
                </div>

                <div className="form-group">
                  <label>Stream Type</label>
                  <select 
                    className="form-input select-input" 
                    value={formData.type} 
                    onChange={e => setFormData({...formData, type: e.target.value})}
                  >
                    <option value="h264">H.264</option>
                    <option value="h265">H.265 (HEVC)</option>
                  </select>
                </div>

                <div className="form-group" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                  <input 
                    type="checkbox" 
                    id="motionToggle"
                    checked={formData.motion_enabled} 
                    onChange={e => setFormData({...formData, motion_enabled: e.target.checked})}
                    style={{ width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <label htmlFor="motionToggle" style={{ cursor: 'pointer', margin: 0 }}>Enable Motion Detection Recording</label>
                </div>

                {/* Telegram notification toggle — only shown when motion is enabled */}
                {formData.motion_enabled && (
                  <div
                    style={{
                      background: 'rgba(36,160,237,0.07)',
                      border: '1px solid rgba(36,160,237,0.25)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="checkbox"
                        id="telegramToggle"
                        checked={formData.telegram_enabled}
                        onChange={e => setFormData({ ...formData, telegram_enabled: e.target.checked })}
                        style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#24a0ed' }}
                      />
                      <label htmlFor="telegramToggle" style={{ cursor: 'pointer', margin: 0, fontWeight: 600, color: '#24a0ed' }}>
                        ✈️ Send motion clips to Telegram
                      </label>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', paddingLeft: 24, lineHeight: 1.6 }}>
                      Requires <code style={{ background: 'var(--bg-base)', padding: '1px 5px', borderRadius: 3 }}>TELEGRAM_BOT_TOKEN</code> and{' '}
                      <code style={{ background: 'var(--bg-base)', padding: '1px 5px', borderRadius: 3 }}>TELEGRAM_CHAT_ID</code> set in <code style={{ background: 'var(--bg-base)', padding: '1px 5px', borderRadius: 3 }}>.env</code>
                    </div>
                  </div>
                )}

                <div className="modal-footer mt-16">
                  <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={submitting}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    {submitting ? 'Saving...' : 'Save Camera'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      
      {/* Required CSS for the modal injected via inline style tag for simplicity, though should ideally go in index.css */}
      <style>{`
        .modal-overlay {
          position: fixed; inset: 0; background: rgba(0,0,0,0.6); backdrop-filter: blur(4px);
          display: flex; align-items: center; justify-content: center; z-index: 9999;
          animation: fadeIn 0.2s ease;
        }
        .modal-content {
          background: var(--bg-surface); border: 1px solid var(--border-bright);
          border-radius: var(--radius); width: 100%; max-width: 480px;
          box-shadow: 0 16px 40px rgba(0,0,0,0.6); overflow: hidden;
          animation: slideUp 0.3s ease;
        }
        .modal-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 16px 20px; border-bottom: 1px solid var(--border); background: var(--bg-raised);
        }
        .modal-title { font-size: 16px; font-weight: 600; }
        .modal-close {
          background: transparent; border: none; color: var(--text-muted); font-size: 24px;
          cursor: pointer; line-height: 1; transition: color var(--transition);
        }
        .modal-close:hover { color: var(--danger); }
        .modal-body { padding: 20px; }
        .form-group { display: flex; flex-direction: column; gap: 8px; }
        .form-group label { font-size: 12px; font-weight: 600; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.5px; }
        .form-input {
          background: var(--bg-base); border: 1px solid var(--border); color: var(--text-primary);
          padding: 10px 14px; border-radius: var(--radius-sm); font-size: 14px; font-family: inherit; transition: border-color var(--transition);
        }
        .form-input:focus { border-color: var(--accent); outline: none; }
        .modal-footer { display: flex; justify-content: flex-end; gap: 12px; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      `}</style>
    </div>
  );
}
