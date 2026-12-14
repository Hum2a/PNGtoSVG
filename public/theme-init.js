try {
  const theme = localStorage.getItem('pngtosvg-theme')
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme
} catch {
  /* storage can be blocked; the OS theme still applies */
}
