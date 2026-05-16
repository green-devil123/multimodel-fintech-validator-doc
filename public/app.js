const form = document.querySelector("#uploadForm");
const fileInput = document.querySelector("#document");
const fileName = document.querySelector("#fileName");
const modelStatus = document.querySelector("#modelStatus");
const emptyState = document.querySelector("#emptyState");
const results = document.querySelector("#results");
const riskBand = document.querySelector("#riskBand");
const riskScore = document.querySelector("#riskScore");
const riskNarrative = document.querySelector("#riskNarrative");
const fieldsList = document.querySelector("#fieldsList");
const validationsList = document.querySelector("#validationsList");
const fraudList = document.querySelector("#fraudList");
const actionsList = document.querySelector("#actionsList");
const sourceLine = document.querySelector("#sourceLine");

fetch("/api/health")
  .then((response) => response.json())
  .then((health) => {
    modelStatus.textContent = `Model: ${health.model}`;
  })
  .catch(() => {
    modelStatus.textContent = "API offline";
  });

fileInput.addEventListener("change", () => {
  fileName.textContent = fileInput.files[0]?.name || "Upload Aadhaar, PAN, bank statement, or insurance doc";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  button.querySelector("span").textContent = "Analyzing";

  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      body: new FormData(form)
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "Analysis failed");
    }

    renderResult(payload);
  } catch (error) {
    emptyState.classList.remove("hidden");
    results.classList.add("hidden");
    emptyState.innerHTML = `<h2>Analysis failed.</h2><p>${escapeHtml(error.message)}</p>`;
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "Analyze document";
  }
});

function renderResult(payload) {
  emptyState.classList.add("hidden");
  results.classList.remove("hidden");

  const summary = payload.riskSummary || {};
  riskBand.textContent = `${capitalize(summary.band || "unknown")} risk`;
  riskScore.textContent = summary.score ?? 0;
  riskScore.style.borderColor = riskColor(summary.band);
  riskNarrative.textContent = summary.narrative || "No narrative returned.";

  renderFields(payload.extractedFields || {});
  renderValidations(payload.validations || []);
  renderFraud(payload.fraudSignals || []);
  renderActions(payload.recommendedActions || []);

  const source = payload.source || {};
  sourceLine.textContent = `${source.filename || "Document"} | ${source.mimetype || "unknown type"} | ${formatBytes(source.bytes)} | ${source.engine || "engine unknown"} via ${source.extractionMode || "unknown"} extraction`;
}

function renderFields(fields) {
  const entries = Object.entries(fields);
  fieldsList.innerHTML = entries.length
    ? entries.map(([key, value]) => `
      <div class="field-row">
        <dt>${escapeHtml(labelize(key))}</dt>
        <dd>${escapeHtml(formatValue(value))}</dd>
      </div>
    `).join("")
    : `<div class="field-row"><dt>Status</dt><dd>No structured fields extracted.</dd></div>`;
}

function renderValidations(items) {
  validationsList.innerHTML = items.length
    ? items.map((item) => `
      <li class="${escapeHtml(item.status)}">
        <strong>${escapeHtml(labelize(item.field || "validation"))} - ${escapeHtml(item.status || "warn")}</strong>
        <span>${escapeHtml(item.message || "")}</span>
      </li>
    `).join("")
    : `<li class="warn"><strong>No validations</strong><span>No validation output returned.</span></li>`;
}

function renderFraud(items) {
  fraudList.innerHTML = items.length
    ? items.map((item) => `
      <li class="${escapeHtml(item.severity)}">
        <strong>${escapeHtml(labelize(item.signal || "signal"))} - ${escapeHtml(item.severity || "low")}</strong>
        <span>${escapeHtml(item.evidence || "")}</span>
      </li>
    `).join("")
    : `<li class="pass"><strong>No immediate signals</strong><span>No fraud signals were detected.</span></li>`;
}

function renderActions(items) {
  actionsList.innerHTML = items.length
    ? items.map((item) => `<li><strong>${escapeHtml(item)}</strong></li>`).join("")
    : `<li><strong>Continue standard review.</strong></li>`;
}

function riskColor(band) {
  if (band === "high") return "#b42318";
  if (band === "medium") return "#b87912";
  return "#16803c";
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatValue(value) {
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value ?? "-");
}

function labelize(value) {
  return String(value)
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function capitalize(value) {
  return String(value).charAt(0).toUpperCase() + String(value).slice(1);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
