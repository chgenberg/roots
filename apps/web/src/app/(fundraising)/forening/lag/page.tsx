"use client";

import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { absoluteLocaleUrl } from "@/i18n/paths";
import { LocaleLink } from "@/components/locale-link";

import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Copy,
  Users,
  CheckCircle2,
  Loader2,
  Plus,
  Mail,
  Pencil,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { apiFetch, rootsFetch } from "@/lib/api";

import { getBrowserApiBase } from "@/lib/api-base";
import { formatKr, pluralSv } from "@/lib/format";
import { getPublicSiteUrl } from "@/lib/site-url";
import { AssociationInvitesCard } from "@/components/association-invites-card";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import {
  fetchAssociationOverview,
  type CampaignPhase,
} from "@/lib/association-overview";

const API_URL = getBrowserApiBase();

interface Team {
  id: string;
  name: string;
  memberCount: number;
  totalSalesOre: number;
  orderCount: number;
  inviteToken?: string | null;
}

interface Campaign {
  id: string;
  name: string;
  status: string;
  phase: CampaignPhase;
}

interface NewInvite {
  token: string;
  teamName: string;
  campaignId: string;
  /** Adressen inbjudan mejlats till, eller mejlas till när föreningen är godkänd. */
  sentTo?: string;
  queuedTo?: string;
}

