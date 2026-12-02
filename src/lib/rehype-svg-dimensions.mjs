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

function buildImg(src, alt, dims, extraClass) {
  const properties = { src, alt: alt ?? '', decoding: 'async' }
  if (dims) {
    properties.width = dims.width
    properties.height = dims.height
  }
  if (extraClass) properties.className = [extraClass]
  return { type: 'element', tagName: 'img', properties, children: [] }
}

function buildDiagramLink(src, alt, dims, themeClass) {
  return {
    type: 'element',
    tagName: 'a',
    properties: {
      href: src,
      target: '_blank',
      rel: 'noopener noreferrer',
      title: 'Open full-size diagram in a new tab',
      className: ['diagram-link', themeClass],
    },
    children: [buildImg(src, alt, dims, themeClass)],
  }
}

function visit(node) {
  if (!node || typeof node !== 'object' || !Array.isArray(node.children)) return
  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i]
    if (child?.type === 'element' && child.tagName === 'img' && child.properties) {
      const src = child.properties.src
      if (typeof src === 'string' && src.startsWith('/') && src.endsWith('.svg')) {
        const dims = readSvgDimensions(src)
        const darkSrc = src.replace(/\.svg$/, '-dark.svg')
        const darkPath = path.resolve('public', darkSrc.replace(/^\/+/, ''))
        if (fs.existsSync(darkPath)) {
          const darkDims = readSvgDimensions(darkSrc) || dims
          const alt = typeof child.properties.alt === 'string' ? child.properties.alt : ''
          node.children[i] = {
            type: 'element',
            tagName: 'span',
            properties: { className: ['diagram-wrap'] },
            children: [
              buildDiagramLink(src, alt, dims, 'diagram-light'),
              buildDiagramLink(darkSrc, alt, darkDims, 'diagram-dark'),
              {
                type: 'element',
                tagName: 'span',
                properties: { className: ['diagram-hint'] },
                children: [{ type: 'text', value: 'Click or tap diagram to open full size ↗' }],
              },
            ],
          }
          continue
        }
        if (dims) {
          if (!child.properties.width) child.properties.width = dims.width
          if (!child.properties.height) child.properties.height = dims.height
        }
        if (!child.properties.decoding) child.properties.decoding = 'async'
      }
    }
    visit(child)
  }
}

export default function rehypeSvgDimensions() {
  return (tree) => {
    visit(tree)
  }
}
