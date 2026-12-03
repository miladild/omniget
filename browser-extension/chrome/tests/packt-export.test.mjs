import test from "node:test"
import assert from "node:assert/strict"
import vm from "node:vm"
import { readFile } from "node:fs/promises"

const code = await readFile(new URL("../src/packt-export.js", import.meta.url), "utf8")
const sandbox = { console, URL, Blob, TextEncoder, TextDecoder, setTimeout }
vm.createContext(sandbox)
vm.runInContext(code, sandbox)
const { blocksFromElement, bookName, buildPacktPdf, isPacktHost, packtChapters, packtCoverSrc } = sandbox

const isbn = "9781835087060"
const book = `https://subscription.packtpub.com/book/data/${isbn}`

test("recognises Packt without treating O'Reilly or Libby as Packt", () => {
  assert.equal(isPacktHost("subscription.packtpub.com"), true)
  assert.equal(isPacktHost("www.packtpub.com"), true)
  assert.equal(isPacktHost("learning.oreilly.com"), false)
  assert.equal(isPacktHost("libbyapp.com"), false)
})

test("keeps every section under a chapter", () => {
  const links = [
    { href: book, title: "Building AI Agents with LLMs, RAG, and Knowledge Graphs" },
    { href: `${book}/pref/preflvl1sec01/preface`, title: "Preface" },
    { href: `${book}/10/ch10lvl1sec69/chapter-8`, title: "Chapter 8: Reinforcement Learning and AI Agents" },
    { href: `${book}/10/ch10lvl1sec70/technical-requirements`, title: "Technical requirements" },
    { href: `${book}/10/ch10lvl1sec70/technical-requirements`, title: "Technical requirements" },
    { href: `${book}/11/ch11lvl1sec80/chapter-9`, title: "Chapter 9: Creating Single- and Multi-Agent Systems" },
  ]
  const chapters = packtChapters(links, `${book}/10/ch10lvl1sec69/chapter-8`)
  assert.deepEqual([...chapters].map((chapter) => chapter.group), ["pref", "10", "10", "11"])
  assert.equal(chapters[1].url, `${book}/10/ch10lvl1sec69/chapter-8`)
  assert.equal(chapters[2].url, `${book}/10/ch10lvl1sec70/technical-requirements`)
  assert.equal(bookName(links, chapters[1].url), "Building AI Agents with LLMs, RAG, and Knowledge Graphs")
})

test("reads headings, paragraphs, and figures from a chapter", () => {
  const image = { tagName: "IMG", src: "https://static.packt-cdn.com/products/9781835087060/graphics/image/fig.jpg", alt: "Figure 8.1", children: [] }
  const paragraph = { tagName: "P", textContent: "A paragraph about agents.", children: [image] }
  paragraph.querySelectorAll = (selector) => selector === "img" ? [image] : []
  const root = {
    tagName: "DIV",
    className: "epub-source",
    children: [
      { tagName: "H1", textContent: "Reinforcement Learning and AI Agents", children: [] },
      { tagName: "DIV", children: [paragraph, { tagName: "PRE", textContent: "def act(state):\n    return state", children: [] }] },
    ],
  }
  const cell = { tagName: "TD", textContent: "reward", children: [] }
  const table = { tagName: "TABLE", children: [{ tagName: "TR", children: [cell] }] }
  root.children.push(table)
  const blocks = blocksFromElement(root)
  assert.equal(blocks[0].text, "Reinforcement Learning and AI Agents")
  assert.equal(blocks[1].kind, "image")
  assert.equal(blocks[2].text, "A paragraph about agents.")
  assert.match(blocks[3].text, /def act/)
  assert.match(blocks[4].text, /reward/)
})

test("drops formula markup and the black formula picture", () => {
  const math = `<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mrow><mi mathvariant="bold-italic">d</mi></mrow></math>`
  const formula = { tagName: "IMG", src: "https://static.packt-cdn.com/products/9781835087060/graphics/image/76.png", alt: math, children: [] }
  const root = {
    tagName: "DIV",
    children: [
      { tagName: "P", textContent: "A real sentence about the agent.", children: [] },
      formula,
      { tagName: "P", textContent: math, children: [] },
    ],
  }
  const blocks = blocksFromElement(root)
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].text, "A real sentence about the agent.")
})

