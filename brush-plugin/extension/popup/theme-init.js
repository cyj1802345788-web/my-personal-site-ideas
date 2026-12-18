// Drawly - Instant Zero-Flash Theme Preloader (Runs synchronously in <head> before <body> renders)
(function () {
  try {
    // 1. Immediately shield against any CSS transitions or thumb animations during initial mount
    document.documentElement.classList.add('is-hydrating');

    // 2. Synchronous theme resolution before body paints
    const savedTheme = localStorage.getItem('df_popup_theme');
    const initialTheme = savedTheme || 'light';

    if (initialTheme === 'dark') {
      document.documentElement.classList.remove('theme-light');
    } else {
      document.documentElement.classList.add('theme-light');
    }
  } catch (_) {}
})();
