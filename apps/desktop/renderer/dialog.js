(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var error = params.get('kind') === 'error';
  document.documentElement.setAttribute('data-institute', params.get('institute') || 'ics');
  document.querySelector('main').setAttribute('data-kind', error ? 'error' : 'info');
  document.getElementById('badge').textContent = error ? '!' : 'i';
  document.getElementById('title').textContent = params.get('title') || '';
  document.getElementById('message').textContent = params.get('message') || '';
  document.title = params.get('title') || 'CdM LMS';

  document.getElementById('ok').addEventListener('click', function () { window.close(); });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') window.close();
  });
})();