test("drops the unlock banner, the QR code, and the invoice note", () => {
  const unlock = { tagName: "IMG", src: "https://static.packt-cdn.com/products/9781835087060/graphics/image/unlock.png", alt: "UNLOCK NOW", children: [] }
  const qr = { tagName: "IMG", src: "https://static.packt-cdn.com/products/9781835087060/graphics/image/qr.png", alt: "", children: [] }
  const root = {
    tagName: "DIV",
    children: [
      { tagName: "P", textContent: "The agent learns by acting.", children: [] },
      { tagName: "P", textContent: "Get This Book's PDF Version and Exclusive Extras Scan the QR code (or go to packtpub.com/unlock).", children: [] },
      { tagName: "P", textContent: "Note: Keep your invoice handy. Purchase made directly from packt don't require one.", children: [] },
      unlock,
      qr,
    ],
  }
  const blocks = blocksFromElement(root)
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].text, "The agent learns by acting.")
})

test("drops the newsletter barcode", () => {
  const qr = { tagName: "IMG", src: "https://static.packt-cdn.com/products/9781835087060/graphics/image/newsletter.png", alt: "Image 7", children: [] }
  const root = {
    tagName: "DIV",
    children: [
      { tagName: "H1", textContent: "Subscribe to Deep Engineering", children: [] },
      { tagName: "P", textContent: "Deep Engineering is a weekly expert-led newsletter for experienced practitioners.", children: [] },
      { tagName: "P", textContent: "Scan the QR or visit the link to subscribe for free.", children: [] },
      qr,
      { tagName: "P", textContent: "https://packt.link/deep-engineering-newsletter", children: [] },
      { tagName: "P", textContent: "The agent then calls the tool.", children: [] },
    ],
  }
  const blocks = blocksFromElement(root)
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].text, "The agent then calls the tool.")
})

test("builds one PDF that contains the chapter heading", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x0a, 0x00, 0x14, 0x00, 0x00, 0x00])
  const pdf = buildPacktPdf([
    {
      title: "Chapter 8",
      blocks: [
        { kind: "h", level: 1, text: "Reinforcement Learning and AI Agents" },
        { kind: "p", text: "The agent learns by acting." },
        { kind: "pre", text: "def act(state):\n    return state" },
        { kind: "image", src: "https://static.packt-cdn.com/fig.jpg", alt: "Figure 8.1", jpeg },
        { kind: "li", text: "A listed step" },
      ],
    },
  ], "Building AI Agents")
  const text = new TextDecoder().decode(pdf)
  assert.match(text, /^%PDF-1\.4/)
  assert.match(text, /Reinforcement Learning and AI Agents/)
  assert.match(text, /The agent learns by acting/)
  assert.match(text, /Building AI Agents/)
  assert.match(text, /def act/)
  assert.match(text, /Figure 8.1/)
  assert.match(text, /Courier/)
  assert.match(text, /DCTDecode/)
})

test("takes the cover from the table of contents image", () => {
  const cover = {
    tagName: "IMG",
    src: "https://static.packt-cdn.com/products/9781805123456/cover/9781805123456.jpg",
    naturalWidth: 800,
  }
  const icon = { tagName: "IMG", src: "https://static.packt-cdn.com/icons/toc.svg", naturalWidth: 24 }
  const heading = { tagName: "DIV", textContent: "Table of Contents (23 chapters)", querySelectorAll: () => [] }
  const header = {
    tagName: "DIV",
    textContent: "Clean Architecture with .NET Table of Contents (23 chapters) Preface",
    children: [cover, icon, heading],
    querySelectorAll: (selector) => (selector === "img" ? [cover, icon] : []),
  }
  heading.parentElement = header
  const doc = { querySelectorAll: () => [header, heading] }
  assert.equal(packtCoverSrc(doc), cover.src)
})

