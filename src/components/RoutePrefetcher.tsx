// src/components/RoutePrefetcher.tsx
//
// Mounted once in App.tsx. Delegates to `preloadAllRoutes()` so there is
// exactly ONE prefetch system (previous version duplicated 13 routes that
// routePreload.ts also warmed → 34 import() calls per boot).
//
// No local route map here. If you need to add a route, add it to
// `PREFETCHABLE_PAGE_LOADERS` in `src/navigation/routePreload.ts`.
import { useEffect } from "react";
import { preloadAllRoutes } from "@/navigation/routePreload";

export function RoutePrefetcher() {
    useEffect(() => {
        if (typeof window === "undefined") return;

        // Defers to requestIdleCallback internally; respects saveData,
        // effectiveType, role (via localStorage), and visibility.
        preloadAllRoutes(400);

        // Cleanup: nothing to cancel — preloadAllRoutes aborts on
        // document.hidden, and each setTimeout is short-lived.
        return () => { };
    }, []);

    return null;
}