# Multimodal Fintech Document Engine

A Node.js portfolio project for enterprise fintech document review. It accepts Aadhaar, PAN, bank statement, and insurance uploads, then extracts fields, validates document-specific data, detects fraud signals, and produces a risk summary.

## Features

- Upload PDF, image, TXT, CSV, or JSON documents
- Gemma analysis through local Ollama (`gemma4:e2b` by default)
- Fallback rule engine when Gemma/Ollama is not running
- Aadhaar, PAN, bank statement, and insurance-specific validation
- Fraud signal detection for tampering, bounce, chargeback, overdue, lapsed, and low-extractability indicators
- Enterprise-style review dashboard with extracted fields, validations, risk scoring, and recommended actions

## Run

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Optional Gemma Setup

Install Ollama and pull a Gemma model:

```bash
ollama pull gemma4:e2b
```

Then run the app. To use a different local model:

```bash
OLLAMA_MODEL=gemma4:e2b npm run dev
```

If Ollama is unavailable, the app still works with the built-in fallback analyzer.
