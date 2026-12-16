"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, MailPlus, ShieldOff } from "lucide-react";
import type { ElderRelationshipsBundle } from "@careos-saathi/shared-types";
import { NouveauButton, NouveauCard } from "@/components/nouveau";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { ApiClientError } from "@/lib/api-client";
import { useLanguage } from "@/lib/i18n/language-context";
import { identityService } from "@/services/identity.service";

interface RelationshipManagerProps {
  elderId: string;
  accessToken: string;
  canManageFamily: boolean;
  canManageCare: boolean;
}

export function RelationshipManager({
  elderId,
  accessToken,
  canManageFamily,
  canManageCare,
}: RelationshipManagerProps) {
  const { t } = useLanguage();
  const [bundle, setBundle] = useState<ElderRelationshipsBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [intendedRole, setIntendedRole] = useState<"FAMILY" | "CARETAKER">("FAMILY");
  const [relationship, setRelationship] = useState("daughter");
  const [permissionLevel, setPermissionLevel] = useState("VIEW_ONLY");
  const [devPreviewToken, setDevPreviewToken] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);

  const loadRelationships = useCallback(async () => {
    setLoading(true);
    try {
      const res = await identityService.getElderRelationships(elderId, accessToken);
      setBundle(res.data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setLoading(false);
    }
  }, [elderId, accessToken, t.common.unexpectedErrorBody]);

  useEffect(() => {
    void loadRelationships();
  }, [loadRelationships]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setDevPreviewToken(null);
    setInviting(true);
    try {
      const res = await identityService.createInvitation(
        elderId,
        {
          inviteeEmail: inviteEmail.trim(),
          intendedRole,
          relationship: intendedRole === "FAMILY" ? relationship.trim() : undefined,
          permissionLevel,
        },
        accessToken
      );
      setInviteEmail("");
      setFeedback(`${res.data.inviteeEmail} · ${res.data.intendedRole}`);
      if (res.data.devPreviewToken) {
        setDevPreviewToken(res.data.devPreviewToken);
      }
      await loadRelationships();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    } finally {
      setInviting(false);
    }
  }

  async function handleAction(fn: () => Promise<unknown>) {
    setError(null);
    setFeedback(null);
    try {
      await fn();
      await loadRelationships();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : t.common.unexpectedErrorBody);
    }
  }

  return (
    <NouveauCard className="space-y-6 p-6">
      <div>
        <h2 className="text-xl font-bold text-[#1c2526]">{t.dashboards.relationshipHeading}</h2>
        <p className="text-sm text-[#495858]">{t.dashboards.relationshipDescription}</p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#800020]/35 bg-[#fae8ec] p-3.5 text-sm text-[#800020]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="space-y-2 rounded-xl border border-[#808000]/40 bg-[#f4f6dc] p-3.5 text-sm text-[#3d4300]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{feedback}</p>
          </div>
          {devPreviewToken && (
            <p className="font-mono text-xs break-all">
              Development invitation token: {devPreviewToken}
            </p>
          )}
        </div>
      )}

      {loading ? (
        <div className="h-28 animate-pulse rounded-xl bg-[#f5f2dc]" />
      ) : (
        bundle && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <h3 className="text-base font-bold text-[#1c2526]">
                {t.dashboards.familyMembershipsTitle}
              </h3>
              {bundle.familyMemberships.length === 0 ? (
                <p className="text-sm text-[#495858]">{t.dashboards.familyMembershipsEmpty}</p>
              ) : (
                <ul className="space-y-2.5">
                  {bundle.familyMemberships.map((m) => (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5"
                    >
                      <div>
                        <p className="font-bold text-[#1c2526]">
                          {m.familyFullName ?? m.familyEmail ?? m.familyUserId}
                        </p>
                        <p className="text-sm text-[#495858]">
                          {m.relationship} · {m.permissionLevel}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            m.status === "ACTIVE"
                              ? "success"
                              : m.status === "PENDING"
                                ? "warning"
                                : "destructive"
                          }
                        >
                          {m.status}
                        </Badge>
                        {canManageFamily && m.status === "PENDING" && (
                          <NouveauButton
                            size="sm"
                            onClick={() =>
                              void handleAction(() =>
                                identityService.approveFamilyMembership(elderId, m.id, accessToken)
                              )
                            }
                          >
                            {t.common.approve}
                          </NouveauButton>
                        )}
                        {canManageFamily && m.status !== "REVOKED" && (
                          <NouveauButton
                            size="sm"
                            variant="destructive"
                            onClick={() =>
                              void handleAction(() =>
                                identityService.revokeFamilyMembership(elderId, m.id, accessToken)
                              )
                            }
                          >
                            <ShieldOff className="h-4 w-4" aria-hidden="true" />
                            <span>{t.common.revoke}</span>
                          </NouveauButton>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-base font-bold text-[#1c2526]">
                {t.dashboards.caretakerAssignmentsTitle}
              </h3>
              {bundle.caretakerAssignments.length === 0 ? (
                <p className="text-sm text-[#495858]">{t.dashboards.caretakerAssignmentsEmpty}</p>
              ) : (
                <ul className="space-y-2.5">
                  {bundle.caretakerAssignments.map((a) => (
                    <li
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] p-3.5"
                    >
                      <div>
                        <p className="font-bold text-[#1c2526]">
                          {a.caretakerFullName ?? a.caretakerEmail ?? a.caretakerUserId}
                        </p>
                        <p className="text-sm text-[#495858]">{a.permissionLevel}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={a.status === "ACTIVE" ? "success" : "destructive"}>
                          {a.status}
                        </Badge>
                        {canManageCare && a.status === "ACTIVE" && (
                          <NouveauButton
                            size="sm"
                            variant="destructive"
                            onClick={() =>
                              void handleAction(() =>
                                identityService.revokeCaretakerAssignment(
                                  elderId,
                                  a.id,
                                  accessToken
                                )
                              )
                            }
                          >
                            <ShieldOff className="h-4 w-4" aria-hidden="true" />
                            <span>{t.common.revoke}</span>
                          </NouveauButton>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )
      )}

      {canManageFamily && (
        <form
          onSubmit={(e) => void handleInvite(e)}
          className="space-y-4 border-t border-[#d6ceb0] pt-5"
        >
          <h3 className="text-base font-bold text-[#1c2526]">{t.dashboards.sendInvitationTitle}</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">{t.dashboards.inviteeEmailLabel}</Label>
              <Input
                id="invite-email"
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-role">{t.dashboards.inviteRoleLabel}</Label>
              <Select
                id="invite-role"
                value={intendedRole}
                onChange={(e) => {
                  const nextRole = e.target.value as "FAMILY" | "CARETAKER";
                  setIntendedRole(nextRole);
                  setPermissionLevel("VIEW_ONLY");
                }}
              >
                <option value="FAMILY">FAMILY</option>
                <option value="CARETAKER">CARETAKER</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-permission">{t.dashboards.permissionLevelLabel}</Label>
              <Select
                id="invite-permission"
                value={permissionLevel}
                onChange={(e) => setPermissionLevel(e.target.value)}
              >
                <option value="VIEW_ONLY">VIEW_ONLY</option>
                {intendedRole === "FAMILY" ? (
                  <>
                    <option value="CARE_MANAGER">CARE_MANAGER</option>
                    <option value="FULL_GUARDIAN">FULL_GUARDIAN</option>
                  </>
                ) : (
                  <option value="CARE_ASSISTANT">CARE_ASSISTANT</option>
                )}
              </Select>
            </div>

            {intendedRole === "FAMILY" && (
              <div className="space-y-1.5">
                <Label htmlFor="invite-relationship">{t.onboarding.relationshipLabel}</Label>
                <Input
                  id="invite-relationship"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                />
              </div>
            )}
          </div>

          <NouveauButton type="submit" disabled={inviting}>
            <MailPlus className="h-4 w-4" aria-hidden="true" />
            <span>
              {inviting
                ? t.dashboards.creatingInvitationButton
                : t.dashboards.createInvitationButton}
            </span>
          </NouveauButton>

          {bundle && bundle.invitations.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-sm font-bold text-[#1c2526]">
                {t.dashboards.recentInvitationsTitle}
              </p>
              <ul className="space-y-2">
                {bundle.invitations.map((inv) => {
                  const statusLabel = inv.revokedAt
                    ? "REVOKED"
                    : inv.acceptedAt
                      ? "ACCEPTED"
                      : "PENDING";
                  return (
                    <li
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d6ceb0] bg-[#fffff0] px-3.5 py-2.5 text-sm"
                    >
                      <span>
                        <strong>{inv.inviteeEmail}</strong> · {inv.intendedRole} (
                        {inv.permissionLevel})
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            statusLabel === "ACCEPTED"
                              ? "success"
                              : statusLabel === "PENDING"
                                ? "info"
                                : "destructive"
                          }
                        >
                          {statusLabel}
                        </Badge>
                        {statusLabel === "PENDING" && (
                          <NouveauButton
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void handleAction(() =>
                                identityService.revokeInvitation(inv.id, accessToken)
                              )
                            }
                          >
                            {t.common.revoke}
                          </NouveauButton>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </form>
      )}
    </NouveauCard>
  );
}
