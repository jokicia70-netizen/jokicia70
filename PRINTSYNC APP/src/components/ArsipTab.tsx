import React, { useState } from "react";
import { Order } from "../types";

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
import { isOrderCompleted } from "../utils/orderHelpers";
import SafeThumbnail from "./SafeThumbnail";

interface ArsipTabProps {
  orders: Order[];
  currentTime: Date;
  handleClearPeriodSelected: (year: number, month: number) => void;
  handleClearAllHistory: () => void;
  handleAdminDelete: (id: string, orderNumber: string, isFromArsip?: boolean) => void;
  setZoomedImageSrc: (src: string | null) => void;
}

export default function ArsipTab({
  orders,
  currentTime,
  handleClearPeriodSelected,
  handleClearAllHistory,
  handleAdminDelete,
  setZoomedImageSrc,
}: ArsipTabProps) {
  // Local state for search, pagination and collapsible detail rows
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [expandedArchivedOrderId, setExpandedArchivedOrderId] = useState<string | null>(null);

  // States for Smart Zoom on Hover
  const [hoveredFile, setHoveredFile] = useState<{ url: string; name: string } | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const itemsPerPage = 12;

  // Derive archived orders (completed)
  const archivedOrders = orders
    .filter((o) => isOrderCompleted(o))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  let filteredOrders = archivedOrders;
  if (searchQuery.trim()) {
    filteredOrders = filteredOrders.filter((o) =>
      o.orderNumber.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }

  // Pagination calculations
  const totalPages = Math.ceil(filteredOrders.length / itemsPerPage);
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="bg-[#131A30] border border-[#7C4DFF]/20 p-5 rounded-2xl shadow-2xl flex flex-col gap-5 animate-fadeIn">
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 border-b border-[#7C4DFF]/15 pb-4">
        <div className="relative flex-grow">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full bg-[#070B1A] border border-[#7C4DFF]/20 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:border-[#7C4DFF] outline-none text-white font-mono"
            placeholder="Cari order di arsip stiker..."
          />
          <i className="fas fa-search absolute left-3.5 top-3.5 text-[#5B8CFF] text-xs"></i>
        </div>

        {/* Clear items by month-year inputs */}
        <div className="flex items-center gap-2 bg-[#070B1A] border border-[#7C4DFF]/20 p-1.5 rounded-xl text-xs flex-wrap">
          <select
            id="period-month"
            className="bg-[#131A30] border border-[#7C4DFF]/25 text-white rounded p-1.5 font-bold outline-none cursor-pointer"
          >
            {Array.from({ length: 12 }).map((_, i) => (
              <option key={i} value={i}>
                {new Date(0, i).toLocaleString("id", { month: "long" })}
              </option>
            ))}
          </select>
          <select
            id="period-year"
            className="bg-[#131A30] border border-[#7C4DFF]/25 text-white rounded p-1.5 font-bold outline-none cursor-pointer"
          >
            {[2026, 2025, 2024].map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const m = parseInt((document.getElementById("period-month") as any)?.value || "0");
              const y = parseInt((document.getElementById("period-year") as any)?.value || "2026");
              handleClearPeriodSelected(y, m);
            }}
            className="bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-rose-400 px-3 py-1.5 rounded-lg font-bold cursor-pointer transition-all hover:scale-105 active:scale-95"
          >
            Hapus Periode
          </button>
        </div>

        {/* Clear ALL triggers button */}
        <button
          type="button"
          onClick={handleClearAllHistory}
          className="bg-gradient-to-r from-red-650 to-rose-650 hover:from-red-500 hover:to-rose-500 font-bold px-4 py-2.5 rounded-xl shrink-0 text-white text-xs transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-lg shadow-red-500/10"
        >
          <i className="fas fa-broom mr-1"></i> Bersihkan Semua Arsip
        </button>
      </div>

      {/* Archives Table list */}
      <div className="overflow-x-auto text-[#94A3B8]">
        <table className="w-full text-left text-xs border-collapse min-w-[800px]">
          <thead>
            <tr className="border-b border-[#7C4DFF]/15 text-[#7C4DFF] bg-[#0E1325]">
              <th className="p-3.5 font-bold">No Order</th>
              <th className="p-3.5 font-bold">Pratinjau Desain</th>
              <th className="p-3.5 font-bold">Tanggal Selesai</th>
              <th className="p-3.5 font-bold">Bahan Cetakan</th>
              <th className="p-3.5 font-bold">Pengiriman</th>
              <th className="p-3.5 font-bold text-center">Status</th>
              <th className="p-3.5 font-bold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {paginatedOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-16 text-[#94A3B8]/60 font-bold">
                  Tidak ada antrian order selesai pada Arsip.
                </td>
              </tr>
            ) : (
              paginatedOrders.map((archive) => {
                const isExpanded = expandedArchivedOrderId === archive.id;
                return (
                  <React.Fragment key={archive.id}>
                    <tr
                      className={`border-b border-[#7C4DFF]/10 font-medium text-[#94A3B8] transition-all duration-300 ${
                        isExpanded ? "bg-[#7C4DFF]/5" : "hover:bg-[#7C4DFF]/5"
                      }`}
                    >
                      <td className="p-3 font-semibold text-white">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setExpandedArchivedOrderId(isExpanded ? null : archive.id)}
                            className="p-1.5 text-[#7C4DFF] hover:text-white hover:bg-[#7C4DFF]/15 rounded-lg transition-colors cursor-pointer"
                            title="Klik untuk detail & unduhan berkas"
                          >
                            <i
                              className={`fas ${
                                isExpanded ? "fa-chevron-down" : "fa-chevron-right"
                              } text-[10px] transition-transform duration-300`}
                            ></i>
                          </button>
                          <span className="font-mono text-[13px] text-white tracking-wide">
                            {archive.orderNumber}
                          </span>
                        </div>
                      </td>

                      <td className="p-3">
                        <div className="flex items-center -space-x-3.5 hover:-space-x-1.5 transition-all duration-300">
                          {archive.items && archive.items.map((it, idx) => (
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
                              className="w-8 h-8 rounded-lg bg-[#131A30] border border-[#7C4DFF]/40 overflow-hidden shadow-lg flex-shrink-0 cursor-pointer relative group transition duration-300 hover:scale-110 hover:z-20 hover:border-[#7C4DFF]"
                              title={`${it.fileName || "Pratinjau"} (Hover untuk zoom instan)`}
                            >
                              <SafeThumbnail
                                src={it.fileURL || ""}
                                fileName={it.fileName}
                                className="w-full h-full rounded-lg"
                                imgClassName="w-full h-full object-cover rounded-lg"
                                fallbackText={it.bahan.substring(0, 2).toUpperCase()}
                                alt="thumb"
                              />
                            </div>
                          ))}
                          {archive.items && archive.items.length > 3 && (
                            <div className="w-8 h-8 rounded-lg bg-[#7C4DFF]/20 border border-[#7C4DFF]/40 flex items-center justify-center text-white text-[10px] font-bold z-10 shadow-lg">
                              +{archive.items.length - 3}
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="p-3">
                        {new Date(archive.created_at).toLocaleDateString("id", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="p-3 font-semibold text-slate-300">
                        {archive.items && archive.items.map((it) => `${it.bahan} (${it.qty})`).join(", ")}
                      </td>
                      <td className="p-3">{archive.shippingOption}</td>
                      <td className="p-3 text-center">
                        {isOrderCompleted(archive) ? (
                          <span className="bg-[#4ADE80]/10 border border-[#4ADE80]/20 text-[#4ADE80] font-bold px-2.5 py-0.5 rounded-full text-[10px] tracking-wide uppercase">
                            {archive.shippingOption === "OFFLINE" || archive.shippingOption === "OFFLINE_ORD" ? "SELESAI" : "SELESAI QC"}
                          </span>
                        ) : (
                          <span className="bg-amber-500/10 border border-amber-500/20 text-amber-400 font-bold px-2.5 py-0.5 rounded-full text-[10px] tracking-wide uppercase animate-pulse">
                            PROSES
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => handleAdminDelete(archive.id, archive.orderNumber, true)}
                          className="text-[#94A3B8]/65 hover:text-rose-450 hover:bg-rose-955/20 transition-all p-1.5 px-3 rounded-lg cursor-pointer"
                          title="Hapus permanen dari arsip"
                        >
                          <i className="fas fa-trash-can"></i>
                        </button>
                      </td>
                    </tr>

                    {/* Collapsible Details Row */}
                    {isExpanded && (
                      <tr className="bg-[#070B1A]/45 border-b border-[#7C4DFF]/10 animate-slideDown">
                        <td colSpan={7} className="p-5">
                          <div className="bg-[#131A30]/80 border border-[#7C4DFF]/20 rounded-2xl p-4 space-y-4">
                            <div className="flex items-center justify-between border-b border-[#7C4DFF]/15 pb-2.5">
                              <span className="text-xs font-black text-white flex items-center gap-2">
                                <i className="fas fa-file-invoice text-[#7C4DFF]"></i> Manajer File & Unduhan:{" "}
                                <span className="text-[#5B8CFF] font-mono tracking-wide">
                                  {archive.orderNumber}
                                </span>
                              </span>
                              <span className="text-[10px] font-bold text-slate-400 bg-slate-800/50 px-2 py-0.5 rounded-md">
                                Total {archive.items.length} file stiker
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {archive.items.map((it, itemIdx) => (
                                <div
                                  key={itemIdx}
                                  className="bg-[#070B1A]/85 border border-[#7C4DFF]/15 p-3 rounded-2xl flex gap-3.5 relative hover:border-[#7C4DFF]/40 transition duration-300"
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
                                    className="w-16 h-16 rounded-xl bg-[#131A30] border border-[#7C4DFF]/10 flex items-center justify-center p-0.5 overflow-hidden flex-shrink-0 cursor-pointer relative group/thumb hover:scale-[1.03] hover:border-[#7C4DFF]/60 transition duration-300 shadow"
                                    title="Klik zoom atau hover untuk pratinjau instan"
                                  >
                                    <SafeThumbnail
                                      src={it.fileURL || ""}
                                      fileName={it.fileName}
                                      className="w-full h-full rounded-lg"
                                      imgClassName="w-full h-full object-cover rounded-lg"
                                      fallbackText={it.bahan.substring(0, 2).toUpperCase()}
                                      alt="thumb detail"
                                    />
                                  </div>

                                  {/* Specs & Downloads Actions */}
                                  <div className="flex-1 overflow-hidden flex flex-col justify-between">
                                    <div>
                                      <h5
                                        className="text-[11px] font-black text-white truncate max-w-[210px]"
                                        title={it.fileName}
                                      >
                                        {it.fileName || "File Desain Utama"}
                                      </h5>
                                      <p className="text-[9px] uppercase tracking-wider font-extrabold text-[#7C4DFF] mt-0.5">
                                        {it.type} | {it.bahan} ({it.qty}{" "}
                                        {it.type === "Digital A3+" ? "lbr" : "pcs"})
                                      </p>
                                      <p className="text-[9.5px] text-[#94A3B8] mt-1">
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
                                    <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-[#e2e2e2]/5 text-[9.5px]">
                                      {it.fileURL ? (
                                        <a
                                          href={it.fileURL}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="bg-emerald-500/10 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 text-emerald-400 font-extrabold px-2.5 py-1 rounded-lg transition active:scale-95 flex items-center gap-1 cursor-pointer"
                                          title="Buka / Unduh File Desain asli pelanggan"
                                        >
                                          <i className="fas fa-file-circle-arrow-down text-[10px]"></i> Desain
                                          Asli
                                        </a>
                                      ) : (
                                        <span className="text-slate-600 text-[10px] italic">No Desain</span>
                                      )}

                                      {it.layoutItemUrl ? (
                                        <a
                                          href={it.layoutItemUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="bg-[#5B8CFF]/10 hover:bg-[#5B8CFF] hover:text-white border border-[#5B8CFF]/20 text-[#5B8CFF] font-extrabold px-2.5 py-1 rounded-lg transition active:scale-95 flex items-center gap-1 cursor-pointer"
                                          title="Buka / Unduh File PDF Layout Cetak siap pakai"
                                        >
                                          <i className="fas fa-file-pdf text-[10px]"></i> Layout Siap Cetak
                                        </a>
                                      ) : (
                                        <span
                                          className="text-slate-600 font-medium px-2.5 py-1 bg-[#131A30] border border-[#7C4DFF]/10 text-[9px] rounded-lg italic cursor-not-allowed select-none"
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
                                          className="bg-[#7C4DFF]/10 hover:bg-[#7C4DFF] hover:text-white border border-[#7C4DFF]/20 text-[#7C4DFF] font-extrabold px-2.5 py-1 rounded-lg transition active:scale-95 flex items-center gap-1 cursor-pointer"
                                          title="Buka / Unduh File Vector Cutting (CDR/DXF) stiker"
                                        >
                                          <i className="fas fa-file-signature text-[10px]"></i> Cutting CDR
                                        </a>
                                      ) : (
                                        <span
                                          className="text-slate-600 font-medium px-2.5 py-1 bg-[#131A30] border border-[#7C4DFF]/10 text-[9px] rounded-lg italic cursor-not-allowed select-none"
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
