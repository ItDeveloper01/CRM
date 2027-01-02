// Release V9 · Operations quote requests (2026-12-26). Shown by DashboardWrapper for the Operations department;
// the vertical (FIT Domestic, FIT International...) is chosen in the dashboard header.
import { useState } from "react";
import { useGetSessionUser } from "../../SessionContext";
import DashboardViewToggle from "../DashboardCommonComponents/DashboardViewToggle";
import OperationsQuotes from "../../OperationsQuotes/OperationsQuotes";
import { usePermission } from "../../utils/UserPermissionMapper";

const OperationDashboard = ({ category }) => {
  const { user } = useGetSessionUser();
  const { hasPermission } = usePermission();
  // The team view opens first: a manager's own list is usually empty
  const [viewMode, setViewMode] = useState("team");
  const verticalName = category?.verticalName || "";
  // From the Permission Mapping screen, read at login; the server checks it again
  const canViewTeam = ["ViewAll", "ViewTeam"].some((name) => hasPermission(`Operations.${verticalName}.QuoteRequests.${name}`));
  const isTeam = canViewTeam && viewMode === "team";

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      <DashboardViewToggle canViewTeamDashboard={canViewTeam} viewMode={viewMode} setViewMode={setViewMode} />
      {verticalName.startsWith("FIT") ? (
        <OperationsQuotes
          key={`${category.verticalId}-${isTeam}`}
          isTeam={isTeam}
          verticleId={category.verticalId}
          verticalName={verticalName}
          token={user?.token}
        />
      ) : (
        <p className="py-16 text-center text-gray-600">Quote requests for {verticalName || "this vertical"} are not available yet. Choose FIT Domestic or FIT International above.</p>
      )}
    </div>
  );
};

export default OperationDashboard;
