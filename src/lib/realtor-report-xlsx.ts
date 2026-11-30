import type { RealtorReport } from "@/lib/realtor-report";

const NOTE =
  "Each site counts as 1. Two different realtor names on one site count as 0.5 each. A name repeated on the same site is counted once. Spellings follow REALTOR DETAILS.xlsx; a repeated name on that list is kept once. A name that does not match the list is kept as written.";

function xml(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function excelSerial(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d);
  const epoch = Date.UTC(1899, 11, 30);
  return Math.round((utc - epoch) / 86400000);
}

function inline(ref: string, text: string, style: number): string {
  return `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(text)}</t></is></c>`;
}

function numberCell(ref: string, value: number, style: number): string {
  return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
}

function formulaCell(ref: string, formula: string, style: number, cached?: number): string {
  const value = cached == null ? "" : `<v>${cached}</v>`;
  return `<c r="${ref}" s="${style}"><f>${xml(formula)}</f>${value}</c>`;
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const now = new Date();
  const time =
    (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const date =
    ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const name = encoder.encode(file.name);
    const crc = crc32(file.data);
    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(8, 0, true);
    view.setUint16(10, time, true);
    view.setUint16(12, date, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, file.data.length, true);
    view.setUint32(22, file.data.length, true);
    view.setUint16(26, name.length, true);
    local.set(name, 30);

    const central = new Uint8Array(46 + name.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(12, time, true);
    centralView.setUint16(14, date, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, file.data.length, true);
    centralView.setUint32(24, file.data.length, true);
    centralView.setUint16(28, name.length, true);
    centralView.setUint32(42, offset, true);
    central.set(name, 46);

    locals.push(local, file.data);
    centrals.push(central);
    offset += local.length + file.data.length;
  }

  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);

  const parts = [...locals, ...centrals, end];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of parts) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="0.0"/>
    <numFmt numFmtId="165" formatCode="DD-MM-YYYY"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="11"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>
    <font><i/><sz val="10"/><color rgb="FF5C6B63"/><name val="Arial"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF075C43"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function pointCache(tag: "str" | "num", points: string[], format?: string): string {
  const body = points
    .map((point, index) => `<c:pt idx="${index}"><c:v>${xml(point)}</c:v></c:pt>`)
    .join("");
  const formatXml = format ? `<c:formatCode>${format}</c:formatCode>` : "";
  return `<c:${tag}Cache>${formatXml}<c:ptCount val="${points.length}"/>${body}</c:${tag}Cache>`;
}

function barChartXml(
  sheet: string,
  lastRow: number,
  title: string,
  series: string,
  categories: string[],
  values: number[],
): string {
  const cat = `'${sheet}'!$A$2:$A$${lastRow}`;
  const val = `'${sheet}'!$B$2:$B$${lastRow}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:chart>
    <c:title>
      <c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1400"/></a:pPr><a:r><a:rPr lang="en-IN" sz="1400" b="1"><a:latin typeface="Arial"/></a:rPr><a:t>${xml(title)}</a:t></a:r></a:p></c:rich></c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="bar"/>
        <c:grouping val="clustered"/>
        <c:varyColors val="0"/>
        <c:ser>
          <c:idx val="0"/>
          <c:order val="0"/>
          <c:tx><c:v>${xml(series)}</c:v></c:tx>
          <c:spPr><a:solidFill><a:srgbClr val="075C43"/></a:solidFill></c:spPr>
          <c:cat><c:strRef><c:f>${xml(cat)}</c:f>${pointCache("str", categories)}</c:strRef></c:cat>
          <c:val><c:numRef><c:f>${xml(val)}</c:f>${pointCache("num", values.map((value) => String(value)), "0.0")}</c:numRef></c:val>
        </c:ser>
        <c:dLbls>
          <c:showLegendKey val="0"/>
          <c:showVal val="1"/>
          <c:showCatName val="0"/>
          <c:showSerName val="0"/>
          <c:showPercent val="0"/>
        </c:dLbls>
        <c:gapWidth val="50"/>
        <c:axId val="111111111"/>
        <c:axId val="222222222"/>
      </c:barChart>
      <c:catAx>
        <c:axId val="111111111"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="l"/>
        <c:numFmt formatCode="General" sourceLinked="1"/>
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="222222222"/>
        <c:crosses val="autoZero"/>
        <c:auto val="1"/>
        <c:lblAlgn val="ctr"/>
        <c:lblOffset val="100"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="222222222"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="b"/>
        <c:majorGridlines/>
        <c:title>
          <c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr/></a:pPr><a:r><a:rPr lang="en-IN" sz="1000"><a:latin typeface="Arial"/></a:rPr><a:t>Sites</a:t></a:r></a:p></c:rich></c:tx>
          <c:overlay val="0"/>
        </c:title>
        <c:numFmt formatCode="0.0" sourceLinked="0"/>
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="111111111"/>
        <c:crosses val="autoZero"/>
        <c:crossBetween val="between"/>
      </c:valAx>
    </c:plotArea>
    <c:legend>
      <c:legendPos val="b"/>
      <c:overlay val="0"/>
    </c:legend>
    <c:plotVisOnly val="1"/>
  </c:chart>
  <c:roundedCorners val="0"/>
</c:chartSpace>`;
}

