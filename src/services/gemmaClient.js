const { getGemmaModel } = require("../config/model");

async function askGemma({ prompt, imageBase64 }) {
  const endpoint = process.env.OLLAMA_URL || "http://localhost:11434";
  const model = getGemmaModel();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(`${endpoint}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        format: "json",
        images: imageBase64 ? [imageBase64] : undefined,
        options: {
          temperature: 0.1,
          num_ctx: 8192
        }
      })
    });

    if (!response.ok) {
      return null;
    }

    const payload = await response.json();
    const parsed = JSON.parse(payload.response);
    return normalizeGemmaShape(parsed);
  } catch (_error) {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeGemmaShape(result) {
  return {
    documentType: result.documentType || "unknown",
    extractedFields: result.extractedFields || {},
    validations: Array.isArray(result.validations) ? result.validations : [],
    fraudSignals: Array.isArray(result.fraudSignals) ? result.fraudSignals : [],
    riskSummary: result.riskSummary || {
      score: 50,
      band: "medium",
      narrative: "Gemma returned a partial analysis."
    },
    recommendedActions: Array.isArray(result.recommendedActions)
      ? result.recommendedActions
      : ["Review the document manually before decisioning."]
  };
}

module.exports = {
  askGemma
};
