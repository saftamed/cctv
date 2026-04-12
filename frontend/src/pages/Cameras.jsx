import { useState, useEffect } from 'react';
import { getCameras, createCamera, updateCamera, deleteCamera } from '../api';

// ── Auto-derive substream URL (mirrors backend logic) ──────────────────────
function deriveSubstreamUrl(mainUrl) {
  if (!mainUrl) return '';
  if (mainUrl.includes('/main/'))      return mainUrl.replace('/main/', '/sub/');
  if (/subtype=0/i.test(mainUrl))      return mainUrl.replace(/subtype=0/i, 'subtype=1');
  if (/\/stream(\d+)/i.test(mainUrl))  return mainUrl.replace(/\/stream(\d+)/i, (_, n) => `/stream${Number(n)+1}`);
  if (/\/onvif(\d+)/i.test(mainUrl))   return mainUrl.replace(/\/onvif(\d+)/i,  (_, n) => `/onvif${Number(n)+1}`);
  const sep = mainUrl.includes('?') ? '&' : '?';
  return `${mainUrl}${sep}subtype=1`;
}

const EMPTY_FORM = {
  name: '', url: '', type: 'h264',
  motion_enabled: false, telegram_enabled: false,
  substream_enabled: false, substream_url: '',
};

// ── Small badge ────────────────────────────────────────────────────────────
function Badge({ color, children }) {
  const palette = {
    green:  { bg: 'rgba(46,213,115,0.13)', border: '#2ed573', text: '#2ed573' },
    blue:   { bg: 'rgba(36,160,237,0.13)', border: '#24a0ed', text: '#24a0ed' },
    purple: { bg: 'rgba(118,74,241,0.13)', border: '#764af1', text: '#a78ef7' },
    gray:   { bg: 'rgba(136,146,160,0.1)', border: '#4a5568', text: '#8892a0' },
  };
  const c = palette[color] || palette.gray;
  return (
    <span style={{
      background: c.bg, color: c.text,
      border: `1px solid ${c.border}`,
      borderRadius: 4, fontSize: 11, padding: '2px 7px', fontWeight: 600,
    }}>
      {children}
    </span>
  );
}

// ── Form field ─────────────────────────────────────────────────────────────
function Field({ label, children }) {
  return (
    <div className="form-group">
      <label>{label}</label>
      {children}
    </div>
  );
}

