// Paste into DevTools Console on the Candidate Exam page to simulate an overlay extension:
(() => {
  const existing = document.getElementById('sider-demo-overlay');
  if (existing) {
    existing.remove();
    return;
  }
  const host = document.createElement('div');
  host.id = 'sider-demo-overlay';
  Object.assign(host.style, {
    position: 'fixed',
    top: '80px',
    right: '24px',
    width: '36vw',
    height: '40vh',
    zIndex: '2147483647',
    background: '#111827',
    border: '2px solid #ef4444',
    borderRadius: '12px',
    padding: '12px',
    color: '#F9FAFB',
    boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
  });
  const iframe = document.createElement('iframe');
  iframe.src = 'chrome-extension://demo-overlay-test/panel.html';
  iframe.style.width = '100%';
  iframe.style.height = '85%';
  iframe.style.border = '0';
  host.innerHTML = '<div style="font:600 12px sans-serif;margin-bottom:6px">Simulated AI Overlay (Close via console re-run)</div>';
  host.appendChild(iframe);
  document.body.appendChild(host);
})();
