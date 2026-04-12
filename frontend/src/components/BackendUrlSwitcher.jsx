/**
 * BackendUrlSwitcher
 *
 * Reusable component that lets the user view, switch, add, edit and delete
 * backend URLs stored in localStorage.
 *
 * Props
 * ─────
 *  compact  {boolean}   – login-page mode: smaller type, no outer card chrome
 *  onSwitch {function}  – called after a URL switch (before page reload)
 */

import { useState } from 'react';

const DEFAULT_URL = 'http://192.168.1.17:3001';

function getUrls() {
  const extra = (() => {
    try { return JSON.parse(localStorage.getItem('extraBackendUrls') || '[]'); }
    catch { return []; }
  })();
  return [DEFAULT_URL, ...extra];
}

function saveExtra(list) {
  localStorage.setItem('extraBackendUrls', JSON.stringify(list));
}

function getActive() {
  return localStorage.getItem('backendUrl') || DEFAULT_URL;
}

// ── Inline editable URL row ────────────────────────────────────────────────
function UrlRow({ url, isActive, isDefault, onSwitch, onEdit, onDelete, compact }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal]         = useState(url);

  const commit = () => { onEdit(url, val.trim().replace(/\/$/, '')); setEditing(false); };

  const rowStyle = {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: compact ? '8px 10px' : '10px 14px',
    borderRadius: 8,
    background: isActive
      ? 'rgba(46,213,115,0.07)'
      : 'rgba(255,255,255,0.03)',
    border: `1px solid ${isActive ? 'rgba(46,213,115,0.28)' : 'rgba(255,255,255,0.08)'}`,
    transition: 'border-color .15s',
  };

  return (
    <div style={rowStyle}>
      {/* Active pill */}
      {isActive && (
        <span style={{
          fontSize: 9, fontWeight: 800, letterSpacing: '0.6px',
          color: '#2ed573', background: 'rgba(46,213,115,0.14)',
          padding: '2px 7px', borderRadius: 99, whiteSpace: 'nowrap',
          flexShrink: 0,
        }}>
          ACTIVE
        </span>
      )}

      {/* URL text / edit input */}
      {editing ? (
        <input
          autoFocus
          type="text"
          value={val}
          onChange={e => setVal(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setVal(url); setEditing(false); } }}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            borderBottom: '1px solid #4a9eff',
            color: 'var(--text-primary, #e2e8f0)',
            fontSize: compact ? 12 : 13,
            fontFamily: 'monospace',
            outline: 'none',
            padding: '1px 0',
            minWidth: 0,
          }}
        />
      ) : (
        <span style={{
          flex: 1, fontSize: compact ? 12 : 13,
          fontFamily: 'monospace',
          color: isActive ? '#e2e8f0' : '#8892a0',
          wordBreak: 'break-all', minWidth: 0,
        }}>
          {url}
        </span>
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
        {editing ? (
          <>
            <Btn color="green"  onClick={commit}>✓</Btn>
            <Btn color="muted"  onClick={() => { setVal(url); setEditing(false); }}>✕</Btn>
          </>
        ) : (
          <>
            {!isActive && (
              <Btn color="blue" onClick={() => onSwitch(url)}>Switch</Btn>
            )}
            <Btn color="muted" onClick={() => setEditing(true)} title="Edit URL">✏️</Btn>
            {!isDefault && (
              <Btn color="red" onClick={() => onDelete(url)} title="Remove">🗑</Btn>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// Tiny styled button helper
function Btn({ color, onClick, title, children }) {
  const colors = {
    blue:  { bg: 'rgba(74,158,255,0.12)', border: 'rgba(74,158,255,0.3)',  text: '#4a9eff' },
    green: { bg: 'rgba(46,213,115,0.12)', border: 'rgba(46,213,115,0.3)',  text: '#2ed573' },
    red:   { bg: 'rgba(255,71,87,0.10)',  border: 'rgba(255,71,87,0.25)',  text: '#ff4757' },
    muted: { bg: 'rgba(255,255,255,0.04)',border: 'rgba(255,255,255,0.1)', text: '#8892a0' },
  };
  const c = colors[color] || colors.muted;
  return (
    <button
      title={title}
      onClick={onClick}
      style={{
        background: c.bg, border: `1px solid ${c.border}`,
        color: c.text, borderRadius: 6,
        padding: '3px 9px', fontSize: 11, fontWeight: 600,
        cursor: 'pointer', whiteSpace: 'nowrap',
        transition: 'opacity .15s',
      }}
      onMouseEnter={e => e.currentTarget.style.opacity = '0.75'}
      onMouseLeave={e => e.currentTarget.style.opacity = '1'}
    >
      {children}
    </button>
  );
}

// ── Main exported component ────────────────────────────────────────────────
export default function BackendUrlSwitcher({ compact = false, onSwitch }) {
  const [urls,    setUrls]    = useState(getUrls);
  const [active,  setActive]  = useState(getActive);
  const [newUrl,  setNewUrl]  = useState('');
  const [flash,   setFlash]   = useState(null);   // { msg, type }

  const notify = (msg, type = 'ok') => {
    setFlash({ msg, type });
    setTimeout(() => setFlash(null), 2500);
  };

  const refresh = () => { setUrls(getUrls()); setActive(getActive()); };

  // Switch active backend
  const handleSwitch = (url) => {
    localStorage.setItem('backendUrl', url);
    setActive(url);
    onSwitch?.(url);
    notify(`Switched → ${url}`);
    setTimeout(() => window.location.reload(), 700);
  };

  // Add new URL
  const handleAdd = () => {
    const u = newUrl.trim().replace(/\/$/, '');
    if (!u) return;
    if (urls.includes(u)) { notify('Already in list', 'err'); return; }
    const extra = urls.filter(x => x !== DEFAULT_URL);
    saveExtra([...extra, u]);
    setNewUrl('');
    refresh();
    notify('URL added');
  };

  // Edit existing URL
  const handleEdit = (oldUrl, freshUrl) => {
    if (!freshUrl || freshUrl === oldUrl) return;
    if (oldUrl === DEFAULT_URL) { notify('Cannot edit the built-in URL', 'err'); return; }
    const extra = urls.filter(x => x !== DEFAULT_URL && x !== oldUrl);
    saveExtra([...extra, freshUrl]);
    if (active === oldUrl) {
      localStorage.setItem('backendUrl', freshUrl);
      setActive(freshUrl);
    }
    refresh();
    notify('URL updated');
  };

  // Delete URL
  const handleDelete = (url) => {
    const extra = urls.filter(x => x !== DEFAULT_URL && x !== url);
    saveExtra(extra);
    if (active === url) {
      localStorage.setItem('backendUrl', DEFAULT_URL);
      setActive(DEFAULT_URL);
    }
    refresh();
    notify('URL removed');
  };

  const inputStyle = {
    flex: 1,
    background: compact ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 7, padding: compact ? '7px 10px' : '8px 12px',
    color: 'var(--text-primary, #e2e8f0)',
    fontSize: compact ? 12 : 13,
    fontFamily: 'monospace',
    outline: 'none',
    minWidth: 0,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 8 : 10 }}>

      {/* Flash message */}
      {flash && (
        <div style={{
          padding: '7px 12px', borderRadius: 7, fontSize: 12,
          background: flash.type === 'err' ? 'rgba(255,71,87,0.1)' : 'rgba(46,213,115,0.1)',
          border: `1px solid ${flash.type === 'err' ? 'rgba(255,71,87,0.3)' : 'rgba(46,213,115,0.3)'}`,
          color: flash.type === 'err' ? '#ff4757' : '#2ed573',
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
          {flash.type === 'err' ? '⚠️' : '✅'} {flash.msg}
        </div>
      )}

      {/* URL list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {urls.map(url => (
          <UrlRow
            key={url}
            url={url}
            isActive={url === active}
            isDefault={url === DEFAULT_URL}
            compact={compact}
            onSwitch={handleSwitch}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        ))}
      </div>

      {/* Add row */}
      <div style={{ display: 'flex', gap: 7 }}>
        <input
          type="text"
          value={newUrl}
          onChange={e => setNewUrl(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleAdd()}
          placeholder="http://192.168.1.x:3001"
          style={inputStyle}
        />
        <Btn color="blue" onClick={handleAdd}>＋ Add</Btn>
      </div>
    </div>
  );
}

export { DEFAULT_URL, getActive };
