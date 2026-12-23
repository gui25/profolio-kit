import { unlock, studioRequest } from './sync.js';
const pt = (new URLSearchParams(location.search).get('lang') || navigator.language).startsWith(
  'pt',
);
const original = document.createDocumentFragment();
original.append(...document.body.childNodes);
const panel = document.createElement('form');
panel.style.cssText = 'max-width:380px;margin:14vh auto;padding:24px;display:grid;gap:18px';
panel.innerHTML =
  '<h1>Profolio Studio</h1><label></label><input type="password" autocomplete="current-password" id="password" required><button class="main"></button><small role="alert"></small>';
panel.querySelector('label').htmlFor = 'password';
panel.querySelector('label').textContent = pt ? 'Senha do Studio' : 'Studio password';
const button = panel.querySelector('button');
button.textContent = pt ? 'Entrar' : 'Sign in';
document.body.replaceChildren(panel);
const field = panel.querySelector('input');
field.focus();
panel.onsubmit = async (e) => {
  e.preventDefault();
  button.disabled = true;
  unlock(field.value);
  try {
    await studioRequest('read');
  } catch (err) {
    unlock('');
    panel.querySelector('small').textContent =
      err.message === '401'
        ? pt
          ? 'Senha incorreta'
          : 'Incorrect password'
        : pt
          ? 'Falha de conexão'
          : 'Connection failed';
    button.disabled = false;
    return;
  }
  field.value = '';
  document.body.replaceChildren(original);
  await import('./app.js');
};
