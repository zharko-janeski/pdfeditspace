import { saveAs } from 'file-saver';

export function safeSaveAs(blob: Blob, fileName: string) {
  try {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 200);
  } catch (e) {
    console.error('Safe download handler failed, utilizing file-saver fallback:', e);
    saveAs(blob, fileName);
  }
}

