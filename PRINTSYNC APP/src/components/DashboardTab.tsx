import React, { useState } from "react";
import { Order } from "../types";
import {
  getPriorityLevel,
  sortOrdersByPriority,
  getOverallProgressStatus,
  getStatusBadge,
  isOrderCompleted,
} from "../utils/orderHelpers";
import SafeThumbnail from "./SafeThumbnail";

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

interface DashboardTabProps {
  orders: Order[];
  currentTime: Date;
  handleAdminDelete: (orderId: string, orderName: string) => void;
  setZoomedImageSrc: (src: string | null) => void;
}

export default function DashboardTab({
  orders,
  currentTime,
  handleAdminDelete,
  setZoomedImageSrc,
}: DashboardTabProps) {
  // Local state for filters and pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [urgentFilterOnly, setUrgentFilterOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const itemsPerPage = 12;

  // States for Smart Zoom on Hover
  const [hoveredFile, setHoveredFile] = useState<{ url: string; name: string } | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Derive filtered active orders (not completed)
  const activeOrders = orders.filter((o) => !isOrderCompleted(o));

  let filteredOrders = activeOrders;

  if (searchQuery.trim()) {
    filteredOrders = filteredOrders.filter((o) =>
      o.orderNumber.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }

  if (urgentFilterOnly) {
    filteredOrders = filteredOrders.filter((o) => {
      const priority = getPriorityLevel(o, currentTime);
      return priority.level <= 5; // levels 1 to 5 (Sameday, Offline, H+2, H+1, Cutoff)
    });
  }

  // Sort by priority automatically
  const sortedOrders = sortOrdersByPriority(filteredOrders, currentTime);

  // Total countdown/urgent stiker orders
  const getUrgentCount = () => {
    return activeOrders.filter((o) => {
      const priority = getPriorityLevel(o, currentTime);
      return priority.level <= 5;
    }).length;
  };

  // Pagination total pages
  const totalPages = Math.ceil(sortedOrders.length / itemsPerPage);
  const paginatedOrders = sortedOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="bg-[#131A30] border border-[#7C4DFF]/20 p-5 rounded-2xl shadow-2xl flex flex-col gap-5 animate-fadeIn">
      {/* Search, Filter urgent toggle inputs */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 border-b border-[#7C4DFF]/15 pb-4">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1); // Reset page on filter
            }}
            className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:border-[#7C4DFF] outline-none text-white font-mono"
            placeholder="Cari stiker atau No. Order aktif..."
          />
          <i className="fas fa-search absolute left-3.5 top-3.5 text-[#5B8CFF] text-xs"></i>
        </div>

        {/* Priority checkbox slider */}
        <label className="flex items-center gap-3 cursor-pointer p-2 bg-[#070B1A] border border-[#7C4DFF]/20 rounded-xl text-xs px-4">
          <input
            type="checkbox"
            checked={urgentFilterOnly}
            onChange={(e) => {
              setUrgentFilterOnly(e.target.checked);
              setCurrentPage(1); // Reset page on filter
            }}
            className="h-4.5 w-4.5 rounded border-[#7C4DFF]/30 bg-[#070B1A] text-[#7C4DFF]"
          />
          <span className="font-bold text-[#94A3B8]">Tampilkan Prioritas Saja</span>
        </label>

        {/* Total countdown badge indicator */}
        <div className="shrink-0 bg-rose-500/10 border border-rose-500/20 p-2.5 px-4 rounded-xl flex items-center gap-3 text-rose-400 shadow-md">
          <span className="text-xl font-black">{getUrgentCount()}</span>
          <div className="text-[10px] text-left uppercase leading-none font-bold">
            <span>Wajib Kirim</span>
            <span className="block text-[8px] text-rose-500 mt-0.5">Hari Ini</span>
          </div>
        </div>
      </div>

      {/* Dashboard Table list active orders */}
      <div className="overflow-x-auto text-[#94A3B8]">
        <table className="w-full text-left text-xs border-collapse min-w-[700px]">
          <thead>
            <tr className="border-b border-[#7C4DFF]/15 text-[#7C4DFF] capitalize bg-[#0E1325]">
              <th className="p-3.5 font-bold">No Order</th>
              <th className="p-3.5 font-bold">Desain</th>
              <th className="p-3.5 font-bold">Masuk</th>
              <th className="p-3.5 font-bold">Pengiriman</th>
              <th className="p-3.5 font-bold text-center">Layout</th>
              <th className="p-3.5 font-bold text-center">Print</th>
              <th className="p-3.5 font-bold text-center">Cutting</th>
              <th className="p-3.5 font-bold text-center">QC</th>
              <th className="p-3.5 font-bold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {paginatedOrders.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center py-16 text-[#94A3B8]/60 font-bold">
                  Tidak ada antrian order aktif ditemukan.
                </td>
              </tr>
            ) : (
              paginatedOrders.map((x) => {
                const styleRank = getPriorityLevel(x, currentTime);
                const isExpanded = expandedOrderId === x.id;
                return (
                  <React.Fragment key={x.id}>
                    <tr
                      className={`border-b border-[#7C4DFF]/10 hover:bg-[#7C4DFF]/5 transition ${styleRank.class} ${
                        isExpanded ? "bg-[#7C4DFF]/5" : ""
                      }`}
                    >
                      <td className="p-3 font-extrabold text-white">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setExpandedOrderId(isExpanded ? null : x.id)}
                            className="p-1 text-[#7C4DFF] hover:text-white hover:bg-[#7C4DFF]/15 rounded transition-colors cursor-pointer"
                            title="Klik untuk detail & unduhan berkas"
                          >
                            <i
                              className={`fas ${
                                isExpanded ? "fa-chevron-down" : "fa-chevron-right"
                              } text-[9px] transition-transform duration-300`}
                            ></i>
                          </button>
                          <span className="font-mono text-[12.5px] select-all tracking-wide">{x.orderNumber}</span>
                          {x.extraPacking && (
                            <i className="fas fa-box text-amber-400" title="Ekstra Packing"></i>
                          )}
                          {styleRank.badge && (
                            <span className={`ml-1.5 ${styleRank.badge}`}>
                              <i className={`${styleRank.icon} mr-1`}></i>
                              {styleRank.text}
                            </span>
                          )}
                        </div>
                      </td>
                      {/* Visual design thumbnails row */}
                      <td className="p-3">
                        <div className="flex items-center -space-x-3 hover:-space-x-1 transition-all duration-300">
                          {x.items &&
                            x.items.map((it, idx) => (
                              <div
                                key={idx}
                                onMouseEnter={(e) => {
                                  if (it.fileURL) {
                                    setHoveredFile({ url: it.fileURL, name: it.fileName || "File Desain" });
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
                                onClick={() => {
                                  if (it.fileURL) setZoomedImageSrc(it.fileURL);
                                }}
                                className="w-8 h-8 rounded-lg bg-[#131A30] border border-[#7C4DFF]/30 overflow-hidden shadow-md flex-shrink-0 cursor-pointer relative group transition duration-300 hover:scale-125 hover:z-20 hover:border-[#7C4DFF]"
                                title={`${it.fileName || "Pratinjau"} (Hover untuk zoom instan)`}
                              >
                                <SafeThumbnail
                                  src={it.fileURL || ""}
                                  fileName={it.fileName}
                                  className="w-full h-full rounded-lg"
                                  imgClassName="w-full h-full object-cover rounded-lg"
                                  fallbackText={(it.bahan || "ST").substring(0, 2).toUpperCase()}
                                  alt="thumb"
                                />
                              </div>
                            ))}
                          {(!x.items || x.items.length === 0) && (
                            <span className="text-slate-500 font-mono text-[10px] italic">No Item</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-[#94A3B8]/80 font-mono">
                        {new Date(x.created_at).toLocaleDateString("id")}
                      </td>
                      <td className="p-3 font-semibold text-white">{x.shippingOption}</td>
                      <td className="p-3 text-center">
                        {getStatusBadge(getOverallProgressStatus(x, "layout"))}
                      </td>
                      <td className="p-3 text-center">
                        {getStatusBadge(getOverallProgressStatus(x, "print"))}
                      </td>
                      <td className="p-3 text-center">
                        {getStatusBadge(getOverallProgressStatus(x, "cutting"))}
                      </td>
                      <td className="p-3 text-center">
                        {getStatusBadge(getOverallProgressStatus(x, "qc"))}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleAdminDelete(x.id, x.orderNumber)}
                          className="text-[#94A3B8] hover:text-[#FF3E3E] hover:bg-red-500/10 transition-all p-1.5 px-3 rounded cursor-pointer"
                          title="Hapus Order"
                        >
                          <i className="fas fa-trash-can"></i>
                        </button>
                      </td>
                    </tr>

                    {/* Collapsible Details Row */}
                    {isExpanded && (
                      <tr className="bg-[#070B1A]/45 border-b border-[#7C4DFF]/10 animate-slideDown">
                        <td colSpan={9} className="p-4">
                          <div className="bg-[#131A30]/90 border border-[#7C4DFF]/25 rounded-2xl p-4 space-y-4 shadow-xl">
                            <div className="flex items-center justify-between border-b border-[#7C4DFF]/15 pb-2.5">
                              <span className="text-xs font-black text-white flex items-center gap-2">
                                <i className="fas fa-file-signature text-[#7C4DFF]"></i> Manajer File & Berkas Kerja:{" "}
                                <span className="text-[#5B8CFF] font-mono tracking-wide">
                                  {x.orderNumber}
                                </span>
                              </span>
                              <span className="text-[10px] font-bold text-slate-400 bg-slate-800/50 px-2.5 py-0.5 rounded-md">
                                Total {x.items?.length || 0} item stiker
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {x.items && x.items.map((it, itemIdx) => (
                                <div
                                  key={itemIdx}
                                  className="bg-[#070B1A]/90 border border-[#7C4DFF]/15 p-3 rounded-xl flex gap-3.5 relative hover:border-[#7C4DFF]/35 transition duration-200"
                                >
                                  {/* Visual Thumbnail */}
                                  <div
                                    onMouseEnter={(e) => {
                                      if (it.fileURL) {
                                        setHoveredFile({ url: it.fileURL, name: it.fileName || "File Desain Utama" });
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
                                    onClick={() => {
                                      if (it.fileURL) setZoomedImageSrc(it.fileURL);
                                    }}
                                    className="w-14 h-14 rounded-lg bg-[#131A30] border border-[#7C4DFF]/15 flex items-center justify-center p-0.5 overflow-hidden flex-shrink-0 cursor-pointer relative group/thumb hover:border-[#7C4DFF]/40 transition duration-200 shadow"
                                    title="Klik zoom atau hover untuk pratinjau"
                                  >
                                    <SafeThumbnail
                                      src={it.fileURL || ""}
                                      fileName={it.fileName}
                                      className="w-full h-full rounded-md"
                                      imgClassName="w-full h-full object-cover rounded-md"
                                      fallbackText={it.bahan.substring(0, 2).toUpperCase()}
                                      alt="thumb detail active"
                                    />
                                  </div>

                                  {/* Specs & Downloads Actions */}
                                  <div className="flex-1 overflow-hidden flex flex-col justify-between">
                                    <div>
                                      <h5
                                        className="text-[11px] font-bold text-white truncate max-w-[220px]"
                                        title={it.fileName}
                                      >
                                        {it.fileName || "File Desain Utama"}
                                      </h5>
                                      <p className="text-[9px] uppercase tracking-wider font-extrabold text-[#7C4DFF] mt-0.5">
                                        {it.type} | {it.bahan} ({it.qty}{" "}
                                        {it.type === "Digital A3+" ? "lbr" : "pcs"})
                                      </p>
                                      <p className="text-[9.5px]/none text-[#94A3B8] mt-1">
                                        Ukuran: <strong className="text-slate-300">{getFormattedUkuran(it)}</strong>{" "}
                                        | Pola: <strong className="text-slate-300">{it.polaPotong || "-"}</strong>
                                      </p>
                                      {it.notes && (
                                        <p className="text-[9.5px] italic text-[#94A3B8]/60 mt-1 truncate">
                                          "{it.notes}"
                                        </p>
                                      )}
                                    </div>

                                    {/* Download actions */}
                                    <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-white/5 text-[9.5px]">
                                      {it.fileURL ? (
                                        <a
                                          href={it.fileURL}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="bg-emerald-500/10 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 text-emerald-400 font-bold px-2 py-0.5 rounded-md transition active:scale-95 flex items-center gap-1 cursor-pointer"
                                          title="Buka / Unduh File Desain asli pelanggan"
                                        >
                                          <i className="fas fa-file-circle-arrow-down text-[9px]"></i> Desain Asli
                                        </a>
                                      ) : (
                                        <span className="text-slate-600 text-[9px] italic">No Desain</span>
                                      )}

                                      {it.layoutItemUrl ? (
                                        <a
                                          href={it.layoutItemUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="bg-[#5B8CFF]/10 hover:bg-[#5B8CFF] hover:text-white border border-[#5B8CFF]/20 text-[#5B8CFF] font-bold px-2 py-0.5 rounded-md transition active:scale-95 flex items-center gap-1 cursor-pointer"
                                          title="Buka / Unduh File PDF Layout Cetak siap pakai"
                                        >
                                          <i className="fas fa-file-pdf text-[9px]"></i> Layout Siap Cetak
                                        </a>
                                      ) : (
                                        <span
                                          className="text-slate-600 font-medium px-2 py-0.5 bg-[#131A30] border border-white/5 text-[9px] rounded-md italic cursor-not-allowed select-none"
                                          title="Layout sheet belum diunggah oleh desainer"
                                        >
                                          Belum Layout
                                        </span>
                                      )}

                                      {it.cuttingFileUrl ? (
                                        <a
                                          href={it.cuttingFileUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="bg-[#7C4DFF]/10 hover:bg-[#7C4DFF] hover:text-white border border-[#7C4DFF]/20 text-[#7C4DFF] font-bold px-2 py-0.5 rounded-md transition active:scale-95 flex items-center gap-1 cursor-pointer"
                                          title="Buka / Unduh File Vector Cutting (CDR/DXF) stiker"
                                        >
                                          <i className="fas fa-file-signature text-[9px]"></i> Cutting CDR
                                        </a>
                                      ) : (
                                        <span
                                          className="text-slate-600 font-medium px-2 py-0.5 bg-[#131A30] border border-white/5 text-[9px] rounded-md italic cursor-not-allowed select-none"
                                          title="File pola pisau pemotong laser belum tersedia"
                                        >
                                          Tanpa Potong
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Local Pagination */}
      {totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 mt-6 border-t border-gray-800 pt-4 flex-wrap">
          <button
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            className="bg-gray-800 text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-1.5 rounded text-xs transition font-semibold"
          >
            <i className="fas fa-chevron-left"></i>
          </button>
          {Array.from({ length: totalPages }).map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrentPage(i + 1)}
              className={`px-3 py-1.5 rounded text-xs transition font-bold ${
                currentPage === i + 1
                  ? "bg-[#7C4DFF] text-white"
                  : "bg-gray-800 text-gray-400 hover:text-white"
              }`}
            >
              {i + 1}
            </button>
          ))}
          <button
            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages}
            className="bg-gray-800 text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed px-3 py-1.5 rounded text-xs transition font-semibold"
          >
            <i className="fas fa-chevron-right"></i>
          </button>
        </div>
      )}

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
