const express = require("express");
const multer = require("multer");
const path = require("path");
const { getGemmaModel } = require("./config/model");
const {
  analyzeDocument,
  SUPPORTED_DOCUMENT_TYPES
} = require("./services/documentAnalyzer");

const app = express();
const port = process.env.PORT || 8900;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024,
    files: 1
  }
});

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    model: getGemmaModel(),
    supportedDocumentTypes: SUPPORTED_DOCUMENT_TYPES
  });
});

app.post("/api/analyze", upload.single("document"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Upload a document to analyze." });
    }

    const documentType = req.body.documentType || "auto";
    const result = await analyzeDocument({
      file: req.file,
      documentType,
      customerHint: req.body.customerHint || ""
    });

    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Document analysis failed.",
      detail: error.message
    });
  }
});

app.listen(port, () => {
  console.log(`Fintech document engine running on http://localhost:${port}`);
});
