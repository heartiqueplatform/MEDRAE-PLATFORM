import {
    createContext,
    useContext,
    useEffect,
    useState,
    ReactNode,
    useRef,
} from "react";
import { authManager } from "@/lib/authManager";

type AuthContextType = {
    user: any | null;
    session: any | null;
    loading: boolean;
    initialized: boolean;
};

const AuthContext = createContext<AuthContextType>({
    user: null,
    session: null,
    loading: true,
    initialized: false,
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    // Single getState() call at mount — reused for state + refs.
    const initial = authManager.getState();
    const [authState, setAuthState] = useState<AuthContextType>(initial);

    const lastUserIdRef = useRef<string | null>(initial?.user?.id ?? null);
    const lastSessionRef = useRef<any>(initial?.session ?? null);
    const lastLoadingRef = useRef<boolean>(initial?.loading ?? true);
    const lastInitializedRef = useRef<boolean>(initial?.initialized ?? false);

    useEffect(() => {
        authManager.initialize();

        const unsubscribe = authManager.subscribe((state) => {
            const nextUserId = state?.user?.id ?? null;
            const nextSession = state?.session ?? null;
            const nextLoading = state?.loading ?? true;
            const nextInitialized = state?.initialized ?? false;

            if (
                nextUserId === lastUserIdRef.current &&
                nextSession === lastSessionRef.current &&
                nextLoading === lastLoadingRef.current &&
                nextInitialized === lastInitializedRef.current
            ) {
                return;
            }

            lastUserIdRef.current = nextUserId;
            lastSessionRef.current = nextSession;
            lastLoadingRef.current = nextLoading;
            lastInitializedRef.current = nextInitialized;
            setAuthState(state);
        });

        return () => unsubscribe();
    }, []);

    return (
        <AuthContext.Provider value={authState}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);