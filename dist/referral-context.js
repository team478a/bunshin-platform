(() => {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get('ref');
  const rc = params.get('rc');
  if (!ref || !rc) return;

  document.querySelectorAll('a[data-manaberu-apply], a[data-referral-context]').forEach((button) => {
    const destination = new URL(button.href);
    destination.searchParams.set('ref', ref);
    destination.searchParams.set('rc', rc);
    button.href = destination.href;
  });
})();
