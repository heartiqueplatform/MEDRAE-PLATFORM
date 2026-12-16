// src/components/simulation/panels/PaperCard.tsx
import { memo } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    CheckCircle,
    ChevronRight,
    Clock,
    Crown,
    FileText,
    Lock,
    RotateCcw,
    Sparkles,
} from "lucide-react";
import type { SimulationPaper } from "../types";

type Props = {
    paper: SimulationPaper;
    isPremium: boolean | null;
    onBegin: (paper: SimulationPaper) => void;
    onUnlock: (paper: SimulationPaper) => void;
    onReset: (paper: SimulationPaper) => void;
    resettingId: string | null;
};

export const PaperCard = memo(function PaperCard({
    paper,
    isPremium,
    onBegin,
    onUnlock,
    onReset,
    resettingId,
}: Props) {
    // Premium is null while we don't know yet — treat as locked
    // until lib/subscription.ts resolves. Avoids flashing unlocked
    // for non-premium users.
    const premium = isPremium === true;
    const canAccess = premium ? true : !!paper.is_free;
    const isLocked = !canAccess && !paper.is_done;

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            layout
        >
            <Card
                className={`group relative h-full flex flex-col border-0 shadow-none transition-all duration-300 rounded-2xl md:rounded-3xl overflow-hidden bg-white ${paper.is_done
                    ? "bg-slate-50/50"
                    : isLocked
                        ? "bg-slate-50"
                        : "hover:-translate-y-1"
                    }`}
            >
                <div
                    className={`h-1.5 w-full ${paper.is_done
                        ? "bg-green-500"
                        : isLocked
                            ? "bg-slate-300"
                            : "bg-blue-600"
                        }`}
                />

                <CardHeader className="pb-4">
                    <div className="flex justify-between items-start mb-4">
                        <div
                            className={`p-3 rounded-2xl ${paper.is_done
                                ? "bg-green-100 text-green-600"
                                : isLocked
                                    ? "bg-slate-200 text-slate-500"
                                    : "bg-blue-50 text-blue-600"
                                }`}
                        >
                            <FileText className="w-6 h-6" />
                        </div>

                        <div className="flex flex-col items-end gap-2">
                            {paper.is_done ? (
                                <Badge className="bg-green-100 text-green-700 border-0 uppercase text-[10px] font-bold">
                                    Completed
                                </Badge>
                            ) : premium ? (
                                <Badge className="bg-blue-100 text-blue-700 border-0 uppercase text-[10px] font-bold flex gap-1 items-center">
                                    <Crown className="w-3 h-3" /> Premium Access
                                </Badge>
                            ) : paper.is_free ? (
                                <Badge className="bg-emerald-100 text-emerald-700 border-0 uppercase text-[10px] font-bold">
                                    Standard Free
                                </Badge>
                            ) : (
                                <Badge className="bg-amber-100 text-amber-700 border-0 uppercase text-[10px] font-bold flex gap-1 items-center">
                                    <Lock className="w-3 h-3" /> Pro Required
                                </Badge>
                            )}
                        </div>
                    </div>

                    <CardTitle
                        className={`text-xl font-bold leading-tight ${isLocked ? "text-slate-400" : "text-slate-800"
                            }`}
                    >
                        {paper.title}
                    </CardTitle>
                </CardHeader>

                <CardContent className="flex-1">
                    <p className="text-sm text-slate-500 leading-relaxed line-clamp-3">
                        {paper.description ||
                            "Comprehensive NCK-aligned simulation paper covering core nursing competencies and clinical reasoning."}
                    </p>
                    {paper.duration && (
                        <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
                            <Clock className="w-3 h-3" />
                            <span>Duration: {paper.duration} minutes</span>
                        </div>
                    )}
                </CardContent>

                <CardFooter className="pt-0 pb-6 px-6">
                    {paper.is_done ? (
                        <div className="w-full space-y-3">
                            <div className="flex items-center gap-2 text-green-600 bg-green-50 p-3 rounded-xl">
                                <CheckCircle className="w-4 h-4 flex-shrink-0" />
                                <span className="text-xs font-bold uppercase tracking-tight">
                                    Record on file
                                </span>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                className="w-full border-0 bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-600 transition-all font-bold group"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onReset(paper);
                                }}
                                disabled={resettingId === paper.id}
                            >
                                <RotateCcw
                                    className={`w-4 h-4 mr-2 ${resettingId === paper.id
                                        ? "animate-spin"
                                        : "group-hover:-rotate-45 transition-transform"
                                        }`}
                                />
                                {resettingId === paper.id
                                    ? "Wiping Data..."
                                    : "Reset Submission"}
                            </Button>
                        </div>
                    ) : (
                        <Button
                            className={`w-full h-12 rounded-xl font-bold transition-all active:scale-[0.98] border-0 ${canAccess
                                ? "bg-blue-600 hover:bg-blue-700 text-white group"
                                : "bg-amber-500 hover:bg-amber-600 text-white"
                                }`}
                            onClick={() => {
                                if (canAccess) onBegin(paper);
                                else onUnlock(paper);
                            }}
                        >
                            {canAccess ? (
                                <>
                                    Begin Assessment{" "}
                                    <ChevronRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                                </>
                            ) : (
                                <>
                                    <Sparkles className="w-4 h-4 mr-2 animate-pulse" />{" "}
                                    Unlock Assessment
                                </>
                            )}
                        </Button>
                    )}
                </CardFooter>
            </Card>
        </motion.div>
    );
});