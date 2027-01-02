// Release V9 · Operations quote requests (2026-12-26)
export const NOBODY = "-"; // assignedTo filter: requests nobody has
export const MAX_RATIO = 10; // QuoteDistributionRules.MaxRatio on the server

export const OPERATIONS_STATUS = {
  Requested: { label: "New", className: "bg-blue-50 text-blue-700" },
  InProgress: { label: "In progress", className: "bg-amber-50 text-amber-800" },
  QuestionSent: { label: "Waiting for sales", className: "bg-gray-100 text-gray-700" },
  PendingApproval: { label: "Waiting for approval", className: "bg-purple-50 text-purple-700" },
  QuoteReceived: { label: "Quote sent", className: "bg-green-50 text-green-700" },
};

export const SHARE_MODES = [
  { value: "TeamSize", label: "By team size", isTopOnly: true, hint: "A team with more available executives gets more, so every executive gets about the same number." },
  { value: "Equal", label: "Equal turns", hint: "One by one in this order: 1, 2, 3, 1, 2, 3. Given the moment a request arrives." },
  { value: "Ratio", label: "By ratio", hint: "A higher ratio gets more. 3 : 2 : 1 means 3 of every 6 requests go to the first person." },
  { value: "Manual", label: "Manual", hint: "Nothing is given automatically. New requests wait until somebody assigns them." },
];

const isSame = (a, b) => (a || "").toLowerCase() === (b || "").toLowerCase();

/** Settings between the managers, not of one team. */
export const isBetweenManagers = ({ managerId }) => !managerId;

/** A manager gets requests only with a team at work, and while on leave only when the teams go on. */
const canGet = (settings, m) => isBetweenManagers(settings) ? m.teamSize > 0 && (m.isAvailable || settings.keepTeams) : m.isAvailable;
const weightOf = (shareMode, m) => (shareMode === "TeamSize" ? m.teamSize : m.ratio);

/** What the balances depend on: when it changes, the server starts them again from 0. */
const ratioKey = ({ shareMode, keepTeams, members }) =>
  JSON.stringify([shareMode, Boolean(keepTeams), members.map((m) => [m.userId, m.ratio, m.isAvailable]).sort()]);

/**
 * The people who get the next requests, by the same rules as QuoteDistributionRules.cs on the server.
 * saved: the settings on the server, to know whether the balances start again.
 */
export const nextTurns = (settings, saved, count) => {
  const { shareMode, members } = settings;
  const turns = [];
  if (shareMode === "Equal") {
    let last = members.findIndex((m) => isSame(m.userId, settings.lastUserId));
    if (!members.some((m) => canGet(settings, m))) return turns;
    while (turns.length < count) {
      do { last = (last + 1) % members.length; } while (!canGet(settings, members[last]));
      turns.push(members[last]);
    }
  } else if (shareMode === "Ratio" || shareMode === "TeamSize") {
    const keepsBalance = ratioKey(settings) === ratioKey(saved);
    const sharing = members.filter((m) => canGet(settings, m) && weightOf(shareMode, m) > 0)
      .map((member) => ({ member, share: weightOf(shareMode, member), weight: keepsBalance ? member.currentWeight : 0 }));
    const total = sharing.reduce((sum, s) => sum + s.share, 0);
    if (!total) return turns;
    while (turns.length < count) {
      sharing.forEach((s) => { s.weight += s.share; });
      const next = sharing.reduce((best, s) => (s.weight > best.weight ? s : best));
      next.weight -= total;
      turns.push(next.member);
    }
  }
  return turns;
};

/** What the person who saves should know; it does not stop them, as a whole team can be on leave. */
export const distributionWarning = (settings) => {
  if (settings.shareMode === "Manual" || nextTurns(settings, settings, 1).length > 0) return "";
  return isBetweenManagers(settings)
    ? "No team can get requests now. New requests will wait until somebody assigns them."
    : "Nobody in this team can get requests now, so the team is skipped.";
};
