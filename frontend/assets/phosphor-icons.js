/* Phosphor icons are self-hosted as a subset stylesheet (phosphor.css,
 * regular+bold glyphs used by this app, fonts embedded). This legacy loader
 * previously pulled all six weights from jsDelivr; it now loads the local
 * subset only, and is kept for any page that still references it. */
(function () {
  var link = document.createElement('link');
  link.rel = 'stylesheet';
  link.type = 'text/css';
  link.href = '/assets/phosphor.css?v=3.7.30';
  document.head.appendChild(link);
})();
