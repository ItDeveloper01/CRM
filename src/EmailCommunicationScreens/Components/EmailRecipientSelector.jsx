import React, { useMemo, useState } from "react";
import Select, { components } from "react-select";
import { Menu, MenuItem } from "@mui/material";
import { AlertTriangle, ArrowRightLeft, ListChecks, X } from "lucide-react";
import {
  compareUsersByStatus,
  getUserStatus,
  getUserStatusList,
  RECIPIENT_LABELS,
  RECIPIENT_TYPES,
  USER_STATUS_STYLES,
} from "./emailHtmlUtils";

// =====================================================================
// One recipient section (To, CC or BCC).
//
// - Searchable multi-select of CRM users (name, email, department,
//   vertical, role, branch), Active users first; other statuses are tagged.
//   Selected users are shown as removable chips.
// - "Add group" adds all users, all users of one status (Active, Inactive,
//   Suspended), or the users of a department, vertical, role, branch or gender
//   (from the CRM master data returned by the API).
// - A user can be in only one section: users already in another section
//   are shown disabled with the section name; click a chip to move it.
// =====================================================================

const buildUserMeta = (user) => {
  const assignments = user.assignments || [];
  const departments = [...new Set(assignments.map((a) => a.departmentName).filter(Boolean))];
  const roles = [...new Set(assignments.map((a) => a.roleName).filter(Boolean))];
  return [user.designation, departments.join(", "), roles.join(", "), user.branchName].filter(Boolean).join(" · ");
};

const selectStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: 42,
    borderRadius: 8,
    borderColor: state.isFocused ? "#3b82f6" : "#e5e7eb",
    boxShadow: state.isFocused ? "0 0 0 2px rgba(59,130,246,0.15)" : "none",
    "&:hover": { borderColor: state.isFocused ? "#3b82f6" : "#d1d5db" },
  }),
  valueContainer: (base) => ({ ...base, maxHeight: 132, overflowY: "auto", padding: "4px 8px" }),
  multiValue: (base) => ({ ...base, backgroundColor: "#eff6ff", borderRadius: 999, border: "1px solid #dbeafe" }),
  multiValueLabel: (base) => ({ ...base, color: "#1e40af", fontSize: 12, padding: "2px 2px 2px 8px", cursor: "pointer" }),
  multiValueRemove: (base) => ({ ...base, borderRadius: 999, color: "#3b82f6", ":hover": { backgroundColor: "#dbeafe", color: "#1d4ed8" } }),
  option: (base, state) => ({ ...base, opacity: state.isDisabled ? 0.55 : 1, fontSize: 13 }),
  menu: (base) => ({ ...base, zIndex: 40 }),
  menuPortal: (base) => ({ ...base, zIndex: 1400 }),
};

const groupSelectStyles = {
  control: (base) => ({ ...base, minHeight: 32, height: 32, borderRadius: 8, borderColor: "#e5e7eb", fontSize: 12, boxShadow: "none" }),
  valueContainer: (base) => ({ ...base, padding: "0 8px" }),
  indicatorsContainer: (base) => ({ ...base, height: 30 }),
  placeholder: (base) => ({ ...base, color: "#374151" }),
  menu: (base) => ({ ...base, zIndex: 40, width: 280 }),
  menuPortal: (base) => ({ ...base, zIndex: 1400 }),
  option: (base) => ({ ...base, fontSize: 13 }),
  groupHeading: (base) => ({ ...base, fontSize: 11, color: "#6b7280" }),
};

