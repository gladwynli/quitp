'use strict';
/* Privacy and Terms: the contact line shows only when an address is set (CONTACT_EMAIL in config.js). */
if (CONTACT_EMAIL) document.querySelectorAll('[data-contact]').forEach(el => {
  const a = el.querySelector('a');
  a.href = 'mailto:' + CONTACT_EMAIL;
  a.textContent = CONTACT_EMAIL;
  el.hidden = false;
});
