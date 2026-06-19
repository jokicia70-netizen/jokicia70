import React, { useState, useEffect } from "react";
import { Customer, CustomerDesignItem, OrderItem } from "../types";
import SafeThumbnail from "./SafeThumbnail";

interface EntriOrderTabProps {
  customers: Customer[];
  setCustomers: (c: Customer[]) => void;
  isR2Configured: boolean;
  sb: any;
  fetchOrders: () => Promise<void>;
  setActiveTab: (tab: string) => void;
  showToast: (title: string, message: string) => void;
  showAlert: (title: string, message: string) => void;
  setIsLoading: (loading: boolean) => void;
  setLoaderMessage: (msg: string) => void;
  setUploadProgress: (progress: number | null) => void;
  uploadFileWithRetry: (
    file: File,
    bucket: string,
    filename: string,
    maxRetries?: number,
    initialDelayMs?: number
  ) => Promise<{ url: string; success: boolean; filename: string }>;
  syncSingleCustomerToSupabase: (cust: Customer) => Promise<void>;
  formItems: FormItem[];
  setFormItems: React.Dispatch<React.SetStateAction<FormItem[]>>;
  customerSelection: string;
  setCustomerSelection: (id: string) => void;
}

interface FormItem {
  id: string;
  type: "Digital A3+" | "Outdoor";
  bahan: string;
  bahanManual: string;
  qty: number;
  width: number;
  height: number;
  polaPotong: string;
  polaPotongCustom: string;
  notes: string;
  file: File | null;
  preSavedUrl?: string;
  preSavedFileName?: string;
  preview: string;
  isLayoutKertas?: boolean;
  isTwoSided?: boolean;
  fileBack?: File | null;
  previewBack?: string;
  preSavedUrlBack?: string;
  preSavedFileNameBack?: string;
  paperPreset?: string;
  hasPisauPola?: boolean;
  filePisauPola?: File | null;
  previewPisauPola?: string;
  preSavedUrlPisauPola?: string;
  preSavedFileNamePisauPola?: string;
}

