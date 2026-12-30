import { strToU8, zipSync } from 'fflate'
import { local } from '../shared/model'

type Value = string | number
function escape(value: Value) {
  return String(value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
function cell(value: Value) {
  if (typeof value === 'number' && Number.isFinite(value)) return '<c><v>' + value + '</v></c>'
  return '<c t="inlineStr"><is><t xml:space="preserve">' + escape(value ?? '') + '</t></is></c>'
}
export function workbook(head: string[], rows: Value[][]) {
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const packageRel = 'http://schemas.openxmlformats.org/package/2006/relationships'
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
  function relationship(type: string, target: string) {
    return strToU8(
      `<Relationships xmlns="${packageRel}"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`,
    )
  }
  const data = [head, ...rows].map((row) => '<row>' + row.map(cell).join('') + '</row>').join('')
  return zipSync({
    '[Content_Types].xml': strToU8(
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}worksheet+xml"/></Types>`,
    ),
    '_rels/.rels': relationship('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml': strToU8(
      `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="PD Store" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': relationship('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': strToU8(
      `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${head.length}" width="24" customWidth="1"/></cols><sheetData>${data}</sheetData></worksheet>`,
    ),
  })
}
export function download(label: string, head: string[], rows: Value[][]) {
  const bytes = workbook(head, rows)
  const file = new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = label + '-' + local().slice(0, 10) + '.xlsx'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
