import React, { useState, useEffect, useRef } from "react";
import { jsPDF } from "jspdf";
import Cropper from "cropperjs";
import "cropperjs/dist/cropper.css";
import { sb } from "../supabase";
import { apiFetch } from "../utils/api";

declare const pdfjsLib: any;
declare const UTIF: any;

export default function LayoutBanner() {
  // Query parameters from parent window
  const [fileURL, setFileURL] = useState("");
  const [orderId, setOrderId] = useState("");
  const [itemId, setItemId] = useState("");
  const [itemUniqueId, setItemUniqueId] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [jenisOrder, setJenisOrder] = useState("");
  const [qty, setQty] = useState<number>(1);
  const [notes, setNotes] = useState("");
  const [pengiriman, setPengiriman] = useState("Reguler");

  // Layout parameters
  const [bannerW, setBannerW] = useState<number>(200); // cm
  const [bannerH, setBannerH] = useState<number>(100); // cm
  const [margin, setMargin] = useState<number>(3); // cm
  const [orderText, setOrderText] = useState(""); // Customizable metadata text
  const [orderPos, setOrderPos] = useState<string>("semua");

  // Cropper states
  const [hasImage, setHasImage] = useState<boolean>(false);
  const [imageSrc, setImageSrc] = useState<string>("");
  const [imgNativeW, setImgNativeW] = useState<number>(0);
  const [imgNativeH, setImgNativeH] = useState<number>(0);
  const [isRatioLocked, setIsRatioLocked] = useState<boolean>(true);
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);

  // Resolution and quality indicators
  const [qualityText, setQualityText] = useState("Belum Analisa");
  const [qualityColor, setQualityColor] = useState("#64748b");
  const [effectiveDpi, setEffectiveDpi] = useState<number>(0);
  const [exportDpiValue, setExportDpiValue] = useState<number>(150);

  // Track if operator downloaded file
  const [hasDownloaded, setHasDownloaded] = useState<boolean>(false);

  // Loader and alerts
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingText, setLoadingText] = useState("Memproses...");
  const [alertMsg, setAlertMsg] = useState<{ title: string; message: string; type?: "success" | "danger" } | null>(null);

  // Canvas and cropper refs
  const workspaceImgRef = useRef<HTMLImageElement | null>(null);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropperInstanceRef = useRef<Cropper | null>(null);
  const previewTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Parse URL Parameters
  useEffect(() => {
    if (typeof window !== "undefined" && (window as any).pdfjsLib) {
      (window as any).pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";
    }
    const params = new URLSearchParams(window.location.search);
    const fUrl = params.get("fileURL") || "";
    const oId = params.get("orderId") || "";
    const iUniqueId = params.get("itemUniqueId") || "";
    const iId = params.get("itemId") || "";
    const oNo = params.get("orderNumber") || "";
    const jOrder = params.get("jenisOrder") || "";
    const qStr = params.get("qty") || "1";
    const nStr = params.get("notes") || "";
    const pStr = params.get("pengiriman") || "Reguler";
    const wStr = params.get("width") || "200";
    const hStr = params.get("height") || "100";

    setFileURL(fUrl);
    setOrderId(oId);
    setItemUniqueId(iUniqueId);
    setItemId(iId);
    setOrderNumber(oNo);
    setJenisOrder(jOrder);
    setQty(parseInt(qStr, 10) || 1);
    setNotes(nStr);
    setPengiriman(pStr);

    const initialW = parseFloat(wStr) || 200;
    const initialH = parseFloat(hStr) || 100;
    setBannerW(initialW);
    setBannerH(initialH);

    // Build the default rich metadata text including all crucial operators specs
    const metaNotes = nStr.trim() ? ` - NOTES: ${nStr.trim().toUpperCase()}` : "";
    const formattedMeta = `ORD: ${oNo.toUpperCase()} - ${jOrder.toUpperCase()} - QTY: ${qStr} PCS - SIZE: ${initialW}x${initialH} CM${metaNotes}`;
    setOrderText(formattedMeta);

    if (fUrl) {
      loadRemoteFile(fUrl);
    }
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleManualUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const loadRemoteFile = async (url: string) => {
    setIsLoading(true);
    setLoadingText("Mengunduh desain...");
    try {
      const response = await apiFetch(url, { mode: "cors" });
      if (!response.ok) throw new Error("Format file tidak didukung server.");
      const blob = await response.blob();
      processFileBlob(blob, url);
    } catch (err: any) {
      console.warn("Fetch failed, attempting direct load fallback", err);
      loadImageToWorkspace(url);
    }
  };

  const processFileBlob = (blob: Blob, originalFilename?: string) => {
    const params = new URLSearchParams(window.location.search);
    const fileUrl = originalFilename || params.get("fileURL") || "";
    const itemIdVal = params.get("itemId") || "";

    const lowerUrl = fileUrl.toLowerCase();
    const lowerItemId = itemIdVal.toLowerCase();

    const isPDF = blob.type === "application/pdf" || 
                  lowerUrl.endsWith(".pdf") || 
                  lowerItemId.endsWith(".pdf");

    const isImage = blob.type.startsWith("image/") || 
                    lowerUrl.endsWith(".png") || lowerUrl.endsWith(".jpg") || lowerUrl.endsWith(".jpeg") || lowerUrl.endsWith(".webp") || lowerUrl.endsWith(".gif") || lowerUrl.endsWith(".bmp") ||
                    lowerItemId.endsWith(".png") || lowerItemId.endsWith(".jpg") || lowerItemId.endsWith(".jpeg") || lowerItemId.endsWith(".webp") || lowerItemId.endsWith(".gif") || lowerItemId.endsWith(".bmp") ||
                    (!isPDF && (blob.type === "application/octet-stream" || !blob.type));

    if (isImage) {
      setLoadingText("Membaca file gambar...");
      const reader = new FileReader();
      reader.onload = (e) => {
        if (e.target?.result) {
          loadImageToWorkspace(e.target.result as string);
        } else {
          setIsLoading(false);
        }
      };
      reader.onerror = () => {
        setIsLoading(false);
      };
      reader.readAsDataURL(blob);
    } else if (isPDF) {
      setLoadingText("Menyiapkan dokumen PDF...");
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          if (!e.target?.result) {
            setIsLoading(false);
            return;
          }
          const typedarray = new Uint8Array(e.target.result as ArrayBuffer);
          
          if (typeof pdfjsLib !== "undefined") {
            pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";
          }
          
          const pdfDocObj = await pdfjsLib.getDocument(typedarray).promise;
          const page = await pdfDocObj.getPage(1);
          const scale = 3.0;
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          if (context) {
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvasContext: context, viewport }).promise;
            loadImageToWorkspace(canvas.toDataURL("image/png"));
          } else {
            setIsLoading(false);
          }
        } catch (err: any) {
          console.error(err);
          setIsLoading(false);
          setAlertMsg({
            title: "PDF Error",
            message: "Gagal parsing file PDF spanduk: " + (err.message || err),
            type: "danger",
          });
        }
      };
      reader.onerror = () => {
        setIsLoading(false);
      };
      reader.readAsArrayBuffer(blob);
    } else {
      setIsLoading(false);
      setAlertMsg({
        title: "Format Berkas Salah",
        message: "Format file tidak didukung. Mohon masukkan file berformat Gambar (PNG/JPEG) atau PDF.",
        type: "danger",
      });
    }
  };

  const processSelectedFile = (file: File) => {
    setIsLoading(true);
    setLoadingText("Membaca berkas banner...");
    processFileBlob(file, file.name);
  };

  const loadImageToWorkspace = (src: string) => {
    setIsLoading(true);
    setLoadingText("Memuat file grafis...");
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      setImgNativeW(img.width);
      setImgNativeH(img.height);
      setImageSrc(src);
      setHasImage(true);
      setIsLoading(false);
    };
    img.onerror = () => {
      setImgNativeW(1200);
      setImgNativeH(800);
      setImageSrc(src);
      setHasImage(true);
      setIsLoading(false);
    };
    img.src = src;
  };

  // Trigger cropper setup once image is loaded and mounted in DOM
  useEffect(() => {
    if (hasImage && imageSrc && workspaceImgRef.current) {
      initCropper(imageSrc);
    }
  }, [hasImage, imageSrc]);

  const initCropper = (imageSrc: string) => {
    if (cropperInstanceRef.current) {
      cropperInstanceRef.current.destroy();
    }

    const ratio = bannerW / bannerH;
    const workspaceImg = workspaceImgRef.current;
    if (!workspaceImg) return;

    cropperInstanceRef.current = new Cropper(workspaceImg, {
      aspectRatio: isRatioLocked ? ratio : NaN,
      viewMode: 1,
      dragMode: "move",
      autoCropArea: 0.95,
      cropBoxMovable: true,
      cropBoxResizable: true,
      toggleDragModeOnDblclick: true,
      background: true,
      guides: true,
      center: true,
      ready: () => {
        applyFiltersToCropperImages();
        triggerPreviewDebounced();
      },
      crop: () => {
        triggerPreviewDebounced();
      },
    });
  };

  // Re-sync aspect ratio whenever banner dimensions change
  useEffect(() => {
    if (cropperInstanceRef.current && hasImage) {
      const ratio = bannerW / bannerH;
      cropperInstanceRef.current.setAspectRatio(isRatioLocked ? ratio : NaN);
    }
    triggerPreviewDebounced();
  }, [bannerW, bannerH, isRatioLocked]);

  // Redraw preview on any visual changes
  useEffect(() => {
    triggerPreviewDebounced();
  }, [margin, orderText, orderPos, brightness, contrast]);

  const applyFiltersToCropperImages = () => {
    if (!hasImage) return;
    const filterString = `brightness(${brightness}%) contrast(${contrast}%)`;
    if (workspaceImgRef.current) {
      workspaceImgRef.current.style.filter = filterString;
    }
    const cropperContainers = document.querySelectorAll(".cropper-container img");
    cropperContainers.forEach((img: any) => {
      img.style.filter = filterString;
    });
  };

  const handleBrightnessChange = (val: number) => {
    setBrightness(val);
    applyFiltersToCropperImages();
  };

  const handleContrastChange = (val: number) => {
    setContrast(val);
    applyFiltersToCropperImages();
  };

  const triggerPreviewDebounced = () => {
    if (previewTimeoutRef.current) {
      clearTimeout(previewTimeoutRef.current);
    }
    previewTimeoutRef.current = setTimeout(() => {
      renderLivePreview();
      updateMetadataIndicatorsAndQuality();
    }, 100);
  };

  const updateMetadataIndicatorsAndQuality = () => {
    const totalW = bannerW + margin * 2;
    const totalH = bannerH + margin * 2;

    if (!hasImage || !cropperInstanceRef.current) return;

    // Calculate quality analysis
    const printWidthInches = bannerW / 2.54;
    const cropData = cropperInstanceRef.current.getData();
    let calculatedDpi = 0;
    if (cropData.width) {
      calculatedDpi = Math.round(cropData.width / printWidthInches);
    }
    setEffectiveDpi(calculatedDpi);

    let txt = "Buruk (Pecah)";
    let col = "#f43f5e";
    if (calculatedDpi >= 120) {
      txt = "Sangat Baik";
      col = "#10b981";
    } else if (calculatedDpi >= 60) {
      txt = "Cukup Aman";
      col = "#f59e0b";
    }
    setQualityText(txt);
    setQualityColor(col);

    // Auto export target DPI based on size
    const maxDim = Math.max(totalW, totalH);
    let targetDpi = 200;
    if (maxDim > 300) targetDpi = 100;
    else if (maxDim > 150) targetDpi = 120;
    else if (maxDim > 60) targetDpi = 150;
    setExportDpiValue(targetDpi);
  };

  const renderLivePreview = () => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!hasImage || !cropperInstanceRef.current) {
      canvas.width = 240;
      canvas.height = 140;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#64748b";
      ctx.font = "italic 11px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Menunggu file desain...", canvas.width / 2, canvas.height / 2);
      return;
    }

    const totalW_cm = bannerW + margin * 2;
    const totalH_cm = bannerH + margin * 2;

    const parentEl = canvas.parentElement;
    const maxW = parentEl ? parentEl.clientWidth - 16 : 240;
    const maxH = parentEl ? parentEl.clientHeight - 16 : 140;
    const scale = Math.min(maxW / totalW_cm, maxH / totalH_cm);

    canvas.width = totalW_cm * scale;
    canvas.height = totalH_cm * scale;

    const cW = canvas.width;
    const cH = canvas.height;

    const mPx = margin * scale;
    const bWPx = bannerW * scale;
    const bHPx = bannerH * scale;

    // 1. Draw base white margin workspace
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cW, cH);

    // 2. Render cropped image content
    try {
      const croppedCanvas = cropperInstanceRef.current.getCroppedCanvas();
      if (croppedCanvas) {
        ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
        ctx.drawImage(croppedCanvas, mPx, mPx, bWPx, bHPx);
        ctx.filter = "none";
      }
    } catch (e) {
      console.error(e);
    }

    // 3. Draw outer cut lines (red) and inner folds boundaries (black)
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#ff0000"; // Outer bleed / cut boundary
    ctx.strokeRect(0.5, 0.5, cW - 1, cH - 1);

    ctx.strokeStyle = "#000000"; // Inner banner fold edge
    ctx.strokeRect(mPx, mPx, bWPx, bHPx);

    // 4. Draw customizable Metadata Information Text on banner margins
    if (orderText) {
      ctx.fillStyle = "#ff0000";
      ctx.font = "bold 9px sans-serif";
      const padding = 4;

      const drawCornerTextAt = (side: string) => {
        ctx.save();
        if (side === "atas") {
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orderText, cW / 2, mPx / 2);
        } else if (side === "bawah") {
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orderText, cW / 2, cH - mPx / 2);
        } else if (side === "kiri") {
          ctx.translate(mPx / 2, cH / 2);
          ctx.rotate(-Math.PI / 2);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orderText, 0, 0);
        } else if (side === "kanan") {
          ctx.translate(cW - mPx / 2, cH / 2);
          ctx.rotate(Math.PI / 2);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orderText, 0, 0);
        }
        ctx.restore();
      };

      if (orderPos === "semua") {
        // Draw in the 4 corners: top-left, top-right, bottom-left, bottom-right
        ctx.save();
        ctx.textBaseline = "middle";
        
        // Top-Left
        ctx.textAlign = "left";
        ctx.fillText(orderText, mPx + 10, mPx / 2);
        
        // Top-Right
        ctx.textAlign = "right";
        ctx.fillText(orderText, cW - mPx - 10, mPx / 2);
        
        // Bottom-Left
        ctx.textAlign = "left";
        ctx.fillText(orderText, mPx + 10, cH - mPx / 2);
        
        // Bottom-Right
        ctx.textAlign = "right";
        ctx.fillText(orderText, cW - mPx - 10, cH - mPx / 2);
        
        ctx.restore();
      } else {
        drawCornerTextAt(orderPos);
      }
    }
  };

  const handleResetCropper = () => {
    if (cropperInstanceRef.current) {
      cropperInstanceRef.current.reset();
    }
  };

  const handleZoom = (ratio: number) => {
    if (cropperInstanceRef.current) {
      cropperInstanceRef.current.zoom(ratio);
    }
  };

  const handleRotate = (deg: number) => {
    if (cropperInstanceRef.current) {
      cropperInstanceRef.current.rotate(deg);
    }
  };

  const handleResetAdjustments = () => {
    setBrightness(100);
    setContrast(100);
    const filterString = "brightness(100%) contrast(100%)";
    if (workspaceImgRef.current) {
      workspaceImgRef.current.style.filter = filterString;
    }
    const cropperContainers = document.querySelectorAll(".cropper-container img");
    cropperContainers.forEach((img: any) => {
      img.style.filter = filterString;
    });
    triggerPreviewDebounced();
  };

  const generateHighResCanvas = (): HTMLCanvasElement | null => {
    if (!hasImage || !cropperInstanceRef.current) return null;

    const totalW_cm = bannerW + margin * 2;
    const totalH_cm = bannerH + margin * 2;

    const scaleCmToPx = exportDpiValue / 2.54;
    const canvasW = Math.floor(totalW_cm * scaleCmToPx);
    const canvasH = Math.floor(totalH_cm * scaleCmToPx);

    const highResCanvas = document.createElement("canvas");
    highResCanvas.width = canvasW;
    highResCanvas.height = canvasH;
    const ctx = highResCanvas.getContext("2d");
    if (!ctx) return null;

    // Paint clean white background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvasW, canvasH);

    const mPx = margin * scaleCmToPx;
    const bWPx = bannerW * scaleCmToPx;
    const bHPx = bannerH * scaleCmToPx;

    try {
      const cropped = cropperInstanceRef.current.getCroppedCanvas({
        imageSmoothingEnabled: true,
        imageSmoothingQuality: "high",
      });
      if (cropped) {
        ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
        ctx.drawImage(cropped, mPx, mPx, bWPx, bHPx);
        ctx.filter = "none";
      }
    } catch (e) {
      console.error(e);
    }

    // Outer and Inner strokes
    const ptToPxScale = exportDpiValue / 72;
    const strokeWidth = 2 * ptToPxScale;
    ctx.lineWidth = strokeWidth;

    // Bleed border (red)
    ctx.strokeStyle = "#ff0000";
    ctx.strokeRect(strokeWidth / 2, strokeWidth / 2, canvasW - strokeWidth, canvasH - strokeWidth);

    // Fold inner border (black)
    ctx.strokeStyle = "#000000";
    ctx.strokeRect(mPx, mPx, bWPx, bHPx);

    // Print text on margins
    if (orderText) {
      ctx.fillStyle = "#ff0000";
      const fontSize = Math.round(13 * ptToPxScale);
      ctx.font = `bold ${fontSize}px sans-serif`;

      const drawHighResText = (side: string) => {
        ctx.save();
        if (side === "atas") {
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orderText, canvasW / 2, mPx / 2);
        } else if (side === "bawah") {
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orderText, canvasW / 2, canvasH - mPx / 2);
        } else if (side === "kiri") {
          ctx.translate(mPx / 2, canvasH / 2);
          ctx.rotate(-Math.PI / 2);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orderText, 0, 0);
        } else if (side === "kanan") {
          ctx.translate(canvasW - mPx / 2, canvasH / 2);
          ctx.rotate(Math.PI / 2);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(orderText, 0, 0);
        }
        ctx.restore();
      };

      if (orderPos === "semua") {
        ctx.save();
        ctx.textBaseline = "middle";
        const offset = mPx + Math.round(15 * ptToPxScale);
        
        // Top-Left
        ctx.textAlign = "left";
        ctx.fillText(orderText, offset, mPx / 2);
        
        // Top-Right
        ctx.textAlign = "right";
        ctx.fillText(orderText, canvasW - offset, mPx / 2);
        
        // Bottom-Left
        ctx.textAlign = "left";
        ctx.fillText(orderText, offset, canvasH - mPx / 2);
        
        // Bottom-Right
        ctx.textAlign = "right";
        ctx.fillText(orderText, canvasW - offset, canvasH - mPx / 2);
        
        ctx.restore();
      } else {
        drawHighResText(orderPos);
      }
    }

    return highResCanvas;
  };

  const handleLocalExport = async (format: "jpg" | "pdf" | "tiff") => {
    const canvas = generateHighResCanvas();
    if (!canvas) return;

    setIsLoading(true);
    setLoadingText(`Meng-export berkas ${format.toUpperCase()}...`);

    const modeStr = isRatioLocked ? "PROPORSIONAL" : "FREE";
    const filenameBase = orderNumber ? `CETAK_OUTDOOR_${orderNumber.toUpperCase()}_${bannerW}X${bannerH}CM_${modeStr}` : `LAYOUT_OUTDOOR_${bannerW}X${bannerH}CM_${modeStr}`;

    try {
      if (format === "pdf") {
        const totalW_cm = bannerW + margin * 2;
        const totalH_cm = bannerH + margin * 2;
        const imgData = canvas.toDataURL("image/jpeg", 0.90);
        const orientation = totalW_cm > totalH_cm ? "l" : "p";
        const pdf = new jsPDF({
          orientation,
          unit: "cm",
          format: [totalW_cm, totalH_cm],
        });
        pdf.addImage(imgData, "JPEG", 0, 0, totalW_cm, totalH_cm);
        pdf.save(`${filenameBase}.pdf`);
      } else if (format === "jpg") {
        canvas.toBlob(async (blob) => {
          if (blob) {
            try {
              const dpiBlob = await injectDpiToJpegBlob(blob, exportDpiValue);
              triggerBlobDownload(dpiBlob, `${filenameBase}.jpg`);
            } catch (e) {
              const fallbackUrl = canvas.toDataURL("image/jpeg", 0.98);
              const link = document.createElement("a");
              link.href = fallbackUrl;
              link.download = `${filenameBase}.jpg`;
              link.click();
            }
          }
        }, "image/jpeg", 1.0);
      } else if (format === "tiff") {
        if (typeof UTIF === "undefined") {
          throw new Error("Pustaka encoding TIFF tidak terdeteksi.");
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const tiffBuffer = UTIF.encodeImage(imgData.data, canvas.width, canvas.height);
          const blob = new Blob([tiffBuffer], { type: "image/tiff" });
          triggerBlobDownload(blob, `${filenameBase}.tif`);
        }
      }
      setHasDownloaded(true);
    } catch (e: any) {
      setAlertMsg({
        title: "Export Gagal",
        message: e.message || "Gagal menyimpan berkas.",
        type: "danger",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleUploadAndSync = async () => {
    if (!orderId) {
      setAlertMsg({
        title: "Validasi Database Gagal",
        message: "ID Order tidak ditemukan di URL. Layout hanya bisa di-download lokal.",
        type: "danger",
      });
      return;
    }

    setIsLoading(true);
    setLoadingText("Sinkronisasi database antrian cetak...");

    let success = false;
    let errorDetail = "";

    try {
      // 1. Try direct Supabase update (some configurations support this natively)
      const { data: orderData, error: selectErr } = await sb
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .single();

      if (selectErr) throw selectErr;
      if (!orderData) throw new Error("Order tidak ditemukan di sistem database.");

      const updatedItems = (orderData.items || []).map((it: any) => {
        if (itemUniqueId && it.id === itemUniqueId) {
          return {
            ...it,
            statusLayout: "Selesai",
            statusPrint: "Tidak Perlu", // Bypass server printing since operators print manually
            statusCutting: "Tidak Perlu", // Spanduk has normal manual finishing/eyelets, no mechanical flatbed cutting
            statusQC: "Pending", // Enter directly into QC & manual finishing stage!
          };
        }
        return it;
      });

      const { error: updateErr } = await sb
        .from("orders")
        .update({ items: updatedItems })
        .eq("id", orderId);

      if (updateErr) throw updateErr;
      success = true;
    } catch (e: any) {
      console.warn("Direct Supabase update failed, attempting local tab broadcast fallback...", e);
      errorDetail = e.message || "Failed dynamic fetch";
    }

    // 2. Broadcast complete event to parent dashboard window (unbeatable fallback for sandbox / sub-domains)
    try {
      const payload = {
        orderId,
        itemId,
        itemUniqueId,
        layoutUrl: "",
        isOutdoor: true,
      };

      // BroadcastChannel trigger
      try {
        const channel = new BroadcastChannel("layout_complete_channel");
        channel.postMessage(payload);
        channel.close();
      } catch (bcErr) {
        console.warn("BroadcastChannel failed, relying on storage listener", bcErr);
      }

      // LocalStorage trigger
      localStorage.setItem("layoutTaskComplete", JSON.stringify(payload));
      success = true; // Mark as successful via cross-tab sync
    } catch (bcError) {
      console.error("Local tab broadcast also failed", bcError);
    }

    setIsLoading(false);

    if (success) {
      setAlertMsg({
        title: "Tugas Selesai & Dikirim!",
        message: "Pekerjaan layout spanduk selesai! Status otomatis dialihkan dan langsung masuk ke daftar Finishing & QC Operator. Halaman akan ditutup otomatis...",
        type: "success",
      });

      // Automatically close the window / tab after 2 seconds to save operator clicks
      setTimeout(() => {
        try {
          window.close();
        } catch (e) {
          // ignore
        }
        window.location.href = "/";
      }, 2000);
    } else {
      setAlertMsg({
        title: "Gagal Sinkronisasi",
        message: `Koneksi database terputus: ${errorDetail || "Silakan hubungi admin atau selesaikan manual dari dashboard utama."}`,
        type: "danger",
      });
    }
  };

  const triggerBlobDownload = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const injectDpiToJpegBlob = (blob: Blob, dpi: number): Promise<Blob> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = function (e) {
        const arrayBuffer = e.target?.result as ArrayBuffer;
        const dataView = new DataView(arrayBuffer);
        const uint8Array = new Uint8Array(arrayBuffer);

        let app0_pos = -1;
        for (let i = 0; i < uint8Array.length - 1; i++) {
          if (uint8Array[i] === 0xff && uint8Array[i + 1] === 0xe0) {
            app0_pos = i;
            break;
          }
        }

        if (app0_pos !== -1) {
          dataView.setUint8(app0_pos + 11, 1);
          dataView.setUint16(app0_pos + 12, dpi, false);
          dataView.setUint16(app0_pos + 14, dpi, false);
        }

        resolve(new Blob([arrayBuffer], { type: "image/jpeg" }));
      };
      reader.readAsArrayBuffer(blob);
    });
  };

  return (
    <div className="min-h-screen lg:h-screen lg:max-h-screen text-slate-200 bg-[#050508] font-sans antialiased flex flex-col lg:overflow-hidden">
      {/* Dynamic Loader overlay */}
      {isLoading && (
        <div className="fixed inset-0 bg-black/85 flex flex-col items-center justify-center z-50">
          <div className="relative mb-4">
            <div className="w-12 h-12 rounded-full border-4 border-[#7C4DFF]/25 border-t-[#7C4DFF] animate-spin"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <i className="fas fa-magic text-[#7C4DFF] text-xs"></i>
            </div>
          </div>
          <p className="text-white font-bold tracking-wider text-sm font-mono animate-pulse">{loadingText}</p>
        </div>
      )}

      {/* Alert Modal / Dialogue Box */}
      {alertMsg && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-40 p-4">
          <div className="bg-[#131A30] border border-[#7C4DFF]/30 p-6 rounded-2xl shadow-2xl max-w-md w-full animate-scaleUp">
            <h3 className={`text-sm font-black flex items-center gap-2 uppercase tracking-wider ${alertMsg.type === "danger" ? "text-rose-400" : "text-emerald-400"}`}>
              <i className={`fas ${alertMsg.type === "danger" ? "fa-circle-exclamation" : "fa-circle-check"}`}></i>
              {alertMsg.title}
            </h3>
            <p className="text-xs text-[#94A3B8] mt-3 leading-relaxed font-semibold">{alertMsg.message}</p>
            <button
              onClick={() => {
                setAlertMsg(null);
                if (alertMsg.type === "success") {
                  window.close(); // auto close tab on success to guide workflow back
                }
              }}
              className="mt-5 w-full bg-[#7C4DFF] hover:bg-[#8B5CF6] text-white font-bold py-2 px-4 rounded-xl text-xs active:scale-95 transition cursor-pointer"
            >
              Mengerti & Selesai
            </button>
          </div>
        </div>
      )}

      {/* Header bar area */}
      <header className="bg-[#0a0a0f] border-b border-[#7C4DFF]/15 px-6 py-3.5 flex justify-between items-center z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#7C4DFF] to-[#5B8CFF] flex items-center justify-center shadow-lg shadow-[#7C4DFF]/25">
            <i className="fas fa-magic text-white text-xs"></i>
          </div>
          <div>
            <h1 className="text-sm font-black text-white tracking-widest uppercase">
              Banner Layout <span className="text-[#a855f7]">Studio</span>
            </h1>
            <p className="text-[10px] text-slate-500 font-bold font-mono">STANDALONE OUTDOOR PACKAGING ENGINE v2</p>
          </div>
        </div>

        {orderNumber && (
          <div className="bg-[#131A30]/80 border border-[#7C4DFF]/25 rounded-lg px-3 py-1 font-mono text-xs">
            <span className="text-slate-400">Pengerjaan:</span> <strong className="text-[#5B8CFF]">{orderNumber}</strong>
          </div>
        )}
      </header>

      {/* Main interactive area workspace */}
      <main className="flex-1 flex flex-col lg:flex-row lg:overflow-hidden min-h-0">
        {/* Left Sidebar Panel (Layout Controllers) */}
        <aside className="w-full lg:w-[325px] bg-[#0a0a0f] border-r border-[#7C4DFF]/10 overflow-y-auto p-4 flex flex-col gap-5 shrink-0">
          
          {/* Step 1: File Design Loader */}
          <div>
            <h2 className="text-[10.5px] font-black text-[#7C4DFF] uppercase tracking-wider mb-2.5 flex items-center gap-1">
              <i className="fas fa-cloud-arrow-up"></i>
              <span>1. Upload File Banner</span>
            </h2>
            <label
              onDragOver={handleDragOver}
              onDrop={handleFileDrop}
              className="block w-full cursor-pointer bg-[#070B1A] hover:bg-[#0E1325] border border-[#7C4DFF]/20 hover:border-[#7C4DFF]/50 border-dashed rounded-xl p-3.5 text-center transition-all duration-300 group"
            >
              <div className="w-8 h-8 rounded-full bg-[#131A30] group-hover:bg-[#7C4DFF]/10 flex items-center justify-center mx-auto mb-2 transition">
                <i className="fas fa-file-image text-slate-400 group-hover:text-[#7C4DFF] text-xs"></i>
              </div>
              <span className="text-[11px] font-bold text-slate-300 group-hover:text-white block truncate">
                {itemId ? itemId : "Pilih atau Drag File JPG/PNG/PDF"}
              </span>
              <span className="text-[9px] text-[#94A3B8]/60 mt-0.5 block">Format: JPG, PNG, PDF</span>
              <input type="file" onChange={handleManualUpload} accept=".jpg,.jpeg,.png,.pdf" className="hidden" />
            </label>
          </div>

          {/* Step 2: Banner Dimensions Specification */}
          <div>
            <h2 className="text-[10.5px] font-black text-[#7C4DFF] uppercase tracking-wider mb-2.5 flex items-center gap-1">
              <i className="fas fa-arrows-left-right-to-line"></i>
              <span>2. Ukuran Output Banner</span>
            </h2>
            <div className="grid grid-cols-2 gap-2.5 mb-2.5">
              <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-xl p-2 focus-within:border-[#7C4DFF]/70 transition-all text-left">
                <label className="block text-[8.5px] text-[#94A3B8] font-bold uppercase tracking-wider mb-0.5">Lebar (cm)</label>
                <input
                  type="number"
                  value={bannerW}
                  onChange={(e) => setBannerW(parseFloat(e.target.value) || 1)}
                  className="w-full bg-transparent text-white text-xs font-black outline-none font-mono"
                />
              </div>
              <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-xl p-2 focus-within:border-[#7C4DFF]/70 transition-all text-left">
                <label className="block text-[8.5px] text-[#94A3B8] font-bold uppercase tracking-wider mb-0.5">Tinggi (cm)</label>
                <input
                  type="number"
                  value={bannerH}
                  onChange={(e) => setBannerH(parseFloat(e.target.value) || 1)}
                  className="w-full bg-transparent text-white text-xs font-black outline-none font-mono"
                />
              </div>
            </div>
            
            {/* Aspect lock checkbox */}
            <label className="flex items-center gap-2 bg-[#070B1A] p-2 rounded-xl border border-[#7C4DFF]/10 text-[10px] text-slate-300 font-bold cursor-pointer hover:bg-[#131A30]">
              <input
                type="checkbox"
                checked={isRatioLocked}
                onChange={(e) => setIsRatioLocked(e.target.checked)}
                className="rounded text-[#7C4DFF] focus:ring-[#7C4DFF] border-slate-700 bg-slate-900"
              />
              <span>Kunci Rasio Gambar (Proportional Mode)</span>
            </label>
          </div>

          {/* Step 3: Margin fold and text overlay metadata configurations */}
          <div>
            <h2 className="text-[10.5px] font-black text-[#7C4DFF] uppercase tracking-wider mb-2.5 flex items-center gap-1">
              <i className="fas fa-rectangle-list"></i>
              <span>3. Lipatan & Petunjuk Finishing</span>
            </h2>

            <div className="space-y-2 text-left">
              <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-xl p-2.5">
                <label className="block text-[8.5px] text-[#94A3B8] font-bold uppercase mb-1">Ukuran Margin Lipat (cm)</label>
                <select
                  value={margin}
                  onChange={(e) => setMargin(parseInt(e.target.value, 10))}
                  className="w-full bg-transparent text-white text-xs font-black outline-none cursor-pointer"
                >
                  <option value="0" className="bg-[#0a0a0f]">Tanpa Lipatan (0 cm)</option>
                  <option value="2" className="bg-[#0a0a0f]">Lebar Lipat 2 cm</option>
                  <option value="3" className="bg-[#0a0a0f]">Lebar Lipat 3 cm (Standar)</option>
                  <option value="4" className="bg-[#0a0a0f]">Lebar Lipat 4 cm</option>
                  <option value="5" className="bg-[#0a0a0f]">Lebar Lipat 5 cm</option>
                  <option value="6" className="bg-[#0a0a0f]">Lebar Lipat 6 cm</option>
                  <option value="8" className="bg-[#0a0a0f]">Lebar Lipat 8 cm</option>
                  <option value="10" className="bg-[#0a0a0f]">Lebar Lipat 10 cm</option>
                </select>
              </div>

              <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-xl p-2.5">
                <label className="block text-[8.5px] text-[#94A3B8] font-bold uppercase mb-1">Sisi Penempatan Teks</label>
                <select
                  value={orderPos}
                  onChange={(e) => setOrderPos(e.target.value)}
                  className="w-full bg-transparent text-white text-xs font-black outline-none cursor-pointer"
                >
                  <option value="semua" className="bg-[#0a0a0f]">Cetak Di Semua Sisi Margin</option>
                  <option value="atas" className="bg-[#0a0a0f]">Atas Saja</option>
                  <option value="bawah" className="bg-[#0a0a0f]">Bawah Saja</option>
                  <option value="kiri" className="bg-[#0a0a0f]">Kiri Saja</option>
                  <option value="kanan" className="bg-[#0a0a0f]">Kanan Saja</option>
                </select>
              </div>

              <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-xl p-2.5">
                <label className="block text-[8.5px] text-[#94A3B8] font-bold uppercase mb-1">
                  Keterangan Finishing Operator (Wajib Cetak)
                </label>
                <textarea
                  value={orderText}
                  onChange={(e) => setOrderText(e.target.value)}
                  rows={3}
                  className="w-full bg-[#050508] border border-[#7C4DFF]/10 rounded-lg p-2 text-[10px] text-white font-mono outline-none resize-none focus:border-[#7C4DFF]"
                  placeholder="Ketik keterangan khusus finishing spanduk..."
                />
                <p className="text-[8px] text-[#94A3B8]/60 mt-1 leading-normal font-semibold italic">
                  * Otomatis ter-solder/cetak di atas margin guna acuan tim finishing/mata ayam.
                </p>
              </div>
            </div>
          </div>

          <p className="text-[9.5px] text-slate-500 mt-auto leading-normal font-semibold">
            <i className="fas fa-circle-question"></i> Gunakan format <strong>PDF</strong> untuk kemudahan tim RIP mengekstrak resolusi asli vector/raster.
          </p>
        </aside>

        {/* Center Workspace (Interactive Cropper Editor) */}
        <section className="flex-1 bg-[#050508] p-4 flex flex-col min-w-[320px] relative min-h-0 lg:overflow-hidden">
          {/* Cropper controls panel */}
          <div className="bg-[#0E1325]/90 border border-[#7C4DFF]/15 p-2 rounded-xl flex justify-center items-center gap-1.5 mb-3 shadow-lg w-fit mx-auto relative z-10 flex-wrap shrink-0">
            <div className="flex gap-1 items-center">
              <button
                onClick={() => handleZoom(0.1)}
                disabled={!hasImage}
                className="p-1 px-2.5 hover:bg-[#7C4DFF]/15 rounded-lg text-slate-400 hover:text-white transition cursor-pointer text-xs"
                title="Zoom In"
              >
                <i className="fas fa-magnifying-glass-plus"></i>
              </button>
              <button
                onClick={() => handleZoom(-0.1)}
                disabled={!hasImage}
                className="p-1 px-2.5 hover:bg-[#7C4DFF]/15 rounded-lg text-slate-400 hover:text-white transition cursor-pointer text-xs"
                title="Zoom Out"
              >
                <i className="fas fa-magnifying-glass-minus"></i>
              </button>
            </div>
            <div className="w-px h-4 bg-[#7C4DFF]/15"></div>
            <div className="flex gap-1 items-center">
              <button
                onClick={() => handleRotate(-90)}
                disabled={!hasImage}
                className="p-1 px-2.5 hover:bg-[#7C4DFF]/15 rounded-lg text-slate-400 hover:text-white transition cursor-pointer text-xs"
                title="Rotate Left"
              >
                <i className="fas fa-rotate-left"></i>
              </button>
              <button
                onClick={() => handleRotate(90)}
                disabled={!hasImage}
                className="p-1 px-2.5 hover:bg-[#7C4DFF]/15 rounded-lg text-slate-400 hover:text-white transition cursor-pointer text-xs"
                title="Rotate Right"
              >
                <i className="fas fa-rotate-right"></i>
              </button>
            </div>
            <div className="w-px h-4 bg-[#7C4DFF]/15"></div>
            <button
              onClick={handleResetCropper}
              disabled={!hasImage}
              className="p-1 px-2.5 hover:bg-[#7C4DFF]/15 rounded-lg text-slate-400 hover:text-white transition text-xs flex items-center gap-1 font-extrabold cursor-pointer"
            >
              <i className="fas fa-arrows-to-eye text-[10px]"></i>
              <span>Posisikan Tengah</span>
            </button>
          </div>

          {/* Canvas workspace block */}
          <div className="flex-1 bg-[#070B1A]/40 border border-[#7C4DFF]/10 rounded-2xl relative overflow-hidden flex items-center justify-center p-4 min-h-0">
            {!hasImage ? (
              <div className="text-center max-w-sm flex flex-col items-center justify-center animate-fadeIn">
                <div className="w-12 h-12 rounded-full border border-[#7C4DFF]/20 bg-[#131A30]/50 flex items-center justify-center mb-3">
                  <i className="fas fa-file-invoice text-slate-500 text-lg"></i>
                </div>
                <h4 className="text-xs font-black text-slate-300">Harap Unggah Berkas Banner</h4>
                <p className="text-[10px] text-slate-500 mt-1">Gunakan drag & drop file atau unggah secara manual melalui kolom sidebar kiri</p>
              </div>
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <img
                  ref={workspaceImgRef}
                  src={imageSrc}
                  alt="Layout Workspace"
                  className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
                  id="image-workspace"
                />
              </div>
            )}
          </div>

          {/* Color adjustment parameters panel */}
          <div className={`mt-3 bg-[#0a0a0f]/80 backdrop-blur border border-[#7C4DFF]/10 p-3 rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-4 items-center shrink-0 ${!hasImage ? "opacity-40 pointer-events-none" : ""}`}>
            <div className="flex flex-col gap-1 text-left">
              <div className="flex justify-between items-center text-[9px] text-[#94A3B8] font-bold uppercase tracking-wider">
                <span>Kecerahan (Brightness)</span>
                <span className="text-[#a855f7] font-bold font-mono">{brightness}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="200"
                value={brightness}
                onChange={(e) => handleBrightnessChange(parseInt(e.target.value, 10))}
                className="w-full h-1 h-1.5 focus:outline-none accent-[#7C4DFF] bg-[#131A30] rounded-lg appearance-none cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1 text-left">
              <div className="flex justify-between items-center text-[9px] text-[#94A3B8] font-bold uppercase tracking-wider">
                <span>Kontras (Contrast)</span>
                <span className="text-[#a855f7] font-bold font-mono">{contrast}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="200"
                value={contrast}
                onChange={(e) => handleContrastChange(parseInt(e.target.value, 10))}
                className="w-full h-1 h-1.5 focus:outline-none accent-[#7C4DFF] bg-[#131A30] rounded-lg appearance-none cursor-pointer"
              />
            </div>

            <button
              onClick={handleResetAdjustments}
              className="py-1.5 px-3 bg-[#070B1A] border border-[#7C4DFF]/25 hover:border-[#7C4DFF]/60 rounded-xl text-[9px] font-black uppercase text-slate-300 hover:text-white self-center text-center font-mono cursor-pointer transition active:scale-95"
            >
              Reset Koreksi Sinyal Warna
            </button>
          </div>

          <p className="text-[9.5px] text-slate-500 mt-2 text-center shrink-0">
            * Area Cropper fokus pada bidang <strong>Grafis Cetak</strong>. Margin lipatan {margin}cm akan dibuat dan ditempel secara otomatis.
          </p>
        </section>

        {/* Right Sidebar Panel (Live Render Preview) */}
        <aside className="w-full lg:w-[280px] bg-[#0a0a0f] border-t lg:border-t-0 lg:border-l border-[#7C4DFF]/10 p-4 flex flex-col z-10 shrink-0 select-none lg:overflow-y-auto min-h-0">
          {/* Live Preview layout container */}
          <h3 className="text-[10px] font-black text-[#5B8CFF] uppercase tracking-wider mb-2 flex items-center justify-between">
            <span>🔴 Live Preview Hasil Lipat</span>
            <span className="text-[8px] bg-[#5B8CFF]/15 text-[#5B8CFF] px-1.5 py-0.5 rounded font-mono font-bold animate-pulse">SINKRON</span>
          </h3>

          <div className="bg-[#070B1A] border border-[#7C4DFF]/15 rounded-2xl h-[155px] flex items-center justify-center p-2 relative overflow-hidden mb-4 shrink-0 shadow-inner">
            <canvas ref={miniCanvasRef} className="max-w-full max-h-full shadow-md bg-white rounded-[2px]" />
          </div>

          {/* Document metadata info panel */}
          <h3 className="text-[10px] font-black text-[#7C4DFF] uppercase tracking-wider mb-2 block text-left">
            Statisika & Dimensi Dokumen
          </h3>

          <div className="flex flex-col gap-2 font-mono text-[10px] text-left">
            <div className="bg-[#070B1A] p-2.5 rounded-xl border border-[#7C4DFF]/10 flex justify-between items-center">
              <span className="text-[#94A3B8] font-semibold">Total Dimensi Cetak:</span>
              <strong className="text-white font-extrabold">{bannerW + margin * 2} x {bannerH + margin * 2} cm</strong>
            </div>

            <div className="bg-[#070B1A] p-2.5 rounded-xl border border-[#7C4DFF]/10 flex justify-between items-center">
              <span className="text-[#94A3B8] font-semibold">Resolusi File Asli:</span>
              <strong className="text-[#5B8CFF] font-extrabold">{imgNativeW ? `${imgNativeW}x${imgNativeH} px` : "-"}</strong>
            </div>

            <div className="bg-[#070B1A] p-2.5 rounded-xl border border-[#7C4DFF]/10 flex flex-col gap-1 text-left">
              <span className="text-[#94A3B8] font-semibold">Analitis Kerapatan Pixel (DPI):</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: qualityColor }} />
                <strong style={{ color: qualityColor }} className="font-extrabold">
                  {qualityText} {effectiveDpi > 0 ? `(~${effectiveDpi} DPI)` : ""}
                </strong>
              </div>
            </div>

            <div className="bg-[#070B1A] p-2 rounded-xl border border-[#7C4DFF]/10 flex justify-between items-center font-bold">
              <span className="text-[#94A3B8]">Target Ekspor:</span>
              <span className="bg-[#7C4DFF]/15 text-[#7C4DFF] px-2 py-0.5 rounded font-mono text-[9px] font-bold">
                {exportDpiValue} DPI (Hi-Res)
              </span>
            </div>
          </div>

          {/* Action buttons list */}
          <div className="mt-auto pt-4 border-t border-[#7C4DFF]/10 space-y-3">
            <div className="text-left">
              <span className="text-[9px] font-black text-[#5B8CFF] uppercase tracking-wider block mb-1">
                Langkah 1: Unduh Berkas Cetak (Wajib)
              </span>
              <div className="grid grid-cols-3 gap-1 px-0.5">
                <button
                  onClick={() => handleLocalExport("pdf")}
                  disabled={!hasImage}
                  className={`py-2.5 rounded-lg border text-white text-[9.5px] font-bold cursor-pointer transition active:scale-95 disabled:opacity-40 ${
                    hasDownloaded ? "bg-[#7C4DFF]/20 border-[#7C4DFF] text-white" : "bg-[#131A30]/80 border-slate-700 hover:border-[#7C4DFF]"
                  }`}
                >
                  Unduh PDF
                </button>
                <button
                  onClick={() => handleLocalExport("jpg")}
                  disabled={!hasImage}
                  className={`py-2.5 rounded-lg border text-white text-[9.5px] font-bold cursor-pointer transition active:scale-95 disabled:opacity-40 ${
                    hasDownloaded ? "bg-[#7C4DFF]/20 border-[#7C4DFF] text-white" : "bg-[#131A30]/80 border-slate-700 hover:border-[#7C4DFF]"
                  }`}
                >
                  Unduh JPG
                </button>
                <button
                  onClick={() => handleLocalExport("tiff")}
                  disabled={!hasImage}
                  className={`py-2.5 rounded-lg border text-white text-[9.5px] font-bold cursor-pointer transition active:scale-95 disabled:opacity-40 ${
                    hasDownloaded ? "bg-[#7C4DFF]/20 border-[#7C4DFF] text-white" : "bg-[#131A30]/80 border-slate-700 hover:border-[#7C4DFF]"
                  }`}
                >
                  Unduh TIFF
                </button>
              </div>
            </div>

            <div className="text-left pt-1">
              <span className="text-[9px] font-black text-[#5B8CFF] uppercase tracking-wider block mb-1">
                Langkah 2: Selesaikan Pekerjaan
              </span>
              <button
                onClick={handleUploadAndSync}
                disabled={!hasImage || !hasDownloaded}
                className="w-full bg-gradient-to-r from-[#7C4DFF] to-[#5B8CFF] hover:from-[#6A3DE8] hover:to-[#4A7CEF] text-white py-3 rounded-xl font-bold font-mono tracking-wide text-xs transition duration-300 flex items-center justify-center gap-1.5 shadow-lg shadow-[#7C4DFF]/20 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <i className="fas fa-circle-check"></i>
                FINISH & MARK READY (SINKRON QC)
              </button>
              {!hasDownloaded && hasImage && (
                <p className="text-[8.5px] text-amber-400 font-bold mt-1.5 animate-pulse leading-normal text-center bg-amber-500/10 p-1 rounded-md border border-amber-500/20">
                  <i className="fas fa-triangle-exclamation mr-1"></i>
                  Harap unduh berkas di atas dahulu untuk mengaktifkan tombol!
                </p>
              )}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
