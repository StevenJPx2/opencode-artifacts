import { DEFAULT_VIEW, viewOf, type ViewName } from "../../views.ts"
import { outlineView } from "./outline.ts"
import { printView } from "./print.ts"
import { slidesView } from "./slides.ts"
import type { View } from "./types.ts"

// Switches views from the menu's View group; the choice goes in the address (?view=) so a link
// opens in it. The reading view is the page as rendered, so it needs nothing.
const VIEWS: Record<ViewName, View> = {
  reading: { enter: () => {}, leave: () => {} },
  slides: slidesView(),
  outline: outlineView(),
  print: printView(),
}

const root = document.documentElement
const main = document.querySelector<HTMLElement>("main.artifact")
const group = document.querySelector<HTMLElement>(".artifact-views")
let active: ViewName = viewOf(root.dataset.view)

function switchTo(name: ViewName): void {
  if (!main) return
  VIEWS[active].leave(main)
  active = name
  root.dataset.view = name
  group?.setAttribute("value", name)
  const url = new URL(location.href)
  // The address names a view only when it isn't the one the page opens in.
  if (name === (root.dataset.pageView ?? DEFAULT_VIEW)) url.searchParams.delete("view")
  else url.searchParams.set("view", name)
  history.replaceState(history.state, "", url)
  VIEWS[name].enter(main)
  root.dataset.viewReady = ""
  scrollTo(0, 0)
}

if (main) VIEWS[active].enter(main)
root.dataset.viewReady = ""
group?.addEventListener("valuechange", (event) => switchTo(viewOf((event as CustomEvent<{ value: string }>).detail.value)))
