// src/pages/ListenPage.tsx
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { MusicPlayer } from "@/components/MusicPlayer";

export default function ListenPage() {
    const navigate = useNavigate();

    useEffect(() => {
        // If the global overlay controller is mounted (it is on most pages),
        // open it directly and bounce back — no full page render of MusicPlayer.
        const opener = (window as any).__studifyOpen;
        if (typeof opener === "function") {
            opener("episodes");
            // Return to previous page so /listen isn't kept in history
            navigate(-1);
        }
    }, [navigate]);

    // Fallback: direct URL visit or overlay not mounted → render inline
    return (
        <div className="fixed inset-0 w-full bg-background dark:bg-[#0d1117]">
            <MusicPlayer forceOpen />
        </div>
    );
}