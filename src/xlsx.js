import JSZip from 'jszip';
const esc = (s) => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = (i) => String.fromCharCode(65 + i);
function sheet(rows, widths, strings, merges = []) {
  const xml = rows.map((r, y) => `<row r="${y + 1}">` + r.map((v, x) => {
    const at = `r="${col(x)}${y + 1}"` + ` s="${y === 0 ? 1 : 2}"`;
    if (v === null || v === '') return `<c ${at}/>`;
    if (typeof v === 'object') return `<c ${at}><f>${esc(v.f)}</f><v>${v.v}</v></c>`;
    if (typeof v === 'number') return `<c ${at}><v>${v}</v></c>`;
    const text = String(v);
    if (!strings.has(text)) strings.set(text, strings.size);
    return `<c ${at} t="s"><v>${strings.get(text)}</v></c>`;
  }).join('') + '</row>').join('');
  return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${col(widths.length - 1)}${rows.length}"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${xml}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}</worksheet>`;
}
export function buildXlsx(parts, rows, type = 'blob') {
  const n = (v) => Number(v) || 0;
  const byCode = Object.fromEntries(parts.map((p) => [p.code, p]));
  const filled = rows.filter((r) => n(r.pack) || n(r.trolleys) || r.location);
  // One block per part code, in serial number order; parts without a number go after the last one.
  let last = filled.reduce((m, r) => Math.max(m, n(r.sr)), 0);
  const groups = [...new Set(filled.map((r) => r.code))].map((code) => {
    const list = filled.filter((r) => r.code === code);
    return { code, list, sr: n(list.find((r) => r.sr)?.sr) || ++last };
  }).sort((a, b) => a.sr - b.sr);
  const entries = [['Sr. No.', 'Line', 'Item Number', 'Model', 'Packing Qty', 'No. of Trolleys', 'Qty', 'Total Qty', 'Location']];
  const merges = [];
  const at = {};
  for (const g of groups) {
    const from = entries.length + 1;
    const to = from + g.list.length - 1;
    const sum = g.list.reduce((a, r) => a + n(r.pack) * n(r.trolleys), 0);
    g.list.forEach((r, i) => {
      const y = from + i;
      const first = (v) => (i === 0 ? v : null);
      entries.push([first(g.sr), first(byCode[g.code].line), first(g.code), first(byCode[g.code].model), n(r.pack), n(r.trolleys),
        { f: `E${y}*F${y}`, v: n(r.pack) * n(r.trolleys) }, first({ f: `SUM(G${from}:G${to})`, v: sum }), r.location]);
    });
    if (to > from) merges.push(...['A', 'B', 'C', 'D', 'H'].map((c) => `${c}${from}:${c}${to}`));
    at[g.code] = { from, to, sum, trolleys: g.list.reduce((a, r) => a + n(r.trolleys), 0) };
  }
  const summary = [['Line', 'Item Number', 'Model', 'Total Trolleys', 'Total Qty', 'Plan Opening Stock', 'Plan Day Requirement'],
    ...parts.map((p) => {
      const g = at[p.code];
      return [p.line, p.code, p.model,
        g ? { f: `SUM(Entries!F${g.from}:F${g.to})`, v: g.trolleys } : 0,
        g ? { f: `Entries!H${g.from}`, v: g.sum } : 0, p.open, p.req];
    })];
  const z = new JSZip();
  const add = (name, data) => z.file(name, data, { createFolders: false });
  const strings = new Map();
  const x = '<?xml version="1.0" encoding="UTF-8"?>';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  add('[Content_Types].xml', `${x}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}.sheet.main+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${ct}.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${ct}.worksheet+xml"/></Types>`);
  add('_rels/.rels', `${x}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  add('xl/workbook.xml', `${x}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Entries" sheetId="1" r:id="rId1"/><sheet name="Part Summary" sheetId="2" r:id="rId2"/></sheets><calcPr fullCalcOnLoad="1"/></workbook>`);
  add('xl/_rels/workbook.xml.rels', `${x}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/><Relationship Id="rId4" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`);
  add('xl/styles.xml', `${x}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF000000"/></left><right style="thin"><color rgb="FF000000"/></right><top style="thin"><color rgb="FF000000"/></top><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  add('xl/worksheets/sheet1.xml', sheet(entries, [9, 8, 24, 22, 13, 16, 9, 11, 18], strings, merges));
  add('xl/worksheets/sheet2.xml', sheet(summary, [8, 20, 22, 15, 11, 19, 21], strings));
  add('xl/sharedStrings.xml', `${x}<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" uniqueCount="${strings.size}">${[...strings.keys()].map((t) => `<si><t xml:space="preserve">${esc(t)}</t></si>`).join('')}</sst>`);
  return z.generateAsync({ type, mimeType: `${ct}.sheet`, compression: 'DEFLATE' });
}
