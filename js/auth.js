'use strict';
window.HOTEL_API_URL = '/api';
(() => {
  const form = document.getElementById('login');
  const channel = window.BroadcastChannel && new BroadcastChannel('an-nhien-auth');
  if (channel) channel.onmessage = () => location.replace('/');
  window.addEventListener('pageshow',event => { if (event.persisted) location.reload(); });
  async function submit(action,body,button,alert) {
    if (button.disabled) return;
    button.disabled = true;
    const prevText = button.textContent;
    if (button.setAttribute) button.setAttribute('data-submitting', 'true');
    button.textContent = action === 'login' ? 'Đang đăng nhập…' : 'Đang đăng xuất…';
    alert.hidden = true;
    try {
      const response = await fetch('/api/'+action,{
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
      });
      const result = await response.json();
      if (response.ok && result.data) {
        channel?.postMessage('changed');
        location.replace(action==='login'?'/':'/login');
        return;
      }
      alert.textContent = result.error.message;
    } catch {
      alert.textContent = 'Không thể kết nối máy chủ. Vui lòng thử lại.';
    }
    alert.hidden = false;
    button.disabled = false;
    if (button.removeAttribute) button.removeAttribute('data-submitting');
    button.textContent = prevText;
  }
  if (form) {
    const toggleBtn = document.getElementById('toggle-password');
    const pwdInput = form.querySelector('input[name="password"]');
    if (toggleBtn && pwdInput) {
      toggleBtn.onclick = () => {
        const show = pwdInput.type === 'password';
        pwdInput.type = show ? 'text' : 'password';
        toggleBtn.setAttribute('aria-pressed', String(show));
        toggleBtn.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
      };
    }
    form.onsubmit = event => {
      event.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]') || form.querySelector('button');
      submit('login',Object.fromEntries(new FormData(form)),submitBtn,form.querySelector('[role=alert]'));
    };
    return;
  }
  const panel = document.querySelector('.rail-sim-panel');
  let timer, deadline;
  window.hotelSessionTimer = remaining => {
    if (!Number.isFinite(remaining) || remaining<=0) return;
    clearTimeout(timer);
    deadline = Date.now()+remaining;
    timer = setTimeout(()=>location.reload(),remaining+250);
  };
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden && Date.now()>=deadline) location.reload();
  });
  // Background reads must never renew the idle session or replace an open form.
  window.watchHotelTime = (current,apply) => {
    let timer, pending = false;
    const schedule = delay => {
      clearTimeout(timer);
      if (!document.hidden) timer = setTimeout(sync,delay);
    };
    async function sync() {
      if (pending || document.hidden) return;
      const before = current();
      if (!before || document.querySelector('dialog[open]')) return schedule(10000);
      pending = true;
      let delay = 10000;
      try {
        const response = await fetch('/api/live',{signal:AbortSignal.timeout(12000)});
        if (response.status===401) return location.replace('/login');
        if (!response.ok) return;
        const {data} = await response.json();
        if (document.hidden || current()!==before || document.querySelector('dialog[open]')) return;
        if (data.role!==before.role) return location.replace('/');
        if (data.now!==before.now || data.revision!==before.revision) apply(data);
        delay = Number(response.headers.get('X-Next-Minute')) || 10000;
      } catch {
        // Keep the last known server time while offline.
      } finally {
        pending = false;
        schedule(delay+100);
      }
    }
    document.addEventListener('visibilitychange',()=>schedule(0));
    document.addEventListener('close',()=>schedule(0),true);
    window.addEventListener('online',()=>schedule(0));
    schedule(0);
  };
  panel.hidden = true;
  const demoPill = document.getElementById('rail-demo-pill');
  if (demoPill) demoPill.hidden = true;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn-primary rail-logout-btn';
  button.textContent = 'Đăng xuất';
  const alert = document.createElement('p');
  alert.className = 'rail-logout-alert';
  alert.setAttribute('role','alert');
  alert.hidden = true;
  panel.after(button,alert);
  button.onclick = () => submit('logout',{},button,alert);
})();
