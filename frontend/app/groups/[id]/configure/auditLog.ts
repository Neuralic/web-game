// Audit log (Configure > Audit Logs): the filter's actions and the sentence shown for each entry. Every action the backend writes
// (backend/src/lib/groupAudit.ts, called from the group controllers) is listed here, so each one can be filtered and reads as
// words. Entries carry names (usernames, roles, groups, events, ads, items); an id is only ever the last resort.

export interface AuditLogEntry {
  action: string;
  details?: Record<string, any> | null;
}

/** The filter dropdown: action key -> label. Order = order shown. */
export const AUDIT_ACTIONS: Array<[string, string]> = [
  ["ban", "Ban"],
  ["unban", "Unban"],
  ["kick", "Kick"],
  ["payout", "Payout"],
  ["role_create", "Role Created"],
  ["role_update", "Role Updated"],
  ["role_delete", "Role Deleted"],
  ["member_role_change", "Member Role Changed"],
  ["member_join", "Member Joined"],
  ["member_leave", "Member Left"],
  ["join_accept", "Join Accepted"],
  ["join_reject", "Join Declined"],
  ["application_form_update", "Application Form Updated"],
  ["application_submit", "Application Submitted"],
  ["application_review", "Application Reviewed"],
  ["api_rank", "Ranked by API"],
  ["api_key_generate", "API Key Generated"],
  ["shout_update", "Shout"],
  ["group_create", "Group Created"],
  ["group_update", "Group Updated"],
  ["group_delete", "Group Deleted"],
  ["settings_update", "Settings Updated"],
  ["social_links_update", "Social Links Updated"],
  ["merge_from_roblox", "Merged from Roblox"],
  ["alliance_request", "Alliance Requested"],
  ["alliance_accept", "Alliance Accepted"],
  ["alliance_decline", "Alliance Declined"],
  ["alliance_remove", "Alliance Removed"],
  ["event_create", "Event Created"],
  ["event_delete", "Event Deleted"],
  ["ad_create", "Ad Created"],
  ["ad_update", "Ad Updated"],
  ["ad_delete", "Ad Deleted"],
  ["store_item_create", "Store Item Added"],
  ["store_item_delete", "Store Item Removed"],
  ["store_purchase", "Store Purchase"],
  ["wall_post_delete", "Wall Post Deleted"],
  ["wall_reply_delete", "Wall Reply Deleted"],
];

const SETTING_LABELS: Record<string, string> = {
  manualApproval: "join approval",
  verificationLevel: "verification level",
  accountAgeRequirement: "account age requirement",
  wallEnabled: "wall",
  wallPostPermission: "who can post on the wall",
};

const list = (values: unknown, labels: Record<string, string> = {}): string =>
  Array.isArray(values) ? values.map((v) => labels[String(v)] ?? String(v)).join(", ") : "";

const quoted = (value: unknown, fallback: string): string => (value ? `"${value}"` : fallback);

/** The details as plain values only: anything odd (null, a string, nested objects) is dropped, so a sentence can never break on it. */
function cleanDetails(raw: unknown): Record<string, any> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, any> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") out[key] = value;
    else if (Array.isArray(value)) out[key] = value.filter((v) => typeof v === "string" || typeof v === "number");
  }
  return out;
}

const actionInWords = (action: unknown): string =>
  typeof action === "string" && action.trim() ? action.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "Unrecognised entry";

/**
 * The sentence for one entry. It never throws: an entry that cannot be read becomes a plain line (the action in words), so one bad
 * entry cannot break the page. Unknown actions (a newer backend) read the same way.
 */
export function describeAuditEntry(log: AuditLogEntry): string {
  try {
    return buildSentence(log);
  } catch {
    return actionInWords(log?.action);
  }
}

