"use strict";

function validateCsv(text, limits) {
  if (!limits || Array.isArray(limits) || typeof limits !== "object" ||
      Object.values(limits).some(n => !Number.isSafeInteger(n) || n < 0)) {
    throw Error("Limits must be a JSON object mapping column names to nonnegative integers.");
  }
  const records = [];
  let row = [], field = "", mode = "start", line = 1, start = 1;
  text = text.replace(/^\uFEFF/, "");
  function endField() { row.push(field); field = ""; mode = "start"; }
  function endRow() {
    if (row.length || field || mode !== "start") endField();
    records.push([start, row]); row = []; start = line + 1;
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (mode === "quoted" && c === '"') {
      if (text[i + 1] === '"') { field += '"'; i++; }
      else mode = "closed";
    } else if (c === "\r" || c === "\n") {
      const newline = c === "\r" && text[i + 1] === "\n" ? c + text[++i] : c;
      if (mode === "quoted") field += newline;
      else endRow();
      line++;
    } else if (mode === "quoted") field += c;
    else if (c === ",") endField();
    else if (mode === "closed") throw Error(`Unexpected character after quote on line ${line}.`);
    else if (c === '"' && mode === "start") mode = "quoted";
    else { field += c; mode = "plain"; }
  }
  if (mode === "quoted") throw Error(`Unclosed quote in record on line ${start}.`);
  if (row.length || field || mode !== "start") endRow();

  const header = records.shift()?.[1];
  if (!header?.length || new Set(header).size !== header.length) {
    throw Error("CSV needs a nonempty, unique header.");
  }
  const missing = Object.keys(limits).filter(name => !header.includes(name));
  if (missing.length) throw Error("Missing columns: " + missing.join(", "));
  const issues = [];
  for (const [start, row] of records) {
    if (row.length !== header.length) {
      issues.push(`line ${start}: expected ${header.length} fields, got ${row.length}`);
      continue;
    }
    row.forEach((value, i) => {
      const name = header[i];
      if (!Object.hasOwn(limits, name)) return;
      const size = Array.from(value).length;
      if (size > limits[name]) issues.push(`line ${start}, column ${name}: ${size} characters exceeds ${limits[name]}`);
    });
  }
  return issues;
}

if (typeof module !== "undefined") module.exports = validateCsv;
if (typeof document !== "undefined") {
  const field = id => document.getElementById(id);
  function showResults(csv, limits) {
    const issues = validateCsv(csv, limits);
    field("csv-result").textContent = issues.length
      ? issues.slice(0, 100).join("\n") + (issues.length > 100 ? `\n… ${issues.length - 100} more` : "")
      : "No issues found for these checks.";
  }
  field("try-sample").addEventListener("click", () => {
    field("csv-limits").value = JSON.stringify({sku: 12, name: 30, note: 40});
    showResults("sku,name,note\nA-1,Widget,Short note\nB-2,Gadget,A very long marketing note that exceeds the note limit\nC-3,Broken row", JSON.parse(field("csv-limits").value));
  });
  field("check-csv").addEventListener("click", async () => {
    const button = field("check-csv");
    button.disabled = true;
    try {
      const file = field("csv-file").files[0];
      if (!file) throw Error("Choose a UTF-8 CSV file.");
      if (file.size > 2 * 1024 * 1024) throw Error("This demo supports files up to 2 MiB.");
      const csv = new TextDecoder("utf-8", {fatal: true}).decode(await file.arrayBuffer());
      showResults(csv, JSON.parse(field("csv-limits").value));
    } catch (error) {
      field("csv-result").textContent = "Could not check file: " + error.message;
    } finally {
      button.disabled = false;
    }
  });
}
