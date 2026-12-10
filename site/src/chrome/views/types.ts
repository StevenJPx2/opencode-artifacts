// A view takes over <main> while it's on and puts everything back when it's switched off, so the
// reading view (nothing to do) and any other view can be swapped freely. Content nodes are moved,
// never copied, so tables, diagrams and galleries keep working inside every view.
export type View = {
  enter: (main: HTMLElement) => void
  leave: (main: HTMLElement) => void
}
