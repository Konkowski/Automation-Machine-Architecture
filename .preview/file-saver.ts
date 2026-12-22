// Preview only: the page cannot download, so the file opens on screen.
export async function saveAs(blob: Blob, name: string) {
  const zip = /\.zip$/i.test(name);
  const text = zip ? 'Este arquivo é um pacote ZIP. Para gerá-lo, use o AMA no computador.' : await blob.text();
  const d = document.createElement('section');
  d.className = 'pv-dlg';
  const h = document.createElement('strong'); h.textContent = name;
  const pre = document.createElement('pre'); pre.textContent = text.slice(0, 200000);
  const row = document.createElement('div');
  const copy = document.createElement('button'); copy.textContent = 'Copiar';
  copy.onclick = () => navigator.clipboard.writeText(text).then(() => { copy.textContent = 'Copiado'; }, () => { copy.textContent = 'Não foi possível copiar'; });
  const close = document.createElement('button'); close.textContent = 'Fechar'; close.onclick = () => d.remove();
  if (!zip) row.append(copy);
  row.append(close); d.append(h, pre, row); document.body.append(d);
}
export default { saveAs };
