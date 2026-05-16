const DEFAULT_GEMMA_MODEL = "gemma4:e2b";

function getGemmaModel() {
  return process.env.OLLAMA_MODEL || DEFAULT_GEMMA_MODEL;
}

module.exports = {
  DEFAULT_GEMMA_MODEL,
  getGemmaModel
};
