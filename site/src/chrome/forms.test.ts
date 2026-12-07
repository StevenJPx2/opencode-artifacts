import { expect, test } from "vite-plus/test"
import { renderStandalone } from "../../test/worker.ts"
import { findChrome, framesPage, runInChrome } from "../render/layout-harness.ts"

const chrome = findChrome()

const FORM = `<form>
<p><label>Palette <select><option>Gruvbox</option><option selected>Catppuccin</option></select></label></p>
<p><label>Grouped <select><optgroup label="Dark"><option>Mocha</option></optgroup><optgroup label="Light"><option>Latte</option></optgroup></select></label></p>
<p><label>Several <select multiple><option selected>Diagrams</option><option>Charts</option><option selected>Code</option></select></label></p>
<p><label>Country <select>${Array.from({ length: 12 }, (_, i) => "<option>Country " + i + "</option>").join("")}</select></label></p>
<p><label>Born <input type="date" value="1815-12-10"></label> <label>Age <input type="number" value="36"></label></p>
<p><label>Volume <input type="range" value="60"></label> <label>Colour <input type="color" value="#b8bb26"></label></p>
<p><label>Name <input type="text" value="Ada"></label> <label><input type="checkbox" checked> Updates</label></p>
</form>`

// Runs in the harness page: lists the native controls left and what replaced the others.
const INSPECT = String.raw`
addEventListener("load", async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  const main = document.querySelector("iframe").contentDocument.querySelector("main")
  const names = (selector) => [...main.querySelectorAll(selector)].map((element) => element.localName)
  document.getElementById("result").textContent = JSON.stringify({
    native: [...main.querySelectorAll("select, input")].filter((input) => !input.closest("[class^=artifact-]")).map((input) => input.type),
    controls: names(".artifact-select, .artifact-combobox, .artifact-date, .artifact-number, .artifact-slider, .artifact-color"),
    shown: [...main.querySelectorAll(".artifact-select-summary")].map((summary) => summary.textContent),
    labels: [...main.querySelectorAll(".artifact-select-trigger, .artifact-combobox-input, .artifact-date-input")].map((control) => control.getAttribute("aria-label")),
  })
})
`

test.skipIf(!chrome)("form elements in the Markdown become the page's styled controls", async () => {
  const html = await renderStandalone(FORM)
  const result = JSON.parse(
    await runInChrome(chrome ?? "", framesPage([{ attributes: 'style="width:800px;height:900px"', html }], INSPECT), { crossOrigin: true }),
  )
  // Text boxes and checkboxes stay native, styled by base.css; everything with a browser popup goes.
  expect(result.native).toEqual(["text", "checkbox"])
  expect(result.controls).toEqual([
    "ui-select",
    "ui-select",
    "ui-select",
    "ui-combobox",
    "ui-date-picker",
    "ui-number-input",
    "ui-slider",
    "ui-color-picker",
  ])
  expect(result.shown).toEqual(["Catppuccin", "Mocha", "Diagrams, Code"])
  expect(result.labels).toEqual(["Palette", "Grouped", "Several", "Country", "Born"])
})
