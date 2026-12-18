// src/components/chatroom/dm/dmInteractions.ts
// ─────────────────────────────────────────────────────────────
// Send + respond to personal_interactions.
// Question/Challenge senders come from dmBank.
// ─────────────────────────────────────────────────────────────
import { useCallback } from "react";
import { supabase } from "@/lib/supabaseClient";
import { haptic } from "@/lib/haptics";
import { toast } from "@/hooks/use-toast";
import { buildInteractionPayload, type InteractionMode } from "../interactionConfig";
import type { InteractionTemplate, InteractionType, PersonalInteraction } from "../types";
import type { QuestionSnapshot, ChallengeSnapshot } from "./dmTypes";

const vibrate = (ms = 30) => { try { haptic(ms); } catch { /* ignore */ } };

export interface UseDMInteractionsArgs {
    currentUserId: string | undefined;
    templates: InteractionTemplate[];
}

export function useDMInteractions({ currentUserId, templates }: UseDMInteractionsArgs) {
    const sendInteraction = useCallback(async (params: {
        threadId: string;
        recipientId: string;
        type: InteractionType;
        templateId: number | null;
        templatePayload: Record<string, unknown>;
        mode: InteractionMode;
        userFields?: Record<string, string>;
        note?: string;
    }) => {
        if (!currentUserId) return;
        if (params.recipientId === currentUserId) {
            console.warn("[dm] sendInteraction: recipient is self — aborting");
            return;
        }
        const built = buildInteractionPayload(
            params.type, params.templatePayload, params.mode, params.userFields, params.note
        );
        const payload: Record<string, unknown> = { ...built };
        const tpl = params.templateId
            ? templates.find((t) => t.id === params.templateId)
            : undefined;
        if (tpl) {
            payload.title = tpl.title;
            payload.body = tpl.body;
        }
        const { error } = await supabase.from("personal_interactions").insert([{
            sender_id: currentUserId,
            recipient_id: params.recipientId,
            thread_id: params.threadId,
            type: params.type,
            template_id: params.templateId,
            payload,
            status: "sent",
        }]);
        if (error) {
            console.error("[dm] sendInteraction failed:", error);
            try { localStorage.setItem("dm_last_error", JSON.stringify(error)); } catch { }
            toast({ title: "Could not send", description: error.message, variant: "destructive" });
            return;
        }
        try {
            await supabase.from("dm_threads")
                .update({ last_message_at: new Date().toISOString() })
                .eq("id", params.threadId);
        } catch { /* ignore */ }
        vibrate(40);
    }, [currentUserId, templates]);

    const sendQuestion = useCallback(async (params: {
        threadId: string;
        recipientId: string;
        snapshot: QuestionSnapshot;
        note?: string;
    }) => {
        if (!currentUserId) return;
        if (params.recipientId === currentUserId) return;
        const payload: Record<string, unknown> = { ...params.snapshot };
        if (params.note && params.note.trim()) payload.note = params.note.trim();
        const { error } = await supabase.from("personal_interactions").insert([{
            sender_id: currentUserId,
            recipient_id: params.recipientId,
            thread_id: params.threadId,
            type: "question",
            template_id: null,
            payload,
            status: "sent",
        }]);
        if (error) {
            console.error("[dm] sendQuestion failed:", error);
            toast({ title: "Could not send question", description: error.message, variant: "destructive" });
            return;
        }
        try {
            await supabase.from("dm_threads")
                .update({ last_message_at: new Date().toISOString() })
                .eq("id", params.threadId);
        } catch { /* ignore */ }
        vibrate(40);
    }, [currentUserId]);

    const sendChallenge = useCallback(async (params: {
        threadId: string;
        recipientId: string;
        snapshot: ChallengeSnapshot;
        note?: string;
    }) => {
        if (!currentUserId) return;
        if (params.recipientId === currentUserId) return;
        const payload: Record<string, unknown> = {
            title: params.snapshot.title,
            questions: params.snapshot.questions,
        };
        if (params.note && params.note.trim()) payload.note = params.note.trim();
        const { error } = await supabase.from("personal_interactions").insert([{
            sender_id: currentUserId,
            recipient_id: params.recipientId,
            thread_id: params.threadId,
            type: "challenge",
            template_id: null,
            payload,
            status: "sent",
        }]);
        if (error) {
            console.error("[dm] sendChallenge failed:", error);
            toast({ title: "Could not send challenge", description: error.message, variant: "destructive" });
            return;
        }
        try {
            await supabase.from("dm_threads")
                .update({ last_message_at: new Date().toISOString() })
                .eq("id", params.threadId);
        } catch { /* ignore */ }
        vibrate(40);
    }, [currentUserId]);

    const respondToInteraction = useCallback(async (
        interactionId: number,
        response: Record<string, unknown>
    ) => {
        const { error } = await supabase
            .from("personal_interactions")
            .update({
                response,
                status: "responded",
                responded_at: new Date().toISOString(),
            })
            .eq("id", interactionId);
        if (error) {
            toast({ title: "Could not respond", description: error.message, variant: "destructive" });
            return;
        }
        vibrate(30);
    }, []);

    const dismissInteraction = useCallback(async (interactionId: number) => {
        await supabase
            .from("personal_interactions")
            .update({ status: "dismissed" })
            .eq("id", interactionId);
    }, []);

    return {
        sendInteraction, sendQuestion, sendChallenge,
        respondToInteraction, dismissInteraction,
    };
}