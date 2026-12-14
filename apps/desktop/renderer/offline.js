(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var reason = params.get('reason') || 'offline';
  var institute = /^[a-z][a-z0-9-]{1,15}$/.test(params.get('institute') || '') ? params.get('institute') : 'ics';

  document.documentElement.setAttribute('data-institute', institute);

  var serverUrl = null;
  try {
    var parsed = new URL(params.get('server') || '');
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') serverUrl = parsed.origin;
  } catch (e) { /* invalid server */ }

  // Only ever return to a page on the configured server.
  var retryUrl = serverUrl ? serverUrl + '/' + institute : null;
  try {
    var candidate = new URL(params.get('retry') || '');
    if (serverUrl && candidate.origin === serverUrl) retryUrl = candidate.href;
  } catch (e) { /* keep default */ }

  var COPY = {
    offline: {
      title: 'Connection to CdM LMS lost',
      desc: 'The Administrator Console can’t reach the LMS server right now. It will reconnect automatically and return you to the page you were on.'
    },
    crashed: {
      title: 'The page stopped unexpectedly',
      desc: 'The console page closed unexpectedly. It will reload automatically and return you to the page you were on.'
    },
    unresponsive: {
      title: 'The page stopped responding',
      desc: 'The console page was not responding, so it was closed. It will reload automatically and return you to the page you were on.'
    }
  };
  var copy = COPY[reason] || COPY.offline;

  var titleEl = document.getElementById('title');
  var descEl = document.getElementById('desc');
  var statusEl = document.getElementById('status');
  var statusText = document.getElementById('status-text');
  var retryBtn = document.getElementById('retry-btn');
  var serverEl = document.getElementById('server-address');

  titleEl.textContent = copy.title;
  descEl.textContent = copy.desc;
  document.title = 'CdM LMS — ' + copy.title;
  serverEl.textContent = serverUrl ? new URL(serverUrl).host : 'not configured';

  var DELAYS = [3, 5, 10, 20, 30, 60];
  var attempt = 0;
  var countdown = 0;
  var tickTimer = null;
  var checking = false;

  function setStatus(text, state) {
    statusText.textContent = text;
    statusEl.setAttribute('data-state', state);
  }

  function scheduleNext() {
    countdown = DELAYS[Math.min(attempt, DELAYS.length - 1)];
    clearInterval(tickTimer);
    renderCountdown();
    tickTimer = setInterval(function () {
      countdown -= 1;
      if (countdown <= 0) {
        clearInterval(tickTimer);
        check();
      } else {
        renderCountdown();
      }
    }, 1000);
  }

  function renderCountdown() {
    var prefix = attempt === 0 ? '' : 'Still unable to connect. ';
    setStatus(prefix + 'Trying again in ' + countdown + ' second' + (countdown === 1 ? '' : 's') + '…', 'waiting');
  }

  function check() {
    if (checking) return;
    if (!serverUrl) {
      setStatus('The server address is not configured. Contact your system administrator.', 'error');
      return;
    }
    checking = true;
    clearInterval(tickTimer);
    retryBtn.disabled = true;
    setStatus('Connecting to the server…', 'checking');

    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, 8000);
    fetch(serverUrl + '/api/health', { mode: 'no-cors', cache: 'no-store', signal: controller.signal })
      .then(function () {
        setStatus('Connected. Restoring your page…', 'ok');
        window.location.replace(retryUrl);
      })
      .catch(function () {
        checking = false;
        retryBtn.disabled = false;
        attempt += 1;
        scheduleNext();
      })
      .finally(function () { clearTimeout(timer); });
  }

  retryBtn.addEventListener('click', check);
  window.addEventListener('online', check);

  // A crash or hang usually recovers immediately; a network outage gets a short pause first.
  if (reason === 'offline') scheduleNext(); else check();
})();
