import React, { useState } from "react";
import {
  LANGUAGES, EXPERIENCE_LEVELS, GOALS, LIMITS, DISPLAY_NAME_MAX, DEFAULT_DAILY_GOAL, validateProfile,
} from "../lib/profiles.js";
import { C, fieldStyle } from "./UI.jsx";

function initialValues(profile, fallbackName) {
  return {
    display_name: profile?.display_name ?? fallbackName ?? "",
    bio: profile?.bio ?? "",
    location: profile?.location ?? "",
    organization: profile?.organization ?? "",
    leetcode_username: profile?.leetcode_username ?? "",
    github_username: profile?.github_username ?? "",
    preferred_language: profile?.preferred_language ?? "",
    experience_level: profile?.experience_level ?? "",
    goal: profile?.goal ?? "",
    daily_goal: String(profile?.daily_goal ?? DEFAULT_DAILY_GOAL),
  };
}

function Field({ label, htmlFor, hint, error, counter, children, wide }) {
  return (
    <div style={{ gridColumn: wide ? "1 / -1" : undefined, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <label htmlFor={htmlFor} style={{ fontSize: 12, fontWeight: 700, color: C.text }}>{label}</label>
        {counter && <span style={{ fontSize: 11, color: C.subtle }}>{counter}</span>}
      </div>
      {children}
      {error
        ? <span style={{ fontSize: 11, color: "var(--error-text)" }}>{error}</span>
        : hint && <span style={{ fontSize: 11, color: C.subtle }}>{hint}</span>}
    </div>
  );
}

function SectionTitle({ children }) {
  return (
    <p style={{ gridColumn: "1 / -1", fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.06em", color: C.muted, marginTop: 8, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
      {children}
    </p>
  );
}

/**
 * Profile details form (welcome page and Profile settings).
 * `onSubmit(values)` should save and may throw; its message is shown.
 */
export default function ProfileForm({ profile, fallbackName, submitLabel = "Save", onSubmit, secondary }) {
  const [values, setValues] = useState(() => initialValues(profile, fallbackName));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saved, setSaved] = useState(false);

  const set = (key) => (e) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    setErrors((errs) => ({ ...errs, [key]: undefined }));
    setSaved(false);
  };

  async function submit(e) {
    e.preventDefault();
    const found = validateProfile(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSubmit(values);
      setSaved(true);
    } catch (err) {
      setSaveError(err?.message || String(err));
    } finally {
      setSaving(false);
    }
  }

  const input = (key, props = {}) => (
    <input id={`pf-${key}`} value={values[key]} onChange={set(key)} style={{ ...fieldStyle, borderColor: errors[key] ? "var(--error-text)" : undefined }} {...props} />
  );
  const select = (key, options, placeholder) => (
    <select id={`pf-${key}`} value={values[key]} onChange={set(key)} style={{ ...fieldStyle, cursor: "pointer" }}>
      <option value="">{placeholder}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );

  return (
    <form onSubmit={submit} noValidate>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
        <Field label="Display name *" htmlFor="pf-display_name" error={errors.display_name}
          hint="Shown on the leaderboard and your profile." counter={`${values.display_name.trim().length}/${DISPLAY_NAME_MAX}`}>
          {input("display_name", { maxLength: DISPLAY_NAME_MAX, autoComplete: "nickname", required: true })}
        </Field>
        <Field label="Daily goal" htmlFor="pf-daily_goal" error={errors.daily_goal} hint="Problems per day you're aiming for.">
          {input("daily_goal", { type: "number", min: 1, max: 50, step: 1, inputMode: "numeric" })}
        </Field>

        <Field label="Short bio" htmlFor="pf-bio" error={errors.bio} wide counter={`${values.bio.length}/${LIMITS.bio}`}>
          <textarea id="pf-bio" value={values.bio} onChange={set("bio")} maxLength={LIMITS.bio} rows={2}
            placeholder="e.g. CS student grinding for summer internships"
            style={{ ...fieldStyle, resize: "vertical", minHeight: 64 }} />
        </Field>

        <SectionTitle>About you</SectionTitle>
        <Field label="School or company" htmlFor="pf-organization" error={errors.organization}>
          {input("organization", { maxLength: LIMITS.organization, placeholder: "e.g. IIT Delhi", autoComplete: "organization" })}
        </Field>
        <Field label="Location" htmlFor="pf-location" error={errors.location}>
          {input("location", { maxLength: LIMITS.location, placeholder: "e.g. Bengaluru, India" })}
        </Field>
        <Field label="Experience level" htmlFor="pf-experience_level" error={errors.experience_level}
          hint={EXPERIENCE_LEVELS.find((o) => o.value === values.experience_level)?.hint}>
          {select("experience_level", EXPERIENCE_LEVELS, "Choose a level")}
        </Field>
        <Field label="Main goal" htmlFor="pf-goal" error={errors.goal}>
          {select("goal", GOALS, "Choose a goal")}
        </Field>
        <Field label="Preferred language" htmlFor="pf-preferred_language" error={errors.preferred_language}>
          {select("preferred_language", LANGUAGES, "Choose a language")}
        </Field>

        <SectionTitle>Links (shown on your profile)</SectionTitle>
        <Field label="LeetCode username" htmlFor="pf-leetcode_username" error={errors.leetcode_username} hint="leetcode.com/u/<username>">
          {input("leetcode_username", { maxLength: 41, placeholder: "username", autoCapitalize: "off", spellCheck: false })}
        </Field>
        <Field label="GitHub username" htmlFor="pf-github_username" error={errors.github_username} hint="github.com/<username>">
          {input("github_username", { maxLength: 40, placeholder: "username", autoCapitalize: "off", spellCheck: false })}
        </Field>
      </div>

      {saveError && (
        <p role="alert" style={{ marginTop: 16, padding: "10px 12px", borderRadius: 8, background: "var(--error-bg)", border: "1px solid var(--error-border)", color: "var(--error-text)", fontSize: 13 }}>
          {saveError}
        </p>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
        <button type="submit" disabled={saving}
          style={{ padding: "10px 20px", background: C.blue, border: "none", borderRadius: 8, color: "#fff", fontSize: 14, fontWeight: 700, cursor: "pointer", opacity: saving ? 0.6 : 1, boxShadow: "0 0 20px rgba(0,112,255,0.25)" }}>
          {saving ? "Saving…" : submitLabel}
        </button>
        {secondary}
        {saved && !saving && (
          <span style={{ fontSize: 13, color: C.easy, display: "flex", alignItems: "center", gap: 4 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>check</span> Saved
          </span>
        )}
      </div>
    </form>
  );
}
