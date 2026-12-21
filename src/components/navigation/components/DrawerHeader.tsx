import { X } from "lucide-react";

export function DrawerHeader({ onClose }: { onClose: () => void }) {
    return (
        <div className="flex items-center gap-3 px-4 py-3 border-0 flex-shrink-0 bg-white dark:bg-[#0d1117]">
            <div className="h-10 w-10 rounded-full overflow-hidden flex-shrink-0 bg-white dark:bg-[#161b22] ring-0">
                <svg viewBox="0 0 192 192" xmlns="http://www.w3.org/2000/svg" className="h-full w-full" aria-label="MEDRAE Nursing Logo">
                    <rect x="0" y="0" width="192" height="192" rx="35" fill="#FFFFFF" />
                    <path d="M96 169 C91 165 31 116 20 91 C8 64 23 38 48 32 C67 27 84 35 96 50 C108 35 125 27 144 32 C169 38 184 64 172 91 C161 116 101 165 96 169 Z" fill="#FF1F1F" />
                    <path d="M44 82 L96 63 L150 82 L96 101 Z" fill="#FFFFFF" />
                    <path d="M62 88 V105 C62 111 77 119 96 122 C115 119 130 111 130 105 V88 L96 101 Z" fill="#FFFFFF" />
                    <path d="M62 91 V105 C62 111 77 119 96 122 C115 119 130 111 130 105 V91" fill="none" stroke="#FF1F1F" strokeWidth="3" strokeLinecap="round" />
                    <path d="M96 82 V101" stroke="#FF1F1F" strokeWidth="2.5" />
                    <circle cx="94" cy="82" r="3.5" fill="#FF1F1F" />
                    <path d="M94 82 C86 86 75 88 63 89" fill="none" stroke="#FF1F1F" strokeWidth="2" />
                    <path d="M63 89 C61 94 61 98 61 103" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
                    <circle cx="61" cy="105" r="4" fill="#FFFFFF" />
                    <path d="M57 108 L65 108 L67 122 C63 124 59 124 55 122 Z" fill="#FFFFFF" />
                </svg>
            </div>
            <h2 className="flex-1 text-[20px] font-bold tracking-tight">
                <span className="bg-gradient-to-r from-red-600 to-red-500 bg-clip-text text-transparent">Medrae </span>
                <span className="bg-gradient-to-r from-blue-600 to-blue-500 bg-clip-text text-transparent">Nursing </span>
                <span className="text-[10px] font-bold text-red-500/80 dark:text-red-400/80 ml-1 align-middle">2.0</span>
            </h2>
            <button
                onClick={onClose}
                aria-label="Close menu"
                className="p-2.5 rounded-full bg-slate-100 dark:bg-[#21262d] text-slate-600 dark:text-[#c9d1d9] active:scale-90 transition-transform"
                style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
            >
                <X className="w-4.5 h-4.5" />
            </button>
        </div>
    );
}