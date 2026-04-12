import { useState, useEffect, useCallback } from 'react';
import api, {
  getSettings, updateSettings, resetSettings,
  getRecordingSettings, updateRecordingSettings, resetRecordingSettings,
} from '../api';
import BackendUrlSwitcher from '../components/BackendUrlSwitcher';

// ── Duration helpers ────────────────────────────────────────────────────────
// Mediamtx uses Go-style durations: "10m", "168h", "1s", "7d"
const DURATION_UNITS = [
  { value: 's', label: 'seconds' },
  { value: 'm', label: 'minutes' },
  { value: 'h', label: 'hours'   },
  { value: 'd', label: 'days'    },
];

function parseDuration(str = '') {
  const m = String(str).match(/^(\d+(?:\.\d+)?)([smhd])$/);
  if (m) return { num: Number(m[1]), unit: m[2] };
  // fallback: try to parse as raw number (assume seconds)
  const n = parseFloat(str);
  return { num: isNaN(n) ? 1 : n, unit: 's' };
}

function formatDuration(num, unit) {
  return `${num}${unit}`;
}

// ── Sub-components ─────────────────────────────────────────────────────────
function SettingField({ label, hint, icon, children }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', gap: 6,
      padding: '14px 16px',
      background: 'rgba(255,255,255,0.02)',
      border: '1px solid var(--border)', borderRadius: 10,
    }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
        <span style={{ fontSize: 17 }}>{icon}</span>{label}
      </label>
      {children}
      {hint && <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{hint}</p>}
    </div>
  );
}

function TextInput({ value, onChange, placeholder, mono, type = 'text' }) {
  return (
    <input type={type} value={value} onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        flex: 1, background: 'rgba(255,255,255,0.05)',
        border: '1px solid var(--border)', borderRadius: 7,
        padding: '8px 12px', color: 'var(--text-primary)',
        fontSize: 13, fontFamily: mono ? 'monospace' : 'inherit', outline: 'none',
        width: '100%',
      }}
    />
  );
}

function DurationInput({ value, onChange }) {
  const parsed = parseDuration(value);
  const setNum  = n => onChange(formatDuration(Math.max(1, Number(n)), parsed.unit));
  const setUnit = u => onChange(formatDuration(parsed.num, u));

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <input
        type="number" min={1} value={parsed.num}
        onChange={e => setNum(e.target.value)}
        style={{
          width: 80, background: 'rgba(255,255,255,0.05)',
          border: '1px solid var(--border)', borderRadius: 7,
          padding: '8px 10px', color: 'var(--text-primary)',
          fontSize: 13, textAlign: 'center', outline: 'none',
        }}
      />
      <select value={parsed.unit} onChange={e => setUnit(e.target.value)}
        style={{
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid var(--border)', borderRadius: 7,
          padding: '8px 10px', color: 'var(--text-primary)',
          fontSize: 13, outline: 'none', cursor: 'pointer',
        }}>
        {DURATION_UNITS.map(u => (
          <option key={u.value} value={u.value}>{u.label}</option>
        ))}
      </select>
      <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
        → <code>{value}</code>
      </span>
    </div>
  );
}

