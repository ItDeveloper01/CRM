// PROTOTYPE: Preferences tab: hobbies, travel interests, dream destinations and travel habits.
import React, { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button, Input, enterKey } from "./ui";
import { PREFERENCE_OPTIONS } from "./sampleData";

function ChipPicker({ title, values, options = [], onChange, placeholder }) {
  const [text, setText] = useState("");
  const add = (v) => {
    const value = v.trim();
    if (value && !values.some((x) => x.toLowerCase() === value.toLowerCase())) onChange([...values, value]);
    setText("");
  };
  const suggestions = options.filter((o) => !values.includes(o));
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-slate-700">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {values.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full border border-blue-300 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">
            {v}
            <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="text-blue-500 hover:text-blue-800"><X size={12} /></button>
          </span>
        ))}
        {suggestions.map((o) => (
          <button key={o} type="button" onClick={() => add(o)} className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs text-slate-600 hover:border-blue-300 hover:bg-blue-50">
            + {o}
          </button>
        ))}
      </div>
      <div className="mt-2 flex max-w-xs gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={enterKey(() => add(text))} placeholder={placeholder} className="py-1 text-xs" />
        <Button onClick={() => add(text)} className="px-2 py-1 text-xs"><Plus size={12} /> Add</Button>
      </div>
    </div>
  );
}

function OneOf({ title, value, options, onChange }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-slate-700">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button key={o} type="button" onClick={() => onChange(value === o ? "" : o)} className={`rounded-full border px-2.5 py-0.5 text-xs ${value === o ? "border-blue-300 bg-blue-50 font-medium text-blue-800" : "border-slate-300 text-slate-600 hover:bg-slate-50"}`}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function PreferencesTab({ prefs, setPrefs }) {
  const set = (k, v) => setPrefs((p) => ({ ...p, [k]: v }));
  const setFlyer = (i, k, v) => set("frequentFlyer", prefs.frequentFlyer.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4">
        <ChipPicker title="Hobbies" values={prefs.hobbies} options={PREFERENCE_OPTIONS.hobbies} onChange={(v) => set("hobbies", v)} placeholder="Other hobby" />
        <ChipPicker title="Travel interests" values={prefs.interests} options={PREFERENCE_OPTIONS.interests} onChange={(v) => set("interests", v)} placeholder="Other interest" />
        <ChipPicker title="Dream destinations" values={prefs.destinations} onChange={(v) => set("destinations", v)} placeholder="e.g. Japan" />
      </div>
      <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4">
        <OneOf title="Travel style" value={prefs.travelStyle} options={PREFERENCE_OPTIONS.travelStyle} onChange={(v) => set("travelStyle", v)} />
        <OneOf title="Food" value={prefs.food} options={PREFERENCE_OPTIONS.food} onChange={(v) => set("food", v)} />
        <OneOf title="Seat" value={prefs.seat} options={PREFERENCE_OPTIONS.seat} onChange={(v) => set("seat", v)} />
        <div>
          <p className="mb-1.5 text-xs font-semibold text-slate-700">Frequent flyer numbers</p>
          <div className="space-y-2">
            {prefs.frequentFlyer.map((f, i) => (
              <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
                <Input value={f.airline} onChange={(e) => setFlyer(i, "airline", e.target.value)} placeholder="Airline" />
                <Input value={f.number} onChange={(e) => setFlyer(i, "number", e.target.value)} placeholder="Membership number" />
                <button type="button" onClick={() => set("frequentFlyer", prefs.frequentFlyer.filter((_, j) => j !== i))} aria-label="Remove" className="text-slate-400 hover:text-red-600"><X size={15} /></button>
              </div>
            ))}
            <Button variant="ghost" onClick={() => set("frequentFlyer", [...prefs.frequentFlyer, { airline: "", number: "" }])}><Plus size={13} /> Add frequent flyer number</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
