/* Word dokument bez knihoven: .docx je zip s několika XML soubory. */
(() => {
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const esc = (s) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const run = (t) => `<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
const p = (style, inner) => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${inner}</w:p>`;
const style = (id, name, ppr, rpr, extra = "") => `<w:style w:type="paragraph" w:styleId="${id}"${extra}><w:name w:val="${name}"/>${id === "Normal" ? "" : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>'}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;

const STYLES = `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia"/><w:sz w:val="23"/><w:lang w:val="cs-CZ"/></w:rPr></w:rPrDefault></w:docDefaults>`
  + style("Normal", "Normal", '<w:widowControl/><w:spacing w:after="160" w:line="336" w:lineRule="auto"/>', "", ' w:default="1"')
  + style("Title", "Title", '<w:spacing w:before="2400" w:after="600" w:line="264" w:lineRule="auto"/>', '<w:b/><w:sz w:val="60"/>')
  + style("Contents", "Contents Heading", '<w:keepNext/><w:spacing w:after="200"/>', '<w:b/><w:sz w:val="28"/>')
  + style("TOC1", "toc 1", '<w:spacing w:after="80"/>', "")
  + style("Heading1", "heading 1", '<w:keepNext/><w:pageBreakBefore/><w:spacing w:before="600" w:after="360" w:line="264" w:lineRule="auto"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="38"/>')
  + style("Footer", "footer", '<w:jc w:val="center"/>', '<w:sz w:val="18"/>')
  + "</w:styles>";

function crc(b) {
  let c = ~0;
  for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); }
  return ~c >>> 0;
}
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let at = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), d = enc.encode(text), sum = crc(d);
    const head = (sig, central) => {
      const v = new DataView(new ArrayBuffer(central ? 46 : 30));
      let o = 0;
      const u2 = (x) => { v.setUint16(o, x, true); o += 2; }, u4 = (x) => { v.setUint32(o, x, true); o += 4; };
      u4(sig); if (central) u2(20);
      u2(20); u2(0x0800); u2(0); u2(0); u2(0x21); u4(sum); u4(d.length); u4(d.length); u2(n.length); u2(0);
      if (central) { u2(0); u2(0); u2(0); u4(0); u4(at); }
      return v;
    };
    dir.push(head(0x02014b50, true), n);
    parts.push(head(0x04034b50, false), n, d);
    at += 30 + n.length + d.length;
  }
  const size = dir.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

window.buildDocx = (title, chapters) => {
  const named = chapters.filter((c) => c.title);
  let body = p("Title", run(title)), id = 0;
  if (named.length) body += p("Contents", run("Obsah")) + named.map((c, i) => p("TOC1", `<w:hyperlink w:anchor="kap${i + 1}">${run(c.title)}</w:hyperlink>`)).join("");
  for (const c of chapters) {
    if (c.title) { id++; body += p("Heading1", `<w:bookmarkStart w:id="${id}" w:name="kap${id}"/>${run(c.title)}<w:bookmarkEnd w:id="${id}"/>`); }
    for (const line of c.body.split(/\n+/)) if (line.trim()) body += p("Normal", run(line.trim()));
  }
  const T = "application/vnd.openxmlformats-officedocument.wordprocessingml.", R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/", RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  return zip([
    ["[Content_Types].xml", `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${T}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${T}styles+xml"/><Override PartName="/word/footer1.xml" ContentType="${T}footer+xml"/></Types>`],
    ["_rels/.rels", `${HEAD}${RELS}<Relationship Id="rId1" Type="${R}officeDocument" Target="word/document.xml"/></Relationships>`],
    ["word/_rels/document.xml.rels", `${HEAD}${RELS}<Relationship Id="rId1" Type="${R}styles" Target="styles.xml"/><Relationship Id="rId2" Type="${R}footer" Target="footer1.xml"/></Relationships>`],
    ["word/styles.xml", STYLES],
    ["word/footer1.xml", `${HEAD}<w:ftr ${NS}>${p("Footer", '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>')}</w:ftr>`],
    ["word/document.xml", `${HEAD}<w:document ${NS}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1701" w:right="1588" w:bottom="1701" w:left="1588" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`]
  ]);
};
})();
