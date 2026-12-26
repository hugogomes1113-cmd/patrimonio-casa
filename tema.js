// aplica o tema escolhido antes de a página aparecer
try { const t = localStorage.getItem('pc-tema') || 'light'; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t } catch {}