function columnChartXml(
  lastRow: number,
  title: string,
  categories: string[],
  values: number[],
): string {
  const cat = `'By month'!$A$2:$A$${lastRow}`;
  const val = `'By month'!$B$2:$B$${lastRow}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:chart>
    <c:title>
      <c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1400"/></a:pPr><a:r><a:rPr lang="en-IN" sz="1400" b="1"><a:latin typeface="Arial"/></a:rPr><a:t>${xml(title)}</a:t></a:r></a:p></c:rich></c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="col"/>
        <c:grouping val="clustered"/>
        <c:varyColors val="0"/>
        <c:ser>
          <c:idx val="0"/>
          <c:order val="0"/>
          <c:tx><c:v>Sites</c:v></c:tx>
          <c:spPr><a:solidFill><a:srgbClr val="075C43"/></a:solidFill></c:spPr>
          <c:cat><c:strRef><c:f>${xml(cat)}</c:f>${pointCache("str", categories)}</c:strRef></c:cat>
          <c:val><c:numRef><c:f>${xml(val)}</c:f>${pointCache("num", values.map((value) => String(value)), "0")}</c:numRef></c:val>
        </c:ser>
        <c:dLbls>
          <c:showLegendKey val="0"/>
          <c:showVal val="1"/>
          <c:showCatName val="0"/>
          <c:showSerName val="0"/>
          <c:showPercent val="0"/>
        </c:dLbls>
        <c:gapWidth val="60"/>
        <c:axId val="333333333"/>
        <c:axId val="444444444"/>
      </c:barChart>
      <c:catAx>
        <c:axId val="333333333"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="b"/>
        <c:numFmt formatCode="General" sourceLinked="1"/>
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="444444444"/>
        <c:crosses val="autoZero"/>
        <c:auto val="1"/>
        <c:lblAlgn val="ctr"/>
        <c:lblOffset val="100"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="444444444"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="l"/>
        <c:majorGridlines/>
        <c:title>
          <c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr/></a:pPr><a:r><a:rPr lang="en-IN" sz="1000"><a:latin typeface="Arial"/></a:rPr><a:t>Sites</a:t></a:r></a:p></c:rich></c:tx>
          <c:overlay val="0"/>
        </c:title>
        <c:numFmt formatCode="0" sourceLinked="0"/>
        <c:majorTickMark val="out"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="333333333"/>
        <c:crosses val="autoZero"/>
        <c:crossBetween val="between"/>
      </c:valAx>
    </c:plotArea>
    <c:legend>
      <c:legendPos val="b"/>
      <c:overlay val="0"/>
    </c:legend>
    <c:plotVisOnly val="1"/>
  </c:chart>
  <c:roundedCorners val="0"/>
</c:chartSpace>`;
}

