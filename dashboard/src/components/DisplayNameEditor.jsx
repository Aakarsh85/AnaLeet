import React, { useState, useEffect } from "react";
import { updateDisplayName, validateDisplayName, DISPLAY_NAME_MAX } from "../lib/profiles.js";
import { C } from "./UI.jsx";

// Lets the signed-in user change the name other users see (Leaderboard and
// their profile page).
export default function DisplayNameEditor({ userId, currentName, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(currentName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => setName(currentName), [currentName]);

  async function save(e) {
    e.preventDefault();
    const invalid = validateDisplayName(name);
    if (invalid) { setError(invalid); return; }
    setSaving(true);
    try {
      await updateDisplayName(userId, name);
      setError(null);
      setEditing(false);
      onSaved?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <button onClick={() => setEditing(true)} title="Change the name other users see"
        style={{ background: "transparent", border: "none", color: C.blue, fontSize: 12, cursor: "pointer", padding: 0, display: "flex", alignItems: "center", gap: 4 }}>
        <span className="material-symbols-outlined" style={{ fontSize: 14 }}>edit</span>
        Change display name
      </button>
    );
  }

  return (
    <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", gap: 6 }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={DISPLAY_NAME_MAX} autoFocus
          aria-label="Display name"
          style={{ flex: 1, minWidth: 0, padding: "6px 10px", background: "#0e0e10", border: "1px solid #23232E", borderRadius: 6, color: "#e5e1e4", fontSize: 13, outline: "none" }} />
        <button type="submit" disabled={saving}
          style={{ padding: "6px 10px", background: C.blue, border: "none", borderRadius: 6, color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", opacity: saving ? 0.6 : 1 }}>
          Save
        </button>
        <button type="button" onClick={() => { setEditing(false); setName(currentName); setError(null); }}
          style={{ padding: "6px 10px", background: "transparent", border: "1px solid #23232E", borderRadius: 6, color: C.muted, fontSize: 12, cursor: "pointer" }}>
          Cancel
        </button>
      </div>
      {error && <span style={{ fontSize: 11, color: "#ffb4ab" }}>{error}</span>}
    </form>
  );
}
