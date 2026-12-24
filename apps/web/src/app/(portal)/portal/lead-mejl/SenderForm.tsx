"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { useLocale } from "@/i18n/locale-context";
import { outreach } from "@/i18n/dictionaries/outreach";
import { tFill } from "@/i18n/format";
import { Modal, btn, field } from "./Modal";
import type { Sender } from "./types";

const FIELDS = [
  "[Förnamn]",
  "[Föreningsnamn]",
  "[Antal säljande medlemmar]",
  "[Försäljning per medlem]",
  "[Total försäljning]",
  "[Framräknad behållning]",
  "[kort beskrivning av antagandena]",
  "[Se förslaget för Föreningsnamn]",
  "[Avsändare]",
  "[Titel]",
  "[Telefonnummer]",
  "[E-postadress]",
];

export function SenderForm({
  sender,
  canManage,
  onClose,
  onSaved,
}: {
  sender: Sender | null;
  canManage: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { locale } = useLocale();
  const t = outreach[locale];
  const [name, setName] = useState(sender?.name ?? "");
  const [title, setTitle] = useState(sender?.title ?? "Föreningsrepresentant");
  const [phone, setPhone] = useState(sender?.phone ?? "");
  const [email, setEmail] = useState(sender?.email ?? "");
  const [dailyCap, setDailyCap] = useState(String(sender?.dailyCap ?? 40));
  const [userEmail, setUserEmail] = useState("");
  const [subjectTemplate, setSubjectTemplate] = useState(sender?.subjectTemplate ?? "");
  const [bodyTemplate, setBodyTemplate] = useState(sender?.bodyTemplate ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setBusy(true);
    setError("");
    const cap = Number(dailyCap);
    const payload: Record<string, unknown> = {
      name,
      title,
      phone: phone.trim() || null,
      email,
      dailyCap: Number.isInteger(cap) ? cap : 40,
    };
    if (sender) {
      payload.subjectTemplate = subjectTemplate;
      payload.bodyTemplate = bodyTemplate;
    }
    if (canManage && userEmail.trim()) payload.userEmail = userEmail.trim();
    const { ok, data } = await apiFetch<{ sender?: { id: string }; error?: string }>(
      sender ? `/v1/outreach/senders/${sender.id}` : "/v1/outreach/senders",
      { method: sender ? "PATCH" : "POST", body: payload }
    );
    setBusy(false);
    if (!ok || !data.sender) {
      setError(data.error ?? t.saveFailed);
      return;
    }
    onSaved(data.sender.id);
  }

  return (
    <Modal title={sender ? tFill(t.senderEditTitle, { name: sender.name }) : t.newSender} onClose={onClose} wide>
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">{t.name}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={field} placeholder="Niclas Corse" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">{t.title}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">
              {t.senderEmail}
            </span>
            <input
              type="email"
              value={email}
              disabled={Boolean(sender) && !canManage}
              onChange={(e) => setEmail(e.target.value)}
              className={field}
              placeholder="niclas@roots.nu"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">{t.phone}</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={field} placeholder="070-123 45 67" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">{t.dailyCap}</span>
            <input
              inputMode="numeric"
              value={dailyCap}
              onChange={(e) => setDailyCap(e.target.value)}
              className={field}
              disabled={Boolean(sender) && !canManage}
            />
          </label>
          {canManage && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">
                {t.salesAccount}
              </span>
              <input
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                className={field}
                placeholder={sender?.userId ? t.linkedPlaceholder : t.loginPlaceholder}
              />
            </label>
          )}
        </div>

        {sender ? (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">{t.subjectLine}</span>
              <input value={subjectTemplate} onChange={(e) => setSubjectTemplate(e.target.value)} className={field} />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">{t.mailText}</span>
              <textarea
                value={bodyTemplate}
                onChange={(e) => setBodyTemplate(e.target.value)}
                rows={20}
                className={`${field} font-mono text-[12.5px] leading-relaxed`}
              />
            </label>
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                {t.autoFields}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {FIELDS.map((f) => (
                  <code key={f} className="rounded-md bg-muted px-1.5 py-0.5 text-[11.5px] text-foreground">
                    {f}
                  </code>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t.newSenderHint}
          </p>
        )}

        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button type="button" className={btn.primary} disabled={busy} onClick={() => void save()}>
            {busy ? t.saving : t.save}
          </button>
          <button type="button" className={btn.ghost} onClick={onClose}>
            {t.cancel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
