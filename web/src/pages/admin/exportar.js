// Exporta o texto de uma história em Word (.docx) ou PDF: "Página N" e o texto de cada página, sem os sinais de destaque.
import { semMarcas } from './EditorTexto'

const nomeArquivo = (titulo, ext) =>
  `${(titulo || 'historia').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/(^-|-$)/g, '').toLowerCase() || 'historia'}.${ext}`

const linhas = (texto) => semMarcas(texto || '').replace(/\r/g, '').split('\n')

function baixar(blob, nome) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ---------- Word (.docx) ----------
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function documentoXml(paginas) {
  const par = (texto, { negrito = false, tamanho = 24, depois = 0 } = {}) =>
    `<w:p><w:pPr><w:spacing w:after="${depois}"/></w:pPr>${texto ? `<w:r><w:rPr>${negrito ? '<w:b/>' : ''}<w:sz w:val="${tamanho}"/></w:rPr><w:t xml:space="preserve">${xml(texto)}</w:t></w:r>` : ''}</w:p>`
  const corpo = paginas.map((p, i) => {
    const texto = linhas(p.texto).map((l) => par(l, { depois: 80 })).join('')
    return par(`Página ${i + 1}`, { negrito: true, tamanho: 28, depois: 120 }) + texto + par('', { depois: 240 })
  }).join('')
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + corpo +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>' +
    '</w:body></w:document>'
}

const TIPOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
const RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'

const CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 }
  return t
})()
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

// Zip sem compressão, o bastante para o Word abrir.
function zip(arquivos) {
  const enc = new TextEncoder()
  const partes = []
  const central = []
  let pos = 0
  for (const [nome, conteudo] of arquivos) {
    const n = enc.encode(nome)
    const dados = enc.encode(conteudo)
    const crc = crc32(dados)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true)
    local.setUint32(14, crc, true); local.setUint32(18, dados.length, true); local.setUint32(22, dados.length, true)
    local.setUint16(26, n.length, true)
    partes.push(new Uint8Array(local.buffer), n, dados)
    const c = new DataView(new ArrayBuffer(46))
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true)
    c.setUint32(16, crc, true); c.setUint32(20, dados.length, true); c.setUint32(24, dados.length, true)
    c.setUint16(28, n.length, true); c.setUint32(42, pos, true)
    central.push(new Uint8Array(c.buffer), n)
    pos += 30 + n.length + dados.length
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0)
  const fim = new DataView(new ArrayBuffer(22))
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true)
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, pos, true)
  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

export function docxBlob(paginas) {
  return zip([['[Content_Types].xml', TIPOS], ['_rels/.rels', RELS], ['word/document.xml', documentoXml(paginas)]])
}

export function exportarDocx(titulo, paginas) {
  baixar(docxBlob(paginas), nomeArquivo(titulo, 'docx'))
}

// ---------- PDF ----------
export async function pdfBlob(paginas) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const M = 22
  const largura = 210 - 2 * M
  const fundo = 297 - M
  let y = M
  const cabe = (h) => { if (y + h > fundo) { doc.addPage(); y = M } }
  paginas.forEach((p, i) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14)
    cabe(14)
    doc.text(`Página ${i + 1}`, M, y + 5)
    y += 11
    doc.setFont('helvetica', 'normal'); doc.setFontSize(12)
    for (const l of linhas(p.texto)) {
      const partes = l ? doc.splitTextToSize(l, largura) : ['']
      for (const t of partes) { cabe(6.2); doc.text(t, M, y + 4.3); y += 6.2 }
      y += 1.5
    }
    y += 6
  })
  return doc.output('blob')
}

export async function exportarPdf(titulo, paginas) {
  baixar(await pdfBlob(paginas), nomeArquivo(titulo, 'pdf'))
}
