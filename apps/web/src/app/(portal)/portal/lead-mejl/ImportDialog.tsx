"use client";

import { useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useLocale } from "@/i18n/locale-context";
import { outreach } from "@/i18n/dictionaries/outreach";
import { tFill } from "@/i18n/format";
import { Modal, btn, field } from "./Modal";
import { numberFormat } from "./types";

type Field = "orgName" | "email" | "contactName" | "website" | "memberCount";
type Mapping = Record<Field, number | null>;
type SheetPreview = {
  name: string;
  rowCount: number;
  headers: string[];
  sample: string[][];
  mapping: Mapping;
};
type ImportResult = {
  created: number;
  updated: number;
  unchanged: number;
  skippedNoEmail: number;
  skippedNoName: number;
  duplicatesInFile: number;
  skippedDeclined: number;
};

const FIELDS = [
  { id: "orgName", label: "fieldClub", short: "fieldClub", required: true },
  { id: "email", label: "fieldEmail", short: "fieldEmail", required: true },
  { id: "contactName", label: "fieldContact", short: "fieldContact", required: false },
  { id: "website", label: "fieldWebsite", short: "fieldWebsiteShort", required: false },
  { id: "memberCount", label: "fieldMembers", short: "fieldMembers", required: false },
] as const;

async function toBase64(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < buf.length; i += 0x8000) {
    binary += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function ImportDialog({
  senderId,
  senderName,
  onClose,
  onDone,
}: {
  senderId: string;
  senderName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { locale } = useLocale();
  const t = outreach[locale];
  const [fileName, setFileName] = useState("");
  const [fileBase64, setFileBase64] = useState("");
  const [sheets, setSheets] = useState<SheetPreview[]>([]);
  const [sheetName, setSheetName] = useState("");
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);

  const sheet = sheets.find((s) => s.name === sheetName) ?? null;

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    setResult(null);
    if (!/\.xlsx$/i.test(file.name)) {
      setError(t.pickXlsx);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError(t.tooLarge);
      return;
    }
    setBusy(true);
    const b64 = await toBase64(file);
    const { ok, data } = await apiFetch<{ sheets?: SheetPreview[]; error?: string }>(
      `/v1/outreach/senders/${senderId}/import?preview=1`,
      { method: "POST", body: { fileBase64: b64 } }
    );
    setBusy(false);
    if (!ok || !data.sheets?.length) {
      setError(data.error ?? t.unreadable);
      return;
    }
    setFileName(file.name);
    setFileBase64(b64);
    setSheets(data.sheets);
    const first = data.sheets.find((s) => s.rowCount > 0) ?? data.sheets[0]!;
    setSheetName(first.name);
    setMapping(first.mapping);
  }

  function chooseSheet(name: string) {
    setSheetName(name);
    setMapping(sheets.find((s) => s.name === name)?.mapping ?? null);
  }

  async function runImport() {
    if (!mapping || !sheet) return;
    setBusy(true);
    setError("");
    const { ok, data } = await apiFetch<ImportResult & { error?: string }>(
      `/v1/outreach/senders/${senderId}/import`,
      { method: "POST", body: { fileBase64, sheet: sheet.name, mapping } }
    );
    setBusy(false);
    if (!ok) {
      setError(data.error ?? t.importFailed);
      return;
    }
    setResult(data);
    onDone();
  }

  const cell = (row: string[], f: Field) => {
    const i = mapping?.[f];
    return i === null || i === undefined ? "" : (row[i] ?? "");
  };

  return (
    <Modal title={tFill(t.importTitle, { name: senderName })} onClose={onClose} wide>
      {result ? (
        <div className="space-y-3 text-sm">
          <p className="text-base font-semibold text-foreground">{t.done}</p>
          <ul className="space-y-1 text-foreground">
            <li>{tFill(result.created === 1 ? t.resCreatedOne : t.resCreated, { n: result.created })}</li>
            {result.updated > 0 && <li>{tFill(result.updated === 1 ? t.resUpdatedOne : t.resUpdated, { n: result.updated })}</li>}
            {result.unchanged > 0 && <li>{tFill(result.unchanged === 1 ? t.resUnchangedOne : t.resUnchanged, { n: result.unchanged })}</li>}
            {result.skippedDeclined > 0 && <li>{tFill(result.skippedDeclined === 1 ? t.resDeclinedOne : t.resDeclined, { n: result.skippedDeclined })}</li>}
          </ul>
          {(result.skippedNoEmail > 0 || result.skippedNoName > 0 || result.duplicatesInFile > 0) && (
            <ul className="space-y-1 text-muted-foreground">
              {result.skippedNoEmail > 0 && <li>{tFill(result.skippedNoEmail === 1 ? t.resNoEmailOne : t.resNoEmail, { n: result.skippedNoEmail })}</li>}
              {result.skippedNoName > 0 && <li>{tFill(result.skippedNoName === 1 ? t.resNoNameOne : t.resNoName, { n: result.skippedNoName })}</li>}
              {result.duplicatesInFile > 0 && <li>{tFill(result.duplicatesInFile === 1 ? t.resDuplicatesOne : t.resDuplicates, { n: result.duplicatesInFile })}</li>}
            </ul>
          )}
          <div className="pt-2">
            <button type="button" className={btn.primary} onClick={onClose}>
              {t.close}
            </button>
          </div>
        </div>
      ) : !sheet ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {t.importIntro}
          </p>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border px-6 py-10 text-center hover:bg-muted/50">
            <Upload className="h-6 w-6 text-muted-foreground" aria-hidden />
            <span className="text-sm font-semibold text-foreground">
              {busy ? t.reading : t.chooseFile}
            </span>
            <span className="text-xs text-muted-foreground">
              {t.fileHint}
            </span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={busy}
              onChange={(e) => void pick(e.target.files?.[0])}
            />
          </label>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <FileSpreadsheet className="h-5 w-5 text-muted-foreground" aria-hidden />
            <span className="font-medium text-foreground">{fileName}</span>
            {sheets.length > 1 && (
              <label className="flex items-center gap-2">
                <span className="text-muted-foreground">{t.sheet}</span>
                <select value={sheetName} onChange={(e) => chooseSheet(e.target.value)} className={`${field} w-auto py-1.5`}>
                  {sheets.map((s) => (
                    <option key={s.name} value={s.name}>
                      {tFill(s.rowCount === 1 ? t.sheetRowsOne : t.sheetRows, { name: s.name, n: s.rowCount })}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <label key={f.id} className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t[f.label]}
                  {f.required && " *"}
                </span>
                <select
                  value={mapping?.[f.id] ?? ""}
                  onChange={(e) =>
                    setMapping((m) => m && { ...m, [f.id]: e.target.value === "" ? null : Number(e.target.value) })
                  }
                  className={field}
                >
                  <option value="">{f.required ? t.chooseColumn : t.noColumn}</option>
                  {sheet.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h || tFill(t.column, { n: i + 1 })}
                      {sheet.sample[0]?.[i] ? tFill(t.example, { value: sheet.sample[0][i]!.slice(0, 40) }) : ""}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl ring-1 ring-inset ring-border">
            <table className="w-full min-w-[560px] text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  {FIELDS.map((f) => (
                    <th key={f.id} className="px-3 py-2 font-semibold">
                      {t[f.short]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sheet.sample.map((row, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    {FIELDS.map((f) => (
                      <td key={f.id} className="max-w-[180px] truncate px-3 py-2 text-foreground">
                        {cell(row, f.id) || <span className="text-muted-foreground">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">
            {t.previewHint}
          </p>

          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btn.primary}
              disabled={busy || mapping?.orgName == null || mapping?.email == null}
              onClick={() => void runImport()}
            >
              {busy
                ? t.importing
                : tFill(sheet.rowCount === 1 ? t.importRowsOne : t.importRows, {
                    n: numberFormat(sheet.rowCount, locale),
                  })}
            </button>
            <button
              type="button"
              className={btn.ghost}
              onClick={() => {
                setSheets([]);
                setFileBase64("");
              }}
            >
              {t.anotherFile}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
