// Appends nodes one by one (Element.append's typing clashes with the Workers types here).
export function add(parent: Node, ...nodes: Node[]): void {
  for (const node of nodes) parent.appendChild(node)
}
