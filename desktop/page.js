const { ipcRenderer } = require('electron');
const visible = i => i.offsetWidth && i.offsetHeight && !i.disabled;
const pass = () => [...document.querySelectorAll('input[type=password]')].find(visible);
const user = () => [...document.querySelectorAll('input[autocomplete~=username],input[type=email],input[type=text],input[name=identifier]')].find(visible);
let typed = {};
function capture() {
  const p = pass(), u = user();
  if (u && u.value) typed = { v: u.value };
  if (p && p.value) ipcRenderer.send('login', typed.v || '', p.value);
}
addEventListener('submit', capture, true);
addEventListener('keydown', e => { if (e.key === 'Enter') capture(); }, true);
addEventListener('click', e => { if (e.target.closest?.('button,input[type=submit],[role=button]')?.type === 'submit') capture(); }, true);
ipcRenderer.on('fill', (e, u, p) => {
  const set = (i, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); };
  if (user() && u) set(user(), u);
  if (pass()) set(pass(), p);
});
