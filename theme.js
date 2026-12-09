// Thème clair ou sombre, choisi dans le menu (clair, sombre ou comme le téléphone). Appliqué avant l'affichage.
(function () {
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function choix() { try { return localStorage.getItem('kalisud_theme') || 'clair'; } catch (e) { return 'clair'; } }
  function appliquer() {
    var t = choix();
    var sombre = t === 'sombre' || (t === 'auto' && mq && mq.matches);
    document.documentElement.setAttribute('data-theme', sombre ? 'sombre' : 'clair');
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', sombre ? '#1B2024' : '#FFFFFF');
  }
  self.KALISUD_THEME = {
    choix: choix,
    changer: function (t) { try { localStorage.setItem('kalisud_theme', t); } catch (e) { /* navigation privée */ } appliquer(); }
  };
  if (mq && mq.addEventListener) mq.addEventListener('change', appliquer);
  appliquer();
  document.addEventListener('DOMContentLoaded', appliquer);
})();