export default function Cameras() {
  const [cameras, setCameras]         = useState([]);
  const [loading, setLoading]         = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCamera, setEditingCamera] = useState(null);
  const [formData, setFormData]       = useState(EMPTY_FORM);
  const [submitting, setSubmitting]   = useState(false);

  // Derived substream URL preview (when substream enabled but URL empty)
  const autoSubUrl = formData.substream_enabled && !formData.substream_url.trim()
    ? deriveSubstreamUrl(formData.url)
    : '';

  useEffect(() => { fetchCameras(); }, []);

  const fetchCameras = async () => {
    try { setCameras(await getCameras()); }
    catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const set = (k, v) => setFormData(f => ({ ...f, [k]: v }));

  const openAddModal = () => {
    setEditingCamera(null);
    setFormData(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEditModal = (cam) => {
    setEditingCamera(cam);
    setFormData({
      name:              cam.name,
      url:               cam.url || cam.rtsp || '',
      type:              cam.type || 'h264',
      motion_enabled:    cam.motion_enabled  === 1 || cam.motion_enabled  === true,
      telegram_enabled:  cam.telegram_enabled === 1 || cam.telegram_enabled === true,
      substream_enabled: cam.substream_enabled === 1 || cam.substream_enabled === true,
      substream_url:     cam.substream_url || '',
    });
    setIsModalOpen(true);
  };

  const closeModal = () => { setIsModalOpen(false); setEditingCamera(null); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingCamera) await updateCamera(editingCamera.id, formData);
      else               await createCamera(formData);
      await fetchCameras();
      closeModal();
    } catch {
      alert('Failed to save camera. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this camera?')) return;
    try { await deleteCamera(id); await fetchCameras(); }
    catch { alert('Failed to delete camera.'); }
  };

  return (
    <div className="cameras-page">
      {/* Header */}
      <div className="page-header" style={{ marginBottom: 24 }}>
        <div>
          <h1 className="page-title">Manage Cameras</h1>
          <p className="page-sub">Add, edit, or remove RTSP cameras from your system</p>
        </div>
        <button className="btn btn-primary" onClick={openAddModal}>
          <span style={{ fontSize: 18, lineHeight: 1 }}>+</span> Add Camera
        </button>
      </div>

      {/* Camera grid */}
      {loading ? (
        <div className="flex-center mt-16"><div className="spinner" /></div>
      ) : cameras.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📷</div>
          <div className="empty-state-text">No cameras configured yet.<br/>Click Add Camera to get started.</div>
        </div>
      ) : (
        <div className="camera-grid grid-4">
          {cameras.map(cam => {
            const motionOn   = cam.motion_enabled   === 1 || cam.motion_enabled   === true;
            const telegramOn = cam.telegram_enabled  === 1 || cam.telegram_enabled  === true;
            const subOn      = cam.substream_enabled === 1 || cam.substream_enabled === true;
            const effectiveSub = subOn
              ? (cam.substream_url?.trim() || deriveSubstreamUrl(cam.url || cam.rtsp || ''))
              : null;

            return (
              <div key={cam.id} className="card camera-settings-card">
                <div className="card-header">
                  <div className="card-title">🎥 {cam.name}</div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {motionOn   && <Badge color="green">🏃 Motion</Badge>}
                    {telegramOn && <Badge color="blue">✈️ Telegram</Badge>}
                    {subOn      && <Badge color="purple">📡 Substream</Badge>}
                    <Badge color="gray">{cam.type || 'h264'}</Badge>
                  </div>
                </div>

                <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* Main URL */}
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 3, fontWeight: 600 }}>
                      Main Stream
                    </div>
                    <div style={{
                      fontSize: 12, background: 'var(--bg-base)', padding: '5px 9px',
                      borderRadius: 6, border: '1px solid var(--border)',
                      wordBreak: 'break-all', fontFamily: 'monospace', color: 'var(--text-secondary)',
                    }}>
                      {cam.url || cam.rtsp || 'N/A'}
                    </div>
                  </div>

                  {/* Substream URL (shown only when enabled) */}
                  {subOn && (
                    <div>
                      <div style={{ fontSize: 11, color: '#a78ef7', textTransform: 'uppercase', marginBottom: 3, fontWeight: 600 }}>
                        Substream {!cam.substream_url?.trim() && <span style={{ color: '#4a5568', textTransform: 'none', fontWeight: 400 }}>(auto)</span>}
                      </div>
                      <div style={{
                        fontSize: 12, background: 'rgba(118,74,241,0.06)',
                        border: '1px solid rgba(118,74,241,0.2)',
                        padding: '5px 9px', borderRadius: 6,
                        wordBreak: 'break-all', fontFamily: 'monospace', color: '#a78ef7',
                      }}>
                        {effectiveSub}
                      </div>
                      <div style={{ fontSize: 10, color: '#4a5568', marginTop: 3 }}>
                        Motion detection uses: <code style={{ color: '#6366f1' }}>…/{cam.id}_sub</code> via MediaMTX
                      </div>
                    </div>
                  )}

                  {/* ID */}
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 3, fontWeight: 600 }}>System ID</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{cam.id}</div>
                  </div>

                  <div className="divider" style={{ margin: '6px 0' }} />

                  <div className="flex" style={{ gap: 8, justifyContent: 'flex-end' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEditModal(cam)}>Edit</button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(cam.id)}>Delete</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Modal ───────────────────────────────────────────────────────── */}
      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h2 className="modal-title">{editingCamera ? 'Edit Camera' : 'Add New Camera'}</h2>
              <button className="modal-close" onClick={closeModal}>&times;</button>
            </div>

            <div className="modal-body">
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

                {/* Name */}
                <Field label="Camera Name">
                  <input className="form-input" type="text" placeholder="e.g. Front Door"
                    value={formData.name} onChange={e => set('name', e.target.value)} required />
                </Field>

                {/* Main URL */}
                <Field label="Main Stream URL (RTSP)">
                  <input className="form-input" type="text" placeholder="rtsp://user:pass@ip:port/stream1"
                    value={formData.url} onChange={e => set('url', e.target.value)} required
                    style={{ fontFamily: 'monospace', fontSize: 13 }} />
                </Field>

                {/* Stream type */}
                <Field label="Stream Type">
                  <select className="form-input select-input" value={formData.type}
                    onChange={e => set('type', e.target.value)}>
                    <option value="h264">H.264</option>
                    <option value="h265">H.265 (HEVC)</option>
                  </select>
                </Field>

                {/* ── Substream ────────────────────────────────────────── */}
                <div style={{
                  background: formData.substream_enabled
                    ? 'rgba(118,74,241,0.07)'
                    : 'rgba(255,255,255,0.02)',
                  border: `1px solid ${formData.substream_enabled ? 'rgba(118,74,241,0.3)' : 'rgba(255,255,255,0.07)'}`,
                  borderRadius: 10, padding: '14px 16px',
                  display: 'flex', flexDirection: 'column', gap: 12,
                  transition: 'background .2s, border-color .2s',
                }}>
                  {/* Toggle row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input type="checkbox" id="subEnable"
                      checked={formData.substream_enabled}
                      onChange={e => set('substream_enabled', e.target.checked)}
                      style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#764af1' }}
                    />
                    <label htmlFor="subEnable" style={{ cursor: 'pointer', margin: 0, fontWeight: 600, color: formData.substream_enabled ? '#a78ef7' : 'var(--text-secondary)', fontSize: 14 }}>
                      📡 Enable Substream
                    </label>
                    {formData.substream_enabled && (
                      <span style={{ fontSize: 11, color: '#4a5568', marginLeft: 'auto' }}>
                        Used for motion detection
                      </span>
                    )}
                  </div>

                  {/* Substream URL + auto preview */}
                  {formData.substream_enabled && (
                    <>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <label style={{ fontSize: 11, fontWeight: 600, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          Substream URL <span style={{ textTransform: 'none', fontWeight: 400, color: '#4a5568' }}>(leave empty for auto-detect)</span>
                        </label>
                        <input
                          className="form-input"
                          type="text"
                          placeholder={autoSubUrl || 'rtsp://user:pass@ip:port/stream2'}
                          value={formData.substream_url}
                          onChange={e => set('substream_url', e.target.value)}
                          style={{ fontFamily: 'monospace', fontSize: 13, borderColor: 'rgba(118,74,241,0.4)' }}
                        />
                      </div>

                      {/* Auto-derived preview */}
                      {autoSubUrl && (
                        <div style={{
                          background: 'rgba(118,74,241,0.08)',
                          border: '1px dashed rgba(118,74,241,0.25)',
                          borderRadius: 7, padding: '8px 12px',
                        }}>
                          <div style={{ fontSize: 10, fontWeight: 700, color: '#6366f1', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Auto-derived substream URL:
                          </div>
                          <code style={{ fontSize: 12, color: '#a78ef7', wordBreak: 'break-all' }}>
                            {autoSubUrl}
                          </code>
                          <div style={{ fontSize: 11, color: '#4a5568', marginTop: 5 }}>
                            MediaMTX will proxy this as <code style={{ color: '#6366f1' }}>{formData.url ? `…/${formData.name || 'cam'}_sub` : '…/{id}_sub'}</code> — enter a manual URL above to override.
                          </div>
                        </div>
                      )}

                      <div style={{ fontSize: 11, color: '#4a5568', lineHeight: 1.6 }}>
                        🔍 <strong style={{ color: '#6366f1' }}>Motion detection</strong> reads the low-res substream to save CPU.<br/>
                        🎥 <strong style={{ color: '#2ed573' }}>Recorded clips</strong> are always captured from the full-quality main stream.
                      </div>
                    </>
                  )}
                </div>

                {/* ── Motion Detection ──────────────────────────────────── */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="checkbox" id="motionToggle"
                    checked={formData.motion_enabled}
                    onChange={e => set('motion_enabled', e.target.checked)}
                    style={{ width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <label htmlFor="motionToggle" style={{ cursor: 'pointer', margin: 0, fontSize: 14 }}>
                    Enable Motion Detection Recording
                  </label>
                </div>

                {/* Telegram — shown only when motion is on */}
                {formData.motion_enabled && (
                  <div style={{
                    background: 'rgba(36,160,237,0.07)',
                    border: '1px solid rgba(36,160,237,0.25)',
                    borderRadius: 10, padding: '12px 14px',
                    display: 'flex', flexDirection: 'column', gap: 10,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input type="checkbox" id="telegramToggle"
                        checked={formData.telegram_enabled}
                        onChange={e => set('telegram_enabled', e.target.checked)}
                        style={{ width: 16, height: 16, cursor: 'pointer', accentColor: '#24a0ed' }}
                      />
                      <label htmlFor="telegramToggle" style={{ cursor: 'pointer', margin: 0, fontWeight: 600, color: '#24a0ed' }}>
                        ✈️ Send motion clips to Telegram
                      </label>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', paddingLeft: 24, lineHeight: 1.6 }}>
                      Requires <code style={{ background: 'var(--bg-base)', padding: '1px 5px', borderRadius: 3 }}>TELEGRAM_BOT_TOKEN</code> and{' '}
                      <code style={{ background: 'var(--bg-base)', padding: '1px 5px', borderRadius: 3 }}>TELEGRAM_CHAT_ID</code> in{' '}
                      <code style={{ background: 'var(--bg-base)', padding: '1px 5px', borderRadius: 3 }}>.env</code>
                    </div>
                  </div>
                )}

                {/* Footer */}
                <div className="modal-footer mt-16">
                  <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={submitting}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    {submitting ? 'Saving…' : 'Save Camera'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .modal-overlay {
          position: fixed; inset: 0; background: rgba(0,0,0,0.65); backdrop-filter: blur(4px);
          display: flex; align-items: center; justify-content: center; z-index: 9999;
          animation: fadeIn 0.2s ease;
        }
        .modal-content {
          background: var(--bg-surface); border: 1px solid var(--border-bright);
          border-radius: var(--radius); width: 100%; max-width: 520px;
          max-height: 90vh; overflow-y: auto;
          box-shadow: 0 16px 48px rgba(0,0,0,0.65); animation: slideUp 0.25s ease;
        }
        .modal-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 16px 20px; border-bottom: 1px solid var(--border); background: var(--bg-raised);
          position: sticky; top: 0; z-index: 1;
        }
        .modal-title { font-size: 16px; font-weight: 600; }
        .modal-close {
          background: transparent; border: none; color: var(--text-muted);
          font-size: 24px; cursor: pointer; line-height: 1; transition: color .15s;
        }
        .modal-close:hover { color: var(--danger); }
        .modal-body { padding: 20px; }
        .form-group { display: flex; flex-direction: column; gap: 8px; }
        .form-group label {
          font-size: 12px; font-weight: 600; color: var(--text-secondary);
          text-transform: uppercase; letter-spacing: 0.5px;
        }
        .form-input {
          background: var(--bg-base); border: 1px solid var(--border);
          color: var(--text-primary); padding: 10px 14px;
          border-radius: var(--radius-sm); font-size: 14px;
          font-family: inherit; transition: border-color .15s; outline: none;
        }
        .form-input:focus { border-color: var(--accent); }
        .modal-footer { display: flex; justify-content: flex-end; gap: 12px; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      `}</style>
    </div>
  );
}
