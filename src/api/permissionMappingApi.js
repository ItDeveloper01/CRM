// Release V8 · Permission Mapping screen (2026-12-22)
// Backend: GirikandHolidays/Controllers/RBAC/PermissionMappingController.cs
// (only users whose role has the Admin › Permission Mapping menu may call it).
import config from "../config";

const PERMISSION_MAPPING_URL = `${config.apiUrl}/PermissionMapping`;

async function request(path, token, signal, body) {
  if (!token) throw new Error("Please log in again to open Permission Mapping.");

  const response = await fetch(`${PERMISSION_MAPPING_URL}${path}`, {
    signal,
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    const message =
      parsed?.detail ||
      parsed?.title ||
      (typeof parsed === "string" ? parsed : "") ||
      text ||
      (response.status === 403
        ? "You do not have access to Permission Mapping."
        : `Permission Mapping request failed (${response.status}).`);
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

/** One entry per module of CRMMaster.PermissionMaster: [{ moduleName, permissionCount }]. */
export function getPermissionModules(token, signal) {
  return request("/GetPermissionModules", token, signal);
}

/** { moduleName, roles: [{id, roleName}], permissions: [{id, permissionName, description}], ticks: [{roleId, permissionId}] } */
export function getRolePermissionsForModule(moduleName, token, signal) {
  return request(`/GetRolePermissionsForModule?moduleName=${encodeURIComponent(moduleName)}`, token, signal);
}

/** Saves the full set of ticks wanted for one module; returns { added, removed, grid }. */
export function saveRolePermissionsForModule(moduleName, ticks, token) {
  return request("/SaveRolePermissionsForModule", token, undefined, { moduleName, ticks });
}
