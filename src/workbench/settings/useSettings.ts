// src/workbench/settings/useSettings.ts
// One settings record per user, stored in the `settings` Dexie table.
// Created lazily on first read. Reactive via useLiveQuery.
import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/context/AuthProvider";
import { db, type WorkbenchSettings } from "../db/schema";
import { getDeviceId } from "../db/device";
import { DEFAULT_SETTINGS, type WorkbenchSettingsData } from "./defaults";

const SETTINGS_ROW_ID = (uid: string) => `settings:${uid}`;

function defaultsRow(uid: string): WorkbenchSettings {
    const now = Date.now();
    return {
        id: SETTINGS_ROW_ID(uid),
        user_id: uid,
        created_at: now,
        updated_at: now,
        deleted_at: null,
        version: 1,
        device_id: getDeviceId(),
        synced_at: null,
        ...DEFAULT_SETTINGS,
    };
}

export function useSettings() {
    const { user } = useAuth();
    const uid = user?.id ?? "";

    const row = useLiveQuery(
        () => (uid ? db.settings.get(SETTINGS_ROW_ID(uid)) : Promise.resolve(undefined)),
        [uid],
    );

    // Lazily create the row on first read.
    useEffect(() => {
        if (!uid) return;
        if (row === undefined) return; // still loading
        if (row) return; // exists
        db.settings.put(defaultsRow(uid)).catch(() => { });
    }, [uid, row]);

    const data: WorkbenchSettingsData = row
        ? {
            profile: row.profile,
            enabled_modules: row.enabled_modules as any,
            dashboard_widgets: row.dashboard_widgets as any,
            task_categories: row.task_categories,
            event_categories: row.event_categories,
            shift_types: row.shift_types,
            placement_departments: row.placement_departments,
            competency_categories: row.competency_categories,
            note_folders: row.note_folders,
            goal_categories: row.goal_categories,
            finance_income_categories: row.finance_income_categories,
            finance_expense_categories: row.finance_expense_categories,
            first_day_of_week: row.first_day_of_week as 0 | 1,
            currency: row.currency,
            date_format: row.date_format as any,
        }
        : DEFAULT_SETTINGS;

    async function update(patch: Partial<WorkbenchSettingsData>) {
        if (!uid) return;
        const current = row ?? defaultsRow(uid);
        await db.settings.put({
            ...current,
            ...patch,
            updated_at: Date.now(),
            version: (current.version ?? 0) + 1,
            synced_at: null,
        });
    }

    return { data, loading: row === undefined, update, hasRow: !!row };
}