function drawingXml(chartRows: number, chartId: string): string {
  const endRow = Math.max(16, chartRows + 2);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:twoCellAnchor>
    <xdr:from><xdr:col>4</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>12</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${endRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="2" name="${chartId}"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId1"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>
</xdr:wsDr>`;
}

function columnName(index: number): string {
  let n = index + 1;
  let name = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function sheetXml(rows: string[], cols: string, drawing: boolean): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="15"/>
  <cols>${cols}</cols>
  <sheetData>${rows.join("")}</sheetData>
  ${drawing ? `<drawing r:id="rId1"/>` : ""}
</worksheet>`;
}

function rels(pairs: [string, string, string][]): string {
  const body = pairs
    .map(
      ([id, type, target]) =>
        `<Relationship Id="${id}" Type="${type}" Target="${target}"/>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`;
}

/** Workbook with the realtor chart and the booking rows behind it. */
export function buildRealtorWorkbook(report: RealtorReport): Uint8Array {
  const pairCount = Math.max(
    2,
    ...report.details.map((detail) => detail.credits.length),
    0,
  );
  const shareSum = Array.from({ length: pairCount }, (_, index) => {
    const nameCol = columnName(4 + index * 2);
    const shareCol = columnName(5 + index * 2);
    return `SUMIF(Bookings!${nameCol}:${nameCol},A{row},Bookings!${shareCol}:${shareCol})`;
  }).join("+");
  const bookingCount = Array.from({ length: pairCount }, (_, index) => {
    const nameCol = columnName(4 + index * 2);
    return `COUNTIF(Bookings!${nameCol}:${nameCol},A{row})`;
  }).join("+");
  const monthCol = columnName(4 + pairCount * 2);

  const lastRealtor = Math.max(2, report.rows.length + 1);
  const realtorRows: string[] = [
    `<row r="1">${inline("A1", "Realtor", 1)}${inline("B1", "Sites booked", 1)}${inline("C1", "Bookings", 1)}${inline("D1", "On official list", 1)}</row>`,
  ];
  report.rows.forEach((row, index) => {
    const r = index + 2;
    realtorRows.push(
      `<row r="${r}">${inline(`A${r}`, row.name, 0)}${formulaCell(`B${r}`, shareSum.replaceAll("{row}", String(r)), 2, row.sites)}${formulaCell(`C${r}`, bookingCount.replaceAll("{row}", String(r)), 0, row.bookings)}${inline(`D${r}`, row.onRoster ? "Yes" : "No", 0)}</row>`,
    );
  });
  const totalRow = report.rows.length + 3;
  if (report.rows.length > 0) {
    realtorRows.push(
      `<row r="${totalRow}">${inline(`A${totalRow}`, "Total", 0)}${formulaCell(`B${totalRow}`, `SUM(B2:B${lastRealtor})`, 2, report.rows.reduce((sum, row) => sum + row.sites, 0))}${formulaCell(`C${totalRow}`, `SUM(C2:C${lastRealtor})`, 0, report.rows.reduce((sum, row) => sum + row.bookings, 0))}</row>`,
    );
  }
  const noteRow = (report.rows.length > 0 ? totalRow : 2) + 2;
  realtorRows.push(
    `<row r="${noteRow}">${inline(`A${noteRow}`, `${report.periodLabel}. ${NOTE}`, 3)}</row>`,
  );

  const bookingHeader = [
    inline("A1", "Booking date", 1),
    inline("B1", "Site", 1),
    inline("C1", "Client", 1),
    inline("D1", "Realtors entered", 1),
  ];
  for (let index = 0; index < pairCount; index++) {
    const nameCol = columnName(4 + index * 2);
    const shareCol = columnName(5 + index * 2);
    bookingHeader.push(
      inline(`${nameCol}1`, `Realtor ${index + 1}`, 1),
      inline(`${shareCol}1`, `Share ${index + 1}`, 1),
    );
  }
  bookingHeader.push(inline(`${monthCol}1`, "Month", 1));
  const bookingRows: string[] = [`<row r="1">${bookingHeader.join("")}</row>`];
  report.details.forEach((detail, index) => {
    const r = index + 2;
    const cells = [
      detail.isoDate
        ? numberCell(`A${r}`, excelSerial(detail.isoDate), 4)
        : inline(`A${r}`, detail.displayDate, 0),
      inline(`B${r}`, detail.siteNo, 0),
      inline(`C${r}`, detail.clientName, 0),
      inline(`D${r}`, detail.entered, 0),
    ];
    for (let pair = 0; pair < pairCount; pair++) {
      const credit = detail.credits[pair];
      const nameCol = columnName(4 + pair * 2);
      const shareCol = columnName(5 + pair * 2);
      if (!credit) continue;
      cells.push(inline(`${nameCol}${r}`, credit.name, 0));
      cells.push(numberCell(`${shareCol}${r}`, credit.share, 2));
    }
    cells.push(
      detail.isoDate
        ? formulaCell(`${monthCol}${r}`, `TEXT(A${r},"yyyy-mm")`, 0)
        : inline(`${monthCol}${r}`, "", 0),
    );
    bookingRows.push(`<row r="${r}">${cells.join("")}</row>`);
  });
  const bookingNote = report.details.length + 3;
  bookingRows.push(`<row r="${bookingNote}">${inline(`A${bookingNote}`, NOTE, 3)}</row>`);

  const monthRows: string[] = [
    `<row r="1">${inline("A1", "Month", 1)}${inline("B1", "Sites booked", 1)}</row>`,
  ];
  report.months.forEach((month, index) => {
    const r = index + 2;
    monthRows.push(
      `<row r="${r}">${inline(`A${r}`, month.key, 0)}${formulaCell(`B${r}`, `COUNTIF(Bookings!${monthCol}:${monthCol},A${r})`, 0, month.sites)}</row>`,
    );
  });
  const monthTotal = report.months.length + 3;
  if (report.months.length > 0) {
    monthRows.push(
      `<row r="${monthTotal}">${inline(`A${monthTotal}`, "Total", 0)}${formulaCell(`B${monthTotal}`, `SUM(B2:B${report.months.length + 1})`, 0, report.months.reduce((sum, month) => sum + month.sites, 0))}</row>`,
    );
  }

  const files: { name: string; data: Uint8Array }[] = [];
  const overrides: string[] = [
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    `<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`,
  ];

  const workbookRels: [string, string, string][] = [
    ["rId1", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet", "worksheets/sheet1.xml"],
    ["rId2", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet", "worksheets/sheet2.xml"],
    ["rId3", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet", "worksheets/sheet3.xml"],
    ["rId4", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles", "styles.xml"],
  ];

  files.push({
    name: "xl/worksheets/sheet1.xml",
    data: utf8(
      sheetXml(
        realtorRows,
        `<col min="1" max="1" width="22" customWidth="1"/><col min="2" max="2" width="16" customWidth="1"/><col min="3" max="3" width="14" customWidth="1"/><col min="4" max="4" width="18" customWidth="1"/>`,
        report.rows.length > 0,
      ),
    ),
  });
  files.push({
    name: "xl/worksheets/sheet2.xml",
    data: utf8(
      sheetXml(
        bookingRows,
        Array.from({ length: 4 + pairCount * 2 + 1 }, (_, index) => {
          const width = index === 2 || index === 3 ? 28 : index === 0 ? 16 : 14;
          return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`;
        }).join(""),
        false,
      ),
    ),
  });
  files.push({
    name: "xl/worksheets/sheet3.xml",
    data: utf8(
      sheetXml(
        monthRows,
        `<col min="1" max="1" width="14" customWidth="1"/><col min="2" max="2" width="16" customWidth="1"/>`,
        report.months.length > 0,
      ),
    ),
  });
  files.push({ name: "xl/styles.xml", data: utf8(STYLES) });

  if (report.rows.length > 0) {
    overrides.push(
      `<Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`,
      `<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`,
    );
    files.push({
      name: "xl/charts/chart1.xml",
      data: utf8(
        barChartXml(
          "By realtor",
          lastRealtor,
          `Sites by realtor — ${report.periodLabel}`,
          "Sites booked",
          report.rows.map((row) => row.name),
          report.rows.map((row) => row.sites),
        ),
      ),
    });
    files.push({
      name: "xl/drawings/drawing1.xml",
      data: utf8(drawingXml(report.rows.length, "Realtor chart")),
    });
    files.push({
      name: "xl/worksheets/_rels/sheet1.xml.rels",
      data: utf8(
        rels([
          [
            "rId1",
            "http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing",
            "../drawings/drawing1.xml",
          ],
        ]),
      ),
    });
    files.push({
      name: "xl/drawings/_rels/drawing1.xml.rels",
      data: utf8(
        rels([
          [
            "rId1",
            "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart",
            "../charts/chart1.xml",
          ],
        ]),
      ),
    });
  }

  if (report.months.length > 0) {
    overrides.push(
      `<Override PartName="/xl/charts/chart2.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`,
      `<Override PartName="/xl/drawings/drawing2.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`,
    );
    files.push({
      name: "xl/charts/chart2.xml",
      data: utf8(
        columnChartXml(
          report.months.length + 1,
          `Sites by month — ${report.periodLabel}`,
          report.months.map((month) => month.key),
          report.months.map((month) => month.sites),
        ),
      ),
    });
    files.push({
      name: "xl/drawings/drawing2.xml",
      data: utf8(drawingXml(report.months.length, "Month chart")),
    });
    files.push({
      name: "xl/worksheets/_rels/sheet3.xml.rels",
      data: utf8(
        rels([
          [
            "rId1",
            "http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing",
            "../drawings/drawing2.xml",
          ],
        ]),
      ),
    });
    files.push({
      name: "xl/drawings/_rels/drawing2.xml.rels",
      data: utf8(
        rels([
          [
            "rId1",
            "http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart",
            "../charts/chart2.xml",
          ],
        ]),
      ),
    });
  }

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="By realtor" sheetId="1" r:id="rId1"/>
    <sheet name="Bookings" sheetId="2" r:id="rId2"/>
    <sheet name="By month" sheetId="3" r:id="rId3"/>
  </sheets>
  <calcPr fullCalcOnLoad="1"/>
</workbook>`;

  files.push({ name: "xl/workbook.xml", data: utf8(workbook) });
  files.push({ name: "xl/_rels/workbook.xml.rels", data: utf8(rels(workbookRels)) });
  files.push({
    name: "_rels/.rels",
    data: utf8(
      rels([
        [
          "rId1",
          "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",
          "xl/workbook.xml",
        ],
      ]),
    ),
  });

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${overrides.join("\n  ")}
</Types>`;
  files.push({ name: "[Content_Types].xml", data: utf8(contentTypes) });

  return zipStore(files);
}

export function realtorExportFilename(periodLabel: string): string {
  const slug = periodLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `uk-square-realtors-${slug || "report"}.xlsx`;
}
