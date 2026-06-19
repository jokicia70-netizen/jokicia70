import express, { Request, Response } from "express";
import path from "path";
import fs from "fs";
import cors from "cors";
import { createServer as createViteServer } from "vite";
import multer from "multer";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";

// Ensure environment variables are loaded
import dotenv from "dotenv";
dotenv.config();

const app = express();
const PORT = 3000;

// Enable CORS for desktop/remote access
app.use(cors({ origin: true, credentials: true }));

// Use multer Memory Storage to preserve buffers
const upload = multer({ storage: multer.memoryStorage() });

// Check Cloudflare R2 configurations from file or env variables
const CONFIG_FILE = path.join(process.cwd(), "r2-config.json");

function getR2Settings() {
  let accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID || "";
  let accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID || "";
  let secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY || "";
  let bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || "percetakan-storage";

  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const saved = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
      if (saved.accountId) accountId = saved.accountId;
      if (saved.accessKeyId) accessKeyId = saved.accessKeyId;
      if (saved.secretAccessKey) secretAccessKey = saved.secretAccessKey;
      if (saved.bucketName) bucketName = saved.bucketName;
    } catch (err) {
      console.error("Error reading r2-config.json:", err);
    }
  }

  const isConfigured = !!(accountId && accessKeyId && secretAccessKey);
  
  let client: S3Client | null = null;
  if (isConfigured) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: accessKeyId || "",
        secretAccessKey: secretAccessKey || "",
      },
    });
  }

  return { isConfigured, s3Client: client, r2BucketName: bucketName, accountId, accessKeyId, secretAccessKey };
}

