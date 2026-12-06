// SPDX-License-Identifier: AGPL-3.0-only

/** A directed edge is keyed by the order its endpoints first appeared in
 * the slice. The root of the balanced edge index determines the seam. The
 * approximation samples forward from this seam, so its position affects
 * the poles even when the rim itself is unchanged. */
class EdgeNode {
  parent: EdgeNode
  child: [EdgeNode, EdgeNode]
  red = true
  constructor(public from: number, public to: number, sentinel?: EdgeNode) {
    this.parent = sentinel ?? this
    this.child = [this.parent, this.parent]
  }
}

class SectionEdgeIndex {
  readonly nil = new EdgeNode(-1, -1)
  root = this.nil

  constructor() { this.nil.red = false }

  private side(node: EdgeNode): 0 | 1 {
    return node === node.parent.child[0] ? 0 : 1
  }

  /** Promote a child and bring its inside subtree over to the old root. */
  private rotate(node: EdgeNode, side: 0 | 1) {
    const pivot = node.child[side], inside = pivot.child[1 - side]
    node.child[side] = inside
    if (inside !== this.nil) inside.parent = node
    pivot.parent = node.parent
    if (node === this.root) this.root = pivot
    else node.parent.child[this.side(node)] = pivot
    pivot.child[1 - side] = node
    node.parent = pivot
  }

  insert(from: number, to: number) {
    let parent = this.nil, node = this.root, side: 0 | 1 = 0
    while (node !== this.nil) {
      parent = node
      if (from === node.from && to === node.to) return
      side = from < node.from || (from === node.from && to < node.to) ? 0 : 1
      node = node.child[side]
    }
    node = new EdgeNode(from, to, this.nil)
    node.parent = parent
    if (parent === this.nil) this.root = node
    else parent.child[side] = node
    while (node.parent.red) {
      const grand = node.parent.parent, branch = this.side(node.parent)
      const uncle = grand.child[1 - branch]
      if (uncle.red) {
        node.parent.red = uncle.red = false
        grand.red = true
        node = grand
      } else {
        if (this.side(node) !== branch) {
          node = node.parent
          this.rotate(node, branch === 0 ? 1 : 0)
        }
        node.parent.red = false
        grand.red = true
        this.rotate(grand, branch)
      }
    }
    this.root.red = false
  }

  find(from: number, to: number): EdgeNode {
    let node = this.root
    while (node !== this.nil && (from !== node.from || to !== node.to))
      node = node.child[from < node.from || (from === node.from && to < node.to) ? 0 : 1]
    return node
  }

  remove(node: EdgeNode) {
    if (node === this.nil) return
    let replace = node
    if (node.child.every(child => child !== this.nil)) {
      replace = node.child[1]
      while (replace.child[0] !== this.nil) replace = replace.child[0]
    }
    let below = replace.child[replace.child[0] === this.nil ? 1 : 0]
    below.parent = replace.parent
    if (replace === this.root) this.root = below
    else replace.parent.child[this.side(replace)] = below
    node.from = replace.from
    node.to = replace.to
    if (replace.red) return
    while (below !== this.root && !below.red) {
      const side = this.side(below), opposite = side === 0 ? 1 : 0
      const parent = below.parent
      let sibling = parent.child[opposite]
      if (sibling.red) {
        sibling.red = false
        parent.red = true
        this.rotate(parent, opposite)
        sibling = parent.child[opposite]
      }
      if (!sibling.child[0].red && !sibling.child[1].red) {
        sibling.red = true
        below = parent
      } else {
        if (!sibling.child[opposite].red) {
          sibling.child[side].red = false
          sibling.red = true
          this.rotate(sibling, side)
          sibling = parent.child[opposite]
        }
        sibling.red = parent.red
        parent.red = sibling.child[opposite].red = false
        this.rotate(parent, opposite)
        below = this.root
      }
    }
    below.red = false
  }
}

/** Existing chains supply connectivity (including nonmanifold fallbacks).
 * Order their vertices by the directed triangle intersections for the
 * tolerance fit. Every original chain and vertex is retained. */
export function sectionTraceOrder(chains: number[][], directed: number[]): number[][] {
  const index = new SectionEdgeIndex(), ids = new Map<number, number>(), vertices: number[] = []
  const id = (vertex: number) => {
    let value = ids.get(vertex)
    if (value === undefined) {
      value = vertices.length
      ids.set(vertex, value)
      vertices.push(vertex)
    }
    return value
  }
  for (let i = 0; i < directed.length; i += 2) index.insert(id(directed[i]), id(directed[i + 1]))
  const owner = new Map<number, number>()
  for (const [n, chain] of chains.entries()) for (const vertex of chain) owner.set(vertex, n)
  const ordered: number[][] = [], done = new Set<number>()
  while (index.root !== index.nil) {
    const from = vertices[index.root.from], to = vertices[index.root.to]
    const n = owner.get(from)!
    if (done.has(n)) { index.remove(index.root); continue }
    const chain = chains[n], k = chain.indexOf(from), end = chain.length - 1
    const closed = chain[0] === chain[end]
    const forward = (closed ? chain[(k + 1) % end] : chain[k + 1]) === to
    const walk = closed
      ? Array.from({ length: end + 1 }, (_, i) => chain[(k + end + (forward ? i : -i)) % end])
      : forward ? chain : chain.slice().reverse()
    ordered.push(walk)
    done.add(n)
    for (let i = 1; i < walk.length; i++) {
      const a = ids.get(walk[i - 1])!, b = ids.get(walk[i])!
      const edge = index.find(a, b)
      index.remove(edge === index.nil ? index.find(b, a) : edge)
    }
  }
  for (const [i, chain] of chains.entries()) if (!done.has(i)) ordered.push(chain)
  return ordered
}
