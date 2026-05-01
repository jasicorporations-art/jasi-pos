import { Session } from "@supabase/supabase-js";
import { createContext, useEffect, useMemo, useState } from "react";
import { getAuthEmailRedirectTo } from "@/lib/authRedirect";
import { supabase } from "@/lib/supabase";
import { logAuditEvent } from "@/modules/audit/auditService";

type AuthContextValue = {
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session);
        setLoading(false);
      }
    });

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      loading,
      async signIn(email: string, password: string) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data } = await supabase.auth.getUser();
        const actorUserId = data.user?.id;
        if (actorUserId) {
          void logAuditEvent({
            actorUserId,
            action: "auth.login",
            entityType: "auth_session",
            metadata: { email }
          });
        }
      },
      async signUp(email: string, password: string, fullName: string) {
        const redirectTo = getAuthEmailRedirectTo();
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: {
              full_name: fullName
            }
          }
        });
        if (error) throw error;
      },
      async signOut() {
        const actorUserId = session?.user.id;
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        if (actorUserId) {
          void logAuditEvent({
            actorUserId,
            action: "auth.logout",
            entityType: "auth_session"
          });
        }
      }
    }),
    [loading, session]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
