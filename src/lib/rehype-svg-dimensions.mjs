import fs from 'node:fs'
import path from 'node:path'

const dimCache = new Map()

function readSvgDimensions(src) {
  if (dimCache.has(src)) return dimCache.get(src)
  const filePath = path.resolve('public', src.replace(/^\/+/, ''))
  if (!fs.existsSync(filePath)) {
    dimCache.set(src, null)
    return null
  }
  const head = fs.readFileSync(filePath, 'utf8').slice(0, 4096)
  const svgTag = head.match(/<svg\b[^>]*>/i)?.[0]
  if (!svgTag) {
    dimCache.set(src, null)
    return null
  }
  const wMatch = svgTag.match(/\bwidth=["'](\d+(?:\.\d+)?)["']/i)
  const hMatch = svgTag.match(/\bheight=["'](\d+(?:\.\d+)?)["']/i)
  let dims = null
  if (wMatch && hMatch) {
    dims = { width: Math.round(Number(wMatch[1])), height: Math.round(Number(hMatch[1])) }
  } else {
    const vbMatch = svgTag.match(/\bviewBox=["'][\d.\-]+\s+[\d.\-]+\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)["']/i)
    if (vbMatch) {
      dims = { width: Math.round(Number(vbMatch[1])), height: Math.round(Number(vbMatch[2])) }
    }
  }
  dimCache.set(src, dims)
  return dims
}

function visit(node) {
  if (!node || typeof node !== 'object') return
  if (node.type === 'element' && node.tagName === 'img' && node.properties) {
    const src = node.properties.src
    if (typeof src === 'string' && src.startsWith('/') && src.endsWith('.svg')) {
      const dims = readSvgDimensions(src)
      if (dims) {
        if (!node.properties.width) node.properties.width = dims.width
        if (!node.properties.height) node.properties.height = dims.height
      }
      if (!node.properties.decoding) node.properties.decoding = 'async'
    }
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) visit(child)
  }
}

export default function rehypeSvgDimensions() {
  return (tree) => {
    visit(tree)
  }
}
