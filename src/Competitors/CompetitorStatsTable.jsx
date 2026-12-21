// Release V8 · Competitor losses (2026-12-19): Analytics › Reason Stats, "Lost to competitors".
// Built from the same lost / postponed enquiries as the reason charts above it (same date range, same users),
// so the numbers always match: "Competitor" in the reason chart = the competitors listed here + "not recorded".
import { useEffect, useMemo, useState } from "react";
import { getCompetitorsForLostEnquiries } from "./competitorApi";
import "./Competitors.css";

const toRef = (row) => ({ categoryName: row?.categoryName, categoryId: row?.categoryId });
const percent = (part, whole) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");

/**
 * lostRows / postponedRows: the enquiries the screen shows. competitorReasonLost / ...Postponed: how many of them
 * have the reason "Competitor" (from the reason charts), to show those saved before the company was asked.
 */
export default function CompetitorStatsTable({ token, lostRows, postponedRows, competitorReasonLost = 0, competitorReasonPostponed = 0 }) {
  const [found, setFound] = useState(null);
  const [error, setError] = useState("");

  const enquiries = useMemo(
    () => [...(lostRows || []), ...(postponedRows || [])].map(toRef).filter((e) => e.categoryName && e.categoryId > 0),
    [lostRows, postponedRows],
  );
  const enquiryKey = useMemo(() => enquiries.map((e) => `${e.categoryName}:${e.categoryId}`).sort().join("|"), [enquiries]);

  useEffect(() => {
    if (!token) return undefined;
    if (!enquiries.length) {
      setFound([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setError("");
      getCompetitorsForLostEnquiries(enquiries, token, controller.signal)
        .then(setFound)
        .catch((loadError) => { if (loadError.name !== "AbortError") setError(loadError.message); });
    }, 250); // ticking several users quickly asks once
    return () => { clearTimeout(timer); controller.abort(); };
    // enquiryKey stands for enquiries (same list = same key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enquiryKey, token]);

  const rows = useMemo(() => {
    const byName = new Map();
    (found || []).forEach((f) => {
      const row = byName.get(f.competitor) || { name: f.competitor, onList: f.isOnList, lost: 0, postponed: 0 };
      if (String(f.lossStatus).toLowerCase() === "lost") row.lost += 1; else row.postponed += 1;
      byName.set(f.competitor, row);
    });
    return [...byName.values()]
      .map((r) => ({ ...r, total: r.lost + r.postponed }))
      .sort((x, y) => y.total - x.total || x.name.localeCompare(y.name));
  }, [found]);

  const totals = rows.reduce((t, r) => ({ lost: t.lost + r.lost, postponed: t.postponed + r.postponed }), { lost: 0, postponed: 0 });
  const notRecorded = {
    lost: Math.max(0, competitorReasonLost - totals.lost),
    postponed: Math.max(0, competitorReasonPostponed - totals.postponed),
  };
  const all = totals.lost + totals.postponed;
  const biggest = rows[0]?.total || 1;

  return (
    <section className="cs-card" aria-label="Lost to competitors">
      <div className="cs-head">
        <h3 className="cs-title">Lost to competitors</h3>
        <p className="cs-sub">Enquiries lost or postponed with the reason Competitor, by company. Same dates and users as the charts above.</p>
      </div>
      {error ? <p className="cp-error">{error}</p> : null}
      {found === null && !error ? <p className="cs-empty">Loading…</p> : null}
      {found !== null && !rows.length && !notRecorded.lost && !notRecorded.postponed ? (
        <p className="cs-empty">No enquiry in this period was lost or postponed to a competitor.</p>
      ) : null}
      {rows.length || notRecorded.lost || notRecorded.postponed ? (
        <div className="cs-table-box">
          <table className="cs-table">
            <thead>
              <tr>
                <th className="cs-num">#</th>
                <th>Competitor</th>
                <th className="cs-num">Lost</th>
                <th className="cs-num">Postponed</th>
                <th className="cs-num">Total</th>
                <th className="cs-share">Share</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.name}>
                  <td className="cs-num cs-serial">{i + 1}</td>
                  <td className="cs-name">
                    {r.name}
                    {!r.onList ? <em className="cd-auto" title="Typed by a user; joins the list after 3 uses">not on list yet</em> : null}
                  </td>
                  <td className="cs-num" data-label="Lost">{r.lost}</td>
                  <td className="cs-num" data-label="Postponed">{r.postponed}</td>
                  <td className="cs-num cs-total" data-label="Total">{r.total}</td>
                  <td className="cs-share" data-label="Share">
                    <span className="cs-bar"><span style={{ width: `${Math.round((r.total / biggest) * 100)}%` }} /></span>
                    <span className="cs-pct">{percent(r.total, all)}</span>
                  </td>
                </tr>
              ))}
              {notRecorded.lost || notRecorded.postponed ? (
                <tr className="cs-unknown">
                  <td className="cs-num cs-serial">–</td>
                  <td className="cs-name" title="Saved with the reason Competitor before the company was asked (before 19 Dec 2026)">
                    Company not recorded
                  </td>
                  <td className="cs-num" data-label="Lost">{notRecorded.lost}</td>
                  <td className="cs-num" data-label="Postponed">{notRecorded.postponed}</td>
                  <td className="cs-num cs-total" data-label="Total">{notRecorded.lost + notRecorded.postponed}</td>
                  <td className="cs-share" data-label="Share"><span className="cs-pct">older entries</span></td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr>
                <td className="cs-num" />
                <td className="cs-name">Total</td>
                <td className="cs-num" data-label="Lost">{totals.lost + notRecorded.lost}</td>
                <td className="cs-num" data-label="Postponed">{totals.postponed + notRecorded.postponed}</td>
                <td className="cs-num cs-total" data-label="Total">{all + notRecorded.lost + notRecorded.postponed}</td>
                <td className="cs-share" />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : null}
    </section>
  );
}