export const isPdfUrlSelector = (url?: string, fileName?: string, file?: File | null): boolean => {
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

export default function EntriOrderTab({
  customers,
  setCustomers,
  isR2Configured,
  sb,
  fetchOrders,
  setActiveTab,
  showToast,
  showAlert,
  setIsLoading,
  setLoaderMessage,
  setUploadProgress,
  uploadFileWithRetry,
  syncSingleCustomerToSupabase,
  formItems,
  setFormItems,
  customerSelection,
  setCustomerSelection,
}: EntriOrderTabProps) {
  // Local active state variables for Order entries form
  const [orderNumberInput, setOrderNumberInput] = useState<string>("");
  const [shippingOption, setShippingOption] = useState<string>("Reguler");
  const [shippingOptionManual, setShippingOptionManual] = useState<string>("");
  const [extraPacking, setExtraPacking] = useState<boolean>(false);

  const [newCustomerInputName, setNewCustomerInputName] = useState<string>("");
  const [saveToCustomerBank, setSaveToCustomerBank] = useState<boolean>(true);
  const [customerSearchQuery, setCustomerSearchQuery] = useState<string>("");
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState<boolean>(false);

  // Synchronize customer search query based on selection
  useEffect(() => {
    if (customerSelection === "none" || customerSelection === "new" || customerSelection === "select") {
      setCustomerSearchQuery("");
    } else {
      const selectedCust = customers.find((c) => c.id === customerSelection);
      if (selectedCust) {
        setCustomerSearchQuery(selectedCust.name);
      }
    }
  }, [customerSelection, customers]);

  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);

  // States for Customer Designs under selection list
  const [designSearchQuery, setDesignSearchQuery] = useState<string>("");
  const [hoveredDesign, setHoveredDesign] = useState<CustomerDesignItem | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const isOfflineOrdPdf = (item: FormItem) => {
    if (shippingOption !== "OFFLINE_ORD") return false;
    if (item.type !== "Digital A3+") return false;
    return true;
  };

  const appendFormItem = (type: "Digital A3+" | "Outdoor") => {
    const defaultData: FormItem = {
      id: Math.random().toString(),
      type,
      bahan: "",
      bahanManual: "",
      qty: 1,
      width: type === "Digital A3+" ? 100 : 30, // design default mm vs cm
      height: type === "Digital A3+" ? 100 : 30,
      polaPotong: type === "Digital A3+" ? "Kotak" : "",
      polaPotongCustom: "",
      notes: "",
      file: null,
      preview: "",
      isLayoutKertas: false,
      isTwoSided: false,
      fileBack: null,
      previewBack: "",
      paperPreset: "custom",
      hasPisauPola: false,
      filePisauPola: null,
      previewPisauPola: "",
    };
    setFormItems([...formItems, defaultData]);
  };

  const uploadFormFile = (idx: number, file: File) => {
    const isPdf = file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
    if (isPdf && shippingOption !== "OFFLINE_ORD") {
      showAlert(
        "Format File Ditolak",
        "File PDF hanya diperbolehkan jika memilih Opsi Pengiriman 'Offline Ord' (Bypass Layout & QC). Silakan ganti Opsi Pengiriman terlebih dahulu."
      );
      return;
    }

    const items = [...formItems];
    items[idx].file = file;

    if (file.type.startsWith("image/") || file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      items[idx].preview = URL.createObjectURL(file);
    } else {
      items[idx].preview = `https://placehold.co/48x48/1e293b/94a3b8?text=${file.name
        .split(".")
        .pop()
        ?.toUpperCase()}`;
    }
    setFormItems(items);
  };

  const uploadFormFileBack = (idx: number, file: File) => {
    const isPdf = file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
    if (isPdf && shippingOption !== "OFFLINE_ORD") {
      showAlert(
        "Format File Ditolak",
        "File PDF hanya diperbolehkan jika memilih Opsi Pengiriman 'Offline Ord' (Bypass Layout & QC). Silakan ganti Opsi Pengiriman terlebih dahulu."
      );
      return;
    }

    const items = [...formItems];
    items[idx].fileBack = file;

    if (file.type.startsWith("image/") || file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      items[idx].previewBack = URL.createObjectURL(file);
    } else {
      items[idx].previewBack = `https://placehold.co/48x48/1e293b/94a3b8?text=${file.name
        .split(".")
        .pop()
        ?.toUpperCase()}`;
    }
    setFormItems(items);
  };

  const handleAutoloadCustomerItem = (savedItem: any) => {
    const isKertas = savedItem.isLayoutKertas || false;
    const defaultData: FormItem = {
      id: Math.random().toString(),
      type: savedItem.type,
      bahan: isKertas ? "Manual" : (savedItem.bahan || ""),
      bahanManual: isKertas ? (savedItem.bahanManual || savedItem.bahan || "") : (savedItem.bahanManual || ""),
      qty: savedItem.qty,
      width: savedItem.width,
      height: savedItem.height,
      polaPotong: savedItem.polaPotong || "",
      polaPotongCustom: savedItem.polaPotongCustom || "",
      notes: savedItem.notes || "",
      file: null, // marks reused
      preSavedUrl: savedItem.fileURL,
      preSavedFileName: savedItem.fileName,
      preview: savedItem.fileURL,
      isLayoutKertas: isKertas,
      isTwoSided: savedItem.isTwoSided || false,
      previewBack: savedItem.fileURLBack || "",
      preSavedUrlBack: savedItem.fileURLBack || "",
      preSavedFileNameBack: savedItem.fileNameBack || "",
      paperPreset: savedItem.paperPreset || "custom",
    };
    setFormItems([...formItems, defaultData]);
    showToast("Autoload Sukses!", `Item stiker '${savedItem.fileName}' telah dimuat ke order.`);
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!orderNumberInput.trim()) {
      showAlert("Validasi Gagal", "No Order wajib diisi.");
      return;
    }

    if (customerSelection === "select") {
      showAlert("Validasi Gagal", "Anda memilih mode 'Pilih Langganan' tetapi belum menentukan pelanggan. Silakan cari dan simpan salah satu pelanggan.");
      return;
    }

    if (formItems.length === 0) {
      showAlert("Validasi Gagal", "Harap tambahkan minimal satu item cetakan.");
      return;
    }

    const unprovidedFiles = formItems.some((it) => {
      if (!it.file && !it.preSavedUrl) return true;
      if (it.isTwoSided && !it.fileBack && !it.preSavedUrlBack) return true;
      if (isOfflineOrdPdf(it) && it.hasPisauPola && !it.filePisauPola && !it.preSavedUrlPisauPola) return true;
      return false;
    });
    if (unprovidedFiles) {
      showAlert("Validasi Gagal", "Harap upload lembar desain (depan & belakang jika 2 sisi) serta file pisau pola jika dicentang.");
      return;
    }

    setIsLoading(true);
    setLoaderMessage(
      !isR2Configured
        ? "Menyimpan data dan mengunggah desain ke Penyimpanan Lokal..."
        : "Menyimpan data dan mengunggah desain ke Cloudflare R2..."
    );

    // Compute progress details
    let totalFilesToUpload = 0;
    formItems.forEach((it) => {
      if (!it.preSavedUrl && it.file) totalFilesToUpload++;
      if (it.isTwoSided && !it.preSavedUrlBack && it.fileBack) totalFilesToUpload++;
      if (isOfflineOrdPdf(it) && it.hasPisauPola && !it.preSavedUrlPisauPola && it.filePisauPola) totalFilesToUpload++;
    });

    let completedUploadsCount = 0;
    setUploadProgress(totalFilesToUpload > 0 ? 0 : 35);

    const updateStepProgress = (fraction: number) => {
      if (totalFilesToUpload === 0) return;
      const basePercent = (completedUploadsCount / totalFilesToUpload) * 85; // Max 85% for upload stage
      const currentFractionPercent = (fraction / totalFilesToUpload) * 85;
      setUploadProgress(Math.min(90, Math.round(basePercent + currentFractionPercent)));
    };

    try {
      const finalShipping = shippingOption === "Manual" ? shippingOptionManual : shippingOption;
      const isOfflineOrder = finalShipping === "OFFLINE" || finalShipping === "OFFLINE_ORD";

      const uploadedItems: OrderItem[] = [];

      for (let i = 0; i < formItems.length; i++) {
        const item = formItems[i];
        const isOfflinePdfItem = isOfflineOrdPdf(item);

        let finalFilename = "";
        let fileURL = "";

        if (item.preSavedUrl) {
          finalFilename = item.preSavedFileName || "SAMPEL_DESAIN_REUSED.PNG";
          fileURL = item.preSavedUrl;
        } else if (item.file) {
          // Custom structured title file
          const ext = item.file.name.split(".").pop() || "bin";
          const labelB = item.bahan === "Manual" ? item.bahanManual : item.bahan;
          const dimension = isOfflinePdfItem
            ? "SIAP_CETAK"
            : item.polaPotong === "Custom"
            ? "CUSTOM_POLA"
            : item.type === "Digital A3+"
            ? `${item.width / 10}x${item.height / 10}CM`
            : `${item.width}x${item.height}CM`;
          const unit = item.type === "Digital A3+" ? "LBR" : "PCS";
          const cleanNo = orderNumberInput.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
          const cleanDesignName = item.file.name
            .split(".")[0]
            .replace(/[^a-zA-Z0-9_-]/g, "_");

          finalFilename = `${labelB}_@${item.qty}${unit}_${dimension}_${cleanNo}_${cleanDesignName}.${ext}`.toUpperCase();

          setLoaderMessage(`Mengunggah file desain [${i + 1}/${formItems.length}]...`);

          // Simulated smooth progress interval
          let fraction = 0;
          const progressInterval = setInterval(() => {
            if (fraction < 0.9) {
              fraction += 0.05;
              updateStepProgress(fraction);
            }
          }, 50);

          let uploadData;
          try {
            uploadData = await uploadFileWithRetry(item.file, "designs", finalFilename);
          } finally {
            clearInterval(progressInterval);
          }
          completedUploadsCount++;
          updateStepProgress(0);
          fileURL = uploadData.url;
        } else {
          continue;
        }

        // Upload Sisi Belakang if Two-Sided is active
        let finalFilenameBack = "";
        let fileURLBack = "";

        if (item.isTwoSided) {
          if (item.preSavedUrlBack) {
            finalFilenameBack = item.preSavedFileNameBack || "SAMPEL_DESAIN_BELAKANG_REUSED.PNG";
            fileURLBack = item.preSavedUrlBack;
          } else if (item.fileBack) {
            const extBack = item.fileBack.name.split(".").pop() || "bin";
            const labelB = item.bahan === "Manual" ? item.bahanManual : item.bahan;
            const dimension = isOfflinePdfItem
              ? "SIAP_CETAK"
              : item.polaPotong === "Custom"
              ? "CUSTOM_POLA"
              : item.type === "Digital A3+"
              ? `${item.width / 10}x${item.height / 10}CM`
              : `${item.width}x${item.height}CM`;
            const unit = item.type === "Digital A3+" ? "LBR" : "PCS";
            const cleanNo = orderNumberInput.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
            const cleanDesignBackName = item.fileBack.name
              .split(".")[0]
              .replace(/[^a-zA-Z0-9_-]/g, "_");

            finalFilenameBack = `${labelB}_@${item.qty}${unit}_${dimension}_${cleanNo}_${cleanDesignBackName}_BELAKANG.${extBack}`.toUpperCase();

            setLoaderMessage(`Mengunggah desain sisi belakang [${i + 1}/${formItems.length}]...`);

            // Simulated smooth progress interval
            let fraction = 0;
            const progressInterval = setInterval(() => {
              if (fraction < 0.9) {
                fraction += 0.05;
                updateStepProgress(fraction);
              }
            }, 50);

            let uploadDataBack;
            try {
              uploadDataBack = await uploadFileWithRetry(item.fileBack, "designs", finalFilenameBack);
            } finally {
              clearInterval(progressInterval);
            }
            completedUploadsCount++;
            updateStepProgress(0);
            fileURLBack = uploadDataBack.url;
          }
        }

        // Upload Pisau Pola if OFFLINE_ORD with hasPisauPola
        let finalCuttingFileUrl = "";
        if (isOfflinePdfItem && item.hasPisauPola) {
          if (item.preSavedUrlPisauPola) {
            finalCuttingFileUrl = item.preSavedUrlPisauPola;
          } else if (item.filePisauPola) {
            const extPola = item.filePisauPola.name.split(".").pop() || "cdr";
            const labelB = item.bahan === "Manual" ? item.bahanManual : item.bahan;
            const cleanNo = orderNumberInput.trim().replace(/[^a-zA-Z0-9_-]/g, "_");
            const cleanPolaName = item.filePisauPola.name
              .split(".")[0]
              .replace(/[^a-zA-Z0-9_-]/g, "_");

            const finalPolaFilename = `PISAU_POLA_${labelB}_@${item.qty}LBR_${cleanNo}_${cleanPolaName}.${extPola}`.toUpperCase();

            setLoaderMessage(`Mengunggah file pola pisau [${i + 1}/${formItems.length}]...`);

            // Simulated smooth progress interval
            let fraction = 0;
            const progressInterval = setInterval(() => {
              if (fraction < 0.9) {
                fraction += 0.05;
                updateStepProgress(fraction);
              }
            }, 50);

            let uploadPolaData;
            try {
              uploadPolaData = await uploadFileWithRetry(item.filePisauPola, "designs", finalPolaFilename);
            } finally {
              clearInterval(progressInterval);
            }
            completedUploadsCount++;
            updateStepProgress(0);
            finalCuttingFileUrl = uploadPolaData.url;
          }
        }

        const pPotong = isOfflinePdfItem
          ? (item.hasPisauPola ? "Dengan Pisau Pola" : "Tanpa Potong")
          : (item.polaPotong === "Custom" ? item.polaPotongCustom : item.polaPotong);

        const needsCutting = isOfflinePdfItem
          ? !!item.hasPisauPola
          : (item.type === "Digital A3+" && pPotong && !["Kotak", "Bulat"].includes(pPotong));

        const uniqueItemId = "item-" + Math.random().toString(36).substring(2, 11) + "_" + Date.now();

        // If OFFLINE_ORD, Digital A3+ bypasses layout step entirely (starts as "Selesai")
        const startLayoutStatus = (finalShipping === "OFFLINE_ORD" && item.type === "Digital A3+") ? "Selesai" : "Pending";
        const layoutUrlToSave = startLayoutStatus === "Selesai" ? fileURL : null;

        uploadedItems.push({
          id: uniqueItemId,
          type: item.type,
          bahan: item.bahan === "Manual" ? item.bahanManual : item.bahan,
          qty: item.qty,
          ukuran: isOfflinePdfItem
            ? "Sesuai PDF"
            : item.polaPotong === "Custom"
            ? "Sesuai Pola"
            : item.type === "Digital A3+"
            ? `${item.width / 10}x${item.height / 10}`
            : `${item.width}x${item.height}`,
          polaPotong: pPotong,
          notes: item.notes,
          fileName: finalFilename,
          fileURL: fileURL,
          layoutItemUrl: layoutUrlToSave,
          cuttingFileUrl: finalCuttingFileUrl || null,
          statusLayout: startLayoutStatus as any,
          statusPrint: item.type === "Digital A3+" ? "Pending" : "Tidak Perlu",
          statusCutting: needsCutting ? "Pending" : "Tidak Perlu",
          statusQC: isOfflineOrder ? "Tidak Perlu" : "Pending",
          isLayoutKertas: item.isLayoutKertas || false,
          isTwoSided: item.isTwoSided || false,
          fileNameBack: finalFilenameBack || null,
          fileURLBack: fileURLBack || null,
          paperPreset: item.paperPreset || "custom",
        });
      }

      setLoaderMessage("Menyimpan data order ke database...");
      setUploadProgress(92);

      const postData = {
        orderNumber: orderNumberInput.trim(),
        shippingOption: finalShipping,
        extraPacking,
        items: uploadedItems,
        created_at: new Date().toISOString(),
      };

      const { error } = await sb.from("orders").insert([postData]);
      if (error) throw error;

      setLoaderMessage("Menyinkronkan data...");
      setUploadProgress(96);
      await fetchOrders();

      // Save customer details and files if selected to Bank Kastemer
      if (customerSelection !== "none") {
        setLoaderMessage("Menyimpan ke Bank Kastemer...");
        setUploadProgress(98);

        const currentCustList = [...customers];
        let targetCust: Customer | undefined;

        if (customerSelection === "new") {
          const newName = newCustomerInputName.trim() || `Kastemer Baru - ${orderNumberInput}`;
          const newCustId = "cust-" + Date.now();
          targetCust = {
            id: newCustId,
            name: newName,
            created_at: new Date().toISOString(),
            items: [],
          };
          currentCustList.push(targetCust);
        } else {
          targetCust = currentCustList.find((c) => c.id === customerSelection);
        }

        if (targetCust && saveToCustomerBank) {
          // Add newly uploaded/created items to customer designs history (exclude any autoloaded/preSaved items!)
          const addedItems: CustomerDesignItem[] = [];

          uploadedItems.forEach((ui, idx) => {
            const fi = formItems[idx];
            // Only capture as new bank template if it wasn't preloaded/presaved
            if (fi && !fi.preSavedUrl) {
              addedItems.push({
                id: "cdi-" + Math.random().toString().substring(2, 10),
                type: ui.type,
                bahan: ui.bahan,
                qty: ui.qty,
                width: fi.width || 100,
                height: fi.height || 100,
                polaPotong: ui.polaPotong,
                notes: ui.notes,
                fileURL: ui.fileURL,
                fileName: ui.fileName,
                isLayoutKertas: ui.isLayoutKertas || false,
                isTwoSided: ui.isTwoSided || false,
                fileURLBack: ui.fileURLBack || undefined,
                fileNameBack: ui.fileNameBack || undefined,
                paperPreset: ui.paperPreset || "custom"
              });
            }
          });

          let updatedCustList = currentCustList;
          let activeTargetCust: Customer = targetCust;
          if (addedItems.length > 0) {
            updatedCustList = currentCustList.map((c) => {
              if (c.id === targetCust!.id) {
                activeTargetCust = {
                  ...c,
                  items: [...c.items, ...addedItems],
                };
                return activeTargetCust;
              }
              return c;
            });
            showToast("Bank Diupdate!", `${addedItems.length} desain baru telah ditambahkan ke profil kastemer.`);
          }

          // Save to state and localStorage
          setCustomers(updatedCustList);
          localStorage.setItem("BANK_KASTEMER", JSON.stringify(updatedCustList));
          await syncSingleCustomerToSupabase(activeTargetCust);
        } else if (customerSelection === "new") {
          // Just save empty new customer
          setCustomers(currentCustList);
          localStorage.setItem("BANK_KASTEMER", JSON.stringify(currentCustList));
          if (targetCust) {
            await syncSingleCustomerToSupabase(targetCust);
          }
        }

        // Reset selection
        setCustomerSelection("none");
        setNewCustomerInputName("");
      }

      setUploadProgress(100);
      setLoaderMessage("Penyimpanan berhasil!");
      showToast("Order Disimpan!", `Order ${orderNumberInput} berhasil dicatat.`);
      
      // small delay to show 100% completion
      await new Promise((resolve) => setTimeout(resolve, 600));

      setOrderNumberInput("");
      setShippingOption("Reguler");
      setShippingOptionManual("");
      setExtraPacking(false);
      setFormItems([]);
      setActiveTab("dashboard");
    } catch (err: any) {
      showAlert("Penyimpanan Gagal", err.message || "Gagal menyimpan.");
    } finally {
      setUploadProgress(null);
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleOrderSubmit} className="space-y-4 animate-fadeIn">
      {/* 2-Column Split dashboard for Top Forms: Compact information & triggering tools */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 align-stretch">
        
        {/* Left Side: General Order Card info (7 cols or 8 cols on large screen) */}
        <div className="lg:col-span-8 bg-[#131A30] border border-[#7C4DFF]/20 p-4 rounded-xl shadow-xl flex flex-col gap-3 hover:border-[#7C4DFF]/50 transition-all duration-300 hover-glow-effect text-left justify-between h-full">
          <div>
            <h3 className="font-bold text-white text-sm border-b border-[#7C4DFF]/15 pb-2 mb-2.5 flex items-center gap-2">
              <i className="fas fa-file-invoice text-[#5B8CFF]"></i> Informasi Umum Order
            </h3>

            {/* No. Order and Shipping side-by-side */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-2.5">
              <div>
                <label className="text-[10px] text-[#94A3B8] font-bold block mb-1">No. Order</label>
                <input
                  type="text"
                  value={orderNumberInput}
                  onChange={(e) => setOrderNumberInput(e.target.value.toUpperCase())}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs focus:border-[#7C4DFF] outline-none text-white font-mono transition-all focus:ring-1 focus:ring-[#7C4DFF]"
                  placeholder="Masukan No. Order, Contoh: ADVT-1090"
                  required
                />
              </div>

              <div>
                <label className="text-[10px] text-[#94A3B8] font-bold block mb-1">Opsi Pengiriman</label>
                <select
                  value={shippingOption}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (nextVal !== "OFFLINE_ORD") {
                      const hasPdf = formItems.some((it) => {
                        const fileIsPdf = it.file && (it.file.name.toLowerCase().endsWith(".pdf") || it.file.type === "application/pdf");
                        const fileBackIsPdf = it.fileBack && (it.fileBack.name.toLowerCase().endsWith(".pdf") || it.fileBack.type === "application/pdf");
                        return !!(fileIsPdf || fileBackIsPdf);
                      });
                      if (hasPdf) {
                        showAlert(
                          "Opsi Pengiriman Ditangguhkan",
                          "Anda memiliki file desain berformat PDF pada daftar pesanan. File PDF hanya diperbolehkan untuk opsi 'Offline Ord'. Silakan hapus/ganti file desain berformat PDF atau tetap gunakan Offline Ord."
                        );
                        return;
                      }
                    }
                    setShippingOption(nextVal);
                  }}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs cursor-pointer focus:border-[#7C4DFF] outline-none text-slate-300 transition-all"
                >
                  <option value="Reguler">Reguler (Antrian Normal)</option>
                  <option value="Sameday">Sameday (Prioritas Tinggi)</option>
                  <option value="OFFLINE">OFFLINE (Langsung Ambil, Tanpa QC)</option>
                  <option value="OFFLINE_ORD">OFFLINE ORD (Siap Cetak, Tanpa Layout & QC)</option>
                  <option value="Manual">Isi secara manual...</option>
                </select>

                {shippingOption === "Manual" && (
                  <input
                    type="text"
                    value={shippingOptionManual}
                    onChange={(e) => setShippingOptionManual(e.target.value)}
                    className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs focus:border-[#7C4DFF] outline-none mt-1.5 text-white transition-all"
                    placeholder="Masukkan Opsi Pengiriman Manual..."
                    required
                  />
                )}
              </div>
            </div>

            {/* Checkbox item */}
            <div className="pt-2 border-t border-[#7C4DFF]/10 mb-2.5">
              <label className="flex items-center justify-between cursor-pointer group">
                <div>
                  <span className="text-xs font-bold text-slate-200 group-hover:text-[#7C4DFF] transition-colors">
                    Gunakan Ekstra Packing
                  </span>
                  <p className="text-[9px] text-[#94A3B8]/50 mt-0.5">Disertakan plastik bubble wrap/kardus tebal sesuai SOP</p>
                </div>
                <input
                  type="checkbox"
                  checked={extraPacking}
                  onChange={(e) => setExtraPacking(e.target.checked)}
                  className="h-4 w-4 rounded border-[#7C4DFF]/30 bg-[#070B1A] text-[#7C4DFF] cursor-pointer focus:ring-[#7C4DFF] transition-all hover:scale-105"
                />
              </label>
            </div>
          </div>

          {/* INTEGRASI BANK KASTEMER */}
          <div className="bg-[#070B1A] border border-[#7C4DFF]/20 rounded-lg p-3 space-y-2.5 shadow-inner text-left">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[10.5px] font-black text-[#7C4DFF]">
                <i className="fas fa-users-viewfinder"></i> Hubungkan ke Bank Kastemer
              </span>
              <span className="text-[7.5px] uppercase tracking-wider font-extrabold text-[#5B8CFF] bg-[#5B8CFF]/10 px-1.5 py-0.5 rounded border border-[#5B8CFF]/15">
                Repeat Order Helper
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#131A30] border border-[#7C4DFF]/15 rounded-lg text-[9.5px]">
              <button
                type="button"
                onClick={() => {
                  setCustomerSelection("none");
                  setNewCustomerInputName("");
                }}
                className={`py-1 rounded font-bold text-center transition cursor-pointer ${
                  customerSelection === "none"
                    ? "bg-[#7C4DFF] text-white shadow-sm"
                    : "text-[#94A3B8] hover:text-white hover:bg-[#070B1A]/40"
                }`}
              >
                Kastemer Umum
              </button>
              <button
                type="button"
                onClick={() => setCustomerSelection("select")}
                className={`py-1 rounded font-bold text-center transition cursor-pointer ${
                  customerSelection !== "none" && customerSelection !== "new"
                    ? "bg-[#7C4DFF] text-white shadow-sm"
                    : "text-[#94A3B8] hover:text-white hover:bg-[#070B1A]/40"
                }`}
              >
                Pilih Langganan
              </button>
              <button
                type="button"
                onClick={() => setCustomerSelection("new")}
                className={`py-1 rounded font-bold text-center transition cursor-pointer ${
                  customerSelection === "new"
                    ? "bg-[#7C4DFF] text-white shadow-sm"
                    : "text-[#94A3B8] hover:text-white hover:bg-[#070B1A]/40"
                }`}
              >
                Kastemer Baru
              </button>
            </div>

            {customerSelection === "new" && (
              <div className="animate-fadeIn space-y-1">
                <label className="text-[9.5px] text-[#94A3B8] font-bold block">Nama Kastemer Baru</label>
                <input
                  type="text"
                  value={newCustomerInputName}
                  onChange={(e) => setNewCustomerInputName(e.target.value)}
                  className="w-full bg-[#131A30] border border-[#7C4DFF]/25 rounded-lg px-2.5 py-1.5 text-xs focus:border-[#7C4DFF] outline-none text-white font-semibold transition"
                  placeholder="Masukkan nama kastemer baru..."
                  required={customerSelection === "new"}
                />
              </div>
            )}

            {customerSelection !== "none" && customerSelection !== "new" && (
              <div className="space-y-2 animate-fadeIn relative">
                <label className="text-[9.5px] text-[#94A3B8] font-bold block">Pilih Kastemer Terdaftar</label>
                
                <div className="relative">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Cari nama kustomer terdaftar..."
                      value={customerSearchQuery}
                      onChange={(e) => {
                        setCustomerSearchQuery(e.target.value);
                        setIsCustomerDropdownOpen(true);
                        if (!e.target.value.trim()) {
                          setCustomerSelection("select");
                        }
                      }}
                      onFocus={() => setIsCustomerDropdownOpen(true)}
                      className="w-full bg-[#131A30] border border-[#7C4DFF]/25 rounded-lg pl-8 pr-8 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#7C4DFF] font-semibold transition"
                    />
                    <i className="fas fa-search absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7C4DFF]/60 text-[10px]"></i>
                    
                    {customerSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerSearchQuery("");
                          setCustomerSelection("select");
                          setIsCustomerDropdownOpen(true);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer z-10"
                      >
                        &times;
                      </button>
                    )}
                  </div>

                  {isCustomerDropdownOpen && (
                    <>
                      {/* Ambient backdrop click-to-close */}
                      <div 
                        className="fixed inset-0 z-40" 
                        onClick={() => {
                          setIsCustomerDropdownOpen(false);
                          // Revert query text if customer is selected
                          if (customerSelection !== "select") {
                            const selectedCust = customers.find((c) => c.id === customerSelection);
                            if (selectedCust) {
                              setCustomerSearchQuery(selectedCust.name);
                            }
                          } else {
                            setCustomerSearchQuery("");
                          }
                        }}
                      />
                      
                      <div className="absolute left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-[#070B1A] border border-[#7C4DFF]/35 rounded-lg shadow-2xl z-50 divide-y divide-slate-800/40 custom-scrollbar">
                        {(() => {
                          const query = customerSearchQuery.trim().toLowerCase();
                          const matches = customers.filter((c) =>
                            c.name.toLowerCase().includes(query)
                          );
                          
                          if (matches.length === 0) {
                            return (
                              <div className="px-3 py-2.5 text-xs text-slate-400 italic">
                                Pelanggan tidak ditemukan
                              </div>
                            );
                          }
                          
                          return matches.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setCustomerSelection(c.id);
                                setCustomerSearchQuery(c.name);
                                setIsCustomerDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-2 text-xs transition duration-150 flex items-center justify-between ${
                                customerSelection === c.id
                                  ? "bg-[#7C4DFF]/30 text-white font-extrabold"
                                  : "text-slate-300 hover:bg-[#131A30] hover:text-white"
                              }`}
                            >
                              <span className="truncate">{c.name}</span>
                              <span className="text-[8px] bg-[#5B8CFF]/10 text-[#5B8CFF] px-1 py-0.2 rounded font-mono">
                                {c.items?.length || 0} file
                              </span>
                            </button>
                          ));
                        })()}
                      </div>
                    </>
                  )}
                </div>

                {customerSelection !== "select" &&
                  (() => {
                    const cust = customers.find((c) => c.id === customerSelection);
                    if (cust && cust.items.length > 0) {
                      const filteredItems = cust.items.filter((item) => {
                        const query = designSearchQuery.trim().toLowerCase();
                        if (!query) return true;
                        const nameMatch = item.fileName?.toLowerCase().includes(query) || false;
                        const notesMatch = item.notes?.toLowerCase().includes(query) || false;
                        const bahanMatch = item.bahan?.toLowerCase().includes(query) || false;
                        const typeMatch = item.type?.toLowerCase().includes(query) || false;
                        return nameMatch || notesMatch || bahanMatch || typeMatch;
                      });

                      return (
                        <div className="bg-[#131A30]/80 border border-[#7C4DFF]/15 rounded-xl p-3 space-y-2 mt-2 text-left shadow-lg">
                          <div className="text-[10px] font-extrabold text-[#5B8CFF] flex items-center justify-between border-b border-[#7C4DFF]/10 pb-1.5">
                            <span className="flex items-center gap-1.5">
                              📁 FILE DESAIN KASTEMER ({cust.items.length})
                            </span>
                            <span className="text-[7.5px] text-[#94A3B8]/60 font-semibold uppercase">
                              {filteredItems.length !== cust.items.length ? `Ditemukan: ${filteredItems.length}` : "Klik Untuk Re-Order"}
                            </span>
                          </div>

                          {/* Search bar inside the designs popup */}
                          <div className="relative">
                            <input
                              type="text"
                              placeholder="Cari nama file, catatan, atau jenis bahan di sini..."
                              value={designSearchQuery}
                              onChange={(e) => setDesignSearchQuery(e.target.value)}
                              className="w-full bg-[#070B1A]/95 border border-[#7C4DFF]/20 rounded-lg px-2.5 py-1 text-[10px] text-white placeholder-slate-500 focus:outline-none focus:border-[#7C4DFF]/75 transition duration-200"
                            />
                            {designSearchQuery ? (
                              <button 
                                onClick={() => setDesignSearchQuery("")}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-rose-500/80 hover:text-rose-400"
                                title="Clear search"
                              >
                                &times;
                              </button>
                            ) : (
                              <i className="fas fa-search absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 text-[8.5px] pointer-events-none"></i>
                            )}
                          </div>

                          <div className="max-h-72 overflow-y-auto space-y-2 pr-1 custom-scrollbar task-list">
                            {filteredItems.length === 0 ? (
                              <div className="text-center py-6 text-slate-500 text-[10px] italic">
                                Tidak ada file desain/catatan yang sesuai dengan pencarian Anda.
                              </div>
                            ) : (
                              filteredItems.map((item) => (
                                <div
                                  key={item.id}
                                  onClick={() => handleAutoloadCustomerItem(item)}
                                  className="flex gap-3 p-2 bg-[#070B1A]/90 hover:bg-[#7C4DFF]/15 border border-[#7C4DFF]/15 hover:border-[#7C4DFF]/45 rounded-xl transition-all duration-300 cursor-pointer text-left group hover:shadow-[0_0_12px_rgba(124,77,255,0.15)] relative items-start"
                                  title="Klik untuk memuat file & spesifikasi stiker ini ke entri order!"
                                >
                                  <div
                                    onMouseEnter={(e) => {
                                      setHoveredDesign(item);
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      const showOnLeft = rect.left + rect.width + 230 > window.innerWidth;
                                      setHoverCoords({
                                        x: showOnLeft ? Math.max(10, rect.left - 215) : rect.left + rect.width + 12,
                                        y: Math.max(10, rect.top - 70)
                                      });
                                    }}
                                    onMouseMove={(e) => {
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      const showOnLeft = rect.left + rect.width + 230 > window.innerWidth;
                                      setHoverCoords({
                                        x: showOnLeft ? Math.max(10, rect.left - 215) : rect.left + rect.width + 12,
                                        y: Math.max(10, rect.top - 70)
                                      });
                                    }}
                                    onMouseLeave={() => {
                                      setHoveredDesign(null);
                                    }}
                                    className="shrink-0"
                                  >
                                    <SafeThumbnail
                                      src={item.fileURL}
                                      fileName={item.fileName}
                                      className="w-14 h-14 rounded-lg border border-[#7C4DFF]/20 flex-shrink-0 bg-[#0E1325] transition duration-200 group-hover:border-[#7C4DFF]/60"
                                      imgClassName="w-full h-full object-cover rounded-lg"
                                      fallbackText={item.bahan.substring(0, 2).toUpperCase()}
                                      alt="thumb preview"
                                    />
                                  </div>
                                  <div className="flex-1 min-w-0 pr-6 flex flex-col justify-between py-0.5">
                                    <div>
                                      <p className="text-[11px] font-black text-white truncate group-hover:text-[#7C4DFF] transition-colors leading-tight mb-1" title={item.fileName}>
                                        {item.fileName}
                                      </p>
                                      <div className="flex flex-wrap gap-1 items-center">
                                        <span className="text-[7.5px] bg-[#7C4DFF]/10 text-[#A78BFA] border border-[#7C4DFF]/20 px-1 rounded font-bold uppercase leading-none py-0.5">
                                          {item.type}
                                        </span>
                                        <span className="text-[7.5px] bg-[#5B8CFF]/10 text-[#93C5FD] border border-[#5B8CFF]/25 px-1 rounded font-bold uppercase leading-none py-0.5">
                                          {item.bahan}
                                        </span>
                                        <span className="text-[7.5px] bg-slate-800 text-slate-300 border border-slate-700 px-1 rounded font-bold leading-none py-0.5">
                                          {item.width}x{item.height} {item.type === "Digital A3+" ? "mm" : "cm"}
                                        </span>
                                        {item.polaPotong && (
                                          <span className="text-[7.5px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1 rounded font-bold uppercase leading-none py-0.5">
                                            ✂️ {item.polaPotong}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    
                                    {item.notes && (
                                      <div 
                                        className="mt-1.5 text-[8.5px] text-amber-300/95 bg-[#251A18] px-2 py-1 rounded-lg border border-amber-500/15 max-w-full leading-relaxed break-words font-medium"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <span className="text-[7.5px] uppercase tracking-wide text-amber-500 font-extrabold block mb-0.5 select-none">
                                          📌 Catatan Sebelumnya:
                                        </span>
                                        <div className="line-clamp-2" title={item.notes}>
                                          {item.notes}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                  <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center w-6 h-6 rounded-lg bg-[#7C4DFF]/5 group-hover:bg-[#7C4DFF]/25 border border-[#7C4DFF]/10 group-hover:border-[#7C4DFF]/40 text-slate-400 group-hover:text-white transition-all duration-300 shadow">
                                    <i className="fas fa-square-arrow-up-right text-[11px]"></i>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>

                          {/* FLOATING HOVER PREVIEW PORTAL WITH BORDER GLOW */}
                          {hoveredDesign && (
                            <div
                              className="fixed z-[9999] pointer-events-none p-1.5 bg-[#0A0D1A]/98 border-2 border-[#7C4DFF] rounded-2xl shadow-[0_15px_45px_rgba(124,77,255,0.65)] w-48 h-48 flex flex-col items-center justify-center overflow-hidden transition-all duration-75 backdrop-blur-md"
                              style={{
                                left: `${hoverCoords.x}px`,
                                top: `${hoverCoords.y}px`,
                              }}
                            >
                              <div className="w-full h-full relative flex items-center justify-center bg-zinc-950 rounded-xl overflow-hidden shadow-inner">
                                <SafeThumbnail
                                  src={hoveredDesign.fileURL}
                                  fileName={hoveredDesign.fileName}
                                  className="w-full h-full rounded-xl"
                                  imgClassName="w-full h-full object-contain rounded-xl"
                                  fallbackText="BIG"
                                  showPdfBadge={false}
                                />
                                <div className="absolute bottom-1.5 left-1.5 right-1.5 bg-black/60 backdrop-blur-sm p-1 rounded-lg border border-white/5 max-w-full text-center">
                                  <p className="text-[7.5px] font-black text-white truncate max-w-full block leading-none select-none">
                                    {hoveredDesign.fileName}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    } else {
                      return (
                        <p className="text-[9px] text-[#94A3B8]/55 italic p-1 text-left">
                          Customer belum memiliki data file tersimpan.
                        </p>
                      );
                    }
                  })()}
              </div>
            )}

            {customerSelection !== "none" && (
              <label className="flex items-center gap-2 cursor-pointer pt-0.5 animate-fadeIn select-none group">
                <input
                  type="checkbox"
                  checked={saveToCustomerBank}
                  onChange={(e) => setSaveToCustomerBank(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#7C4DFF]/30 bg-[#131A30] text-[#7C4DFF] focus:ring-[#7C4DFF] cursor-pointer"
                />
                <span className="text-[9.5px] text-[#94A3B8]/80 group-hover:text-white transition-colors font-bold">
                  Simpan item order ini ke Bank File Kastemer
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Right Side: Add item triggers card (4 cols on large screen) - Highly condensed */}
        <div className="lg:col-span-4 bg-[#131A30] border border-[#7C4DFF]/20 p-4 rounded-xl shadow-xl flex flex-col justify-between hover:border-[#7C4DFF]/50 transition-all duration-300 hover-glow-effect text-left h-full">
          <div>
            <h3 className="font-bold text-white text-xs border-b border-[#7C4DFF]/15 pb-2 mb-1.5 flex items-center gap-1.5">
              <i className="fas fa-plus-circle text-[#7C4DFF]"></i> Tambah Item Pesanan
            </h3>
            <p className="text-[10px] text-[#94A3B8]/60 leading-relaxed max-w-xs mb-3">
              Pilih jenis cetakan untuk ditambahkan ke daftar pengerjaan stiker di bawah (Pisahkan per jenis bahan & ukuran).
            </p>
          </div>

          <div className="flex flex-col gap-2 w-full mt-auto">
            <button
              type="button"
              onClick={() => appendFormItem("Digital A3+")}
              className="w-full bg-gradient-to-r from-[#7C4DFF] to-[#5B8CFF] hover:from-[#8B5CF6] hover:to-[#60A5FA] text-white transition-all py-2 rounded-lg font-black text-xs flex items-center justify-center gap-2 shadow-md shadow-[#7C4DFF]/15 active:scale-95 cursor-pointer hover:scale-[1.01]"
            >
              <i className="fas fa-table text-xs text-white"></i>
              <span>Cetak Digital A3+</span>
            </button>
            <button
              type="button"
              onClick={() => appendFormItem("Outdoor")}
              className="w-full border border-[#7C4DFF]/25 text-[#94A3B8] bg-[#0E1325]/40 transition hover:bg-[#131A30] hover:border-[#7C4DFF]/45 hover:text-white py-2 rounded-lg font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-95 cursor-pointer hover:scale-[1.01]"
            >
              <i className="fas fa-compass text-xs text-[#7C4DFF]"></i>
              <span>Cetak Banner Outdoor</span>
            </button>
          </div>
        </div>
      </div>

      {/* List dynamically appended items form inputs - SCROLLABLE LIMIT (Opsi 1) */}
      {formItems.length > 0 && (
        <div className="space-y-3.5 text-left border-t border-[#7C4DFF]/15 pt-4 mt-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h4 className="text-[11px] font-black text-[#5B8CFF] uppercase tracking-wider flex items-center gap-1.5">
              <i className="fas fa-layer-group text-[#7C4DFF] animate-pulse"></i>
              <span>Daftar Item Cetakan ({formItems.length} Item)</span>
            </h4>
            <span className="text-[8.5px] text-[#94A3B8]/50 font-bold tracking-wider uppercase px-2 py-0.5 bg-[#070B1A] border border-[#7C4DFF]/15 rounded">
              Scroll di dalam panel bila jumlah item banyak
            </span>
          </div>

          {/* Scrollable multi-card layout container */}
          <div className="max-h-[460px] md:max-h-[580px] overflow-y-auto task-list pr-1.5 pb-2">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {formItems.map((it, idx) => (
                <div
                  key={it.id}
                  className={`bg-[#131A30]/90 border border-[#7C4DFF]/15 rounded-xl p-3.5 shadow-lg relative transition-all duration-300 flex flex-col justify-between hover:scale-[1.01] ${
                    it.type === "Digital A3+" ? "border-t-4 border-t-[#7C4DFF]" : "border-t-4 border-t-[#5B8CFF]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const rem = formItems.filter((f) => f.id !== it.id);
                      setFormItems(rem);
                    }}
                    className="absolute top-2.5 right-2.5 hover:bg-red-950/40 text-red-400 hover:text-red-300 rounded-full w-5.5 h-5.5 flex items-center justify-center text-xs transition font-black cursor-pointer shadow"
                    title="Batal Tambah"
                  >
                    &times;
                  </button>

                  {/* Top design uploader fields */}
                  <div className="space-y-2.5 flex-1">
                    <span
                      className={`text-[8.5px] font-black px-2 py-0.5 rounded uppercase tracking-wider border inline-block ${
                        it.type === "Digital A3+"
                          ? "bg-[#7C4DFF]/10 text-[#7C4DFF] border-[#7C4DFF]/20"
                          : "bg-[#5B8CFF]/10 text-[#5B8CFF] border-[#5B8CFF]/20"
                      }`}
                    >
                      {it.type}
                    </span>

                    {/* File preview drag trigger (Ultra-Condensed Height) */}
                    <div
                      onClick={() => {
                        const inp = document.getElementById(`file-inp-${it.id}`);
                        inp?.click();
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onDragEnter={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDraggedIdx(idx);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDraggedIdx(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDraggedIdx(null);
                        const f = e.dataTransfer?.files?.[0];
                        if (f) uploadFormFile(idx, f);
                      }}
                      className={`border border-dashed p-2 rounded-xl text-center flex flex-col items-center justify-center cursor-pointer transition-all min-h-[72px] relative overflow-hidden group ${
                        draggedIdx === idx
                          ? "border-[#5B8CFF] bg-[#5B8CFF]/10 scale-[1.01]"
                          : "border-[#7C4DFF]/20 bg-[#070B1A] hover:border-[#7C4DFF]"
                      }`}
                    >
                      <input
                        type="file"
                        id={`file-inp-${it.id}`}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadFormFile(idx, f);
                        }}
                        accept="image/*,application/pdf,.cdr,.ai,.psd"
                      />

                      {it.preview ? (
                        <div className="flex items-center gap-2 text-left w-full">
                          <SafeThumbnail
                            src={it.preview}
                            fileName={it.file ? it.file.name : it.preSavedFileName}
                            file={it.file}
                            className="w-10 h-10 rounded-md border border-[#7C4DFF]/25 flex-shrink-0"
                            imgClassName="w-full h-full object-cover rounded-md"
                            fallbackText={it.bahan?.substring(0, 2).toUpperCase() || "IMG"}
                            alt="preview img"
                          />
                          <div className="overflow-hidden flex-1">
                            <p className="text-[10px] font-black text-white truncate" title={it.file ? it.file.name : it.preSavedFileName}>
                              {it.file ? it.file.name : it.preSavedFileName || "SAMPEL_DESAIN_REUSED.PNG"}
                            </p>
                            <p className="text-[8.5px] text-[#94A3B8]/60">
                              {it.file ? `${(it.file.size / 1024).toFixed(1)} KB` : "Template Tersimpan"}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-1">
                          <i className="fas fa-cloud-arrow-up text-sm text-[#94A3B8]/40 group-hover:scale-110 group-hover:text-[#7C4DFF] transition duration-300 mb-0.5 block"></i>
                          <span className="text-[10px] font-black text-[#94A3B8]/80 block">Pilih File Desain</span>
                          <p className="text-[8.5px] text-[#94A3B8]/40 mt-0.5">atau seret file Anda ke sini</p>
                        </div>
                      )}
                    </div>

                    {/* Category Selector (Stiker vs Kertas) */}
                    {it.type === "Digital A3+" && (
                      <div className="space-y-1 bg-[#070B1A]/40 p-2 rounded-lg border border-[#7C4DFF]/10 mt-1">
                        <label className="text-[9px] text-[#94A3B8]/80 block font-bold">Kategori Cetakan (Sifat Layout)</label>
                        <div className="grid grid-cols-2 gap-1 bg-[#131A30] p-0.5 rounded border border-[#7C4DFF]/15 text-[9px]">
                          <button
                            type="button"
                            onClick={() => {
                              const copy = [...formItems];
                              copy[idx].isLayoutKertas = false;
                              setFormItems(copy);
                            }}
                            className={`py-1 rounded font-bold text-center transition cursor-pointer ${
                              !it.isLayoutKertas
                                ? "bg-[#7C4DFF] text-white shadow-sm"
                                : "text-[#94A3B8] hover:text-white"
                            }`}
                          >
                            Stiker (Sensor)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const copy = [...formItems];
                              copy[idx].isLayoutKertas = true;
                              copy[idx].bahan = "Manual"; // Force manual input for paper
                              setFormItems(copy);
                            }}
                            className={`py-1 rounded font-bold text-center transition cursor-pointer ${
                              it.isLayoutKertas
                                ? "bg-[#7C4DFF] text-white shadow-sm"
                                : "text-[#94A3B8] hover:text-white"
                            }`}
                          >
                            Kertas (Tanpa Sensor)
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Sided selection & automated paper presets */}
                    {it.isLayoutKertas && (
                      <div className="grid grid-cols-2 gap-2 mt-1 p-2 bg-[#0E1325]/50 border border-[#7C4DFF]/5 rounded-lg">
                        <div>
                          <label className="text-[9px] text-[#94A3B8]/80 block font-bold">Sisi Cetak</label>
                          <select
                            value={it.isTwoSided ? "2" : "1"}
                            onChange={(e) => {
                              const copy = [...formItems];
                              copy[idx].isTwoSided = e.target.value === "2";
                              setFormItems(copy);
                            }}
                            className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-[11px] py-1 px-1.5 rounded-lg outline-none text-[#94A3B8] focus:border-[#7C4DFF]"
                          >
                            <option value="1">1 Sisi</option>
                            <option value="2">2 Sisi (Bolak-Balik)</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[9px] text-[#94A3B8]/80 block font-bold">Preset Ukuran Potong</label>
                          <select
                            value={it.paperPreset || "custom"}
                            onChange={(e) => {
                              const val = e.target.value;
                              const copy = [...formItems];
                              copy[idx].paperPreset = val;
                              if (val === "A6") {
                                copy[idx].width = 105;
                                copy[idx].height = 148;
                              } else if (val === "A5") {
                                copy[idx].width = 148;
                                copy[idx].height = 210;
                              } else if (val === "A4") {
                                copy[idx].width = 210;
                                copy[idx].height = 297;
                              } else if (val === "A3") {
                                copy[idx].width = 297;
                                copy[idx].height = 420;
                              } else if (val === "A3_Plus") {
                                copy[idx].width = 320;
                                copy[idx].height = 480;
                              }
                              setFormItems(copy);
                            }}
                            className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-[11px] py-1 px-1.5 rounded-lg outline-none text-[#94A3B8] focus:border-[#7C4DFF]"
                          >
                            <option value="custom">Kustom (Isi manual)</option>
                            <option value="A6">A6 (105 x 148 mm)</option>
                            <option value="A5">A5 (148 x 210 mm)</option>
                            <option value="A4">A4 (210 x 297 mm)</option>
                            <option value="A3">A3 (297 x 420 mm)</option>
                            <option value="A3_Plus">A3+ (320 x 480 mm)</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Sisi Belakang File Upload */}
                    {it.isLayoutKertas && it.isTwoSided && (
                      <div className="space-y-1 mt-1 p-2 bg-[#0E1325]/30 border border-dashed border-[#7C4DFF]/15 rounded-lg text-left">
                        <span className="text-[9px] font-black uppercase text-[#5B8CFF] block">Desain Sisi Belakang</span>
                        <div
                          onClick={() => {
                            const inpBack = document.getElementById(`file-inp-back-${it.id}`);
                            inpBack?.click();
                          }}
                          className="border border-dashed p-1.5 rounded-lg text-center flex flex-col items-center justify-center cursor-pointer hover:border-[#7C4DFF]/50 transition-all bg-[#070B1A] min-h-[50px] relative overflow-hidden"
                        >
                          <input
                            type="file"
                            id={`file-inp-back-${it.id}`}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) uploadFormFileBack(idx, f);
                            }}
                            accept="image/*,application/pdf"
                          />
                          {it.previewBack ? (
                            <div className="flex items-center gap-2 text-left w-full p-0.5">
                              <SafeThumbnail
                                src={it.previewBack}
                                fileName={it.fileBack ? it.fileBack.name : it.preSavedFileNameBack}
                                file={it.fileBack}
                                className="w-8 h-8 rounded border border-[#7C4DFF]/25 shrink-0"
                                imgClassName="w-full h-full object-cover rounded"
                                fallbackText={it.bahan?.substring(0, 2).toUpperCase() || "IMG"}
                                alt="preview back"
                              />
                              <div className="overflow-hidden flex-1">
                                <p className="text-[9.5px] font-black text-white truncate">
                                  {it.fileBack ? it.fileBack.name : it.preSavedFileNameBack || "REUSED_BELAKANG.PNG"}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="text-center py-1">
                              <i className="fas fa-image text-xs text-[#94A3B8]/40 mb-0.5 block"></i>
                              <span className="text-[9.5px] font-bold text-[#94A3B8]/80 block">Unggah Sisi Belakang</span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Input configurations details form */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="text-[9px] text-[#94A3B8]/70 block mb-0.5 font-bold">Bahan</label>
                        <select
                          value={it.bahan}
                          onChange={(e) => {
                            const copy = [...formItems];
                            copy[idx].bahan = e.target.value;
                            if (e.target.value === "Manual") {
                              copy[idx].isLayoutKertas = true;
                            }
                            setFormItems(copy);
                          }}
                          className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-xs py-1 px-2 rounded-lg outline-none text-[#94A3B8] focus:border-[#7C4DFF]"
                          required
                        >
                          {it.isLayoutKertas ? (
                            <option value="Manual">Isi Manual...</option>
                          ) : (
                            <>
                              <option value="">Pilih...</option>
                              {it.type === "Digital A3+" ? (
                                <>
                                  <option value="Kromo">Kromo (Licin)</option>
                                  <option value="Glossy">Glossy (Kilap)</option>
                                  <option value="Matte">Matte (Doff)</option>
                                  <option value="Transparan">Transparan</option>
                                </>
                              ) : (
                                <>
                                  <option value="Flexi 280gr">Flexi 280gr</option>
                                  <option value="Flexi 340gr">Flexi 340gr</option>
                                  <option value="Flexi 380gr">Flexi 380gr</option>
                                  <option value="Flexi 440gr">Flexi 440gr</option>
                                  <option value="Sticker Vinyl">Sticker Vinyl</option>
                                  <option value="Stiker Vinyl Cina">Stiker Vinyl Cina</option>
                                  <option value="Stiker Vinyl Ritrama">Stiker Vinyl Ritrama</option>
                                  <option value="Stiker Vinyl Cina + Laminasi Glossy">Stiker Vinyl Cina + Laminasi Glossy</option>
                                  <option value="Stiker Vinyl Cina + Laminasi Doff">Stiker Vinyl Cina + Laminasi Doff</option>
                                  <option value="Stiker Vinyl Ritrama + Laminasi Glossy">Stiker Vinyl Ritrama + Laminasi Glossy</option>
                                  <option value="Stiker Vinyl Ritrama + Laminasi Doff">Stiker Vinyl Ritrama + Laminasi Doff</option>
                                </>
                              )}
                              <option value="Manual">Isi Manual...</option>
                            </>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="text-[9px] text-[#94A3B8]/70 block mb-0.5 font-bold">
                          QTY {it.type === "Digital A3+" ? "(Lbr)" : "(Pcs)"}
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={it.qty}
                          onChange={(e) => {
                            const copy = [...formItems];
                            copy[idx].qty = Math.max(1, parseInt(e.target.value, 10) || 1);
                            setFormItems(copy);
                          }}
                          className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-xs py-1 px-2 rounded-lg outline-none text-center font-bold text-white font-mono focus:border-[#7C4DFF]"
                        />
                      </div>
                    </div>

                    {it.bahan === "Manual" && (
                      <input
                        type="text"
                        value={it.bahanManual}
                        onChange={(e) => {
                          const copy = [...formItems];
                          copy[idx].bahanManual = e.target.value;
                          setFormItems(copy);
                        }}
                        className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-xs py-1 px-2 rounded-lg uppercase outline-none text-white focus:border-[#7C4DFF]"
                        placeholder="Tulis nama bahan manual..."
                        required
                      />
                    )}

                    {/* Dimensions width height */}
                    {!isOfflineOrdPdf(it) && (
                      <div>
                        <label className="text-[9px] text-[#94A3B8]/70 block mb-0.5 font-bold">
                          Ukuran {it.type === "Digital A3+" ? "MiliMeter (mm)" : "CentiMeter (cm)"}
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            disabled={it.polaPotong === "Custom"}
                            value={it.polaPotong === "Custom" ? "" : it.width}
                            onChange={(e) => {
                              const copy = [...formItems];
                              copy[idx].width = parseFloat(e.target.value) || 0;
                              setFormItems(copy);
                            }}
                            className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-xs py-1 px-2 rounded-lg text-center text-white font-mono focus:border-[#7C4DFF] disabled:opacity-40 disabled:bg-[#0E1325]"
                            placeholder={it.polaPotong === "Custom" ? "Pola" : "Lebar"}
                            required={it.polaPotong !== "Custom"}
                          />
                          <span className="text-[#94A3B8]/40 text-[9px] font-black">×</span>
                          <input
                            type="number"
                            disabled={it.polaPotong === "Custom"}
                            value={it.polaPotong === "Custom" ? "" : it.height}
                            onChange={(e) => {
                              const copy = [...formItems];
                              copy[idx].height = parseFloat(e.target.value) || 0;
                              setFormItems(copy);
                            }}
                            className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-xs py-1 px-2 rounded-lg text-center text-white font-mono focus:border-[#7C4DFF] disabled:opacity-40 disabled:bg-[#0E1325]"
                            placeholder={it.polaPotong === "Custom" ? "Pola" : "Tinggi"}
                            required={it.polaPotong !== "Custom"}
                          />
                        </div>
                      </div>
                    )}
 
                    {/* Pola potong stiker layout */}
                    {it.type === "Digital A3+" && !it.isLayoutKertas && !isOfflineOrdPdf(it) && (
                      <div>
                        <label className="text-[9px] text-[#94A3B8]/70 block mb-0.5 font-bold">Pola Potongan</label>
                        <select
                          value={it.polaPotong}
                          onChange={(e) => {
                            const copy = [...formItems];
                            copy[idx].polaPotong = e.target.value;
                            setFormItems(copy);
                          }}
                          className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-xs py-1 px-2 rounded-lg outline-none cursor-pointer text-[#94A3B8] focus:border-[#7C4DFF]"
                          required
                        >
                          <option value="Kotak">Kotak (Normal)</option>
                          <option value="Bulat">Bulat (Lingkaran)</option>
                          <option value="Custom">Custom Pola (Butuh file CDR)</option>
                        </select>
 
                        {it.polaPotong === "Custom" && (
                          <input
                            type="text"
                            value={it.polaPotongCustom}
                            onChange={(e) => {
                              const copy = [...formItems];
                              copy[idx].polaPotongCustom = e.target.value;
                              setFormItems(copy);
                            }}
                            className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-xs py-1 px-2 rounded-lg outline-none mt-1 text-white focus:border-[#7C4DFF]"
                            placeholder="Misal: Pola Bintang, Oval, Custom Pola..."
                            required
                          />
                        )}
                      </div>
                    )}

                    {/* Offline Ord PDF Mode custom fields */}
                    {isOfflineOrdPdf(it) && (
                      <div className="space-y-2 mt-2 bg-[#0E1325]/50 border border-[#7C4DFF]/15 p-2.5 rounded-lg text-left">
                        <label className="flex items-center gap-2 cursor-pointer group select-none">
                          <input
                            type="checkbox"
                            checked={!!it.hasPisauPola}
                            onChange={(e) => {
                              const copy = [...formItems];
                              copy[idx].hasPisauPola = e.target.checked;
                              setFormItems(copy);
                            }}
                            className="h-3.5 w-3.5 rounded border-[#7C4DFF]/30 bg-[#131A30] text-[#7C4DFF] focus:ring-[#7C4DFF] cursor-pointer"
                          />
                          <span className="text-[10px] text-slate-200 group-hover:text-white font-bold">
                            Dengan Pisau Pola (Butuh Cutting)
                          </span>
                        </label>

                        {it.hasPisauPola && (
                          <div className="space-y-1.5 animate-fadeIn mt-1">
                            <label className="text-[9.5px] text-[#94A3B8]/80 block font-bold">File Pisau Pola (.CDR / .PDF / .AI)</label>
                            <div
                              onClick={() => {
                                const inpPola = document.getElementById(`pola-file-inp-${it.id}`);
                                inpPola?.click();
                              }}
                              className="border border-dashed border-[#7C4DFF]/30 p-2 rounded-xl text-center flex flex-col items-center justify-center cursor-pointer hover:border-[#7C4DFF] transition bg-[#070B1A] min-h-[50px] relative overflow-hidden group"
                            >
                              <input
                                type="file"
                                id={`pola-file-inp-${it.id}`}
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    const copy = [...formItems];
                                    copy[idx].filePisauPola = f;
                                    if (f.type.startsWith("image/")) {
                                      copy[idx].previewPisauPola = URL.createObjectURL(f);
                                    } else {
                                      copy[idx].previewPisauPola = `https://placehold.co/48x48/1e293b/94a3b8?text=${f.name
                                        .split(".")
                                        .pop()
                                        ?.toUpperCase()}`;
                                    }
                                    setFormItems(copy);
                                  }
                                }}
                                accept=".cdr,.pdf,.ai,.eps"
                              />
                              {(it.filePisauPola || it.preSavedUrlPisauPola) ? (
                                <div className="flex items-center gap-2 text-left w-full p-0.5">
                                  <div className="w-8 h-8 rounded bg-[#131A30] border border-[#7C4DFF]/15 flex items-center justify-center text-[10px] font-extrabold text-indigo-400 shrink-0 uppercase font-mono">
                                    {(it.filePisauPola ? it.filePisauPola.name : it.preSavedFileNamePisauPola || "PISAU").split(".").pop()}
                                  </div>
                                  <div className="overflow-hidden flex-1">
                                    <p className="text-[9.5px] font-black text-white truncate">
                                      {it.filePisauPola ? it.filePisauPola.name : it.preSavedFileNamePisauPola || "PISAU_POLA.CDR"}
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <div className="text-center py-1">
                                  <i className="fas fa-scissors text-xs text-[#94A3B8]/40 mb-0.5 group-hover:scale-110 group-hover:text-[#5B8CFF] transition duration-300 block"></i>
                                  <span className="text-[9px] font-black text-[#94A3B8]/70 block">Pilih File CDR / PDF / AI</span>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="text-[9px] text-[#94A3B8]/70 block mb-0.5 font-bold">Notes (Opsional)</label>
                      <textarea
                        value={it.notes}
                        onChange={(e) => {
                          const copy = [...formItems];
                          copy[idx].notes = e.target.value;
                          setFormItems(copy);
                        }}
                        rows={1}
                        className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 text-xs py-1 px-2 rounded-lg outline-none resize-none text-[#94A3B8] focus:border-[#7C4DFF]"
                        placeholder="Catatan pengerjaan stiker..."
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {formItems.length > 0 && (
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-violet-950">
          <button
            type="button"
            onClick={() => setFormItems([])}
            className="border border-violet-850/40 text-purple-200 hover:bg-violet-950/20 px-4 py-2 rounded-xl font-bold text-xs transition-all hover:scale-102 active:scale-95 cursor-pointer"
          >
            Reset Form
          </button>
          <button
            type="submit"
            className="bg-gradient-to-r from-[#7C4DFF] via-[#5B8CFF] to-[#7C4DFF] text-white px-6 py-2.5 rounded-xl font-black text-xs shadow-lg shadow-[#7C4DFF]/30 transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer hover:scale-[1.01] hover-glow-effect bg-size-200"
          >
            <i className="fas fa-save animate-bounce text-[#7C4DFF]/25 text-[11px]"></i> Simpan Order & Unggah File
          </button>
        </div>
      )}
    </form>
  );
}
