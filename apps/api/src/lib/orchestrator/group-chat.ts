import {
  actionAllowedForDesk,
  defaultGateFor,
  deskKeyForRule,
  draftRuleFromText,
  isConductorAction,
  isConductorEvent,
} from "./conductor-catalog";
import { createDraftRule } from "./desk-chat";
import { deskBrainEnabled, thinkGroupTurn } from "./desk-brain";
import { guardDrafts } from "./desk-guard";
import {
  followUpForText,
  greetingForDesk,
  intakeFallback,
  localizeDesk,
  looksLikeAutomation,
  replyForDraft,
} from "./desks";
import {
  createRule,
  hasGroupGreeting,
  insertMessage,
  listDesks,
  listRulesForDesk,
  writeDeskTrace,
} from "./conductor-store";
import type { UiLocale } from "../ui-locale";

export async function ingestGroupChat(args: {
  userId: string;
  text?: string;
  greet?: boolean;
  locale?: UiLocale;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const locale = args.locale ?? "sv";
  const en = locale === "en";
  const text = args.text?.trim().slice(0, 400) ?? "";
  const stored = await listDesks();
  const desks = stored.map((d) => localizeDesk(d, locale));
  if (desks.length === 0) {
    return { status: 200, body: { ok: true, messages: [] } };
  }

  if (args.greet && !text) {
    if (await hasGroupGreeting()) {
      return { status: 200, body: { ok: true, messages: [] } };
    }
    const lead = desks[0];
    const rules = await listRulesForDesk(lead.id);
    const we = en ? "We are" : "Vi är";
    const reply = `${we} ${desks.map((d) => d.name).join(", ")}. ${greetingForDesk({
      locale,
      name: en ? "the group" : "gruppen",
      on: rules.filter((r) => r.enabled && r.approvedAt).length,
      waiting: rules.filter((r) => !r.approvedAt).length,
      titles: [],
    })}`;
    const message = await insertMessage({
      deskId: lead.id,
      thread: "group",
      role: "agent",
      text: reply,
    });
    return { status: 200, body: { ok: true, messages: [message] } };
  }

  if (!text) return { status: 400, body: { error: "TEXT_REQUIRED" } };

  await insertMessage({ thread: "group", role: "you", text });

  if (deskBrainEnabled()) {
    const brain = await thinkGroupTurn({
      desks: desks.map((d) => ({
        name: d.name,
        key: d.key,
        blurb: d.blurb,
        briefing: d.briefing,
      })),
      text,
      locale,
    });
    if (brain) {
      const guarded = guardDrafts(brain.drafts, locale);
      const usable = brain.ready && guarded.ok ? brain.drafts : [];
      if (brain.ready && !guarded.ok && brain.replies[0]) {
        brain.replies[0] = {
          ...brain.replies[0],
          text: `${brain.replies[0].text}\n\n${en ? "I did not add a draft." : "Jag lade inget utkast."} ${guarded.reason}`.slice(
            0,
            1600
          ),
        };
      }
      const messages = [];
      for (const line of brain.replies) {
        const speaker = desks.find((d) => d.name === line.name) ?? desks[0];
        messages.push(
          await insertMessage({
            deskId: speaker.id,
            thread: "group",
            role: "agent",
            text: line.text,
          })
        );
        await writeDeskTrace({
          deskId: speaker.id,
          deskKey: speaker.key,
          deskName: (stored.find((d) => d.id === speaker.id) ?? speaker).name,
          model: brain.model,
          tokens: brain.tokens,
          purpose: "task",
          outcome: !guarded.ok
            ? "blocked"
            : brain.ready && usable.length
              ? "draft"
              : brain.ready
                ? "ok"
                : "questions",
        });
      }
      let firstRule = null;
      for (const draft of usable) {
        const speaker = desks.find((d) => d.name === draft.name);
        if (!speaker) continue;
        const rule = await createDraftRule(
          speaker,
          args.userId,
          draft.title,
          draft,
          locale
        );
        firstRule ??= rule;
      }
      return { status: 200, body: { ok: true, messages, rule: firstRule } };
    }
  }

  const follow = followUpForText(text, locale);
  if (follow && !looksLikeAutomation(text, locale)) {
    const message = await insertMessage({
      deskId: desks[0].id,
      thread: "group",
      role: "agent",
      text: follow,
    });
    return { status: 200, body: { ok: true, messages: [message] } };
  }

  if (looksLikeAutomation(text, locale) || /när /.test(text.toLowerCase())) {
    const blocked = guardDrafts([{ title: text }], locale);
    if (!blocked.ok) {
      const message = await insertMessage({
        deskId: desks[0].id,
        thread: "group",
        role: "agent",
        text: `${en ? "I cannot take that on." : "Jag kan inte ta det."} ${blocked.reason}`,
      });
      return { status: 200, body: { ok: true, messages: [message] } };
    }
    const draft = draftRuleFromText(text, locale);
    const key = deskKeyForRule(draft.trigger, draft.action);
    const desk = desks.find((d) => d.key === key) ?? desks[0];
    let action = isConductorAction(draft.action) ? draft.action : "card.open";
    if (!actionAllowedForDesk(desk.key, desk.name, action)) action = "card.open";
    const trigger = isConductorEvent(draft.trigger)
      ? draft.trigger
      : "order.created";
    const rule = await createRule({
      title: draft.title,
      trigger,
      action,
      gate: defaultGateFor(action),
      createdBy: args.userId,
      deskId: desk.id,
      actionJson: JSON.stringify(draft.actionJson),
    });
    const message = await insertMessage({
      deskId: desk.id,
      thread: "group",
      role: "agent",
      text: `${desk.name}: ${replyForDraft({ title: rule.title, trigger, action, locale })}`,
    });
    return { status: 200, body: { ok: true, messages: [message], rule } };
  }

  const message = await insertMessage({
    deskId: desks[0].id,
    thread: "group",
    role: "agent",
    text: intakeFallback(en ? "the group" : "gruppen", text, undefined, locale),
  });
  return { status: 200, body: { ok: true, messages: [message] } };
}
