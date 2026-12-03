import { createContext, createElement, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "../App.jsx";
import { fetchMyProfile, saveMyProfile, needsOnboarding } from "./profiles.js";

// The signed-in user's own profile (display name, details, daily goal), shared
// by the sidebar, the welcome page, Profile settings and the dashboard.

export const MyProfileContext = createContext(null);

export function MyProfileProvider({ children }) {
  const { user } = useAuth();
  const [state, setState] = useState({ userId: null, profile: null, error: null });

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const profile = await fetchMyProfile(user.id);
      setState({ userId: user.id, profile, error: null });
    } catch (err) {
      setState({ userId: user.id, profile: null, error: err?.message || String(err) });
    }
  }, [user]);

  useEffect(() => {
    if (user) load();
    else setState({ userId: null, profile: null, error: null });
  }, [user, load]);

  const save = useCallback(async (fields, { onboard = false } = {}) => {
    const row = await saveMyProfile(user.id, fields, { exists: state.profile !== null, onboard });
    setState({ userId: user.id, profile: row, error: null });
    return row;
  }, [user, state.profile]);

  const loading = !!user && state.userId !== user.id;
  const value = {
    profile: state.profile,
    error: state.error,
    loading,
    needsOnboarding: !!user && !loading && needsOnboarding(state.profile, state.error),
    refresh: load,
    save,
  };
  return createElement(MyProfileContext.Provider, { value }, children);
}

/** { profile, error, loading, needsOnboarding, refresh, save } */
export function useMyProfile() {
  const ctx = useContext(MyProfileContext);
  if (!ctx) throw new Error("useMyProfile must be used inside <MyProfileProvider>");
  return ctx;
}
