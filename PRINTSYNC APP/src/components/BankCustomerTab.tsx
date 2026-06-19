import React, { useState } from "react";
import { Customer, CustomerDesignItem } from "../types";
import SafeThumbnail from "./SafeThumbnail";

const isPdfUrl = (url?: string, fileName?: string, file?: File | null): boolean => {
  if (file && (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"))) {
    return true;
  }
  if (fileName && fileName.toLowerCase().endsWith(".pdf")) {
    return true;
  }
  if (url) {
    const clean = url.split("?")[0].toLowerCase();
    if (clean.endsWith(".pdf") || url.startsWith("blob:") || url.startsWith("data:application/pdf")) {
      return true;
    }
  }
  return false;
};

interface BankCustomerTabProps {
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  selectedCustomerIdForView: string | null;
  setSelectedCustomerIdForView: (id: string | null) => void;
  syncSingleCustomerToSupabase: (cust: Customer) => Promise<void>;
  deleteCustomerFromSupabase: (id: string) => Promise<void>;
  uploadFileWithRetry: (
    file: File,
    folder: string,
    filename: string
  ) => Promise<{ url: string; success: boolean; filename: string }>;
  showAlert: (title: string, message: string) => void;
  showToast: (title: string, message: string) => void;
  setConfirmation: (c: any) => void;
  setZoomedImageSrc: (src: string | null) => void;
  handleAutoloadCustomerItem: (savedItem: any) => void;
  setCustomerSelection: (id: string) => void;
  setActiveTab: (tab: string) => void;
  setPasswordPrompt?: (p: any) => void;
}

export default function BankCustomerTab({
  customers,
  setCustomers,
  selectedCustomerIdForView,
  setSelectedCustomerIdForView,
  syncSingleCustomerToSupabase,
  deleteCustomerFromSupabase,
  uploadFileWithRetry,
  showAlert,
  showToast,
  setConfirmation,
  setZoomedImageSrc,
  handleAutoloadCustomerItem,
  setCustomerSelection,
  setActiveTab,
  setPasswordPrompt,
}: BankCustomerTabProps) {
  // Encapsulated filter, view, and creation states
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [isAddingNewCustDirectly, setIsAddingNewCustDirectly] = useState(false);
  const [newCustFormName, setNewCustFormName] = useState("");

  // States for manual design adding directly within Bank Kastemer view
  const [directAddType, setDirectAddType] = useState<"Digital A3+" | "Outdoor">("Digital A3+");
  const [directAddBahan, setDirectAddBahan] = useState("");
  const [directAddQty, setDirectAddQty] = useState(1);
  const [directAddWidth, setDirectAddWidth] = useState(50);
  const [directAddHeight, setDirectAddHeight] = useState(50);
  const [directAddPola, setDirectAddPola] = useState("Bulat");
  const [directAddNotes, setDirectAddNotes] = useState("");
  const [directAddFile, setDirectAddFile] = useState<File | null>(null);
  const [directAddPreview, setDirectAddPreview] = useState("");
  const [directAddIsLayoutKertas, setDirectAddIsLayoutKertas] = useState(false);
  const [directAddIsTwoSided, setDirectAddIsTwoSided] = useState(false);
  const [directAddPaperPreset, setDirectAddPaperPreset] = useState("custom");
  const [isUploadingDirectItem, setIsUploadingDirectItem] = useState(false);

  // Core Actions
  const handleAddNewCustomerDirectly = async () => {
    if (!newCustFormName.trim()) {
      showAlert("Validasi Gagal", "Nama customer wajib diisi.");
      return;
    }
    const newCust: Customer = {
      id: "cust-" + Math.random().toString().substring(2, 11),
      name: newCustFormName.trim(),
      created_at: new Date().toISOString(),
      items: [],
    };
    const list = [...customers, newCust].sort((a,b) => a.name.localeCompare(b.name));
    setCustomers(list);
    localStorage.setItem("BANK_KASTEMER", JSON.stringify(list));
    setNewCustFormName("");
    setIsAddingNewCustDirectly(false);
    setSelectedCustomerIdForView(newCust.id);
    await syncSingleCustomerToSupabase(newCust);
    showToast("Berhasil Tambah!", `Kastemer '${newCust.name}' didaftarkan.`);
  };

  const handleDeleteCustomer = (id: string, name: string) => {
    if (setPasswordPrompt) {
      setPasswordPrompt({
        message: `Tindakan ini akan menghapus akun "${name}" beserta seluruh galeri template desainnya secara permanen. Harap masukkan kata sandi konfirmasi:`,
        requiredPassword: "hapusdata",
        onValid: async () => {
          const filter = customers.filter((c) => c.id !== id);
          setCustomers(filter);
          localStorage.setItem("BANK_KASTEMER", JSON.stringify(filter));
          if (selectedCustomerIdForView === id) {
            setSelectedCustomerIdForView(null);
          }
          await deleteCustomerFromSupabase(id);
          showToast("Hapus Customer Berhasil", `Customer "${name}" dan template datanya berhasil dihapus.`);
        }
      });
    } else {
      setConfirmation({
        title: "Hapus Kastemer?",
        message: `Tindakan ini akan menghapus akun "${name}" beserta seluruh galeri template desainnya secara permanen.`,
        onConfirm: async () => {
          const filter = customers.filter((c) => c.id !== id);
          setCustomers(filter);
          localStorage.setItem("BANK_KASTEMER", JSON.stringify(filter));
          if (selectedCustomerIdForView === id) {
            setSelectedCustomerIdForView(null);
          }
          await deleteCustomerFromSupabase(id);
          showToast("Hapus Customer Berhasil", `Customer "${name}" dan template datanya berhasil dihapus.`);
        },
      });
    }
  };

  const handleDeleteCustomerDesign = async (custId: string, designItemId: string) => {
    setConfirmation({
      title: "Hapus Template Desain?",
      message: "Apakah Anda yakin ingin menghapus file template desain ini dari bank customer?",
      onConfirm: async () => {
        let updatedCust: Customer | null = null;
        const updated = customers.map((c) => {
          if (c.id === custId) {
            updatedCust = {
              ...c,
              items: c.items.filter((it) => it.id !== designItemId),
            };
            return updatedCust;
          }
          return c;
        });
        setCustomers(updated);
        localStorage.setItem("BANK_KASTEMER", JSON.stringify(updated));
        if (updatedCust) {
          await syncSingleCustomerToSupabase(updatedCust);
        }
        showToast("Berhasil Dihapus", "Template stiker pesanan berhasil dihapus.");
      },
    });
  };

  const handleDirectAddDesignItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerIdForView) return;
    if (!directAddFile) {
      showAlert("Validasi Gagal", "Harap pilih/drop file desain terlebih dahulu.");
      return;
    }
    if (!directAddBahan.trim()) {
      showAlert("Validasi Gagal", "Keterangan/nama bahan wajib diisi.");
      return;
    }

    setIsUploadingDirectItem(true);
    try {
      const labelB = directAddBahan.trim();
      const unit = directAddType === "Digital A3+" ? "LBR" : "PCS";
      const dimension =
        directAddType === "Digital A3+"
          ? `${directAddWidth / 10}x${directAddHeight / 10}CM`
          : `${directAddWidth}x${directAddHeight}CM`;
      const cleanDesignName = directAddFile.name.split(".")[0].replace(/[^a-zA-Z0-9_-]/g, "_");
      const ext = directAddFile.name.split(".").pop() || "png";
      const finalFilename = `BANK_${labelB}_@${directAddQty}${unit}_${dimension}_${cleanDesignName}.${ext}`.toUpperCase();

      const uploadData = await uploadFileWithRetry(directAddFile, "designs", finalFilename);

      const newDesign: CustomerDesignItem = {
        id: "cdi-" + Math.random().toString().substring(2, 10),
        type: directAddType,
        bahan: labelB,
        qty: directAddQty,
        width: directAddWidth,
        height: directAddHeight,
        polaPotong: directAddType === "Digital A3+" ? directAddPola : "",
        notes: directAddNotes,
        fileURL: uploadData.url,
        fileName: finalFilename,
        isLayoutKertas: directAddType === "Digital A3+" ? directAddIsLayoutKertas : false,
        isTwoSided: (directAddType === "Digital A3+" && directAddIsLayoutKertas) ? directAddIsTwoSided : false,
        paperPreset: (directAddType === "Digital A3+" && directAddIsLayoutKertas) ? directAddPaperPreset : "custom",
      };

      let targetCustUpdated: Customer | null = null;
      const updatedCustomers = customers.map((c) => {
        if (c.id === selectedCustomerIdForView) {
          targetCustUpdated = {
            ...c,
            items: [...c.items, newDesign],
          };
          return targetCustUpdated;
        }
        return c;
      });

      setCustomers(updatedCustomers);
      localStorage.setItem("BANK_KASTEMER", JSON.stringify(updatedCustomers));

      if (targetCustUpdated) {
        await syncSingleCustomerToSupabase(targetCustUpdated);
      }

      // Reset direct add state
      setDirectAddBahan("");
      setDirectAddQty(1);
      setDirectAddNotes("");
      setDirectAddFile(null);
      setDirectAddPreview("");
      setDirectAddIsLayoutKertas(false);
      setDirectAddIsTwoSided(false);
      setDirectAddPaperPreset("custom");

      showToast("File Ditambahkan!", "Template file desain berhasil ditambahkan.");
    } catch (err: any) {
      showAlert("Upload Gagal", err.message || "Gagal menyimpan file ke bank.");
    } finally {
      setIsUploadingDirectItem(false);
    }
  };

  const selectedCust = customers.find((c) => c.id === selectedCustomerIdForView);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
      {/* Left Panel: Customer Registry */}
      <div className="lg:col-span-4 bg-[#131A30] border border-[#7C4DFF]/20 rounded-2xl p-5 shadow-2xl flex flex-col gap-4">
        <div className="border-b border-[#7C4DFF]/15 pb-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-white text-base flex items-center gap-2">
              <i className="fas fa-users text-[#7C4DFF]"></i> Bank Kastemer
            </h3>
            <button
              onClick={() => setIsAddingNewCustDirectly(!isAddingNewCustDirectly)}
              className="text-[10px] font-bold bg-[#7C4DFF]/15 hover:bg-[#7C4DFF]/30 border border-[#7C4DFF]/30 text-[#7C4DFF] px-2.5 py-1 rounded-lg transition active:scale-95 cursor-pointer"
            >
              <i className="fas fa-plus mr-1"></i> Registrasi
            </button>
          </div>
          <p className="text-[10px] text-[#94A3B8]/75 mt-1 leading-relaxed">
            Daftar pelanggan terdaftar yang memiliki template desain untuk re-order cepat.
          </p>
        </div>

        {/* Add Customer Directly form overlay */}
        {isAddingNewCustDirectly && (
          <div className="bg-[#070B1A] border border-[#7C4DFF]/30 rounded-xl p-3 animate-fadeIn space-y-2.5">
            <span className="text-[10px] font-bold text-[#5B8CFF] block">Daftar Kastemer Baru</span>
            <input
              type="text"
              value={newCustFormName}
              onChange={(e) => setNewCustFormName(e.target.value)}
              className="w-full bg-[#131A30] border border-[#7C4DFF]/20 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#7C4DFF] font-semibold"
              placeholder="Contoh: Toko Mitra Utama"
            />
            <div className="flex justify-end gap-1.5 text-[10px]">
              <button
                type="button"
                onClick={() => {
                  setIsAddingNewCustDirectly(false);
                  setNewCustFormName("");
                }}
                className="px-2.5 py-1 text-slate-400 hover:text-white transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleAddNewCustomerDirectly}
                className="px-2.5 py-1 bg-[#7C4DFF] hover:bg-[#5b25df] font-bold text-white rounded transition cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        )}

        {/* Search Customer Input */}
        <div className="relative">
          <input
            type="text"
            value={customerSearchQuery}
            onChange={(e) => setCustomerSearchQuery(e.target.value)}
            className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 rounded-xl pl-9 pr-4 py-2 text-xs focus:border-[#7C4DFF] outline-none text-white font-semibold transition"
            placeholder="Cari nama kastemer..."
          />
          <i className="fas fa-search absolute left-3 top-3 text-[#94A3B8]/60 text-[10px]"></i>
        </div>

        {/* Customer List */}
        <div className="flex-1 space-y-2 overflow-y-auto max-h-[500px] pr-1 custom-scrollbar">
          {customers.filter((c) => c.name.toLowerCase().includes(customerSearchQuery.toLowerCase())).length ===
          0 ? (
            <p className="text-[11px] text-[#94A3B8]/60 italic text-center py-10 font-medium">
              Kastemer tidak ditemukan.
            </p>
          ) : (
            customers
              .filter((c) => c.name.toLowerCase().includes(customerSearchQuery.toLowerCase()))
              .map((cust) => {
                const isActive = selectedCustomerIdForView === cust.id;
                return (
                  <div
                    key={cust.id}
                    className={`flex items-center justify-between p-3 rounded-xl border transition-all duration-300 ${
                      isActive
                        ? "bg-[#7C4DFF]/15 border-[#7C4DFF]/50 shadow-inner"
                        : "bg-[#070B1A]/40 border-[#7C4DFF]/10 hover:border-[#7C4DFF]/30 hover:bg-[#070B1A]/85"
                    }`}
                  >
                    <div
                      onClick={() => {
                        setSelectedCustomerIdForView(cust.id);
                        // Reset manual add states
                        setDirectAddBahan("");
                        setDirectAddFile(null);
                        setDirectAddPreview("");
                      }}
                      className="flex-1 cursor-pointer text-left"
                    >
                      <h4 className="text-xs font-extrabold text-white group-hover:text-[#7C4DFF] transition-colors line-clamp-1">
                        {cust.name}
                      </h4>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[9px] text-[#5B8CFF] font-bold bg-[#5B8CFF]/10 px-1.5 py-0.5 rounded-md border border-[#5B8CFF]/15">
                          📁 {cust.items.length} Desain
                        </span>
                        <span className="text-[8px] text-[#94A3B8]/50">
                          Sejak:{" "}
                          {new Date(cust.created_at).toLocaleDateString("id", {
                            day: "numeric",
                            month: "short",
                            year: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteCustomer(cust.id, cust.name)}
                      className="p-1 px-2 text-[#FF5B5B]/65 hover:text-[#FF3B3B] hover:bg-[#FF3B3B]/10 rounded-lg transition active:scale-95 cursor-pointer"
                      title="Hapus Customer"
                    >
                      <i className="fas fa-trash-can text-[11px]"></i>
                    </button>
                  </div>
                );
              })
          )}
        </div>
      </div>

      {/* Right Panel: Selected Customer's Design File Repository */}
      <div className="lg:col-span-8 flex flex-col gap-6">
        {!selectedCust ? (
          <div className="bg-[#131A30] border border-[#7C4DFF]/20 rounded-2xl p-10 py-24 text-center shadow-2xl flex flex-col justify-center items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-[#7C4DFF]/10 border border-[#7C4DFF]/25 text-[#7C4DFF] flex items-center justify-center text-2xl shadow-xl shadow-[#7C4DFF]/5">
              <i className="fas fa-folder-open"></i>
            </div>
            <h3 className="font-extrabold text-white text-base">Repositori Belum Dipilih</h3>
            <p className="text-xs text-[#94A3B8]/60 max-w-sm leading-normal">
              Silahkan pilih salah satu akun kastemer langganan di samping untuk mengelola template file cetak,
              atau mendaftarkan pelanggan baru.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header Details */}
            <div className="bg-[#131A30] border border-[#7C4DFF]/20 rounded-2xl p-5 shadow-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-white">{selectedCust.name}</h2>
                  <span className="text-[9px] uppercase font-bold tracking-wider text-[#7C4DFF] bg-[#7C4DFF]/15 px-2 py-0.5 rounded border border-[#7C4DFF]/25">
                    ID: {selectedCust.id.replace("cust-", "")}
                  </span>
                </div>
                <p className="text-xs text-[#94A3B8] mt-1 leading-normal">
                  Dibuat pada:{" "}
                  <strong className="text-slate-300">
                    {new Date(selectedCust.created_at).toLocaleDateString("id", { dateStyle: "long" })}
                  </strong>
                  . Total file template terdaftar: <strong className="text-white">{selectedCust.items.length} file</strong>.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmation({
                      title: "Ubah Nama Kastemer",
                      message: `Masukkan nama baru untuk menggantikan "${selectedCust.name}".`,
                      onConfirm: async () => {
                        const newName = prompt("Ubah Nama Kastemer:", selectedCust.name);
                        if (newName && newName.trim()) {
                          const list = customers.map((c) => {
                            if (c.id === selectedCust.id) {
                              const updatedCust = { ...c, name: newName.trim() };
                              syncSingleCustomerToSupabase(updatedCust);
                              return updatedCust;
                            }
                            return c;
                          });
                          setCustomers(list);
                          localStorage.setItem("BANK_KASTEMER", JSON.stringify(list));
                          showToast("Nama Diupdate!", `Kastemer diubah menjadi "${newName.trim()}".`);
                        }
                      },
                    });
                  }}
                  className="bg-[#131A30]/60 hover:bg-[#7C4DFF]/15 p-2 px-3.5 border border-[#7C4DFF]/20 hover:border-[#7C4DFF]/50 text-xs font-bold text-slate-300 hover:text-white rounded-xl transition active:scale-95 cursor-pointer flex items-center gap-2"
                >
                  <i className="fas fa-edit text-[#5B8CFF]"></i> Edit Nama
                </button>
              </div>
            </div>

            {/* Section grid layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Direct Upload New Design form container */}
              <form
                onSubmit={handleDirectAddDesignItem}
                className="bg-[#131A30] border border-[#7C4DFF]/20 rounded-2xl p-5 shadow-2xl flex flex-col gap-4"
              >
                <h3 className="font-extrabold text-white text-sm border-b border-[#7C4DFF]/15 pb-2 flex items-center gap-2">
                  <i className="fas fa-arrow-up-from-bracket text-[#5B8CFF]"></i> Unggah Template Baru
                </h3>

                <div className="grid grid-cols-2 gap-3.5">
                  <div className="col-span-2">
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-1">Nama Bahan Cetak</label>
                    <input
                      type="text"
                      value={directAddBahan}
                      onChange={(e) => setDirectAddBahan(e.target.value)}
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-xl px-3 py-2 text-xs text-white font-semibold outline-none focus:border-[#7C4DFF]"
                      placeholder="Contoh: Kromo Glossy, Vinyl Matte"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-0.5">Jenis Mesin</label>
                    <select
                      value={directAddType}
                      onChange={(e) => {
                        const val = e.target.value as "Digital A3+" | "Outdoor";
                        setDirectAddType(val);
                        if (val === "Digital A3+") {
                          setDirectAddPola("Bulat");
                          setDirectAddWidth(50);
                          setDirectAddHeight(50);
                        } else {
                          setDirectAddPola("");
                          setDirectAddWidth(300);
                          setDirectAddHeight(100);
                        }
                      }}
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-xl px-2 py-2 text-xs outline-none text-slate-300 focus:border-[#7C4DFF]"
                    >
                      <option value="Digital A3+">Digital A3+ (Lembar)</option>
                      <option value="Outdoor">Outdoor (Spanduk)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-0.5">Qty Defit (Repeat)</label>
                    <input
                      type="number"
                      min={1}
                      value={directAddQty}
                      onChange={(e) => setDirectAddQty(Number(e.target.value))}
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-[#7C4DFF] font-semibold"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-0.5">
                      Lebar ({directAddType === "Digital A3+" ? "mm" : "cm"})
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={directAddWidth}
                      onChange={(e) => setDirectAddWidth(Number(e.target.value))}
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-[#7C4DFF] font-semibold"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-0.5">
                      Tinggi ({directAddType === "Digital A3+" ? "mm" : "cm"})
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={directAddHeight}
                      onChange={(e) => setDirectAddHeight(Number(e.target.value))}
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-[#7C4DFF] font-semibold"
                    />
                  </div>

                  {directAddType === "Digital A3+" && (
                    <>
                      <div className="col-span-2">
                        <label className="text-[10px] text-[#94A3B8] font-bold block mb-1">Pola Potong</label>
                        <select
                          value={directAddPola}
                          onChange={(e) => setDirectAddPola(e.target.value)}
                          className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-xl px-2 py-2 text-xs outline-none text-slate-300 focus:border-[#7C4DFF]"
                        >
                          <option value="Kotak">Kotak / Persegi</option>
                          <option value="Bulat">Bulat / Lingkaran</option>
                          <option value="Oval">Oval / Elips</option>
                          <option value="Custom">Pola Custom Bebas (Sesuai File Layout)</option>
                        </select>
                      </div>

                      <div className="col-span-2 space-y-3">
                        <div className="space-y-1 bg-[#070B1A]/40 p-2.5 rounded-xl border border-[#7C4DFF]/15">
                          <label className="text-[10px] text-[#94A3B8] block font-bold mb-1">Kategori Cetakan (Sifat Layout)</label>
                          <div className="grid grid-cols-2 gap-1 bg-[#131A30] p-0.5 rounded-lg border border-[#7C4DFF]/15 text-[10px]">
                            <button
                              type="button"
                              onClick={() => {
                                setDirectAddIsLayoutKertas(false);
                              }}
                              className={`py-1 rounded-md font-bold text-center transition cursor-pointer ${
                                !directAddIsLayoutKertas
                                  ? "bg-[#7C4DFF] text-white shadow-md shadow-[#7C4DFF]/15"
                                  : "text-[#94A3B8] hover:text-white"
                              }`}
                            >
                              Stiker (Sensor)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDirectAddIsLayoutKertas(true);
                              }}
                              className={`py-1 rounded-md font-bold text-center transition cursor-pointer ${
                                directAddIsLayoutKertas
                                  ? "bg-[#7C4DFF] text-white shadow-md shadow-[#7C4DFF]/15"
                                  : "text-[#94A3B8] hover:text-white"
                              }`}
                            >
                              Kertas (Tanpa Sensor)
                            </button>
                          </div>
                        </div>

                        {directAddIsLayoutKertas && (
                          <div className="grid grid-cols-2 gap-2 p-2.5 bg-[#0E1325]/50 border border-[#7C4DFF]/10 rounded-xl">
                            <div>
                              <label className="text-[10px] text-[#94A3B8] block font-bold mb-1">Sisi Cetak</label>
                              <select
                                value={directAddIsTwoSided ? "2" : "1"}
                                onChange={(e) => {
                                  setDirectAddIsTwoSided(e.target.value === "2");
                                }}
                                className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-[11px] py-1.5 px-2 rounded-lg outline-none text-[#94A3B8] focus:border-[#7C4DFF]"
                              >
                                <option value="1">1 Sisi</option>
                                <option value="2">2 Sisi (Bolak-Balik)</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] text-[#94A3B8] block font-bold mb-1">Preset Ukuran Kertas</label>
                              <select
                                value={directAddPaperPreset}
                                onChange={(e) => {
                                  setDirectAddPaperPreset(e.target.value);
                                }}
                                className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-[11px] py-1.5 px-2 rounded-lg outline-none text-[#94A3B8] focus:border-[#7C4DFF]"
                              >
                                <option value="custom">Kustom (Sesuai Mm)</option>
                                <option value="A4">Standard A4 (210x297 mm)</option>
                                <option value="A5">Standard A5 (148x210 mm)</option>
                                <option value="A6">Standard A6 (105x148 mm)</option>
                                <option value="A3">Standard A3 (297x420 mm)</option>
                              </select>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  <div className="col-span-2">
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-0.5">Catatan Pendukung</label>
                    <textarea
                      value={directAddNotes}
                      onChange={(e) => setDirectAddNotes(e.target.value)}
                      rows={2}
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#7C4DFF]"
                      placeholder="Keterangan rincian khusus jika ada..."
                    />
                  </div>
                </div>

                {/* Interactive Drag & Drop File Slot */}
                <div className="space-y-1">
                  <label className="text-[10px] text-[#94A3B8] font-bold block mb-0.5">
                    File Desain Cetak (Template)
                  </label>
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files[0];
                      if (f) {
                        setDirectAddFile(f);
                        if (f.type.startsWith("image/") || f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
                          setDirectAddPreview(URL.createObjectURL(f));
                        } else {
                          setDirectAddPreview(
                            `https://placehold.co/48x48/1e293b/94a3b8?text=${f.name
                              .split(".")
                              .pop()
                              ?.toUpperCase()}`
                          );
                        }
                      }
                    }}
                    className="bg-[#070B1A] border-2 border-dashed border-[#7C4DFF]/25 hover:border-[#7C4DFF]/60 rounded-xl p-4 text-center cursor-pointer relative transition duration-300 group shadow-inner"
                    onClick={() => {
                      const el = document.getElementById("direct-file-uploader");
                      if (el) el.click();
                    }}
                  >
                    <input
                      id="direct-file-uploader"
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setDirectAddFile(f);
                          if (f.type.startsWith("image/") || f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
                            setDirectAddPreview(URL.createObjectURL(f));
                          } else {
                            setDirectAddPreview(
                              `https://placehold.co/48x48/1e293b/94a3b8?text=${f.name
                                .split(".")
                                .pop()
                                ?.toUpperCase()}`
                            );
                          }
                        }
                      }}
                    />
                    {directAddPreview ? (
                      <div className="flex items-center gap-3 text-left">
                        <SafeThumbnail
                          src={directAddPreview}
                          fileName={directAddFile?.name}
                          file={directAddFile}
                          className="w-12 h-12 rounded bg-[#131A30] border border-[#7C4DFF]/20 flex-shrink-0"
                          imgClassName="w-full h-full object-cover rounded"
                          fallbackText="PREVIEW"
                          alt="Direct Add Preview"
                        />
                        <div className="overflow-hidden">
                          <p className="text-[11px] font-bold text-white truncate max-w-[160px] leading-tight font-mono">
                            {directAddFile?.name}
                          </p>
                          <p className="text-[9px] text-[#94A3B8] mt-0.5 leading-none">
                            {((directAddFile?.size || 0) / (1024 * 1024)).toFixed(2)} MB
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5 py-1">
                        <i className="fas fa-cloud-arrow-up text-[#7C4DFF] text-xl group-hover:scale-115 transition duration-300"></i>
                        <p className="text-[10px] font-semibold text-slate-300">
                          Tarik berkas stiker kemari atau klik
                        </p>
                        <p className="text-[8.5px] text-[#94A3B8]/60">JPEG, PNG, PDF, CDR s/d 100MB</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isUploadingDirectItem}
                  className="w-full bg-[#7C4DFF] hover:bg-[#5b25df] disabled:bg-[#131A30]/60 p-2.5 rounded-xl font-bold text-white text-xs shadow-lg shadow-[#7C4DFF]/15 transition duration-300 cursor-pointer active:scale-95 flex items-center justify-center gap-2"
                >
                  {isUploadingDirectItem ? (
                    <>
                      <i className="fas fa-spinner animate-spin"></i> Menghubungkan Cloud...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-cloud-check"></i> Simpan Desain ke Bank
                    </>
                  )}
                </button>
              </form>

              {/* Collection layout list container */}
              <div className="bg-[#131A30] border border-[#7C4DFF]/20 rounded-2xl p-5 shadow-2xl flex flex-col gap-4">
                <h3 className="font-extrabold text-white text-sm border-b border-[#7C4DFF]/15 pb-2 flex items-center gap-2">
                  <i className="fas fa-images text-[#7C4DFF]"></i> Galeri Desain Tersimpan ({selectedCust.items.length})
                </h3>

                <div className="space-y-3.5 overflow-y-auto max-h-[460px] pr-1.5 custom-scrollbar flex-1">
                  {selectedCust.items.length === 0 ? (
                    <div className="text-center py-24">
                      <p className="text-[#94A3B8]/50 italic text-[11px] font-semibold">
                        Belum memiliki berkas stiker tersimpan.
                      </p>
                      <p className="text-[9.5px] text-[#94A3B8]/40 max-w-xs mx-auto mt-1">
                        Gunakan form di samping untuk mengunggah template order ke bank pelanggan ini.
                      </p>
                    </div>
                  ) : (
                    selectedCust.items.map((item) => (
                      <div
                        key={item.id}
                        className="bg-[#070B1A]/80 border border-[#7C4DFF]/15 hover:border-[#7C4DFF]/40 p-3 rounded-2xl flex gap-3.5 relative group hover:bg-[#070B1A] transition duration-300"
                      >
                        {/* Thumbnail preview image zoomable */}
                        <SafeThumbnail
                          src={item.fileURL}
                          fileName={item.fileName}
                          className="w-16 h-16 rounded-xl border border-[#7C4DFF]/15 hover:border-[#7C4DFF]/40 cursor-pointer shadow hover:scale-[1.03] transition duration-300"
                          imgClassName="w-full h-full object-cover rounded-xl"
                          fallbackText={item.bahan.substring(0, 2).toUpperCase()}
                          alt="design thumbnail"
                          onClick={() => setZoomedImageSrc(item.fileURL)}
                        />

                        {/* Item specs lines */}
                        <div className="flex-1 overflow-hidden">
                          <h4
                            className="text-[11px] font-black text-white truncate max-w-[210px] font-mono"
                            title={item.fileName}
                          >
                            {item.fileName}
                          </h4>
                          <p className="text-[9px] uppercase tracking-wider font-extrabold text-[#7C4DFF] mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span>{item.type === "Digital A3+" ? (item.isLayoutKertas ? "Digital A3+ (Kertas)" : "Digital A3+ (Stiker)") : item.type}</span>
                            <span>|</span>
                            <span>{item.bahan}</span>
                            {item.isTwoSided && (
                              <span className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-extrabold px-1.5 py-0.5 rounded text-[8px] uppercase tracking-wide">2 Sisi</span>
                            )}
                          </p>

                          <div className="flex flex-wrap gap-1.5 mt-1 text-[8.5px]">
                            <span className="bg-[#131A30] border border-[#7C4DFF]/15 text-[#94A3B8] px-1.5 py-0.5 rounded font-mono font-bold">
                              Ukuran: {item.width}x{item.height} {item.type === "Digital A3+" ? "mm" : "cm"}
                            </span>
                            {item.polaPotong && (
                              <span className="bg-[#131A30] border border-[#7C4DFF]/15 text-[#94A3B8] px-1.5 py-0.5 rounded font-bold">
                                Pola: {item.polaPotong}
                              </span>
                            )}
                            <span className="bg-[#131A30] border border-[#7C4DFF]/15 text-[#94A3B8] px-1.5 py-0.5 rounded font-bold">
                              Qty: {item.qty} {item.isLayoutKertas ? "pcs" : (item.type === "Digital A3+" ? "lbr" : "pcs")}
                            </span>
                          </div>

                          {item.notes && (
                            <p className="text-[9.5px] text-[#94A3B8] mt-1.5 italic bg-[#070B1A]/85 p-1.5 rounded-lg border border-[#e3e3e3]/5 line-clamp-2">
                              "{item.notes}"
                            </p>
                          )}

                          {/* Interaction tools list */}
                          <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-[#7C4DFF]/10">
                            <button
                              type="button"
                              onClick={() => {
                                handleAutoloadCustomerItem(item);
                                setCustomerSelection(selectedCust.id);
                                setActiveTab("entri-order");
                              }}
                              className="flex-1 bg-[#7C4DFF]/15 hover:bg-[#7C4DFF] border border-[#7C4DFF]/30 text-white font-black text-[9.5px] py-1 rounded-lg transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                              title="Masukkan ke form order secara otomatis & arahkan ke halaman input order"
                            >
                              <i className="fas fa-repeat"></i> Re-Order Otomatis
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteCustomerDesign(selectedCust.id, item.id)}
                              className="p-1 px-2 border border-[#FF5B5B]/30 hover:border-[#FF5B5B] text-[#FF5B5B]/80 hover:text-white hover:bg-[#FF5B5B] rounded-lg transition text-[9px] cursor-pointer"
                              title="Hapus Desain dari Bank"
                            >
                              <i className="fas fa-trash-can"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
