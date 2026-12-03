import { useId, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import Popover from "./Popover.jsx";
import { compactButton, compactDropdownTrigger, compactField, compactPrimary } from "./controlStyles.js";
import { localCalendarDate, localDateKey } from "../../services/searchValues.js";
import { calendarDays, datePresets, dateRangeForPreset, emptyRange, firstDate, selectRangeDay, validDateRange } from "./dateRange.js";

const monthNames = Array.from({ length: 12 }, (_, index) =>
  new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(2025, index, 1)));
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const shortDateWithYear = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const fullDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "full" });

export default function DateRangePicker({ value = emptyRange, onChange, label = "Date range", triggerLabel = "Date",
  maxYear, allowOpenEnded = false, extraPresets = [], resolvePreset = dateRangeForPreset, options = [], optionLabel, resetValue = emptyRange }) {
  const today = new Date();
  const todayKey = localDateKey(today.getTime());
  const valueYear = day => localCalendarDate(day) ? Number(day.slice(0, 4)) : 0;
  const lastYear = Math.max(2025, maxYear ?? today.getFullYear(), valueYear(value.from), valueYear(value.to));
  const lastDate = lastYear + "-12-31";
  const bound = day => day < firstDate ? firstDate : day > lastDate ? lastDate : day;
  const heading = useId();
  const calendar = useRef(null);
  const [draft, setDraft] = useState(value);
  const [awaitingEnd, setAwaitingEnd] = useState(false);
  const [focusDay, setFocusDay] = useState(() => bound(todayKey));
  const focusedDate = localCalendarDate(bound(focusDay));
  const year = focusedDate.getFullYear();
  const month = focusedDate.getMonth();
  const days = calendarDays(year, month);
  const valid = !awaitingEnd && (draft.preset === "any" || validDateRange(draft, firstDate, lastDate, allowOpenEnded));

  function open() {
    const presetRange = value.preset && (!value.from || !value.to) && resolvePreset(value.preset, new Date());
    const range = presetRange?.from && presetRange.to
      ? { from: bound(presetRange.from), to: bound(presetRange.to) } : value;
    setDraft({ ...value, ...range });
    setAwaitingEnd(false);
    setFocusDay(bound(localCalendarDate(range.from) ? range.from : localDateKey()));
  }

  function choosePreset(preset, range) {
    if (preset === "any") {
      setDraft(current => ({ ...current, ...emptyRange, preset }));
      setAwaitingEnd(false);
      return;
    }
    setDraft(current => ({ ...current, from: bound(range.from), to: bound(range.to), preset }));
    setFocusDay(bound(range.to));
    setAwaitingEnd(false);
  }

  function moveMonth(nextYear, nextMonth, day = 1) {
    const lastDay = new Date(nextYear, nextMonth + 1, 0).getDate();
    const next = localDateKey(new Date(nextYear, nextMonth, Math.min(day, lastDay)).getTime());
    setFocusDay(bound(next));
    return bound(next);
  }

  function navigate(event, day) {
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const date = localCalendarDate(day);
    if (Object.hasOwn(offsets, event.key)) date.setDate(date.getDate() + offsets[event.key]);
    else if (event.key === "Home") date.setDate(date.getDate() - date.getDay());
    else if (event.key === "End") date.setDate(date.getDate() + 6 - date.getDay());
    else if (event.key !== "PageUp" && event.key !== "PageDown") return;
    event.preventDefault();
    const next = event.key.startsWith("Page")
      ? moveMonth(year, month + (event.key === "PageUp" ? -1 : 1), date.getDate())
      : bound(localDateKey(date.getTime()));
    setFocusDay(next);
    requestAnimationFrame(() => calendar.current?.querySelector('[data-day="' + next + '"]')?.focus());
  }

  const summary = value.from || value.to ? [value.from, value.to].filter(Boolean).map(day => {
    const date = localCalendarDate(day);
    return date ? (date.getFullYear() === today.getFullYear() ? shortDate : shortDateWithYear).format(date) : day;
  }).join(" – ") : triggerLabel;
  return <Popover title={label} maxWidth={352} className={compactDropdownTrigger + " whitespace-nowrap"}
    label={<><CalendarDays size={14} className="shrink-0" aria-hidden="true" /><span className="max-w-28 truncate">{summary}</span></>}
    onOpen={open}>
    {close => <section aria-labelledby={heading} className="grid gap-2">
      <div className="flex items-center justify-between">
        <h2 id={heading} className="text-sm font-semibold">Date range</h2>
        <button type="button" aria-label="Close date range" className={compactButton} onClick={close}><X size={14} /></button>
      </div>
      {options.length > 0 && <select className={compactField} aria-label={optionLabel}
        value={draft.option ?? options[0].value} onChange={event => setDraft(current => ({ ...current, option: event.target.value }))}>
        {options.map(({ value: id, label: text }) => <option key={id} value={id}>{text}</option>)}
      </select>}
      <div role="group" aria-label="Date presets" className="flex flex-wrap gap-1">
        {[...datePresets, ...extraPresets].map(([id, text]) => {
          const range = resolvePreset(id, today);
          return <button key={id} type="button" aria-pressed={draft.preset === id}
            disabled={id !== "any" && (!range.from || !range.to || range.to < firstDate || range.from > lastDate)}
            className={compactButton + " min-h-6! px-1! text-[11px]! aria-pressed:border-primary aria-pressed:text-primary"}
            onClick={() => choosePreset(id, range)}>{text}</button>;
        })}
      </div>
      <div className="flex items-center justify-between gap-1">
        <button type="button" aria-label="Previous month" className={compactButton} disabled={year === 2025 && month === 0}
          onClick={() => moveMonth(year, month - 1)}><ChevronLeft size={14} /></button>
        <select aria-label="Month" className={compactField} value={month} onChange={event => moveMonth(year, Number(event.target.value))}>
          {monthNames.map((name, index) => <option key={name} value={index}>{name}</option>)}
        </select>
        <select aria-label="Year" className={compactField} value={year} onChange={event => moveMonth(Number(event.target.value), month)}>
          {Array.from({ length: lastYear - 2024 }, (_, index) => <option key={2025 + index}>{2025 + index}</option>)}
        </select>
        <button type="button" aria-label="Next month" className={compactButton} disabled={year === lastYear && month === 11}
          onClick={() => moveMonth(year, month + 1)}><ChevronRight size={14} /></button>
      </div>
      <div ref={calendar} role="group" aria-label={monthNames[month] + " " + year} className="grid grid-cols-7 gap-y-0.5 text-center">
        {weekdays.map(day => <span key={day} className="py-0.5 text-muted">{day}</span>)}
        {days.map((day, index) => {
          if (!day) return <span key={"blank-" + index} />;
          const endpoint = day === draft.from || day === draft.to;
          const inside = draft.from && draft.to && day > draft.from && day < draft.to;
          return <button key={day} type="button" data-day={day} aria-label={fullDate.format(localCalendarDate(day))}
            aria-pressed={Boolean(endpoint || inside)} aria-current={day === todayKey ? "date" : undefined}
            tabIndex={day === focusDay ? 0 : -1} onKeyDown={event => navigate(event, day)}
            className={"h-6 rounded-sm tabular-nums focus-visible:outline-2 focus-visible:outline-primary sm:h-7 " +
              (endpoint ? "bg-primary font-semibold text-page" : inside ? "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-100" : "hover:bg-field")}
            onClick={() => {
              setDraft(current => ({ ...current, ...selectRangeDay(current, day, awaitingEnd), preset: undefined }));
              setFocusDay(day);
              setAwaitingEnd(!awaitingEnd);
            }}>{Number(day.slice(-2))}</button>;
        })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[["from", "From date"], ["to", "To date"]].map(([key, text]) => <label key={key} className="grid min-w-0 gap-0.5">{text}
          <input type="text" placeholder="YYYY-MM-DD" maxLength={10} className={compactField + " w-full"} value={draft[key] || ""}
            onChange={event => {
              setDraft(current => ({ ...current, [key]: event.target.value, preset: undefined }));
              setAwaitingEnd(false);
            }} onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }} />
        </label>)}
      </div>
      <div className="flex items-center justify-between gap-1">
        <button type="button" className={compactButton} onClick={() => { onChange(resetValue); close(); }}>Reset</button>
        <div className="flex gap-1">
          <button type="button" className={compactButton} onClick={close}>Cancel</button>
          <button type="button" className={compactPrimary} disabled={!valid}
            onClick={() => { onChange(draft); close(); }}>Apply</button>
        </div>
      </div>
    </section>}
  </Popover>;
}
