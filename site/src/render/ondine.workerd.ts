// Workers cannot compile WebAssembly from bytes at run time, so the compiler module is imported
// precompiled by the bundler. Chosen over ondine.node.ts by the "#ondine" import in package.json.
import { create, RenderError } from "ondine/compiler/wasm"
import all from "ondine/compiler/wasm/all.wasm"

export { RenderError }
export const renderDiagram = create({ modules: { all } }).render
