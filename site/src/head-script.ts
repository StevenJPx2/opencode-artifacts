// The page's only inline script: applies the reader's saved palette before the first paint (the
// theme menu keeps it in sync). The CSP allows exactly this text by its hash, see security.ts.
export const HEAD_SCRIPT = `try {
  var saved = JSON.parse(localStorage.getItem("artifact-theme") || "null")
  var root = document.documentElement
  if (saved && root.dataset.palettes.split(" ").indexOf(saved.palette) >= 0) {
    root.dataset.palette = saved.palette
    root.dataset.mode = saved.mode
  }
} catch (error) {}`
