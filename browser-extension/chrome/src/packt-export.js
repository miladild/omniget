// Packt subscription saver. Injected only when PACKT_EXPORT_ENABLED is on
// and the open tab is a Packt book. It does not run on O'Reilly or Libby.
(function packtExport() {
  const PAGE_WIDTH = 612
  const PAGE_HEIGHT = 792
  const MARGIN = 54
  const MAX_CHAPTERS = 400

  function isPacktHost(hostname) {
    return /(^|\.)packtpub\.com$/i.test(hostname || "")
  }

  function packtIsbn(href) {
    const match = String(href || "").match(/\/book\/[^/]+\/(\d{13})(?:\/|$)/)
    return match ? match[1] : ""
  }

  function packtGroup(href) {
    const match = String(href || "").match(/\/book\/[^/]+\/\d{13}\/([^/]+)\//)
    return match ? match[1] : ""
  }

  // The sidebar is a tree: a chapter link is only the opening page. Each child
  // link (Technical requirements, the topic sections, the summary) is its own
  // page, so every section URL has to be kept.
  function packtChapters(links, currentHref) {
    const isbn = packtIsbn(currentHref)
    if (!isbn) return []
    const seen = new Set()
    const chapters = []
    for (const link of links || []) {
      let url = ""
      try { url = new URL(link?.href || "", currentHref).href.split("#")[0] } catch { continue }
      if (packtIsbn(url) !== isbn || seen.has(url)) continue
      const group = packtGroup(url)
      if (!group) continue
      seen.add(url)
      const title = String(link?.title || "").split("\n").map((line) => line.trim()).filter(Boolean)[0] || group
      chapters.push({ url, title, group })
      if (chapters.length >= MAX_CHAPTERS) break
    }
    return chapters
  }

  function bookName(links, currentHref, doc) {
    const isbn = packtIsbn(currentHref)
    for (const link of links || []) {
      try {
        const path = new URL(link.href, currentHref).pathname.replace(/\/+$/, "")
        if (path.endsWith(`/${isbn}`)) {
          const title = String(link.title || "").split("\n").map((line) => line.trim()).filter(Boolean)[0]
          if (title && !/^buy this book$/i.test(title)) return title
        }
      } catch { /* skip a bad link */ }
    }
    return titleBesideCover(doc) || "Packt book"
  }

  function isBookTitle(text) {
    const value = String(text || "").replace(/\s+/g, " ").trim()
    if (value.length < 8 || value.length > 90) return false
    if (/^(buy this book|table of contents|overview of this book|previous section|next chapter|sign out|my library|summarize it|ai assistant|browse library)$/i.test(value)) return false
    if (/^by\s*:/i.test(value) || /^\$/.test(value) || /^part\s+\d/i.test(value) || /^chapter\s+\d/i.test(value)) return false
    return true
  }

  // The buy button is the link whose address ends with the ISBN. The name
  // printed beside the cover thumbnail is the book title.
  function titleBesideCover(doc) {
    const imgs = [...(doc?.querySelectorAll?.("img") || [])]
    const cover = imgs.find((img) => coverFile(img))
    let scope = cover
    for (let depth = 0; scope && depth < 5; depth += 1) {
      const texts = [...(scope.querySelectorAll?.("h1, h2, h3, h4, span, a, div, p, strong") || [])].map((node) => plainText(node)).filter(isBookTitle)
      const title = [...new Set(texts)].sort((a, b) => b.length - a.length)[0]
      if (title) return title
      scope = scope.parentElement || scope.parentNode
    }
    return ""
  }

  // The reader shows a small thumbnail. Its srcset still lists the original
  // cover file, which is the one saved on the first page.
  function coverSource(node) {
    const direct = node?.src || node?.getAttribute?.("src") || ""
    if (direct && !String(direct).startsWith("data:")) return String(direct)
    return imageSource(node)
  }

  function coverFile(img) {
    const read = (name) => img?.getAttribute?.(name) || img?.[name] || ""
    const src = String(read("src") || "")
    const srcset = String(read("srcset") || "")
    if (!/cover_image|\/cover\//i.test(`${src} ${srcset}`)) return ""
    const fromSet = srcset.split(",").map((part) => {
      const bits = part.trim().split(/\s+/)
      const url = bits[0] || ""
      const width = Number(String(bits[1] || "").replace(/w$/i, "")) || 0
      return { url, width, original: /\/image\/original\//i.test(url) }
    }).filter((item) => item.url && !item.url.startsWith("data:") && !/\.svg(?:$|\?)/i.test(item.url))
    fromSet.sort((a, b) => Number(b.original) - Number(a.original) || b.width - a.width)
    if (fromSet[0]?.url) return fromSet[0].url
    const bare = src.split("?")[0]
    const match = bare.match(/^https?:\/\/content\.packt\.com\/([^/]+)\/cover_image\.(\w+)/i)
    if (match) return `https://content.packt.com/_/image/original/${match[1]}/cover_image.${match[2]}`
    if (src && !src.startsWith("data:") && !/\.svg(?:$|\?)/i.test(src)) return src
    return ""
  }

  function packtCoverSrc(doc) {
    const imgs = [...(doc?.querySelectorAll?.("img") || [])]
    const files = imgs.map((img) => coverFile(img)).filter(Boolean)
    const original = files.find((url) => /\/image\/original\//i.test(url))
    if (original) return original
    if (files[0]) return files[0]
    const nodes = [...(doc?.querySelectorAll?.("h1, h2, h3, h4, h5, h6, span, div, p, strong, label") || [])]
    const heading = nodes
      .filter((node) => /^table of contents\b/i.test(plainText(node)))
      .sort((a, b) => plainText(a).length - plainText(b).length)[0]
    let scope = heading
    for (let depth = 0; scope && depth < 6; depth += 1) {
      const covers = [...(scope.querySelectorAll?.("img") || [])].map((img) => ({ img, src: coverSource(img) })).filter((item) => {
        if (!item.src || /\.svg(?:$|\?)/i.test(item.src)) return false
        const width = Number(item.img.naturalWidth) || 0
        return width === 0 || width >= 80
      })
      if (covers.length) {
        covers.sort((a, b) => (Number(b.img.naturalWidth) || 0) - (Number(a.img.naturalWidth) || 0))
        return covers[0].src
      }
      scope = scope.parentElement || scope.parentNode
    }
    return ""
  }

  function isMathMarkup(text) {
    return /<math[\s>]|<mml:|<\/m(?:i|o|n|row|sub|sup|frac|under|sqrt)>|mathvariant=/i.test(String(text || ""))
  }

  function isPacktPromo(text) {
    return /packtpub\.com\/unlock|packt\.link\/|exclusive extras|unlock now|keep your invoice handy|get this book['’]s pdf version|scan the qr|unlock your exclusive benefits|subscribe for a free ebook|subscribe to deep engineering|expert-led newsletter|subscribe for free/i.test(String(text || ""))
  }

  function plainText(node, keepLines) {
    const raw = String(node?.textContent || "")
    if (keepLines) return raw.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").trim()
    return raw.replace(/\s+/g, " ").trim()
  }

  // A code sample is often one element per line, with the line break stored as a
  // <br> or a "line" element. textContent drops those breaks and keeps the
  // blank lines the formatter inserted between tags.
  function codeText(node) {
    const nodes = node?.childNodes || node?.children || []
    const isLine = (child) => {
      const tag = String(child?.tagName || "").toUpperCase()
      const cls = String(child?.className || child?.getAttribute?.("class") || "")
      return tag === "BR" || tag === "DIV" || tag === "P" || tag === "TR" || tag === "LI" || /(^|[\s_-])line([\s_-]|$)/i.test(cls)
    }
    if (![...nodes].some(isLine)) return plainText(node, true)
    const lines = []
    let line = ""
    const flush = () => {
      lines.push(line.replace(/[ \t]+$/g, ""))
      line = ""
    }
    const walk = (current) => {
      for (const child of current?.childNodes || current?.children || []) {
        if (child?.nodeType === 3 || (!child?.tagName && child?.textContent != null && !child?.children)) {
          const value = String(child.textContent || "").replace(/\r/g, "")
          if (!value.trim()) {
            if (value.includes("\n") && line.trim()) flush()
          } else line += value.replace(/\n/g, "")
          continue
        }
        if (isLine(child)) {
          if (String(child.tagName || "").toUpperCase() === "BR") flush()
          else {
            if (line.trim()) flush()
            walk(child)
            flush()
          }
          continue
        }
        walk(child)
      }
    }
    walk(node)
    if (line.trim()) flush()
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()
  }

  function imageSource(node) {
    const read = (name) => {
      const value = node?.[name]
      if (value) return String(value)
      return node?.getAttribute?.(name) || ""
    }
    const direct = read("currentSrc") || read("src") || read("data-src") || read("data-original")
    if (direct && !direct.startsWith("data:")) return direct
    return read("srcset").split(",").map((part) => part.trim().split(/\s+/)[0]).filter((part) => part && !part.startsWith("data:")).pop() || ""
  }

  function childImages(node) {
    if (typeof node?.querySelectorAll === "function") return [...node.querySelectorAll("img")]
    const found = []
    const walk = (current) => {
      for (const child of current?.children || []) {
        if (String(child.tagName || "").toUpperCase() === "IMG") found.push(child)
        else walk(child)
      }
    }
    walk(node)
    return found
  }

  function elementsNamed(node, name) {
    if (typeof node?.querySelectorAll === "function") return [...node.querySelectorAll(name)]
    const found = []
    const walk = (current) => {
      for (const child of current?.children || []) {
        if (String(child.tagName || "").toUpperCase() === name) found.push(child)
        walk(child)
      }
    }
    walk(node)
    return found
  }

  function hasBlockChild(node) {
    for (const child of node?.children || []) {
      if (/^(DIV|SECTION|ARTICLE|UL|OL|TABLE|P|LI|PRE|FIGURE|BLOCKQUOTE|DL|H[1-6])$/.test(String(child.tagName || "").toUpperCase())) return true
    }
    return false
  }

  function blocksFromElement(root) {
    const blocks = []
    const visit = (node) => {
      if (!node || node.nodeType === 3) return
      const tag = String(node.tagName || "").toUpperCase()
      if (!tag || tag === "SCRIPT" || tag === "STYLE" || tag === "BUTTON" || tag === "NAV") return
      if (/^(MATH|MROW|MI|MO|MN|MSUB|MSUP|MFRAC|MUNDER|MUNDEROVER|MSQRT|SEMANTICS|ANNOTATION)$/.test(tag)) return
      if (/^H[1-6]$/.test(tag)) {
        const text = plainText(node)
        if (text) blocks.push({ kind: "h", level: Number(tag[1]), text })
        return
      }
      if (tag === "PRE" || tag === "CODE") {
        const text = codeText(node)
        if (text) blocks.push({ kind: "pre", text })
        return
      }
      if (tag === "IMG" || tag === "IMAGE") {
        const src = imageSource(node)
        const alt = String(node.alt || node.getAttribute?.("alt") || "")
        if (src && !/\.svg(?:$|\?)/i.test(src) && !isMathMarkup(alt)) blocks.push({ kind: "image", src, alt })
        return
      }
      if (tag === "FIGURE" || tag === "PICTURE") {
        for (const child of node.children || []) visit(child)
        return
      }
      if (tag === "TABLE") {
        const rows = []
        for (const row of elementsNamed(node, "TR")) {
          const direct = [...(row.children || [])].filter((cell) => /^(TD|TH)$/.test(String(cell.tagName || "").toUpperCase()))
          const cells = (direct.length ? direct : elementsNamed(row, "TD").concat(elementsNamed(row, "TH"))).map((cell) => plainText(cell)).filter((text) => text && !isMathMarkup(text))
          if (cells.length) rows.push(cells)
        }
        if (rows.length) blocks.push({ kind: "table", rows, text: rows.map((row) => row.join(" | ")).join("\n") })
        for (const image of childImages(node)) visit(image)
        return
      }
      if (tag === "P" || tag === "LI" || tag === "BLOCKQUOTE" || tag === "FIGCAPTION" || tag === "DT" || tag === "DD") {
        if (tag !== "FIGCAPTION" && hasBlockChild(node)) {
          for (const child of node.children || []) visit(child)
          return
        }
        for (const image of childImages(node)) visit(image)
        const text = plainText(node)
        if (text && !isMathMarkup(text)) {
          const kind = tag === "LI" || tag === "DT" ? "li" : tag === "BLOCKQUOTE" ? "quote" : "p"
          blocks.push({ kind, text })
        }
        return
      }
      if (!hasBlockChild(node)) {
        const text = plainText(node)
        if (text && !isMathMarkup(text)) blocks.push({ kind: "p", text })
        for (const image of childImages(node)) visit(image)
        return
      }
      for (const child of node.children || []) visit(child)
    }
    visit(root)
    const promoNear = (index) => {
      for (let cursor = index - 1; cursor >= 0 && cursor >= index - 4; cursor -= 1) {
        if (blocks[cursor].kind === "image") continue
        return isPacktPromo(blocks[cursor].text) || isPacktPromo(blocks[cursor].alt)
      }
      return false
    }
    return blocks.filter((block, index) => {
      if (isMathMarkup(block.text) || isMathMarkup(block.alt)) return false
      if (isPacktPromo(block.text) || isPacktPromo(block.alt)) return false
      if (block.kind !== "image") return true
      if (isMathMarkup(blocks[index + 1]?.text)) return false
      if (promoNear(index)) return false
      for (let cursor = index + 1; cursor < blocks.length && cursor <= index + 4; cursor += 1) {
        if (blocks[cursor].kind === "image") continue
        return !(isPacktPromo(blocks[cursor].text) || isPacktPromo(blocks[cursor].alt))
      }
      return true
    })
  }

  function pdfEscape(text) {
    const replaced = String(text || "")
      .replaceAll("\u2018", "'").replaceAll("\u2019", "'")
      .replaceAll("\u201c", "\"").replaceAll("\u201d", "\"")
      .replaceAll("\u2013", "-").replaceAll("\u2014", "-")
      .replaceAll("\u2026", "...").replaceAll("\u00a0", " ")
      .replaceAll("\u2022", "*")
    let out = ""
    for (const ch of replaced) {
      if (ch === "\\" || ch === "(" || ch === ")") out += "\\" + ch
      else if (ch === "\n" || ch === "\r") out += " "
      else if (ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) <= 126) out += ch
    }
    return out
  }

  const WIDTHS = [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
    556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
    667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
    556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
  ]

  function textWidth(text, size) {
    let width = 0
    for (const char of String(text || "")) {
      const code = char.charCodeAt(0)
      const unit = code >= 32 && code < 32 + WIDTHS.length ? WIDTHS[code - 32] : 500
      width += (unit / 1000) * size
    }
    return width
  }

  function wrapText(text, size, width) {
    const lines = []
    let line = ""
    for (const word of String(text || "").split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (line && textWidth(next, size) > width) {
        lines.push(line)
        line = word
      } else line = next
    }
    if (line) lines.push(line)
    return lines.length ? lines : [""]
  }

  function jpegSize(bytes) {
    if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
    let index = 2
    while (index + 9 < bytes.length) {
      if (bytes[index] !== 0xff) { index += 1; continue }
      const marker = bytes[index + 1]
      const length = (bytes[index + 2] << 8) + bytes[index + 3]
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { height: (bytes[index + 5] << 8) + bytes[index + 6], width: (bytes[index + 7] << 8) + bytes[index + 8] }
      }
      if (length < 2) break
      index += 2 + length
    }
    return null
  }

  function wrapCodeLine(line, size, width) {
    const max = Math.max(8, Math.floor(width / (size * 0.6)))
    const source = String(line ?? "")
    if (source.length <= max) return [source.length ? source : " "]
    const out = []
    let rest = source
    while (rest.length > max) {
      let at = rest.lastIndexOf(" ", max)
      if (at < 8) at = max
      out.push(rest.slice(0, at))
      rest = rest.slice(at).replace(/^ /, "")
    }
    if (rest) out.push(rest)
    return out
  }

  function layoutChapters(chapters) {
    const width = PAGE_WIDTH - MARGIN * 2
    const sheets = []
    const starts = []
    let sheet = null
    const fresh = () => {
      sheet = { ops: [], y: PAGE_HEIGHT - MARGIN, images: [] }
      sheets.push(sheet)
    }
    const room = (height) => {
      if (!sheet || sheet.y - height < MARGIN) fresh()
    }
    const write = (lines, size, leading, font, gap, indent) => {
      room(leading + gap)
      sheet.y -= gap
      for (const line of lines) {
        room(leading)
        sheet.y -= leading
        const x = MARGIN + (indent || 0)
        sheet.ops.push(`BT /${font} ${size} Tf ${x} ${sheet.y.toFixed(1)} Td (${pdfEscape(line)}) Tj ET`)
      }
    }
    // A sample that fits on one page stays together. A sample that has to
    // break keeps at least four lines on each side of the break.
    const tightenCode = (lines) => {
      const out = []
      let blanks = 0
      for (const line of lines) {
        if (!String(line).trim()) {
          blanks += 1
          if (blanks === 1) out.push("")
        } else {
          blanks = 0
          out.push(line)
        }
      }
      while (out.length && !String(out[0]).trim()) out.shift()
      while (out.length && !String(out[out.length - 1]).trim()) out.pop()
      return out.length ? out : [""]
    }
    const drawCode = (sourceLines) => {
      const lines = tightenCode(sourceLines)
      const leading = 11
      const pad = 8
      const pageInner = PAGE_HEIGHT - MARGIN * 2
      const heightOf = (count) => pad * 2 + count * leading
      const paint = (chunk) => {
        if (!chunk.length) return
        sheet.y -= pad
        const top = sheet.y + 4
        const boxHeight = chunk.length * leading + 6
        sheet.ops.push(`0.94 0.94 0.94 rg ${MARGIN} ${(top - boxHeight).toFixed(1)} ${width} ${boxHeight.toFixed(1)} re f 0 0 0 rg`)
        for (const line of chunk) {
          sheet.y -= leading
          sheet.ops.push(`BT /F3 8 Tf ${(MARGIN + 8).toFixed(1)} ${sheet.y.toFixed(1)} Td (${pdfEscape(line)}) Tj ET`)
        }
        sheet.y -= pad
      }
      let index = 0
      while (index < lines.length) {
        if (!sheet) fresh()
        const remaining = lines.length - index
        const available = sheet.y - MARGIN
        if (heightOf(remaining) <= available) {
          paint(lines.slice(index))
          return
        }
        if (heightOf(remaining) <= pageInner) {
          if (sheet.ops.length) fresh()
          paint(lines.slice(index))
          return
        }
        let fit = Math.floor((available - pad * 2) / leading)
        if (fit < 4) {
          if (sheet.ops.length) {
            fresh()
            continue
          }
          fit = Math.max(1, fit)
        }
        const leftover = remaining - fit
        if (leftover > 0 && leftover < 4 && fit - (4 - leftover) >= 4) fit -= 4 - leftover
        paint(lines.slice(index, index + fit))
        index += fit
        if (index < lines.length) fresh()
      }
    }
    const codeLinesOf = (value) => tightenCode(String(value || "").split("\n").flatMap((line) => wrapCodeLine(line, 8, width - 16)))
    const followSpan = (block) => {
      if (!block?.text || block.kind === "pre" || block.kind === "image" || block.kind === "table") return 0
      if (block.kind === "h") {
        const size = block.level <= 1 ? 16 : block.level === 2 ? 13 : 12
        return (block.level <= 1 ? 18 : 12) + wrapText(block.text, size, width).length * (size + 4)
      }
      return 7 + wrapText(block.text, 11, width).length * 14
    }
    const snap = () => ({ sheet, y: sheet.y, ops: sheet.ops.length, images: sheet.images.length })
    const restore = (mark) => {
      if (!mark || mark.sheet !== sheet) return false
      sheet.y = mark.y
      sheet.ops.length = mark.ops
      sheet.images.length = mark.images
      return true
    }
    let lead = null
    fresh()
    chapters.forEach((chapter, index) => {
      const previous = chapters[index - 1]
      if (previous && chapter.group && previous.group && chapter.group !== previous.group && sheet?.ops.length) fresh()
      starts[index] = sheets.length
      lead = null
      for (let blockIndex = 0; blockIndex < (chapter.blocks || []).length; blockIndex += 1) {
        const block = chapter.blocks[blockIndex]
        if (block.kind === "image" && block.jpeg) {
          lead = null
          const size = jpegSize(block.jpeg)
          if (!size?.width || !size?.height) continue
          let drawWidth = Math.min(width, size.width)
          let drawHeight = drawWidth * (size.height / size.width)
          const maxHeight = PAGE_HEIGHT - MARGIN * 2 - 40
          if (drawHeight > maxHeight) {
            drawHeight = maxHeight
            drawWidth = drawHeight * (size.width / size.height)
          }
          const tidy = (value) => String(value || "").replace(/\s+/g, " ").trim()
          const placeholder = (value) => /^image\s*\d+$/i.test(value)
          const figureLine = (value) => /^(figure|table|listing)\s+\d/i.test(value)
          const textBlock = (item) => item && item.text && item.kind !== "image" && item.kind !== "pre" && item.kind !== "h" && item.kind !== "table"
          let caption = tidy(block.alt)
          if (!caption || isMathMarkup(caption) || placeholder(caption)) caption = ""
          let skip = 0
          const next = chapter.blocks[blockIndex + 1]
          const nextText = tidy(next?.text)
          const thirdText = tidy(chapter.blocks[blockIndex + 2]?.text)
          if (textBlock(next) && placeholder(nextText) && textBlock(chapter.blocks[blockIndex + 2]) && figureLine(thirdText)) {
            caption = thirdText
            skip = 2
          } else if (textBlock(next) && figureLine(nextText)) {
            caption = nextText
            skip = 1
          } else if (textBlock(next) && placeholder(nextText)) {
            skip = 1
          } else if (nextText && (nextText === caption || (caption && nextText.includes(caption)))) {
            caption = ""
          }
          const captionLines = caption ? wrapText(caption, 9, width) : []
          room(drawHeight + 16 + captionLines.length * 12)
          sheet.y -= 8
          const x = MARGIN + (width - drawWidth) / 2
          sheet.y -= drawHeight
          const name = `Im${sheet.images.length + 1}`
          sheet.images.push({ name, jpeg: block.jpeg, width: size.width, height: size.height })
          sheet.ops.push(`q ${drawWidth.toFixed(1)} 0 0 ${drawHeight.toFixed(1)} ${x.toFixed(1)} ${sheet.y.toFixed(1)} cm /${name} Do Q`)
          for (const line of captionLines) {
            sheet.y -= 12
            sheet.ops.push(`0.35 0.35 0.35 rg BT /F1 9 Tf ${MARGIN} ${sheet.y.toFixed(1)} Td (${pdfEscape(line)}) Tj ET 0 0 0 rg`)
          }
          sheet.y -= 8
          blockIndex += skip
          continue
        }
        if (block.kind === "table" && block.rows?.length) {
          lead = null
          const cols = Math.max(...block.rows.map((row) => row.length), 1)
          const colWidth = width / cols
          for (const row of block.rows) {
            const wrapped = Array.from({ length: cols }, (_, column) => wrapText(row[column] || "", 9, Math.max(20, colWidth - 8)))
            const lineCount = Math.max(...wrapped.map((lines) => lines.length), 1)
            const rowHeight = lineCount * 12 + 8
            room(rowHeight)
            const top = sheet.y
            sheet.y -= rowHeight
            sheet.ops.push(`0.82 0.82 0.82 RG 0.4 w ${MARGIN} ${sheet.y.toFixed(1)} m ${(MARGIN + width).toFixed(1)} ${sheet.y.toFixed(1)} l S 0 0 0 RG`)
            wrapped.forEach((lines, column) => {
              lines.forEach((line, lineIndex) => {
                const y = top - 14 - lineIndex * 12
                sheet.ops.push(`BT /F1 9 Tf ${(MARGIN + column * colWidth + 4).toFixed(1)} ${y.toFixed(1)} Td (${pdfEscape(line)}) Tj ET`)
              })
            })
          }
          sheet.y -= 8
          continue
        }
        const text = block.text || ""
        if (!text) continue
        if (block.kind === "h") {
          lead = null
          const size = block.level <= 1 ? 16 : block.level === 2 ? 13 : 12
          const leading = size + 4
          const lines = wrapText(text, size, width)
          const gap = block.level <= 1 ? 18 : 12
          if (block.level <= 2 && sheet.ops.length && sheet.y - (gap + lines.length * leading + 56) < MARGIN) fresh()
          write(lines, size, leading, "F2", gap, 0)
          if (block.level <= 1) {
            sheet.ops.push(`0.75 0.75 0.75 RG 0.7 w ${MARGIN} ${(sheet.y - 3).toFixed(1)} m ${(MARGIN + width).toFixed(1)} ${(sheet.y - 3).toFixed(1)} l S 0 0 0 RG`)
            sheet.y -= 6
          }
        } else if (block.kind === "pre") {
          const lines = codeLinesOf(text)
          const follower = chapter.blocks.slice(blockIndex + 1).find((item) => item?.text)
          const followerHeight = follower && follower.kind !== "pre" ? followSpan(follower) : 0
          const height = 16 + lines.length * 11
          const pageInner = PAGE_HEIGHT - MARGIN * 2
          const available = sheet.y - MARGIN
          const leadHeight = lead ? followSpan(lead.block) : 0
          if (
            lines.length <= 8 &&
            followerHeight &&
            height + followerHeight > available &&
            height + followerHeight + leadHeight <= pageInner &&
            sheet.ops.length &&
            (!lead || lead.mark.ops > 0)
          ) {
            const kept = lead && restore(lead.mark) ? lead.block : null
            fresh()
            if (kept) write(wrapText(kept.text, 11, width), 11, 14, "F1", 7, 0)
          }
          drawCode(lines)
          lead = null
        } else if (block.kind === "li") {
          lead = null
          const lines = wrapText(text, 11, width - 20)
          room(16)
          sheet.y -= 3
          lines.forEach((line, lineIndex) => {
            room(14)
            sheet.y -= 14
            if (lineIndex === 0) sheet.ops.push(`${(MARGIN + 2).toFixed(1)} ${(sheet.y + 2).toFixed(1)} 3.2 3.2 re f`)
            sheet.ops.push(`BT /F1 11 Tf ${(MARGIN + 14).toFixed(1)} ${sheet.y.toFixed(1)} Td (${pdfEscape(line)}) Tj ET`)
          })
        } else if (block.kind === "quote") {
          lead = null
          write(wrapText(text, 11, width - 18), 11, 14, "F1", 8, 14)
        } else {
          const lines = wrapText(text, 11, width)
          const mark = snap()
          write(lines, 11, 14, "F1", 7, 0)
          lead = lines.length <= 2 && chapter.blocks[blockIndex + 1]?.kind === "pre" ? { mark, block } : null
        }
      }
    })
    return { sheets, starts }
  }

  function layoutContents(chapters, starts, offset, book) {
    const width = PAGE_WIDTH - MARGIN * 2
    const sheets = []
    let sheet = { ops: [], y: PAGE_HEIGHT - MARGIN, images: [] }
    sheets.push(sheet)
    const write = (text, size, font, gap) => {
      if (sheet.y - 18 < MARGIN) {
        sheet = { ops: [], y: PAGE_HEIGHT - MARGIN, images: [] }
        sheets.push(sheet)
      }
      sheet.y -= gap
      sheet.ops.push(`BT /${font} ${size} Tf ${MARGIN} ${sheet.y.toFixed(1)} Td (${pdfEscape(text)}) Tj ET`)
    }
    write(book || "Contents", 18, "F2", 22)
    write("Contents", 13, "F2", 26)
    chapters.forEach((chapter, index) => {
      const page = String((starts[index] || 1) + offset)
      const size = 11
      if (sheet.y - 16 < MARGIN) {
        sheet = { ops: [], y: PAGE_HEIGHT - MARGIN, images: [] }
        sheets.push(sheet)
      }
      sheet.y -= 16
      let label = String(chapter.title || "").replace(/\s+/g, " ").trim()
      const pageWidth = textWidth(page, size)
      const max = width - pageWidth - 24
      if (textWidth(label, size) > max) {
        while (label.length > 8 && textWidth(`${label}...`, size) > max) label = label.slice(0, -1)
        label = `${label.replace(/[.\s]+$/, "")}...`
      }
      const dotsWidth = Math.max(0, width - textWidth(label, size) - pageWidth - 10)
      const dots = ".".repeat(Math.max(2, Math.floor(dotsWidth / (textWidth(".", size) || 3))))
      const labelWidth = textWidth(label, size)
      sheet.ops.push(`BT /F1 ${size} Tf ${MARGIN} ${sheet.y.toFixed(1)} Td (${pdfEscape(label)}) Tj ET`)
      sheet.ops.push(`0.55 0.55 0.55 rg BT /F1 ${size} Tf ${(MARGIN + labelWidth + 6).toFixed(1)} ${sheet.y.toFixed(1)} Td (${pdfEscape(dots)}) Tj ET 0 0 0 rg`)
      sheet.ops.push(`BT /F1 ${size} Tf ${(PAGE_WIDTH - MARGIN - pageWidth).toFixed(1)} ${sheet.y.toFixed(1)} Td (${pdfEscape(page)}) Tj ET`)
    })
    return sheets
  }

  function layoutCover(jpeg) {
    const size = jpegSize(jpeg)
    if (!size?.width || !size?.height) return null
    const maxWidth = PAGE_WIDTH - MARGIN * 2
    const maxHeight = PAGE_HEIGHT - MARGIN * 2
    let drawWidth = maxWidth
    let drawHeight = drawWidth * (size.height / size.width)
    if (drawHeight > maxHeight) {
      drawHeight = maxHeight
      drawWidth = drawHeight * (size.width / size.height)
    }
    const x = (PAGE_WIDTH - drawWidth) / 2
    const y = (PAGE_HEIGHT - drawHeight) / 2
    return {
      cover: true,
      ops: [`q ${drawWidth.toFixed(1)} 0 0 ${drawHeight.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)} cm /Im1 Do Q`],
      y: MARGIN,
      images: [{ name: "Im1", jpeg, width: size.width, height: size.height }],
    }
  }

  function addFooters(sheets) {
    sheets.forEach((sheet, index) => {
      if (sheet.cover) return
      const label = String(index + 1)
      const x = (PAGE_WIDTH - textWidth(label, 9)) / 2
      sheet.ops.push(`0.45 0.45 0.45 rg BT /F1 9 Tf ${x.toFixed(1)} 28 Td (${label}) Tj ET 0 0 0 rg`)
    })
  }

  function buildPacktPdf(chapters, title, coverJpeg) {
    const body = (chapters || []).filter((chapter) => (chapter.blocks || []).length)
    const laid = layoutChapters(body.length ? body : [{ title: title || "Packt book", blocks: [{ kind: "p", text: "This chapter had no text." }] }])
    const cover = coverJpeg ? layoutCover(coverJpeg) : null
    const contents = layoutContents(body, laid.starts, 0, title)
    const offset = contents.length + (cover ? 1 : 0)
    const numbered = layoutContents(body, laid.starts, offset, title)
    const sheets = [...(cover ? [cover] : []), ...numbered, ...laid.sheets]
    addFooters(sheets)
    return encodePdf(sheets, title || "Packt book")
  }

  function encodePdf(sheets, title) {
    const objects = []
    const add = (body) => { objects.push(body); return objects.length }
    const font1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    const font2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")
    const font3 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>")
    const pageIds = []
    for (const sheet of sheets) {
      const imageIds = sheet.images.map((image) => add(image))
      const fonts = `/Font << /F1 ${font1} 0 R /F2 ${font2} 0 R /F3 ${font3} 0 R >>`
      const resources = imageIds.length
        ? `<< ${fonts} /XObject << ${sheet.images.map((image, index) => `/${image.name} ${imageIds[index]} 0 R`).join(" ")} >> >>`
        : `<< ${fonts} >>`
      const stream = sheet.ops.join("\n")
      const contentId = add(stream)
      pageIds.push(add({ page: true, resources, contentId }))
    }
    const kids = pageIds.map((id) => `${id} 0 R`).join(" ")
    const pagesId = add(`<< /Type /Pages /Count ${pageIds.length} /Kids [${kids}] >>`)
    const catalogId = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)
    const chunks = [encoder("%PDF-1.4\n")]
    const offsets = [0]
    objects.forEach((body, index) => {
      offsets.push(byteLength(chunks))
      const id = index + 1
      if (body?.jpeg) {
        chunks.push(encoder(`${id} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${body.width} /Height ${body.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${body.jpeg.length} >>\nstream\n`))
        chunks.push(body.jpeg)
        chunks.push(encoder("\nendstream\nendobj\n"))
      } else if (body?.page) {
        chunks.push(encoder(`${id} 0 obj\n<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources ${body.resources} /Contents ${body.contentId} 0 R >>\nendobj\n`))
      } else if (typeof body === "string" && body.startsWith("<<")) {
        chunks.push(encoder(`${id} 0 obj\n${body}\nendobj\n`))
      } else {
        const bytes = encoder(String(body))
        chunks.push(encoder(`${id} 0 obj\n<< /Length ${bytes.length} >>\nstream\n`))
        chunks.push(bytes)
        chunks.push(encoder("\nendstream\nendobj\n"))
      }
    })
    const xrefAt = byteLength(chunks)
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
    for (let index = 1; index < offsets.length; index += 1) xref += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`
    xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info << /Title (${pdfEscape(title)}) >> >>\nstartxref\n${xrefAt}\n%%EOF`
    chunks.push(encoder(xref))
    return concat(chunks)
  }

  function encoder(text) {
    return new TextEncoder().encode(text)
  }

  function byteLength(chunks) {
    return chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  }

  function concat(chunks) {
    const out = new Uint8Array(byteLength(chunks))
    let offset = 0
    for (const chunk of chunks) {
      out.set(chunk, offset)
      offset += chunk.length
    }
    return out
  }

  function reportPackt(line) {
    const payload = { source: "omniget-packt", type: "omniget-packt-progress", line }
    try {
      if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(payload)
        return
      }
    } catch { /* the page itself has no extension API */ }
    try { window.postMessage(payload, window.location.origin) } catch { /* the saver still finishes */ }
  }

  async function supplyPacktImages(request, srcs) {
    const images = {}
    let cursor = 0
    let done = 0
    const worker = async () => {
      while (cursor < srcs.length) {
        const src = srcs[cursor]
        cursor += 1
        try {
          const jpeg = await fetchJpeg(src)
          if (jpeg) images[src] = jpeg
        } catch { /* this picture stays out of the PDF */ }
        done += 1
        if (done === srcs.length || done % 5 === 0) reportPackt(`Pictures ${done} of ${srcs.length}`)
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(4, srcs.length) }, () => worker()))
    } finally {
      window.postMessage({ source: "omniget-packt", type: "omniget-packt-images", request, images }, window.location.origin)
    }
  }

  if (typeof chrome !== "undefined" && chrome.runtime?.id && !globalThis.__omnigetPacktBridge) {
    globalThis.__omnigetPacktBridge = true
    window.addEventListener("message", (event) => {
      if (event.source !== window || event.data?.source !== "omniget-packt") return
      if (event.data.type === "omniget-packt-images-request") {
        supplyPacktImages(event.data.request, event.data.srcs || [])
        return
      }
      if (event.data.type !== "omniget-packt-progress") return
      try { chrome.runtime.sendMessage({ type: event.data.type, line: event.data.line }) } catch { /* the popup was closed */ }
    })
  }

  function fileNameFor(title) {
    const clean = String(title || "Packt book").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim()
    return `${clean || "Packt book"}.pdf`
  }

  async function rasterJpeg(blob) {
    if (!blob) return null
    const type = String(blob.type || "")
    if (type.includes("jpeg") || type.includes("jpg")) return new Uint8Array(await blob.arrayBuffer())
    if (typeof createImageBitmap !== "function") return null
    try {
      const bitmap = await createImageBitmap(blob)
      const canvas = typeof OffscreenCanvas === "function"
        ? new OffscreenCanvas(bitmap.width, bitmap.height)
        : Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height })
      const context = canvas.getContext("2d")
      context.fillStyle = "#ffffff"
      context.fillRect(0, 0, bitmap.width, bitmap.height)
      context.drawImage(bitmap, 0, 0)
      const out = canvas.convertToBlob
        ? await canvas.convertToBlob({ type: "image/jpeg", quality: 0.82 })
        : await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82))
      bitmap.close?.()
      return out ? new Uint8Array(await out.arrayBuffer()) : null
    } catch {
      return null
    }
  }

  const imageCache = new Map()

  async function fetchJpeg(src) {
    if (imageCache.has(src)) return imageCache.get(src)
    const pending = (async () => {
      let cross = false
      try { cross = new URL(src).origin !== location.origin } catch { /* treat a bad URL as same-origin */ }
      for (const credentials of cross ? ["omit", "include"] : ["include", "omit"]) {
        try {
          const response = await fetch(src, { credentials })
          if (!response.ok) continue
          const jpeg = await rasterJpeg(await response.blob())
          if (jpeg && jpegSize(jpeg)) return jpeg
        } catch { /* the picture host may reject this credentials mode */ }
      }
      return null
    })()
    imageCache.set(src, pending)
    return pending
  }

  let imageRequest = 0

  function requestImages(srcs) {
    const request = `img-${Date.now()}-${imageRequest += 1}`
    return new Promise((resolve) => {
      let settled = false
      const finish = (images) => {
        if (settled) return
        settled = true
        window.removeEventListener("message", onMessage)
        clearTimeout(timer)
        resolve(images || {})
      }
      const onMessage = (event) => {
        if (event.source !== window || event.data?.source !== "omniget-packt") return
        if (event.data.type !== "omniget-packt-images" || event.data.request !== request) return
        finish(event.data.images)
      }
      const timer = setTimeout(() => finish({}), 600000)
      window.addEventListener("message", onMessage)
      window.postMessage({ source: "omniget-packt", type: "omniget-packt-images-request", request, srcs }, window.location.origin)
    })
  }

  async function loadImages(blocks) {
    const pending = blocks.filter((block) => block.kind === "image" && block.src && !block.jpeg)
    const srcs = [...new Set(pending.map((block) => block.src))]
    if (!srcs.length) return
    const extensionCopy = typeof chrome !== "undefined" && chrome.runtime?.id
    const images = extensionCopy ? {} : await requestImages(srcs)
    if (extensionCopy) {
      await Promise.all(srcs.map(async (src) => {
        if (!imageCache.has(src)) imageCache.set(src, fetchJpeg(src))
        const jpeg = await imageCache.get(src)
        if (jpeg) images[src] = jpeg
      }))
    }
    for (const block of pending) {
      const jpeg = images[block.src]
      if (jpeg) block.jpeg = jpeg instanceof Uint8Array ? jpeg : new Uint8Array(jpeg)
    }
  }

  async function savePacktBook(doc) {
    if (!isPacktHost(doc?.location?.hostname || "")) throw new Error("Open the Packt book first.")
    const anchors = [...(doc.querySelectorAll?.("a") || [])]
    const links = anchors.map((anchor) => ({
      href: anchor.href || anchor.getAttribute?.("href") || "",
      title: String(anchor.innerText || anchor.textContent || ""),
    }))
    const chapters = packtChapters(links, doc.location.href)
    if (!chapters.length) throw new Error("The Packt chapter list was not found.")
    const title = bookName(links, doc.location.href, doc)
    let coverJpeg = null
    const coverSrc = packtCoverSrc(doc)
    if (coverSrc) {
      let absolute = coverSrc
      try { absolute = new URL(coverSrc, doc.location.href).href } catch { /* keep the raw source */ }
      const coverBlock = { kind: "image", src: absolute }
      await loadImages([coverBlock])
      coverJpeg = coverBlock.jpeg || null
    }
    const seenUrl = new Set(chapters.map((chapter) => chapter.url))
    const seenText = new Set()
    const filled = []
    let firstFailure = ""
    for (let index = 0; index < chapters.length; index += 1) {
      const chapter = chapters[index]
      reportPackt(`Reading ${index + 1} of ${chapters.length}`)
      try {
        const response = await fetch(chapter.url, { credentials: "include" })
        if (!response.ok) throw new Error(`status ${response.status}`)
        const html = await response.text()
        const parsed = new DOMParser().parseFromString(html, "text/html")
        const found = packtChapters([...parsed.querySelectorAll("a")].map((anchor) => ({
          href: anchor.href || anchor.getAttribute("href") || "",
          title: String(anchor.innerText || anchor.textContent || ""),
        })), chapter.url)
        if (found.length > chapters.length) {
          const done = new Set(chapters.slice(0, index + 1).map((item) => item.url))
          const rest = found.filter((section) => !done.has(section.url))
          chapters.splice(index + 1, chapters.length - index - 1, ...rest)
          for (const section of rest) seenUrl.add(section.url)
        } else {
          const extra = found.filter((section) => !seenUrl.has(section.url))
          for (const section of extra) seenUrl.add(section.url)
          if (extra.length) chapters.splice(index + 1, 0, ...extra)
        }
        if (chapters.length > MAX_CHAPTERS) chapters.length = MAX_CHAPTERS
        const roots = [...parsed.querySelectorAll(".epub-source")]
        const blocks = roots.flatMap((root) => blocksFromElement(root))
        for (const block of blocks) {
          if (block.kind !== "image" || !block.src) continue
          try { block.src = new URL(block.src, chapter.url).href } catch { /* keep the raw source */ }
          if (/\.svg(?:$|\?)/i.test(block.src)) block.kind = "skip"
        }
        const fingerprint = blocks.map((block) => block.text || block.src || "").join("\n").slice(0, 500)
        if (!blocks.length || !fingerprint || seenText.has(fingerprint)) continue
        seenText.add(fingerprint)
        await loadImages(blocks)
        filled.push({ title: chapter.title, group: chapter.group, blocks })
      } catch (error) {
        if (!firstFailure) firstFailure = `${chapter.title}: ${error?.message || "Failed to fetch"}`
      }
    }
    if (!filled.length) throw new Error(firstFailure || "The Packt chapter text was not found.")
    reportPackt("Making the PDF")
    await new Promise((resolve) => setTimeout(resolve, 0))
    const pdf = buildPacktPdf(filled, title, coverJpeg)
    await new Promise((resolve) => setTimeout(resolve, 0))
    const blob = new Blob([pdf], { type: "application/pdf" })
    const url = URL.createObjectURL(blob)
    const link = doc.createElement("a")
    link.href = url
    link.download = fileNameFor(title)
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    reportPackt("PDF downloaded")
    return { title, chapters: filled.length }
  }

  function exportPacktBook(doc) {
    return savePacktBook(doc).then((saved) => ({ ok: true, ...saved })).catch((error) => ({ ok: false, reason: error?.message || "The Packt book did not save." }))
  }

  Object.assign(globalThis, {
    blocksFromElement, bookName, buildPacktPdf, exportPacktBook, isPacktHost, packtChapters, packtCoverSrc, packtGroup, packtIsbn,
  })
})()
