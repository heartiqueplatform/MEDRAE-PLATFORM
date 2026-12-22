// src/lib/widgetBridge.ts
import { registerPlugin, Capacitor } from "@capacitor/core";

interface WidgetBridgePlugin {
    setData(opts: {
        widget: "countdown" | "trivia";
        title: string;
        body: string;
        sub: string;
    }): Promise<void>;
    setOngoing(opts: { title: string; body: string }): Promise<void>;
    stopOngoing(): Promise<void>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>("WidgetBridge");

/** Push countdown data to the home-screen widget. No-op on web. */
export async function pushCountdownWidget(data: {
    title: string;
    body: string;
    sub?: string;
}) {
    if (!Capacitor.isNativePlatform()) return;
    try {
        await WidgetBridge.setData({
            widget: "countdown",
            title: data.title,
            body: data.body,
            sub: data.sub ?? "",
        });
    } catch {
        /* never crash the app over a widget update */
    }
}

/** Push trivia data to the home-screen widget. No-op on web. */
export async function pushTriviaWidget(data: {
    title: string;
    body: string;
    sub?: string;
}) {
    if (!Capacitor.isNativePlatform()) return;
    try {
        await WidgetBridge.setData({
            widget: "trivia",
            title: data.title,
            body: data.body,
            sub: data.sub ?? "",
        });
    } catch {
        /* ignore */
    }
}

/** Start / update the pinned "ongoing" notification at the top of the shade. */
export async function startOngoingNotification(data: {
    title: string;
    body: string;
}): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
        await WidgetBridge.setOngoing(data);
    } catch {
        /* ignore */
    }
}

/** Stop the pinned ongoing notification. */
export async function stopOngoingNotification(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
        await WidgetBridge.stopOngoing();
    } catch {
        /* ignore */
    }
}