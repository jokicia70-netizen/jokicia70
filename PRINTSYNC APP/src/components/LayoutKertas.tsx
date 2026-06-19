import React, { useState, useEffect, useRef } from "react";
import { jsPDF } from "jspdf";
import Cropper from "cropperjs";
import "cropperjs/dist/cropper.css";
import { sb } from "../supabase";
import { apiFetch } from "../utils/api";

export default function LayoutKertas() {
  // Query parameters from URL
  const [fileURL, setFileURL] = useState("");
  const [fileURLBack, setFileURLBack] = useState("");
  const [orderId, setOrderId] = useState("");
  const [itemId, setItemId] = useState("");
  const [itemUniqueId, setItemUniqueId] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [jenisOrder, setJenisOrder] = useState("");
  const [qtyReq, setQtyReq] = useState<number>(1);
  const [pengiriman, setPengiriman] = useState("Reguler");

  // Advanced Layout Configurations
  const [itemW, setItemW] = useState<number>(148); // mm
  const [itemH, setItemH] = useState<number>(210); // mm
  const [isTwoSided, setIsTwoSided] = useState<boolean>(false);
  const [paperPreset, setPaperPreset] = useState<string>("A5");
  
  // Sheet variables (A3+ standard is 320 x 480 mm raw paper, standard printable is 310 x 470 mm)
  const [sheetW, setSheetW] = useState<number>(320); // mm
  const [sheetH, setSheetH] = useState<number>(480); // mm
  const [margin, setMargin] = useState<number>(0); // mm
  const [spacing, setSpacing] = useState<number>(0); // mm
  
  const [orientationMode, setOrientationMode] = useState<"portrait" | "landscape" | "best_fit">("best_fit");
  const [imageFitMode, setImageFitMode] = useState<"stretch" | "contain" | "cover">("contain");
  const [rotationDepan, setRotationDepan] = useState<number>(0); // degrees: 0, 90, 180, 270
  const [rotationBelakang, setRotationBelakang] = useState<number>(0);
  
  const [backMirror, setBackMirror] = useState<boolean>(true); // Mirrored back grid for duplex alignment
  const [cropMarkStyle, setCropMarkStyle] = useState<"professional" | "simple" | "none">("simple");
  const [cropMarkColor, setCropMarkColor] = useState<string>("#000000");
  const [pdfResolution, setPdfResolution] = useState<"draft" | "low" | "medium" | "high" | "print300">("print300");

  // Visual/UI States
  const [originalFrontSrc, setOriginalFrontSrc] = useState<string>("");
  const [originalBackSrc, setOriginalBackSrc] = useState<string>("");
  const [masterImgFront, setMasterImgFront] = useState<HTMLImageElement | null>(null);
  const [masterImgBack, setMasterImgBack] = useState<HTMLImageElement | null>(null);
  
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveStatus, setSaveStatus] = useState<string>("");
  const [alertMsg, setAlertMsg] = useState<{ title: string; desc: string } | null>(null);

  // Cropper specific state controls
  const [isCropping, setIsCropping] = useState<boolean>(false);
  const [cropSide, setCropSide] = useState<"front" | "back">("front");
  const [brightnessFront, setBrightnessFront] = useState<number>(100);
  const [contrastFront, setContrastFront] = useState<number>(100);
  const [brightnessBack, setBrightnessBack] = useState<number>(100);
  const [contrastBack, setContrastBack] = useState<number>(100);
  const [isAspectRatioLocked, setIsAspectRatioLocked] = useState<boolean>(true);

  const canvasFrontRef = useRef<HTMLCanvasElement | null>(null);
  const canvasBackRef = useRef<HTMLCanvasElement | null>(null);
  const cropperImageRef = useRef<HTMLImageElement | null>(null);
  const cropperInstanceRef = useRef<Cropper | null>(null);

  // Helper: converts a remote file URL into local Base64 dataURL to support Cropper CORS integration seamless
  const loadRemoteFileAsDataUrl = async (url: string, isBack: boolean) => {
    try {
      const response = await apiFetch(url, { mode: "cors" });
      if (!response.ok) throw new Error("CORS or request error");
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        if (isBack) {
          setOriginalBackSrc(dataUrl);
          const img = new Image();
          img.onload = () => setMasterImgBack(img);
          img.src = dataUrl;
        } else {
          setOriginalFrontSrc(dataUrl);
          const img = new Image();
          img.onload = () => setMasterImgFront(img);
          img.src = dataUrl;
        }
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      // Fallback if CORS or network is blocked
      if (isBack) {
        setOriginalBackSrc(url);
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => setMasterImgBack(img);
        img.src = url;
      } else {
        setOriginalFrontSrc(url);
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => setMasterImgFront(img);
        img.src = url;
      }
    }
  };

  // Set initial data from URL params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fUrl = params.get("fileURL") || "";
    const fUrlBack = params.get("fileURLBack") || "";
    const oId = params.get("orderId") || "";
    const itUniqueId = params.get("itemUniqueId") || "";
    const itId = params.get("itemId") || "";
    const oNum = params.get("orderNumber") || "";
    const jOrd = params.get("jenisOrder") || "";
    const qR = parseInt(params.get("qty") || "1", 10);
    const peng = params.get("pengiriman") || "Reguler";
    const w = parseFloat(params.get("width") || "148");
    const h = parseFloat(params.get("height") || "210");
    const twoSid = params.get("isTwoSided") === "true";
    const pPreset = params.get("paperPreset") || "custom";

    setFileURL(fUrl);
    setFileURLBack(fUrlBack);
    setOrderId(oId);
    setItemUniqueId(itUniqueId);
    setItemId(itId);
    setOrderNumber(oNum);
    setJenisOrder(jOrd);
    setQtyReq(qR);
    setPengiriman(peng);
    setItemW(w || 148);
    setItemH(h || 210);
    setIsTwoSided(twoSid);
    setPaperPreset(pPreset);

    // Load original source files
    if (fUrl) {
      loadRemoteFileAsDataUrl(fUrl, false);
    }
    if (fUrlBack) {
      loadRemoteFileAsDataUrl(fUrlBack, true);
    }
  }, []);

  // Calculate layout parameters
  const getLayoutData = () => {
    // Printable Dimensions
    const availW = sheetW - 2 * margin;
    const availH = sheetH - 2 * margin;

    const w = itemW;
    const h = itemH;

    if (availW <= 0 || availH <= 0 || w <= 0 || h <= 0) {
      return { cols: 0, rows: 0, positions: [], maxQty: 0, gridW: 0, gridH: 0 };
    }

    // 1. Portrait Fit (Normal orientation)
    const colsP = Math.floor((availW + spacing) / (w + spacing));
    const rowsP = Math.floor((availH + spacing) / (h + spacing));
    const totalP = Math.max(0, colsP * rowsP);

    // 2. Landscape Fit (Rotated orientation)
    const colsL = Math.floor((availW + spacing) / (h + spacing));
    const rowsL = Math.floor((availH + spacing) / (w + spacing));
    const totalL = Math.max(0, colsL * rowsL);

    let useRotated = false;
    let cols = colsP;
    let rows = rowsP;

    if (orientationMode === "portrait") {
      useRotated = false;
    } else if (orientationMode === "landscape") {
      useRotated = true;
      cols = colsL;
      rows = rowsL;
    } else {
      // Best Fit
      if (totalL > totalP) {
        useRotated = true;
        cols = colsL;
        rows = rowsL;
      } else {
        useRotated = false;
      }
    }

    const fitW = useRotated ? h : w;
    const fitH = useRotated ? w : h;

    const gridW = cols * fitW + (cols - 1) * spacing;
    const gridH = rows * fitH + (rows - 1) * spacing;

    const startX = margin + (availW - gridW) / 2;
    const startY = margin + (availH - gridH) / 2;

    const positions = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        positions.push({
          colIndex: c,
          rowIndex: r,
          x: startX + c * (fitW + spacing),
          y: startY + r * (fitH + spacing),
          w: fitW,
          h: fitH,
          isRotated: useRotated,
        });
      }
    }

    return {
      cols,
      rows,
      positions,
      maxQty: positions.length,
      gridW,
      gridH,
      fitW,
      fitH,
      useRotated,
    };
  };

  const layout = getLayoutData();

  // Recommendations
  const pcsPerSheet = layout.maxQty || 1;
  const recommendedSheets = Math.ceil(qtyReq / pcsPerSheet);
  const actualYield = recommendedSheets * pcsPerSheet;
  const extraPcs = actualYield - qtyReq;

  // Render logic onto visual canvas preview
  useEffect(() => {
    drawCanvas("front");
    if (isTwoSided) {
      drawCanvas("back");
    }
  }, [layout, masterImgFront, masterImgBack, isTwoSided, rotationDepan, rotationBelakang, backMirror, cropMarkStyle, cropMarkColor, imageFitMode]);

  const drawCanvas = (side: "front" | "back", printScale?: number) => {
    const canvas = side === "front" ? canvasFrontRef.current : canvasBackRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Canvas scaling: use printScale for high-resolution PDF rendering (e.g., 300 DPI),
    // or fall back to 1.2 scale for on-screen previews.
    const scale = printScale || 1.2;
    canvas.width = sheetW * scale;
    canvas.height = sheetH * scale;

    // Clear Canvas
    ctx.fillStyle = "#1e293b"; // Dark slate back for borders
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw raw white sheet
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(margin * scale, margin * scale, (sheetW - 2 * margin) * scale, (sheetH - 2 * margin) * scale);

    // Draw printable bounds guide doted border
    ctx.strokeStyle = "rgba(124, 77, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(margin * scale, margin * scale, (sheetW - 2 * margin) * scale, (sheetH - 2 * margin) * scale);
    ctx.setLineDash([]); // Reset dash

    // Draw items
    const img = side === "front" ? masterImgFront : (masterImgBack || masterImgFront);
    const activeRotation = side === "front" ? rotationDepan : rotationBelakang;

    layout.positions.forEach((pos) => {
      // Determine columns mirroring for alignment back-to-back if "back" and backMirror are checked
      let drawX = pos.x;
      if (side === "back" && backMirror) {
        // Horizontally reverse column placement
        const maxCol = layout.cols - 1;
        const revCol = maxCol - pos.colIndex;
        const fitW = layout.fitW;
        const startX = margin + ((sheetW - 2 * margin) - layout.gridW) / 2;
        drawX = startX + revCol * (fitW + spacing);
      }

      ctx.save();
      // Translate to center of cell to allow centered rotations
      const centerX = (drawX + pos.w / 2) * scale;
      const centerY = (pos.y + pos.h / 2) * scale;
      ctx.translate(centerX, centerY);

      // Rotate context based on settings
      let totalRotRad = (activeRotation * Math.PI) / 180;
      if (pos.isRotated) {
        // Rotate extra 90 deg for landscape layout fit
        totalRotRad += (90 * Math.PI) / 180;
      }
      ctx.rotate(totalRotRad);

      const drawW = pos.isRotated ? pos.h : pos.w;
      const drawH = pos.isRotated ? pos.w : pos.h;

      if (img) {
        if (imageFitMode === "stretch") {
          ctx.drawImage(
            img,
            (-drawW / 2) * scale,
            (-drawH / 2) * scale,
            drawW * scale,
            drawH * scale
          );
        } else if (imageFitMode === "contain") {
          const imgRatio = img.naturalWidth / img.naturalHeight;
          const targetRatio = drawW / drawH;
          let renderW = drawW;
          let renderH = drawH;
          if (imgRatio > targetRatio) {
            renderW = drawW;
            renderH = drawW / imgRatio;
          } else {
            renderW = drawH * imgRatio;
            renderH = drawH;
          }
          ctx.drawImage(
            img,
            (-renderW / 2) * scale,
            (-renderH / 2) * scale,
            renderW * scale,
            renderH * scale
          );
        } else {
          // cover mode (extract center area maintaining ratio)
          const imgRatio = img.naturalWidth / img.naturalHeight;
          const targetRatio = drawW / drawH;
          let sX = 0, sY = 0, sW = img.naturalWidth, sH = img.naturalHeight;
          if (imgRatio > targetRatio) {
            sW = img.naturalHeight * targetRatio;
            sX = (img.naturalWidth - sW) / 2;
          } else {
            sH = img.naturalWidth / targetRatio;
            sY = (img.naturalHeight - sH) / 2;
          }
          ctx.drawImage(
            img,
            sX,
            sY,
            sW,
            sH,
            (-drawW / 2) * scale,
            (-drawH / 2) * scale,
            drawW * scale,
            drawH * scale
          );
        }
      } else {
        // Mock grey card
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect((-drawW / 2) * scale, (-drawH / 2) * scale, drawW * scale, drawH * scale);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("TIDAK ADA DESAIN", 0, 0);
      }
      ctx.restore();

      // Crop Marks Rendering
      if (cropMarkStyle !== "none") {
        ctx.strokeStyle = cropMarkColor;
        ctx.lineWidth = 0.8;
        const markLen = 4 * scale;
        const markGap = 1 * scale;

        // Coordinates of corners
        const corners = [
          { x: drawX * scale, y: pos.y * scale, dx: -1, dy: -1 }, // Top-Left
          { x: (drawX + pos.w) * scale, y: pos.y * scale, dx: 1, dy: -1 }, // Top-Right
          { x: drawX * scale, y: (pos.y + pos.h) * scale, dx: -1, dy: 1 }, // Bottom-Left
          { x: (drawX + pos.w) * scale, y: (pos.y + pos.h) * scale, dx: 1, dy: 1 }, // Bottom-Right
        ];

        corners.forEach((c) => {
          if (cropMarkStyle === "professional") {
            // L-shaped dual tick crop marks
            // Horizontal tick
            ctx.beginPath();
            ctx.moveTo(c.x + c.dx * markGap, c.y + c.dy * markGap);
            ctx.lineTo(c.x + c.dx * (markGap + markLen), c.y + c.dy * markGap);
            ctx.stroke();

            // Vertical tick
            ctx.beginPath();
            ctx.moveTo(c.x + c.dx * markGap, c.y + c.dy * markGap);
            ctx.lineTo(c.x + c.dx * markGap, c.y + c.dy * (markGap + markLen));
            ctx.stroke();
          } else if (cropMarkStyle === "simple") {
            // Simple center cross lines
            ctx.beginPath();
            ctx.moveTo(c.x, c.y - 3 * scale);
            ctx.lineTo(c.x, c.y + 3 * scale);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(c.x - 3 * scale, c.y);
            ctx.lineTo(c.x + 3 * scale, c.y);
            ctx.stroke();
          }
        });
      }
    });

    // Write metadata overlay at the footer margins - optimized size (+3pt larger) and bold/dark for print readability
    ctx.fillStyle = "#000000";
    ctx.font = "bold 12px Courier New, monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      `LAYOUT KERTAS - ORDER: ${orderNumber || "DEMO"} - ${qtyReq} PCS - Sisi: ${side.toUpperCase()} - Preset: ${paperPreset}`,
      (sheetW / 2) * scale,
      (sheetH - 2.5) * scale
    );
  };

  // Generate the PDF
  const generatePdfBlob = (): Blob | null => {
    if (!fileURL) {
      setAlertMsg({
        title: "Ketiadaan Desain",
        desc: "Tidak dapat mengekspor PDF. Harap atur link desain depan dahulu.",
      });
      return null;
    }

    // Map resolutions to safe scales and quality parameters.
    // Quality is optimized at 0.70-0.85 to shrink file size significantly while retaining maximum sharpness.
    const resolutionSettings = {
      draft: { scale: 3, quality: 0.70 },      // ~76 DPI (Extremely compact, very light upload)
      low: { scale: 4, quality: 0.75 },        // ~101 DPI (Ultra light)
      medium: { scale: 6, quality: 0.80 },     // ~152 DPI (Production standard)
      high: { scale: 10, quality: 0.82 },      // ~254 DPI (Very high quality)
      print300: { scale: 11.811, quality: 0.85 } // ~300 DPI (Strictly 300 DPI High-Definition Printer Standard, Optimized Quality to prevent timeout)
    };

    const { scale, quality } = resolutionSettings[pdfResolution as keyof typeof resolutionSettings] || resolutionSettings.print300;

    const doc = new jsPDF({
      orientation: "p",
      unit: "mm",
      format: [sheetW, sheetH],
      compress: true, // Enable internal resource compression to minimize file size
    });

    // Draw Sisi Depan
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = sheetW * scale;
    tempCanvas.height = sheetH * scale;
    const tempCtx = tempCanvas.getContext("2d");
    if (!tempCtx) return null;

    // Temporarily bind reference for high res printing
    const backupRef = canvasFrontRef.current;
    canvasFrontRef.current = tempCanvas;
    drawCanvas("front", scale);
    canvasFrontRef.current = backupRef;

    const frontImgSource = tempCanvas.toDataURL("image/jpeg", quality);
    doc.addImage(frontImgSource, "JPEG", 0, 0, sheetW, sheetH);

    // If 2-Sisi bolak-balik is active, add Page 2 for Sisi Belakang
    if (isTwoSided) {
      doc.addPage();
      
      const tempCanvasBack = document.createElement("canvas");
      tempCanvasBack.width = sheetW * scale;
      tempCanvasBack.height = sheetH * scale;
      const tempCtxB = tempCanvasBack.getContext("2d");
      if (tempCtxB) {
        const backupRefB = canvasBackRef.current;
        canvasBackRef.current = tempCanvasBack;
        drawCanvas("back", scale);
        canvasBackRef.current = backupRefB;

        const backImgSource = tempCanvasBack.toDataURL("image/jpeg", quality);
        doc.addImage(backImgSource, "JPEG", 0, 0, sheetW, sheetH);
      }
    }

    return doc.output("blob");
  };

  const downloadPdfLocal = () => {
    try {
      const pdfBlob = generatePdfBlob();
      if (!pdfBlob) return;

      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${orderNumber || "ORDER"}_${itemId ? itemId.split(".")[0] : "KERTAS"}_LAYOUT_KERTAS.pdf`.toUpperCase();
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error("Local download error:", err);
      setAlertMsg({
        title: "Gagal Mengunduh PDF",
        desc: `Keterangan: ${err.message || "Kesalahan internal."}`,
      });
    }
  };

  // Publish to database and finish layout task step
  const handlePublishToServer = async () => {
    setIsSaving(true);
    setSaveStatus("Menghasilkan file PDF untuk layout kertas...");

    try {
      // Generate PDF inside the try/catch block so Canvas Taint or Out-Of-Memory is gracefully caught
      const pdfBlob = generatePdfBlob();
      if (!pdfBlob) {
        setIsSaving(false);
        setSaveStatus("");
        return;
      }

      setSaveStatus("Mengunggah PDF Layout Kertas ke storage server...");

      const cleanNo = orderNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
      const cleanId = itemId ? itemId.split(".")[0].replace(/[^a-zA-Z0-9_-]/g, "_") : "kertas";
      const sizeStr = `${itemW}X${itemH}`;
      const uniqueSuffix = itemUniqueId ? `_${itemUniqueId.slice(-6)}` : `_${Date.now().toString().slice(-6)}`;
      const finalFilename = `${cleanNo}_${cleanId}_${sizeStr}${uniqueSuffix}_LAYOUT_KERTAS.pdf`.toUpperCase();

      const formData = new FormData();
      formData.append("file", pdfBlob, finalFilename);

      const res = await apiFetch(`/api/upload?bucket=layouts&filename=${encodeURIComponent(finalFilename)}`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error(`Upload layout gagal dengan status server: ${res.status}`);
      }

      const result = await res.json();

      setSaveStatus("Memperbarui entri antrian cetak di database...");

      // Select matching order
      const { data: orderData, error: selectErr } = await sb
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .single();

      if (selectErr) throw selectErr;
      if (!orderData) throw new Error("Order tidak ditemukan di database.");

      const updatedItems = (orderData.items || []).map((it: any) => {
        if (itemUniqueId && it.id === itemUniqueId) {
          return {
            ...it,
            layoutItemUrl: result.url,
            statusLayout: "Selesai",
            // The Print Team gets Pending so they process it
            statusPrint: "Pending",
            layoutSheetsNeeded: recommendedSheets,
            layoutTotalFit: pcsPerSheet,
          };
        }
        return it;
      });

      const { error: updateErr } = await sb
        .from("orders")
        .update({ items: updatedItems })
        .eq("id", orderId);

      if (updateErr) throw updateErr;

      setSaveStatus("Layout Kertas disimpan dengan sukses!");
      setIsSaving(false);

      setAlertMsg({
        title: "Langkah Selesai!",
        desc: "Layout telah diunggah dan status telah dialihkan ke antrean Print.",
      });

      // Reload parental tab/workspace if we are in iframe
      setTimeout(() => {
        window.close();
      }, 1500);
    } catch (err: any) {
      console.error("Publish error:", err);
      setIsSaving(false);
      setSaveStatus("");

      // AUTO FALLBACK: Trigger manual/local PDF download instantly so they NEVER lose their layout work!
      try {
        const errorBlob = generatePdfBlob();
        if (errorBlob) {
          const url = URL.createObjectURL(errorBlob);
          const a = document.createElement("a");
          a.style.display = "none";
          a.href = url;
          a.download = `CATCH_FALLBACK_${orderNumber || "ORDER"}_${itemId ? itemId.split(".")[0] : "KERTAS"}_LAYOUT_KERTAS.pdf`.toUpperCase();
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }
      } catch (dlErr) {
        console.error("Failed to automatically render fallback download", dlErr);
      }

      const isFetchError = err.message && (err.message.includes("Failed to fetch") || err.message.includes("fetch") || err.message.includes("TypeError"));

      setAlertMsg({
        title: "Koneksi Bermasalah / Upload Gagal",
        desc: `Pesan Error: ${err.message || "Gagal menghubungi server."}\n\n${
          isFetchError
            ? "Hal ini biasanya terjadi karena parameter koneksi database Supabase pada URL belum terdeteksi di tab baru ini, atau terdapat gangguan jaringan eksternal."
            : "Ada kendala teknis dalam memproses data di server."
        }\n\n💡 SOLUSI DARURAT / ANTI-GAGAL:\n1. File PDF hasil layout Anda TELAH diunduh secara lokal otomatis demi menyelamatkan pekerjaan Anda.\n2. Pastikan membuka lembar layout ini langsung melalui tombol "Layout Kertas" di menu utama Antrean Produksi agar parameter sinkron.\n3. Jika masih berkendala, silakan kirimkan file PDF hasil unduhan otomatis tadi ke admin produksi manual.`,
      });
    }
  };

  // Open cropper popup modal flow
  const openCropperFlow = (side: "front" | "back") => {
    setCropSide(side);
    setIsCropping(true);
  };

  // Close cropper modal flow
  const closeCropperFlow = () => {
    if (cropperInstanceRef.current) {
      cropperInstanceRef.current.destroy();
      cropperInstanceRef.current = null;
    }
    setIsCropping(false);
  };

  // Track live filters update
  const applyLiveFiltersStyle = () => {
    const el = cropperImageRef.current;
    if (el) {
      const activeB = cropSide === "front" ? brightnessFront : brightnessBack;
      const activeC = cropSide === "front" ? contrastFront : contrastBack;
      el.style.filter = `brightness(${activeB}%) contrast(${activeC}%)`;

      const parent = el.parentElement;
      if (parent) {
        const generatedImages = parent.querySelectorAll(".cropper-container img");
        generatedImages.forEach((gen) => {
          (gen as HTMLImageElement).style.filter = `brightness(${activeB}%) contrast(${activeC}%)`;
        });
      }
    }
  };

  useEffect(() => {
    if (isCropping) {
      applyLiveFiltersStyle();
    }
  }, [brightnessFront, contrastFront, brightnessBack, contrastBack, isCropping, cropSide]);

  // Hook to instantiate cropperjs
  useEffect(() => {
    if (!isCropping) return;

    let timer = setTimeout(() => {
      const el = cropperImageRef.current;
      if (!el) return;

      if (cropperInstanceRef.current) {
        cropperInstanceRef.current.destroy();
      }

      cropperInstanceRef.current = new Cropper(el, {
        aspectRatio: isAspectRatioLocked ? (itemW / itemH) : NaN,
        viewMode: 1,
        autoCropArea: 0.95,
        zoomable: true,
        movable: true,
        background: false,
        ready() {
          applyLiveFiltersStyle();
        },
      });
    }, 150);

    return () => {
      clearTimeout(timer);
      if (cropperInstanceRef.current) {
        cropperInstanceRef.current.destroy();
        cropperInstanceRef.current = null;
      }
    };
  }, [isCropping, cropSide, isAspectRatioLocked, itemW, itemH]);

  // Save changes from Cropper
  const saveCropResult = () => {
    if (!cropperInstanceRef.current) return;

    const canvas = cropperInstanceRef.current.getCroppedCanvas();
    if (!canvas) return;

    const resultCanvas = document.createElement("canvas");
    const rCtx = resultCanvas.getContext("2d");
    if (rCtx) {
      resultCanvas.width = canvas.width;
      resultCanvas.height = canvas.height;
      const activeB = cropSide === "front" ? brightnessFront : brightnessBack;
      const activeC = cropSide === "front" ? contrastFront : contrastBack;
      
      rCtx.filter = `brightness(${activeB}%) contrast(${activeC}%)`;
      rCtx.drawImage(canvas, 0, 0);

      const croppedUrl = resultCanvas.toDataURL("image/png");
      const testImg = new Image();
      testImg.onload = () => {
        if (cropSide === "front") {
          setMasterImgFront(testImg);
        } else {
          setMasterImgBack(testImg);
        }
        closeCropperFlow();
      };
      testImg.src = croppedUrl;
    }
  };

  return (
    <div className="min-h-screen bg-[#070B1A] text-[#E2E8F0] font-sans antialiased pb-12 flex flex-col items-center">
      
      {/* Top Professional Header Bar */}
      <header className="w-full bg-[#131A30] border-b border-[#7C4DFF]/15 px-6 py-4 shadow-xl flex items-center justify-between flex-wrap gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-br from-emerald-600 to-teal-500 rounded-xl shadow-lg border border-teal-500/20 text-white flex items-center justify-center">
            <i className="fas fa-file-invoice text-lg animate-pulse"></i>
          </div>
          <div className="text-left">
            <span className="text-[10px] uppercase font-bold tracking-widest text-[#5B8CFF]">Smart Print Assistant</span>
            <h1 className="text-base font-black text-white leading-none">Layout Kertas (Manual Cut / Diecut)</h1>
          </div>
        </div>

        {/* Dynamic metadata cards */}
        <div className="flex items-center gap-2">
          <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-lg px-3 py-1.5 text-left text-xs">
            <span className="text-[9px] text-[#94A3B8] block font-bold uppercase">No. Order</span>
            <span className="font-mono font-black text-[#5B8CFF]">{orderNumber || "N/A"}</span>
          </div>

          <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-lg px-3 py-1.5 text-left text-xs">
            <span className="text-[9px] text-[#94A3B8] block font-bold uppercase">Kebutuhan Pcs</span>
            <span className="font-mono font-black text-rose-400">{qtyReq} Kertas Potong</span>
          </div>

          <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-lg px-3 py-1.5 text-left text-xs">
            <span className="text-[9px] text-[#94A3B8] block font-bold uppercase">Metode Kirim</span>
            <span className="font-mono font-black text-[#7C4DFF]">{pengiriman}</span>
          </div>
        </div>
      </header>

      {/* Main Work Area split */}
      <main className="w-full max-w-[1400px] px-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Side: Layout Config Panel */}
        <div className="lg:col-span-5 bg-[#131A30] border border-[#7C4DFF]/15 rounded-xl p-5 shadow-xl space-y-4 text-left">
          <h2 className="font-bold text-white text-xs border-b border-[#7C4DFF]/15 pb-2.5 uppercase tracking-wider flex items-center gap-2">
            <i className="fas fa-sliders text-[#7C4DFF]"></i> Parameter Layout Kertas
          </h2>

          {/* Sisi & Ukuran Details Row */}
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="text-[10px] text-[#94A3B8] font-bold block mb-1">Jumlah Sisi Cetak</label>
              <select
                value={isTwoSided ? "true" : "false"}
                onChange={(e) => setIsTwoSided(e.target.value === "true")}
                className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-2 text-xs text-white focus:border-[#7C4DFF] outline-none"
              >
                <option value="false">1 Sisi (Depan saja)</option>
                <option value="true">2 Sisi (Bolak-Balik)</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] text-[#94A3B8] font-bold block mb-1">Preset Ukuran Potong</label>
              <select
                value={paperPreset}
                onChange={(e) => {
                  const val = e.target.value;
                  setPaperPreset(val);
                  if (val === "A6") { setItemW(105); setItemH(148); }
                  else if (val === "A5") { setItemW(148); setItemH(210); }
                  else if (val === "A4") { setItemW(210); setItemH(297); }
                  else if (val === "A3") { setItemW(297); setItemH(420); }
                  else if (val === "A3_Plus") { setItemW(320); setItemH(480); }
                }}
                className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-2 text-xs text-white focus:border-[#7C4DFF] outline-none"
              >
                <option value="custom">Kustom (Isi manual)</option>
                <option value="A6">A6 (105 × 148 mm)</option>
                <option value="A5">A5 (148 × 210 mm)</option>
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="A3">A3 (297 × 420 mm)</option>
                <option value="A3_Plus">A3+ (320 × 480 mm)</option>
              </select>
            </div>
          </div>

          {/* Width & Height Dimensions Manual */}
          <div>
            <label className="text-[10px] text-[#94A3B8] font-bold block mb-1">Dimensi Potong (mm)</label>
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <span className="text-[8.5px] text-[#94A3B8]/60 uppercase block mb-0.5">Lebar Item</span>
                <input
                  type="number"
                  value={itemW}
                  onChange={(e) => setItemW(Math.max(1, parseFloat(e.target.value) || 0))}
                  disabled={paperPreset !== "custom"}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:border-[#7C4DFF] outline-none disabled:opacity-50"
                />
              </div>
              <span className="text-[#7C4DFF]/40 text-xs font-bold pt-4">×</span>
              <div className="flex-1">
                <span className="text-[8.5px] text-[#94A3B8]/60 uppercase block mb-0.5">Tinggi Item</span>
                <input
                  type="number"
                  value={itemH}
                  onChange={(e) => setItemH(Math.max(1, parseFloat(e.target.value) || 0))}
                  disabled={paperPreset !== "custom"}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:border-[#7C4DFF] outline-none disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          {/* Sheet/Paper parameters */}
          <div className="pt-2.5 border-t border-[#7C4DFF]/10 space-y-3">
            <span className="text-[10px] font-black text-[#5B8CFF] uppercase tracking-wider block">Spesifikasi Lembar Cetak A3+</span>
            
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-1">Dimensi Lebar Kertas (W)</label>
                <input
                  type="number"
                  value={sheetW}
                  onChange={(e) => setSheetW(Math.max(10, parseFloat(e.target.value) || 320))}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none"
                />
              </div>
              <div>
                <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-1">Dimensi Tinggi Kertas (H)</label>
                <input
                  type="number"
                  value={sheetH}
                  onChange={(e) => setSheetH(Math.max(10, parseFloat(e.target.value) || 480))}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-0.5">Margin Cetak (mm)</label>
                <p className="text-[8px] text-[#94A3B8]/40 mb-1">Batas aman pinggir stiker</p>
                <input
                  type="number"
                  value={margin}
                  onChange={(e) => setMargin(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none"
                />
              </div>
              <div>
                <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-0.5">Jarak Antar Item/Gap (mm)</label>
                <p className="text-[8px] text-[#94A3B8]/40 mb-1">Jarak potong cutter/guillotine</p>
                <input
                  type="number"
                  value={spacing}
                  onChange={(e) => setSpacing(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none"
                />
              </div>
            </div>
          </div>

          {/* Orientation & Rotation settings */}
          <div className="pt-2.5 border-t border-[#7C4DFF]/10 space-y-3">
            <span className="text-[10px] font-black text-[#5B8CFF] uppercase tracking-wider block">Sifat Orientasi & Perputaran</span>

            <div className="space-y-1.5">
              <label className="text-[9.5px] text-[#94A3B8] font-bold block">Pilih Mode Bersemayam</label>
              <div className="grid grid-cols-3 gap-1 bg-[#070B1A] p-0.5 rounded-lg border border-[#7C4DFF]/15 text-[9.5px]">
                <button
                  type="button"
                  onClick={() => setOrientationMode("portrait")}
                  className={`py-1.5 rounded font-bold cursor-pointer transition ${
                    orientationMode === "portrait" ? "bg-[#7C4DFF] text-white" : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Portrait Fit
                </button>
                <button
                  type="button"
                  onClick={() => setOrientationMode("landscape")}
                  className={`py-1.5 rounded font-bold cursor-pointer transition ${
                    orientationMode === "landscape" ? "bg-[#7C4DFF] text-white" : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Landscape Fit
                </button>
                <button
                  type="button"
                  onClick={() => setOrientationMode("best_fit")}
                  className={`py-1.5 rounded font-bold cursor-pointer transition ${
                    orientationMode === "best_fit" ? "bg-[#7C4DFF] text-white" : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Autofit Cerdas
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-1">Rotasi Desain Depan</label>
                <select
                  value={rotationDepan}
                  onChange={(e) => setRotationDepan(parseInt(e.target.value, 10))}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                >
                  <option value="0">0° (Normal)</option>
                  <option value="90">90° (Kanan)</option>
                  <option value="180">180° (Flip Vertikal)</option>
                  <option value="270">270° (Kiri)</option>
                </select>
              </div>
              <div>
                <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-1">Rotasi Desain Belakang</label>
                <select
                  value={rotationBelakang}
                  onChange={(e) => setRotationBelakang(parseInt(e.target.value, 10))}
                  disabled={!isTwoSided}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none disabled:opacity-40"
                >
                  <option value="0">0° (Normal)</option>
                  <option value="90">90° (Kanan)</option>
                  <option value="180">180° (Flip Vertikal)</option>
                  <option value="270">270° (Kiri)</option>
                </select>
              </div>
            </div>

            {isTwoSided && (
              <label className="flex items-center justify-between cursor-pointer group bg-[#070B1A]/40 border border-[#7C4DFF]/15 p-2 rounded-lg">
                <div>
                  <span className="text-[10px] font-black text-slate-200 group-hover:text-[#7C4DFF]">
                    Cerminkan Grid Sisi Belakang
                  </span>
                  <p className="text-[8px] text-[#94A3B8]/50">Penting agar sisi depan-belakang lurus saat dibalik</p>
                </div>
                <input
                  type="checkbox"
                  checked={backMirror}
                  onChange={(e) => setBackMirror(e.target.checked)}
                  className="h-4 w-4 rounded border-[#7C4DFF]/30 bg-[#070B1A] text-[#7C4DFF] cursor-pointer"
                />
              </label>
            )}
          </div>

          {/* Cutting marks & color */}
          <div className="pt-2.5 border-t border-[#7C4DFF]/10 space-y-3">
            <span className="text-[10px] font-black text-[#5B8CFF] uppercase tracking-wider block">Garis Potong Manual</span>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-1">Tipe Garis Potong</label>
                <select
                  value={cropMarkStyle}
                  onChange={(e) => setCropMarkStyle(e.target.value as any)}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                >
                  <option value="professional">Crop Marks Profesional</option>
                  <option value="simple">Garis Silang Tipis</option>
                  <option value="none">Tanpa Garis</option>
                </select>
              </div>
              <div>
                <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-1">Warna Garis</label>
                <input
                  type="color"
                  value={cropMarkColor}
                  onChange={(e) => setCropMarkColor(e.target.value)}
                  className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-1.5 py-0.5 h-8 cursor-pointer text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* Kecocokan Gambar (Fit Mode) */}
          <div className="pt-2.5 border-t border-[#7C4DFF]/10 space-y-2">
            <span className="text-[10px] font-black text-[#5B8CFF] uppercase tracking-wider block">Kecocokan Gambar (Fit Mode)</span>
            <div>
              <label className="text-[9.5px] text-[#94A3B8] font-bold block mb-1">Cara Gambar Mengisi Sel Layout</label>
              <div className="grid grid-cols-3 gap-1 bg-[#070B1A] p-1 rounded-lg border border-[#7C4DFF]/20 text-[9.5px]">
                <button
                  type="button"
                  onClick={() => setImageFitMode("stretch")}
                  className={`py-1 rounded font-bold cursor-pointer transition text-center ${
                    imageFitMode === "stretch" ? "bg-[#7C4DFF] text-white" : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Stretch (Tarik)
                </button>
                <button
                  type="button"
                  onClick={() => setImageFitMode("contain")}
                  className={`py-1 rounded font-bold cursor-pointer transition text-center ${
                    imageFitMode === "contain" ? "bg-[#7C4DFF] text-white" : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Contain (Pas)
                </button>
                <button
                  type="button"
                  onClick={() => setImageFitMode("cover")}
                  className={`py-1 rounded font-bold cursor-pointer transition text-center ${
                    imageFitMode === "cover" ? "bg-[#7C4DFF] text-white" : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Cover (Penuh)
                </button>
              </div>
            </div>
          </div>

          {/* PDF Resolution Quality Configuration */}
          <div className="pt-2.5 border-t border-[#7C4DFF]/10 space-y-1.5">
            <span className="text-[10px] font-black text-[#5B8CFF] uppercase tracking-wider block">Resolusi Rendisi Cetak</span>
            <p className="text-[8px] text-[#94A3B8]/50">Rekomendasi cetak lurus tajam 300 DPI dengan optimasi transmisi file aman</p>
            <select
              value={pdfResolution}
              onChange={(e) => setPdfResolution(e.target.value as any)}
              className="w-full bg-[#070B1A] border border-[#7C4DFF]/25 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none font-bold"
            >
              <option value="print300" className="text-[#a582ff]">300 DPI PROFESIONAL - Resolusi Cetak Sempurna (Default)</option>
              <option value="high" className="text-gray-300">254 DPI HIGH QUALITY - Tajam Berperforma Tinggi</option>
              <option value="medium" className="text-gray-300">152 DPI STANDAR HD - Kualitas Standar A3+</option>
              <option value="low" className="text-gray-300">101 DPI SANGAT RINGAN - Ukuran File Kecil / Hemat Kuota</option>
              <option value="draft" className="text-gray-300">75 DPI DRAF - Sangat Kecil / Pengiriman Super Cepat</option>
            </select>
          </div>

          {/* PDF Local Download & Server publish actions */}
          <div className="pt-4 border-t border-[#7C4DFF]/15 space-y-2.5">
            <button
              type="button"
              onClick={downloadPdfLocal}
              className="w-full bg-[#1e293b] hover:bg-[#334155] border border-[#7C4DFF]/30 text-white font-extrabold py-2 px-4 rounded-xl text-xs transition duration-200 flex items-center justify-center gap-2 cursor-pointer shadow"
            >
              <i className="fas fa-file-pdf text-[#FF5B5B]"></i> Unduh PDF Layout Lokal
            </button>

            <button
              type="button"
              onClick={handlePublishToServer}
              disabled={isSaving}
              className="w-full bg-gradient-to-r from-[#7C4DFF] via-[#5B8CFF] to-[#7C4DFF] text-white font-black py-2.5 px-4 rounded-xl text-xs shadow-lg shadow-[#7C4DFF]/25 transition duration-200 cursor-pointer active:scale-98 flex items-center justify-center gap-2 hover:scale-[1.01]"
            >
              <i className="fas fa-circle-check"></i> {isSaving ? "Sedang Menyimpan..." : "Simpan & Selesaikan Langkah Layout"}
            </button>

            {saveStatus && (
              <p className="text-[9px] text-[#5B8CFF] font-semibold text-center italic mt-1 animate-pulse">
                {saveStatus}
              </p>
            )}
          </div>
        </div>

        {/* Right Side: recommended counters & Sheet previsualizations */}
        <div className="lg:col-span-7 space-y-5">
          
          {/* Cerdas Recommendation Banner */}
          <div className="bg-[#0c4a6e]/40 border border-[#0284c7]/20 rounded-xl p-4 text-left flex items-start gap-3.5 shadow-md">
            <div className="p-2 bg-[#0284c7]/20 rounded-lg text-[#38bdf8] shrink-0 mt-0.5">
              <i className="fas fa-circle-info text-base"></i>
            </div>
            <div className="space-y-1">
              <h4 className="text-xs font-black text-white uppercase tracking-wider">Metode Kalkulasi Layout Cerdas</h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-1.5 text-xs">
                <div className="border-r border-[#0284c7]/15 pr-2">
                  <span className="text-[10px] text-[#38bdf8] font-bold block uppercase">Isi 1 Lembar</span>
                  <p className="font-mono font-black text-white text-sm">{pcsPerSheet} pcs</p>
                </div>
                <div className="border-r border-[#0284c7]/15 pr-2">
                  <span className="text-[10px] text-[#38bdf8] font-bold block uppercase">Disarankan Print</span>
                  <p className="font-mono font-black text-emerald-400 text-sm">{recommendedSheets} Lembar</p>
                </div>
                <div className="border-r border-[#0284c7]/15 pr-2">
                  <span className="text-[10px] text-[#38bdf8] font-bold block uppercase">Total Diperoleh</span>
                  <p className="font-mono font-black text-white text-sm">{actualYield} pcs</p>
                </div>
                <div>
                  <span className="text-[10px] text-[#38bdf8] font-bold block uppercase">Sisa Potong</span>
                  <p className="font-mono font-black text-rose-300 text-sm">+{extraPcs} pcs</p>
                </div>
              </div>
              <p className="text-[10px] text-slate-300 italic pt-2">
                Aplikasi menyarankan operator untuk mencetak sebanyak <strong className="text-emerald-400 font-black">{recommendedSheets} lembar</strong> A3+ bolak-balik agar memenuhi kuantitas order kastemer ({qtyReq} pcs) dengan limbah kertas yang minimal.
              </p>
            </div>
          </div>

          {/* Visual Previews Row */}
          <div className={`grid grid-cols-1 ${isTwoSided ? "md:grid-cols-2" : ""} gap-6`}>
            {/* Front Side Card */}
            <div className="bg-[#131A30] border border-[#7C4DFF]/15 rounded-xl p-4 shadow-xl space-y-2">
              <p className="text-[10px] font-black text-white uppercase tracking-wider flex items-center justify-between">
                <span>PREVIEW SISI DEPAN (FRONT)</span>
                <span className="text-[8.5px] bg-[#7C4DFF]/15 text-[#7C4DFF] px-1.5 py-0.5 rounded border border-[#7C4DFF]/25 font-bold uppercase">PAGE 1</span>
              </p>
              <div className="flex items-center justify-center p-2 bg-[#070B1A] rounded-lg border border-[#7C4DFF]/10 overflow-auto">
                <canvas ref={canvasFrontRef} className="shadow-2xl rounded max-w-full h-auto border border-[#334155]/40" />
              </div>
              
              {/* Aspect Ratio adjust button front */}
              {originalFrontSrc && (
                <button
                  type="button"
                  onClick={() => openCropperFlow("front")}
                  className="w-full mt-2 bg-[#1b254b] hover:bg-[#7C4DFF]/20 border border-[#7C4DFF]/30 text-[#A5B4FC] hover:text-white font-extrabold py-2 px-3 rounded-lg text-xs transition duration-200 flex items-center justify-center gap-1.5 cursor-pointer shadow"
                >
                  <i className="fas fa-crop-simple text-[#7C4DFF]"></i> Sesuaikan Gambar & Kecerahan Depan
                </button>
              )}
            </div>

            {/* Back Side Card */}
            {isTwoSided && (
              <div className="bg-[#131A30] border border-[#7C4DFF]/15 rounded-xl p-4 shadow-xl space-y-2">
                <p className="text-[10px] font-black text-white uppercase tracking-wider flex items-center justify-between">
                  <span>PREVIEW SISI BELAKANG (BACK)</span>
                  <span className="text-[8.5px] bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/20 font-bold uppercase">PAGE 2</span>
                </p>
                <div className="flex items-center justify-center p-2 bg-[#070B1A] rounded-lg border border-emerald-500/10 overflow-auto">
                  <canvas ref={canvasBackRef} className="shadow-2xl rounded max-w-full h-auto border border-[#334155]/40" />
                </div>

                {/* Aspect Ratio adjust button back */}
                {originalBackSrc && (
                  <button
                    type="button"
                    onClick={() => openCropperFlow("back")}
                    className="w-full mt-2 bg-[#1b254b] hover:bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:text-white font-extrabold py-2 px-3 rounded-lg text-xs transition duration-200 flex items-center justify-center gap-1.5 cursor-pointer shadow"
                  >
                    <i className="fas fa-crop-simple text-emerald-400"></i> Sesuaikan Gambar & Kecerahan Belakang
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Interactive Image Cropper Modal (Popup Dialog Interface) */}
      {isCropping && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn" id="cropper-overlay-canvas">
          <div className="bg-[#131A30] border border-[#7C4DFF]/30 p-6 rounded-2xl max-w-[850px] w-full text-left shadow-2xl relative flex flex-col max-h-[90vh]">
            
            <div className="flex items-center justify-between pb-3.5 border-b border-[#7C4DFF]/15 mb-4">
              <div className="text-left">
                <span className="text-[9px] uppercase font-bold text-[#7C4DFF] tracking-widest">Image Adjuster Panel</span>
                <h3 className="font-extrabold text-white text-sm">
                  Atur Layout Canvas - Sisi {cropSide === "front" ? "DEPAN" : "BELAKANG"}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeCropperFlow}
                className="text-slate-400 hover:text-rose-400 text-lg font-black transition cursor-pointer p-1"
              >
                &times;
              </button>
            </div>

            {/* Work crop area */}
            <div className="flex-1 overflow-hidden bg-[#070B1A] rounded-xl border border-[#7C4DFF]/10 flex items-center justify-center min-h-[350px] max-h-[50vh] relative p-1">
              <img
                ref={cropperImageRef}
                src={cropSide === "front" ? originalFrontSrc : originalBackSrc}
                className="max-h-[45vh] max-w-[100%] block select-none"
                style={{ filter: `brightness(${cropSide === "front" ? brightnessFront : brightnessBack}%) contrast(${cropSide === "front" ? contrastFront : contrastBack}%)` }}
                alt="image to crop"
              />
            </div>

            {/* Brightness/Contrast controls & aspect ratios */}
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b border-[#7C4DFF]/10">
              
              {/* Filter Sliders */}
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Kecerahan (Brightness)</span>
                    <span className="font-mono text-[#5B8CFF]">
                      {cropSide === "front" ? brightnessFront : brightnessBack}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="220"
                    value={cropSide === "front" ? brightnessFront : brightnessBack}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (cropSide === "front") setBrightnessFront(val);
                      else setBrightnessBack(val);
                    }}
                    className="w-full accent-[#7C4DFF] bg-[#070B1A] h-1.5 rounded-lg appearance-none cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold text-slate-300 mb-1">
                    <span>Kontras (Contrast)</span>
                    <span className="font-mono text-[#5B8CFF]">
                      {cropSide === "front" ? contrastFront : contrastBack}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="220"
                    value={cropSide === "front" ? contrastFront : contrastBack}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (cropSide === "front") setContrastFront(val);
                      else setContrastBack(val);
                    }}
                    className="w-full accent-[#7C4DFF] bg-[#070B1A] h-1.5 rounded-lg appearance-none cursor-pointer"
                  />
                </div>
              </div>

              {/* Crop Ratio Adjusts */}
              <div className="space-y-3 flex flex-col justify-center">
                <label className="flex items-center gap-2.5 cursor-pointer text-xs text-slate-300 bg-[#070B1A] p-2.5 rounded-lg border border-[#7C4DFF]/10 select-none">
                  <input
                    type="checkbox"
                    checked={isAspectRatioLocked}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsAspectRatioLocked(checked);
                      if (!checked) {
                        setImageFitMode("stretch");
                      } else {
                        setImageFitMode("contain");
                      }
                    }}
                    className="h-4 w-4 rounded text-[#7C4DFF] accent-[#7C4DFF]"
                  />
                  <div>
                    <span className="font-bold text-white block leading-none">Kunci Rasio Ukuran</span>
                    <span className="text-[9.5px] text-slate-400">Rasio dipatok pas: {itemW} × {itemH} ({Math.round(itemW/itemH*100)/100})</span>
                  </div>
                </label>

                {/* Micro Action Buttons */}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => cropperInstanceRef.current?.rotate(90)}
                    className="flex-1 bg-[#1e293b] hover:bg-[#334155] text-white py-1.5 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    <i className="fas fa-rotate-right mr-1"></i> Putar 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cropperInstanceRef.current?.reset();
                      if (cropSide === "front") {
                        setBrightnessFront(100);
                        setContrastFront(100);
                      } else {
                        setBrightnessBack(100);
                        setContrastBack(100);
                      }
                    }}
                    className="flex-1 bg-[#1e293b] hover:bg-slate-700 text-slate-300 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer"
                  >
                    <i className="fas fa-undo mr-1"></i> Reset Asli
                  </button>
                </div>
              </div>
            </div>

            {/* Action buttons footer */}
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeCropperFlow}
                className="px-4 py-2 bg-[#1e293b] hover:bg-[#334155] text-slate-300 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveCropResult}
                className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black rounded-xl text-xs shadow-lg transition duration-150 cursor-pointer"
              >
                Terapkan Penyesuaian
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Alert Modals notifications */}
      {alertMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#131A30] border border-[#7C4DFF]/30 p-5 rounded-xl max-w-sm text-left shadow-2xl relative">
            <h3 className="font-bold text-white text-sm flex items-center gap-2 mb-2">
              <i className="fas fa-circle-info text-[#5B8CFF]"></i> {alertMsg.title}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed mb-4">{alertMsg.desc}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setAlertMsg(null);
                }}
                className="bg-[#7C4DFF] hover:bg-[#7C4DFF]/80 text-white font-bold px-4 py-1.5 rounded-lg text-xs cursor-pointer shadow"
              >
                Dipahami
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
