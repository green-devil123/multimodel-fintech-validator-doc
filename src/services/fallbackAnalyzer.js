function fallbackAnalyze({ text, documentType, filename, mimetype }) {
  const inferredType = inferDocumentType({ text, documentType, filename });
  const extractedFields = extractFields(text, inferredType);
  const validations = validateFields(extractedFields, inferredType, mimetype);
  const fraudSignals = detectFraudSignals(text, extractedFields, inferredType);
  const riskSummary = summarizeRisk(validations, fraudSignals, inferredType);

  return {
    documentType: inferredType,
    extractedFields,
    validations,
    fraudSignals,
    riskSummary,
    recommendedActions: recommendActions(riskSummary, fraudSignals, validations)
  };
}

function inferDocumentType({ text, documentType, filename }) {
  if (documentType !== "auto") return documentType;
  const haystack = `${filename} ${text}`.toLowerCase();
  if (haystack.includes("aadhaar") || haystack.includes("uidai")) return "aadhaar";
  if (haystack.includes("pan") || /[A-Z]{5}[0-9]{4}[A-Z]/.test(text)) return "pan";
  if (haystack.includes("statement") || haystack.includes("ifsc")) return "bank_statement";
  if (haystack.includes("policy") || haystack.includes("premium")) return "insurance";
  return "unknown";
}

function extractFields(text, type) {
  const fields = {};
  const pan = text.match(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/);
  const aadhaar = ["aadhaar", "auto"].includes(type)
    ? text.match(/\b(?:\d{4}\s?){3}\b|\bX{4}\s?X{4}\s?\d{4}\b/i)
    : null;
  const ifsc = text.match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/);
  const account = text.match(/\b(?:account|a\/c|acct)[^\d]{0,12}(\d{9,18})\b/i);
  const policy = text.match(/\b(?:policy no\.?|policy number)[:\s-]*([A-Z0-9/-]{6,})\b/i);
  const date = text.match(/\b(?:\d{2}[/-]\d{2}[/-]\d{4}|\d{4}[/-]\d{2}[/-]\d{2})\b/);
  const amount = text.match(/\b(?:rs\.?|inr)\s?([0-9,]+(?:\.\d{2})?)\b/i);
  const name = text.match(/\b(?:name|holder|insured name)[:\s-]+([A-Z][A-Za-z .]{2,60})/i);

  if (pan) fields.panNumber = pan[0];
  if (aadhaar) fields.aadhaarNumber = aadhaar[0].replace(/\s+/g, " ");
  if (ifsc) fields.ifsc = ifsc[0];
  if (account) fields.accountNumber = account[1];
  if (policy) fields.policyNumber = policy[1];
  if (date) fields.primaryDate = date[0];
  if (amount) fields.detectedAmount = amount[1];
  if (name) fields.name = name[1].trim();

  if (type === "bank_statement") {
    fields.transactionKeywords = countKeywords(text, ["salary", "emi", "bounce", "cash", "upi", "loan"]);
  }

  return fields;
}

function validateFields(fields, type, mimetype) {
  const validations = [];

  if (type === "aadhaar") {
    validations.push(validatePresence("aadhaarNumber", fields.aadhaarNumber, "Aadhaar number or masked Aadhaar found."));
    if (fields.aadhaarNumber) {
      validations.push({
        field: "aadhaarNumber",
        status: /^\d{4}\s?\d{4}\s?\d{4}$|^X{4}\s?X{4}\s?\d{4}$/i.test(fields.aadhaarNumber) ? "pass" : "fail",
        message: "Aadhaar format should be 12 digits or a standard masked form."
      });
    }
  }

  if (type === "pan") {
    validations.push(validatePresence("panNumber", fields.panNumber, "PAN number found."));
    if (fields.panNumber) {
      validations.push({
        field: "panNumber",
        status: /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(fields.panNumber) ? "pass" : "fail",
        message: "PAN follows the 5 letters, 4 digits, 1 letter pattern."
      });
    }
  }

  if (type === "bank_statement") {
    validations.push(validatePresence("ifsc", fields.ifsc, "IFSC code found."));
    validations.push(validatePresence("accountNumber", fields.accountNumber, "Account number found."));
  }

  if (type === "insurance") {
    validations.push(validatePresence("policyNumber", fields.policyNumber, "Policy number found."));
    validations.push(validatePresence("detectedAmount", fields.detectedAmount, "Premium or coverage amount found."));
  }

  if (!["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain", "text/csv"].includes(mimetype)) {
    validations.push({
      field: "fileType",
      status: "warn",
      message: "Unsupported or unusual MIME type for automated review."
    });
  }

  if (validations.length === 0) {
    validations.push({
      field: "document",
      status: "warn",
      message: "Document type could not be confidently validated from extracted text."
    });
  }

  return validations;
}

