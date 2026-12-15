// src/components/ui/Avatar.tsx
import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";

import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Existing primitives — unchanged                                   */
/* ------------------------------------------------------------------ */

const Avatar = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full",
      className
    )}
    {...props}
  />
));
Avatar.displayName = AvatarPrimitive.Root.displayName;

const AvatarImage = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Image>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Image>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Image
    ref={ref}
    className={cn("aspect-square h-full w-full object-cover", className)}
    {...props}
  />
));
AvatarImage.displayName = AvatarPrimitive.Image.displayName;

const AvatarFallback = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Fallback>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    className={cn(
      "flex h-full w-full items-center justify-center rounded-full bg-muted",
      className
    )}
    {...props}
  />
));
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName;

/* ------------------------------------------------------------------ */
/*  Convenience wrapper — new                                         */
/*                                                                    */
/*  Usage:                                                            */
/*    <UserAvatar src={profile.avatar_url} name={profile.name} size="lg" /> */
/*                                                                    */
/*  Renders the image if it loads, otherwise shows initials on a      */
/*  deterministic per-user colour. No image file needed, no network   */
/*  request for the fallback, no broken-image icon ever.              */
/* ------------------------------------------------------------------ */

export type UserAvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<UserAvatarSize, number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 80,
  xl: 96,
};

const TEXT_CLASS: Record<UserAvatarSize, string> = {
  xs: "text-[10px] font-bold",
  sm: "text-[11px] font-bold",
  md: "text-[13px] font-bold",
  lg: "text-[22px] font-bold",
  xl: "text-[26px] font-bold",
};

// Deterministic per-user palette — same name → same colour, forever.
const USER_AVATAR_PALETTE = [
  { bg: "#3b82f6", fg: "#ffffff" }, // blue
  { bg: "#10b981", fg: "#ffffff" }, // emerald
  { bg: "#f59e0b", fg: "#ffffff" }, // amber
  { bg: "#8b5cf6", fg: "#ffffff" }, // violet
  { bg: "#ec4899", fg: "#ffffff" }, // pink
  { bg: "#06b6d4", fg: "#ffffff" }, // cyan
] as const;

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function pickUserColour(name: string) {
  const key = (name || "?").trim().toLowerCase();
  return USER_AVATAR_PALETTE[hashName(key) % USER_AVATAR_PALETTE.length];
}

function getUserInitials(name: string): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "?";
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export interface UserAvatarProps {
  /** Image URL. May be null/undefined/empty — initials will render. */
  src?: string | null;
  /** Display name — used for initials and deterministic colour. */
  name?: string | null;
  /** Fixed size token. No arbitrary pixel values. */
  size?: UserAvatarSize;
  /** Extra classes on the root (e.g. ring, custom rounding). */
  className?: string;
  /** Alt text override. Defaults to "{name}'s avatar". */
  alt?: string;
}

export const UserAvatar = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Root>,
  UserAvatarProps
>(({ src, name, size = "md", className = "", alt }, ref) => {
  const px = SIZE_PX[size];
  const cleanSrc = typeof src === "string" ? src.trim() : "";
  const displayName = (name || "").trim() || "?";
  const colour = pickUserColour(displayName);
  const initials = getUserInitials(displayName);
  const altText = alt ?? `${displayName}'s avatar`;

  return (
    <Avatar
      ref={ref}
      className={cn("shrink-0", className)}
      style={{ width: px, height: px }}
    >
      {cleanSrc ? (
        <AvatarImage
          src={cleanSrc}
          alt={altText}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
        />
      ) : null}
      <AvatarFallback
        delayMs={cleanSrc ? 0 : 0}
        className={cn(TEXT_CLASS[size])}
        style={{ backgroundColor: colour.bg, color: colour.fg }}
      >
        {initials}
      </AvatarFallback>
    </Avatar>
  );
});
UserAvatar.displayName = "UserAvatar";

export { Avatar, AvatarImage, AvatarFallback };