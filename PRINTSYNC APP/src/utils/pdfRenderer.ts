let pdfjsPromise: Promise<any> | null = null;
const thumbnailCache: Record<string, string> = {};

// Serial rendering queue to prevent heavy concurrent CPU/Canvas rendering
let pdfQueue: Promise<any> = Promise.resolve();

/**
 * Dynamically loads pdf.js from CDN to avoid huge bundle sizes and Vite worker resolution issues.
 */
export const loadPdfJs = (): Promise<any> => {
  if (pdfjsPromise) return pdfjsPromise;

  pdfjsPromise = new Promise((resolve, reject) => {
    if ((window as any).pdfjsLib) {
      resolve((window as any).pdfjsLib);
      return;
    }

    // Add the style/worker or script tags
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.min.js";
    script.onload = () => {
      const pdfjsLib = (window as any).pdfjsLib;
      if (pdfjsLib) {
        // Set worker src
        pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js";
        resolve(pdfjsLib);
      } else {
        reject(new Error("pdfjsLib not found on window after script load"));
      }
    };
    script.onerror = () => {
      pdfjsPromise = null; // Allow retry
      reject(new Error("Failed to load PDF.js from Cloudflare CDN"));
    };
    document.head.appendChild(script);
  });

  return pdfjsPromise;
};

/**
 * Renders the first page of a browser File object (PDF) into a JPEG data URL.
 */
export const renderPdfFileToDataUrl = async (file: File): Promise<string> => {
  const cacheKey = `file_${file.name}_${file.size}_${file.lastModified}`;
  if (thumbnailCache[cacheKey]) {
    return thumbnailCache[cacheKey];
  }

  const execution = new Promise<string>((resolve) => {
    pdfQueue = pdfQueue.then(async () => {
      try {
        const pdfjsLib = await loadPdfJs();
        const arrayBuffer = await file.arrayBuffer();
        
        const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const pdf = await loadingTask.promise;
        
        if (pdf.numPages === 0) {
          throw new Error("PDF has no pages");
        }

        const page = await pdf.getPage(1);
        
        // Check page orientation and adjust scale to form a clean thumbnail
        const unscaledViewport = page.getViewport({ scale: 1.0 });
        const targetDimension = 240; // max size for visual crispness
        const scale = targetDimension / Math.max(unscaledViewport.width, unscaledViewport.height);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Unable to create canvas 2D context");
        }

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        // Fill white background before rendering to ensure transparent PDFs have white background
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        const renderTask = page.render({
          canvasContext: context,
          viewport: viewport,
        });
        
        await renderTask.promise;
        
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        thumbnailCache[cacheKey] = dataUrl;
        resolve(dataUrl);
      } catch (error) {
        console.error("Failed page render for local PDF file:", error);
        resolve("");
      }
    });
  });

  return execution;
};

/**
 * Renders a remote PDF URL (from Supabase/R2) into a JPEG data URL fully on client side.
 */
export const renderPdfUrlToDataUrl = async (url: string): Promise<string> => {
  if (thumbnailCache[url]) {
    return thumbnailCache[url];
  }

  const execution = new Promise<string>((resolve) => {
    pdfQueue = pdfQueue.then(async () => {
      try {
        const pdfjsLib = await loadPdfJs();
        
        const loadingTask = pdfjsLib.getDocument({ url });
        const pdf = await loadingTask.promise;
        
        if (pdf.numPages === 0) {
          throw new Error("Remote PDF has 0 pages");
        }

        const page = await pdf.getPage(1);
        const unscaledViewport = page.getViewport({ scale: 1.0 });
        const targetDimension = 240;
        const scale = targetDimension / Math.max(unscaledViewport.width, unscaledViewport.height);
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Unable to create canvas 2D context");
        }

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        // Fill white background
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        const renderTask = page.render({
          canvasContext: context,
          viewport: viewport,
        });

        await renderTask.promise;

        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        thumbnailCache[url] = dataUrl;
        resolve(dataUrl);
      } catch (error) {
        console.error(`Failed live render for remote PDF URL: ${url}`, error);
        resolve("");
      }
    });
  });

  return execution;
};
