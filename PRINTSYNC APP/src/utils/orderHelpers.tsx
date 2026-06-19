import React from "react";
import { Order } from "../types";

export const isOrderCompleted = (order: Order): boolean => {
  if (!order || !order.items || order.items.length === 0) return false;
  const isOffline = order.shippingOption === "OFFLINE" || order.shippingOption === "OFFLINE_ORD";
  return order.items.every((it) => 
    it.statusLayout === "Selesai" &&
    (it.statusPrint === "Selesai" || it.statusPrint === "Tidak Perlu") &&
    (it.statusCutting === "Selesai" || it.statusCutting === "Tidak Perlu") &&
    (isOffline || it.statusQC === "Selesai" || it.statusQC === "Tidak Perlu")
  );
};

export const getPriorityLevel = (order: Order, currentTime: Date = new Date()) => {
  const defaultStat = { 
    level: 6, 
    text: "Reguler", 
    class: "hover:bg-[#7C4DFF]/5 border-l-4 border-transparent", 
    badge: "bg-[#0E1325] border border-emerald-500/30 text-emerald-400 font-bold px-2.5 py-1 rounded-lg text-[10px] tracking-wide inline-flex items-center gap-1 uppercase font-mono",
    icon: "fas fa-circle-check text-emerald-400"
  };
  if (!order || !order.shippingOption || !order.created_at) return defaultStat;

  // Checks overall order completion checklist
  const completedAllStages = isOrderCompleted(order);
  if (completedAllStages) {
    return {
      level: 10,
      text: "Selesai",
      class: "hover:bg-gray-900/30 border-l-4 border-gray-700 opacity-60",
      badge: "bg-gray-800 text-gray-400 px-2.5 py-1 rounded-lg text-[10px] inline-flex items-center gap-1 font-mono",
      icon: "fas fa-check text-gray-500"
    };
  }

  const op = order.shippingOption.toLowerCase();

  // 1. SameDay (Prioritas Teratas)
  if (op.includes("sameday")) {
    return {
      level: 1,
      text: "SameDay (Kirim Hari Ini)",
      class: "bg-rose-950/20 hover:bg-rose-950/30 border-l-4 border-rose-500",
      badge: "bg-rose-600/90 text-white font-extrabold px-2.5 py-1 rounded-lg pulse-red-glow text-[10px] tracking-wide inline-flex items-center gap-1.5 uppercase font-mono",
      icon: "fas fa-bolt text-rose-400 animate-pulse",
    };
  }

  // 2. Offline (Prioritas Kedua)
  if (op.includes("offline")) {
    return {
      level: 2,
      text: "Offline - Ambil di Toko",
      class: "bg-indigo-950/20 hover:bg-indigo-950/30 border-l-4 border-indigo-500",
      badge: "bg-indigo-600 text-white font-extrabold px-2.5 py-1 rounded-lg text-[10px] tracking-wide inline-flex items-center gap-1.5 uppercase font-mono",
      icon: "fas fa-store text-indigo-400",
    };
  }

  const created = new Date(order.created_at);
  const today = new Date(currentTime.getFullYear(), currentTime.getMonth(), currentTime.getDate());
  const yesterday = new Date(currentTime.getFullYear(), currentTime.getMonth(), currentTime.getDate() - 1);
  const orderDay = new Date(created.getFullYear(), created.getMonth(), created.getDate());

  const isToday = orderDay.getTime() === today.getTime();
  const isYesterday = orderDay.getTime() === yesterday.getTime();
  const isPastDays = orderDay.getTime() < yesterday.getTime();
  const isBefore1PM = created.getHours() < 13;

  // 3. Sangat Telat >= H+2 (Buat sebelum kemarin, lusa ke belakang)
  if (isPastDays) {
    return {
      level: 3,
      text: "Sangat Telat (H+2/Lusa)",
      class: "bg-red-950/30 hover:bg-red-950/45 border-l-4 border-red-600 border-dashed animate-pulse",
      badge: "bg-red-650 text-white font-black px-2.5 py-1 rounded-lg pulse-red-glow text-[10px] tracking-wide inline-flex items-center gap-1.5 uppercase font-mono animate-pulse",
      icon: "fas fa-triangle-exclamation text-red-500 animate-bounce",
    };
  }

  // 4. Telat H+1 (Buat kemarin)
  if (isYesterday) {
    return {
      level: 4,
      text: "Terlambat (H+1/Kemarin)",
      class: "bg-amber-950/20 hover:bg-amber-950/30 border-l-4 border-amber-500",
      badge: "bg-amber-600 text-white font-extrabold px-2.5 py-1 rounded-lg pulse-amber-glow text-[10px] tracking-wide inline-flex items-center gap-1.5 uppercase font-mono",
      icon: "fas fa-circle-exclamation text-amber-500 animate-pulse",
    };
  }

  // 5. Reguler Hari Ini Sebelum Jam 1 Siang (< 13:00) - Cutoff Hari ini!
  if (isToday && isBefore1PM) {
    return {
      level: 5,
      text: "Reguler Hari Ini (Cutoff)",
      class: "bg-yellow-950/15 hover:bg-yellow-950/25 border-l-4 border-yellow-500",
      badge: "bg-yellow-500 text-slate-950 font-black px-2.5 py-1 rounded-lg text-[10px] tracking-wide inline-flex items-center gap-1.5 uppercase font-mono",
      icon: "fas fa-clock text-yellow-400",
    };
  }

  // 6. Reguler Aman (Hari ini setelah Jam 1 siang)
  return defaultStat;
};

export const sortOrdersByPriority = (orderList: Order[], currentTime: Date = new Date()) => {
  return [...orderList].sort((a, b) => {
    const prioA = getPriorityLevel(a, currentTime);
    const prioB = getPriorityLevel(b, currentTime);

    if (prioA.level !== prioB.level) {
      return prioA.level - prioB.level;
    }

    // FIFO: Standardized first-in-first-out within priority level
    const dateA = new Date(a.created_at).getTime();
    const dateB = new Date(b.created_at).getTime();
    return dateA - dateB;
  });
};

export const getOverallProgressStatus = (order: Order, stage: "layout" | "print" | "cutting" | "qc") => {
  if (!order.items || order.items.length === 0) return "Pending";

  const key =
    stage === "layout"
      ? "statusLayout"
      : stage === "print"
      ? "statusPrint"
      : stage === "cutting"
      ? "statusCutting"
      : "statusQC";

  const stats = order.items.map((it) => it[key]);

  if (stats.every((s) => s === "Tidak Perlu")) return "Tidak Perlu";
  if (stats.every((s) => s === "Selesai" || s === "Tidak Perlu")) return "Selesai";
  if (stats.some((s) => s === "Selesai")) return "Proses";

  return "Pending";
};

export const getStatusBadge = (status: string) => {
  if (status === "Tidak Perlu") {
    return <span className="text-gray-500 text-xs">N/A</span>;
  }
  if (status === "Selesai") {
    return (
      <span className="text-emerald-400 text-xs font-semibold flex items-center gap-1">
        <i className="fas fa-check-circle"></i> Selesai
      </span>
    );
  }
  if (status === "Proses") {
    return (
      <span className="text-amber-400 text-xs font-semibold flex items-center gap-1 animate-pulse">
        <i className="fas fa-spinner fa-spin"></i> Proses
      </span>
    );
  }
  return (
    <span className="text-gray-400 text-xs">
      <i className="fas fa-minus-circle"></i> Pending
    </span>
  );
};
