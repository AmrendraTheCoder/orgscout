// Runs before the page is drawn. A file of its own because the security policy allows no inline scripts.
// Returning visitors go straight to the app, so skip the static intro for them.
try {
  if (
    /^\/(?!welcome|index\.html)\w/.test(location.pathname) ||
    /^#\/(?!welcome)\w/.test(location.hash) ||
    localStorage.getItem("orgscout.profile")
  )
    document.documentElement.classList.add("app-boot");
} catch (e) {}
