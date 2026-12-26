// Runs before the page is drawn, so that it never flashes white for those who chose the dark colours.
try {
  const theme = localStorage.getItem('qpdf-theme');
  if (theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)) document.documentElement.classList.add('dark');
} catch { /* not allowed to read anything: light */ }
