// Release V8 · Permission Mapping screen (Admin › Permission Mapping, 2026-12-22)
// One tab per module (CRMMaster.PermissionMaster.ModuleName). Each tab: permissions as rows,
// active roles (CRMMaster.RoleMaster) as columns; a tick = a row in dbo.RolePermissionMapping.
// User exceptions (dbo.UserPermissionOverrides) are not managed here.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import {
  getPermissionModules,
  getRolePermissionsForModule,
  saveRolePermissionsForModule,
} from "../api/permissionMappingApi";
import "./PermissionMapping.css";

const tickKey = (roleId, permissionId) => `${roleId}-${permissionId}`;

/** "CallOutreach" -> "Call Outreach"; "CRM" stays "CRM". Names come from the master. */
const moduleLabel = (moduleName) => String(moduleName || "").replace(/([a-z0-9])([A-Z])/g, "$1 $2");

const ticksOf = (grid) => new Set((grid?.ticks || []).map((t) => tickKey(t.roleId, t.permissionId)));

/**
 * Column groups for the header: runs of roles with the same context, and inside each context
 * runs with the same department. The server sends the roles already in that order (masters' order).
 * Also returns, per role, which border it starts (a new context or a new department).
 */
function groupRoles(roles) {
  const contexts = [];
  const startsGroup = {};
  (roles || []).forEach((role) => {
    let context = contexts[contexts.length - 1];
    if (!context || context.id !== role.contextTypeId) {
      context = { id: role.contextTypeId, name: role.contextTypeName || "Other", departments: [], size: 0 };
      contexts.push(context);
      startsGroup[role.id] = "context";
    }
    let department = context.departments[context.departments.length - 1];
    const departmentId = role.departmentId ?? null;
    if (!department || department.id !== departmentId) {
      department = { id: departmentId, name: role.departmentName || "", size: 0 };
      context.departments.push(department);
      if (!startsGroup[role.id]) startsGroup[role.id] = "department";
    }
    department.size += 1;
    context.size += 1;
  });
  contexts.forEach((context) => {
    context.hasDepartments = context.departments.some((department) => department.name);
  });
  return { contexts, startsGroup, hasDepartments: contexts.some((context) => context.hasDepartments) };
}

const groupClass = (kind) => (kind === "context" ? "pm-context-start" : kind === "department" ? "pm-department-start" : undefined);

