import { useState, useEffect, useRef } from 'react';
import { getServiceStatus, getServiceLogs, startServices, stopServices, restartServices } from '../api';

export default function Logs() {
  const [status, setStatus] = useState({ mediamtx: 'unknown', go2rtc: 'unknown' });
  const [logs, setLogs] = useState([]);
  const [autoScroll, setAutoScroll] = useState(true);
  const [loadingAction, setLoadingAction] = useState('');
  const logsEndRef = useRef(null);
  const logsContainerRef = useRef(null);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (autoScroll && logsEndRef.current) {
      logsEndRef.current.scrollIntoView();
    }
  }, [logs, autoScroll]);

  const fetchData = async () => {
    try {
      const currentStatus = await getServiceStatus();
      const currentLogs = await getServiceLogs();
      setStatus(currentStatus || { mediamtx: 'unknown', go2rtc: 'unknown' });
      setLogs(currentLogs || []);
    } catch (err) {
      console.error('Failed to fetch logs and status', err);
    }
  };

  const handleScroll = () => {
    if (!logsContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = logsContainerRef.current;
    // If we scroll up, disable autoScroll. If we're at the bottom, enable it.
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 10;
    setAutoScroll(isAtBottom);
  };

  const executeAction = async (actionFn, actionName) => {
    setLoadingAction(actionName);
    try {
      await actionFn();
      await fetchData();
    } catch (err) {
      alert(`Failed to ${actionName} services`);
    } finally {
      setTimeout(() => setLoadingAction(''), 1000);
    }
  };

  const getStatusColor = (state) => {
    if (state === 'running') return 'var(--success)';
    if (state === 'stopped') return 'var(--text-muted)';
    if (state === 'starting' || state === 'stopping') return 'var(--warning)';
    if (state === 'error') return 'var(--danger)';
    return 'var(--text-secondary)';
  };

  return (
    <div className="logs-page" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="page-header" style={{ flexShrink: 0, marginBottom: 20 }}>
        <div>
          <h1 className="page-title">System Logs</h1>
          <p className="page-sub">Monitor health and activity of MediaMTX and Go2RTC services</p>
        </div>

        <div className="flex gap-12 align-center">
          <div className="flex gap-16" style={{ background: 'var(--bg-raised)', padding: '10px 16px', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
            <div className="flex gap-8 align-center">
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>MediaMTX</span>
              <span className="cam-dot" style={{ background: getStatusColor(status.mediamtx), boxShadow: status.mediamtx === 'running' ? '0 0 8px var(--success)' : 'none' }}></span>
            </div>
            <div className="divider" style={{ width: 1, height: 'auto' }}></div>
            <div className="flex gap-8 align-center">
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Go2RTC</span>
              <span className="cam-dot" style={{ background: getStatusColor(status.go2rtc), boxShadow: status.go2rtc === 'running' ? '0 0 8px var(--success)' : 'none' }}></span>
            </div>
          </div>

          <div className="flex gap-8">
            <button
              className="btn btn-success"
              onClick={() => executeAction(startServices, 'start')}
              disabled={loadingAction !== ''}
            >
              Start
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => executeAction(restartServices, 'restart')}
              disabled={loadingAction !== ''}
            >
              Restart
            </button>
            <button
              className="btn btn-danger"
              onClick={() => executeAction(stopServices, 'stop')}
              disabled={loadingAction !== ''}
            >
              Stop
            </button>
          </div>
        </div>
      </div>

      <div
        className="card terminal-card"
        style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: '#0a0a0f', border: '1px solid var(--border-bright)' }}
      >
        <div className="card-header" style={{ background: '#121218', borderBottom: '1px solid var(--border)', padding: '10px 16px', display: 'flex', justifyContent: 'space-between' }}>
          <div className="card-title" style={{ fontFamily: 'monospace', fontSize: 13, color: 'var(--text-secondary)' }}>
            terminal
          </div>
          <button
            className="btn btn-ghost btn-sm"
            style={{ fontSize: 11, padding: '2px 8px' }}
            onClick={() => setAutoScroll(true)}
          >
            {autoScroll ? 'Auto-scroll On' : 'Auto-scroll Off'}
          </button>
        </div>

        <div
          className="card-body terminal-body"
          ref={logsContainerRef}
          onScroll={handleScroll}
          style={{ flex: 1, overflowY: 'auto', padding: 16, fontFamily: "'JetBrains Mono', Consolas, monospace", fontSize: 13, lineHeight: 1.6 }}
        >
          {logs.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Waiting for logs...</div>
          ) : (
            logs.map((log, idx) => {
              const time = new Date(log.timestamp).toLocaleTimeString([], { hour12: false });
              const isErr = log.level === 'error';
              let sourceColor = 'var(--text-secondary)';
              if (log.source === 'mediamtx') sourceColor = 'var(--accent)';
              else if (log.source === 'go2rtc') sourceColor = 'var(--accent-2)';
              else if (log.source === 'system') sourceColor = 'var(--success)';

              return (
                <div key={idx} style={{ display: 'flex', gap: 12, marginBottom: 4, opacity: 0.9 }}>
                  <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>[{time}]</span>
                  <span style={{ color: sourceColor, fontWeight: 600, width: 70, flexShrink: 0 }}>{log.source.padEnd(8)}</span>
                  <span style={{ color: isErr ? 'var(--danger)' : 'var(--text-primary)', wordBreak: 'break-all' }}>
                    {log.message}
                  </span>
                </div>
              );
            })
          )}
          <div ref={logsEndRef} />
        </div>
      </div>

      <style>{`
        .align-center { align-items: center; }
        .terminal-body::-webkit-scrollbar { width: 8px; }
        .terminal-body::-webkit-scrollbar-track { background: #0a0a0f; }
        .terminal-body::-webkit-scrollbar-thumb { background: var(--border-bright); border-radius: 4px; }
        .terminal-body::-webkit-scrollbar-thumb:hover { background: var(--text-muted); }
      `}</style>
    </div>
  );
}