function buildSentence(log: AuditLogEntry): string {
  const d = cleanDetails(log.details);
  // The person the action was about: the stored username. The backend marks a user that no longer exists (targetDeleted);
  // an id is never shown as a name.
  const hasUserId = !!(d.bannedUserId || d.unbannedUserId || d.kickedUserId || d.recipientUserId || d.targetUserId);
  const target = d.targetUsername || (d.targetDeleted ? "a deleted user" : hasUserId ? "a user" : null);
  switch (log.action) {
    case "ban": return `Banned ${target || "a user"}${d.reason ? ` (${d.reason})` : ""}`;
    case "unban": return `Unbanned ${target || "a user"}`;
    case "kick": return `Kicked ${target || "a user"}`;
    case "payout": return `Sent payout of ◈ ${d.amount ?? "?"} to ${target || "a user"}`;
    case "role_create": return `Created role ${quoted(d.roleName, "(unnamed)")}`;
    case "role_update": return d.roleName ? `Updated role "${d.roleName}"` : "Updated a role";
    case "role_delete": return d.roleName ? `Deleted role "${d.roleName}"` : "Deleted a role";
    case "member_role_change": return `Changed ${target || "a member"}'s role to ${d.roleName || "no role"}`;
    case "member_join": return `${target || "A user"} joined the group`;
    case "member_leave": return `${target || "A member"} left the group`;
    case "join_accept": return `Accepted ${target || "a user"}'s join request`;
    case "join_reject": return `Declined ${target || "a user"}'s join request`;
    case "application_form_update":
      return `Updated the application form (${d.questionCount ?? 0} question${d.questionCount === 1 ? "" : "s"}, ${d.isOpen === false ? "closed" : "open"}${d.roleName ? `, auto-rank ${d.roleName}` : ""})`;
    case "application_submit": return `${target || "A user"} applied to join`;
    case "application_review":
      return `${d.status === "accepted" ? "Accepted" : "Denied"} ${target || "a user"}'s application${d.status === "accepted" && d.roleName ? ` as ${d.roleName}` : ""}`;
    case "api_rank": return `Ranked ${target || "a user"} to ${d.roleName || "the auto-rank role"} through the API${d.newMember ? " (new member)" : ""}`;
    case "api_key_generate": return d.regenerated ? "Regenerated the API key" : "Created the API key";
    case "shout_update": return d.cleared ? "Cleared the group shout" : "Updated the group shout";
    case "group_create": return `Created the group${d.groupName ? ` "${d.groupName}"` : ""}`;
    case "group_update": return `Updated the group (${Array.isArray(d.fields) && d.fields.length ? d.fields.join(", ") : "settings"})`;
    case "group_delete": return `Deleted the group${d.groupName ? ` "${d.groupName}"` : ""}${d.via ? ` (${d.via})` : ""}`;
    case "settings_update": return `Changed group settings: ${list(d.fields, SETTING_LABELS) || "settings"}`;
    case "social_links_update": return `Updated social links${Array.isArray(d.fields) && d.fields.length ? `: ${d.fields.join(", ")}` : ""}`;
    case "merge_from_roblox": return `Merged the Roblox group${d.robloxGroupName ? ` "${d.robloxGroupName}"` : ""} into this group (${d.rolesImported ?? 0} role${d.rolesImported === 1 ? "" : "s"} imported)`;
    case "alliance_request": return `Sent an alliance request to ${quoted(d.allyGroupName, "another group")}`;
    case "alliance_accept": return `Accepted the alliance request from ${quoted(d.allyGroupName, "another group")}`;
    case "alliance_decline": return `Declined the alliance request from ${quoted(d.allyGroupName, "another group")}`;
    case "alliance_remove": return `Ended the alliance with ${quoted(d.allyGroupName, "another group")}`;
    case "event_create": return `Created event ${quoted(d.eventTitle, "(untitled)")}`;
    case "event_delete": return `Deleted event ${quoted(d.eventTitle, "(untitled)")}`;
    case "ad_create": return `Created ad ${quoted(d.adName, "(unnamed)")}`;
    case "ad_update": return `${d.status === "paused" ? "Paused" : "Resumed"} ad ${quoted(d.adName, "(unnamed)")}`;
    case "ad_delete": return `Deleted ad ${quoted(d.adName, "(unnamed)")}`;
    case "store_item_create": return `Added store item ${quoted(d.itemName, "(unnamed)")}${d.price !== undefined ? ` for ◈ ${d.price}` : ""}`;
    case "store_item_delete": return `Removed store item ${quoted(d.itemName, "(unnamed)")}`;
    case "store_purchase": return `Bought ${quoted(d.itemName, "a store item")}${d.price !== undefined ? ` for ◈ ${d.price}` : ""}`;
    case "wall_post_delete": return `Deleted a wall post by ${target || "a member"}`;
    case "wall_reply_delete": return `Deleted a wall reply by ${target || "a member"}`;
    default: return actionInWords(log.action);
  }
}
