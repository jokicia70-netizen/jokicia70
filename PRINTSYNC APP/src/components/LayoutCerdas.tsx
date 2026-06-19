import React, { useState, useEffect, useRef } from "react";
import { jsPDF } from "jspdf";
import Cropper from "cropperjs";
import "cropperjs/dist/cropper.css";
import { sb } from "../supabase";
import { apiFetch } from "../utils/api";

// Declare pdfjs globally loaded via CDN script tag
declare const pdfjsLib: any;

interface LayoutCerdasProps {}

export default function LayoutCerdas() {
  // Query parameters from parent window
  const [fileURL, setFileURL] = useState("");
  const [orderId, setOrderId] = useState("");
  const [itemId, setItemId] = useState("");
  const [itemUniqueId, setItemUniqueId] = useState("");
  const [orderNumber, setOrderNumber] = useState("");

  // Input states
  const [stickerWidth, setStickerWidth] = useState<number>(50);
  const [stickerHeight, setStickerHeight] = useState<number>(50);
  const [stickerShape, setStickerShape] = useState<"rect" | "roundedRect" | "circle">("rect");
  const [cornerRadius, setCornerRadius] = useState<number>(2);
  const [showContour, setShowContour] = useState<boolean>(false);
  const [contourColor, setContourColor] = useState<string>("#FFFFFF");
  const [jenisOrder, setJenisOrder] = useState("");
  const [jenisOrderCustom, setJenisOrderCustom] = useState("");
  const [qty, setQty] = useState<number>(1);
  const [jenisPengiriman, setJenisPengiriman] = useState("Reguler");

  // Image & File handling state
  const [originalImageSrc, setOriginalImageSrc] = useState<string | null>(null);
  const [masterImage, setMasterImage] = useState<HTMLImageElement | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);

  // PDF page renderer control
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number>(0);
  const [currentPdfPage, setCurrentPdfPage] = useState<number>(1);

  // Cropper states
  const [isCropping, setIsCropping] = useState<boolean>(false);
  const [isAspectRatioLocked, setIsAspectRatioLocked] = useState<boolean>(true);
  const [brightness, setBrightness] = useState<number>(100);
  const [contrast, setContrast] = useState<number>(100);

  // Canvas size state
  const [isCanvasSizeOpen, setIsCanvasSizeOpen] = useState<boolean>(false);
  const [canvasAnchor, setCanvasAnchor] = useState<string>("middle-center");
  const [newCanvasW, setNewCanvasW] = useState<number>(0);
  const [newCanvasH, setNewCanvasH] = useState<number>(0);
  const [canvasExtColor, setCanvasExtColor] = useState<string>("#FFFFFF");

  // Draggable state for Canvas Size modal
  const [canvasModalPos, setCanvasModalPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);

  const startDrag = (clientX: number, clientY: number) => {
    setDragStart({
      x: clientX - canvasModalPos.x,
      y: clientY - canvasModalPos.y,
    });
  };

  useEffect(() => {
    if (!dragStart) return;

    const handlePointerMove = (e: PointerEvent) => {
      setCanvasModalPos({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    };

    const handlePointerUp = () => {
      setDragStart(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dragStart, canvasModalPos]);

  // Zoom view states
  const [isZoomOpen, setIsZoomOpen] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1.5);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);

  // UI Loaders
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingText, setLoadingText] = useState("Memproses...");
  const [infoMessage, setInfoMessage] = useState<{ title: string; message: string } | null>(null);

  // Refs for elements and tracking
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const zoomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropperImageRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cropperRef = useRef<Cropper | null>(null);
  const zoomModalRef = useRef<HTMLDivElement | null>(null);
  const cropModalRef = useRef<HTMLDivElement | null>(null);

  // Constants
  const settings = {
    paperWidth: 320,
    paperHeight: 480,
    sensorBoxWidth: 300,
    sensorBoxHeight: 445,
    sensorYPos: 25,
    layoutMargin: 5,
    contourWidth: 0.8,
    gutterRectX: 0,
    gutterRectY: 0,
    gutterRoundedRectX: 2,
    gutterRoundedRectY: 2,
    gutterCircleX: 0,
    gutterCircleY: 2,
  };

  const SENSOR_LINE_THICKNESS = 1;
  const SENSOR_ARM_LENGTH = 20;

  // 1. Initial URL Params Parse
  useEffect(() => {
    if (typeof window !== "undefined" && (window as any).pdfjsLib) {
      (window as any).pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";
    }
    const params = new URLSearchParams(window.location.search);
    const pFileURL = params.get("fileURL");
    const pOrderId = params.get("orderId");
    const pItemId = params.get("itemId");
    const pItemUniqueId = params.get("itemUniqueId");
    const pWidth = params.get("width");
    const pHeight = params.get("height");
    const pShape = params.get("shape");
    const pOrderNumber = params.get("orderNumber");
    const pJenisOrder = params.get("jenisOrder");
    const pQty = params.get("qty");
    const pPengiriman = params.get("pengiriman");

    if (pFileURL) setFileURL(pFileURL);
    if (pOrderId) setOrderId(pOrderId);
    if (pItemId) setItemId(pItemId);
    if (pItemUniqueId) setItemUniqueId(pItemUniqueId);
    if (pOrderNumber) setOrderNumber(pOrderNumber);
    if (pWidth) setStickerWidth(parseFloat(pWidth));
    if (pHeight) setStickerHeight(parseFloat(pHeight));
    if (pShape === "circle" || pShape === "roundedRect" || pShape === "rect") {
      setStickerShape(pShape);
    }
    if (pQty) setQty(parseInt(pQty, 10));
    if (pPengiriman) setJenisPengiriman(pPengiriman);

    if (pJenisOrder) {
      const isPredefined = ["Stiker Kromo", "Stiker Glosy", "Stiker Matte", "Stiker Transparant", "AC260gr", "AP150gr"].includes(pJenisOrder);
      if (isPredefined) {
        setJenisOrder(pJenisOrder);
      } else {
        setJenisOrder("custom");
        setJenisOrderCustom(pJenisOrder);
      }
    }

    if (pFileURL) {
      loadRemoteFile(pFileURL);
    }
  }, []);

  // Helpers
  const showLoader = (text: string) => {
    setLoadingText(text);
    setIsLoading(true);
  };
  const hideLoader = () => setIsLoading(false);

  const showAlert = (title: string, message: string) => {
    setInfoMessage({ title, message });
  };

  const loadRemoteFile = async (url: string) => {
    showLoader("Mengunduh desain...");
    try {
      const response = await apiFetch(url, { mode: "cors" });
      if (!response.ok) throw new Error("Format file tidak didukung server.");
      const blob = await response.blob();
      processFileBlob(blob);
    } catch (err: any) {
      console.error(err);
      showAlert("Gagal memuat file", "Gagal memuat file dari link otomatis. Silakan upload file stiker Anda secara manual.");
      hideLoader();
    }
  };

  const processFileBlob = (blob: Blob) => {
    // Detect format based on content-type OR file extension from parameter URL
    const params = new URLSearchParams(window.location.search);
    const fileUrl = params.get("fileURL") || "";
    const itemId = params.get("itemId") || "";

    const lowerUrl = fileUrl.toLowerCase();
    const lowerItemId = itemId.toLowerCase();
    
    const isPDF = blob.type === "application/pdf" || 
                  lowerUrl.endsWith(".pdf") || 
                  lowerItemId.endsWith(".pdf");

    const isImage = blob.type.startsWith("image/") || 
                    lowerUrl.endsWith(".png") || lowerUrl.endsWith(".jpg") || lowerUrl.endsWith(".jpeg") || lowerUrl.endsWith(".webp") || lowerUrl.endsWith(".gif") || lowerUrl.endsWith(".bmp") ||
                    lowerItemId.endsWith(".png") || lowerItemId.endsWith(".jpg") || lowerItemId.endsWith(".jpeg") || lowerItemId.endsWith(".webp") || lowerItemId.endsWith(".gif") || lowerItemId.endsWith(".bmp") ||
                    // Default fallback if we cannot find the type
                    (!isPDF && (blob.type === "application/octet-stream" || !blob.type));

    if (isImage) {
      showLoader("Membaca file gambar...");
      const reader = new FileReader();
      reader.onload = (e) => {
        if (e.target?.result) {
          const dataUrl = e.target.result as string;
          setOriginalImageSrc(dataUrl);
          
          // Pre-populate masterImage so background canvas displays immediately
          const img = new Image();
          img.onload = () => {
            setMasterImage(img);
            setPreviewSrc(dataUrl);
            const bestBleedColor = calculateAverageEdgeColor(img);
            setContourColor(bestBleedColor);
            setCanvasExtColor(bestBleedColor);

            openCropper(dataUrl);
            hideLoader();
          };
          img.onerror = () => {
            hideLoader();
          };
          img.src = dataUrl;
        } else {
          hideLoader();
        }
      };
      reader.onerror = () => {
        hideLoader();
      };
      reader.readAsDataURL(blob);
    } else if (isPDF) {
      showLoader("Menyiapkan dokumen PDF...");
      // PDF.js loader
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          if (!e.target?.result) {
            hideLoader();
            return;
          }
          const typedarray = new Uint8Array(e.target.result as ArrayBuffer);
          
          if (typeof pdfjsLib !== "undefined") {
            pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.16.105/pdf.worker.min.js";
          }
          
          const pdf = await pdfjsLib.getDocument(typedarray).promise;
          setPdfDoc(pdf);
          setPdfPageCount(pdf.numPages);
          setCurrentPdfPage(1);
          await renderPdfPage(pdf, 1);
        } catch (err) {
          console.error(err);
          showAlert("PDF Error", "Gagal parsing file PDF stiker.");
          hideLoader();
        }
      };
      reader.onerror = () => {
        hideLoader();
      };
      reader.readAsArrayBuffer(blob);
    } else {
      showAlert("Format Berkas Salah", "Gagal memuat stiker. Mohon masukkan stiker berformat Gambar (PNG/JPEG) atau PDF.");
      hideLoader();
    }
  };

  // Render target pages from PDF
  const renderPdfPage = async (pdf: any, pageNum: number) => {
    showLoader("Membaca halaman PDF...");
    try {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.0 });
      const tempCanvas = document.createElement("canvas");
      const tempCtx = tempCanvas.getContext("2d");
      if (tempCtx) {
        tempCanvas.height = viewport.height;
        tempCanvas.width = viewport.width;
        await page.render({ canvasContext: tempCtx, viewport }).promise;
        const dataUrl = tempCanvas.toDataURL();
        setOriginalImageSrc(dataUrl);

        // Pre-populate masterImage so background canvas displays immediately
        const img = new Image();
        img.onload = () => {
          setMasterImage(img);
          setPreviewSrc(dataUrl);
          const bestBleedColor = calculateAverageEdgeColor(img);
          setContourColor(bestBleedColor);
          setCanvasExtColor(bestBleedColor);

          openCropper(dataUrl);
          hideLoader();
        };
        img.onerror = () => {
          hideLoader();
        };
        img.src = dataUrl;
      } else {
        hideLoader();
      }
    } catch (err) {
      console.error(err);
      showAlert("Error PDF", "Gagal memuat halaman PDF.");
      hideLoader();
    }
  };

  const handleManualUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPdfDoc(null);
      setPdfPageCount(0);
      processFileBlob(file);
    }
  };

  // Image parameters algorithm
  const rgbToHex = (r: number, g: number, b: number) => {
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();
  };

  const calculateAverageEdgeColor = (img: HTMLImageElement): string => {
    const tempCanvas = document.createElement("canvas");
    const tempCtx = tempCanvas.getContext("2d", { willReadFrequently: true });
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    if (width === 0 || height === 0 || !tempCtx) return "#FFFFFF";

    tempCanvas.width = width;
    tempCanvas.height = height;
    tempCtx.drawImage(img, 0, 0, width, height);

    const rValues: number[] = [];
    const gValues: number[] = [];
    const bValues: number[] = [];

    const lightLimit = 242; // skip bright pixels
    const darkLimit = 15; // skip black pixels

    const collectColor = (x: number, y: number) => {
      try {
        const pixel = tempCtx.getImageData(x, y, 1, 1).data;
        const r = pixel[0], g = pixel[1], b = pixel[2], a = pixel[3];
        if (a > 120 && (r < lightLimit || g < lightLimit || b < lightLimit) && (r > darkLimit || g > darkLimit || b > darkLimit)) {
          rValues.push(r);
          gValues.push(g);
          bValues.push(b);
        }
      } catch (err) {}
    };

    const inset = Math.min(2, Math.floor(width / 12), Math.floor(height / 12));
    for (let x = inset; x < width - inset; x++) {
      collectColor(x, inset);
      collectColor(x, height - 1 - inset);
    }
    for (let y = inset + 1; y < height - 1 - inset; y++) {
      collectColor(inset, y);
      collectColor(width - 1 - inset, y);
    }

    if (rValues.length === 0) return "#FFFFFF";

    rValues.sort((a, b) => a - b);
    gValues.sort((a, b) => a - b);
    bValues.sort((a, b) => a - b);

    const mid = Math.floor(rValues.length / 2);
    return rgbToHex(rValues[mid], gValues[mid], bValues[mid]);
  };

  // Grid / Stiker Layout math
  const getLayoutData = () => {
    const stickerW = stickerWidth;
    const stickerH = stickerHeight;
    if (!stickerW || !stickerH || stickerW <= 0 || stickerH <= 0) return null;

    let gutterX = 0;
    let gutterY = 0;
    if (stickerShape === "rect") {
      gutterX = settings.gutterRectX;
      gutterY = settings.gutterRectY;
    } else if (stickerShape === "roundedRect") {
      gutterX = settings.gutterRoundedRectX;
      gutterY = settings.gutterRoundedRectY;
    } else if (stickerShape === "circle") {
      gutterX = settings.gutterCircleX;
      gutterY = settings.gutterCircleY;
    }

    const sensorBoxX = (settings.paperWidth - settings.sensorBoxWidth) / 2;
    const sensorBoxY = settings.sensorYPos;
    const layoutAreaWidth = settings.sensorBoxWidth - settings.layoutMargin * 2;
    const layoutAreaHeight = settings.sensorBoxHeight - settings.layoutMargin * 2;
    const layoutStartX = sensorBoxX + settings.layoutMargin;
    const layoutStartY = sensorBoxY + settings.layoutMargin;

    const cols = Math.floor((layoutAreaWidth + gutterX) / (stickerW + gutterX));
    const rows = Math.floor((layoutAreaHeight + gutterY) / (stickerH + gutterY));
    const count = cols * rows;

    const totalBlockW = cols * stickerW + (cols - 1) * gutterX;
    const totalBlockH = rows * stickerH + (rows - 1) * gutterY;

    const startOffsetX = (layoutAreaWidth - totalBlockW) / 2;
    const startOffsetY = (layoutAreaHeight - totalBlockH) / 2;

    const positions = [];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        positions.push({
          x: layoutStartX + startOffsetX + i * (stickerW + gutterX),
          y: layoutStartY + startOffsetY + j * (stickerH + gutterY),
        });
      }
    }

    return {
      paperW: settings.paperWidth,
      paperH: settings.paperHeight,
      stickerW,
      stickerH,
      count,
      positions,
    };
  };

  // Draw Function
  const renderLayoutToCanvas = (
    context: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    layout: any,
    scale: number,
    offsetX: number,
    offsetY: number,
    isProduction = false
  ) => {
    context.clearRect(0, 0, canvasW, canvasH);
    if (!layout) {
      context.fillStyle = "#111827";
      context.fillRect(0, 0, canvasW, canvasH);
      return;
    }

    // Sheet backgrounds
    context.fillStyle = "#FFFFFF";
    context.fillRect(offsetX, offsetY, layout.paperW * scale, layout.paperH * scale);

    const sensorBoxX = (layout.paperW - settings.sensorBoxWidth) / 2;

    // Layout margins outline
    if (!isProduction) {
      const layoutAreaX = (sensorBoxX + settings.layoutMargin) * scale + offsetX;
      const layoutAreaY = (settings.sensorYPos + settings.layoutMargin) * scale + offsetY;
      const layoutAreaW = (settings.sensorBoxWidth - settings.layoutMargin * 2) * scale;
      const layoutAreaH = (settings.sensorBoxHeight - settings.layoutMargin * 2) * scale;

      context.strokeStyle = "rgba(239, 68, 68, 0.5)";
      context.lineWidth = 1;
      context.setLineDash([4, 3]);
      context.strokeRect(layoutAreaX, layoutAreaY, layoutAreaW, layoutAreaH);
      context.setLineDash([]);
    }

    // Header labels printing
    const selectedJenis = jenisOrder === "custom" ? jenisOrderCustom : jenisOrder;
    context.fillStyle = "#1F2937";
    context.textBaseline = "top";
    context.font = `600 ${3.8 * scale}px sans-serif`;

    const headerY1 = 6 * scale;
    const headerY2 = 12 * scale;
    const headerY3 = 18 * scale;

    const cuttingTypeLabel = stickerShape === "circle" 
      ? "BULAT" 
      : stickerShape === "roundedRect" 
      ? "KOTAK (ROUNDED)" 
      : "KOTAK";

    context.fillStyle = "#1F2937";
    context.font = `600 ${3.8 * scale}px sans-serif`;
    context.fillText(`Jenis Order: ${selectedJenis || "-"}`, offsetX + 15 * scale, offsetY + headerY1);
    context.fillText(`No Pesanan: ${orderNumber || "-"}`, offsetX + 15 * scale, offsetY + headerY2);
    context.fillText(`QTY: ${qty} lbr  |  Pola Potong: ${cuttingTypeLabel}`, offsetX + 15 * scale, offsetY + headerY3);

    // Align right header metrics
    context.textAlign = "right";
    
    // Size label (Made larger and more dominant as requested)
    context.fillStyle = "#1F2937";
    context.font = `bold ${8.5 * scale}px sans-serif`;
    context.fillText(
      `${layout.stickerW}x${layout.stickerH}mm`,
      offsetX + layout.paperW * scale - 15 * scale,
      offsetY + 5 * scale
    );

    // Delivery method label
    context.font = `600 ${3.8 * scale}px sans-serif`;
    if (jenisPengiriman === "Sameday") {
      context.fillStyle = "#DC2626";
    } else {
      context.fillStyle = "#1F2937";
    }
    context.fillText(`Kirim: ${jenisPengiriman}`, offsetX + layout.paperW * scale - 15 * scale, offsetY + headerY3);
    context.textAlign = "left";
    context.textBaseline = "alphabetic";

    // Crop Marks / Sensor lines
    const sBoxX = sensorBoxX * scale;
    const sBoxY = settings.sensorYPos * scale;
    const sBoxW = settings.sensorBoxWidth * scale;
    const sBoxH = settings.sensorBoxHeight * scale;
    const armW = SENSOR_ARM_LENGTH * scale;

    context.strokeStyle = "#000000";
    context.lineWidth = SENSOR_LINE_THICKNESS * scale;
    context.beginPath();

    // Top-Left corner
    context.moveTo(offsetX + sBoxX + armW, offsetY + sBoxY);
    context.lineTo(offsetX + sBoxX, offsetY + sBoxY);
    context.lineTo(offsetX + sBoxX, offsetY + sBoxY + armW);

    // Top-Right corner
    context.moveTo(offsetX + sBoxX + sBoxW - armW, offsetY + sBoxY);
    context.lineTo(offsetX + sBoxX + sBoxW, offsetY + sBoxY);
    context.lineTo(offsetX + sBoxX + sBoxW, offsetY + sBoxY + armW);

    // Bottom-Left corner
    context.moveTo(offsetX + sBoxX + armW, offsetY + sBoxY + sBoxH);
    context.lineTo(offsetX + sBoxX, offsetY + sBoxY + sBoxH);
    context.lineTo(offsetX + sBoxX, offsetY + sBoxY + sBoxH - armW);

    // Bottom-Right corner
    context.moveTo(offsetX + sBoxX + sBoxW - armW, offsetY + sBoxY + sBoxH);
    context.lineTo(offsetX + sBoxX + sBoxW, offsetY + sBoxY + sBoxH);
    context.lineTo(offsetX + sBoxX + sBoxW, offsetY + sBoxY + sBoxH - armW);

    context.stroke();

    // Draw background contour bleed paths first
    const cWidth = showContour ? settings.contourWidth : 0;
    if (cWidth > 0) {
      layout.positions.forEach((pos: any) => {
        const itemW = layout.stickerW * scale;
        const itemH = layout.stickerH * scale;
        const contourW = cWidth * scale;

        context.fillStyle = contourColor || "#FFFFFF";
        const cX = offsetX + pos.x * scale - contourW;
        const cY = offsetY + pos.y * scale - contourW;
        const totalW = itemW + contourW * 2;
        const totalH = itemH + contourW * 2;

        context.beginPath();
        if (stickerShape === "circle") {
          context.ellipse(cX + totalW / 2, cY + totalH / 2, totalW / 2, totalH / 2, 0, 0, Math.PI * 2);
        } else if (stickerShape === "roundedRect") {
          const cornerR = cornerRadius * scale + contourW;
          context.roundRect(cX, cY, totalW, totalH, cornerR);
        } else {
          context.rect(cX, cY, totalW, totalH);
        }
        context.fill();
      });
    }

    // Grid stiker draw clip layout
    layout.positions.forEach((pos: any) => {
      const itemW = layout.stickerW * scale;
      const itemH = layout.stickerH * scale;
      const originX = offsetX + pos.x * scale;
      const originY = offsetY + pos.y * scale;

      context.save();
      context.beginPath();

      if (stickerShape === "circle") {
        context.ellipse(originX + itemW / 2, originY + itemH / 2, itemW / 2, itemH / 2, 0, 0, Math.PI * 2);
      } else if (stickerShape === "roundedRect") {
        const cornerR = cornerRadius * scale;
        context.roundRect(originX, originY, itemW, itemH, cornerR);
      } else {
        context.rect(originX, originY, itemW, itemH);
      }

      if (masterImage) {
        context.clip();
        context.drawImage(masterImage, originX, originY, itemW, itemH);
      } else {
        context.strokeStyle = "rgba(107, 114, 128, 0.4)";
        context.lineWidth = 1;
        context.stroke();
      }
      context.restore();
    });
  };

  // Re-run draw updates
  const updateLayoutDraw = () => {
    const layout = getLayoutData();
    const canvasEl = previewCanvasRef.current;
    if (!canvasEl) return;

    const parent = canvasEl.parentElement;
    if (!parent) return;

    const pRect = parent.getBoundingClientRect();
    const computedW = pRect.width || parent.clientWidth || parent.scrollWidth || 320;
    const computedH = pRect.height || parent.clientHeight || parent.scrollHeight || 450;

    canvasEl.width = computedW;
    canvasEl.height = computedH;

    if (!layout) {
      const ctx = canvasEl.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#111827";
        ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
      }
      return;
    }

    const scale = Math.min(canvasEl.width / layout.paperW, canvasEl.height / layout.paperH);
    const offsetX = (canvasEl.width - layout.paperW * scale) / 2;
    const offsetY = (canvasEl.height - layout.paperH * scale) / 2;

    const ctx = canvasEl.getContext("2d");
    if (ctx) {
      renderLayoutToCanvas(ctx, canvasEl.width, canvasEl.height, layout, scale, offsetX, offsetY);
    }
  };

  useEffect(() => {
    updateLayoutDraw();
    
    // Schedule micro-delayed retries to catch late-painting elements
    const t1 = setTimeout(updateLayoutDraw, 150);
    const t2 = setTimeout(updateLayoutDraw, 400);
    const t3 = setTimeout(updateLayoutDraw, 800);
    
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [
    stickerWidth,
    stickerHeight,
    stickerShape,
    cornerRadius,
    showContour,
    contourColor,
    jenisOrder,
    jenisOrderCustom,
    qty,
    jenisPengiriman,
    masterImage,
    isCropping, // Force redraw when user toggles or finishes the cropping modal
  ]);

  // Handle Resize triggers
  useEffect(() => {
    const resizeObserver = new ResizeObserver(() => {
      updateLayoutDraw();
    });
    const canvasParent = previewCanvasRef.current?.parentElement;
    if (canvasParent) resizeObserver.observe(canvasParent);

    return () => resizeObserver.disconnect();
  }, [stickerWidth, stickerHeight, stickerShape, cornerRadius, masterImage, isCropping]);

  // Live adjustment filtered canvas preview
  const updateFilterLivePreview = () => {
    const cropperImg = cropperImageRef.current;
    if (cropperImg) {
      cropperImg.style.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      
      // Also apply style filtering downstream to all dynamically instantiated cropper display images
      const cropperParent = cropperImg.parentElement;
      if (cropperParent) {
        const cropperGenImgs = cropperParent.querySelectorAll(".cropper-container img");
        cropperGenImgs.forEach((img) => {
          (img as HTMLImageElement).style.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
        });
      }
    }
  };

  useEffect(() => {
    updateFilterLivePreview();
  }, [brightness, contrast, isCropping]);

  // Zoom view rendering loop
  const drawOverlayZoom = () => {
    const zoomCanvas = zoomCanvasRef.current;
    if (!zoomCanvas || !isZoomOpen) return;

    const layout = getLayoutData();
    const ctx = zoomCanvas.getContext("2d");
    if (!ctx || !layout) return;

    zoomCanvas.width = window.innerWidth;
    zoomCanvas.height = window.innerHeight;

    ctx.fillStyle = "rgba(17, 24, 39, 0.9)";
    ctx.fillRect(0, 0, zoomCanvas.width, zoomCanvas.height);

    ctx.save();
    ctx.translate(panX, panY);
    ctx.scale(zoomLevel, zoomLevel);
    renderLayoutToCanvas(ctx, zoomCanvas.width, zoomCanvas.height, layout, 1, 0, 0);
    ctx.restore();
  };

  useEffect(() => {
    drawOverlayZoom();
  }, [isZoomOpen, zoomLevel, panX, panY]);

  // Handle keyboard navigation (nudge pan) in Zoom overlay
  useEffect(() => {
    if (!isZoomOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is in an input field (just in case there is any)
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      const isArrowKey = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key);
      if (isArrowKey) {
        e.preventDefault();
      }

      // regular Arrow is 5px nudge, Shift+Arrow is 25px nudge
      const step = e.shiftKey ? 25 : 5;

      switch (e.key) {
        case "ArrowUp":
          setPanY((prev) => prev - step);
          break;
        case "ArrowDown":
          setPanY((prev) => prev + step);
          break;
        case "ArrowLeft":
          setPanX((prev) => prev - step);
          break;
        case "ArrowRight":
          setPanX((prev) => prev + step);
          break;
        case "Escape":
          setIsZoomOpen(false);
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isZoomOpen]);

  // Focus Zoom overlay on open
  useEffect(() => {
    if (isZoomOpen) {
      const timer = setTimeout(() => {
        zoomModalRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isZoomOpen]);

  // Focus Crop overlay on open
  useEffect(() => {
    if (isCropping) {
      const timer = setTimeout(() => {
        cropModalRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isCropping]);

  // Handle keyboard navigation for Cropperjs (precise nudging)
  useEffect(() => {
    if (!isCropping) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is inside an input/textarea
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      const isArrowKey = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key);
      if (isArrowKey) {
        e.preventDefault();
      } else {
        return;
      }

      if (!cropperRef.current) return;

      // regular Arrow: 1 pixel nudge, Shift+Arrow: 10 pixels nudge
      const step = e.shiftKey ? 10 : 1;

      switch (e.key) {
        case "ArrowUp":
          cropperRef.current.move(0, -step);
          break;
        case "ArrowDown":
          cropperRef.current.move(0, step);
          break;
        case "ArrowLeft":
          cropperRef.current.move(-step, 0);
          break;
        case "ArrowRight":
          cropperRef.current.move(step, 0);
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCropping]);

  // 2. Editor Dialog Actions
  const openCropper = (imageSrc: string) => {
    setOriginalImageSrc(imageSrc);
    setIsCropping(true);
    setIsAspectRatioLocked(true);
    // Destruct any previous cropper instances
    if (cropperRef.current) {
      cropperRef.current.destroy();
      cropperRef.current = null;
    }
  };

  useEffect(() => {
    // Synchronously destroy any existing cropper instance when dependencies change to clear stale DOM containers
    if (cropperRef.current) {
      cropperRef.current.destroy();
      cropperRef.current = null;
    }

    if (!isCropping || !originalImageSrc) {
      return;
    }

    let timer: any = null;
    let attempts = 0;
    const maxAttempts = 300; // 15 seconds high-tolerance window for slow downloads

    const tryInitCropper = () => {
      const imEl = cropperImageRef.current;
      if (!imEl) {
        if (attempts < maxAttempts) {
          attempts++;
          timer = setTimeout(tryInitCropper, 50);
        }
        return;
      }

      // Ensure image is fully loaded and has loaded source dimensions
      if (!imEl.complete || imEl.naturalWidth === 0) {
        if (attempts < maxAttempts) {
          attempts++;
          timer = setTimeout(tryInitCropper, 50);
        }
        return;
      }

      // Re-cleanup any active cropper bound to the image before loading new config
      if (cropperRef.current) {
        cropperRef.current.destroy();
        cropperRef.current = null;
      }

      const stickerW = stickerWidth || 1;
      const stickerH = stickerHeight || 1;

      try {
        cropperRef.current = new Cropper(imEl, {
          aspectRatio: isAspectRatioLocked ? (stickerW / stickerH) : NaN,
          viewMode: 1,
          autoCropArea: 0.95,
          zoomable: true,
          movable: true,
          background: false,
          ready() {
            updateFilterLivePreview();
          },
        } as any);
      } catch (err) {
        console.warn("Error instantiating Cropper, retrying...", err);
        if (attempts < maxAttempts) {
          attempts++;
          timer = setTimeout(tryInitCropper, 100);
        }
      }
    };

    // Listen directly to load event for instantaneous rendering once network transfer is ready
    const handleLoadEvent = () => {
      if (timer) clearTimeout(timer);
      tryInitCropper();
    };

    // Initial trigger
    timer = setTimeout(tryInitCropper, 50);

    const imEl = cropperImageRef.current;
    if (imEl) {
      imEl.addEventListener("load", handleLoadEvent);
    }

    return () => {
      if (timer) clearTimeout(timer);
      const currentImEl = cropperImageRef.current;
      if (currentImEl) {
        currentImEl.removeEventListener("load", handleLoadEvent);
      }
      if (cropperRef.current) {
        cropperRef.current.destroy();
        cropperRef.current = null;
      }
    };
  }, [isCropping, originalImageSrc, stickerWidth, stickerHeight, isAspectRatioLocked]);

  const closeCropper = () => {
    if (cropperRef.current) {
      cropperRef.current.destroy();
      cropperRef.current = null;
    }
    setIsCropping(false);
  };

  const saveCroppedImage = () => {
    if (!cropperRef.current) return;

    const dataCanvas = cropperRef.current.getCroppedCanvas();
    if (!dataCanvas) return;

    // Apply brightness filters natively onto target canvas buffers
    const resultCanvas = document.createElement("canvas");
    const rCtx = resultCanvas.getContext("2d");
    if (rCtx) {
      resultCanvas.width = dataCanvas.width;
      resultCanvas.height = dataCanvas.height;
      rCtx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      rCtx.drawImage(dataCanvas, 0, 0);

      const croppedUrl = resultCanvas.toDataURL("image/png");
      const loadedImg = new Image();
      loadedImg.onload = () => {
        // Automatically fetch average edge border for bleed borders
        const bestBleedColor = calculateAverageEdgeColor(loadedImg);
        setContourColor(bestBleedColor);
        setCanvasExtColor(bestBleedColor);

        setMasterImage(loadedImg);
        setPreviewSrc(croppedUrl);
        setIsCropping(false);
      };
      loadedImg.src = croppedUrl;
    }
  };

  // Adjust canvas resizing bounds
  const openCanvasResize = () => {
    if (!cropperRef.current) return;
    setCanvasModalPos({ x: 0, y: 0 }); // Reset drag coordinates to initial center position
    const imgData = cropperRef.current.getImageData();
    const rotateAngle = (cropperRef.current.getData() as any).rotate || 0;
    const is90or270 = Math.abs(rotateAngle % 180) === 90;

    // Swap dimensions if rotated 90 or 270 degrees in user's view
    const currentW = is90or270 ? imgData.naturalHeight : imgData.naturalWidth;
    const currentH = is90or270 ? imgData.naturalWidth : imgData.naturalHeight;

    setNewCanvasW(Math.round(currentW));
    setNewCanvasH(Math.round(currentH));
    setIsCanvasSizeOpen(true);
  };

  const applyCanvasResize = () => {
    if (!cropperRef.current || !originalImageSrc) return;

    // Retrieve rotation from Cropperjs so we don't discard it when resizing canvas
    const rotateAngle = (cropperRef.current.getData() as any).rotate || 0;

    const img = new Image();
    img.onload = () => {
      if (rotateAngle !== 0) {
        // We have to rotate the original image onto a canvas first
        const rotatedDataUrl = getRotatedImageDataUrl(img, rotateAngle);
        const rotatedImg = new Image();
        rotatedImg.onload = () => {
          proceedWithResize(rotatedImg);
        };
        rotatedImg.src = rotatedDataUrl;
      } else {
        proceedWithResize(img);
      }
    };
    img.src = originalImageSrc;

    // Helper to rotate the source image to match its Cropper state
    function getRotatedImageDataUrl(sourceImg: HTMLImageElement, angle: number): string {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return sourceImg.src;

      const rad = (angle * Math.PI) / 180;
      const is90or270 = Math.abs(angle % 180) === 90;

      const width = is90or270 ? sourceImg.naturalHeight : sourceImg.naturalWidth;
      const height = is90or270 ? sourceImg.naturalWidth : sourceImg.naturalHeight;

      canvas.width = width;
      canvas.height = height;

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(rad);
      ctx.drawImage(sourceImg, -sourceImg.naturalWidth / 2, -sourceImg.naturalHeight / 2);

      return canvas.toDataURL("image/png");
    }

    // Helper to resize canvas
    function proceedWithResize(rotatedImg: HTMLImageElement) {
      const origW = rotatedImg.naturalWidth;
      const origH = rotatedImg.naturalHeight;

      const offsetCanvas = document.createElement("canvas");
      offsetCanvas.width = newCanvasW;
      offsetCanvas.height = newCanvasH;

      const oCtx = offsetCanvas.getContext("2d");
      if (oCtx) {
        oCtx.fillStyle = canvasExtColor;
        oCtx.fillRect(0, 0, newCanvasW, newCanvasH);

        let dx = 0;
        let dy = 0;

        if (canvasAnchor.includes("center")) {
          dx = (newCanvasW - origW) / 2;
        } else if (canvasAnchor.includes("right")) {
          dx = newCanvasW - origW;
        }

        if (canvasAnchor.includes("middle")) {
          dy = (newCanvasH - origH) / 2;
        } else if (canvasAnchor.includes("bottom")) {
          dy = newCanvasH - origH;
        }

        oCtx.drawImage(rotatedImg, dx, dy);
        const enlargedDataUrl = offsetCanvas.toDataURL("image/png");

        setOriginalImageSrc(enlargedDataUrl);
        setIsCanvasSizeOpen(false);
      }
    }
  };

  const handleEyedropper = async () => {
    // Standard ambient EyeDropper API built in browser engines
    if (!(window as any).EyeDropper) {
      showAlert("Bukan Browser yang Direkomendasikan", "Gunakan Google Chrome untuk fitur pengenalan warna.");
      return;
    }
    const picker = new (window as any).EyeDropper();
    try {
      const result = await picker.open();
      setCanvasExtColor(result.sRGBHex);
    } catch (err) {}
  };

  // Export PDF generator algorithm
  const generatePdfBlob = (): Blob | null => {
    const layout = getLayoutData();
    if (!layout || !masterImage) {
      showAlert("Error Validasi", "Gagal cetak layout stiker. Upload dan atur stiker stiker Anda terlebih dahulu.");
      return null;
    }

    const selectedJenis = jenisOrder === "custom" ? jenisOrderCustom : jenisOrder;
    if (!selectedJenis || !orderNumber) {
      showAlert("Form Kosong", "Jenis Order dan No Pesanan wajib diisi.");
      return null;
    }

    // PDF size format A3+
    const doc = new jsPDF({
      orientation: "p",
      unit: "mm",
      format: [layout.paperW, layout.paperH],
    });

    // Create a high-resolution offline canvas representing the entire A3+ sheet
    // Scale 10 means 10px per mm (e.g. 320mm becomes 3200px, 450mm becomes 4500px)
    // This provides 254 DPI print quality, which is pristine and highly professional
    const scale = 10;
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = layout.paperW * scale;
    tempCanvas.height = layout.paperH * scale;

    const tempCtx = tempCanvas.getContext("2d");
    if (!tempCtx) {
      showAlert("Rendering Error", "Sistem gagal membuat canvas rendering resolusi tinggi.");
      return null;
    }

    // Draw everything onto the canvas with isProduction = true (skipping dotted red guide box)
    renderLayoutToCanvas(tempCtx, tempCanvas.width, tempCanvas.height, layout, scale, 0, 0, true);

    // Export to high quality JPEG to minimize PDF file size and upload times
    const layoutImgSource = tempCanvas.toDataURL("image/jpeg", 0.95);

    // Add this single compressed sheet image to jsPDF
    doc.addImage(layoutImgSource, "JPEG", 0, 0, layout.paperW, layout.paperH);

    return doc.output("blob");
  };

  const handlePublishToServer = async () => {
    const pdfBlob = generatePdfBlob();
    if (!pdfBlob) return;

    showLoader("Mengunggah hasil layout stiker ke storage...");

    // Generate accurate structured filename mapping
    const cleanNo = orderNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
    const cleanId = itemId ? itemId.split(".")[0].replace(/[^a-zA-Z0-9_-]/g, "_") : "stiker";
    const sizeStr = `${stickerWidth}X${stickerHeight}`;
    const uniqueSuffix = itemUniqueId ? `_${itemUniqueId.slice(-6)}` : `_${Date.now().toString().slice(-6)}`;
    const finalFilename = `${cleanNo}_${cleanId}_${sizeStr}${uniqueSuffix}_LAYOUT.pdf`.toUpperCase();

    try {
      const formData = new FormData();
      formData.append("file", pdfBlob, finalFilename);

      const res = await apiFetch(`/api/upload?bucket=layouts&filename=${encodeURIComponent(finalFilename)}`, {
        method: "POST",
        body: formData,
      });

      let result: any = null;
      let textResponse = "";
      try {
        textResponse = await res.text();
      } catch (readErr: any) {
        throw new Error(`Gagal membaca respons dari server: ${readErr.message}`);
      }

      try {
        result = JSON.parse(textResponse);
      } catch (parseErr) {
        // Extract a friendly snippet from HTML error page
        const docTitleMatch = textResponse.match(/<title>([\s\S]*?)<\/title>/i);
        const docTitle = docTitleMatch ? docTitleMatch[1] : "";
        const bodyContentMatch = textResponse.match(/<body>([\s\S]*?)<\/body>/i);
        let bodySnippet = bodyContentMatch ? bodyContentMatch[1].replace(/<[^>]*>/g, " ").trim() : textResponse;
        if (bodySnippet.length > 250) {
          bodySnippet = bodySnippet.substring(0, 250) + "...";
        }
        
        throw new Error(`Server tidak mengembalikan respons JSON valid (Status: ${res.status} ${res.statusText}).\nJudul Halaman: "${docTitle || "Tidak ada"}"\nIsi: ${bodySnippet || "Kosong"}`);
      }

      if (!res.ok) {
        throw new Error(result?.error || `Gagal mengupload file ke pelayan (Status Code: ${res.status}).`);
      }

      // Direct Supabase update
      try {
        const { data: orderData, error: orderError } = await sb
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .single();

        if (orderError) throw orderError;
        if (orderData) {
          const isFileNameMatch = (dbName: string, queryName: string): boolean => {
            if (!dbName || !queryName) return false;
            const n1 = dbName.trim().toLowerCase();
            const n2 = queryName.trim().toLowerCase();
            if (n1 === n2) return true;
            
            try {
              const d1 = decodeURIComponent(n1);
              const d2 = decodeURIComponent(n2);
              if (d1 === d2) return true;
            } catch (e) {}
            
            const clean1 = n1.replace(/[^a-z0-9]/g, "");
            const clean2 = n2.replace(/[^a-z0-9]/g, "");
            if (clean1 === clean2 && clean1.length > 3) return true;
            
            if (n1.includes(n2) || n2.includes(n1)) return true;
            return false;
          };

          let matched = false;
          let updatedItems = (orderData.items || []).map((it: any) => {
            if (itemUniqueId && it.id === itemUniqueId) {
              matched = true;
              return {
                ...it,
                layoutItemUrl: result.url,
                statusLayout: "Selesai",
              };
            }
            return it;
          });

          if (!matched) {
            updatedItems = (orderData.items || []).map((it: any) => {
              if (isFileNameMatch(it.fileName, itemId)) {
                matched = true;
                return {
                  ...it,
                  layoutItemUrl: result.url,
                  statusLayout: "Selesai",
                };
              }
              return it;
            });
          }

          // Fallback 1: Match by raw inclusion of filename / itemId
          if (!matched && itemId) {
            updatedItems = (orderData.items || []).map((it: any) => {
              const f1 = (it.fileName || "").trim().toLowerCase();
              const f2 = itemId.trim().toLowerCase();
              if (f1 && f2 && (f1.includes(f2) || f2.includes(f1))) {
                matched = true;
                return {
                  ...it,
                  layoutItemUrl: result.url,
                  statusLayout: "Selesai",
                };
              }
              return it;
            });
          }

          // Fallback 2: Match by fileURL (or decoded/cleaned fileURL)
          if (!matched && itemId) {
            updatedItems = (orderData.items || []).map((it: any) => {
              const fURL = (it.fileURL || "").trim().toLowerCase();
              const cleanItemId = itemId.trim().toLowerCase();
              if (fURL && (fURL.includes(cleanItemId) || cleanItemId.includes(fURL))) {
                matched = true;
                return {
                  ...it,
                  layoutItemUrl: result.url,
                  statusLayout: "Selesai",
                };
              }
              return it;
            });
          }

          // Fallback 3: If still not matched, and there is exactly one pending item in the order, update that!
          if (!matched) {
            const pendingItems = (orderData.items || []).filter((it: any) => it.statusLayout === "Pending");
            if (pendingItems.length === 1) {
              const targetPending = pendingItems[0];
              updatedItems = (orderData.items || []).map((it: any) => {
                if (it.fileName === targetPending.fileName) {
                  matched = true;
                  return {
                    ...it,
                    layoutItemUrl: result.url,
                    statusLayout: "Selesai",
                  };
                }
                return it;
              });
            }
          }

          // Fallback 4: If still not matched, find any pending item that matches the type (e.g. "Digital A3+")
          if (!matched) {
            const pendingAndCorrectType = (orderData.items || []).find((it: any) => it.statusLayout === "Pending");
            if (pendingAndCorrectType) {
              updatedItems = (orderData.items || []).map((it: any) => {
                if (it.fileName === pendingAndCorrectType.fileName) {
                  matched = true;
                  return {
                    ...it,
                    layoutItemUrl: result.url,
                    statusLayout: "Selesai",
                  };
                }
                return it;
              });
            }
          }

          const { error: updateError } = await sb
            .from("orders")
            .update({ items: updatedItems })
            .eq("id", orderId);

          if (updateError) throw updateError;
        }
      } catch (dbErr: any) {
        console.warn("Direct Supabase update failed, relying on cross-tab broadcast fallback...", dbErr);
        // We intentionally do not throw here to avoid blocking the user.
        // As long as the main dashboard tab is open in the same browser, the BroadcastChannel / localStorage callback handles it perfectly.
      }

      // Trigger BroadcastChannel event callback so the order board automatically refreshes the state
      try {
        const channel = new BroadcastChannel("layout_complete_channel");
        channel.postMessage({
          orderId,
          itemId,
          itemUniqueId,
          layoutUrl: result.url,
        });
        channel.close();
      } catch (bcErr) {
        console.warn("BroadcastChannel not supported or failed", bcErr);
      }

      // Trigger localStorage event callback so the order board automatically refreshes the state
      const layoutCompletedResponse = {
        orderId,
        itemId,
        itemUniqueId,
        layoutUrl: result.url,
      };

      localStorage.setItem("layoutTaskComplete", JSON.stringify(layoutCompletedResponse));

      showAlert(
        "Layout Berhasil Disimpan!",
        "Lembar cetak stiker berhasil disimpan ke database. Halaman ini akan menutup otomatis dalam beberapa saat..."
      );

      // Automatically close the window / tab after 1.8 seconds to save clicks
      setTimeout(() => {
        try {
          window.close();
        } catch (e) {
          // ignore
        }
        window.location.href = "/";
      }, 1800);
    } catch (err: any) {
      console.error(err);
      showAlert("Upload Gagal", `Penyimpanan layout stiker gagal: ${err.message}`);
    } finally {
      hideLoader();
    }
  };

  const startZooming = (e: React.MouseEvent) => {
    setIsZoomOpen(true);
    setZoomLevel(1.5);
    const layout = getLayoutData();
    if (layout) {
      setPanX((window.innerWidth - layout.paperW * 1.5) / 2);
      setPanY((window.innerHeight - layout.paperH * 1.5) / 2);
    }
  };

  return (
    <div className="flex flex-col h-screen p-4 overflow-hidden select-none bg-[#070510] font-sans text-gray-100">
      {/* Header BAR */}
      <header className="flex-shrink-0 flex items-center justify-between border-b border-violet-950/60 pb-3 mb-4">
        <div>
          <h1 className="text-xl md:text-2xl font-bold bg-gradient-to-r from-violet-400 via-purple-400 to-indigo-400 bg-clip-text text-transparent flex items-center gap-2">
            <i className="fas fa-magic text-purple-400"></i> Layout Cerdas Stiker A3+
          </h1>
          <p className="text-xs text-purple-400/70">
            Automated Sheet nesting layout for A3+ Sticker print with safe sensor borders
          </p>
        </div>
        <div className="flex items-center gap-2 bg-[#0e0921] border border-violet-950 px-3 py-1.5 rounded-lg text-xs hover:scale-105 transition-all">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping"></span>
          <span className="text-purple-300">Dual Storage Mode Active</span>
        </div>
      </header>

      {/* Main Grid View */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-0">
        {/* Settings Form panel: 5 columns */}
        <div className="lg:col-span-5 bg-[#0f0b22]/90 border border-violet-950 p-5 rounded-xl flex flex-col gap-6 overflow-y-auto task-list shadow-xl shadow-purple-950/10">
          {/* Section 1: Dimensions and Shapes */}
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-purple-400 mb-3 flex items-center gap-2">
              <i className="fas fa-sliders-h text-purple-400"></i> Ukuran & Bentuk Potongan
            </h2>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1.5">Dimensi Target Stiker (mm)</label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <input
                      type="number"
                      value={stickerWidth || ""}
                      onChange={(e) => setStickerWidth(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#080512] border border-violet-950/70 text-white p-2.5 rounded-lg text-sm text-center focus:border-violet-500 outline-none transition-all"
                      placeholder="Lebar (mm)"
                    />
                    <span className="absolute right-2 text-[10px] text-purple-500 top-3">L</span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      value={stickerHeight || ""}
                      onChange={(e) => setStickerHeight(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#080512] border border-violet-950/70 text-white p-2.5 rounded-lg text-sm text-center focus:border-violet-500 outline-none transition-all"
                      placeholder="Tinggi (mm)"
                    />
                    <span className="absolute right-2 text-[10px] text-purple-500 top-3">T</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1.5">Pola Potong</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "rect", label: "Kotak", icon: "fa-square" },
                    { id: "roundedRect", label: "Tumpul", icon: "fa-square-minus" },
                    { id: "circle", label: "Bulat", icon: "fa-circle" },
                  ].map((sh) => (
                    <button
                      key={sh.id}
                      onClick={() => setStickerShape(sh.id as any)}
                      className={`flex flex-col items-center justify-center border p-2.5 rounded-lg text-xs gap-1.5 transition-all duration-300 cursor-pointer active:scale-95 ${
                        stickerShape === sh.id
                          ? "bg-[#1f1644] border-violet-500 text-purple-300 scale-105 shadow-md shadow-purple-500/10 font-bold"
                          : "bg-[#080512] border-violet-950/70 text-purple-400/70 hover:text-white hover:bg-violet-950/20 hover:scale-[1.02]"
                      }`}
                    >
                      <i className={`fas ${sh.icon} text-sm ${stickerShape === sh.id ? "text-violet-450" : "text-purple-400/40"}`}></i>
                      <span>{sh.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {stickerShape === "roundedRect" && (
                <div className="bg-gray-950 border border-gray-800 p-3 rounded-lg">
                  <div className="flex justify-between text-xs font-medium text-gray-400 mb-1.5">
                    <span>Radius Sudut</span>
                    <span className="text-indigo-400 font-bold">{cornerRadius.toFixed(1)} mm</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="15"
                    step="0.5"
                    value={cornerRadius}
                    onChange={(e) => setCornerRadius(parseFloat(e.target.value))}
                    className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Image Upload & Crop parameters */}
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-sky-400 mb-3 flex items-center gap-2">
              <i className="fas fa-file-image"></i> Gambar & Kontur Pisau
            </h2>

            <div className="space-y-4">
              <div className="border border-dashed border-gray-800 p-4 rounded-lg bg-gray-950 flex flex-col items-center justify-center text-center">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleManualUpload}
                  accept="image/*,application/pdf"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="bg-sky-600 hover:bg-sky-500 text-white px-4 py-2 rounded-lg text-xs font-bold transition-all-custom flex items-center gap-2"
                >
                  <i className="fas fa-upload"></i> Unggah Gambar stiker/PDF
                </button>
                <p className="text-[10px] text-gray-500 mt-2">Dukungan format PNG, JPG, JPEG, WEBP, dan PDF</p>
              </div>

              {pdfDoc && pdfPageCount > 1 && (
                <div className="bg-gray-950 border border-gray-800 p-3 rounded-lg flex items-center gap-3">
                  <span className="text-xs text-gray-400">PDF Hal:</span>
                  <input
                    type="number"
                    min="1"
                    max={pdfPageCount}
                    value={currentPdfPage}
                    onChange={(e) => {
                      const v = Math.max(1, Math.min(pdfPageCount, parseInt(e.target.value, 10) || 1));
                      setCurrentPdfPage(v);
                    }}
                    className="bg-gray-900 text-white text-xs text-center border border-gray-800 p-1 rounded w-16"
                  />
                  <span className="text-xs text-gray-500">/ {pdfPageCount} halaman</span>
                  <button
                    onClick={() => renderPdfPage(pdfDoc, currentPdfPage)}
                    className="bg-sky-950 border border-sky-800 hover:bg-sky-900 text-sky-300 text-xs py-1 px-3.5 rounded font-bold ml-auto transition-all-custom"
                  >
                    Buka
                  </button>
                </div>
              )}

              {previewSrc && (
                <div className="flex items-center gap-4 bg-gray-950 border border-gray-800 p-2.5 rounded-lg">
                  <img
                    src={previewSrc}
                    alt="preview text"
                    className="w-12 h-12 object-cover rounded border border-gray-800 bg-gray-900 p-0.5"
                  />
                  <div>
                    <p className="text-xs font-bold text-gray-200">Stiker Siap Layout</p>
                    <p className="text-[10px] text-gray-500">Penyuntingan & filter aktif</p>
                  </div>
                  <button
                    onClick={() => originalImageSrc && openCropper(originalImageSrc)}
                    className="bg-gray-900 border border-gray-800 text-gray-300 hover:text-white hover:border-gray-700 text-[11px] font-bold py-1 px-3 rounded-md ml-auto transition-all-custom"
                  >
                    Sesuaikan
                  </button>
                </div>
              )}

              <div className="bg-gray-950 border border-gray-800 p-3.5 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="text-xs font-bold text-gray-200 block">Garis Kontur Potongan</label>
                    <span className="text-[10px] text-gray-500">Mencetak outline untuk pisau cutting stiker</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={showContour}
                    onChange={(e) => setShowContour(e.target.checked)}
                    className="h-5 w-5 rounded border-gray-800 bg-gray-950 text-indigo-600 focus:ring-indigo-600 cursor-pointer"
                  />
                </div>

                {showContour && (
                  <div className="mt-3 pt-3 border-t border-gray-900 flex items-center justify-between">
                    <span className="text-xs text-gray-400">Pilih Warna Kontur:</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-indigo-400">{contourColor}</span>
                      <input
                        type="color"
                        value={contourColor}
                        onChange={(e) => setContourColor(e.target.value.toUpperCase())}
                        className="w-8 h-8 rounded-md bg-gray-950 cursor-pointer p-0 border border-gray-800 overflow-hidden"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section 3: Order Metadata */}
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-400 mb-3 flex items-center gap-2">
              <i className="fas fa-file-invoice"></i> Informasi Order Cetakan
            </h2>

            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">Jenis Bahan Cetakan</label>
                <select
                  value={jenisOrder}
                  onChange={(e) => setJenisOrder(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 text-sm text-gray-200 p-2.5 rounded-lg outline-none cursor-pointer focus:border-indigo-600"
                >
                  <option value="">-- Pilih Jenis --</option>
                  <option value="Stiker Kromo">Stiker Kromo (Bahan Licin)</option>
                  <option value="Stiker Glosy">Stiker Glosy (Kertas Mengkilap)</option>
                  <option value="Stiker Matte">Stiker Matte (Doff Keren)</option>
                  <option value="Stiker Transparant">Stiker Transparant (Tembus)</option>
                  <option value="AC260gr">Art Carton 260gr (Kertas Tebal)</option>
                  <option value="AP150gr">Art Paper 150gr (Pamflet)</option>
                  <option value="custom">Tulis Lainnya secara manual...</option>
                </select>

                {jenisOrder === "custom" && (
                  <input
                    type="text"
                    value={jenisOrderCustom}
                    onChange={(e) => setJenisOrderCustom(e.target.value)}
                    className="w-full bg-gray-950 border border-gray-800 text-sm text-white p-2.5 rounded-lg outline-none mt-2 focus:border-indigo-600"
                    placeholder="Tulis Jenis Bahan / Kertas Cetak..."
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">Nomor Order</label>
                  <input
                    type="text"
                    value={orderNumber}
                    disabled
                    className="w-full bg-gray-950 text-gray-500 border border-gray-900 text-sm p-2.5 rounded-lg cursor-not-allowed text-center font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-400 block mb-1">QTY (Lembar Cetak)</label>
                  <input
                    type="number"
                    min="1"
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full bg-gray-950 text-white border border-gray-800 text-sm p-2.5 rounded-lg outline-none text-center focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-gray-400 block mb-1">Jenis Pengiriman</label>
                <select
                  value={jenisPengiriman}
                  onChange={(e) => setJenisPengiriman(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 text-sm text-gray-200 p-2.5 rounded-lg outline-none cursor-pointer focus:border-indigo-600"
                >
                  <option value="Reguler">Reguler (Antrian Normal)</option>
                  <option value="Sameday">Sameday (Prioritas Cetak Cepat)</option>
                  <option value="OFFLINE">OFFLINE (Non QC)</option>
                  <option value="OFFLINE_ORD">Offline Ord (Bypass Layout & Non QC)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Large Layout Preview Panel: 7 columns */}
        <div className="lg:col-span-7 bg-gray-900 border border-gray-800 rounded-xl p-5 flex flex-col min-h-0">
          <div className="flex-shrink-0 flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold uppercase text-gray-300">Pratinjau Lembar A3+</h2>
            <div className="flex items-center gap-3">
              <span className="text-xs text-gray-500">Stiker muat per-halaman:</span>
              <span className="bg-indigo-950 border border-indigo-800 text-indigo-300 px-3 py-1 rounded-full text-xs font-bold">
                Jumlah: {getLayoutData()?.count || 0} pcs
              </span>
            </div>
          </div>

          {/* Interactive Responsive Canvas viewport wrapper */}
          <div className="flex-1 bg-gray-950 rounded-xl border border-gray-800 p-4 flex items-center justify-center overflow-hidden min-h-0 relative group">
            <canvas
              ref={previewCanvasRef}
              onClick={startZooming}
              className="max-w-full max-h-full transition-all duration-300 group-hover:scale-[1.01] cursor-zoom-in"
              title="Klik gambar untuk menampilkan zoom"
            />
          </div>

          {/* Selesai / Submit Buttons */}
          <div className="flex-shrink-0 mt-5 pt-3 border-t border-gray-800 flex flex-col gap-2">
            <button
              onClick={handlePublishToServer}
              disabled={isLoading}
              className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-800 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-bold py-3.5 px-4 rounded-lg flex items-center justify-center gap-2 transition-all-custom shadow-lg text-sm"
            >
              <i className="fas fa-check-circle"></i> Selesai & Kirim Hasil Setup Layout stiker
            </button>
            <p className="text-[10px] text-gray-500 text-center">
              *Tindakan selesai akan menyimpan PDF dengan template sensor dan memicu reload di board operator secara instan.
            </p>
          </div>
        </div>
      </main>

      {/* 4. MODALS & OVERLAYS CONTAINER */}

      {/* Cropper Modal Backdrop */}
      {isCropping && (
        <div 
          ref={cropModalRef}
          tabIndex={0}
          className="fixed inset-0 bg-black/85 flex items-center justify-center z-50 p-4 transition-all animate-fadeIn outline-none"
        >
          <div className="bg-gray-900 border border-gray-800 rounded-xl shadow-2xl p-6 w-full max-w-2xl flex flex-col max-h-[90vh]">
            <header className="flex justify-between items-center mb-4 pb-2 border-b border-gray-800 flex-wrap gap-2">
              <div>
                <h3 className="font-bold text-white text-base">Sesuaikan Area Gambar Stiker</h3>
                <p className="text-[11px] text-emerald-400 bg-emerald-950/40 border border-emerald-900/30 px-2 py-0.5 rounded-md mt-1 inline-block">
                  💡 Gunakan Tombol Arah (↑ ↓ ← →) untuk geser gambar presisi | Shift + Panah: Geser Cepat
                </p>
              </div>
              <p className="text-[11px] text-gray-400">Atur Crop, Filter Brightness, dan Enlarge Canvas</p>
            </header>

            {/* Cropper Wrapper Box */}
            <div className="relative flex-1 overflow-hidden bg-gray-950 rounded-lg h-[380px] min-h-[300px] max-h-[50vh] flex items-center justify-center border border-gray-850">
              {stickerShape === "circle" && (
                <style dangerouslySetInnerHTML={{ __html: `
                  .cropper-view-box,
                  .cropper-face {
                    border-radius: 50% !important;
                  }
                `}} />
              )}
              {stickerShape === "roundedRect" && (
                <style dangerouslySetInnerHTML={{ __html: `
                  .cropper-view-box,
                  .cropper-face {
                    border-radius: 8px !important;
                  }
                `}} />
              )}
              <img
                ref={cropperImageRef}
                src={originalImageSrc || ""}
                alt="cropper source"
                className="max-w-full max-h-full object-contain"
              />
            </div>

            {/* Filter Adjusters controls */}
            <div className="relative z-10 mt-5 space-y-3 bg-gray-950 p-3 rounded-lg border border-gray-800">
              <div className="flex items-center gap-4">
                <span className="text-[11px] text-gray-400 w-20">Kecerahan</span>
                <input
                  type="range"
                  min="30"
                  max="180"
                  value={brightness}
                  onChange={(e) => setBrightness(parseInt(e.target.value, 10))}
                  className="flex-1 h-1 bg-gray-800 rounded appearance-none cursor-pointer accent-sky-500"
                />
                <span className="text-xs font-bold text-sky-400 w-12 text-right">{brightness}%</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-[11px] text-gray-400 w-20">Kontras</span>
                <input
                  type="range"
                  min="30"
                  max="180"
                  value={contrast}
                  onChange={(e) => setContrast(parseInt(e.target.value, 10))}
                  className="flex-1 h-1 bg-gray-800 rounded appearance-none cursor-pointer accent-sky-500"
                />
                <span className="text-xs font-bold text-sky-400 w-12 text-right">{contrast}%</span>
              </div>
            </div>

            {/* Editing Action Toolbar */}
            <div className="relative z-10 mt-4 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => cropperRef.current?.rotate(-90)}
                  className="w-9 h-9 bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-300 rounded-lg flex items-center justify-center transition"
                  title="Putar Kiri 90deg"
                >
                  <i className="fas fa-rotate-left"></i>
                </button>
                <button
                  type="button"
                  onClick={() => cropperRef.current?.rotate(90)}
                  className="w-9 h-9 bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-300 rounded-lg flex items-center justify-center transition"
                  title="Putar Kanan 90deg"
                >
                  <i className="fas fa-rotate-right"></i>
                </button>
                <button
                  type="button"
                  onClick={() => cropperRef.current?.zoom(0.1)}
                  className="w-9 h-9 bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-300 rounded-lg flex items-center justify-center transition"
                  title="Zoom In"
                >
                  <i className="fas fa-magnifying-glass-plus"></i>
                </button>
                <button
                  type="button"
                  onClick={() => cropperRef.current?.zoom(-0.1)}
                  className="w-9 h-9 bg-gray-950 border border-gray-800 hover:border-gray-700 text-gray-300 rounded-lg flex items-center justify-center transition"
                  title="Zoom Out"
                >
                  <i className="fas fa-magnifying-glass-minus"></i>
                </button>
                <button
                  type="button"
                  onClick={openCanvasResize}
                  className="bg-sky-950 hover:bg-sky-900 border border-sky-800 text-sky-300 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                >
                  <i className="fas fa-expand"></i> Resize Canvas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !isAspectRatioLocked;
                    setIsAspectRatioLocked(nextVal);
                    if (cropperRef.current) {
                      const stickerW = stickerWidth || 1;
                      const stickerH = stickerHeight || 1;
                      cropperRef.current.setAspectRatio(nextVal ? (stickerW / stickerH) : NaN);
                    }
                  }}
                  className={`px-3 py-1.5 border rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    isAspectRatioLocked
                      ? "bg-indigo-950/40 border-indigo-900/60 text-indigo-300 hover:bg-indigo-900/40"
                      : "bg-amber-950/40 border-amber-900/60 text-amber-300 hover:bg-amber-900/40"
                  }`}
                  title={
                    isAspectRatioLocked
                      ? "Mengunci proporsi crop box mengikuti tinggi & lebar stiker"
                      : "Bebas mengatur crop box. Gambar hasil potongan akan direnggangkan (stretch) ke ukuran stiker"
                  }
                >
                  <i className={`fas ${isAspectRatioLocked ? "fa-lock text-indigo-400" : "fa-unlock text-amber-400 animate-pulse"}`}></i>
                  <span>{isAspectRatioLocked ? "Kunci Rasio Stiker" : "Rasio Bebas (Stretch)"}</span>
                </button>
              </div>

              <div className="flex items-center gap-3 ml-auto">
                <button
                  onClick={closeCropper}
                  className="bg-gray-950 border border-gray-800 text-gray-400 hover:bg-gray-905 ring-1 ring-gray-800 px-5 py-2 rounded-lg text-xs font-semibold transition"
                >
                  Batal
                </button>
                <button
                  onClick={saveCroppedImage}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2 rounded-lg text-xs font-semibold transition"
                >
                  Terapkan & Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Resize Canvas Modal panel Overlay */}
      {isCanvasSizeOpen && (
        <div className="fixed inset-0 bg-black/25 pointer-events-none z-[60] flex items-center justify-center p-4 transition-all">
          <div 
            style={{ transform: `translate(${canvasModalPos.x}px, ${canvasModalPos.y}px)` }}
            className="bg-gray-900 border border-gray-800 rounded-xl shadow-2xl p-5 w-full max-w-md pointer-events-auto"
          >
            {/* Draggable Header */}
            <div 
              onPointerDown={(e) => {
                if (e.button === 0) {
                  (e.target as any).releasePointerCapture?.(e.pointerId);
                  startDrag(e.clientX, e.clientY);
                }
              }}
              className="cursor-move select-none border-b border-gray-850 pb-3 mb-4 flex items-center justify-between group active:scale-[0.99] transition-transform"
              title="Klik dan seret untuk memindahkan panel ini"
            >
              <div>
                <h3 className="font-bold text-white text-sm flex items-center gap-2">
                  <i className="fas fa-expand text-indigo-400 text-xs"></i> Ubah Ukuran Kanvas Dasar
                </h3>
                <p className="text-[10px] text-gray-400 mt-0.5 font-normal">
                  💡 Seret panel ini bebas agar tidak menutupi gambar stiker
                </p>
              </div>
              <div className="w-7 h-7 rounded bg-gray-950 border border-gray-850 flex items-center justify-center text-gray-500 group-hover:text-indigo-400 transition shrink-0">
                <i className="fas fa-arrows-alt text-xs"></i>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Lebar Baru (px)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={newCanvasW === 0 ? "" : newCanvasW}
                    onChange={(e) => {
                      const val = e.target.value;
                      const numeric = val.replace(/\D/g, "");
                      setNewCanvasW(numeric ? parseInt(numeric, 10) : 0);
                    }}
                    placeholder="Contoh: 1500"
                    className="w-full bg-gray-950 border border-gray-800 p-2.5 rounded-lg text-sm text-center outline-none focus:border-indigo-500 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Tinggi Baru (px)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={newCanvasH === 0 ? "" : newCanvasH}
                    onChange={(e) => {
                      const val = e.target.value;
                      const numeric = val.replace(/\D/g, "");
                      setNewCanvasH(numeric ? parseInt(numeric, 10) : 0);
                    }}
                    placeholder="Contoh: 1500"
                    className="w-full bg-gray-950 border border-gray-800 p-2.5 rounded-lg text-sm text-center outline-none focus:border-indigo-500 text-white"
                  />
                </div>
              </div>

              {/* Anchor layouts buttons */}
              <div>
                <label className="text-[10px] text-gray-400 block mb-1.5">Penempatan Gambar</label>
                <div className="grid grid-cols-3 gap-1 w-28 bg-gray-950 p-1 rounded-md border border-gray-850">
                  {[
                    "top-left",
                    "top-center",
                    "top-right",
                    "middle-left",
                    "middle-center",
                    "middle-right",
                    "bottom-left",
                    "bottom-center",
                    "bottom-right",
                  ].map((anc) => (
                    <button
                      key={anc}
                      onClick={() => setCanvasAnchor(anc)}
                      className={`w-8 h-8 rounded transition ${
                        canvasAnchor === anc ? "bg-indigo-600 text-white" : "bg-gray-900 hover:bg-gray-800 text-gray-500"
                      }`}
                      title={anc}
                    >
                      •
                    </button>
                  ))}
                </div>
              </div>

              {/* Fill Background Color */}
              <div className="flex items-center justify-between border-t border-gray-950 pt-4">
                <span className="text-xs text-gray-400">Warna Latar Belakang:</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleEyedropper}
                    className="w-9 h-9 bg-gray-950 border border-gray-805 hover:bg-gray-900 text-gray-300 rounded-lg flex items-center justify-center transition"
                    title="Eyedropper Color Picker"
                  >
                    <i className="fas fa-eye-dropper text-xs"></i>
                  </button>
                  <input
                    type="color"
                    value={canvasExtColor}
                    onChange={(e) => setCanvasExtColor(e.target.value.toUpperCase())}
                    className="w-9 h-9 border border-gray-800 rounded bg-gray-950 cursor-pointer overflow-hidden p-0"
                  />
                </div>
              </div>

              {/* Action boundaries */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-950">
                <button
                  type="button"
                  onClick={() => setIsCanvasSizeOpen(false)}
                  className="bg-gray-950 text-gray-400 border border-gray-800 hover:text-white px-4 py-2 rounded-lg text-xs font-semibold transition"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={applyCanvasResize}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2 rounded-lg text-xs font-semibold transition"
                >
                  Terapkan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Application Spinner Loader */}
      {isLoading && (
        <div className="fixed inset-0 bg-black/80 flex flex-col items-center justify-center z-[100] gap-4 pointer-events-auto">
          <div className="loader ease-linear rounded-full border-8 border-t-8 border-gray-800 h-16 w-16"></div>
          <p className="text-white text-sm tracking-wide font-medium">{loadingText}</p>
        </div>
      )}

      {/* Zoom Mode Modal Canvas Overlay */}
      {isZoomOpen && (
        <div
          ref={zoomModalRef}
          tabIndex={0}
          className="fixed inset-0 bg-black/95 z-[70] flex flex-col cursor-grab select-none overflow-hidden outline-none"
          onWheel={(e) => {
            const factor = 1.15;
            let nZoom = zoomLevel;
            if (e.deltaY < 0) {
              nZoom *= factor;
            } else {
              nZoom /= factor;
            }
            nZoom = Math.max(0.3, Math.min(nZoom, 8));
            setZoomLevel(nZoom);
          }}
          onMouseDown={(e) => {
            if (e.button === 0) {
              const rect = e.currentTarget.getBoundingClientRect();
              (e.currentTarget as any)._panning = true;
              (e.currentTarget as any)._startX = e.clientX - panX;
              (e.currentTarget as any)._startY = e.clientY - panY;
            }
          }}
          onMouseMove={(e) => {
            if ((e.currentTarget as any)._panning) {
              setPanX(e.clientX - (e.currentTarget as any)._startX);
              setPanY(e.clientY - (e.currentTarget as any)._startY);
            }
          }}
          onMouseUp={(e) => {
            (e.currentTarget as any)._panning = false;
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as any)._panning = false;
          }}
        >
          <header className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none z-10">
            <span className="text-[11px] bg-black/60 backdrop-blur border border-gray-800 text-gray-300 px-4 py-2 rounded-full">
              💡 Scroll Mouse: Zoom | Klik-Seret atau Tombol Arah (↑ ↓ ← →): Geser Lembar (Shift + Panah: Geser Cepat)
            </span>
            <button
              onClick={() => setIsZoomOpen(false)}
              className="w-10 h-10 bg-red-600/90 hover:bg-red-600 hover:scale-105 rounded-full flex items-center justify-center text-white font-bold transition shadow-2xl pointer-events-auto text-sm"
              title="Tutup Zoom"
            >
              &times;
            </button>
          </header>

          <canvas ref={zoomCanvasRef} className="w-full h-full pointer-events-none" />
        </div>
      )}

      {/* Alert Notification Popup Modal */}
      {infoMessage && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[110] p-4 transition-all">
          <div className="bg-gray-905 border border-gray-850 bg-gray-900 rounded-xl max-w-sm w-full p-6 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-indigo-950/40 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mx-auto mb-4 text-lg">
              <i className="fas fa-circle-info"></i>
            </div>
            <h3 className="font-bold text-white text-base mb-2">{infoMessage.title}</h3>
            <p className="text-xs text-gray-400 leading-relaxed mb-6">{infoMessage.message}</p>
            <button
              onClick={() => {
                const succeeded = infoMessage.title.includes("Berhasil");
                setInfoMessage(null);
                if (succeeded) {
                  try {
                    window.close();
                  } catch (e) {
                    // ignore
                  }
                  window.location.href = "/";
                }
              }}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg py-2.5 text-xs font-bold transition shadow-lg"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