test("uses the original cover instead of the thumbnail", () => {
  const thumb = {
    tagName: "IMG",
    src: "https://content.packt.com/B21006/cover_image.jpg?version=1",
    srcset: "https://content.packt.com/_/image/xsmall/B21006/cover_image.jpg 30w, https://content.packt.com/_/image/original/B21006/cover_image.jpg 500w",
    naturalWidth: 30,
    getAttribute(name) { return this[name] || "" },
  }
  const doc = { querySelectorAll: (selector) => (selector === "img" ? [thumb] : []) }
  assert.equal(packtCoverSrc(doc), "https://content.packt.com/_/image/original/B21006/cover_image.jpg")
})

test("reads the book title beside the cover", () => {
  const thumb = {
    tagName: "IMG",
    src: "https://content.packt.com/B21006/cover_image.jpg",
    srcset: "https://content.packt.com/_/image/original/B21006/cover_image.jpg 500w",
    getAttribute(name) { return this[name] || "" },
  }
  const title = { tagName: "DIV", textContent: "Clean Architecture with .NET", querySelectorAll: () => [] }
  const buy = { tagName: "A", textContent: "BUY THIS BOOK", querySelectorAll: () => [] }
  const card = {
    tagName: "DIV",
    textContent: "Clean Architecture with .NET BUY THIS BOOK",
    querySelectorAll: () => [title, buy],
  }
  thumb.parentElement = card
  const doc = { querySelectorAll: (selector) => (selector === "img" ? [thumb] : [card, title, buy]) }
  const links = [{ href: "https://www.packtpub.com/product/clean-architecture-with-net/9781805128533", title: "BUY THIS BOOK" }]
  assert.equal(bookName(links, "https://subscription.packtpub.com/book/programming/9781805128533/1", doc), "Clean Architecture with .NET")
})

test("puts the cover on the first page", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x64, 0x00, 0x50, 0x00, 0x00, 0x00])
  const pdf = buildPacktPdf([{ title: "Preface", blocks: [{ kind: "p", text: "The preface starts here." }] }], "Clean Architecture", jpeg)
  const text = new TextDecoder().decode(pdf)
  const coverAt = text.indexOf("/Im1 Do")
  const prefaceAt = text.indexOf("The preface starts here")
  assert.ok(coverAt > 0)
  assert.ok(prefaceAt > coverAt)
})

test("uses the figure caption instead of the Image placeholder", () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x0a, 0x00, 0x14, 0x00, 0x00, 0x00])
  const pdf = buildPacktPdf([{
    title: "Chapter 10",
    blocks: [
      { kind: "image", src: "https://static.packt-cdn.com/fig.jpg", alt: "Image 1", jpeg },
      { kind: "p", text: "Figure 10.1 - Service composition concentrated in Program.cs" },
      { kind: "p", text: "Program.cs sits at the center of everything." },
    ],
  }], "Clean Architecture")
  const text = new TextDecoder().decode(pdf)
  const figureAt = text.indexOf("Figure 10.1 - Service composition")
  const bodyAt = text.indexOf("Program.cs sits at the center")
  assert.ok(figureAt > 0)
  assert.ok(bodyAt > figureAt)
  assert.equal(text.includes("(Image 1)"), false)
})

test("reads one line per code row and drops the blank rows between them", () => {
  const row = (text) => ({ nodeType: 1, tagName: "SPAN", className: "line", textContent: text, children: [], childNodes: [{ nodeType: 3, textContent: text }] })
  const gap = { nodeType: 3, textContent: "\n\n\n" }
  const pre = { tagName: "PRE", children: [], childNodes: [row("ConsoleAdventureRenderer renderer = new();"), gap, row("adventure.Run(renderer);")] }
  pre.children = pre.childNodes.filter((child) => child.tagName)
  const root = { tagName: "DIV", children: [pre] }
  const blocks = blocksFromElement(root)
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].text, "ConsoleAdventureRenderer renderer = new();\nadventure.Run(renderer);")
})

test("keeps a short sample with the sentence after it", () => {
  const filler = Array.from({ length: 30 }, (_, index) => ({ kind: "p", text: `Filler sentence number ${index} about the adventure.` }))
  const pdf = buildPacktPdf([{
    title: "Adventure",
    blocks: [
      ...filler,
      { kind: "p", text: "Running an adventure takes a pair of lines once the Adventure is loaded." },
      { kind: "pre", text: "renderer = new();\nadventure.Run(renderer);" },
      { kind: "p", text: "With this the application is complete." },
    ],
  }], "Adventure")
  const streams = new TextDecoder().decode(pdf).split("stream\n").slice(1)
  const page = streams.find((stream) => stream.includes("adventure.Run"))
  assert.ok(page)
  assert.match(page, /With this the application is complete/)
  assert.match(page, /once the Adventure is loaded/)
  assert.equal(page.includes("Filler sentence number 0"), false)
})

