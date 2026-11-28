import type { TourStep } from "@/components/tour/OnboardingTour";

export const WORKSPACE_TOUR: TourStep[] = [
  {
    title: "Welcome to RentalHRM",
    body: "This short tour shows where everything lives. You can skip it now and revisit it at any time.",
  },
  {
    target: "nav",
    title: "Main navigation",
    body: "Apartments and rooms, utility readings, payments, the activity log and settings are all one click away here.",
  },
  {
    target: "notifications",
    title: "Things needing attention",
    body: "The bell collects overdue payments, missing meter readings and contracts that are ending soon.",
  },
  {
    target: "theme",
    title: "Light or dark",
    body: "Switch between light mode, dark mode, or follow your device setting.",
  },
  {
    target: "account",
    title: "Your account",
    body: "Manage two-factor authentication, enter a license key, and see when your account expires.",
  },
  {
    target: "tour",
    title: "Revisit this tour",
    body: "Click the compass button whenever you want to see this tour again.",
  },
];

export const ADMIN_TOUR: TourStep[] = [
  {
    title: "Welcome, administrator",
    body: "You manage the whole platform: workspaces, users, license keys and system settings.",
  },
  {
    target: "admin-nav",
    title: "Administration",
    body: "Workspaces, Users (approve, expire, renew, reset passwords), License keys, Languages and Settings (Google sign-in, landing page).",
  },
  {
    target: "theme",
    title: "Light or dark",
    body: "Switch between light mode, dark mode, or follow your device setting.",
  },
  {
    target: "account",
    title: "Your account",
    body: "Turn on two-factor authentication for the administrator account.",
  },
  {
    target: "tour",
    title: "Revisit this tour",
    body: "Click the compass button whenever you want to see this tour again.",
  },
];