export default function PermissionMapping() {
  const { user } = useGetSessionUser();
  const token = user?.token;
  const { showMessage } = useMessageBox();

  const [modules, setModules] = useState([]);
  const [modulesError, setModulesError] = useState("");
  const [activeModule, setActiveModule] = useState("");
  const [grids, setGrids] = useState({}); // moduleName -> grid from the server
  const [drafts, setDrafts] = useState({}); // moduleName -> Set of tick keys being edited
  const [loadingModule, setLoadingModule] = useState("");
  const [gridError, setGridError] = useState("");
  const [saving, setSaving] = useState(false);

  // Modules (tabs)
  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    getPermissionModules(token, controller.signal)
      .then((list) => {
        setModules(list || []);
        setActiveModule((current) => current || list?.[0]?.moduleName || "");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setModulesError(error.message);
      });
    return () => controller.abort();
  }, [token]);

  // Grid of the open tab (once; kept while switching tabs so unsaved ticks are not lost)
  useEffect(() => {
    if (!token || !activeModule || grids[activeModule]) return undefined;
    const controller = new AbortController();
    setLoadingModule(activeModule);
    setGridError("");
    getRolePermissionsForModule(activeModule, token, controller.signal)
      .then((grid) => {
        setGrids((current) => ({ ...current, [activeModule]: grid }));
        setDrafts((current) => ({ ...current, [activeModule]: ticksOf(grid) }));
      })
      .catch((error) => {
        if (error.name !== "AbortError") setGridError(error.message);
      })
      .finally(() => setLoadingModule((current) => (current === activeModule ? "" : current)));
    return () => controller.abort();
  }, [token, activeModule, grids]);

  // Number of unsaved changes per module (for the tab title and the Save button)
  const changeCounts = useMemo(() => {
    const counts = {};
    Object.entries(drafts).forEach(([moduleName, draft]) => {
      const saved = ticksOf(grids[moduleName]);
      let changes = 0;
      draft.forEach((key) => { if (!saved.has(key)) changes += 1; });
      saved.forEach((key) => { if (!draft.has(key)) changes += 1; });
      counts[moduleName] = changes;
    });
    return counts;
  }, [drafts, grids]);

  const grid = grids[activeModule];
  const draft = drafts[activeModule];
  const savedTicks = useMemo(() => ticksOf(grid), [grid]);
  const changes = changeCounts[activeModule] || 0;
  const roleGroups = useMemo(() => groupRoles(grid?.roles), [grid]);

  const toggle = useCallback((roleId, permissionId) => {
    if (saving) return;
    setDrafts((current) => {
      const next = new Set(current[activeModule]);
      const key = tickKey(roleId, permissionId);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return { ...current, [activeModule]: next };
    });
  }, [activeModule, saving]);

  const discard = () => {
    setDrafts((current) => ({ ...current, [activeModule]: ticksOf(grid) }));
  };

  const save = async () => {
    if (!grid || !changes || saving) return;
    setSaving(true);
    try {
      const ticks = [...draft].map((key) => {
        const [roleId, permissionId] = key.split("-").map(Number);
        return { roleId, permissionId };
      });
      const result = await saveRolePermissionsForModule(activeModule, ticks, token);
      setGrids((current) => ({ ...current, [activeModule]: result.grid }));
      setDrafts((current) => ({ ...current, [activeModule]: ticksOf(result.grid) }));
      showMessage(
        `${moduleLabel(activeModule)} permissions saved (${result.added} given, ${result.removed} taken away). Users get the change when they next log in.`,
        MESSAGE_TYPES.INFO,
      );
    } catch (error) {
      showMessage(error.message || "Could not save the permissions.", MESSAGE_TYPES.ERROR);
    } finally {
      setSaving(false);
    }
  };

  if (modulesError) {
    return (
      <div className="permission-mapping">
        <div className="permission-mapping-empty" role="alert">{modulesError}</div>
      </div>
    );
  }

  return (
    <div className="permission-mapping">
      <header className="permission-mapping-header">
        <h1>Permission Mapping</h1>
        <p>Choose what each role may do in each module.</p>
        <div role="tablist" aria-label="Permission modules" className="permission-mapping-tabs">
          {modules.map(({ moduleName }) => (
            <button
              key={moduleName}
              type="button"
              role="tab"
              aria-selected={activeModule === moduleName}
              className={`permission-mapping-tab${activeModule === moduleName ? " is-active" : ""}`}
              onClick={() => setActiveModule(moduleName)}
              title={changeCounts[moduleName] ? `${changeCounts[moduleName]} unsaved changes` : undefined}
            >
              {moduleLabel(moduleName)}
              {changeCounts[moduleName] ? ` (${changeCounts[moduleName]})` : ""}
            </button>
          ))}
        </div>
      </header>

      <section className="permission-mapping-body" role="tabpanel" aria-label={moduleLabel(activeModule)}>
        <div className="permission-mapping-toolbar">
          <h2>By role</h2>
          <div className="permission-mapping-actions">
            <button type="button" className="pm-button" onClick={discard} disabled={!changes || saving}>
              Discard
            </button>
            <button type="button" className="pm-button is-primary" onClick={save} disabled={!changes || saving}>
              {saving ? "Saving…" : changes ? `Save (${changes} ${changes === 1 ? "change" : "changes"})` : "Save"}
            </button>
          </div>
        </div>

        {gridError && <div className="permission-mapping-empty" role="alert">{gridError}</div>}
        {!grid && !gridError && (
          <div className="permission-mapping-empty">{loadingModule ? "Loading permissions…" : "Choose a module."}</div>
        )}

        {grid && draft && (
          <div className="permission-mapping-grid-wrap">
            <table className="permission-mapping-grid">
              <thead>
                {/* Row 1: context (Functional, Executive…); row 2: department (Sales, Operations…); row 3: roles */}
                <tr className="pm-head-context">
                  <th scope="col" className="pm-permission-col" rowSpan={roleGroups.hasDepartments ? 3 : 2}>Permission</th>
                  {roleGroups.contexts.map((context) => (
                    <th
                      key={`c-${context.id}`}
                      scope="colgroup"
                      colSpan={context.size}
                      rowSpan={roleGroups.hasDepartments && !context.hasDepartments ? 2 : 1}
                      className="pm-context-start"
                    >
                      {context.name}
                    </th>
                  ))}
                </tr>
                {roleGroups.hasDepartments && (
                  <tr className="pm-head-department">
                    {roleGroups.contexts.filter((context) => context.hasDepartments).flatMap((context) =>
                      context.departments.map((department, index) => (
                        <th
                          key={`d-${context.id}-${department.id ?? "none"}`}
                          scope="colgroup"
                          colSpan={department.size}
                          className={index === 0 ? "pm-context-start" : "pm-department-start"}
                        >
                          {department.name || "No department"}
                        </th>
                      )))}
                  </tr>
                )}
                <tr className={roleGroups.hasDepartments ? "pm-head-role" : "pm-head-role is-second"}>
                  {grid.roles.map((role) => (
                    <th scope="col" key={role.id} className={groupClass(roleGroups.startsGroup[role.id])}>{role.roleName}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.permissions.map((permission) => (
                  <tr key={permission.id}>
                    <th scope="row" className="pm-permission-col">
                      <span className="pm-permission-name">{permission.permissionName}</span>
                      {permission.description && <span className="pm-permission-description">{permission.description}</span>}
                    </th>
                    {grid.roles.map((role) => {
                      const key = tickKey(role.id, permission.id);
                      const checked = draft.has(key);
                      const changed = checked !== savedTicks.has(key);
                      return (
                        <td
                          key={role.id}
                          className={[changed ? "is-changed" : "", groupClass(roleGroups.startsGroup[role.id]) || ""].join(" ").trim() || undefined}
                        >
                          {/* the whole cell is the click target */}
                          <label className="pm-tick">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={saving}
                              onChange={() => toggle(role.id, permission.id)}
                              aria-label={`${role.roleName}: ${permission.permissionName}`}
                            />
                          </label>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="permission-mapping-note">
          Highlighted boxes are changed but not saved yet. Users get a change when they next log in.
        </p>
      </section>
    </div>
  );
}
