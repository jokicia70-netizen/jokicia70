export type OrderItemType = "Digital A3+" | "Outdoor";

export interface OrderItem {
  id?: string; // unique item id
  type: OrderItemType;
  bahan: string;
  qty: number;
  ukuran: string; // e.g. "30x40"
  notes: string;
  polaPotong: string; // Kotak, Bulat, Custom, or free text
  fileName: string; // original filename sanitized
  fileURL: string; // R2/local upload url
  layoutItemUrl: string | null; // layout pdf URL
  cuttingFileUrl: string | null; // cutting cdr URL
  statusLayout: "Pending" | "Selesai";
  statusPrint: "Pending" | "Selesai" | "Tidak Perlu";
  statusCutting: "Pending" | "Selesai" | "Tidak Perlu";
  statusQC: "Pending" | "Selesai" | "Tidak Perlu";
  isDesignDownloaded?: boolean;
  isLayoutDownloaded?: boolean;
  isCuttingDownloaded?: boolean;
  isLayoutKertas?: boolean;
  isTwoSided?: boolean;
  fileNameBack?: string | null;
  fileURLBack?: string | null;
  paperPreset?: string;
}

export interface Order {
  id: string; // uuid
  orderNumber: string;
  shippingOption: string;
  extraPacking: boolean;
  items: OrderItem[];
  created_at: string;
}

export interface DownloadHistoryItem {
  url: string;
  fileName: string;
  orderNumber: string;
  date: string;
}

export type TeamName = "layout" | "print" | "cutting" | "qc";

export interface CustomerDesignItem {
  id: string;
  type: "Digital A3+" | "Outdoor";
  bahan: string;
  bahanManual?: string;
  qty: number;
  width: number;
  height: number;
  polaPotong: string;
  polaPotongCustom?: string;
  notes: string;
  fileURL: string;
  fileName: string;
  isLayoutKertas?: boolean;
  isTwoSided?: boolean;
  fileURLBack?: string;
  fileNameBack?: string;
  paperPreset?: string;
}

export interface Customer {
  id: string;
  name: string;
  created_at: string;
  items: CustomerDesignItem[];
}

export interface SupportingApp {
  id: string;
  name: string;
  html_content: string;
  created_at: string;
}