// Helpers for fallback local folder structure
const LOCAL_UPLOAD_DIR = path.join(process.cwd(), "uploads");
const buckets = ["designs", "layouts", "cutting-files"];
buckets.forEach((b) => {
  const dir = path.join(LOCAL_UPLOAD_DIR, b);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// Parsers
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// SERVER API ENDPOINTS

// 1. Healthcheck
app.get("/api/health", (_req: Request, res: Response) => {
  const { isConfigured } = getR2Settings();
  res.json({
    status: "ok",
    r2Configured: isConfigured,
    localUploadDir: LOCAL_UPLOAD_DIR,
  });
});

// 1b. Get R2 Config status
app.get("/api/settings/r2", (req: Request, res: Response) => {
  const config = getR2Settings();
  res.json({
    isConfigured: config.isConfigured,
    accountId: config.accountId,
    accessKeyId: config.accessKeyId,
    bucketName: config.r2BucketName,
    hasSecretKey: !!config.secretAccessKey,
  });
});

// 1c. Helper to clean R2 Account ID if user pastes full URL
function cleanR2AccountId(id: string): string {
  if (!id) return "";
  let clean = id.trim();
  // Remove protocol
  clean = clean.replace(/^(https?:\/\/)?/, "");
  // Remove domain parts
  if (clean.includes(".r2.cloudflarestorage.com")) {
    clean = clean.split(".r2.cloudflarestorage.com")[0];
  }
  // Remove trailing slashes
  clean = clean.replace(/\/+$/, "");
  return clean;
}

// 1c. Save R2 Config
app.post("/api/settings/r2", (req: Request, res: Response) => {
  try {
    const { accountId, accessKeyId, secretAccessKey, bucketName } = req.body;
    
    const cleanedAccountId = cleanR2AccountId(accountId);
    const config = getR2Settings();
    
    let finalSecretKey = secretAccessKey ? secretAccessKey.trim() : "";
    const isPlaceholder = finalSecretKey === "********" || /^\.+$/.test(finalSecretKey);
    if ((isPlaceholder || !finalSecretKey) && config.secretAccessKey) {
      finalSecretKey = config.secretAccessKey;
    }

    // Save to r2-config.json
    fs.writeFileSync(
      CONFIG_FILE,
      JSON.stringify({
        accountId: cleanedAccountId,
        accessKeyId: accessKeyId ? accessKeyId.trim() : "",
        secretAccessKey: finalSecretKey,
        bucketName: bucketName ? bucketName.trim() : "",
      }, null, 2)
    );
    console.log("💾 Saved external R2 configs to r2-config.json");
    res.json({ success: true, message: "Konfigurasi R2 berhasil disimpan." });
  } catch (err: any) {
    console.error("Save config error:", err);
    res.status(500).json({ error: err.message || "Gagal menyimpan konfigurasi R2." });
  }
});

// 1d. Test R2 Connection Route
app.post("/api/settings/test-r2", async (req: Request, res: Response) => {
  try {
    const { accountId, accessKeyId, secretAccessKey, bucketName } = req.body;
    
    const cleanedAccountId = cleanR2AccountId(accountId);
    const config = getR2Settings();
    
    let finalSecret = secretAccessKey ? secretAccessKey.trim() : "";
    const isPlaceholder = finalSecret === "********" || /^\.+$/.test(finalSecret);
    if ((isPlaceholder || !finalSecret) && config.secretAccessKey) {
      finalSecret = config.secretAccessKey;
    }

    if (!cleanedAccountId || !accessKeyId || !finalSecret || !bucketName) {
      res.status(400).json({ success: false, error: "Semua kolom R2 harus diisi lengkap untuk melakukan pengujian." });
      return;
    }


    console.log(`🔍 Menguji koneksi Cloudflare R2 ke Bucket: ${bucketName}...`);
    
    const testClient = new S3Client({
      region: "auto",
      endpoint: `https://${cleanedAccountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: accessKeyId.trim(),
        secretAccessKey: finalSecret.trim(),
      },
    });

    // Test bucket access by listing objects (Max 1)
    const command = new ListObjectsV2Command({
      Bucket: bucketName.trim(),
      MaxKeys: 1,
    });

    await testClient.send(command);

    console.log(`✅ Koneksi R2 ke: ${bucketName} berhasil!`);
    res.json({ success: true, message: "Koneksi Cloudflare R2 Berhasil! Bucket dapat diakses dengan kunci ini." });
  } catch (err: any) {
    console.error("Test R2 error:", err);
    let errorMessage = err.message || "Gagal menghubungkan ke Cloudflare R2.";
    if (err.name === "InvalidAccessKeyId") {
      errorMessage = "Access Key ID tidak valid atau salah.";
    } else if (err.name === "SignatureDoesNotMatch") {
      errorMessage = "Secret Access Key tidak cocok. Pastikan key disalin dengan benar.";
    } else if (err.name === "NoSuchBucket") {
      errorMessage = `Bucket dengan nama "${req.body.bucketName}" tidak ditemukan di akun Cloudflare Anda.`;
    } else if (err.code === "ENOTFOUND" || err.message?.includes("ENOTFOUND")) {
      errorMessage = "Account ID salah atau format domain R2 tidak valid (Internet name resolution failed).";
    }
    res.status(500).json({ success: false, error: errorMessage, details: err.name });
  }
});


// 2. File Upload API with support for different buckets
app.post("/api/upload", upload.single("file"), async (req: Request, res: Response) => {
  try {
    const file = req.file;
    const bucket = req.query.bucket as string || "designs"; // defaults to 'designs'
    const customFilename = req.query.filename as string;

    if (!file) {
      res.status(400).json({ error: "No file uploaded." });
      return;
    }

    if (!buckets.includes(bucket)) {
      res.status(400).json({ error: `Invalid bucket type. Must be one of: ${buckets.join(", ")}` });
      return;
    }

    // Determine filename
    const filename = customFilename || file.originalname;
    const objectKey = `${bucket}/${filename}`;

    const config = getR2Settings();

    if (config.isConfigured && config.s3Client) {
      // S3 / R2 Upload Action
      const uploadCommand = new PutObjectCommand({
        Bucket: config.r2BucketName,
        Key: objectKey,
        Body: file.buffer,
        ContentType: file.mimetype,
      });

      await config.s3Client.send(uploadCommand);
      console.log(`Uploaded to R2: ${objectKey}`);
    } else {
      // Local fallback writing
      const localFilePath = path.join(LOCAL_UPLOAD_DIR, bucket, filename);
      fs.writeFileSync(localFilePath, file.buffer);
      console.log(`Saved locally (fallback): ${localFilePath}`);
    }

    // Return reference URL. This endpoint maps directly to our serve proxy endpoint
    const fileUrl = `/api/files/${bucket}/${encodeURIComponent(filename)}`;
    res.json({
      success: true,
      url: fileUrl,
      filename: filename,
      bucket: bucket
    });

  } catch (err: any) {
    console.error("Upload Error:", err);
    res.status(500).json({ error: err.message || "Failed to upload file." });
  }
});

// 3. Serve proxy download endpoint (prevents CORS, handles local & R2 storage transparently)
app.get("/api/files/:bucket/:filename", async (req: Request, res: Response) => {
  try {
    const { bucket, filename } = req.params;
    const decodedFilename = decodeURIComponent(filename);
    const objectKey = `${bucket}/${decodedFilename}`;

    if (!buckets.includes(bucket)) {
      res.status(400).send("Invalid bucket.");
      return;
    }

    const config = getR2Settings();

    if (config.isConfigured && config.s3Client) {
      // Fetch file from Cloudflare R2
      try {
        const getCommand = new GetObjectCommand({
          Bucket: config.r2BucketName,
          Key: objectKey,
        });

        const r2Response = await config.s3Client.send(getCommand);
        
        if (r2Response.ContentType) {
          res.setHeader("Content-Type", r2Response.ContentType);
        }
        
        // Prevent cache for preview files so updates show up instantly
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");

        // Convert ReadableStream to pipe
        const stream = r2Response.Body as any;
        if (stream && typeof stream.pipe === "function") {
          stream.pipe(res);
        } else if (stream) {
          // If body is web stream (edge runtimes/sometimes browser)
          const reader = stream.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(value);
          }
          res.end();
        } else {
          res.status(404).send("File body is empty.");
        }
      } catch (r2Err: any) {
        console.error("R2 Read Error:", r2Err);
        // Fallback to local file if R2 command fails but file exists locally
        const localFilePath = path.join(LOCAL_UPLOAD_DIR, bucket, decodedFilename);
        if (fs.existsSync(localFilePath)) {
          res.sendFile(localFilePath);
        } else {
          res.status(404).send("File not found in R2.");
        }
      }
    } else {
      // Local fallback sending
      const localFilePath = path.join(LOCAL_UPLOAD_DIR, bucket, decodedFilename);
      if (fs.existsSync(localFilePath)) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.sendFile(localFilePath);
      } else {
        res.status(404).send("File not found locally.");
      }
    }
  } catch (err: any) {
    console.error("File download error:", err);
    res.status(500).send("Failed to retrieve file.");
  }
});

// 3.5 proxy download fallback for compatibility
app.get("/api/download", async (req: Request, res: Response) => {
  try {
    const urlParam = req.query.url as string;
    if (!urlParam) {
      res.status(400).send("No URL specified.");
      return;
    }

    let targetUrl = decodeURIComponent(urlParam);
    const ownDomainPart = "/api/files/";
    if (targetUrl.includes(ownDomainPart)) {
      const idx = targetUrl.indexOf(ownDomainPart);
      targetUrl = targetUrl.substring(idx);
    }

    if (targetUrl.startsWith("/api/files/")) {
      const parts = targetUrl.replace("/api/files/", "").split("/");
      const bucket = parts[0];
      const filename = parts.slice(1).join("/");

      if (!buckets.includes(bucket)) {
        res.status(400).send("Invalid bucket.");
        return;
      }

      const config = getR2Settings();
      const objectKey = `${bucket}/${decodeURIComponent(filename)}`;

      if (config.isConfigured && config.s3Client) {
        try {
          const getCommand = new GetObjectCommand({
            Bucket: config.r2BucketName,
            Key: objectKey,
          });
          const r2Response = await config.s3Client.send(getCommand);
          if (r2Response.ContentType) {
            res.setHeader("Content-Type", r2Response.ContentType);
          }
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          const stream = r2Response.Body as any;
          if (stream && typeof stream.pipe === "function") {
            stream.pipe(res);
          } else if (stream) {
            const reader = stream.getReader();
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              res.write(value);
            }
            res.end();
          } else {
            res.status(404).send("File body is empty.");
          }
          return;
        } catch (r2Err: any) {
          console.error("R2 Read Error in download proxy:", r2Err);
          const localFilePath = path.join(LOCAL_UPLOAD_DIR, bucket, decodeURIComponent(filename));
          if (fs.existsSync(localFilePath)) {
            res.sendFile(localFilePath);
            return;
          }
        }
      } else {
        const localFilePath = path.join(LOCAL_UPLOAD_DIR, bucket, decodeURIComponent(filename));
        if (fs.existsSync(localFilePath)) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          res.sendFile(localFilePath);
          return;
        }
      }
      res.status(404).send("File not found.");
    } else {
      res.redirect(targetUrl);
    }
  } catch (err: any) {
    console.error("Proxy download error:", err);
    res.status(500).send("Failed to proxy download file.");
  }
});

// 4. Delete file endpoint (handles R2/local file removal)
app.post("/api/files/delete", async (req: Request, res: Response) => {
  try {
    const { bucket, filename } = req.body;
    if (!bucket || !filename) {
      res.status(400).json({ error: "Bucket and filename are required." });
      return;
    }

    const objectKey = `${bucket}/${filename}`;
    const config = getR2Settings();

    if (config.isConfigured && config.s3Client) {
      // Delete on R2
      const deleteCmd = new DeleteObjectCommand({
        Bucket: config.r2BucketName,
        Key: objectKey,
      });
      await config.s3Client.send(deleteCmd);
      console.log(`Deleted from R2: ${objectKey}`);
    }

    // Delete locally if it exists
    const localFilePath = path.join(LOCAL_UPLOAD_DIR, bucket, filename);
    if (fs.existsSync(localFilePath)) {
      fs.unlinkSync(localFilePath);
      console.log(`Deleted locally: ${localFilePath}`);
    }

    res.json({ success: true, message: `Successfully deleted ${objectKey}` });
  } catch (err: any) {
    console.error("Delete file error:", err);
    res.status(500).json({ error: err.message || "Failed to delete file." });
  }
});

// Integrate Vite middleware in development or serve static app in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🟢 Live Order Server running on http://localhost:${PORT}`);
  });
}

startServer();
