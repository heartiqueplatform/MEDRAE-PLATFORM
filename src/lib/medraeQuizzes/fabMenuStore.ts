// src/lib/medraeQuizzes/fabMenuStore.ts
// Tiny external store so the green "+" FAB can hide itself when the
// FloatingCategoryButton menu is open. Both FABs live in different
// components of the MedraeQuizzes module; this store lets them
// coordinate without prop drilling.

type Listener = () => void;

let categoryMenuOpen = false;
const listeners = new Set<Listener>();

const notify = () => {
    listeners.forEach((l) => l());
};

export function setCategoryMenuOpen(open: boolean) {
    if (categoryMenuOpen === open) return;
    categoryMenuOpen = open;
    notify();
}

export function getCategoryMenuOpen(): boolean {
    return categoryMenuOpen;
}

export function subscribeCategoryMenu(listener: Listener) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}