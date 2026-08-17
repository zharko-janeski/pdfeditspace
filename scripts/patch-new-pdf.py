from pathlib import Path

path = Path(r"C:\Users\Admin\OneDrive\Documents\Cursor\PDF-Reader\src\App.tsx")
content = path.read_text(encoding="utf-8")

content = content.replace(
    "  Scissors, Combine, X, Pencil, Bold, Italic, Undo2, Redo2,\n",
    "  Scissors, Combine, X, Pencil, Bold, Italic, Undo2, Redo2, FilePlus,\n"
)

content = content.replace(
    "  const [isDragOver, setIsDragOver] = useState(false);\n",
    "  const [isDragOver, setIsDragOver] = useState(false);\n  const [sessionDirty, setSessionDirty] = useState(false);\n  const [newPdfModal, setNewPdfModal] = useState<'none' | 'save' | 'confirm'>('none');\n"
)

content = content.replace(
    "  const updateModifications = useCallback((newMods: PDFModification[]) => {\n    setModifications(newMods);",
    "  const updateModifications = useCallback((newMods: PDFModification[]) => {\n    if (newMods.length > 0) setSessionDirty(true);\n    setModifications(newMods);"
)

content = content.replace(
    "    setSelectedModId(null);\n    setActiveMainView('pdf');\n  }, []);",
    "    setSelectedModId(null);\n    setActiveMainView('pdf');\n    setSessionDirty(false);\n    setNewPdfModal('none');\n  }, []);"
)

old_handlers = """  const handleMergePdfs = () => mergePdfs(file);

  const handleSplitPdf = () => { if (file) splitPdf(file); };

  const handleRotatePdf = async () => {
    if (!file) return;
    try {
      const result = await rotatePdf(file, pageViewports, modifications);
      setFile(result.file);
      setModifications(result.modifications);
      loadPdf(result.file);
    } catch (error) {
      console.error('Rotate failed:', error);
      alert('Failed to rotate PDF.');
    }
  };"""

new_handlers = """  const handleMergePdfs = () => mergePdfs(file, () => setSessionDirty(true));

  const handleSplitPdf = async () => {
    if (!file) return;
    const ok = await splitPdf(file);
    if (ok) setSessionDirty(true);
  };

  const handleRotatePdf = async () => {
    if (!file) return;
    try {
      const result = await rotatePdf(file, pageViewports, modifications);
      setFile(result.file);
      setModifications(result.modifications);
      setSessionDirty(true);
      loadPdf(result.file);
    } catch (error) {
      console.error('Rotate failed:', error);
      alert('Failed to rotate PDF.');
    }
  };"""

if old_handlers not in content:
    raise SystemExit('handlers block not found')
content = content.replace(old_handlers, new_handlers)

old_export = """  const exportPdf = async () => {
    if (!file) return;
    setIsExporting(true);
    try { await exportEditedPdf(file, modifications, pageViewports); }
    catch (error) {
      console.error('Export critical failure:', error);
      alert(`Download failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally { setIsExporting(false); }
  };"""

new_export = """  const exportPdf = async (): Promise<boolean> => {
    if (!file) return false;
    setIsExporting(true);
    try {
      await exportEditedPdf(file, modifications, pageViewports);
      return true;
    } catch (error) {
      console.error('Export critical failure:', error);
      alert(`Download failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      return false;
    } finally { setIsExporting(false); }
  };

  const hasSessionChanges = sessionDirty || modifications.length > 0;

  const handleNewPdfClick = () => {
    if (!file) {
      resetPdfSession();
      return;
    }
    setNewPdfModal(hasSessionChanges ? 'save' : 'confirm');
  };

  const handleNewPdfDownload = async () => {
    const ok = await exportPdf();
    if (ok) {
      resetPdfSession();
    }
  };

  const handleNewPdfSkip = () => {
    resetPdfSession();
  };

  const handleNewPdfConfirmYes = () => {
    resetPdfSession();
  };

  const dismissNewPdfModal = () => {
    setNewPdfModal('none');
  };"""

if old_export not in content:
    raise SystemExit('export block not found')
content = content.replace(old_export, new_export)

content = content.replace(
    "      setModifications([...modifications, newMod]);\n      setDrawingModId(id);\n      setSelectedModId(id);\n    } else if (tool === 'brush'",
    "      setSessionDirty(true);\n      setModifications([...modifications, newMod]);\n      setDrawingModId(id);\n      setSelectedModId(id);\n    } else if (tool === 'brush'"
)

content = content.replace(
    "      setModifications([...modifications, newMod]);\n      setDrawingModId(id);\n      setSelectedModId(id);\n    } else if (tool === 'image'",
    "      setSessionDirty(true);\n      setModifications([...modifications, newMod]);\n      setDrawingModId(id);\n      setSelectedModId(id);\n    } else if (tool === 'image'"
)

content = content.replace(
    '            <ActionButton \n              icon={<Pencil size={18} />} \n              label="Edit PDF" \n              onClick={resetPdfSession} \n            />',
    '            <ActionButton \n              icon={<FilePlus size={18} />} \n              label="New PDF" \n              onClick={handleNewPdfClick} \n            />'
)

modal_jsx = """
      {/* New PDF confirmation modals */}
      {newPdfModal !== 'none' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[9999] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-sm w-full shadow-2xl border border-gray-100">
            <h3 className="text-xl font-bold text-gray-900 mb-2">Start a new PDF?</h3>
            {newPdfModal === 'save' ? (
              <>
                <p className="text-sm text-gray-500 mb-6 leading-relaxed">
                  You have unsaved changes. Download your current PDF before opening a new file?
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={handleNewPdfDownload}
                    disabled={isExporting}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
                  >
                    {isExporting ? 'Downloading...' : 'Download'}
                  </button>
                  <button
                    onClick={handleNewPdfSkip}
                    className="w-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] py-2.5 rounded-xl text-sm font-medium transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={dismissNewPdfModal}
                    className="w-full text-[#86868B] hover:text-[#1D1D1F] py-2 text-sm font-medium transition-all"
                  >
                    Keep editing
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-500 mb-6 leading-relaxed">
                  Are you sure you want to close this PDF and open a new one?
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={handleNewPdfConfirmYes}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2.5 rounded-xl text-sm font-medium transition-all"
                  >
                    Yes
                  </button>
                  <button
                    onClick={dismissNewPdfModal}
                    className="w-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] py-2.5 rounded-xl text-sm font-medium transition-all"
                  >
                    No
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
"""

content = content.replace(
    "      )}\n      {/* Header */}",
    "      )}" + modal_jsx + "\n      {/* Header */}"
)

path.write_text(content, encoding="utf-8")
print('App.tsx updated')
