import React, { useState, useEffect } from "react";
import { Order, OrderItem } from "../types";
import { getPriorityLevel, sortOrdersByPriority, isOrderCompleted } from "../utils/orderHelpers";
import { sb } from "../supabase";
import SafeThumbnail from "./SafeThumbnail";

const isPdfUrl = (url?: string, fileName?: string): boolean => {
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

const getFormattedUkuran = (item: { type?: string; ukuran?: string }) => {
  if (!item.ukuran) return "-";
  if (item.ukuran === "Sesuai PDF" || item.ukuran === "Sesuai Pola") {
    return item.ukuran;
  }
  if (item.type === "Digital A3+") {
    const parts = item.ukuran.split("x");
    if (parts.length === 2) {
      const w = parseFloat(parts[0]);
      const h = parseFloat(parts[1]);
      if (!isNaN(w) && !isNaN(h)) {
        return `${Math.round(w * 10)}x${Math.round(h * 10)} mm`;
      }
    }
  } else if (item.type === "Outdoor") {
    const parts = item.ukuran.split("x");
    if (parts.length === 2) {
      const w = parseFloat(parts[0]);
      const h = parseFloat(parts[1]);
      if (!isNaN(w) && !isNaN(h)) {
        return `${w}x${h} cm`;
      }
    }
  }
  return item.ukuran;
};

const getOutdoorBahanText = (o: Order) => {
  const outdoorItems = o.items.filter(it => it.type === "Outdoor");
  if (outdoorItems.length === 0) return "item banner";

  const hasVinyl = outdoorItems.some(it => {
    const bahan = (it.bahan || "").toLowerCase();
    return bahan.includes("vinyl") || bahan.includes("vinil");
  });

  const hasFlexi = outdoorItems.some(it => {
    const bahan = (it.bahan || "").toLowerCase();
    return bahan.includes("flexi");
  });

  if (hasVinyl && hasFlexi) {
    return "item banner / stiker vinyl";
  } else if (hasVinyl) {
    return "item stiker vinyl";
  } else {
    return "item banner";
  }
};

interface WorkflowWorkspaceTabProps {
  activeTab: "tim-layout" | "tim-print" | "tim-cutting" | "tim-qc";
  orders: Order[];
  downloadedUrls: Record<string, boolean>;
  fetchOrders: () => Promise<void>;
  updateOrderDataInDb: (orderId: string, updatedItems: OrderItem[]) => Promise<void>;
  triggerManualWorkflowUpload: (
    file: File,
    stage: "layout" | "cutting",
    orderId: string,
    itemFileName: string,
    itemUniqueId?: string
  ) => Promise<void>;
  handleFileDownload: (
    fileUrl: string,
    downloadName: string,
    orderNumber: string,
    orderId?: string,
    itemUniqueId?: string,
    fileType?: "original" | "layout" | "cutting"
  ) => void;
  getFormattedDownloadName: (
    item: OrderItem,
    oNo: string,
    fileType: "original" | "layout" | "cutting"
  ) => string;
  setZoomedImageSrc: (src: string | null) => void;
  showToast: (title: string, message: string) => void;
  showAlert: (title: string, message: string) => void;
}

export default function WorkflowWorkspaceTab({
  activeTab,
  orders,
  downloadedUrls,
  fetchOrders,
  updateOrderDataInDb,
  triggerManualWorkflowUpload,
  handleFileDownload,
  getFormattedDownloadName,
  setZoomedImageSrc,
  showToast,
  showAlert,
}: WorkflowWorkspaceTabProps) {
  // Localized UI and list-scrolling state properties
  const [layoutSubtype, setLayoutSubtype] = useState<"Digital A3+" | "Outdoor">("Digital A3+");
  const [queueFilter, setQueueFilter] = useState<"aktif" | "riwayat">("aktif");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // States for Smart Zoom on Hover
  const [hoveredFile, setHoveredFile] = useState<{ url: string; name: string } | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const detailsRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedTaskId && detailsRef.current) {
      if (window.innerWidth < 1024) {
        detailsRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }, [selectedTaskId]);

  useEffect(() => {
    setSelectedTaskId(null);
    setSearchQuery("");
    setQueueFilter("aktif");
    setCurrentPage(1);
  }, [activeTab, layoutSubtype]);

  useEffect(() => {
    setSelectedTaskId(null);
    setCurrentPage(1);
  }, [queueFilter, searchQuery]);

  const handleLayoutBannerClick = async (item: OrderItem, taskId: string) => {
    try {
      const currentDownloaded = JSON.parse(localStorage.getItem("downloadedUrls") || "{}");
      if (item.fileURL) {
        currentDownloaded[item.fileURL] = true;
        localStorage.setItem("downloadedUrls", JSON.stringify(currentDownloaded));
        window.dispatchEvent(new Event("storage"));
      }
    } catch (e) {
      console.warn("Local storage write failed", e);
    }

    try {
      const targetOrder = orders.find((o) => o.id === taskId);
      if (targetOrder) {
        const updated = targetOrder.items.map((it) => {
          if (it.id && item.id ? it.id === item.id : it.fileName === item.fileName) {
            return { ...it, isDesignDownloaded: true };
          }
          return it;
        });
        await sb.from("orders").update({ items: updated }).eq("id", taskId);
        fetchOrders();
      }
    } catch (err) {
      console.warn("Silent layout-download sync failed", err);
    }
  };

  const cleanPolaCheck = (polaName: string | null | undefined): boolean => {
    if (!polaName) return true;
    const p = polaName.trim().toLowerCase();
    return p === "kotak" || p === "bulat";
  };

  // Filter queue jobs to active/completed ones matching the active tab stage
  const filteredTasks = orders.filter((o) => {
    // Basic search filtering (No. Order, File Name, Bahan etc.)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchOrderNum = o.orderNumber.toLowerCase().includes(q);
      const matchItemDetails = o.items?.some(
        (it) =>
          it.fileName?.toLowerCase().includes(q) ||
          it.bahan?.toLowerCase().includes(q) ||
          it.notes?.toLowerCase().includes(q)
      ) || false;
      if (!matchOrderNum && !matchItemDetails) {
        return false;
      }
    }

    if (activeTab === "tim-layout") {
      const subTypeItems = o.items.filter((it) => it.type === layoutSubtype);
      if (subTypeItems.length === 0) return false;
      if (queueFilter === "aktif") {
        return subTypeItems.some((it) => it.statusLayout === "Pending" && !isOrderCompleted(o));
      } else {
        return (
          subTypeItems.every((it) => it.statusLayout === "Selesai") &&
          !isOrderCompleted(o)
        );
      }
    }
    if (activeTab === "tim-print") {
      const isPrintedTask = o.items.some((it) => it.type === "Digital A3+");
      if (!isPrintedTask) return false;

      if (queueFilter === "aktif") {
        return o.items.some((it) => it.type === "Digital A3+" && it.statusLayout === "Selesai" && it.statusPrint === "Pending");
      } else {
        return (
          o.items.every((it) => it.type !== "Digital A3+" || it.statusPrint === "Selesai") &&
          !isOrderCompleted(o)
        );
      }
    }
    if (activeTab === "tim-cutting") {
      const isCuttingTask = o.items.some((it) => it.type === "Digital A3+" && it.statusCutting !== "Tidak Perlu");
      if (!isCuttingTask) return false;

      if (queueFilter === "aktif") {
        return o.items.some((it) => it.type === "Digital A3+" && it.statusPrint === "Selesai" && it.statusCutting === "Pending");
      } else {
        return (
          o.items.every((it) => it.type !== "Digital A3+" || it.statusCutting === "Tidak Perlu" || it.statusCutting === "Selesai") &&
          !isOrderCompleted(o)
        );
      }
    }
    if (activeTab === "tim-qc") {
      if (o.shippingOption === "OFFLINE" || o.shippingOption === "OFFLINE_ORD") return false;
      const needsQc = o.items.every((it) => {
        return (
          it.statusLayout === "Selesai" &&
          (it.statusPrint === "Selesai" || it.statusPrint === "Tidak Perlu") &&
          (it.statusCutting === "Selesai" || it.statusCutting === "Tidak Perlu")
        );
      });
      if (!needsQc) return false;

      if (queueFilter === "aktif") {
        return o.items.some((it) => it.statusQC === "Pending");
      } else {
        return o.items.every((it) => it.statusQC === "Selesai");
      }
    }
    return false;
  });

  let sortedTasks = [...filteredTasks];
  if (queueFilter === "riwayat") {
    // Sort by created_at descending (newest completed first)
    sortedTasks.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    
    // Limit to 150 items for Tim QC finished history, older items will disappear
    if (activeTab === "tim-qc") {
      sortedTasks = sortedTasks.slice(0, 150);
    }
  } else {
    sortedTasks = sortOrdersByPriority(sortedTasks);
  }

  const itemsPerPage = 10;
  const totalPages = Math.ceil(sortedTasks.length / itemsPerPage) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * itemsPerPage;
  const paginatedTasks = sortedTasks.slice(startIndex, startIndex + itemsPerPage);

  const selectedTask = selectedTaskId ? orders.find((o) => o.id === selectedTaskId) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fadeIn">
      {/* Left sidebar lists: 4 cols */}
      <aside className="lg:col-span-4 bg-[#131A30]/95 border border-[#7C4DFF]/20 p-4 rounded-2xl shadow-2xl flex flex-col min-h-[450px] lg:h-[calc(100vh-190px)] lg:sticky lg:top-24 overflow-y-auto shadow-black/40 scrollbar-thin">
        {/* Layout Subtype selector (Only for layout) */}
        {activeTab === "tim-layout" && (
          <div className="grid grid-cols-2 gap-2 bg-[#0E1325] border border-[#7C4DFF]/25 p-1 rounded-xl mb-3">
            <button
              onClick={() => {
                setLayoutSubtype("Digital A3+");
                setSelectedTaskId(null);
              }}
              className={`text-center font-bold py-2 rounded-lg text-xs transition cursor-pointer duration-300 ${
                layoutSubtype === "Digital A3+"
                  ? "bg-[#7C4DFF] text-white font-extrabold shadow-lg shadow-[#7C4DFF]/30"
                  : "text-[#94A3B8] hover:text-white hover:bg-[#131A30]/50"
              }`}
            >
              Digital A3+
            </button>
            <button
              onClick={() => {
                setLayoutSubtype("Outdoor");
                setSelectedTaskId(null);
              }}
              className={`text-center font-bold py-2 rounded-lg text-xs transition cursor-pointer duration-300 ${
                layoutSubtype === "Outdoor"
                  ? "bg-[#7C4DFF] text-white font-extrabold shadow-lg shadow-[#7C4DFF]/30"
                  : "text-[#94A3B8] hover:text-white hover:bg-[#131A30]/50"
              }`}
            >
              Outdoor Banner
            </button>
          </div>
        )}

        {/* Global Search and Status Queue Filter Tabs for EVERY Team */}
        <div className="flex flex-col gap-2.5 mb-4 border-b border-[#7C4DFF]/15 pb-4">
          {/* SEARCH INPUT */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedTaskId(null);
              }}
              className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 rounded-xl pl-8.5 pr-8 py-2 text-[10.5px] focus:border-[#7C4DFF] outline-none text-white font-mono placeholder-[#94A3B8]/40"
              placeholder="Cari No. Order / Pelanggan / File..."
            />
            <i className="fas fa-search absolute left-3 top-2.5 text-[#5B8CFF] text-[10px]"></i>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2.5 text-[#94A3B8] hover:text-white text-[10.5px] cursor-pointer"
              >
                <i className="fas fa-times-circle"></i>
              </button>
            )}
          </div>

          {/* STATUS QUEUE FILTER TABS */}
          <div className="grid grid-cols-2 gap-2 bg-[#070B1A] border border-[#7C4DFF]/15 p-0.5 rounded-lg">
            <button
              onClick={() => {
                setQueueFilter("aktif");
                setSelectedTaskId(null);
              }}
              className={`text-center py-1.5 rounded-md text-[10px] font-bold transition cursor-pointer duration-200 ${
                queueFilter === "aktif"
                  ? "bg-[#7C4DFF]/25 text-[#7C4DFF] font-extrabold border border-[#7C4DFF]/40 shadow-inner"
                  : "text-[#94A3B8] hover:text-white hover:bg-[#131A30]/20"
              }`}
            >
              <i className="fas fa-hourglass-half mr-1"></i> Antrian Aktif
            </button>
            <button
              onClick={() => {
                setQueueFilter("riwayat");
                setSelectedTaskId(null);
              }}
              className={`text-center py-1.5 rounded-md text-[10px] font-bold transition cursor-pointer duration-200 ${
                queueFilter === "riwayat"
                  ? "bg-emerald-500/15 text-emerald-400 font-extrabold border border-emerald-500/30"
                  : "text-[#94A3B8] hover:text-white hover:bg-[#131A30]/20"
              }`}
            >
              <i className="fas fa-history mr-1"></i> Riwayat Selesai
            </button>
          </div>
        </div>

        {/* Notice for Tim QC finished history limit */}
        {activeTab === "tim-qc" && queueFilter === "riwayat" && (
          <div className="mb-4 p-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 text-emerald-400 text-[10px] leading-relaxed font-semibold flex items-start gap-2 shadow-inner">
            <i className="fas fa-circle-info text-[11px] mt-0.5 shrink-0 text-emerald-400 animate-pulse"></i>
            <div>
              <strong className="text-emerald-300 block uppercase tracking-wider text-[8.5px] mb-0.5 font-bold">Informasi Batas Riwayat</strong>
              <span>Daftar selesai QC dibatasi maksimal 150 antrean terbaru. Order yang paling lama akan otomatis tidak ditampilkan agar performa aplikasi tetap cepat & responsif.</span>
            </div>
          </div>
        )}

        {/* Task list matching stage */}
        <div className="flex-1 flex flex-col min-h-0">
          <h3 className="font-bold text-white text-[11px] mb-3 uppercase tracking-wider flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <i className={`fas ${queueFilter === "riwayat" ? "fa-circle-check text-emerald-400" : "fa-circle-dot text-violet-400"} text-[8px] animate-pulse`}></i>
              <span>
                {queueFilter === "riwayat"
                  ? `Selesai ${activeTab === "tim-layout" ? "Layout" : activeTab === "tim-print" ? "Print" : activeTab === "tim-cutting" ? "Potong" : "QC"}`
                  : "Daftar Antrian"}
              </span>
            </span>
            <span
              className={`border text-[10px] px-2 py-0.5 rounded-full font-bold shadow-inner ${
                queueFilter === "riwayat"
                  ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                  : "bg-[#070B1A] border-[#7C4DFF]/20 text-[#5B8CFF]"
              }`}
            >
              {sortedTasks.length} Tasks
            </span>
          </h3>

          <div className="space-y-2.5 overflow-y-auto task-list flex-1">
            {paginatedTasks.length === 0 ? (
              <p className="text-[11px] text-slate-500 text-center py-12">
                Belum ada antrian pengerjaan disini.
              </p>
            ) : (
              paginatedTasks.map((o) => {
                const prio = getPriorityLevel(o);
                const relevantItemCount = o.items.filter((it) => {
                  if (activeTab === "tim-layout") return it.type === layoutSubtype;
                  if (activeTab === "tim-print") return it.type === "Digital A3+";
                  if (activeTab === "tim-cutting") return it.type === "Digital A3+" && it.statusCutting !== "Tidak Perlu";
                  return true;
                }).length;
                return (
                  <div
                    key={o.id}
                    onClick={() => setSelectedTaskId(o.id)}
                    className={`p-3 rounded-xl cursor-pointer transition-all duration-300 border ${
                      prio.class
                    } ${
                      selectedTaskId === o.id
                        ? "bg-[#7C4DFF]/25 border-[#7C4DFF]/85 shadow-lg shadow-[#7C4DFF]/25 scale-[1.02]"
                        : "border-[#7C4DFF]/15 bg-[#070B1A] hover:border-[#7C4DFF]/45 hover:scale-[1.01]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 flex-wrap">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-extrabold text-white text-xs">{o.orderNumber}</span>
                        {o.extraPacking && (
                          <span className="bg-amber-500/25 text-amber-300 border border-amber-500/40 text-[7.5px] font-black px-1 py-0.5 rounded uppercase tracking-wider flex items-center gap-0.5 animate-pulse shrink-0">
                            <i className="fas fa-box text-[7px]"></i> PACKING
                          </span>
                        )}
                      </div>
                      {prio.badge ? (
                        <span className={`${prio.badge} scale-[0.82] origin-right shrink-0 -my-1 -mr-1.5`}>
                          <i className={`${prio.icon} mr-1`}></i>
                          {prio.text}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex justify-between items-center text-[10px] text-[#94A3B8]/80 mt-2 font-mono">
                      <span>
                        {relevantItemCount} {
                          activeTab === "tim-layout" && layoutSubtype === "Outdoor" 
                            ? getOutdoorBahanText(o)
                            : "item stiker"
                        }
                      </span>
                      <span>
                        Kirim: <strong className="text-gray-300">{o.shippingOption}</strong>
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#7C4DFF]/15 pt-3 mt-3">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={safeCurrentPage === 1}
                className={`px-2.5 py-1.5 rounded-lg text-[9.5px] font-black border transition cursor-pointer flex items-center gap-1 ${
                  safeCurrentPage === 1
                    ? "border-[#7C4DFF]/10 text-slate-600 bg-transparent cursor-not-allowed"
                    : "border-[#7C4DFF]/35 text-[#94A3B8] hover:text-white hover:bg-[#7C4DFF]/15 hover:border-[#7C4DFF]/60"
                }`}
              >
                <i className="fas fa-chevron-left text-[8px]"></i>
                <span>SEBELUM</span>
              </button>
              <span className="text-[10px] font-mono text-[#94A3B8] font-bold">
                Hal <strong className="text-[#5B8CFF] font-black">{safeCurrentPage}</strong> dari <strong className="text-white">{totalPages}</strong>
              </span>
              <button
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                disabled={safeCurrentPage === totalPages}
                className={`px-2.5 py-1.5 rounded-lg text-[9.5px] font-black border transition cursor-pointer flex items-center gap-1 ${
                  safeCurrentPage === totalPages
                    ? "border-[#7C4DFF]/10 text-slate-600 bg-transparent cursor-not-allowed"
                    : "border-[#7C4DFF]/35 text-[#94A3B8] hover:text-white hover:bg-[#7C4DFF]/15 hover:border-[#7C4DFF]/60"
                }`}
              >
                <span>BERIKUT</span>
                <i className="fas fa-chevron-right text-[8px]"></i>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Right sidebar details: 8 cols */}
      <div
        ref={detailsRef}
        className="lg:col-span-8 bg-[#131A30] border border-[#7C4DFF]/20 p-5 rounded-2xl shadow-2xl flex flex-col justify-between min-h-[450px] lg:h-[calc(100vh-190px)] lg:sticky lg:top-24 overflow-y-auto shadow-black/40 scrollbar-thin"
      >
        {selectedTask ? (
          (() => {
            const targetPriority = getPriorityLevel(selectedTask);
            const relevantItems = selectedTask.items.filter((it) => {
              if (activeTab === "tim-layout") return it.type === layoutSubtype;
              if (activeTab === "tim-print") return it.type === "Digital A3+" && it.statusLayout === "Selesai";
              if (activeTab === "tim-cutting") return it.type === "Digital A3+" && it.statusPrint === "Selesai" && it.statusCutting !== "Tidak Perlu";
              if (activeTab === "tim-qc") return true;
              return false;
            });

            if (relevantItems.length === 0) {
              return (
                <div className="h-full flex flex-col items-center justify-center text-center py-24 px-4 flex-1">
                  <div className="w-14 h-14 rounded-full bg-[#7C4DFF]/10 text-[#7C4DFF] flex items-center justify-center text-lg mb-4 border border-[#7C4DFF]/25 animate-pulse">
                    <i className="fas fa-hourglass-empty"></i>
                  </div>
                  <h4 className="font-extrabold text-[#7C4DFF] text-xs uppercase tracking-widest mb-1">{selectedTask.orderNumber}</h4>
                  <p className="text-[#94A3B8] text-xs max-w-sm leading-relaxed">
                    Tidak ada item stiker untuk order ini yang aktif atau siap diproses di{" "}
                    <strong className="text-white">
                      {activeTab === "tim-layout"
                        ? `Tim Layout (${layoutSubtype})`
                        : activeTab === "tim-print"
                        ? "Tim Print (Cetak)"
                        : activeTab === "tim-cutting"
                        ? "Tim Cutting (Potong)"
                        : "Tim QC & Packing"}
                    </strong>.
                  </p>
                </div>
              );
            }

            return (
              <div className="h-full flex flex-col justify-between flex-1">
                {/* Top Header info */}
                <div>
                  <div className="flex items-start justify-between border-b border-[#7C4DFF]/15 pb-3 mb-4 flex-wrap gap-2">
                    <div>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="font-extrabold text-white text-base">{selectedTask.orderNumber}</h3>
                        {selectedTask.extraPacking && (
                          <span className="bg-amber-500/20 text-amber-300 font-bold px-2.5 py-0.5 rounded-lg text-[9px] uppercase tracking-wider flex items-center gap-1">
                            <i className="fas fa-box"></i> Ekstra Packing
                          </span>
                        )}
                        {targetPriority?.badge && (
                          <span className={`${targetPriority.badge} scale-90 origin-left`}>
                            <i className={`${targetPriority.icon} mr-1`}></i>
                            {targetPriority.text}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#94A3B8] flex items-center gap-1.5 mt-1">
                        Opsi Pengiriman: <strong className="text-white">{selectedTask.shippingOption}</strong>
                      </span>
                    </div>

                    <div className="flex flex-col items-end gap-1 px-1">
                      <span className="text-xs text-[#94A3B8]/60 font-mono">
                        Masuk: {new Date(selectedTask.created_at).toLocaleString("id")}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          fetchOrders();
                        }}
                        className="bg-[#070B1A] border border-[#7C4DFF]/20 hover:border-[#7C4DFF]/60 hover:bg-[#131A30] text-[#4ADE80] font-bold px-2.5 py-1 rounded text-[10px] flex items-center gap-1.5 cursor-pointer transition shadow-lg mt-1 font-mono"
                        title="Tarik pembaruan data order dari database"
                      >
                        <i className="fas fa-arrows-rotate text-[#4ADE80]"></i> Segarkan Data
                      </button>
                    </div>
                  </div>

                  {/* HIGHLY VISUAL EXTRA PACKING NOTICE */}
                  {selectedTask.extraPacking && (
                    <div className="mb-4 bg-gradient-to-r from-amber-500/15 via-amber-500/5 to-amber-500/15 border border-amber-400/50 rounded-xl p-3 flex items-center gap-3 shadow-[0_0_15px_rgba(245,158,11,0.15)] text-left">
                      <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400 text-amber-400 flex items-center justify-center shrink-0 text-base animate-bounce">
                        <i className="fas fa-box-open"></i>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="text-amber-300 text-[10.5px] font-black uppercase tracking-wider">
                          Wajib Ekstra Packing Tambahan
                        </h4>
                        <p className="text-white text-[10.5px] leading-relaxed mt-0.5 font-bold">
                          Pelanggan memesan ekstra packing! Pastikan stiker dipacking aman menggunakan paralon/karton tebal atau tambahan pelindung sesuai SOP tim QC.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* List associated stiker items card */}
                  <div className="space-y-3 max-h-[320px] md:max-h-[500px] overflow-y-auto task-list pr-1.5 mb-5">
                    {relevantItems.map((item, idx) => {
                      const originFilename = getFormattedDownloadName(item, selectedTask.orderNumber, "original");
                      const layoutFilename = getFormattedDownloadName(item, selectedTask.orderNumber, "layout");
                      const cuttingFilename = getFormattedDownloadName(item, selectedTask.orderNumber, "cutting");

                      const unit = item.isLayoutKertas ? "Pcs" : (item.type === "Outdoor" ? "Pcs" : "Lbr");
                      const measure = item.type === "Outdoor" ? "cm" : "mm";

                      // Calculate paper sheet requirements if it is a Layout Kertas
                      let calculatedSheets = 0;
                      let fitsPerSheet = 1;
                      let showKertasCalculation = false;

                      if (item.isLayoutKertas) {
                        showKertasCalculation = true;
                        
                        // If values were saved in database
                        if ((item as any).layoutSheetsNeeded) {
                          calculatedSheets = (item as any).layoutSheetsNeeded;
                          fitsPerSheet = (item as any).layoutTotalFit || 1;
                        } else {
                          // Dynamic fallback estimator in cm
                          let cmW = 14.8;
                          let cmH = 21;
                          const matchSize = (item.ukuran || "").match(/(\d+[\.,]?\d*)\s*[x\*]\s*(\d+[\.,]?\d*)/);
                          if (matchSize) {
                            cmW = parseFloat(matchSize[1].replace(",", "."));
                            cmH = parseFloat(matchSize[2].replace(",", "."));
                          }
                          
                          // Sheet area is 310x470 mm (31x47 cm)
                          const colsP = Math.floor(31.0 / (cmW || 1)) || 1;
                          const rowsP = Math.floor(47.0 / (cmH || 1)) || 1;
                          const totalP = colsP * rowsP;

                          const colsL = Math.floor(31.0 / (cmH || 1)) || 1;
                          const rowsL = Math.floor(47.0 / (cmW || 1)) || 1;
                          const totalL = colsL * rowsL;

                          fitsPerSheet = Math.max(totalP, totalL, 1);
                          calculatedSheets = Math.ceil(item.qty / fitsPerSheet);
                        }
                      }

                      return (
                        <div
                          key={idx}
                          className={`bg-[#070B1A] border border-[#7C4DFF]/15 rounded-xl p-3 relative ${
                            item.type === "Digital A3+"
                              ? "border-l-4 border-l-[#7C4DFF]"
                              : "border-l-4 border-l-[#5B8CFF]"
                          } hover-glow-effect transition duration-300`}
                        >
                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                            {/* Left: Thumbnail & Spec details */}
                            <div className="lg:col-span-7 flex gap-4 items-start min-w-0 bg-[#0E1325]/40 p-3.5 rounded-xl border border-[#7C4DFF]/10 shadow-inner">
                              {/* Thumbnail loader */}
                              <div className="flex flex-col gap-2 items-center shrink-0">
                                <div
                                  onMouseEnter={(e) => {
                                    if (item.fileURL) {
                                      setHoveredFile({ url: item.fileURL, name: item.fileName || "File Desain" });
                                    }
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const showOnLeft = rect.left + rect.width + 255 > window.innerWidth;
                                    setHoverCoords({
                                      x: showOnLeft ? Math.max(10, rect.left - 235) : rect.left + rect.width + 12,
                                      y: Math.max(10, rect.top - 80)
                                    });
                                  }}
                                  onMouseMove={(e) => {
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const showOnLeft = rect.left + rect.width + 255 > window.innerWidth;
                                    setHoverCoords({
                                      x: showOnLeft ? Math.max(10, rect.left - 235) : rect.left + rect.width + 12,
                                      y: Math.max(10, rect.top - 80)
                                    });
                                  }}
                                  onMouseLeave={() => {
                                    setHoveredFile(null);
                                  }}
                                  className="shrink-0"
                                >
                                  <SafeThumbnail
                                    src={item.fileURL}
                                    fileName={item.fileName}
                                    className="w-[72px] h-[72px] md:w-[96px] md:h-[96px] rounded-xl border-2 border-[#7C4DFF]/35 bg-[#0E1325] cursor-zoom-in hover:scale-[1.05] hover:shadow-[0_0_15px_rgba(124,77,255,0.25)] hover:border-[#7C4DFF]/90 transition duration-200 shadow-md shadow-black/25"
                                    imgClassName="w-full h-full object-cover rounded-xl"
                                    fallbackText={item.bahan?.substring(0, 2).toUpperCase() || "IMG"}
                                    alt="stiker thumb"
                                    onClick={() => setZoomedImageSrc(item.fileURL)}
                                  />
                                </div>
                                <span className="text-white bg-[#5B8CFF]/20 border border-[#5B8CFF]/30 font-mono text-[10px] md:text-xs font-black px-2.5 py-1 rounded-lg text-center block max-w-full truncate shadow shadow-black/45">
                                  {item.qty} {unit}
                                </span>
                              </div>

                              <div className="flex-1 space-y-2 min-w-0 text-left pl-1">
                                <div>
                                  <span className="text-[9.5px] uppercase font-bold text-[#94A3B8]/60 tracking-wider block mb-0.5 select-none">Bahan Cetak:</span>
                                  <strong className="text-white bg-[#131A30] border border-[#7C4DFF]/30 px-2 py-0.5 rounded-md text-[11.5px] md:text-xs font-black block w-fit shadow-md shadow-black/30">
                                    {item.bahan}
                                  </strong>
                                </div>

                                <div className="space-y-1 text-[11.5px] md:text-xs text-[#94A3B8]/95 leading-relaxed">
                                  <div>
                                    Ukuran: <strong className="text-white font-extrabold">{getFormattedUkuran(item)}</strong>
                                  </div>
                                  {item.polaPotong && (
                                    <div className="flex items-center gap-1 flex-wrap mt-0.5">
                                      <span>Pola Potong:</span>
                                      <strong className="text-[#5B8CFF] font-black bg-[#5B8CFF]/15 border border-[#5B8CFF]/25 px-1.5 py-0.5 rounded text-[10px] uppercase leading-none">
                                        {item.polaPotong}
                                      </strong>
                                    </div>
                                  )}
                                </div>

                                {showKertasCalculation && (
                                  <div className="mt-2.5 p-2.5 bg-gradient-to-r from-emerald-500/15 via-[#131A30]/80 to-emerald-500/15 border border-emerald-500/40 rounded-xl relative overflow-hidden flex flex-col gap-0.5 text-left shadow-lg">
                                    <div className="flex items-center gap-1.5">
                                      <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                      <span className="text-[9px] font-black text-[#5B8CFF] uppercase tracking-wider block">Kebutuhan Cetak Tim Print</span>
                                    </div>
                                    <div className="text-white text-[11px] font-bold">
                                      Wajib Cetak: <span className="bg-emerald-500 text-black px-2 py-0.5 rounded-md font-black text-xs inline-block animate-pulse">{calculatedSheets} Lembar A3+</span>
                                    </div>
                                    <div className="text-[#94A3B8] text-[9.5px] font-medium font-mono mt-0.5">
                                      (A3+ isi {fitsPerSheet} pcs produk size {getFormattedUkuran(item)})
                                    </div>
                                  </div>
                                )}

                                {/* Action file downloads structure with improved button weight */}
                                <div className="flex gap-2 pt-1.5 flex-wrap text-[11.5px] leading-none">
                                  {activeTab !== "tim-print" && activeTab !== "tim-cutting" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleFileDownload(
                                          item.fileURL,
                                          originFilename,
                                          selectedTask.orderNumber,
                                          selectedTask.id,
                                          item.id || item.fileName,
                                          "original"
                                        )
                                      }
                                      className={`px-3 py-1.5 rounded-lg text-[10.5px] font-black transition flex items-center gap-1.5 border cursor-pointer ${
                                        item.isDesignDownloaded || downloadedUrls[item.fileURL]
                                          ? "bg-[#0E1325] border-[#7C4DFF]/10 text-[#94A3B8]/40"
                                          : "bg-[#7C4DFF]/15 text-[#7C4DFF] border-[#7C4DFF]/35 hover:bg-[#7C4DFF]/25 hover:text-white hover:border-[#7C4DFF]"
                                      }`}
                                    >
                                      <i className="fas fa-file-arrow-up text-[10px]"></i> Design
                                    </button>
                                  )}

                                  {item.layoutItemUrl && activeTab !== "tim-cutting" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleFileDownload(
                                          item.layoutItemUrl!,
                                          layoutFilename,
                                          selectedTask.orderNumber,
                                          selectedTask.id,
                                          item.id || item.fileName,
                                          "layout"
                                        )
                                      }
                                      className={`px-3 py-1.5 rounded-lg text-[10.5px] font-black transition flex items-center gap-1.5 border cursor-pointer ${
                                        item.isLayoutDownloaded || downloadedUrls[item.layoutItemUrl!]
                                          ? "bg-[#0E1325] border-[#7C4DFF]/10 text-[#94A3B8]/40"
                                          : "bg-[#4ADE80]/15 text-[#4ADE80] border-[#4ADE80]/35 hover:bg-[#4ADE80]/25 hover:text-white hover:border-[#4ADE80]"
                                      }`}
                                    >
                                      <i className="fas fa-file-pdf text-[10px]"></i> Layout
                                    </button>
                                  )}

                                  {item.cuttingFileUrl && activeTab !== "tim-print" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleFileDownload(
                                          item.cuttingFileUrl!,
                                          cuttingFilename,
                                          selectedTask.orderNumber,
                                          selectedTask.id,
                                          item.id || item.fileName,
                                          "cutting"
                                        )
                                      }
                                      className={`px-3 py-1.5 rounded-lg text-[10.5px] font-black transition flex items-center gap-1.5 border cursor-pointer ${
                                        item.isCuttingDownloaded || downloadedUrls[item.cuttingFileUrl!]
                                          ? "bg-[#0E1325] border-[#7C4DFF]/10 text-[#94A3B8]/40"
                                          : "bg-[#5B8CFF]/15 text-[#5B8CFF] border-[#5B8CFF]/35 hover:bg-[#5B8CFF]/25 hover:text-white hover:border-[#5B8CFF]"
                                      }`}
                                    >
                                      <i className="fas fa-cut text-[10px]"></i> Pola CDR
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Right: Department action triggers */}
                            <div className="lg:col-span-5 flex flex-col justify-center border-t lg:border-t-0 lg:border-l border-[#7C4DFF]/15 pt-2.5 lg:pt-0 lg:pl-4 min-w-0">
                              {/* STUNNING GLOWING & PULSING NOTED ALERT */}
                              {item.notes && (
                                <div className="mb-2.5 bg-gradient-to-r from-amber-500/10 via-yellow-500/5 to-amber-500/10 border-2 border-amber-500 rounded-xl p-2.5 animate-pulse text-amber-200 shadow-[0_0_15px_rgba(245,158,11,0.25)] flex flex-col gap-1 text-left relative overflow-hidden">
                                  {/* Ambient blinking corner indicator */}
                                  <div className="absolute top-0 right-0 w-8 h-8 bg-amber-500/10 rounded-full blur-sm animate-ping pointer-events-none"></div>
                                  
                                  <div className="flex items-center justify-between border-b border-amber-500/20 pb-1 mb-1 flex-wrap gap-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="flex h-2 w-2 relative">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                                      </span>
                                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#FFF] bg-[#e65100] px-1.5 py-0.5 rounded shadow flex items-center gap-1">
                                        <i className="fas fa-exclamation-triangle text-white animate-bounce"></i>
                                        CATATAN PENTING OPERATOR
                                      </span>
                                    </div>
                                    <span className="text-[8.5px] font-mono text-amber-400/90 font-bold bg-[#070b1a] px-1 py-0.5 rounded border border-amber-500/20">
                                      {item.polaPotong ? `Pola: ${item.polaPotong}` : "Sesuai File"}
                                    </span>
                                  </div>
                                  <p className="text-xs md:text-[13px] font-black leading-relaxed break-words whitespace-pre-wrap text-[#FFF] select-all drop-shadow p-1.5 bg-black/40 rounded-lg border border-amber-500/15">
                                    "{item.notes}"
                                  </p>
                                </div>
                              )}

                              {activeTab === "tim-layout" ? (
                                <div className="w-full">
                                  {item.statusLayout === "Selesai" ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = selectedTask.items.map((it) => {
                                          if (it.id && item.id ? it.id === item.id : it.fileName === item.fileName) {
                                            const needsCutting = !cleanPolaCheck(it.polaPotong);
                                            return {
                                              ...it,
                                              statusLayout: "Pending" as const,
                                              statusPrint: "Pending" as const,
                                              statusCutting: needsCutting ? ("Pending" as const) : ("Tidak Perlu" as const),
                                              statusQC: "Pending" as const,
                                            };
                                          }
                                          return it;
                                        });
                                        updateOrderDataInDb(selectedTask.id, updated);
                                        showToast(
                                          "Kembali ke Layout",
                                          `Item [${item.fileName}] diatur ulang untuk revisi.`
                                        );
                                      }}
                                      className="bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 font-extrabold px-2.5 py-1.5 rounded-lg text-[10px] flex items-center justify-center gap-1.5 duration-200 cursor-pointer w-full leading-none font-mono"
                                    >
                                      <i className="fas fa-rotate-left text-[9px]"></i> Revisi Layout Item Ini
                                    </button>
                                  ) : item.type === "Digital A3+" ? (
                                    <div className="space-y-1.5">
                                      {/* Smart Layout Launcher */}
                                      {item.isLayoutKertas ? (
                                        <a
                                          href={`/?page=layout-kertas&fileURL=${encodeURIComponent(
                                            item.fileURL
                                          )}&orderId=${selectedTask.id}&itemUniqueId=${encodeURIComponent(item.id || "")}&itemId=${encodeURIComponent(
                                            item.fileName
                                          )}&width=${parseFloat(item.ukuran.split("x")[0]) * 10}&height=${
                                            parseFloat(item.ukuran.split("x")[1]) * 10
                                          }&orderNumber=${encodeURIComponent(
                                            selectedTask.orderNumber
                                          )}&jenisOrder=${encodeURIComponent(
                                            item.bahan
                                          )}&qty=${item.qty}&pengiriman=${encodeURIComponent(
                                            selectedTask.shippingOption
                                          )}&isTwoSided=${item.isTwoSided ? "true" : "false"}&fileURLBack=${encodeURIComponent(
                                            item.fileURLBack || ""
                                          )}&fileNameBack=${encodeURIComponent(
                                            item.fileNameBack || ""
                                          )}&paperPreset=${item.paperPreset || "custom"}&sbUrl=${encodeURIComponent(
                                            localStorage.getItem("SETTINGS_SUPABASE_URL") || ""
                                          )}&sbKey=${encodeURIComponent(
                                            localStorage.getItem("SETTINGS_SUPABASE_ANON_KEY") || ""
                                          )}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="w-full bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-700 hover:to-teal-600 text-white font-extrabold py-1.5 px-3 rounded-lg shadow-md transition flex items-center justify-center gap-1.5 text-[10px] leading-none text-center"
                                        >
                                          <i className="fas fa-file-invoice text-[11px]"></i> Layout Kertas
                                        </a>
                                      ) : !cleanPolaCheck(item.polaPotong) ? (
                                        <div className="bg-[#0E1325] border border-[#5B8CFF]/20 rounded-lg p-1.5 text-blue-300 text-[9px] leading-tight shadow-md text-left">
                                          <p className="font-semibold flex items-center gap-1 text-blue-300">
                                            <i className="fas fa-info-circle text-blue-400"></i> Pola Custom
                                          </p>
                                          Layout otomatis tidak tersedia. Silakan layout manual lalu upload file.
                                        </div>
                                      ) : (
                                        <a
                                          href={`/?page=layout-cerdas&fileURL=${encodeURIComponent(
                                            item.fileURL
                                          )}&orderId=${selectedTask.id}&itemUniqueId=${encodeURIComponent(item.id || "")}&itemId=${encodeURIComponent(
                                            item.fileName
                                          )}&width=${parseFloat(item.ukuran.split("x")[0]) * 10}&height=${
                                            parseFloat(item.ukuran.split("x")[1]) * 10
                                          }&shape=${
                                            (item.polaPotong || "").trim().toLowerCase() === "bulat"
                                              ? "circle"
                                              : "rect"
                                          }&orderNumber=${encodeURIComponent(
                                            selectedTask.orderNumber
                                          )}&jenisOrder=${encodeURIComponent(
                                            item.bahan
                                          )}&qty=${item.qty}&pengiriman=${encodeURIComponent(
                                            selectedTask.shippingOption
                                          )}&sbUrl=${encodeURIComponent(
                                            localStorage.getItem("SETTINGS_SUPABASE_URL") || ""
                                          )}&sbKey=${encodeURIComponent(
                                            localStorage.getItem("SETTINGS_SUPABASE_ANON_KEY") || ""
                                          )}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="w-full bg-[#7C4DFF] hover:bg-[#7C4DFF]/90 text-white font-extrabold py-1.5 px-3 rounded-lg shadow transition flex items-center justify-center gap-1 text-[10px] leading-none text-center"
                                        >
                                          <i className="fas fa-wand-magic-sparkles"></i> Layout Cerdas
                                        </a>
                                      )}

                                      {/* Visual Indicators for Uploaded Layout and Pola Cutting CDR */}
                                      <div className="mb-2 mt-1">
                                        {(() => {
                                          const needsPola = !cleanPolaCheck(item.polaPotong);
                                          const hasLayout = !!item.layoutItemUrl;
                                          const hasPola = !!item.cuttingFileUrl;

                                          if (needsPola) {
                                            if (hasLayout && hasPola) {
                                              return (
                                                <div className="bg-emerald-500/10 border border-emerald-500 rounded-lg p-2 shadow-[0_0_10px_rgba(16,185,129,0.2)] flex items-center gap-2">
                                                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                                                    <i className="fas fa-check-double text-xs animate-bounce"></i>
                                                  </div>
                                                  <div className="min-w-0 flex-1">
                                                    <p className="text-[#FFF] text-[10px] font-black uppercase tracking-wider">
                                                      LAYOUT & POLA COMPLETED
                                                    </p>
                                                    <p className="text-emerald-400 font-extrabold text-[9.5px] leading-tight">
                                                      Semua file lengkap & siap diproses!
                                                    </p>
                                                  </div>
                                                </div>
                                              );
                                            } else {
                                              return (
                                                <div className="bg-amber-500/10 border border-amber-500/50 rounded-lg p-2 flex flex-col gap-1.5 shadow-[0_0_8px_rgba(245,158,11,0.15)]">
                                                  <div className="flex items-center gap-1.5">
                                                    <i className="fas fa-arrows-spin text-amber-400 animate-spin text-[10px]"></i>
                                                    <p className="text-white text-[9.5px] font-black uppercase tracking-wider">
                                                      DRAF PROSES LAYOUT & POLA
                                                    </p>
                                                  </div>
                                                  <div className="flex flex-wrap gap-1 text-[9px]">
                                                    <span className={`px-1.5 py-0.5 rounded font-black flex items-center gap-1 ${hasLayout ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse'}`}>
                                                      <i className={hasLayout ? "fas fa-check-circle text-emerald-400" : "fas fa-clock text-rose-400 animate-pulse"}></i>
                                                      PDF Layout: {hasLayout ? "Ready" : "Wajib"}
                                                    </span>
                                                    <span className={`px-1.5 py-0.5 rounded font-black flex items-center gap-1 ${hasPola ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse'}`}>
                                                      <i className={hasPola ? "fas fa-check-circle text-emerald-400" : "fas fa-clock text-rose-400 animate-pulse"}></i>
                                                      Pola CDR: {hasPola ? "Ready" : "Wajib"}
                                                    </span>
                                                  </div>
                                                </div>
                                              );
                                            }
                                          } else {
                                            // Standard Pola (Kotak/Bulat, dll) - Only needs Layout PDF
                                            if (hasLayout) {
                                              return (
                                                <div className="bg-emerald-500/10 border border-emerald-500 rounded-lg p-2 shadow-[0_0_10px_rgba(16,185,129,0.2)] flex items-center gap-2">
                                                  <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                                                    <i className="fas fa-check text-xs animate-bounce"></i>
                                                  </div>
                                                  <div className="min-w-0 flex-1">
                                                    <p className="text-white text-[10px] font-black uppercase tracking-wider">
                                                      LAYOUT PDF SELESAI
                                                    </p>
                                                    <p className="text-emerald-400 font-extrabold text-[9.5px] leading-tight">
                                                      PDF Layout stiker berhasil diunggah!
                                                    </p>
                                                  </div>
                                                </div>
                                              );
                                            } else {
                                              return (
                                                <div className="bg-rose-500/15 border border-rose-500/60 rounded-lg p-2 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.2)] flex items-center gap-2">
                                                  <div className="w-6 h-6 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                                                    <i className="fas fa-clock text-xs animate-pulse"></i>
                                                  </div>
                                                  <div className="min-w-0 flex-1 text-left">
                                                    <p className="text-white text-[9.5px] font-black uppercase tracking-wider animate-pulse">
                                                      MENUNGGU LAYOUT PDF
                                                    </p>
                                                    <p className="text-rose-400 font-extrabold text-[9px] mt-0.5 leading-tight">
                                                      Silakan layout & upload PDF layout.
                                                    </p>
                                                  </div>
                                                </div>
                                              );
                                            }
                                          }
                                        })()}
                                      </div>

                                      {/* File upload inputs triggers */}
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <div className="relative">
                                          <input
                                            type="file"
                                            id={`manual-inp-layout-${idx}`}
                                            className="hidden"
                                            accept=".pdf,.ai,.cdr,.png"
                                            onChange={(e) => {
                                              const f = e.target.files?.[0];
                                              if (f)
                                                triggerManualWorkflowUpload(
                                                  f,
                                                  "layout",
                                                  selectedTask.id,
                                                  item.fileName,
                                                  item.id
                                                );
                                            }}
                                          />
                                          <button
                                            type="button"
                                            onClick={() =>
                                              document.getElementById(`manual-inp-layout-${idx}`)?.click()
                                            }
                                            className="bg-[#0E1325] border border-[#7C4DFF]/30 text-white hover:bg-[#7C4DFF]/15 hover:border-[#7C4DFF]/80 font-bold px-2 py-1 rounded-md text-[9px] flex items-center gap-1 transition-all cursor-pointer leading-none"
                                          >
                                            <i className="fas fa-upload text-[#7C4DFF] text-[8px]"></i>
                                            {item.layoutItemUrl ? "PDF Layout" : "Upload Layout"}
                                          </button>
                                        </div>

                                        {!cleanPolaCheck(item.polaPotong) && (
                                          <div className="relative">
                                            <input
                                              type="file"
                                              id={`manual-inp-cut-${idx}`}
                                              className="hidden"
                                              accept=".cdr"
                                              onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (f)
                                                  triggerManualWorkflowUpload(
                                                    f,
                                                    "cutting",
                                                    selectedTask.id,
                                                    item.fileName, item.id
                                                  );
                                              }}
                                            />
                                            <button
                                              type="button"
                                              onClick={() =>
                                                document.getElementById(`manual-inp-cut-${idx}`)?.click()
                                              }
                                              className="bg-[#0E1325] border border-[#5B8CFF]/40 text-[#5B8CFF] hover:bg-[#5B8CFF]/10 font-bold px-2 py-1 rounded-md text-[9px] flex items-center gap-1 transition-all cursor-pointer leading-none"
                                            >
                                              <i className="fas fa-upload text-[#5B8CFF] text-[8px]"></i>
                                              {item.cuttingFileUrl ? "Pola CDR" : "Upload Pola"}
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="space-y-2 w-full">
                                      {item.type === "Outdoor" && (
                                        <a
                                          href={`/?page=layout-banner&fileURL=${encodeURIComponent(
                                            item.fileURL
                                          )}&orderId=${selectedTask.id}&itemUniqueId=${encodeURIComponent(item.id || "")}&itemId=${encodeURIComponent(
                                            item.fileName
                                          )}&width=${parseFloat(item.ukuran.split("x")[0]) || 200}&height=${
                                            parseFloat(item.ukuran.split("x")[1]) || 100
                                          }&orderNumber=${encodeURIComponent(
                                            selectedTask.orderNumber
                                          )}&jenisOrder=${encodeURIComponent(
                                            item.bahan
                                          )}&qty=${item.qty}&notes=${encodeURIComponent(
                                            item.notes || ""
                                          )}&pengiriman=${encodeURIComponent(
                                            selectedTask.shippingOption
                                          )}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={() => handleLayoutBannerClick(item, selectedTask.id)}
                                          className="w-full bg-gradient-to-r from-purple-600 to-fuchsia-500 hover:from-purple-700 hover:to-fuchsia-600 border border-purple-500/30 text-white font-extrabold py-1.5 px-3 rounded-lg shadow transition flex items-center justify-center gap-1.5 text-[10px] leading-none text-center cursor-pointer mb-2"
                                        >
                                          <i className="fas fa-magic text-[11px]"></i> Layout Banner
                                        </a>
                                      )}
                                      <div className="bg-[#0E1325] border border-[#5B8CFF]/20 rounded-lg p-2 text-[#94A3B8] text-[9.5px] flex items-center gap-1.5 leading-tight text-left">
                                        <i className="fas fa-download text-[#5B8CFF] shrink-0"></i>
                                        <span>Gunakan Layout Eksternal. Potong & layout sesuai pesanan.</span>
                                      </div>
                                      
                                      {/* Download status indicator */}
                                      {(item.isDesignDownloaded || downloadedUrls[item.fileURL]) ? (
                                        <div className="bg-emerald-500/10 border border-emerald-500 rounded-lg p-2 shadow-[0_0_10px_rgba(16,185,129,0.2)] flex items-center gap-2 text-left">
                                          <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                                            <i className="fas fa-check-double text-[10px] animate-bounce"></i>
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-[#FFF] text-[10px] font-black uppercase tracking-wider mb-0.5">
                                              DESIGN SUDAH DI-DOWNLOAD
                                            </p>
                                            <p className="text-emerald-400 font-extrabold text-[9px] leading-tight">
                                              Siap proses cetak & layout outdoor!
                                            </p>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="bg-[#5B8CFF]/10 border border-[#5B8CFF]/45 rounded-lg p-2 animate-pulse shadow-[0_0_8px_rgba(91,140,255,0.15)] flex items-center gap-2 text-left">
                                          <div className="w-6 h-6 rounded-full bg-[#5B8CFF]/20 text-[#5B8CFF] flex items-center justify-center shrink-0 border border-[#5B8CFF]/30">
                                            <i className="fas fa-arrow-down text-[10px] animate-bounce"></i>
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <p className="text-white text-[9.5px] font-black uppercase tracking-wider">
                                              BELUM DI-DOWNLOAD
                                            </p>
                                            <p className="text-[#94A3B8] font-extrabold text-[9px] leading-tight">
                                              Wajib unduh file di kiri terlebih dahulu!
                                            </p>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                /* Prints, Cutting, QC timeline */
                                activeTab === "tim-print" ? (
                                  <div className="w-full text-left">
                                    {(item.isLayoutDownloaded || (item.layoutItemUrl && downloadedUrls[item.layoutItemUrl])) ? (
                                      <div className="bg-emerald-500/10 border-2 border-emerald-500 rounded-xl p-3 shadow-[0_0_15px_rgba(16,185,129,0.3)] flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                                          <i className="fas fa-check-double text-base animate-bounce"></i>
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <p className="text-[#FFF] text-[11px] font-black uppercase tracking-wider mb-0.5 flex items-center gap-1.5">
                                            <span className="h-2 w-2 rounded-full bg-emerald-400 inline-block animate-ping"></span>
                                            FILE TELAH DIDOWNLOAD
                                          </p>
                                          <p className="text-emerald-400 font-extrabold text-xs leading-snug">
                                            Siap cetak {item.isLayoutKertas ? "Kertas" : "Stiker"} ini di mesin cetak!
                                            {showKertasCalculation && (
                                              <span className="block mt-1.5 bg-emerald-500 text-black px-2.5 py-1 rounded-md font-black text-xs w-fit animate-pulse shadow shadow-black">
                                                MUST CETAK: {calculatedSheets} LEMBAR A3+
                                              </span>
                                            )}
                                          </p>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="bg-rose-500/15 border-2 border-rose-500 rounded-xl p-3.5 animate-pulse shadow-[0_0_20px_rgba(239,68,68,0.4)] flex items-center gap-3.5">
                                        <div className="w-10 h-10 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 border-2 border-rose-500/40">
                                          <i className="fas fa-exclamation-circle text-lg animate-bounce"></i>
                                        </div>
                                        <div className="min-w-0 flex-1">
                                          <div className="bg-red-600 text-white font-black text-[9px] uppercase px-1.5 py-0.5 rounded-md tracking-widest w-fit mb-1 flex items-center gap-1 shadow shadow-black">
                                            <i className="fas fa-warning animate-spin-slow"></i> PERINGATAN CETAK
                                          </div>
                                          <p className="text-white text-[12.5px] font-extrabold leading-tight">
                                            PROSES CETAK TERTUNDA
                                          </p>
                                          <p className="text-rose-400/90 font-black text-[11px] mt-0.5 leading-normal">
                                            Harap download <span className="bg-black/35 px-1 py-0.5 rounded text-white underline font-extrabold font-mono">PDF Layout</span> di sebelah kiri terlebih dahulu!
                                            {showKertasCalculation && (
                                              <span className="block mt-1.5 bg-emerald-500/10 border border-emerald-500/35 text-emerald-300 p-1.5 rounded-lg text-[10px] font-bold">
                                                ⚠️ Wajib Cetak: <span className="underline text-white font-extrabold">{calculatedSheets} Lembar A3+</span> (Isi {fitsPerSheet} pcs/sheet)
                                              </span>
                                            )}
                                          </p>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="bg-[#0e1325]/60 border border-[#7c4dff]/10 rounded-lg p-2 w-full text-[10px] text-left font-mono">
                                    <div className="text-[9px] uppercase font-bold text-[#94a3b8]/50 tracking-wider mb-1">
                                      Status Progress Item:
                                    </div>
                                    <div className="flex items-center gap-1 flex-wrap">
                                      <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded text-[9px] flex items-center gap-0.5">
                                        <i className="fas fa-circle-check"></i> L-Layout
                                      </span>
                                      <i className="fas fa-chevron-right text-slate-600 text-[8px]"></i>

                                      {item.statusPrint === "Selesai" ? (
                                        <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded text-[9px] flex items-center gap-0.5">
                                          <i className="fas fa-circle-check"></i> L-Print
                                        </span>
                                      ) : (
                                        <span className="bg-[#7C4DFF]/10 border border-[#7C4DFF]/20 text-[#7C4DFF] px-1.5 py-0.5 rounded text-[9px] flex items-center gap-0.5 animate-pulse">
                                          <i className="fas fa-hourglass-half"></i> L-Print
                                        </span>
                                      )}
                                      <i className="fas fa-chevron-right text-slate-600 text-[8px]"></i>

                                      {item.statusCutting === "Selesai" ? (
                                        <span className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded text-[9px] flex items-center gap-0.5">
                                          <i className="fas fa-circle-check"></i> L-Cut
                                        </span>
                                      ) : (
                                        <span
                                          className={`${
                                            activeTab === "tim-cutting"
                                              ? "bg-amber-500/10 border-amber-500/20 text-amber-400 animate-pulse"
                                              : "bg-slate-800/40 border-slate-700/30 text-slate-500"
                                          } px-1.5 py-0.5 rounded text-[9px] flex items-center gap-0.5`}
                                        >
                                          <i className="fas fa-hourglass-half"></i> L-Cut
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Submit panel handlers */}
                <div className="pt-4 border-t border-[#7C4DFF]/20">
                  {activeTab === "tim-layout" && (
                    <div className="space-y-2">
                      {layoutSubtype === "Digital A3+" ? (
                        (() => {
                          const allReady = relevantItems.every(
                            (it) =>
                              it.layoutItemUrl && (cleanPolaCheck(it.polaPotong) ? true : it.cuttingFileUrl)
                          );

                          return (
                            <div className="flex flex-col gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  // Update layout status for layoutSubtype matching items
                                  const updated = selectedTask.items.map((it) => {
                                    if (it.type === layoutSubtype) {
                                      return { ...it, statusLayout: "Selesai" as const };
                                    }
                                    return it;
                                  });
                                  updateOrderDataInDb(selectedTask.id, updated);
                                  setSelectedTaskId(null);
                                }}
                                disabled={!allReady}
                                className="w-full bg-[#4ADE80] hover:bg-[#4ADE80]/90 disabled:bg-[#0E1325] disabled:text-[#94A3B8]/30 disabled:border disabled:border-[#7C4DFF]/10 disabled:cursor-not-allowed text-[#070B1A] font-extrabold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 transition duration-300 pointer-events-auto cursor-pointer"
                              >
                                Selesaikan Tugas Layout & Kirim ke Tim Print
                              </button>

                              {!allReady && (
                                <div className="bg-[#0E1325] border border-[#7C4DFF]/25 text-[#94A3B8] rounded-xl p-3.5 mt-1 text-[10.5px] text-left">
                                  <p className="font-bold mb-1 text-amber-400">
                                    <i className="fas fa-circle-exclamation mr-1"></i> Persyaratan Penyelesaian
                                    Layout:
                                  </p>
                                  <ul className="list-disc pl-4 space-y-1 text-[#94A3B8]/80 leading-normal">
                                    {relevantItems.some((it) => !it.layoutItemUrl) && (
                                      <li>
                                        Selesaikan layout pada masing-masing item stiker di atas memakai tombol{" "}
                                        <strong>"Buka Layout Cerdas"</strong> atau upload secara manual.
                                      </li>
                                    )}
                                    {relevantItems.some(
                                      (it) => !cleanPolaCheck(it.polaPotong) && !it.cuttingFileUrl
                                    ) && (
                                      <li>
                                        Pola Potong selain Kotak/Bulat wajib mengunggah file Pola CDR stiker
                                        dengan menekan tombol <strong>"Upload Pola CDR"</strong>.
                                      </li>
                                    )}
                                  </ul>
                                </div>
                              )}
                            </div>
                          );
                        })()
                      ) : (
                        (() => {
                          const allDownloaded = relevantItems.every((it) => it.isDesignDownloaded || downloadedUrls[it.fileURL]);
                          return (
                            <div className="flex flex-col gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = selectedTask.items.map((it) => {
                                    if (it.type === "Outdoor") {
                                      return {
                                        ...it,
                                        statusLayout: "Selesai" as const,
                                        statusPrint: "Tidak Perlu" as const,
                                        statusCutting: "Tidak Perlu" as const,
                                        statusQC: "Pending" as const,
                                      };
                                    }
                                    return it;
                                  });
                                  updateOrderDataInDb(selectedTask.id, updated);
                                  setSelectedTaskId(null);
                                }}
                                disabled={!allDownloaded}
                                className="w-full bg-[#4ADE80] hover:bg-[#4ADE80]/90 disabled:bg-[#0E1325] disabled:text-[#94A3B8]/30 disabled:border disabled:border-[#7C4DFF]/10 disabled:cursor-not-allowed text-[#070B1A] font-extrabold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 transition duration-300 pointer-events-auto cursor-pointer"
                              >
                                Selesaikan Tugas Layout Outdoor Banner
                              </button>

                              {!allDownloaded ? (
                                <div className="bg-[#0E1325] border border-amber-500/25 text-[#94A3B8] rounded-xl p-3.5 mt-1 text-[10.5px] text-left">
                                  <p className="font-bold mb-1 text-amber-400">
                                    <i className="fas fa-circle-exclamation mr-1"></i> File Belum Diakses/Diunduh:
                                  </p>
                                  <p className="text-[#94A3B8]/80 leading-normal">
                                    Silakan klik tombol <strong>Design</strong> untuk mengunduh, atau tombol <strong>Layout Banner</strong> terlebih dahulu agar sistem mencatat pekerjaan ini telah diperiksa sebelum diselesaikan.
                                  </p>
                                </div>
                              ) : (
                                <div className="bg-[#0E1325] border border-emerald-500/25 text-[#94A3B8] rounded-xl p-3.5 mt-1 text-[10.5px] text-left">
                                  <p className="font-bold mb-1 text-emerald-400">
                                    <i className="fas fa-circle-check mr-1"></i> Siap Diselesaikan:
                                  </p>
                                  <p className="text-[#94A3B8]/80 leading-normal">
                                    File desain telah diakses! Anda dapat menekan tombol hijau di atas untuk memindahkan tugas spanduk ini langsung ke tim QC & manual finishing.
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })()
                      )}
                    </div>
                  )}

                  {activeTab === "tim-print" && (
                    (() => {
                      const pendingDownloads = relevantItems.some(
                        (it) => it.layoutItemUrl && !it.isLayoutDownloaded && !downloadedUrls[it.layoutItemUrl]
                      );

                      const layoutItems = relevantItems.filter(it => it.layoutItemUrl);
                      const hasMultipleLayouts = layoutItems.length > 1;

                      const unduhSemuaLayoutSheet = () => {
                        layoutItems.forEach((item, idx) => {
                          if (item.layoutItemUrl) {
                            const layoutFilename = getFormattedDownloadName(item, selectedTask.orderNumber, "layout");
                            setTimeout(() => {
                              handleFileDownload(
                                item.layoutItemUrl!,
                                layoutFilename,
                                selectedTask.orderNumber,
                                selectedTask.id,
                                item.id || item.fileName,
                                "layout"
                              );
                            }, idx * 300);
                          }
                        });
                      };

                      return (
                        <div className="space-y-2.5 w-full">
                          {hasMultipleLayouts && (
                            <button
                              type="button"
                              onClick={unduhSemuaLayoutSheet}
                              className="w-full bg-[#3B82F6] hover:bg-[#2563EB] text-white font-extrabold py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg pointer-events-auto cursor-pointer mb-2 border border-blue-500/30"
                            >
                              <i className="fas fa-file-pdf"></i> Unduh Semua Layout Sheet ({layoutItems.length} File)
                            </button>
                          )}
                          
                          {pendingDownloads && (
                            <div className="bg-[#0E1325] border border-[#7C4DFF]/25 rounded-xl p-3.5 text-amber-400 text-xs flex items-start gap-2.5 shadow-md text-left">
                              <i className="fas fa-exclamation-triangle mt-0.5 text-amber-500 animate-pulse text-sm"></i>
                              <div className="leading-relaxed flex-1">
                                <p className="font-bold text-amber-300 mb-0.5">Konfirmasi Selesai Terkunci</p>
                                Tim Print belum mendownload file <strong>Layout Sheet (PDF)</strong> untuk semua
                                item di order ini. Silakan klik tombol{" "}
                                <strong className="text-[#4ADE80]">Layout Sheet</strong> di atas terlebih dahulu
                                untuk menghindari kesalahan cetak.
                              </div>
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={pendingDownloads}
                            onClick={() => {
                              const updated = selectedTask.items.map((it) => {
                                if (it.type === "Digital A3+" && it.statusLayout === "Selesai") {
                                  return { ...it, statusPrint: "Selesai" as const };
                                }
                                return it;
                              });
                              updateOrderDataInDb(selectedTask.id, updated);
                              setSelectedTaskId(null);
                            }}
                            className="w-full bg-[#4ADE80] hover:bg-[#4ADE80]/90 disabled:opacity-30 disabled:cursor-not-allowed disabled:bg-[#0E1325] disabled:text-[#94A3B8]/60 text-[#070B1A] font-extrabold py-3.5 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg pointer-events-auto cursor-pointer"
                          >
                            <i className="fas fa-print"></i> Konfirmasi Selesai Cetak & Kirim ke Tim Potong
                          </button>
                        </div>
                      );
                    })()
                  )}

                  {activeTab === "tim-cutting" && (
                    (() => {
                      const hasCuttingFiles = relevantItems.some((it) => it.cuttingFileUrl);
                      const pendingCuttingDownloads =
                        hasCuttingFiles &&
                        relevantItems.some((it) => it.cuttingFileUrl && !it.isCuttingDownloaded && !downloadedUrls[it.cuttingFileUrl]);

                      return (
                        <div className="space-y-2.5 w-full">
                          {pendingCuttingDownloads && (
                            <div className="bg-[#0E1325] border border-[#7C4DFF]/25 rounded-xl p-3.5 text-amber-400 text-xs flex items-start gap-2.5 shadow-md text-left">
                              <i className="fas fa-exclamation-triangle mt-0.5 text-amber-500 animate-pulse text-sm"></i>
                              <div className="leading-relaxed flex-1">
                                <p className="font-bold text-amber-300 mb-0.5">Konfirmasi Potong Terkunci</p>
                                Tim Cutting belum mendownload file <strong>Pola CDR</strong> untuk semua item
                                dengan pola custom di order ini. Silakan klik tombol{" "}
                                <strong className="text-pink-400">Pola CDR</strong> di atas terlebih dahulu
                                untuk menghindari kesalahan potong.
                              </div>
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={pendingCuttingDownloads}
                            onClick={() => {
                              const updated = selectedTask.items.map((it) => {
                                if (it.type === "Digital A3+" && it.statusPrint === "Selesai") {
                                  return { ...it, statusCutting: "Selesai" as const };
                                }
                                return it;
                              });
                              updateOrderDataInDb(selectedTask.id, updated);
                              setSelectedTaskId(null);
                            }}
                            className="w-full bg-[#7C4DFF] hover:bg-[#7C4DFF]/90 disabled:opacity-30 disabled:cursor-not-allowed disabled:bg-[#0E1325] disabled:text-[#94A3B8]/60 text-white font-extrabold py-3.5 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg pointer-events-auto cursor-pointer"
                          >
                            <i className="fas fa-cut"></i> Tandai Tahap Cutting / Pemotongan Selesai
                          </button>
                        </div>
                      );
                    })()
                  )}

                  {activeTab === "tim-qc" && (
                    <button
                      type="button"
                      onClick={() => {
                        // Mark QC complete for all items of this order (archiving it)
                        const updated = selectedTask.items.map((it) => ({
                          ...it,
                          statusQC: "Selesai" as const,
                        }));
                        updateOrderDataInDb(selectedTask.id, updated);
                        setSelectedTaskId(null);
                      }}
                      className="w-full bg-[#4ADE80] hover:bg-[#4ADE80]/90 text-[#070B1A] font-extrabold py-3.5 px-4 rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-lg pointer-events-auto cursor-pointer"
                    >
                      <i className="fas fa-clipboard-check"></i> Quality Control Lulus - Selesaikan & Arsipkan Order
                    </button>
                  )}
                </div>
              </div>
            );
          })()
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center py-20 px-6">
            <div className="w-16 h-16 bg-[#04010a] border border-violet-800/40 text-purple-400 rounded-2xl flex items-center justify-center text-2xl mb-4 shadow-lg shadow-purple-500/10">
              <i className="fas fa-file-signature animate-pulse"></i>
            </div>
            <p className="font-extrabold text-white text-base tracking-tight">Pilih Order dalam antrian</p>
            <p className="text-xs text-purple-300/70 max-w-xs mt-2 leading-relaxed">
              Silakan pilih salah satu kartu order pada panel kiri untuk diproses oleh tim stiker.
            </p>
          </div>
        )}
      </div>

      {/* FLOATING HOVER PREVIEW PORTAL WITH BORDER GLOW */}
      {hoveredFile && (
        <div
          className="fixed z-[9999] pointer-events-none p-1.5 bg-[#0A0D1A]/98 border-2 border-[#7C4DFF] rounded-2xl shadow-[0_15px_45px_rgba(124,77,255,0.65)] w-52 h-52 flex flex-col items-center justify-center overflow-hidden transition-all duration-75 backdrop-blur-md"
          style={{
            left: `${hoverCoords.x}px`,
            top: `${hoverCoords.y}px`,
          }}
        >
          <div className="w-full h-full relative flex items-center justify-center bg-zinc-950 rounded-xl overflow-hidden shadow-inner font-sans">
            <SafeThumbnail
              src={hoveredFile.url}
              fileName={hoveredFile.name}
              className="w-full h-full rounded-xl"
              imgClassName="w-full h-full object-contain rounded-xl"
              fallbackText="BIG"
              showPdfBadge={false}
            />
            <div className="absolute bottom-1.5 left-1.5 right-1.5 bg-black/70 backdrop-blur-sm p-1 rounded-lg border border-white/5 max-w-full text-center">
              <p className="text-[7.5px] font-black text-white truncate max-w-full block leading-none select-none uppercase tracking-wider font-mono">
                {hoveredFile.name}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
