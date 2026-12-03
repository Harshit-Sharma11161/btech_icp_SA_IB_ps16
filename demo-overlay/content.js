(() => {
  if (document.getElementById('sider-demo-overlay')) return;

  const panel = document.createElement('div');
  panel.id = 'sider-demo-overlay';
  panel.style.position = 'fixed';
  panel.style.top = '72px';
  panel.style.right = '24px';
  panel.style.width = '36vw';
  panel.style.height = '42vh';
  panel.style.zIndex = '2147483647';
  panel.style.background = '#111827';
  panel.style.border = '2px solid #ef4444';
  panel.style.borderRadius = '12px';
  panel.style.overflow = 'hidden';
  panel.style.boxShadow = '0 20px 50px rgba(0,0,0,0.6)';

  const iframe = document.createElement('iframe');
  iframe.src = chrome.runtime.getURL('panel.html');
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = '0';

  panel.appendChild(iframe);
  document.body.appendChild(panel);
})();
