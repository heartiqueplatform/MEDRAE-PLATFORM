import { Menu, Transition } from "@headlessui/react";
import { Fragment, ReactNode } from "react";

export function NavMenu({
    label,
    children,
    activeLabel,
    icon,
    anchor = "bottom start",
}: {
    label: string;
    children: ReactNode;
    activeLabel?: string;
    icon?: ReactNode;
    anchor?: "bottom start" | "bottom end" | "bottom";
}) {
    return (
        <Menu as="div" className="relative">
            {({ open }) => (
                <>
                    <Menu.Button
                        className="flex items-center gap-1.5 h-12 px-0 text-[13px] font-bold text-slate-700 hover:text-slate-900 transition-colors focus:outline-none"
                        style={{ touchAction: "manipulation" }}
                    >
                        {icon ?? activeLabel ?? label}
                    </Menu.Button>

                    <Transition
                        as={Fragment}
                        enter="transition ease-out duration-150"
                        enterFrom="opacity-0 translate-y-1"
                        enterTo="opacity-100 translate-y-0"
                        leave="transition ease-in duration-100"
                        leaveFrom="opacity-100 translate-y-0"
                        leaveTo="opacity-0 translate-y-1"
                    >
                        <Menu.Items
                            anchor={anchor}
                            className="mt-2 w-72 rounded-2xl bg-white
                         shadow-xl ring-1 ring-slate-900/5 p-2
                         focus:outline-none z-50"
                        >
                            {children}
                        </Menu.Items>
                    </Transition>
                </>
            )}
        </Menu>
    );
}