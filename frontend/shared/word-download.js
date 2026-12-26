// "Word" buttons beside quotation PDFs: <button data-word-lead="URL-encoded lead id">
document.addEventListener('click', async event => {
  const button = event.target.closest('[data-word-lead]');
  if (!button || button.disabled) return;
  const label = button.textContent;
  button.disabled = true;
  button.textContent = '⏳ Making…';
  try {
    const res = await fetch(`/api/leads/${button.dataset.wordLead}/quotation-word`, { cache: 'no-store' });
    if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || 'Could not make the Word file.');
    const name = /filename\*=UTF-8''([^;]+)/i.exec(res.headers.get('Content-Disposition') || '');
    const plain = /filename="?([^";]+)"?/i.exec(res.headers.get('Content-Disposition') || '');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = name ? decodeURIComponent(name[1]) : plain ? plain[1] : 'Quotation.docx';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    if (res.headers.get('X-Word-Pictures') === '1') {
      alert('The Word file is downloaded, but this PDF is made of page pictures, so its text cannot be edited.');
    }
  } catch (err) {
    alert(err.message);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
});
