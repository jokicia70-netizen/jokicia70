import React, { useState, useEffect } from "react";
import { sb } from "../supabase";
import { Order, OrderItem, Customer, SupportingApp, DownloadHistoryItem } from "../types";

// Import Shared Helpers
import { getPriorityLevel, sortOrdersByPriority, isOrderCompleted } from "../utils/orderHelpers";
import { apiFetch } from "../utils/api";

// Import Modular Tab Components
import EntriOrderTab from "./EntriOrderTab";
import WorkflowWorkspaceTab from "./WorkflowWorkspaceTab";
import DashboardTab from "./DashboardTab";
import ArsipTab from "./ArsipTab";
import BankCustomerTab from "./BankCustomerTab";
import SupportingAppsTab from "./SupportingAppsTab";

export default function OrderManagement() {
  // Tabs routing State
  const [activeTab, setActiveTab] = useState<string>("entri-order");

  // System Notification & Dialog States
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loaderMessage, setLoaderMessage] = useState<string>("Memuat...");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [notification, setNotification] = useState<{ title: string; message: string } | null>(null);
  const [confirmation, setConfirmation] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);
  const [passwordPrompt, setPasswordPrompt] = useState<{ message: string; requiredPassword?: string; onValid: () => void } | null>(null);
  const [adminPasswordInput, setAdminPasswordInput] = useState<string>("");

  // Download log states
  const [isDownloadOpen, setIsDownloadOpen] = useState<boolean>(false);
  const [downloadLogs, setDownloadLogs] = useState<DownloadHistoryItem[]>([]);
  const [downloadedUrls, setDownloadedUrls] = useState<Record<string, boolean>>({});

  // Image zoom modal
  const [zoomedImageSrc, setZoomedImageSrc] = useState<string | null>(null);

  // Storage targets stats
  const [isR2Configured, setIsR2Configured] = useState<boolean>(false);

  // Settings drawers states
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [backendUrlInput, setBackendUrlInput] = useState<string>("");
  const [sbUrlInput, setSbUrlInput] = useState<string>("");
  const [sbKeyInput, setSbKeyInput] = useState<string>("");
  const [r2AccountIdInput, setR2AccountIdInput] = useState<string>("");
  const [r2AccessKeyIdInput, setR2AccessKeyIdInput] = useState<string>("");
  const [r2SecretAccessKeyInput, setR2SecretAccessKeyInput] = useState<string>("");
  const [r2BucketNameInput, setR2BucketNameInput] = useState<string>("");

  // Active sync endpoints test status
  const [sbTestStatus, setSbTestStatus] = useState<{ loading: boolean; success: boolean | null; error: string | null }>({
    loading: false,
    success: null,
    error: null,
  });
  const [r2TestStatus, setR2TestStatus] = useState<{ loading: boolean; success: boolean | null; error: string | null }>({
    loading: false,
    success: null,
    error: null,
  });

  // Main collections loaded from Supabase Cloud
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [supportingApps, setSupportingApps] = useState<SupportingApp[]>([]);

  // Shared Tab States
  const [formItems, setFormItems] = useState<any[]>([]);
  const [customerSelection, setCustomerSelection] = useState<string>("none");
  const [selectedCustomerIdForView, setSelectedCustomerIdForView] = useState<string | null>(null);
  const [selectedApp, setSelectedApp] = useState<SupportingApp | null>(null);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  const ADMIN_PASSWORD = "hapusdata123";

  // Navigation config
  const navTabs = [
    { id: "entri-order", label: "Entri Order Baru", icon: "fa-plus-circle" },
    { id: "tim-layout", label: "Tim Layout", icon: "fa-compass" },
    { id: "tim-print", label: "Tim Print", icon: "fa-print" },
    { id: "tim-cutting", label: "Tim Potong", icon: "fa-cut" },
    { id: "tim-qc", label: "Tim QC & Packing", icon: "fa-clipboard-check" },
    { id: "dashboard", label: "Daftar Pekerjaan", icon: "fa-table-list" },
    { id: "arsip", label: "Arsip Order", icon: "fa-box-archive" },
  ];

  // Live timer interval loop
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  // Shared Helper Handlers
  const handleAutoloadCustomerItem = (savedItem: any) => {
    const defaultData = {
      id: Math.random().toString(),
      type: savedItem.type,
      bahan: savedItem.bahan,
      bahanManual: savedItem.bahanManual || "",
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
    };
    setFormItems([...formItems, defaultData]);
    showToast("Autoload Sukses!", `Item '${savedItem.fileName}' telah dimuat ke entri order.`);
  };

  const uploadSupportingApp = async (name: string, htmlContent: string) => {
    const newApp: SupportingApp = {
      id: "app-" + Math.random().toString().substring(2, 10),
      name: name,
      html_content: htmlContent,
      created_at: new Date().toISOString()
    };
    const nextList = [...supportingApps, newApp];
    setSupportingApps(nextList);
    localStorage.setItem("SUPPORTING_APPS", JSON.stringify(nextList));
    setSelectedApp(newApp);

    try {
      const { error } = await sb.from("supporting_apps").upsert(newApp);
      if (error) throw error;
      showToast("App Berhasil Ditambahkan!", `Alat bantu "${name}" berhasil diunggah.`);
    } catch (e: any) {
      console.warn("Supabase save apps failed", e);
      showToast("App Tersimpan Lokal", `Alat bantu "${name}" berhasil disimpan.`);
      showAlert("Peringatan Database", `Masalah sinkronisasi database: ${e.message || "Tabel tidak ditemukan/belum dibuat"}. Selesaikan penyesuaian SQL.`);
    }
  };

  const deleteSupportingApp = (id: string, name: string) => {
    setPasswordPrompt({
      message: `Tindakan ini akan menghapus modul alat bantu "${name}" secara permanen. Harap masukkan kata sandi konfirmasi:`,
      requiredPassword: "hapusdata",
      onValid: async () => {
        const nextList = supportingApps.filter((a) => a.id !== id);
        setSupportingApps(nextList);
        localStorage.setItem("SUPPORTING_APPS", JSON.stringify(nextList));
        if (selectedApp?.id === id) {
          setSelectedApp(null);
        }
        try {
          const { error } = await sb.from("supporting_apps").delete().eq("id", id);
          if (error) throw error;
          showToast("Aplikasi Dihapus!", `Alat bantu "${name}" berhasil dihapus.`);
        } catch (err: any) {
          console.warn("Supabase delete failed", err);
          showToast("Aplikasi Dihapus!", `Alat bantu "${name}" dibersihkan local.`);
          showAlert("Peringatan Database", `Gagal menghapus data di Supabase: ${err.message || "Tabel error"}`);
        }
      }
    });
  };

  const handleClearAllHistory = () => {
    setPasswordPrompt({
      message: "Tindakan ini menghapus seluruh antrean order selesai di arsip secara permanen dari database. Harap masukkan kata sandi konfirmasi:",
      requiredPassword: "hapusdata",
      onValid: async () => {
        setIsLoading(true);
        setLoaderMessage("Mengosongkan arsip...");
        try {
          const archived = orders.filter((o) => isOrderCompleted(o));
          for (const o of archived) {
            await sb.from("orders").delete().eq("id", o.id);
          }
          await fetchOrders();
          showToast("Arsip Dibersihkan!", "Seluruh antrean selesai berhasil dibersihkan.");
        } catch (err: any) {
          showAlert("Gagal", err.message || "Gagal mengosongkan arsip.");
        } finally {
          setIsLoading(false);
        }
      }
    });
  };

  const handleClearPeriodSelected = (year: number, month: number) => {
    const monthName = new Date(year, month).toLocaleString("id", { month: "long", year: "numeric" });
    setPasswordPrompt({
      message: `Tindakan ini menghapus seluruh order selesai pada periode ${monthName} secara permanen. Harap masukkan kata sandi konfirmasi:`,
      requiredPassword: "hapusdata",
      onValid: async () => {
        setIsLoading(true);
        setLoaderMessage(`Menghapus arsip ${monthName}...`);
        try {
          const archived = orders.filter((o) => {
            const dateObj = new Date(o.created_at);
            const isMatchPeriod = dateObj.getFullYear() === year && dateObj.getMonth() === month;
            const isSelesai = isOrderCompleted(o);
            return isMatchPeriod && isSelesai;
          });

          for (const o of archived) {
            await sb.from("orders").delete().eq("id", o.id);
          }
          await fetchOrders();
          showToast("Periode Bersih!", `Antrean stiker selesai untuk periode ${monthName} berhasil dibersihkan.`);
        } catch (err: any) {
          showAlert("Gagal", err.message || "Gagal.");
        } finally {
          setIsLoading(false);
        }
      }
    });
  };

  // Load local configurations and initial status on boot
  useEffect(() => {
    fetchOrders();
    fetchCustomersFromSupabase();
    fetchSupportingAppsFromSupabase();

    // Check CF R2 status
    apiFetch("/api/settings/r2")
      .then((res) => res.json())
      .then(async (data) => {
        if (data.r2Configured) {
          setIsR2Configured(true);
        } else {
          // Rehydrate with local credentials if available
          const localId = localStorage.getItem("SETTINGS_R2_ACCOUNT_ID");
          const localAccessKey = localStorage.getItem("SETTINGS_R2_ACCESS_KEY_ID");
          const localSecretKey = localStorage.getItem("SETTINGS_R2_SECRET_ACCESS_KEY");
          const localBucket = localStorage.getItem("SETTINGS_R2_BUCKET_NAME") || "percetakan-storage";

          if (localId && localAccessKey && localSecretKey) {
            try {
              const res = await apiFetch("/api/settings/r2", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  accountId: localId.trim(),
                  accessKeyId: localAccessKey.trim(),
                  secretAccessKey: localSecretKey.trim(),
                  bucketName: localBucket.trim(),
                }),
              });
              if (res.ok) {
                setIsR2Configured(true);
              }
            } catch (_) {}
          }
        }
      })
      .catch(() => {
        setIsR2Configured(false);
      });

    // Hydrate download history
    const logs = localStorage.getItem("downloadHistory");
    if (logs) setDownloadLogs(JSON.parse(logs));
    const marks = localStorage.getItem("downloadedUrls");
    if (marks) setDownloadedUrls(JSON.parse(marks));
  }, []);

  // Set real-time real dynamic database listeners
  useEffect(() => {
    const sub = sb
      .channel("live-orders-channel")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        fetchOrders();
      })
      .subscribe();

    const storageHandler = (e: StorageEvent) => {
      if (e.key === "layoutTaskComplete" && e.newValue) {
        try {
          const payload = JSON.parse(e.newValue);
          if (payload && payload.orderId && payload.itemId) {
            handleLayoutCallback(payload.orderId, payload.itemId, payload.layoutUrl || "", payload.itemUniqueId, payload.isOutdoor);
          }
        } catch {
          // ignore
        } finally {
          localStorage.removeItem("layoutTaskComplete");
        }
      }
    };
    window.addEventListener("storage", storageHandler);

    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("layout_complete_channel");
      bc.onmessage = (e) => {
        const payload = e.data;
        if (payload && payload.orderId && payload.itemId) {
          handleLayoutCallback(payload.orderId, payload.itemId, payload.layoutUrl || "", payload.itemUniqueId, payload.isOutdoor);
        }
      };
    } catch (_) {}

    const focusHandler = () => fetchOrders();
    window.addEventListener("focus", focusHandler);

    return () => {
      sub.unsubscribe();
      window.removeEventListener("storage", storageHandler);
      window.removeEventListener("focus", focusHandler);
      if (bc) {
        try {
          bc.close();
        } catch (_) {}
      }
    };
  }, [orders]);

  // DB Sync Functions
  const fetchOrders = async () => {
    try {
      const { data, error } = await sb.from("orders").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      setOrders(data || []);
    } catch (err: any) {
      console.warn("Supabase load error.", err);
    }
  };

  const fetchCustomersFromSupabase = async () => {
    try {
      const { data, error } = await sb.from("customers").select("*").order("name", { ascending: true });
      if (error) throw error;
      if (data && data.length > 0) {
        setCustomers(data);
        localStorage.setItem("BANK_KASTEMER", JSON.stringify(data));
      } else {
        const raw = localStorage.getItem("BANK_KASTEMER");
        if (raw) {
          setCustomers(JSON.parse(raw));
        }
      }
    } catch (_) {
      const raw = localStorage.getItem("BANK_KASTEMER");
      if (raw) setCustomers(JSON.parse(raw));
    }
  };

  const syncSingleCustomerToSupabase = async (cust: Customer) => {
    try {
      const { error } = await sb.from("customers").upsert({
        id: cust.id,
        name: cust.name,
        items: cust.items,
        created_at: cust.created_at,
      });
      if (error) throw error;
    } catch (e: any) {
      console.warn("Supabase customer sync failed:", e.message || e);
    }
  };

  const deleteCustomerFromSupabase = async (id: string) => {
    try {
      const { error } = await sb.from("customers").delete().eq("id", id);
      if (error) throw error;
    } catch (e: any) {
      console.warn("Supabase customer delete failed:", e.message || e);
    }
  };

  const fetchSupportingAppsFromSupabase = async () => {
    try {
      const { data, error } = await sb
        .from("supporting_apps")
        .select("*")
        .order("name", { ascending: true });
      if (error) throw error;
      if (data && data.length > 0) {
        setSupportingApps(data);
        localStorage.setItem("SUPPORTING_APPS", JSON.stringify(data));
      } else {
        const raw = localStorage.getItem("SUPPORTING_APPS");
        if (raw) setSupportingApps(JSON.parse(raw));
      }
    } catch (_) {
      const raw = localStorage.getItem("SUPPORTING_APPS");
      if (raw) setSupportingApps(JSON.parse(raw));
    }
  };

  // Robust upload helper with exponential retry backoff
  const uploadFileWithRetry = async (
    file: File,
    bucket: string,
    filename: string,
    maxRetries = 3,
    initialDelayMs = 1000
  ): Promise<{ url: string; success: boolean; filename: string }> => {
    let attempts = 0;
    while (attempts < maxRetries) {
      try {
        attempts++;
        const formData = new FormData();
        formData.append("file", file, filename);

        const response = await apiFetch(`/api/upload?bucket=${bucket}&filename=${encodeURIComponent(filename)}`, {
          method: "POST",
          body: formData,
        });

        const textResponse = await response.text();
        let result: any = null;
        try {
          result = JSON.parse(textResponse);
        } catch (_) {
          throw new Error(`Server response is not JSON (Status: ${response.status})`);
        }

        if (!response.ok) {
          throw new Error(result?.error || `Errors: ${response.status}`);
        }

        return result;
      } catch (err: any) {
        if (attempts >= maxRetries) throw err;
        const delay = initialDelayMs * Math.pow(2, attempts - 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    throw new Error("Gagal mengunggah file setelah beberapa percobaan.");
  };

  // Upload Manual overlays
  const triggerManualWorkflowUpload = async (
    file: File,
    stage: "layout" | "cutting",
    orderId: string,
    itemFileName: string,
    itemUniqueId?: string
  ) => {
    setIsLoading(true);
    setLoaderMessage(`Mengunggah file manual stiker (${stage})...`);
    try {
      const parentOrder = orders.find((o) => o.id === orderId);
      if (!parentOrder) return;

      const ext = file.name.split(".").pop();
      const baseNo = parentOrder.orderNumber;
      const bucket = stage === "layout" ? "layouts" : "cutting-files";
      const marker = stage === "layout" ? "SIAPCETAK" : "POLACUTTING";
      const cleanDesign = itemFileName.split(".")[0];
      const uniqueSuffix = itemUniqueId ? `_${itemUniqueId.slice(-6)}` : "";
      const finalFilename = `${baseNo}_${cleanDesign}${uniqueSuffix}_${marker}.${ext}`.toUpperCase();

      const fileResult = await uploadFileWithRetry(file, bucket, finalFilename);

      const isFileNameMatch = (dbName: string, queryName: string): boolean => {
        if (!dbName || !queryName) return false;
        const n1 = dbName.trim().toLowerCase();
        const n2 = queryName.trim().toLowerCase();
        if (n1 === n2) return true;
        try {
          if (decodeURIComponent(n1) === decodeURIComponent(n2)) return true;
        } catch (_) {}
        return n1.replace(/[^a-z0-9]/g, "") === n2.replace(/[^a-z0-9]/g, "");
      };

      let matched = false;
      let updatedItems = parentOrder.items.map((it: any) => {
        if (itemUniqueId && it.id === itemUniqueId) {
          matched = true;
          return {
            ...it,
            layoutItemUrl: stage === "layout" ? fileResult.url : it.layoutItemUrl,
            cuttingFileUrl: stage === "cutting" ? fileResult.url : it.cuttingFileUrl,
          };
        }
        if (!itemUniqueId && isFileNameMatch(it.fileName, itemFileName)) {
          matched = true;
          return {
            ...it,
            layoutItemUrl: stage === "layout" ? fileResult.url : it.layoutItemUrl,
            cuttingFileUrl: stage === "cutting" ? fileResult.url : it.cuttingFileUrl,
          };
        }
        return it;
      });

      if (!matched) {
        // Fallback: update any pending
        const pending = parentOrder.items.find((it) => it.statusLayout === "Pending");
        if (pending) {
          updatedItems = parentOrder.items.map((it) => {
            if (it.fileName === pending.fileName) {
              return {
                ...it,
                layoutItemUrl: stage === "layout" ? fileResult.url : it.layoutItemUrl,
                cuttingFileUrl: stage === "cutting" ? fileResult.url : it.cuttingFileUrl,
              };
            }
            return it;
          });
        }
      }

      await updateOrderDataInDb(orderId, updatedItems);
      showToast("Sukses!", `File ${stage} manual stiker berhasil diunggah.`);
    } catch (err: any) {
      showAlert("Error Manual Upload", err.message || "Gagal menyimpan file manual.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLayoutCallback = async (orderId: string, itemFileName: string, layoutUrl: string, itemUniqueId?: string, isOutdoor?: boolean) => {
    setIsLoading(true);
    setLoaderMessage("Menerima respons layout...");
    try {
      const targetOrder = orders.find((o) => o.id === orderId);
      if (!targetOrder) return;

      const updatedItems = targetOrder.items.map((it: any) => {
        const isMatch = (itemUniqueId && it.id === itemUniqueId) || 
          (!itemUniqueId && (it.fileName === itemFileName || it.fileName.includes(itemFileName) || itemFileName.includes(it.fileName)));
        
        if (isMatch) {
          if (isOutdoor) {
            return {
              ...it,
              statusLayout: "Selesai",
              statusPrint: "Tidak Perlu",
              statusCutting: "Tidak Perlu",
              statusQC: "Pending"
            };
          } else {
            return { ...it, layoutItemUrl: layoutUrl };
          }
        }
        return it;
      });

      const { error } = await sb.from("orders").update({ items: updatedItems }).eq("id", orderId);
      if (error) throw error;
      await fetchOrders();

      showToast("Tugas Selesai!", `Hasil setup layout ${itemFileName} berhasil disimpan.`);
    } catch (err: any) {
      showAlert("Gagal Menerima data", err.message || "Gagal.");
    } finally {
      setIsLoading(false);
    }
  };

  const updateOrderDataInDb = async (orderId: string, updatedItems: OrderItem[]) => {
    setIsLoading(true);
    setLoaderMessage("Menyimpan status pekerjaan...");
    try {
      const { error } = await sb.from("orders").update({ items: updatedItems }).eq("id", orderId);
      if (error) throw error;
      await fetchOrders();
      showToast("Berhasil", "Status tahapan pengerjaan stiker berhasil diperbarui.");
    } catch (err: any) {
      showAlert("Error DB", err.message || "Gagal.");
    } finally {
      setIsLoading(false);
    }
  };

  // Helper filename creator
  const getFormattedDownloadName = (item: OrderItem, oNo: string, fileType: "original" | "layout" | "cutting") => {
    const sanitize = (str: string) => str.replace(/[^a-zA-Z0-9-]/g, "_");
    const labelBahan = sanitize(item.bahan);
    
    let sheets = item.qty;
    let unit = item.type === "Outdoor" ? "PCS" : "LBR";

    if (item.isLayoutKertas) {
      unit = "LBR"; // Kertas always LBR (sheets)
      if ((item as any).layoutSheetsNeeded) {
        sheets = (item as any).layoutSheetsNeeded;
      } else {
        // Fallback dynamic estimator
        let cmW = 14.8;
        let cmH = 21;
        const matchSize = (item.ukuran || "").match(/(\d+[\.,]?\d*)\s*[x\*]\s*(\d+[\.,]?\d*)/);
        if (matchSize) {
          cmW = parseFloat(matchSize[1].replace(",", "."));
          cmH = parseFloat(matchSize[2].replace(",", "."));
        }
        
        // Sheet area is 310x470 mm
        const colsP = Math.floor(31.0 / (cmW || 1)) || 1;
        const rowsP = Math.floor(47.0 / (cmH || 1)) || 1;
        const totalP = colsP * rowsP;

        const colsL = Math.floor(31.0 / (cmH || 1)) || 1;
        const rowsL = Math.floor(47.0 / (cmW || 1)) || 1;
        const totalL = colsL * rowsL;

        const fitsPerSheet = Math.max(totalP, totalL, 1);
        sheets = Math.ceil(item.qty / fitsPerSheet);
      }
    }

    const dim = item.ukuran.replace(/[^0-9x-]/gi, "");
    const safeOrder = sanitize(oNo);

    let originUrl = item.fileURL;
    if (fileType === "layout") originUrl = item.layoutItemUrl || "";
    if (fileType === "cutting") originUrl = item.cuttingFileUrl || "";

    const ext = originUrl ? originUrl.split(".").pop()?.split("?")[0] || "bin" : "bin";
    const uniquePart = item.id ? `_${item.id.slice(-6)}` : "";
    return `${labelBahan}_${sheets}${unit}_${dim}_${safeOrder}${uniquePart}_${fileType.toUpperCase()}.${ext}`;
  };

  // File downloads stream handler
  const handleFileDownload = async (
    url: string,
    dname: string,
    orderNumber: string,
    orderId?: string,
    itemId?: string,
    fileType?: "original" | "layout" | "cutting"
  ) => {
    setIsLoading(true);
    setLoaderMessage("Mengunduh file dari storage server...");
    try {
      // Use proxy download endpoint to guarantee no cross-origin errors or corrupted downloads
      const res = await apiFetch(`/api/download?url=${encodeURIComponent(url)}`);
      if (!res.ok) throw new Error("File not found on R2");
      const blob = await res.blob();
      const diskUrl = window.URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = diskUrl;
      a.download = dname;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(diskUrl);
      a.remove();

      const newDUrl = { ...downloadedUrls, [url]: true };
      setDownloadedUrls(newDUrl);
      localStorage.setItem("downloadedUrls", JSON.stringify(newDUrl));

      const newLogs = [
        { url, fileName: dname, orderNumber, date: new Date().toISOString() },
        ...downloadLogs.slice(0, 19),
      ];
      setDownloadLogs(newLogs);
      localStorage.setItem("downloadHistory", JSON.stringify(newLogs));

      // Sync status with database if tracking info is present
      if (orderId && itemId && fileType) {
        const targetOrder = orders.find((o) => o.id === orderId);
        if (targetOrder) {
          const updatedItems = targetOrder.items.map((it) => {
            const matchesId = it.id && itemId ? it.id === itemId : false;
            const matchesFileName = it.fileName === itemId;
            if (matchesId || matchesFileName) {
              if (fileType === "original") return { ...it, isDesignDownloaded: true };
              if (fileType === "layout") return { ...it, isLayoutDownloaded: true };
              if (fileType === "cutting") return { ...it, isCuttingDownloaded: true };
            }
            return it;
          });

          const { error } = await sb.from("orders").update({ items: updatedItems }).eq("id", orderId);
          if (!error) {
            await fetchOrders();
          }
        }
      }
    } catch (_) {
      showAlert("Gagal Download", "Gagal mengunduh file dari storage server.");
    } finally {
      setIsLoading(false);
    }
  };

  // Safe delete handler with password bypass
  const handleAdminDelete = (orderId: string, orderName: string, isFromArsip = false) => {
    setPasswordPrompt({
      message: `Tindakan ini akan mengikis semua rekam jejak file dan data order "${orderName}" secara permanen dari database. Harap masukkan kata sandi konfirmasi:`,
      requiredPassword: "hapusdata",
      onValid: async () => {
        setIsLoading(true);
        setLoaderMessage("Menghapus data order...");
        try {
          const { error } = await sb.from("orders").delete().eq("id", orderId);
          if (error) throw error;
          await fetchOrders();
          showToast("Sukses Terhapus!", `Data order "${orderName}" berhasil dibersihkan.`);
        } catch (err: any) {
          showAlert("Gagal Hapus", err.message || "Gagal.");
        } finally {
          setIsLoading(false);
        }
      },
    });
  };

  // Connection tests
  const testSupabaseConnection = async () => {
    const raw = sbUrlInput.trim();
    if (!raw || !sbKeyInput.trim()) {
      setSbTestStatus({ loading: false, success: false, error: "Lengkapi isian terlebih dahulu." });
      return;
    }
    const cleaned = raw.replace(/\/+$/, "").replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
    setSbUrlInput(cleaned);

    setSbTestStatus({ loading: true, success: null, error: null });
    try {
      const { createClient } = await import("@supabase/supabase-js");
      const testClient = createClient(cleaned, sbKeyInput.trim());
      const { error } = await testClient.from("orders").select("id").limit(1);

      if (error && error.code !== "PGRST116") {
        throw error;
      }
      setSbTestStatus({ loading: false, success: true, error: null });
    } catch (err: any) {
      setSbTestStatus({ loading: false, success: false, error: err.message || "Gagal terhubung." });
    }
  };

  const testR2Connection = async () => {
    if (!r2AccountIdInput.trim() || !r2AccessKeyIdInput.trim() || !r2BucketNameInput.trim()) {
      setR2TestStatus({ loading: false, success: false, error: "Isi data konfigurasi terlebih dahulu." });
      return;
    }
    // Temporarily save to backend url so fetch interceptor routes properly during testing
    if (backendUrlInput.trim()) {
      localStorage.setItem("SETTINGS_BACKEND_URL", backendUrlInput.trim().replace(/\/+$/, ""));
    }
    setR2TestStatus({ loading: true, success: null, error: null });
    try {
      const localSecret = localStorage.getItem("SETTINGS_R2_SECRET_ACCESS_KEY") || "";
      const isPlaceholder = r2SecretAccessKeyInput === "********" || /^\.+$/.test(r2SecretAccessKeyInput || "");
      const secret = isPlaceholder ? (localSecret || "********") : r2SecretAccessKeyInput.trim();

      const res = await apiFetch("/api/settings/test-r2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: r2AccountIdInput.trim(),
          accessKeyId: r2AccessKeyIdInput.trim(),
          secretAccessKey: secret,
          bucketName: r2BucketNameInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal terhubung.");
      setR2TestStatus({ loading: false, success: true, error: null });
    } catch (err: any) {
      setR2TestStatus({ loading: false, success: false, error: err.message || "Gagal." });
    }
  };

  const openSettings = async () => {
    setPasswordPrompt({
      message: "Silakan masukkan kata sandi konfigurasi untuk mengakses menu Sinkronisasi API & DB:",
      requiredPassword: "ownerpro",
      onValid: async () => {
        const localBackend = localStorage.getItem("SETTINGS_BACKEND_URL") || window.location.origin;
        setBackendUrlInput(localBackend);

        setSbUrlInput(localStorage.getItem("SETTINGS_SUPABASE_URL") || "");
        setSbKeyInput(localStorage.getItem("SETTINGS_SUPABASE_ANON_KEY") || "");
        setSbTestStatus({ loading: false, success: null, error: null });
        setR2TestStatus({ loading: false, success: null, error: null });

        try {
          // Temporarily save so this call works during load if needed
          if (localBackend) {
            localStorage.setItem("SETTINGS_BACKEND_URL", localBackend.trim().replace(/\/+$/, ""));
          }
          const res = await apiFetch("/api/settings/r2");
          const data = await res.json();
          setR2AccountIdInput(data.accountId || localStorage.getItem("SETTINGS_R2_ACCOUNT_ID") || "");
          setR2AccessKeyIdInput(data.accessKeyId || localStorage.getItem("SETTINGS_R2_ACCESS_KEY_ID") || "");
          setR2BucketNameInput(data.bucketName || localStorage.getItem("SETTINGS_R2_BUCKET_NAME") || "percetakan-storage");
          setR2SecretAccessKeyInput(data.hasSecretKey || !!localStorage.getItem("SETTINGS_R2_SECRET_ACCESS_KEY") ? "********" : "");
        } catch (_) {
          setR2AccountIdInput(localStorage.getItem("SETTINGS_R2_ACCOUNT_ID") || "");
          setR2AccessKeyIdInput(localStorage.getItem("SETTINGS_R2_ACCESS_KEY_ID") || "");
          setR2BucketNameInput(localStorage.getItem("SETTINGS_R2_BUCKET_NAME") || "percetakan-storage");
          setR2SecretAccessKeyInput(localStorage.getItem("SETTINGS_R2_SECRET_ACCESS_KEY") ? "********" : "");
        }
        setIsSettingsOpen(true);
      }
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setLoaderMessage("Menyimpan semua konfigurasi...");
    try {
      const backendCleanUrl = backendUrlInput.trim().replace(/\/+$/, "");
      if (backendCleanUrl) {
        localStorage.setItem("SETTINGS_BACKEND_URL", backendCleanUrl);
      } else {
        localStorage.removeItem("SETTINGS_BACKEND_URL");
      }

      const dbUrl = sbUrlInput.trim().replace(/\/+$/, "").replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
      if (dbUrl) {
        localStorage.setItem("SETTINGS_SUPABASE_URL", dbUrl);
      } else {
        localStorage.removeItem("SETTINGS_SUPABASE_URL");
      }
      if (sbKeyInput.trim()) {
        localStorage.setItem("SETTINGS_SUPABASE_ANON_KEY", sbKeyInput.trim());
      } else {
        localStorage.removeItem("SETTINGS_SUPABASE_ANON_KEY");
      }

      if (r2AccountIdInput.trim()) {
        localStorage.setItem("SETTINGS_R2_ACCOUNT_ID", r2AccountIdInput.trim());
      } else {
        localStorage.removeItem("SETTINGS_R2_ACCOUNT_ID");
      }
      if (r2AccessKeyIdInput.trim()) {
        localStorage.setItem("SETTINGS_R2_ACCESS_KEY_ID", r2AccessKeyIdInput.trim());
      } else {
        localStorage.removeItem("SETTINGS_R2_ACCESS_KEY_ID");
      }
      if (r2BucketNameInput.trim()) {
        localStorage.setItem("SETTINGS_R2_BUCKET_NAME", r2BucketNameInput.trim());
      } else {
        localStorage.removeItem("SETTINGS_R2_BUCKET_NAME");
      }

      const secretLocal = localStorage.getItem("SETTINGS_R2_SECRET_ACCESS_KEY") || "";
      const isPlaceholder = r2SecretAccessKeyInput.trim() === "********" || /^\.+$/.test(r2SecretAccessKeyInput.trim() || "");
      const secret = isPlaceholder ? secretLocal : r2SecretAccessKeyInput.trim();
      if (secret) {
        localStorage.setItem("SETTINGS_R2_SECRET_ACCESS_KEY", secret);
      } else {
        localStorage.removeItem("SETTINGS_R2_SECRET_ACCESS_KEY");
      }

      const res = await apiFetch("/api/settings/r2", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: r2AccountIdInput.trim(),
          accessKeyId: r2AccessKeyIdInput.trim(),
          secretAccessKey: secret,
          bucketName: r2BucketNameInput.trim(),
        }),
      });
      if (!res.ok) throw new Error("Gagal menyimpan ke server backend.");

      showToast("Terapkan Konfigurasi", "Memuat ulang aplikasi...");
      setIsSettingsOpen(false);
      setTimeout(() => window.location.reload(), 1200);
    } catch (err: any) {
      showAlert("Gagal", err.message || "Sesuatu error.");
    } finally {
      setIsLoading(false);
    }
  };

  const showToast = (title: string, message: string) => {
    setNotification({ title, message });
  };

  const showAlert = (title: string, message: string) => {
    setNotification({ title, message });
  };

  return (
    <div className="min-h-screen bg-[#070B1A] text-slate-100 flex flex-col font-sans select-none relative overflow-x-hidden p-3 md:p-6 pb-24">
      {/* 1. APP HEADER PORTAL */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#7C4DFF]/20 pb-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#7C4DFF]/15 border border-[#7C4DFF]/35 text-[#7C4DFF] flex items-center justify-center text-lg shadow-lg">
            <i className="fas fa-cubes animate-pulse"></i>
          </div>
          <div>
            <h1 className="font-extrabold text-white text-base tracking-tight leading-none">
              PRINTSYNC WORKSPACE
            </h1>
            <p className="text-[10px] text-[#5B8CFF] font-mono block mt-1 uppercase">
              CLOUD-INTEGRATED LAYOUT & METRIC WORKFLOW v3.2
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap justify-end">
          {/* Menu Eksternal (Split Portal) */}
          <div className="flex items-center gap-1 bg-[#131A30]/50 border border-[#7C4DFF]/15 p-1 rounded-xl shadow-inner">
            <span className="hidden lg:inline-block text-[9px] uppercase tracking-wider font-extrabold text-[#5B8CFF] px-2">
              Akses Luar:
            </span>
            <button
              onClick={() => setActiveTab("bank-customer")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition duration-300 cursor-pointer ${
                activeTab === "bank-customer"
                  ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-extrabold shadow-sm shadow-emerald-500/10"
                  : "bg-transparent border border-transparent text-[#94A3B8] hover:text-white hover:bg-slate-800/40"
              }`}
              title="Kelola Database Template Order Pelanggan"
            >
              <i className="fas fa-address-card text-emerald-400"></i>
              <span>Bank Kastemer</span>
            </button>
            <button
              onClick={() => setActiveTab("supporting-apps")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition duration-300 cursor-pointer ${
                activeTab === "supporting-apps"
                  ? "bg-violet-500/15 border border-violet-500/40 text-violet-300 font-extrabold shadow-sm shadow-violet-500/10"
                  : "bg-transparent border border-transparent text-[#94A3B8] hover:text-white hover:bg-slate-800/40"
              }`}
              title="Akses Portal Alat Operator (File-File Tambahan)"
            >
              <i className="fas fa-toolbox text-violet-400"></i>
              <span>Alat Operator</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 border-l border-[#7C4DFF]/20 pl-2">
            {/* Settings triggering button */}
            <button
              onClick={openSettings}
              className="p-2 border border-violet-800/40 bg-[#131A30]/50 hover:bg-[#7C4DFF]/15 rounded-xl text-[#94A3B8] hover:text-white transition duration-300 w-10 h-10 flex items-center justify-center cursor-pointer shadow-lg"
              title="Pengaturan API Supabase & R2 Storage"
            >
              <i className="fas fa-sliders text-base"></i>
            </button>

            {/* Download Logs drawer triggering button */}
            <button
              onClick={() => setIsDownloadOpen(true)}
              className="p-2 border border-violet-800/40 bg-[#131A30]/50 hover:bg-[#7C4DFF]/15 rounded-xl text-[#94A3B8] hover:text-white transition duration-300 w-10 h-10 flex relative items-center justify-center cursor-pointer shadow-lg"
              title="Riwayat download file operator"
            >
              <i className="fas fa-history text-base"></i>
              {downloadLogs.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#7C4DFF] text-white text-[8.5px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                  {downloadLogs.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* 2. TABS NAVIGATION RAIL */}
      <nav className="flex flex-wrap gap-2 bg-[#131A30]/80 p-2 rounded-2xl border border-[#7C4DFF]/15 mb-6 shadow-inner tracking-tight">
        {navTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
            }}
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition duration-300 cursor-pointer ${
              activeTab === tab.id
                ? "bg-[#7C4DFF]/15 border border-[#7C4DFF]/50 text-white font-extrabold shadow-md shadow-[#7C4DFF]/10 scale-98"
                : "text-[#94A3B8]/80 hover:text-white hover:bg-[#131A30]/30 border border-transparent"
            }`}
          >
            <i className={`fas ${tab.icon} text-sm ${activeTab === tab.id ? "text-[#7C4DFF]" : "text-[#94A3B8]/60"}`}></i>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* 3. MAIN COMPONENT CHANNELS */}
      <main className="flex-1 min-h-0">
        {activeTab === "entri-order" && (
          <EntriOrderTab
            customers={customers}
            setCustomers={setCustomers}
            isR2Configured={isR2Configured}
            sb={sb}
            fetchOrders={fetchOrders}
            setActiveTab={setActiveTab}
            showToast={showToast}
            showAlert={showAlert}
            setIsLoading={setIsLoading}
            setLoaderMessage={setLoaderMessage}
            setUploadProgress={setUploadProgress}
            uploadFileWithRetry={uploadFileWithRetry}
            syncSingleCustomerToSupabase={syncSingleCustomerToSupabase}
            formItems={formItems}
            setFormItems={setFormItems}
            customerSelection={customerSelection}
            setCustomerSelection={setCustomerSelection}
          />
        )}

        {(activeTab === "tim-layout" ||
          activeTab === "tim-print" ||
          activeTab === "tim-cutting" ||
          activeTab === "tim-qc") && (
          <WorkflowWorkspaceTab
            activeTab={activeTab as any}
            orders={orders}
            downloadedUrls={downloadedUrls}
            fetchOrders={fetchOrders}
            updateOrderDataInDb={updateOrderDataInDb}
            triggerManualWorkflowUpload={triggerManualWorkflowUpload}
            handleFileDownload={handleFileDownload}
            getFormattedDownloadName={getFormattedDownloadName}
            setZoomedImageSrc={setZoomedImageSrc}
            showToast={showToast}
            showAlert={showAlert}
          />
        )}

        {activeTab === "dashboard" && (
          <DashboardTab
            orders={orders}
            handleAdminDelete={handleAdminDelete}
            currentTime={currentTime}
            setZoomedImageSrc={setZoomedImageSrc}
          />
        )}

        {activeTab === "bank-customer" && (
          <BankCustomerTab
            customers={customers}
            setCustomers={setCustomers}
            selectedCustomerIdForView={selectedCustomerIdForView}
            setSelectedCustomerIdForView={setSelectedCustomerIdForView}
            syncSingleCustomerToSupabase={syncSingleCustomerToSupabase}
            deleteCustomerFromSupabase={deleteCustomerFromSupabase}
            uploadFileWithRetry={uploadFileWithRetry}
            showAlert={showAlert}
            showToast={showToast}
            setConfirmation={setConfirmation}
            setZoomedImageSrc={setZoomedImageSrc}
            handleAutoloadCustomerItem={handleAutoloadCustomerItem}
            setCustomerSelection={setCustomerSelection}
            setActiveTab={setActiveTab}
            setPasswordPrompt={setPasswordPrompt}
          />
        )}

        {activeTab === "arsip" && (
          <ArsipTab
            orders={orders}
            currentTime={currentTime}
            handleClearPeriodSelected={handleClearPeriodSelected}
            handleClearAllHistory={handleClearAllHistory}
            handleAdminDelete={handleAdminDelete}
            setZoomedImageSrc={setZoomedImageSrc}
          />
        )}

        {activeTab === "supporting-apps" && (
          <SupportingAppsTab
            supportingApps={supportingApps}
            selectedApp={selectedApp}
            setSelectedApp={setSelectedApp}
            uploadSupportingApp={uploadSupportingApp}
            deleteSupportingApp={deleteSupportingApp}
            showToast={showToast}
            showAlert={showAlert}
          />
        )}
      </main>

      {/* 4. OVERLAYS & SLIDERS DRAWER */}
      {/* Password prompt modal dialog */}
      {passwordPrompt && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[120] p-4 animate-fadeIn">
          <div className="bg-[#131A30] border border-[#7C4DFF]/35 rounded-2xl w-full max-w-sm p-6 shadow-2xl relative text-left">
            <button
              onClick={() => {
                setPasswordPrompt(null);
                setAdminPasswordInput("");
              }}
              className="absolute top-3 right-3 text-[#94A3B8] hover:text-white text-lg rounded-full w-7 h-7 flex items-center justify-center transition cursor-pointer"
            >
              &times;
            </button>

            <div className="w-11 h-11 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-xl flex items-center justify-center mb-4 text-base">
              <i className="fas fa-lock text-amber-400 animate-pulse"></i>
            </div>

            <h3 className="font-extrabold text-white text-base mb-2">Akses Verifikasi Password</h3>
            <p className="text-xs text-[#94A3B8]/80 leading-relaxed mb-4">{passwordPrompt.message}</p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const expected = passwordPrompt.requiredPassword || ADMIN_PASSWORD;
                if (adminPasswordInput === expected) {
                  const cb = passwordPrompt.onValid;
                  setPasswordPrompt(null);
                  setAdminPasswordInput("");
                  cb();
                } else {
                  showToast("Password Salah", "Kata sandi yang Anda masukkan salah. Akses ditolak.");
                }
              }}
              className="space-y-4"
            >
              <input
                type="password"
                value={adminPasswordInput}
                onChange={(e) => setAdminPasswordInput(e.target.value)}
                className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-xl px-4 py-2.5 text-sm focus:border-[#7C4DFF] outline-none text-center text-white font-mono"
                placeholder="Masukkan Password"
                autoFocus
                required
              />
              <button
                type="submit"
                className="w-full bg-[#7C4DFF] hover:bg-[#7C4DFF]/90 text-white font-extrabold py-2.5 rounded-xl text-xs transition duration-300 shadow-lg shadow-[#7C4DFF]/10 shrink-0 cursor-pointer"
              >
                Verifikasi Kata Sandi
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation triggers */}
      {confirmation && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[130] p-4 animate-fadeIn">
          <div className="bg-[#131A30] border border-[#7C4DFF]/30 rounded-2xl w-full max-w-sm p-6 text-center shadow-2xl">
            <h3 className="font-bold text-white text-base mb-2">{confirmation.title}</h3>
            <p className="text-xs text-[#94A3B8]/80 leading-relaxed mb-6">{confirmation.message}</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setConfirmation(null)}
                className="bg-[#070B1A] border border-[#7C4DFF]/20 hover:bg-[#131A30] text-[#94A3B8] font-bold py-2 rounded-xl text-xs transition cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => {
                  const act = confirmation.onConfirm;
                  setConfirmation(null);
                  act();
                }}
                className="bg-rose-600 hover:bg-rose-500 text-white font-bold py-2 rounded-xl text-xs transition shadow-lg cursor-pointer"
              >
                Ya, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loader */}
      {isLoading && (
        <div className="fixed inset-0 bg-black/85 flex flex-col items-center justify-center z-[150] gap-4 pointer-events-auto select-none animate-fadeIn backdrop-blur-sm">
          <div className="loader ease-linear rounded-full border-4 border-[#0E1325]/80 border-t-[#7C4DFF] h-14 w-14 animate-spin shadow-[0_0_15px_rgba(124,77,255,0.4)]"></div>
          <p className="text-white text-sm tracking-wide font-black uppercase text-center max-w-sm px-6 leading-relaxed">
            {loaderMessage}
          </p>
          {uploadProgress !== null && (
            <div className="w-72 bg-[#070B1A]/90 border border-[#7C4DFF]/35 p-1 rounded-full overflow-hidden relative shadow-[0_0_20px_rgba(124,77,255,0.15)] mt-1 animate-fadeIn">
              <div 
                className="bg-gradient-to-r from-[#7C4DFF] via-[#5B8CFF] to-[#7C4DFF] h-4 rounded-full transition-all duration-300 relative flex items-center justify-end pr-2 overflow-hidden bg-size-200 animate-pulse"
                style={{ width: `${Math.max(3, uploadProgress)}%` }}
              >
                {uploadProgress > 10 && (
                  <span className="text-[7.5px] font-black text-white font-mono tracking-wider animate-pulse uppercase">
                    PROSES
                  </span>
                )}
              </div>
              <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono tracking-widest font-black text-white drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.95)]">
                {uploadProgress}%
              </span>
            </div>
          )}
        </div>
      )}

      {/* Zoom picture viewport overlay */}
      {zoomedImageSrc && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-[140] p-4 select-none animate-fadeIn">
          <button
            onClick={() => setZoomedImageSrc(null)}
            className="absolute top-4 right-4 bg-rose-600 hover:bg-rose-500 rounded-full w-10 h-10 flex items-center justify-center text-white text-lg font-bold shadow-2xl transition cursor-pointer"
          >
            &times;
          </button>
          {zoomedImageSrc.toLowerCase().includes(".pdf") || zoomedImageSrc.startsWith("blob:") || zoomedImageSrc.startsWith("data:application/pdf") ? (
            <div className="bg-[#1A0E15] border border-red-500/35 rounded-2xl w-full max-w-lg p-8 text-center shadow-2xl flex flex-col items-center justify-center gap-6 select-none animate-scaleIn">
              <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center text-red-500">
                <svg className="w-9 h-9" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">
                  <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-extrabold text-base tracking-wide uppercase">File Desain PDF</h3>
                <p className="text-slate-400 text-xs mt-2.5 max-w-sm mx-auto leading-relaxed">
                  Browser memblokir file PDF di layar sematan demi privasi &amp; keamanan. Silakan buka file secara terpisah melalui tombol di bawah.
                </p>
              </div>
              <a
                href={zoomedImageSrc}
                target="_blank"
                rel="noreferrer"
                className="w-full bg-rose-600 hover:bg-rose-500 text-white py-3 px-6 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition duration-200 shadow-lg cursor-pointer hover:scale-[1.02]"
              >
                <span>Buka PDF di Tab Baru ↗</span>
              </a>
              <button
                onClick={() => setZoomedImageSrc(null)}
                className="text-slate-500 hover:text-white transition text-xs font-bold uppercase mt-1 cursor-pointer"
              >
                Tutup Kembali
              </button>
            </div>
          ) : (
            <img
              src={zoomedImageSrc}
              referrerPolicy="no-referrer"
              className="max-w-[90vw] max-h-[90vh] object-contain rounded-xl shadow-2xl border border-[#7C4DFF]/25"
              alt="cropped zoom"
            />
          )}
        </div>
      )}

      {/* Settings Modal popups */}
      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[130] p-4 select-none overflow-y-auto animate-fadeIn">
          <div className="bg-[#131A30] border border-[#7C4DFF]/30 rounded-2xl w-full max-w-xl p-6 shadow-2xl relative my-8 text-left">
            <button
              type="button"
              onClick={() => setIsSettingsOpen(false)}
              className="absolute top-4 right-4 text-[#94A3B8] hover:text-white rounded-lg p-1 text-lg font-bold transition cursor-pointer"
            >
              &times;
            </button>

            <header className="flex items-center gap-2.5 pb-4 border-b border-[#7C4DFF]/15 mb-5 select-none">
              <i className="fas fa-sliders text-[#7C4DFF] text-lg"></i>
              <div>
                <h3 className="font-extrabold text-white text-base leading-none">
                  Pengaturan Sinkronisasi API & DB
                </h3>
                <span className="text-[10px] text-[#5B8CFF] font-mono block mt-1">
                  KONFIGURASI PERSISTEN SUPABASE & CLOUDFLARE R2
                </span>
              </div>
            </header>

            <form onSubmit={handleSaveSettings} className="space-y-5">
              {/* Section 0: Backend Server Endpoint */}
              <div className="space-y-3 bg-[#0E1325] p-4 border border-[#7C4DFF]/20 rounded-xl animate-fadeIn border-l-4 border-l-[#7C4DFF]">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#7C4DFF] flex items-center gap-1.5 uppercase tracking-wider">
                    <i className="fas fa-server text-xs text-[#5B8CFF]"></i> Server Backend URL (Cloud Run)
                  </h4>
                  <span className="text-[9px] text-[#FFB300] bg-[#FFB300]/10 px-2 py-0.5 rounded font-mono">
                    Desktop Connection
                  </span>
                </div>
                <p className="text-[10px] text-[#94A3B8]/80 leading-normal mb-1">
                  Penting jika menggunakan aplikasi komputer desktop (.exe). Isi bagian ini dengan alamat URL web Cloud Run Anda agar aplikasi desktop dapat mengakses R2 File Storage & database backend Anda secara instan.
                </p>
                <div>
                  <label className="text-[10px] text-[#94A3B8] font-bold block mb-1 uppercase">ALAMAT WEB CLOUD RUN</label>
                  <input
                    type="url"
                    required
                    value={backendUrlInput}
                    onChange={(e) => setBackendUrlInput(e.target.value)}
                    placeholder="Contoh: https://your-app-subdomain.run.app"
                    className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 focus:border-[#7C4DFF] text-white text-xs px-3 py-2.5 rounded-xl outline-none font-mono"
                  />
                  <span className="text-[9px] text-[#5B8CFF]/80 block mt-1">
                    *URL ini otomatis tersimpan dari alamat domain di browser Anda saat ini.
                  </span>

                  {backendUrlInput.includes("-dev-") && (
                    <div className="mt-3 p-3 bg-[#FFB300]/10 border border-[#FFB300]/30 rounded-lg text-[10px] text-[#FFB300] leading-relaxed">
                      <strong className="block mb-1">⚠️ PERINGATAN: Menggunakan URL Development (-dev-)</strong>
                      URL dengan subdomain <code className="bg-[#FFB300]/10 px-1 py-0.5 rounded font-mono">-dev-</code> dilindungi sistem login keamanan Google AI Studio. Aplikasi desktop (.exe) atau browser di profil lain tidak akan diizinkan mengakses URL ini dan akan menghasilkan error <code className="bg-[#FFB300]/10 px-1 py-0.5 rounded font-mono">403 (Forbidden)</code> atau <code className="bg-[#FFB300]/10 px-1 py-0.5 rounded font-mono">Failed to fetch</code>.
                      <br />
                      <span className="block mt-1 font-bold text-white">Solusi & Alternatif:</span>
                      Gunakan <strong>Shared App URL (Preview)</strong> Anda yang menggunakan subdomain <code className="bg-[#4ADE80]/10 text-[#4ADE80] px-1 py-0.5 rounded font-mono">-pre-</code> agar bisa diakses dari browser mana saja bebas login, dan dari aplikasi desktop (.exe):
                      <div className="mt-1.5 p-2 bg-[#070B1A] rounded border border-[#FFB300]/20 select-all font-mono text-[9px] break-all text-white">
                        https://ais-pre-owj52ustzp6jplyqfs75ls-323661379195.asia-east1.run.app
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 1: Supabase */}
              <div className="space-y-3 bg-[#0E1325] p-4 border border-[#7C4DFF]/20 rounded-xl animate-fadeIn">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#7C4DFF] flex items-center gap-1.5 uppercase tracking-wider">
                    <i className="fas fa-database text-xs text-[#5B8CFF]"></i> 1. Supabase Cloud Database
                  </h4>
                  <span className="text-[9px] text-[#4ADE80] bg-[#4ADE80]/10 px-2 py-0.5 rounded font-mono">
                    Realtime
                  </span>
                </div>
                <p className="text-[10px] text-[#94A3B8]/80 leading-normal">
                  Masukkan info domain proyek Supabase Anda dan API Key Publik (Anon Key) untuk menyimpan order
                  secara dinamis. Kosongkan untuk kembali ke default.
                </p>
                <div>
                  <label className="text-[10px] text-[#94A3B8] font-bold block mb-1 uppercase">SUPABASE URL</label>
                  <input
                    type="url"
                    value={sbUrlInput}
                    onChange={(e) => setSbUrlInput(e.target.value)}
                    placeholder="https://your-project.supabase.co"
                    className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 focus:border-[#7C4DFF] text-white text-xs px-3 py-2.5 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[#94A3B8] font-bold block mb-1 uppercase">
                    SUPABASE ANON KEY
                  </label>
                  <input
                    type="password"
                    value={sbKeyInput}
                    onChange={(e) => setSbKeyInput(e.target.value)}
                    placeholder="Kunci Publik Anonim (anon-public)"
                    className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 focus:border-[#7C4DFF] text-white text-xs px-3 py-2.5 rounded-xl outline-none font-mono"
                  />
                </div>

                {/* Handshakes tests */}
                <div className="pt-2 flex flex-col gap-2 border-t border-[#7C4DFF]/15">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={testSupabaseConnection}
                      disabled={sbTestStatus.loading}
                      className="px-3 py-1.5 bg-[#070B1A] border border-[#7C4DFF]/30 hover:border-[#7C4DFF]/85 hover:bg-[#131A30] rounded-xl text-[10px] text-[#5B8CFF] font-semibold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                    >
                      {sbTestStatus.loading ? (
                        <>
                          <i className="fas fa-spinner animate-spin text-[#5B8CFF]"></i> Menguji...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-vial text-[#5B8CFF]"></i> Uji Koneksi DB
                        </>
                      )}
                    </button>

                    {sbTestStatus.success === true && (
                      <span className="text-[10px] text-[#40DE80] font-semibold flex items-center gap-1">
                        <i className="fas fa-check-circle text-[#4ADE80]"></i> Koneksi Sukses!
                      </span>
                    )}

                    {sbTestStatus.success === false && (
                      <span className="text-[10px] text-rose-450 font-semibold flex items-center gap-1">
                        <i className="fas fa-exclamation-triangle"></i> Gagal
                      </span>
                    )}
                  </div>

                  {sbTestStatus.error && (
                    <div className="bg-rose-950/30 border border-rose-900/50 p-2.5 rounded-xl text-[10px] text-rose-250 leading-relaxed select-text font-mono">
                      <p className="font-semibold block mb-0.5">Detail Error:</p>
                      {sbTestStatus.error}
                    </div>
                  )}
                  {sbTestStatus.success === true && (
                    <div className="bg-[#4ADE80]/5 border border-[#4ADE80]/30 p-2.5 rounded-xl text-[10px] text-[#4ADE80] leading-relaxed">
                      Koneksi berhasil! Proyek Supabase siap digunakan untuk sinkronisasi pesanan real-time.
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Cloudflare R2 */}
              <div className="space-y-3 bg-[#0E1325] p-4 border border-[#7C4DFF]/20 rounded-xl animate-fadeIn">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-[#7C4DFF] flex items-center gap-1.5 uppercase tracking-wider">
                    <i className="fas fa-cloud text-xs text-[#5B8CFF]"></i> 2. Cloudflare R2 File Storage
                  </h4>
                  <span className="text-[9px] text-[#5B8CFF] bg-[#5B8CFF]/10 px-2 py-0.5 rounded font-mono">
                    R2 Bucket
                  </span>
                </div>
                <p className="text-[10px] text-[#94A3B8]/80 leading-normal font-sans">
                  Isi detail R2 Account ID, Access Key ID, Bucket, dan Secret Key. Konfigurasi ini disimpan
                  dengan aman di config internal server backend.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-1 uppercase">R2 ACCOUNT ID</label>
                    <input
                      type="text"
                      value={r2AccountIdInput}
                      onChange={(e) => setR2AccountIdInput(e.target.value)}
                      placeholder="Contoh: a938b8d..."
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 focus:border-[#7C4DFF] text-white text-xs px-3 py-2.5 rounded-xl outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-1 uppercase">
                      R2 BUCKET NAME
                    </label>
                    <input
                      type="text"
                      value={r2BucketNameInput}
                      onChange={(e) => setR2BucketNameInput(e.target.value)}
                      placeholder="percetakan-storage"
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 focus:border-[#7C4DFF] text-white text-xs px-3 py-2.5 rounded-xl outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-1 uppercase">
                      R2 ACCESS KEY ID
                    </label>
                    <input
                      type="text"
                      value={r2AccessKeyIdInput}
                      onChange={(e) => setR2AccessKeyIdInput(e.target.value)}
                      placeholder="Contoh: 1b9c9f0..."
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 focus:border-[#7C4DFF] text-white text-xs px-3 py-2.5 rounded-xl outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#94A3B8] font-bold block mb-1 uppercase">
                      R2 SECRET ACCESS KEY
                    </label>
                    <input
                      type="password"
                      value={r2SecretAccessKeyInput}
                      onChange={(e) => setR2SecretAccessKeyInput(e.target.value)}
                      placeholder="Masukkan rahasia baru jika ingin mengganti"
                      className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 focus:border-[#7C4DFF] text-white text-xs px-3 py-2.5 rounded-xl outline-none font-mono"
                    />
                  </div>
                </div>

                <div className="pt-2 flex flex-col gap-2 border-t border-[#7C4DFF]/15">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={testR2Connection}
                      disabled={r2TestStatus.loading}
                      className="px-3 py-1.5 bg-[#070B1A] border border-[#7C4DFF]/30 hover:border-[#7C4DFF]/85 hover:bg-[#131A30] rounded-xl text-[10px] text-[#5B8CFF] font-semibold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                    >
                      {r2TestStatus.loading ? (
                        <>
                          <i className="fas fa-spinner animate-spin text-[#5B8CFF]"></i> Menguji...
                        </>
                      ) : (
                        <>
                          <i className="fas fa-vial text-[#5B8CFF]"></i> Uji Koneksi Storage R2
                        </>
                      )}
                    </button>

                    {r2TestStatus.success === true && (
                      <span className="text-[10px] text-[#40DE80] font-semibold flex items-center gap-1">
                        <i className="fas fa-check-circle text-[#4ADE80]"></i> Koneksi Sukses!
                      </span>
                    )}

                    {r2TestStatus.success === false && (
                      <span className="text-[10px] text-rose-450 font-semibold flex items-center gap-1">
                        <i className="fas fa-exclamation-triangle"></i> Gagal
                      </span>
                    )}
                  </div>

                  {r2TestStatus.error && (
                    <div className="bg-rose-950/30 border border-rose-900/50 p-2.5 rounded-xl text-[10px] text-rose-250 leading-relaxed select-text space-y-1 font-mono">
                      <p className="font-semibold block mb-0.5 text-rose-400">Detail Error:</p>
                      <p>{r2TestStatus.error}</p>
                    </div>
                  )}
                  {r2TestStatus.success === true && (
                    <div className="bg-[#4ADE80]/5 border border-[#4ADE80]/30 p-2.5 rounded-xl text-[10px] text-[#4ADE80] leading-relaxed">
                      Penyimpanan berkas Cloudflare R2 aktif dan siap diunggah secara langsung!
                    </div>
                  )}
                </div>
              </div>

              {/* Actions footer */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="flex-1 bg-[#070B1A] border border-[#7C4DFF]/20 hover:bg-[#131A30] text-[#94A3B8] font-semibold py-2.5 px-4 rounded-xl text-xs transition cursor-pointer text-center"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#7C4DFF] hover:bg-[#7C4DFF]/90 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition shadow-lg cursor-pointer text-center"
                >
                  Simpan & Terapkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Download History Logs Drawer Slider */}
      {isDownloadOpen && (
        <div className="fixed inset-0 bg-black/60 flex justify-end z-[140] animate-fadeIn">
          <div className="bg-[#131A30] border-l border-[#7C4DFF]/25 w-full max-w-md h-full flex flex-col justify-between p-6 shadow-2xl relative select-none animate-slideLeft">
            <button
              onClick={() => setIsDownloadOpen(false)}
              className="absolute top-4 right-4 bg-[#070B1A] hover:bg-[#7C4DFF]/15 border border-[#7C4DFF]/20 rounded-full w-8 h-8 flex items-center justify-center text-white text-md cursor-pointer transition"
            >
              &times;
            </button>

            <header className="border-b border-[#7C4DFF]/15 pb-4 mb-5 text-left">
              <h3 className="font-extrabold text-white text-base flex items-center gap-2">
                <i className="fas fa-cloud-arrow-down text-[#7C4DFF]"></i> Log Download Operator
              </h3>
              <p className="text-[9.5px] text-[#94A3B8]/60 mt-1 uppercase font-mono tracking-wider">
                History 20 Berkas Terakhir yang Diunduh Browser
              </p>
            </header>

            <div className="flex-1 overflow-y-auto space-y-2.5 task-list pr-1 text-left">
              {downloadLogs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 py-12">
                  <i className="fas fa-folder-open text-2xl text-[#94A3B8]/30 mb-2"></i>
                  <p className="text-[11px]">Belum ada riwayat berkas yang diunduh.</p>
                </div>
              ) : (
                downloadLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-[#070B1A]/80 border border-[#7C4DFF]/10 rounded-xl hover:border-[#7C4DFF]/30 transition"
                  >
                    <p className="text-xs font-bold text-white truncate" title={log.fileName}>
                      {log.fileName}
                    </p>
                    <div className="flex justify-between items-center text-[10px] text-[#94A3B8]/60 mt-2 font-mono">
                      <span>Order: {log.orderNumber}</span>
                      <span>{new Date(log.date).toLocaleTimeString("id")}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-[#7C4DFF]/15 pt-4 mt-4 grid grid-cols-2 gap-3">
              <button
                onClick={() => {
                  setDownloadLogs([]);
                  setDownloadedUrls({});
                  localStorage.removeItem("downloadHistory");
                  localStorage.removeItem("downloadedUrls");
                  showToast("Sukses", "Riwayat & status unduhan berhasil dibersihkan.");
                }}
                className="bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-rose-300 font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition w-full"
              >
                <i className="fas fa-trash-can text-sm"></i> Bersihkan Log
              </button>
              <button
                onClick={() => setIsDownloadOpen(false)}
                className="bg-[#070B1A] border border-[#7C4DFF]/20 hover:bg-[#131A30] text-[#94A3B8] font-bold py-2.5 rounded-xl text-xs text-center cursor-pointer transition w-full"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global alert notifications */}
      {notification && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-[160] p-4 transition-all">
          <div className="bg-[#131A30] border border-[#7C4DFF]/30 rounded-2xl w-full p-6 shadow-2xl animate-scaleUp text-center max-w-sm">
            <h3 className="font-bold text-white text-base mb-2">{notification.title}</h3>
            <p className="text-xs text-[#94A3B8]/80 leading-relaxed mb-6 whitespace-pre-wrap">
              {notification.message}
            </p>
            <button
              onClick={() => setNotification(null)}
              className="w-full bg-[#7C4DFF] hover:bg-[#7C4DFF]/90 text-white rounded-xl py-2.5 text-xs font-extrabold transition duration-300 shadow-lg shadow-[#7C4DFF]/10 cursor-pointer text-center"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
