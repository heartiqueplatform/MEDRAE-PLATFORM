// src/workbench/routes.tsx
import { lazy } from "react";
import { Route, Navigate } from "react-router-dom";
import { WorkbenchAccessProvider } from "./access/WorkbenchAccessProvider";
import { WorkbenchLayout } from "./WorkbenchLayout";
import { SyncProvider } from "./sync/SyncProvider";

const Home = lazy(() => import("./pages/Home"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const TasksPage = lazy(() => import("./pages/Tasks"));
const CalendarPage = lazy(() => import("./pages/Calendar"));
const ShiftsPage = lazy(() => import("./pages/Shifts"));
const PlacementsPage = lazy(() => import("./pages/Placements"));
const ClinicalLogPage = lazy(() => import("./pages/ClinicalLog"));
const NotesPage = lazy(() => import("./pages/Notes"));
const GoalsPage = lazy(() => import("./pages/Goals"));
const DocumentsPage = lazy(() => import("./pages/Documents"));
const FinancePage = lazy(() => import("./pages/Finance"));
const ReportsPage = lazy(() => import("./pages/Reports"));
const PersonalisationPage = lazy(() =>
    import("./settings/PersonalisationPage").then((m) => ({ default: m.PersonalisationPage })),
);
export const workbenchRoutes = (
    <Route
        path="/workbench"
        element={
            <WorkbenchAccessProvider>
                <SyncProvider>
                    <WorkbenchLayout />
                </SyncProvider>
            </WorkbenchAccessProvider>
        }
    >
        <Route path="personalisation" element={<PersonalisationPage />} />
        <Route index element={<Home />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="shifts" element={<ShiftsPage />} />
        <Route path="placements" element={<PlacementsPage />} />
        <Route path="clinical-log" element={<ClinicalLogPage />} />
        <Route path="notes" element={<NotesPage />} />
        <Route path="goals" element={<GoalsPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="finance" element={<FinancePage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/workbench" replace />} />
    </Route>
);