const UserOption = (props) => {
  const { data } = props;
  return (
    <components.Option {...props}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-medium text-gray-800">{data.label}</div>
          <div className="truncate text-xs text-gray-500">
            {data.email}
            {data.meta ? ` · ${data.meta}` : ""}
          </div>
        </div>
        {data.status !== "Active" && (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${USER_STATUS_STYLES[data.status] || "bg-gray-100 text-gray-600"}`}>
            {data.status}
          </span>
        )}
        {data.inType && (
          <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">
            In {RECIPIENT_LABELS[data.inType]}
          </span>
        )}
      </div>
    </components.Option>
  );
};

const EmailRecipientSelector = ({
  type,
  users,
  lookups,
  selectedIds,
  addressCount,
  assignmentByUser,
  onChange,
  onMove,
  onInfo,
  onBrowse,
  disabled,
}) => {
  const [moveMenu, setMoveMenu] = useState(null); // { anchor, userId }

  const options = useMemo(
    () =>
      [...(users || [])].sort(compareUsersByStatus).map((user) => {
        const label = user.fullName || user.emailId;
        const meta = buildUserMeta(user);
        const status = getUserStatus(user);
        return {
          value: user.userId,
          label,
          email: user.emailId,
          meta,
          status,
          searchText: `${label} ${user.emailId} ${meta} ${status}`.toLowerCase(),
        };
      }),
    [users]
  );

  const optionById = useMemo(() => new Map(options.map((o) => [o.value, o])), [options]);

  const sectionOptions = useMemo(
    () =>
      options.map((option) => {
        const inType = assignmentByUser[option.value];
        return inType && inType !== type ? { ...option, isDisabled: true, inType } : option;
      }),
    [options, assignmentByUser, type]
  );

  const value = useMemo(
    () => selectedIds.map((id) => optionById.get(id)).filter(Boolean),
    [selectedIds, optionById]
  );

  const groupOptions = useMemo(() => {
    const list = users || [];
    const groups = [
      {
        label: "Everyone",
        options: [
          { value: "all", label: `All users (${list.length})` },
          ...getUserStatusList(list).map((status) => ({
            value: `status:${status}`,
            label: `All ${status.toLowerCase()} users (${list.filter((u) => getUserStatus(u) === status).length})`,
          })),
        ],
      },
    ];
    const addGroup = (label, items, prefix) => {
      if (items?.length) {
        groups.push({ label, options: items.map((item) => ({ value: `${prefix}:${item.id}`, label: item.name })) });
      }
    };
    addGroup("Department", lookups?.departments, "dept");
    addGroup("Vertical", lookups?.verticals, "vert");
    addGroup("Role", lookups?.roles, "role");
    addGroup("Branch", lookups?.branches, "branch");

    const genders = [...new Set(list.map((u) => String(u.gender || "").trim()).filter(Boolean))].sort();
    if (genders.length) {
      groups.push({
        label: "Gender",
        options: genders.map((g) => ({
          value: `gender:${g}`,
          label: `${g} (${list.filter((u) => String(u.gender || "").trim() === g).length})`,
        })),
      });
    }
    return groups;
  }, [lookups, users]);

  const addGroup = (choice) => {
    if (!choice) return;
    const [kind, ...rest] = choice.value.split(":");
    const rawId = rest.join(":");
    const id = Number(rawId);

    const matches = (users || []).filter((user) => {
      if (kind === "all") return true;
      if (kind === "status") return getUserStatus(user) === rawId;
      if (kind === "gender") return String(user.gender || "").trim() === rawId;
      if (kind === "branch") return user.branchId === id;
      return (user.assignments || []).some((a) =>
        kind === "dept" ? a.departmentId === id : kind === "vert" ? a.verticalId === id : a.roleId === id
      );
    });

    const current = new Set(selectedIds);
    let skipped = 0;
    matches.forEach((user) => {
      const inType = assignmentByUser[user.userId];
      if (inType && inType !== type) skipped += 1;
      else current.add(user.userId);
    });

    const added = current.size - selectedIds.length;
    onChange(type, Array.from(current));

    if (onInfo) {
      const parts = [`${added} user(s) added to ${RECIPIENT_LABELS[type]}.`];
      if (skipped > 0) parts.push(`${skipped} already in another section were skipped.`);
      if (matches.length === 0) parts.splice(0, 1, "No users match this group.");
      onInfo(parts.join(" "));
    }
  };

  const MultiValueLabel = (props) => (
    <components.MultiValueLabel {...props}>
      <span
        title={`${props.data.email} - click to move`}
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!disabled) setMoveMenu({ anchor: event.currentTarget, userId: props.data.value });
        }}
      >
        {props.children}
      </span>
    </components.MultiValueLabel>
  );

  // Accounts sharing one mailbox count once, matching what is actually sent.
  const recipientCount = addressCount ?? selectedIds.length;
  const showVisibilityWarning = type !== "BCC" && recipientCount > 1;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-10 text-sm font-semibold text-gray-800">{RECIPIENT_LABELS[type]}</span>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
            {recipientCount} recipient{recipientCount === 1 ? "" : "s"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBrowse && (
            <button
              type="button"
              onClick={() => onBrowse(type)}
              disabled={disabled}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ListChecks size={14} /> Select users
            </button>
          )}
          <div className="w-40">
            <Select
              options={groupOptions}
              value={null}
              onChange={addGroup}
              placeholder="Add group..."
              isSearchable
              isDisabled={disabled}
              styles={groupSelectStyles}
              menuPortalTarget={document.body}
              aria-label={`Add a group to ${RECIPIENT_LABELS[type]}`}
            />
          </div>
          <button
            type="button"
            onClick={() => onChange(type, [])}
            disabled={disabled || selectedIds.length === 0}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-200 px-2.5 text-xs text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X size={14} /> Clear all
          </button>
        </div>
      </div>

      <Select
        isMulti
        options={sectionOptions}
        value={value}
        onChange={(selected) => onChange(type, (selected || []).map((o) => o.value))}
        filterOption={(option, input) => !input || option.data.searchText.includes(input.toLowerCase())}
        components={{ Option: UserOption, MultiValueLabel }}
        placeholder="Search by name or email..."
        closeMenuOnSelect={false}
        hideSelectedOptions
        isDisabled={disabled}
        styles={selectStyles}
        menuPortalTarget={document.body}
        noOptionsMessage={() => "No users found"}
        aria-label={`${RECIPIENT_LABELS[type]} recipients`}
      />

      {showVisibilityWarning && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700">
          <AlertTriangle size={14} className="mt-px shrink-0" />
          Everyone in {RECIPIENT_LABELS[type]} can see the other addresses in To and CC. Use BCC to keep addresses private.
        </p>
      )}

      <Menu anchorEl={moveMenu?.anchor} open={Boolean(moveMenu)} onClose={() => setMoveMenu(null)}>
        {RECIPIENT_TYPES.filter((t) => t !== type).map((target) => (
          <MenuItem
            key={target}
            dense
            onClick={() => {
              onMove(moveMenu.userId, type, target);
              setMoveMenu(null);
            }}
          >
            <ArrowRightLeft size={14} className="mr-2 text-gray-500" />
            Move to {RECIPIENT_LABELS[target]}
          </MenuItem>
        ))}
      </Menu>
    </div>
  );
};

export default EmailRecipientSelector;