// ── Recording Settings Card ────────────────────────────────────────────────
function RecordingSettingsCard() {
  const [cfg, setCfg]         = useState(null);
  const [saving, setSaving]   = useState(false);
  const [notif, setNotif]     = useState(null);

  const notify = (msg, type = 'success') => {
    setNotif({ msg, type });
    setTimeout(() => setNotif(null), 3500);
  };

  const load = useCallback(async () => {
    try { setCfg(await getRecordingSettings()); }
    catch { notify('Could not read mediamtx.yml — is the backend running?', 'error'); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const set = (k, v) => setCfg(c => ({ ...c, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const { config } = await updateRecordingSettings(cfg);
      setCfg(config);
      notify('Recording settings saved — mediamtx notified ✓');
    } catch (err) {
      notify(err?.response?.data?.error || 'Save failed', 'error');
    } finally { setSaving(false); }
  };

  const handleReset = async () => {
    if (!confirm('Reset recording settings to defaults?')) return;
    setSaving(true);
    try {
      const { config } = await resetRecordingSettings();
      setCfg(config);
      notify('Reset to defaults');
    } catch { notify('Reset failed', 'error'); }
    finally { setSaving(false); }
  };

  if (!cfg) return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-header-bar">
        <div className="card-header-title"><span>🎬</span> Recording Settings</div>
      </div>
      <div style={{ padding: 24, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-muted)' }}>
        <div className="spinner" style={{ width: 18, height: 18 }} /> Loading…
      </div>
    </div>
  );

  const segParsed = parseDuration(cfg.recordSegmentDuration);
  const delParsed = parseDuration(cfg.recordDeleteAfter);

  // Human-readable delete-after summary
  const deleteHours = segParsed.unit === 'h' ? segParsed.num
    : delParsed.unit === 'd' ? delParsed.num * 24
    : delParsed.unit === 'm' ? delParsed.num / 60
    : delParsed.num;
  const deleteDays = +(deleteHours / 24).toFixed(1);

  return (
    <div className="card" style={{ marginBottom: 20 }}>
      <div className="card-header-bar">
        <div className="card-header-title"><span>🎬</span> Recording Settings</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-secondary" style={{ padding: '5px 12px', fontSize: 12 }}
            onClick={handleReset} disabled={saving}>
            Reset
          </button>
          <button className="btn-primary" style={{ padding: '5px 14px', fontSize: 12 }}
            onClick={handleSave} disabled={saving}>
            {saving ? '⏳ Saving…' : '💾 Save'}
          </button>
        </div>
      </div>

      {notif && (
        <div className={`alert ${notif.type === 'error' ? 'alert-error' : 'alert-success'}`}
          style={{ margin: '0 16px' }}>
          {notif.type === 'error' ? '⚠️' : '✅'} {notif.msg}
        </div>
      )}

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* Enable / Disable recording */}
        <SettingField icon="⏺️" label="Continuous Recording">
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!cfg.record}
              onChange={e => set('record', e.target.checked)}
              style={{ width: 16, height: 16, cursor: 'pointer' }}
            />
            <span style={{ fontSize: 13 }}>
              Recording is currently{' '}
              <strong style={{ color: cfg.record ? '#2ed573' : '#ff4757' }}>
                {cfg.record ? 'enabled' : 'disabled'}
              </strong>
            </span>
          </label>
        </SettingField>

        {/* Segment duration */}
        <SettingField icon="✂️" label="Segment Duration"
          hint="MediaMTX closes and starts a new file at this interval. Shorter = smaller files, easier to seek; longer = fewer files.">
          <DurationInput value={cfg.recordSegmentDuration} onChange={v => set('recordSegmentDuration', v)} />
        </SettingField>

        {/* Delete after */}
        <SettingField icon="🗑️" label="Auto-Delete After"
          hint={`Old recordings are automatically removed after this period. Current value ≈ ${deleteDays} day${deleteDays !== 1 ? 's' : ''}.`}>
          <DurationInput value={cfg.recordDeleteAfter} onChange={v => set('recordDeleteAfter', v)} />
        </SettingField>

        {/* Format */}
        <SettingField icon="🎞️" label="Record Format"
          hint="fmp4 = fragmented MP4 (best browser compatibility, seekable). mpegts = MPEG-TS (more resilient to crashes).">
          <div style={{ display: 'flex', gap: 10 }}>
            {['fmp4', 'mpegts'].map(f => (
              <label key={f} style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '8px 16px', borderRadius: 8, cursor: 'pointer',
                border: `1px solid ${cfg.recordFormat === f ? 'var(--accent, #00c6ff)' : 'var(--border)'}`,
                background: cfg.recordFormat === f ? 'rgba(0,198,255,0.07)' : 'rgba(255,255,255,0.02)',
                transition: 'all .15s',
              }}>
                <input type="radio" name="recFormat" value={f}
                  checked={cfg.recordFormat === f}
                  onChange={() => set('recordFormat', f)}
                  style={{ accentColor: '#00c6ff' }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{f}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {f === 'fmp4' ? 'Fragmented MP4 · seekable' : 'MPEG-TS · crash-resilient'}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </SettingField>

        {/* Part duration (advanced) */}
        <SettingField icon="⚙️" label="Part Duration (advanced)"
          hint="For fmp4: how often a fragment is flushed to disk. Smaller = lower latency but higher I/O. Default 1s is fine for most setups.">
          <DurationInput value={cfg.recordPartDuration} onChange={v => set('recordPartDuration', v)} />
        </SettingField>

        {/* Record path template */}
        <SettingField icon="📁" label="File Path Template"
          hint="MediaMTX path pattern. %path = camera ID, %Y-%m-%d = date, %H-%M-%S = time, %f = microseconds.">
          <TextInput mono value={cfg.recordPath} onChange={v => set('recordPath', v)}
            placeholder="./recordings/%path/%Y-%m-%d_%H-%M-%S-%f" />
        </SettingField>

        {/* Live preview box */}
        <div style={{
          background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.06)',
          borderRadius: 8, padding: '12px 14px',
          fontFamily: 'monospace', fontSize: 12,
          display: 'flex', flexDirection: 'column', gap: 6,
        }}>
          <div style={{ color: '#4a5568', fontSize: 10, fontFamily: 'inherit', marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            mediamtx.yml preview
          </div>
          {[
            ['record',                cfg.record ? 'true' : 'false', cfg.record ? '#2ed573' : '#ff4757'],
            ['recordPath',            cfg.recordPath,                 '#e2e8f0'],
            ['recordFormat',          cfg.recordFormat,               '#fbbf24'],
            ['recordPartDuration',    cfg.recordPartDuration,         '#a78ef7'],
            ['recordSegmentDuration', cfg.recordSegmentDuration,      '#60a5fa'],
            ['recordDeleteAfter',     cfg.recordDeleteAfter,          '#f87171'],
          ].map(([k, v, color]) => (
            <div key={k} style={{ display: 'flex', gap: 8 }}>
              <span style={{ color: '#64748b', minWidth: 200 }}>{k}:</span>
              <span style={{ color }}>{v}</span>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}

// ── Main Settings Page ─────────────────────────────────────────────────────
export default function Settings() {
  const [form, setForm]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);
  const [notification, setNotif]  = useState(null);
  const [showToken, setShowToken] = useState(false);

  const notify = (msg, type = 'success') => {
    setNotif({ msg, type });
    setTimeout(() => setNotif(null), 3500);
  };

  const fetchSettings = useCallback(async () => {
    try { setForm(await getSettings()); }
    catch { setForm({ backendUrl: '', ngrokAuthtoken: '', mediamtxApi: '', telegramEnabled: true }); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchSettings(); }, [fetchSettings]);

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const handleSave = async () => {
    setSaving(true);
    try { await updateSettings(form); notify('Settings saved ✓'); }
    catch (err) { notify(err?.response?.data?.error || 'Save failed', 'error'); }
    finally { setSaving(false); }
  };

  const handleReset = async () => {
    if (!confirm('Reset all server settings to defaults?')) return;
    setSaving(true);
    try { const { settings } = await resetSettings(); setForm(settings); notify('Settings reset to defaults'); }
    catch { notify('Reset failed', 'error'); }
    finally { setSaving(false); }
  };

  if (loading) return (
    <div className="svc-loading"><div className="spinner" /><p>Loading settings…</p></div>
  );

  return (
    <div className="page-container">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title"><span style={{ marginRight: 10 }}>🔧</span>Settings</h1>
          <p className="page-subtitle">Backend URLs · Recording · ngrok · server configuration</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-secondary" onClick={handleReset} disabled={saving}>Reset Defaults</button>
          <button className="btn-primary"   onClick={handleSave}  disabled={saving}>
            {saving ? '⏳ Saving…' : '💾 Save Settings'}
          </button>
        </div>
      </div>

      {notification && (
        <div className={`alert ${notification.type === 'error' ? 'alert-error' : 'alert-success'}`}>
          {notification.type === 'error' ? '⚠️' : '✅'} {notification.msg}
        </div>
      )}

      {/* Backend URL Manager */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header-bar">
          <div className="card-header-title"><span>🌐</span> Backend Server URL</div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Switches apply immediately and reload the page
          </span>
        </div>
        <div style={{ padding: '16px' }}>
          <BackendUrlSwitcher />
        </div>
      </div>

      {/* Recording Settings — reads/writes mediamtx.yml directly */}
      <RecordingSettingsCard />

      {/* Server Config */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header-bar">
          <div className="card-header-title"><span>⚙️</span> Server Configuration</div>
        </div>
        <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 14 }}>

          <SettingField icon="🎞️" label="MediaMTX API URL"
            hint="Used internally by the backend to communicate with the MediaMTX RTSP server.">
            <TextInput mono value={form.mediamtxApi || ''} onChange={v => set('mediamtxApi', v)}
              placeholder="http://localhost:9997" />
          </SettingField>

          <SettingField icon="🌐" label="ngrok Auth Token"
            hint="Your ngrok authtoken — stored on the server, used when starting a tunnel from the Services page.">
            <div style={{ display: 'flex', gap: 8 }}>
              <input type={showToken ? 'text' : 'password'}
                value={form.ngrokAuthtoken || ''}
                onChange={e => set('ngrokAuthtoken', e.target.value)}
                placeholder="Paste your ngrok authtoken…"
                style={{
                  flex: 1, background: 'rgba(255,255,255,0.05)',
                  border: '1px solid var(--border)', borderRadius: 7,
                  padding: '8px 12px', color: 'var(--text-primary)',
                  fontSize: 13, fontFamily: 'monospace', outline: 'none',
                }}
              />
              <button className="btn-secondary" style={{ padding: '7px 12px' }}
                onClick={() => setShowToken(v => !v)}>
                {showToken ? '🙈' : '👁'}
              </button>
            </div>
          </SettingField>

          <SettingField icon="📬" label="Telegram Notifications"
            hint="Enable or disable Telegram motion-alert messages (bot token must be set in .env).">
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={!!form.telegramEnabled}
                onChange={e => set('telegramEnabled', e.target.checked)}
                style={{ width: 16, height: 16, cursor: 'pointer' }} />
              <span style={{ fontSize: 13 }}>
                Telegram alerts are currently{' '}
                <strong style={{ color: form.telegramEnabled ? '#2ed573' : '#8892a0' }}>
                  {form.telegramEnabled ? 'enabled' : 'disabled'}
                </strong>
              </span>
            </label>
          </SettingField>

        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button className="btn-secondary" onClick={handleReset} disabled={saving}>Reset Defaults</button>
        <button className="btn-primary"   onClick={handleSave}  disabled={saving}>
          {saving ? '⏳ Saving…' : '💾 Save Settings'}
        </button>
      </div>
    </div>
  );
}