test("keeps a code sample together instead of leaving a line on the next page", () => {
  const filler = Array.from({ length: 30 }, (_, index) => ({ kind: "p", text: `Filler sentence number ${index} about the plugboard.` }))
  const sample = ["LINE_A one", "LINE_B two", "LINE_C three", "LINE_D four", "LINE_E five", "LINE_F six"]
  const pdf = buildPacktPdf([{ title: "Plugboard", blocks: [...filler, { kind: "pre", text: sample.join("\n") }] }], "Plugboard")
  const streams = new TextDecoder().decode(pdf).split("stream\n").slice(1)
  const page = streams.find((stream) => stream.includes("LINE_A one"))
  assert.ok(page)
  for (const line of sample) assert.match(page, new RegExp(line))
  assert.equal(page.includes("Filler sentence number 0"), false)
})

test("starts the next chapter on a new page after the summary", () => {
  const pdf = buildPacktPdf([
    {
      title: "Summary",
      group: "3",
      blocks: [
        { kind: "h", level: 1, text: "Summary" },
        { kind: "p", text: "The summary closes the chapter about layers." },
      ],
    },
    {
      title: "Designing a Clean Architecture Application",
      group: "4",
      blocks: [
        { kind: "h", level: 1, text: "4" },
        { kind: "h", level: 1, text: "Designing a Clean Architecture Application" },
        { kind: "p", text: "In this chapter, we focus on design." },
      ],
    },
  ], "Clean Architecture")
  const streams = new TextDecoder().decode(pdf).split("endstream")
  const summaryAt = streams.findIndex((stream) => stream.includes("The summary closes the chapter about layers"))
  const designAt = streams.findIndex((stream) => stream.includes("In this chapter, we focus on design"))
  assert.ok(summaryAt >= 0)
  assert.ok(designAt > summaryAt)
  assert.equal(streams[summaryAt].includes("Designing a Clean Architecture Application"), false)
})

test("keeps the next section of the same chapter on the page", () => {
  const pdf = buildPacktPdf([
    { title: "Summary", group: "3", blocks: [{ kind: "p", text: "The summary closes the chapter." }] },
    { title: "Questions", group: "3", blocks: [{ kind: "p", text: "A short question stays with the summary." }] },
  ], "Clean Architecture")
  const streams = new TextDecoder().decode(pdf).split("endstream")
  const shared = streams.find((stream) => stream.includes("The summary closes the chapter.") && stream.includes("A short question stays with the summary."))
  assert.ok(shared)
})

test("keeps the Packt saver behind a flag and away from the other books", async () => {
  const popup = await readFile(new URL("../popup/popup.js", import.meta.url), "utf8")
  const oreilly = await readFile(new URL("../src/oreilly-export.js", import.meta.url), "utf8")
  const libby = await readFile(new URL("../src/libby-export.js", import.meta.url), "utf8")
  const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"))
  assert.match(popup, /const PACKT_EXPORT_ENABLED = true/)
  assert.match(popup, /PACKT_EXPORT_ENABLED && isPacktHost/)
  assert.match(popup, /else if \(isLibbyHost/)
  assert.match(popup, /src\/packt-export\.js/)
  assert.match(popup, /world: "MAIN"/)
  assert.equal(/packt/i.test(oreilly), false)
  assert.equal(/packt/i.test(libby), false)
  assert.ok(manifest.host_permissions.includes("*://*.packtpub.com/*"))
  assert.ok(manifest.host_permissions.includes("*://content.packt.com/*"))
  const oreillyScript = manifest.content_scripts.find((script) => script.js?.includes("src/oreilly-export.js"))
  assert.deepEqual(oreillyScript.matches, ["*://*.oreilly.com/*", "*://*.oreillystatic.com/*"])
  assert.equal(manifest.content_scripts.some((script) => script.js?.includes("packt-export.js")), false)
})
