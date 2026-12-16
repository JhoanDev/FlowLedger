import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { requestIntent, type NavIntent } from "@/lib/navigation-intent";

/** Navigates to a screen already focused on something (see lib/navigation-intent). */
export function useAppNavigate() {
  const router = useRouter();
  return useCallback(
    (intent: NavIntent) => {
      requestIntent(intent);
      router.push(intent.to);
    },
    [router]
  );
}