export default function TeamsManagementPage() {
  const { locale, href } = useLocale();
  const t = fundraisingPages.teams[locale];
  const c = fundraisingPages.common[locale];
  const phases = associationFinance.phases[locale];
  const pendingCopy = associationFinance.teamsPending[locale];
  const dateLocale = appCommon[locale].dateLocale;

  const [teams, setTeams] = useState<Team[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [newTeamName, setNewTeamName] = useState("");
  const [newCampaignId, setNewCampaignId] = useState("");
  const [newInvitedEmail, setNewInvitedEmail] = useState("");
  const [createdInvite, setCreatedInvite] = useState<NewInvite | null>(null);
  // Ökas när en inbjudan skapats, så att listan över inbjudningar laddas om.
  const [invitesVersion, setInvitesVersion] = useState(0);
  // Lag som väntar på sin lagledare. Laget finns först när hen tagit emot inbjudan.
  const [pendingInvites, setPendingInvites] = useState(0);

  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [savingName, setSavingName] = useState(false);

  const { toast } = useToast();

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!renaming || savingName) return;
    const name = renaming.name.trim();
    if (name.length < 2) {
      toast(t.teamNameMin, "error");
      return;
    }
    setSavingName(true);
    try {
      const res = await apiFetch<{ name?: string; error?: string }>(
        `/v1/association/teams/${renaming.id}`,
        { method: "PATCH", body: { name, locale } }
      );
      if (!res.ok) {
        toast(res.data?.error || pendingCopy.renameFailed, "error");
        return;
      }
      const saved = res.data.name ?? name;
      setTeams((list) => list.map((x) => (x.id === renaming.id ? { ...x, name: saved } : x)));
      setRenaming(null);
      setInvitesVersion((v) => v + 1);
      toast(pendingCopy.renamed, "success");
    } catch {
      toast(c.networkError, "error");
    } finally {
      setSavingName(false);
    }
  }

  async function loadData() {
    try {
      const [res, overview] = await Promise.all([
        rootsFetch(`${API_URL}/v1/dashboard/association`),
        fetchAssociationOverview(),
      ]);
      if (res.ok) {
        const data = await res.json();
        const list = (data.teams || []) as Team[];
        // Nya lag läggs i kampanjen som föreningens övriga sidor handlar om,
        // även när den väntar på godkännandet. Avslutade kampanjer tar inte
        // emot nya lag.
        const open = (overview?.campaigns ?? []).filter(
          (camp) => camp.status === "ACTIVE" || camp.status === "DRAFT"
        );
        setCampaigns(open);
        const current = open.find((camp) => camp.id === overview?.currentCampaignId) ?? open[0];
        if (current && !newCampaignId) setNewCampaignId(current.id);

        const withTokens = await Promise.all(
          list.map(async (team) => {
            if (team.inviteToken) return team;
            const tokRes = await rootsFetch(
              `${API_URL}/v1/dashboard/team/${team.id}/invite-token`
            );
            if (!tokRes.ok) return team;
            const tok = (await tokRes.json()) as { inviteToken?: string | null };
            return { ...team, inviteToken: tok.inviteToken ?? null };
          })
        );
        setTeams(withTokens);
      } else {
        setError(t.loadFailed);
      }
    } catch {
      setError(c.networkError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function copyInviteLink(token: string, isLeader: boolean) {
    const url = absoluteLocaleUrl(
      getPublicSiteUrl(),
      isLeader
        ? `/registrera/lagansvarig/${token}`
        : `/registrera/saljare/${token}`,
      locale
    );
    try {
      await navigator.clipboard.writeText(url);
      setCopiedToken(token);
      setTimeout(() => setCopiedToken(null), 2000);
    } catch {
      toast(c.copyLinkFailed, "error");
    }
  }

  async function handleCreateInvite() {
    if (!newTeamName.trim() || newTeamName.trim().length < 2) {
      toast(t.teamNameMin, "error");
      return;
    }
    if (!newCampaignId) {
      toast(t.selectCampaignError, "error");
      return;
    }
    if (
      newInvitedEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newInvitedEmail.trim())
    ) {
      toast(t.invalidEmail, "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        token?: string;
        teamName?: string;
        campaignId?: string;
        emailSent?: boolean;
        emailQueued?: boolean;
        error?: string;
      }>("/v1/association/team-invites", {
        method: "POST",
        body: {
          campaignId: newCampaignId,
          teamName: newTeamName.trim(),
          invitedEmail: newInvitedEmail.trim() || undefined,
        },
      });
      if (res.ok && res.data?.token) {
        setCreatedInvite({
          token: res.data.token,
          teamName: res.data.teamName ?? newTeamName.trim(),
          campaignId: res.data.campaignId ?? newCampaignId,
          sentTo: res.data.emailSent ? newInvitedEmail.trim() : undefined,
          queuedTo: res.data.emailQueued ? newInvitedEmail.trim() : undefined,
        });
        setInvitesVersion((v) => v + 1);
        toast(
          newInvitedEmail.trim() && res.data.emailSent === false && !res.data.emailQueued
            ? t.inviteCreatedNoEmail
            : t.inviteCreated,
          "success"
        );
      } else {
        toast(res.data?.error || t.inviteFailed, "error");
      }
    } catch {
      toast(c.networkError, "error");
    } finally {
      setSubmitting(false);
    }
  }

  function closeDialog() {
    setDialogOpen(false);
    setNewTeamName("");
    setNewInvitedEmail("");
    setCreatedInvite(null);
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          {c.retry}
        </Button>
      </div>
    );
  }

  const leaderInviteUrl = createdInvite
    ? absoluteLocaleUrl(
        getPublicSiteUrl(),
        `/registrera/lagansvarig/${createdInvite.token}`,
        locale
      )
    : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t.title}</h1>
          <p className="text-sm text-muted-foreground">
            {t.subtitle}
          </p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          {t.createTeam}
        </Button>
      </div>

      <AssociationInvitesCard reloadKey={invitesVersion} onLoaded={setPendingInvites} />

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
        </div>
      ) : teams.length === 0 && pendingInvites > 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <Users className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">{pendingCopy.title}</p>
            <p className="max-w-md text-pretty text-sm text-muted-foreground">
              {tFill(pendingCopy.body, { n: pendingInvites })}
            </p>
          </CardContent>
        </Card>
      ) : teams.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12">
            <Users className="h-10 w-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {t.empty}
            </p>
            <Button variant="outline" onClick={() => setDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              {t.createFirst}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {teams.map((team) => {
            const inviteToken = team.inviteToken || "";
            const inviteUrl = inviteToken
              ? absoluteLocaleUrl(
                  getPublicSiteUrl(),
                  `/registrera/saljare/${inviteToken}`,
                  locale
                )
              : "";
            return (
              <Card key={team.id}>
                <CardContent className="p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      {renaming?.id === team.id ? (
                        <form onSubmit={saveName} className="flex flex-wrap items-center gap-2">
                          <Input
                            autoFocus
                            aria-label={t.teamName}
                            value={renaming.name}
                            maxLength={255}
                            onChange={(e) => setRenaming({ id: team.id, name: e.target.value })}
                            className="h-9 w-48"
                          />
                          <Button type="submit" size="sm" disabled={savingName}>
                            {savingName && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {c.save}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={savingName}
                            onClick={() => setRenaming(null)}
                          >
                            {c.cancel}
                          </Button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-1">
                          <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">{team.name}</h3>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-9 w-9 shrink-0 p-0"
                            onClick={() => setRenaming({ id: team.id, name: team.name })}
                            aria-label={tFill(pendingCopy.rename, { team: team.name })}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                      <div className="mt-1 flex flex-wrap gap-2">
                        <Badge variant="secondary" className="text-xs">
                          {pluralSv(team.memberCount, c.sellerSingular, c.sellerPlural)}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          {pluralSv(team.orderCount, c.orderSingular, c.orderPlural)}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          {formatKr(team.totalSalesOre, locale)}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                      {t.sellerInviteLink}
                    </p>
                    {inviteToken ? (
                      <div className="flex gap-2">
                        <Input
                          readOnly
                          aria-label={t.sellerInviteLink}
                          value={inviteUrl}
                          className="text-xs"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => copyInviteLink(inviteToken, false)}
                          aria-label={locale === "en" ? "Copy link" : "Kopiera länk"}
                        >
                          {copiedToken === inviteToken ? (
                            <CheckCircle2 className="h-4 w-4 text-success" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {t.inviteMissing}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={(o) => (o ? setDialogOpen(true) : closeDialog())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {!createdInvite
                ? t.createTeam
                : createdInvite.sentTo
                  ? t.dialogTitleSent
                  : createdInvite.queuedTo
                    ? t.dialogTitleQueued
                    : t.dialogTitleReady}
            </DialogTitle>
            <DialogDescription>
              {!createdInvite
                ? t.dialogDesc
                : createdInvite.sentTo
                  ? tFill(t.dialogDescSent, { email: createdInvite.sentTo })
                  : createdInvite.queuedTo
                    ? tFill(t.dialogDescQueued, { email: createdInvite.queuedTo })
                    : t.dialogDescReady}
            </DialogDescription>
          </DialogHeader>

          {createdInvite ? (
            <div className="space-y-4 px-6 py-2">
              <div className="rounded-lg border bg-brand-50 p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  {c.team}
                </p>
                <p className="mt-1 text-sm font-semibold">
                  {createdInvite.teamName}
                </p>
              </div>
              <div>
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  {t.inviteLink}
                </Label>
                <div className="mt-1 flex gap-2">
                  <Input
                    readOnly
                    aria-label={t.inviteLink}
                    value={leaderInviteUrl}
                    className="font-mono text-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyInviteLink(createdInvite.token, true)}
                    aria-label={locale === "en" ? "Copy link" : "Kopiera länk"}
                  >
                    {copiedToken === createdInvite.token ? (
                      <CheckCircle2 className="h-4 w-4 text-success" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                {!createdInvite.sentTo && !createdInvite.queuedTo && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t.inviteTip}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4 px-6 py-2">
              <div>
                <Label htmlFor="teamName">{t.teamName}</Label>
                <Input
                  id="teamName"
                  placeholder={t.teamNamePlaceholder}
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  maxLength={255}
                />
              </div>
              <div>
                <Label htmlFor="campaignId">{t.campaign}</Label>
                <select
                  id="campaignId"
                  value={newCampaignId}
                  onChange={(e) => setNewCampaignId(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="" disabled>
                    {t.selectCampaign}
                  </option>
                  {campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.phase !== "ONGOING" ? ` (${phases[c.phase]})` : ""}
                    </option>
                  ))}
                </select>
                {campaigns.length === 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.noCampaigns}
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="invitedEmail">
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5" />
                    {t.leaderEmail}
                  </span>
                </Label>
                <Input
                  id="invitedEmail"
                  type="email"
                  placeholder={t.leaderEmailPlaceholder}
                  value={newInvitedEmail}
                  onChange={(e) => setNewInvitedEmail(e.target.value)}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {t.leaderEmailHint}
                </p>
              </div>
            </div>
          )}

          <DialogFooter>
            {createdInvite ? (
              <Button
                onClick={() => {
                  closeDialog();
                  loadData();
                }}
              >
                {c.done}
              </Button>
            ) : (
              <>
                <Button
                  variant="outline"
                  onClick={closeDialog}
                  disabled={submitting}
                >
                  {c.cancel}
                </Button>
                <Button
                  onClick={handleCreateInvite}
                  disabled={submitting || campaigns.length === 0}
                >
                  {submitting && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {t.createInvite}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
