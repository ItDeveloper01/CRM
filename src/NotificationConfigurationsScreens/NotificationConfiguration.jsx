import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Save,
  Mail,
  Bell,
  RefreshCw,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import axios from "axios";
import config from "../config";
import { useGetSessionUser } from "../SessionContext";
import { useMessageBox } from "../Notification";
import { MESSAGE_TYPES } from "../Constants";
import MessageBox from "../MessageBox";
import QuoteModuleSwitch from "../QuoteRequests/QuoteModuleSwitch";
import FTNumberSettings from "../QuoteRequests/FTNumberSettings"; // Release V9 · FIT quote requests

const NotificationConfiguration = () => {
  const [consumers, setConsumers] = useState([]);
  const [actions, setActions] = useState([]);
  const [rows, setRows] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [showValidationErrors, setShowValidationErrors] = useState(false);
  const [showRefreshConfirmation, setShowRefreshConfirmation] = useState(false);

  const { user: sessionUser } = useGetSessionUser();
  const { showMessage } = useMessageBox();

  const originalRowsRef = useRef([]);

  // ============================================================
  // COMMON HELPERS
  // ============================================================

  const getValue = (obj, camel, pascal) =>
    obj?.[camel] ?? obj?.[pascal];

  const getArray = (response) => {
    const data = response?.data;

    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;

    return [];
  };

  const getHeaders = () => {
    const token = sessionUser?.token || "";

    if (!token) {
      throw new Error(
        "Authentication token not found. Please log in again."
      );
    }

    return {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  };

  const getErrorMessage = (error) => {
    const data = error?.response?.data;

    if (typeof data === "string") return data;

    if (data?.message || data?.Message) {
      return data.message || data.Message;
    }

    if (data?.errors) {
      return Object.values(data.errors).flat().join(" ");
    }

    return (
      error?.response?.statusText ||
      error?.message ||
      "Something went wrong. Please try again."
    );
  };

  // ============================================================
  // DIRTY STATE
  // Compare current rows against original database snapshot.
  // ============================================================

  const normalizeRows = (data) =>
    data.map((row) => ({
      id: row.id,
      communicationConsumerId: Number(
        row.communicationConsumerId || 0
      ),
      communicationActionId: Number(
        row.communicationActionId || 0
      ),
      to: (row.to || "").trim(),
      cc: (row.cc || "").trim(),
      bcc: (row.bcc || "").trim(),
      isActive: Boolean(row.isActive),
      isNew: Boolean(row.isNew),
      isDeleted: Boolean(row.isDeleted),
    }));

  const isDirty = useMemo(() => {
    return (
      JSON.stringify(normalizeRows(rows)) !==
      JSON.stringify(originalRowsRef.current)
    );
  }, [rows]);

  const deletedIds = useMemo(
    () =>
      rows
        .filter(
          (row) =>
            row.isDeleted &&
            !row.isNew &&
            Number(row.id) > 0
        )
        .map((row) => Number(row.id)),
    [rows]
  );

  // ============================================================
  // LOAD CONFIGURATIONS
  // ============================================================

  const loadConfigurations = async () => {
    try {
      setLoading(true);
      setErrorMessage("");

      const headers = getHeaders();

      const [
        consumerResponse,
        actionResponse,
        configResponse,
      ] = await Promise.all([
        axios.get(
          `${config.apiUrl}/CommunicationMasterData/CommunicationConsumer`,
          { headers }
        ),
        axios.get(
          `${config.apiUrl}/CommunicationMasterData/CommunicationAction`,
          { headers }
        ),
        axios.get(
          `${config.apiUrl}/Communication/GetEmailRecipientConfigurations`,
          { headers }
        ),
      ]);

      const consumerData = getArray(consumerResponse).map((item) => ({
        id: getValue(item, "id", "Id"),
        name: getValue(item, "name", "Name"),
        code: getValue(item, "code", "Code"),
      }));

      const actionData = getArray(actionResponse).map((item) => ({
        id: getValue(item, "id", "Id"),
        name: getValue(item, "name", "Name"),
        code: getValue(item, "code", "Code"),
      }));

      const configurationData = getArray(configResponse).map((item) => ({
        id: getValue(item, "id", "Id"),

        communicationConsumerId: getValue(
          item,
          "communicationConsumerId",
          "CommunicationConsumerId"
        ),

        communicationActionId: getValue(
          item,
          "communicationActionId",
          "CommunicationActionId"
        ),

        to: getValue(item, "to", "To") || "",
        cc: getValue(item, "cc", "CC") || "",
        bcc: getValue(item, "bcc", "BCC") || "",

        isActive:
          getValue(item, "isActive", "IsActive") ?? true,

        isNew: false,
        isDeleted: false,
      }));

      setConsumers(consumerData);
      setActions(actionData);
      setRows(configurationData);

      originalRowsRef.current = normalizeRows(configurationData);

      setShowValidationErrors(false);
      setSuccessMessage("");
    } catch (error) {
      console.error("Load configuration error:", error);
      setErrorMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // INITIAL LOAD
  // ============================================================

  useEffect(() => {
    loadConfigurations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============================================================
  // BROWSER REFRESH / CLOSE PROTECTION
  // ============================================================

  useEffect(() => {
    const handleBeforeUnload = (event) => {
      if (!isDirty) return;

      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty]);

  // ============================================================
  // DUPLICATE COMBINATION CHECK
  // ============================================================

  const isDuplicateCombination = (
    consumerId,
    actionId,
    currentRowId
  ) => {
    if (!consumerId || !actionId) return false;

    return rows.some(
      (row) =>
        row.id !== currentRowId &&
        !row.isDeleted &&
        Number(row.communicationConsumerId) === Number(consumerId) &&
        Number(row.communicationActionId) === Number(actionId)
    );
  };

  const hasDuplicateCombination = (row) =>
    !row.isDeleted &&
    isDuplicateCombination(
      row.communicationConsumerId,
      row.communicationActionId,
      row.id
    );

  // ============================================================
  // EMAIL VALIDATION
  // ============================================================

  const validateEmailList = (value) => {
    if (!value?.trim()) return true;

    const emails = value
      .split(/[;,]/)
      .map((email) => email.trim())
      .filter(Boolean);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    return emails.every((email) => emailRegex.test(email));
  };

  // ============================================================
  // DROPDOWN STYLING
  // ============================================================

  const getDropdownClass = (row) => {
    const duplicate = hasDuplicateCombination(row);

    const missingSelection =
      showValidationErrors &&
      !row.isDeleted &&
      (!row.communicationConsumerId ||
        !row.communicationActionId);

    return `w-full px-2 py-1.5 rounded-md bg-white text-xs text-gray-700 border ${
      duplicate || missingSelection
        ? "border-red-500 ring-1 ring-red-200"
        : "border-gray-300"
    }`;
  };

  // ============================================================
  // UPDATE ROW
  // ============================================================

  const updateRow = (id, field, value) => {
    setRows((previousRows) =>
      previousRows.map((row) =>
        row.id === id
          ? { ...row, [field]: value }
          : row
      )
    );

    setErrorMessage("");
    setSuccessMessage("");
  };

  // ============================================================
  // ADD ROW
  // ============================================================

  const addRow = () => {
    if (!consumers.length || !actions.length) {
      setErrorMessage(
        "Communication master data is not available."
      );
      return;
    }

    const newId = `new-${Date.now()}-${Math.random()}`;

    setRows((previousRows) => [
      ...previousRows,
      {
        id: newId,
        communicationConsumerId: "",
        communicationActionId: "",
        to: "",
        cc: "",
        bcc: "",
        isActive: true,
        isNew: true,
        isDeleted: false,
      },
    ]);

    setErrorMessage("");
    setSuccessMessage("");
  };

  // ============================================================
  // DELETE ROW
  // ============================================================

  const removeRow = (id) => {
    const rowToDelete = rows.find((row) => row.id === id);

    if (!rowToDelete) return;

    if (rowToDelete.isNew) {
      setRows((previousRows) =>
        previousRows.filter((row) => row.id !== id)
      );
    } else {
      setRows((previousRows) =>
        previousRows.map((row) =>
          row.id === id
            ? { ...row, isDeleted: true }
            : row
        )
      );
    }

    setErrorMessage("");
    setSuccessMessage("");
  };

  // ============================================================
  // UNDO DELETE
  // ============================================================

  const undoDelete = (id) => {
    setRows((previousRows) =>
      previousRows.map((row) =>
        row.id === id
          ? { ...row, isDeleted: false }
          : row
      )
    );

    setErrorMessage("");
    setSuccessMessage("");
  };

  // ============================================================
  // REFRESH
  // ============================================================

 // ============================================================
// REFRESH
// ============================================================

const handleRefresh = () => {
  if (isDirty) {
    setShowRefreshConfirmation(true);
    return;
  }

  setSuccessMessage("");
  setErrorMessage("");
  setShowValidationErrors(false);

  loadConfigurations();
};

const handleConfirmRefresh = () => {
  setShowRefreshConfirmation(false);
  setSuccessMessage("");
  setErrorMessage("");
  setShowValidationErrors(false);

  loadConfigurations();
};

const handleCancelRefresh = () => {
  setShowRefreshConfirmation(false);
};
  // ============================================================
  // VALIDATE ROWS
  // ============================================================

  const validateRows = () => {
    const activeRows = rows.filter((row) => !row.isDeleted);

    if (activeRows.length === 0 && deletedIds.length === 0) {
      setErrorMessage("Please add at least one configuration.");
      return false;
    }

    for (let i = 0; i < activeRows.length; i++) {
      const row = activeRows[i];

      if (
        !row.communicationConsumerId ||
        !row.communicationActionId
      ) {
        setErrorMessage(
          "Please select a Vertical and Event Type for every configuration."
        );
        return false;
      }

      const duplicateExists = activeRows.some(
        (otherRow, index) =>
          index !== i &&
          Number(otherRow.communicationConsumerId) ===
            Number(row.communicationConsumerId) &&
          Number(otherRow.communicationActionId) ===
            Number(row.communicationActionId)
      );

      if (duplicateExists) {
        setErrorMessage(
          "Duplicate Vertical and Event Type combinations are not allowed. Please correct the highlighted dropdowns."
        );
        return false;
      }
    }

    // To is mandatory.
    // CC and BCC are optional but must be valid when supplied.
    for (const row of activeRows) {
      if (!row.to?.trim()) {
        setErrorMessage(
          "Please enter an email address in the mandatory To field."
        );
        return false;
      }

      if (
        !validateEmailList(row.to) ||
        !validateEmailList(row.cc) ||
        !validateEmailList(row.bcc)
      ) {
        setErrorMessage(
          "Please enter valid email addresses in To, CC or BCC."
        );
        return false;
      }
    }

    return true;
  };

  // ============================================================
  // SAVE
  // ============================================================

  const handleSave = async () => {
    setErrorMessage("");
    setSuccessMessage("");
    setShowValidationErrors(true);

    if (!isDirty) {
      setErrorMessage("There are no changes to save.");
      return;
    }

    if (!validateRows()) return;

    const activeRows = rows.filter((row) => !row.isDeleted);

    const payload = {
      configurations: activeRows.map((row) => ({
        id: Number(row.id) > 0 ? Number(row.id) : 0,

        communicationConsumerId: Number(
          row.communicationConsumerId
        ),

        communicationActionId: Number(
          row.communicationActionId
        ),

        to: row.to.trim(),
        cc: row.cc.trim(),
        bcc: row.bcc.trim(),

        isActive: Boolean(row.isActive),
      })),

      currentUser:String(sessionUser?.user?.userId || "system"),

      deletedIds,
    };

    try {
      setSaving(true);

      const headers = getHeaders();

      const response = await axios.post(
        `${config.apiUrl}/Communication/SaveEmailRecipientConfigurations`,
        payload,
        { headers }
      );

      const success = getValue(
        response.data,
        "success",
        "Success"
      );

      if (success === false) {
        setErrorMessage(
          getValue(response.data, "message", "Message") ||
            "Unable to save communication configuration."
        );
        return;
      }

      // Save succeeded. Reload the persisted state.
      await loadConfigurations();

      setShowValidationErrors(false);
      setErrorMessage("");

      showMessage(
        getValue(response.data, "message", "Message") ||
          "Notification configurations saved successfully.",
        MESSAGE_TYPES.SUCCESS
      );
    } catch (error) {
      console.error("Save configuration error:", error);
      setErrorMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // RENDER
  // ============================================================

  const visibleRows = rows;

  return (
    <div className="w-full h-full min-h-0 bg-gray-50 p-4 flex flex-col gap-4 overflow-auto">
      <div className="bg-white border border-gray-200 rounded-lg shadow-sm flex-1 min-h-[26rem] flex flex-col">

        {/* HEADER */}

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-gray-200 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-md bg-blue-50 flex items-center justify-center">
              <Bell size={17} className="text-blue-600" />
            </div>

            <div>
              <h2 className="text-sm font-semibold text-gray-800">
                Notification Configuration
              </h2>
              <p className="text-xs text-gray-500">
                Configure automated email notifications
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || saving}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50"
            >
              <RefreshCw
                size={14}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={addRow}
              disabled={loading || saving}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 disabled:opacity-50"
            >
              <Plus size={14} />
              Add Row
            </button>
          </div>
        </div>

        {/* INFORMATION */}

        <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 space-y-2 shrink-0">
          <div className="flex items-center gap-2 text-xs text-gray-600">
            <Mail size={13} />
            <span>
              Configure email recipients for each Vertical and Event Type.
            </span>
          </div>

          <div className="text-xs text-blue-700 bg-blue-50 border border-blue-100 rounded-md px-3 py-2">
            <strong>Email format:</strong> Multiple email addresses can
            be separated using commas (,) or semicolons (;).
          </div>

          <div className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-md px-3 py-2">
            <strong>Important:</strong> Each Vertical + Event Type
            combination can be configured only once.
          </div>
        </div>

        {/* SCROLLABLE TABLE AREA */}

        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10">
              <tr className="bg-gray-100 border-b border-gray-200">
                <th className="px-3 py-2 text-left font-semibold text-gray-600">
                  #
                </th>
                <th className="px-3 py-2 text-left font-semibold text-gray-600">
                  Vertical
                </th>
                <th className="px-3 py-2 text-left font-semibold text-gray-600">
                  Event Type
                </th>
                <th className="px-3 py-2 text-left font-semibold text-gray-600">
                  To <span className="text-red-600">*</span>
                </th>
                <th className="px-3 py-2 text-left font-semibold text-gray-600">
                  CC
                </th>
                <th className="px-3 py-2 text-left font-semibold text-gray-600">
                  BCC
                </th>
                <th className="px-3 py-2 text-center font-semibold text-gray-600">
                  Status
                </th>
                <th className="px-3 py-2 text-center font-semibold text-gray-600">
                  Action
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td
                    colSpan="8"
                    className="text-center py-10 text-gray-400"
                  >
                    Loading configurations...
                  </td>
                </tr>
              ) : visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan="8"
                    className="text-center py-10 text-gray-400"
                  >
                    No notification configurations found.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, index) => {
                  const duplicate = hasDuplicateCombination(row);

                  const missingTo =
                    showValidationErrors &&
                    !row.isDeleted &&
                    !row.to?.trim();

                  const invalidTo =
                    showValidationErrors &&
                    !row.isDeleted &&
                    !!row.to?.trim() &&
                    !validateEmailList(row.to);

                  const invalidCC =
                    showValidationErrors &&
                    !row.isDeleted &&
                    !validateEmailList(row.cc);

                  const invalidBCC =
                    showValidationErrors &&
                    !row.isDeleted &&
                    !validateEmailList(row.bcc);

                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-gray-100 ${
                        row.isDeleted
                          ? "bg-gray-100 text-gray-400"
                          : "hover:bg-gray-50"
                      }`}
                    >
                      {/* NUMBER */}

                      <td className="px-3 py-2 align-top">
                        <span className={row.isDeleted ? "line-through" : ""}>
                          {index + 1}
                        </span>
                      </td>

                      {/* VERTICAL */}

                      <td className="px-2 py-1.5 min-w-[160px] align-top">
                        <select
                          disabled={row.isDeleted || saving}
                          value={row.communicationConsumerId}
                          onChange={(e) =>
                            updateRow(
                              row.id,
                              "communicationConsumerId",
                              Number(e.target.value)
                            )
                          }
                          className={`${getDropdownClass(row)} ${
                            row.isDeleted ? "line-through opacity-60" : ""
                          }`}
                        >
                          <option value="">-- Select --</option>

                          {consumers.map((consumer) => (
                            <option key={consumer.id} value={consumer.id}>
                              {consumer.name}
                            </option>
                          ))}
                        </select>

                        {/* FIXED VALIDATION SPACE */}

                        <div className="mt-1 min-h-[14px] text-[10px] leading-[14px] text-red-600">
                          {duplicate ? "Duplicate combination" : ""}
                        </div>
                      </td>

                      {/* EVENT TYPE */}

                      <td className="px-2 py-1.5 min-w-[190px] align-top">
                        <select
                          disabled={row.isDeleted || saving}
                          value={row.communicationActionId}
                          onChange={(e) =>
                            updateRow(
                              row.id,
                              "communicationActionId",
                              Number(e.target.value)
                            )
                          }
                          className={getDropdownClass(row)}
                        >
                          <option value="">-- Select --</option>

                          {actions.map((action) => (
                            <option key={action.id} value={action.id}>
                              {action.name}
                            </option>
                          ))}
                        </select>

                        {/* FIXED VALIDATION SPACE */}

                        <div className="mt-1 min-h-[14px] text-[10px] leading-[14px] text-red-600">
                          {duplicate ? "Duplicate combination" : ""}
                        </div>
                      </td>

                      {/* TO */}

                      <td className="px-2 py-1.5 min-w-[220px] align-top">
                        <input
                          type="text"
                          disabled={row.isDeleted || saving}
                          value={row.to}
                          onChange={(e) =>
                            updateRow(row.id, "to", e.target.value)
                          }
                          placeholder="Enter recipient email"
                          className={`w-full px-2 py-1.5 border rounded-md text-xs focus:outline-none focus:ring-1 ${
                            missingTo || invalidTo
                              ? "border-red-500 ring-1 ring-red-200"
                              : "border-gray-300 focus:ring-blue-300"
                          } ${row.isDeleted ? "line-through opacity-60" : ""}`}
                        />

                        {/* FIXED VALIDATION SPACE */}

                        <div className="mt-1 min-h-[14px] text-[10px] leading-[14px] text-red-600">
                          {missingTo
                            ? "To email is required."
                            : invalidTo
                            ? "Enter a valid email address."
                            : ""}
                        </div>
                      </td>

                      {/* CC */}

                      <td className="px-2 py-1.5 min-w-[180px] align-top">
                        <input
                          type="text"
                          disabled={row.isDeleted || saving}
                          value={row.cc}
                          onChange={(e) =>
                            updateRow(row.id, "cc", e.target.value)
                          }
                          placeholder="CC email addresses"
                          className={`w-full px-2 py-1.5 border rounded-md text-xs focus:outline-none focus:ring-1 ${
                            invalidCC
                              ? "border-red-500 ring-1 ring-red-200"
                              : "border-gray-300 focus:ring-blue-300"
                          } ${row.isDeleted ? "line-through opacity-60" : ""}`}
                        />

                        {/* FIXED VALIDATION SPACE */}

                        <div className="mt-1 min-h-[14px] text-[10px] leading-[14px] text-red-600">
                          {invalidCC
                            ? "Enter valid CC email addresses."
                            : ""}
                        </div>
                      </td>

                      {/* BCC */}

                      <td className="px-2 py-1.5 min-w-[180px] align-top">
                        <input
                          type="text"
                          disabled={row.isDeleted || saving}
                          value={row.bcc}
                          onChange={(e) =>
                            updateRow(row.id, "bcc", e.target.value)
                          }
                          placeholder="BCC email addresses"
                          className={`w-full px-2 py-1.5 border rounded-md text-xs focus:outline-none focus:ring-1 ${
                            invalidBCC
                              ? "border-red-500 ring-1 ring-red-200"
                              : "border-gray-300 focus:ring-blue-300"
                          } ${row.isDeleted ? "line-through opacity-60" : ""}`}
                        />

                        {/* FIXED VALIDATION SPACE */}

                        <div className="mt-1 min-h-[14px] text-[10px] leading-[14px] text-red-600">
                          {invalidBCC
                            ? "Enter valid BCC email addresses."
                            : ""}
                        </div>
                      </td>

                      {/* STATUS */}

                      <td className="px-3 py-2 text-center align-top">
                        <button
                          type="button"
                          disabled={row.isDeleted || saving}
                          onClick={() =>
                            updateRow(
                              row.id,
                              "isActive",
                              !row.isActive
                            )
                          }
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                            row.isActive
                              ? "bg-green-500"
                              : "bg-gray-300"
                          } ${row.isDeleted ? "opacity-40" : ""}`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              row.isActive
                                ? "translate-x-4"
                                : "translate-x-1"
                            }`}
                          />
                        </button>

                        <div
                          className={`mt-0.5 text-[10px] ${
                            row.isActive
                              ? "text-green-600"
                              : "text-gray-400"
                          } ${row.isDeleted ? "line-through" : ""}`}
                        >
                          {row.isActive ? "Active" : "Inactive"}
                        </div>
                      </td>

                      {/* ACTION */}

                      <td className="px-3 py-2 text-center align-top">
                        {row.isDeleted ? (
                          <button
                            type="button"
                            onClick={() => undoDelete(row.id)}
                            disabled={saving}
                            className="inline-flex items-center gap-1 p-1.5 text-blue-600 hover:bg-blue-50 rounded-md"
                            title="Undo deletion"
                          >
                            <RotateCcw size={14} />
                            <span className="text-[10px]">Undo</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            disabled={saving}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-md disabled:opacity-50"
                            title="Remove row"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* FIXED BOTTOM ACTION BAR */}

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-gray-200 bg-white">

          {/* LEFT SIDE - ROW COUNT */}

          <div className="text-[11px] text-gray-500">
            {rows.filter((row) => !row.isDeleted).length} configuration(s)

            {deletedIds.length > 0 && (
              <span className="ml-2 text-red-600">
                ({deletedIds.length} pending deletion(s))
              </span>
            )}
          </div>

          {/* RIGHT SIDE - MESSAGES + SAVE BUTTON */}

          <div className="flex flex-wrap items-center justify-end gap-3 ml-auto">

            {/* UNSAVED CHANGES */}

            {isDirty && (
              <div className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-2">
                <AlertTriangle size={14} className="shrink-0" />
                <span>Unsaved changes!</span>
              </div>
            )}

            {/* ERROR MESSAGE */}

            {errorMessage && (
              <div className="flex items-center gap-1.5 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-md px-2.5 py-2 max-w-[380px]">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* SAVE */}

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading || !isDirty}
              className="flex items-center justify-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md shadow-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Save size={15} />
              {saving ? "Saving..." : "Save Changes"}
            </button>

          </div>
        </div>

      </div>

      <QuoteModuleSwitch />

      <FTNumberSettings />

      <MessageBox
        show={showRefreshConfirmation}
        type={MESSAGE_TYPES.QUESTION}
        message="You have unsaved changes. If you refresh now, all your changes will be lost. Do you want to continue?"
        onClose={handleCancelRefresh}
        onConfirm={handleConfirmRefresh}
        confirmMode={true}
      />
    </div>
  );
};

export default NotificationConfiguration;