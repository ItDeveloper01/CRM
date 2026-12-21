// Release V8 · Competitor losses (2026-12-19): "Which company did they book with?", shared by the
// lost-lead reason window and Call Outreach's Log call.
//   * typing shows matching listed competitors to pick
//   * a typed name is checked with the API: the same company written differently is used without asking,
//     a close spelling asks "Did you mean ...?", a new name is kept as typed (it joins the list after 3 uses)
// value / onChange: { competitorId, otherCompetitor, label } (see competitorApi.js). The API checks it again.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { findMatchingCompetitors, getActiveCompetitorList } from "./competitorApi";
import "./Competitors.css";

export default function CompetitorPicker({ value, onChange, token, error, required = true, autoFocus = false }) {
  const inputId = useId();
  const listId = useId();
  const [list, setList] = useState([]);
  const [listError, setListError] = useState("");
  const [text, setText] = useState(value?.label || value?.otherCompetitor || "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [check, setCheck] = useState(null); // { state: "checking" | "suggest" | "new" | "same", ... }
  const checkRun = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    getActiveCompetitorList(token, controller.signal)
      .then(setList)
      .catch((loadError) => { if (loadError.name !== "AbortError") setListError(loadError.message); });
    return () => controller.abort();
  }, [token]);

  const typed = text.trim();
  const matches = useMemo(() => {
    const q = typed.toLowerCase();
    // the whole list (it scrolls), so every competitor can be picked without typing
    if (!q) return list;
    return list.filter((c) => c.name.toLowerCase().includes(q));
  }, [list, typed]);
  const exactInList = list.find((c) => c.name.toLowerCase() === typed.toLowerCase());

  const choose = (competitor, note) => {
    checkRun.current += 1;
    setText(competitor.name);
    setOpen(false);
    setCheck(note ? { state: "same", name: competitor.name } : null);
    onChange({ competitorId: competitor.id, otherCompetitor: "", label: competitor.name });
  };
  const keepTyped = (name, usesSoFar, neededUses) => {
    setCheck({ state: "new", name, uses: (usesSoFar || 0) + 1, needed: neededUses || 3 });
    onChange({ competitorId: null, otherCompetitor: name, label: name });
  };

  // Ask the API about a typed name (also run when leaving the box with an unchecked name)
  const checkTyped = async () => {
    setOpen(false);
    if (!typed) return;
    if (exactInList) {
      choose(exactInList);
      return;
    }
    const run = ++checkRun.current;
    setCheck({ state: "checking" });
    try {
      const result = await findMatchingCompetitors(typed, token);
      if (run !== checkRun.current) return;
      if (result.exact) choose(result.exact, true);
      else if (result.suggestions?.length) setCheck({ state: "suggest", name: typed, suggestions: result.suggestions, usesSoFar: result.usesSoFar, needed: result.neededUses });
      else keepTyped(typed, result.usesSoFar, result.neededUses);
    } catch (checkError) {
      if (run === checkRun.current) setCheck({ state: "error", message: checkError.message });
    }
  };

  const onType = (event) => {
    checkRun.current += 1;
    setText(event.target.value);
    setOpen(true);
    setActive(0);
    setCheck(null);
    if (value?.competitorId != null || value?.otherCompetitor) onChange({ competitorId: null, otherCompetitor: "", label: "" });
  };

  const options = [...matches.map((c) => ({ kind: "pick", c })), ...(typed && !exactInList ? [{ kind: "typed" }] : [])];
  const onKeyDown = (event) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, options.length - 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (event.key === "Escape") setOpen(false);
    else if (event.key === "Enter") {
      event.preventDefault();
      const option = open ? options[active] : null;
      if (option?.kind === "pick") choose(option.c);
      else checkTyped();
    }
  };
  const onBlur = () => {
    // leaving the box with a name not checked yet: check it (after a click on an option has had its turn)
    setTimeout(() => {
      setOpen(false);
      if (typed && value?.competitorId == null && !value?.otherCompetitor && !check) checkTyped();
    }, 180);
  };

  return (
    <div className="cp-picker">
      <label htmlFor={inputId} className="cp-label">
        Which company did they book with?{required ? <span className="cp-star"> *</span> : null}
      </label>
      <div className="cp-box">
        <input id={inputId} type="text" value={text} maxLength={100} autoComplete="off" autoFocus={autoFocus}
          placeholder="Start typing, e.g. Kesari" aria-invalid={!!error} aria-expanded={open} aria-controls={listId}
          role="combobox" aria-autocomplete="list"
          className={`cp-input${error ? " is-error" : ""}`}
          onChange={onType} onFocus={() => setOpen(true)} onKeyDown={onKeyDown} onBlur={onBlur} />
        {open && options.length ? (
          <ul id={listId} role="listbox" className="cp-options">
            {options.map((option, index) => (
              <li key={option.kind === "pick" ? option.c.id : "typed"} role="option" aria-selected={index === active}
                className={`cp-option${index === active ? " is-active" : ""}${option.kind === "typed" ? " is-typed" : ""}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => (option.kind === "pick" ? choose(option.c) : checkTyped())}>
                {option.kind === "pick" ? option.c.name : <>Use “{typed}”</>}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {check?.state === "checking" ? <p className="cp-note">Checking the list…</p> : null}
      {check?.state === "same" ? <p className="cp-note is-ok">Same company as <strong>{check.name}</strong>: saved under it.</p> : null}
      {check?.state === "new" ? (
        <p className="cp-note">
          New name, saved as typed ({Math.min(check.uses, check.needed)} of {check.needed}).
          It joins the competitor list once it has been used {check.needed} times.
        </p>
      ) : null}
      {check?.state === "suggest" ? (
        <div className="cp-ask" role="group" aria-label="Did you mean">
          <p>Did you mean <strong>{check.suggestions[0].name}</strong>?</p>
          <div className="cp-ask-buttons">
            {check.suggestions.map((s) => (
              <button key={s.id} type="button" className="cp-button is-primary" onClick={() => choose(s)}>Use {s.name}</button>
            ))}
            <button type="button" className="cp-button" onClick={() => keepTyped(check.name, check.usesSoFar, check.needed)}>
              No, it's “{check.name}”
            </button>
          </div>
        </div>
      ) : null}
      {check?.state === "error" ? <p className="cp-error">{check.message}</p> : null}
      {listError ? <p className="cp-error">{listError}</p> : null}
      {error ? <p className="cp-error">{error}</p> : null}
    </div>
  );
}
