const pdf = require("pdf-parse");
const { askGemma } = require("./gemmaClient");
const { fallbackAnalyze } = require("./fallbackAnalyzer");

const SUPPORTED_DOCUMENT_TYPES = [
  "auto",
  "aadhaar",
  "pan",
  "bank_statement",
  "insurance"
];

async function analyzeDocument({ file, documentType, customerHint }) {
  const normalizedType = SUPPORTED_DOCUMENT_TYPES.includes(documentType)
    ? documentType
    : "auto";
  const extractedText = await extractText(file);
  const imagePayload = isImage(file.mimetype)
    ? file.buffer.toString("base64")
    : null;

  const prompt = buildPrompt({
    documentType: normalizedType,
    filename: file.originalname,
    mimetype: file.mimetype,
    extractedText,
    customerHint
  });

  const gemmaResult = await askGemma({
    prompt,
    imageBase64: imagePayload
  });

  const analysis = gemmaResult || fallbackAnalyze({
    text: extractedText,
    documentType: normalizedType,
    filename: file.originalname,
    mimetype: file.mimetype
  });

  return {
    ...analysis,
    source: {
      filename: file.originalname,
      mimetype: file.mimetype,
      bytes: file.size,
      extractionMode: extractedText ? "text" : imagePayload ? "vision" : "metadata",
      engine: gemmaResult ? "gemma" : "rules-fallback"
    }
  };
}

async function extractText(file) {
  if (file.mimetype === "application/pdf") {
    const parsed = await pdf(file.buffer);
    return normalizeText(parsed.text);
  }

  if (file.mimetype.startsWith("text/") || file.originalname.match(/\.(csv|txt|json)$/i)) {
    return normalizeText(file.buffer.toString("utf8"));
  }

  return "";
}

function buildPrompt({ documentType, filename, mimetype, extractedText, customerHint }) {
  return `
You are Gemma running inside an enterprise fintech document engine.
Analyze the uploaded document and return strict JSON only.

Document target: ${documentType}
Filename: ${filename}
MIME type: ${mimetype}
Customer/application hint: ${customerHint || "none"}

Extract:
- documentType: aadhaar | pan | bank_statement | insurance | unknown
- extractedFields: object with normalized field names and values
- validations: array of { field, status: pass|warn|fail, message }
- fraudSignals: array of { severity: low|medium|high, signal, evidence }
- riskSummary: { score: 0-100, band: low|medium|high, narrative }
- recommendedActions: array of concise operational actions

Use Indian fintech/KYC validation where relevant:
- Aadhaar: 12 digit ID, masked Aadhaar accepted, DOB/name/address consistency
- PAN: 10 character PAN pattern, holder name, DOB, category character
- Bank statement: account metadata, salary/income consistency, EMI/chargeback/bounce patterns, unusual cash flows
- Insurance: policy number, insured name, premium, nominee, coverage dates, lapse or mismatch risk

Text extracted from the document:
${extractedText || "[No embedded text extracted. If an image is attached, inspect the image.]"}
`;
}

function normalizeText(value) {
  return value
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 16000);
}

function isImage(mimetype) {
  return ["image/png", "image/jpeg", "image/webp"].includes(mimetype);
}

module.exports = {
  analyzeDocument,
  SUPPORTED_DOCUMENT_TYPES
};
