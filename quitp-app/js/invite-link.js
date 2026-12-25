'use strict';
/* Loaded by 404.html. A pact invite is untempted.org/p/<code>, which the host hands to api/pact.js. If it ever
   lands on the not-found page instead, send the person to the site with their invite all the same. */
(() => {
  const m = /^\/p\/([a-z0-9]{12})\/?$/i.exec(location.pathname);
  if (m) location.replace('/?pact=' + m[1].toLowerCase());
})();
