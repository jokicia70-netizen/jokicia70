import React, { useState } from "react";
import { SupportingApp } from "../types";

interface SupportingAppsTabProps {
  supportingApps: SupportingApp[];
  selectedApp: SupportingApp | null;
  setSelectedApp: (app: SupportingApp | null) => void;
  uploadSupportingApp: (name: string, htmlContent: string) => Promise<void>;
  deleteSupportingApp: (id: string, name: string) => void;
  showToast: (title: string, message: string) => void;
  showAlert: (title: string, message: string) => void;
}

export default function SupportingAppsTab({
  supportingApps,
  selectedApp,
  setSelectedApp,
  uploadSupportingApp,
  deleteSupportingApp,
  showToast,
  showAlert,
}: SupportingAppsTabProps) {
  // Localized UI and Search queries
  const [appSearchQuery, setAppSearchQuery] = useState("");
  const [newAppName, setNewAppName] = useState("");
  const [newAppHtmlContent, setNewAppHtmlContent] = useState("");
  const [isUploadingApp, setIsUploadingApp] = useState(false);
  const [isAppUploadCollapsed, setIsAppUploadCollapsed] = useState(true);
  const [iframeScale, setIframeScale] = useState<number>(75); // default scaled rendering for smaller viewports

  return (
    <div className="bg-[#131A30] border border-[#7C4DFF]/20 p-5 rounded-2xl shadow-2xl flex flex-col gap-5 animate-fadeIn">
      <div className="border-b border-[#7C4DFF]/15 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <i className="fas fa-cubes text-[#7C4DFF]"></i> Portal Aplikasi & Alat Bantu Operator
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">
            Gunakan alat bantu berbasis web (single-file HTML) mandiri untuk kebutuhan harian tim cetak Anda. Alat tersimpan terpusat di cloud Supabase.
          </p>
        </div>

        {/* Collapsed/Expanded Upload Trigger */}
        <button
          type="button"
          onClick={() => setIsAppUploadCollapsed(!isAppUploadCollapsed)}
          className={`px-4 py-2 border rounded-xl text-xs font-bold font-mono cursor-pointer transition duration-300 flex items-center gap-2 ${
            isAppUploadCollapsed
              ? "bg-[#7C4DFF]/15 border-[#7C4DFF]/30 text-[#7C4DFF] hover:bg-[#7C4DFF]/25"
              : "bg-emerald-500/15 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25"
          }`}
        >
          <i className={`fas ${isAppUploadCollapsed ? "fa-plus-circle" : "fa-times"} text-sm`}></i>
          {isAppUploadCollapsed ? "Unggah Aplikasi Baru" : "Sembunyikan Form Unggah"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* SIDEBAR: DAFTAR & UPLOAD */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Compact Upload Widget Form (Conditioned) */}
          {!isAppUploadCollapsed && (
            <div className="bg-[#070B1A]/90 border border-emerald-500/30 p-4 rounded-2xl flex flex-col gap-3 animate-slideDown">
              <h3 className="text-[11px] uppercase tracking-wider font-extrabold text-emerald-400 flex items-center gap-1.5">
                <i className="fas fa-cloud-arrow-up text-emerald-400 animate-pulse"></i> Unggah Aplikasi Baru (.html)
              </h3>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Nama Aplikasi / Alat</label>
                <input
                  type="text"
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  placeholder="Contoh: PDF ke Image Converter"
                  className="w-full bg-[#131A30] border border-emerald-500/20 rounded-xl px-3 py-2 text-xs focus:border-emerald-400 outline-none text-white font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Pilih Berkas HTML</label>
                <div className="relative border border-dashed border-emerald-500/30 hover:border-emerald-500 rounded-xl p-3 text-center bg-[#131A30]/50 transition duration-200 cursor-pointer group">
                  <input
                    type="file"
                    accept=".html"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        if (!newAppName.trim()) {
                          setNewAppName(file.name.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " "));
                        }
                        const reader = new FileReader();
                        reader.onload = (evt) => {
                          const content = evt.target?.result as string;
                          if (content) {
                            setNewAppHtmlContent(content);
                            showToast("File Loaded!", `${file.name} (${Math.round(content.length / 1024)} KB)`);
                          }
                        };
                        reader.readAsText(file);
                      }
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <i className="fas fa-file-code text-emerald-400/80 text-lg group-hover:scale-115 transition duration-200 mb-1"></i>
                  <p className="text-[10px] font-bold text-slate-300">Hubungkan File .HTML</p>
                  <p className="text-[8.5px] text-slate-500">Berkas HTML tunggal (Self-contained)</p>
                </div>
              </div>

              {newAppHtmlContent && (
                <div className="bg-[#131A30] border border-emerald-500/10 p-2 rounded-lg text-[9px] flex items-center justify-between text-emerald-400 font-mono">
                  <span>✓ {Math.round(newAppHtmlContent.length / 1024)} KB Berkas Siap</span>
                  <button
                    type="button"
                    onClick={() => setNewAppHtmlContent("")}
                    className="text-slate-400 hover:text-white pointer-events-auto text-[10px]"
                  >
                    Batal
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={async () => {
                  if (!newAppName.trim()) {
                    showAlert("Nama Kosong", "Masukkan nama aplikasi pendukung terlebih dahulu.");
                    return;
                  }
                  if (!newAppHtmlContent.trim()) {
                    showAlert("Kode Kosong", "Pilih berkas HTML milik Anda untuk diunggah.");
                    return;
                  }
                  setIsUploadingApp(true);
                  try {
                    await uploadSupportingApp(newAppName.trim(), newAppHtmlContent);
                    setNewAppName("");
                    setNewAppHtmlContent("");
                    setIsAppUploadCollapsed(true); // Close after success
                  } catch (e: any) {
                    showAlert("Unggah Gagal", e.message || "Gagal mengunggah file.");
                  } finally {
                    setIsUploadingApp(false);
                  }
                }}
                disabled={isUploadingApp}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-xs py-2 rounded-xl transition cursor-pointer active:scale-95 flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/10"
              >
                {isUploadingApp ? (
                  <>
                    <i className="fas fa-spinner animate-spin"></i> Mengunggah...
                  </>
                ) : (
                  <>
                    <i className="fas fa-upload"></i> Simpan ke Database
                  </>
                )}
              </button>
            </div>
          )}

          {/* Search Bar */}
          <div className="relative">
            <input
              type="text"
              value={appSearchQuery}
              onChange={(e) => setAppSearchQuery(e.target.value)}
              className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 rounded-xl pl-9 pr-4 py-2.5 text-xs focus:border-[#7C4DFF] outline-none text-white font-mono"
              placeholder="Saring berdasarkan nama..."
            />
            <i className="fas fa-search absolute left-3 top-3.5 text-[#5B8CFF] text-[10px]"></i>
          </div>

          {/* List of Apps */}
          <div className="bg-[#070B1A]/80 border border-[#7C4DFF]/15 rounded-2xl p-3 flex-1 flex flex-col gap-2 overflow-y-auto task-list min-h-[450px]">
            <header className="text-[10px] uppercase tracking-wider font-extrabold text-[#7C4DFF] mb-1 flex items-center justify-between">
              <span>Aplikasi Tersedia ({supportingApps.length})</span>
              <span>Hapus</span>
            </header>

            {supportingApps.filter((app) =>
              app.name.toLowerCase().includes(appSearchQuery.toLowerCase())
            ).length === 0 ? (
              <p className="text-[11px] text-slate-500 text-center py-6 font-medium">
                Tidak ada alat bantu yang cocok.
              </p>
            ) : (
              supportingApps
                .filter((app) => app.name.toLowerCase().includes(appSearchQuery.toLowerCase()))
                .map((app) => {
                  const isSelected = selectedApp?.id === app.id;
                  const sizeKB = Math.round(app.html_content.length / 1024);
                  return (
                    <div
                      key={app.id}
                      className={`p-3 rounded-xl border transition-all duration-300 flex flex-col gap-2.5 ${
                        isSelected
                          ? "bg-[#7C4DFF]/10 border-[#7C4DFF] shadow-lg shadow-black/30"
                          : "bg-[#131A30]/50 border-slate-800 hover:border-[#7C4DFF]/30"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div onClick={() => setSelectedApp(app)} className="flex-1 min-w-0 cursor-pointer">
                          <h4
                            className="text-xs font-black text-white truncate flex items-center gap-1.5"
                            title={app.name}
                          >
                            <i
                              className={`fas ${
                                app.id.startsWith("sample") ? "fa-star text-[#5B8CFF]" : "fa-code text-emerald-400"
                              } text-[10px]`}
                            ></i>
                            {app.name}
                          </h4>
                          <p className="text-[9px] text-[#94A3B8] mt-0.5 font-mono">
                            Ukuran: {sizeKB} KB |{" "}
                            {new Date(app.created_at).toLocaleDateString("id", {
                              day: "2-digit",
                              month: "short",
                            })}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => deleteSupportingApp(app.id, app.name)}
                          className="text-[#94A3B8] hover:text-rose-500 hover:bg-rose-500/10 p-1.5 rounded-lg transition-colors cursor-pointer text-[9.5px]"
                          title="Hapus aplikasi"
                        >
                          <i className="fas fa-trash-can"></i>
                        </button>
                      </div>

                      {/* Double actions launcher buttons */}
                      <div className="grid grid-cols-2 gap-2 mt-0.5">
                        {/* Open inside app frame */}
                        <button
                          type="button"
                          onClick={() => setSelectedApp(app)}
                          className={`text-[10px] font-bold py-1 px-1.5 rounded-lg border cursor-pointer transition active:scale-95 flex items-center justify-center gap-1 ${
                            isSelected
                              ? "bg-[#7C4DFF] border-[#7C4DFF] text-white"
                              : "bg-[#070B1A] border-[#7C4DFF]/20 text-[#7C4DFF] hover:bg-[#7C4DFF]/10"
                          }`}
                          title="Buka aplikasi langsung di frame samping"
                        >
                          <i className="fas fa-desktop text-[9px]"></i> Preview Frame
                        </button>

                        {/* Open directly in a new dedicated unrestricted tab */}
                        <button
                          type="button"
                          onClick={() => {
                            const win = window.open();
                            if (win) {
                              win.document.open();
                              win.document.write(app.html_content);
                              win.document.close();
                              showToast(
                                "Aplikasi Diluncurkan!",
                                `Alat bantu "${app.name}" siap digunakan full-screen di tab baru.`
                              );
                            } else {
                              showAlert(
                                "Popup Terblokir",
                                "Harap aktifkan / izinkan izin popup untuk meluncurkan aplikasi luar."
                              );
                            }
                          }}
                          className="bg-[#5B8CFF]/15 hover:bg-[#5B8CFF] hover:text-white border border-[#5B8CFF]/20 text-[#5B8CFF] text-[10px] font-extrabold py-1 px-1.5 rounded-lg transition active:scale-95 flex items-center justify-center gap-1 cursor-pointer"
                          title="Buka aplikasi full screen di tab browser terpisah (unrestricted JS)"
                        >
                          <i className="fas fa-external-link-alt text-[9px]"></i> Buka Tab Baru ↗
                        </button>
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </div>

        {/* WORKSPACE PREVIEW FRAME */}
        <div className="lg:col-span-8 flex flex-col">
          {!selectedApp ? (
            <div className="flex-1 min-h-[500px] border border-dashed border-[#7C4DFF]/25 bg-[#070B1A]/40 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
              <div className="w-16 h-16 rounded-full bg-[#7C4DFF]/10 border border-[#7C4DFF]/20 flex items-center justify-center text-[#7C4DFF] text-2xl mb-4 shadow-xl">
                <i className="fas fa-cubes animate-pulse"></i>
              </div>
              <h3 className="text-white text-sm font-bold animate-fadeIn">Pilih Aplikasi Pendukung</h3>
              <p className="text-xs text-[#94A3B8] max-w-sm mt-1.5 leading-relaxed">
                Klik preview di sebelah kiri untuk membukanya di sebelah kanan, atau jalankan langsung dalam{" "}
                <strong>Tab Baru ↗</strong> untuk tampilan full screen tanpa batasan sandbox!
              </p>
              <div className="grid grid-cols-2 gap-4 max-w-sm w-full mt-6 text-left text-slate-300">
                <div className="p-3 bg-[#131A30]/50 border border-slate-800 rounded-xl">
                  <h4 className="text-[11px] font-bold text-[#5B8CFF] mb-0.5">↗ Full Screen Bebas</h4>
                  <p className="text-[9.5px] text-slate-400">
                    Gunakan opsi "Buka Tab Baru ↗" untuk menggunakan konverter & kalkulator dengan resolusi
                    100%.
                  </p>
                </div>
                <div className="p-3 bg-[#131A30]/50 border border-slate-800 rounded-xl">
                  <h4 className="text-[11px] font-bold text-[#7C4DFF] mb-0.5">📂 Sinkron Awan</h4>
                  <p className="text-[9.5px] text-slate-400">
                    Setiap operator yang masuk akan otomatis tersinkron data aplikasinya dari Supabase.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 flex-1 h-full animate-fadeIn">
              {/* Workspace Controls */}
              <div className="flex items-center justify-between bg-[#070B1A]/80 border border-[#7C4DFF]/15 p-3 rounded-2xl">
                <div>
                  <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                    <i className="fas fa-terminal text-[#7C4DFF]"></i> Run: {selectedApp.name}
                  </h4>
                  <p className="text-[9px] text-[#94A3B8] font-mono mt-0.5 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping inline-block"></span>
                    Safe sandbox rendering viewport
                  </p>
                </div>

                <div className="flex items-center gap-2 text-[10px] flex-wrap justify-end">
                  {/* Scale / Zoom control button group */}
                  <div className="flex items-center gap-1 bg-[#131A30] border border-[#7C4DFF]/20 px-2 py-1 rounded-xl">
                    <span className="text-[9px] font-bold text-slate-400 mr-1 flex items-center gap-1">
                      <i className="fas fa-magnifying-glass-plus text-[#7C4DFF]"></i> Skala Fit:
                    </span>
                    {[100, 85, 75, 60, 50].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setIframeScale(sz)}
                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-black font-mono transition-all cursor-pointer ${
                          iframeScale === sz
                            ? "bg-[#7C4DFF] text-white shadow shadow-black/40"
                            : "text-slate-400 hover:text-white hover:bg-[#7C4DFF]/10"
                        }`}
                      >
                        {sz}%
                      </button>
                    ))}
                  </div>

                  {/* Open in dynamic tab */}
                  <button
                    type="button"
                    onClick={() => {
                      const win = window.open();
                      if (win) {
                        win.document.open();
                        win.document.write(selectedApp.html_content);
                        win.document.close();
                        showToast(
                          "Aplikasi Diluncurkan!",
                          `Alat bantu "${selectedApp.name}" siap digunakan full-screen di tab baru.`
                        );
                      } else {
                        showAlert(
                          "Popup Terblokir",
                          "Harap aktifkan / izinkan izin popup untuk meluncurkan aplikasi luar."
                        );
                      }
                    }}
                    className="bg-[#5B8CFF]/10 hover:bg-[#5B8CFF]/20 text-[#5B8CFF] border border-[#5B8CFF]/25 font-extrabold px-3 py-1.5 rounded-lg transition active:scale-95 flex items-center gap-1 cursor-pointer"
                  >
                    <i className="fas fa-external-link-alt block"></i> Buka Tab Baru ↗
                  </button>

                  {/* Download copy button */}
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([selectedApp.html_content], { type: "text/html" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${selectedApp.name.toLowerCase().replace(/\s+/g, "_")}.html`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      showToast("File Didownload", `Berkas HTML "${selectedApp.name}" berhasil diunduh.`);
                    }}
                    className="bg-emerald-500/10 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/20 font-extrabold px-3 py-1.5 rounded-lg transition active:scale-95 flex items-center gap-1 cursor-pointer"
                  >
                    <i className="fas fa-file-arrow-down"></i> Unduh .HTML
                  </button>

                  {/* Reset frame button */}
                  <button
                    type="button"
                    onClick={() => {
                      const current = selectedApp;
                      setSelectedApp(null);
                      setTimeout(() => setSelectedApp(current), 50);
                      showToast("Frame Direload", "Menghidupkan ulang sandbox environment aplikasi.");
                    }}
                    className="bg-[#7C4DFF]/10 hover:bg-[#7C4DFF]/25 text-[#7C4DFF] border border-[#7C4DFF]/20 font-extrabold px-3 py-1.5 rounded-lg transition active:scale-95 flex items-center gap-1 cursor-pointer"
                  >
                    <i className="fas fa-rotate"></i> Reload
                  </button>
                </div>
              </div>

              {/* App Execution Frame Container */}
              <div className="rounded-2xl border border-[#7C4DFF]/20 overflow-hidden bg-white shadow-2xl relative h-[600px] w-full">
                <iframe
                  key={selectedApp.id}
                  srcDoc={selectedApp.html_content}
                  style={{
                    width: `${100 * (100 / iframeScale)}%`,
                    height: `${100 * (100 / iframeScale)}%`,
                    transform: `scale(${iframeScale / 100})`,
                    transformOrigin: "top left",
                  }}
                  className="border-none absolute top-0 left-0"
                  sandbox="allow-scripts allow-downloads allow-modals allow-popups"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
