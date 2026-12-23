/* Запускается первым: включает скрипты оформления и выбирает язык до показа страницы. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  var lang = 'ru';
  try {
    lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('msv_lang') || 'ru';
  } catch (e) { /* хранилище закрыто настройками браузера */ }
  window.MSV_LANG = lang === 'en' ? 'en' : 'ru';
  if (window.MSV_LANG === 'en') {
    root.classList.add('is-loading-en');
    setTimeout(function () { root.classList.remove('is-loading-en'); }, 1500);
  }
})();