function validatePresence(field, value, successMessage) {
  return {
    field,
    status: value ? "pass" : "warn",
    message: value ? successMessage : `${field} was not confidently extracted.`
  };
}

function detectFraudSignals(text, fields, type) {
  const lowered = text.toLowerCase();
  const signals = [];

  [
    ["edited", /\bedited\b/, "Document text references edits or corrections."],
    ["tampered", /\btampered\b/, "Document text includes tampering language."],
    ["chargeback", /\bchargeback\b/, "Chargeback activity appears in the document."],
    ["bounce", /\bbounce\b/, "Payment bounce activity appears in the document."],
    ["overdue", /\boverdue\b/, "Overdue repayment or lapse language appears."],
    ["lapsed", /\blapsed\b/, "Policy or account lapse language appears."]
  ].forEach(([keyword, pattern, evidence]) => {
    if (pattern.test(lowered)) {
      signals.push({
        severity: ["tampered", "chargeback", "bounce"].includes(keyword) ? "high" : "medium",
        signal: keyword,
        evidence
      });
    }
  });

  if (type === "bank_statement" && fields.transactionKeywords) {
    const bounceCount = fields.transactionKeywords.bounce || 0;
    const emiCount = fields.transactionKeywords.emi || 0;
    if (bounceCount > 0) {
      signals.push({
        severity: "high",
        signal: "payment_bounce",
        evidence: `${bounceCount} bounce keyword occurrence(s) detected.`
      });
    }
    if (emiCount > 6) {
      signals.push({
        severity: "medium",
        signal: "high_emi_density",
        evidence: `${emiCount} EMI keyword occurrence(s) detected.`
      });
    }
  }

  if (Object.keys(fields).length === 0) {
    signals.push({
      severity: "medium",
      signal: "low_extractability",
      evidence: "No structured fields could be extracted without model vision/OCR."
    });
  }

  return signals;
}

function summarizeRisk(validations, fraudSignals, type) {
  const validationPenalty = validations.reduce((total, item) => {
    if (item.status === "fail") return total + 28;
    if (item.status === "warn") return total + 12;
    return total;
  }, 0);
  const fraudPenalty = fraudSignals.reduce((total, item) => {
    if (item.severity === "high") return total + 30;
    if (item.severity === "medium") return total + 18;
    return total + 8;
  }, 0);
  const score = Math.min(100, 10 + validationPenalty + fraudPenalty);
  const band = score >= 70 ? "high" : score >= 35 ? "medium" : "low";

  return {
    score,
    band,
    narrative: `${label(type)} review produced a ${band} risk score based on field validation and fraud signal density.`
  };
}

function recommendActions(riskSummary, fraudSignals, validations) {
  const actions = [];
  if (riskSummary.band === "high") actions.push("Route to manual underwriting before approval.");
  if (fraudSignals.length) actions.push("Request original document or issuer-verified copy.");
  if (validations.some((item) => item.status !== "pass")) actions.push("Collect missing fields and re-run validation.");
  if (!actions.length) actions.push("Proceed to standard KYC checks and archive extracted fields.");
  return actions;
}

function countKeywords(text, keywords) {
  const lowered = text.toLowerCase();
  return keywords.reduce((summary, keyword) => {
    summary[keyword] = (lowered.match(new RegExp(`\\b${keyword}\\b`, "g")) || []).length;
    return summary;
  }, {});
}

function label(type) {
  return type.replace(/_/g, " ");
}

module.exports = {
  fallbackAnalyze
};
