"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { Download, Keyboard, Maximize } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { modules } from "./content";
import { Installation } from "./installation";

type Panel = "search" | "install";
const ActionContext = createContext<{
  open: (panel: Panel) => void;
  active: boolean;
} | null>(null);

export function useActions() {
  const actions = useContext(ActionContext);
  if (!actions) throw new Error("Missing Actions provider");
  return actions;
}

export function InstallButton({
  children,
  primary,
}: {
  children: ReactNode;
  primary?: boolean;
}) {
  const { open } = useActions();
  return (
    <Button
      aria-haspopup="dialog"
      variant={primary ? "suite" : "link"}
      onClick={() => open("install")}
    >
      {children}
    </Button>
  );
}

export function SearchKeys() {
  const { open } = useActions();
  const [key, setKey] = useState("Ctrl");
  useEffect(() => {
    if (navigator.platform.startsWith("Mac")) setKey("⌘");
  }, []);
  return (
    <button
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K"
      id="try-search"
      aria-label="Try the shortcut"
      onClick={() => open("search")}
    >
      <kbd>{key}</kbd>
      <kbd>K</kbd>
    </button>
  );
}

function Palette({
  navigate,
  install,
}: {
  navigate: (id: string) => void;
  install: () => void;
}) {
  return (
    <>
      <DialogHeader className="sr-only">
        <DialogTitle>Search this page</DialogTitle>
        <DialogDescription>
          Choose a module or open the installation guide.
        </DialogDescription>
      </DialogHeader>
      <Command loop label="Search this page">
        <CommandInput placeholder="Search this page" autoFocus />
        <CommandList>
          <CommandEmpty>No matches on this page.</CommandEmpty>
          <CommandGroup>
            {modules.map(({ id, title }) => (
              <CommandItem key={id} onSelect={() => navigate(id)}>
                {id === "fullscreen" ? <Maximize /> : <Keyboard />}
                {title}
              </CommandItem>
            ))}
            <CommandItem onSelect={install}>
              <Download />
              Installation guide
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </>
  );
}

export function Actions({ children }: { children: ReactNode }) {
  // Keep the current panel mounted through the Radix exit animation.
  const [panel, setPanel] = useState<Panel>("search");
  const [visible, setVisible] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  function open(next: Panel) {
    opener.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setPanel(next);
    setVisible(true);
  }
  useHotkeys(
    ["ctrl+k", "meta+k"],
    (event) => {
      if (event.repeat || event.isComposing) return;
      if (visible) setVisible(false);
      else open("search");
    },
    { preventDefault: true, enableOnFormTags: ["INPUT"] },
    [visible],
  );
  function navigate(id: string) {
    opener.current = null;
    setVisible(false);
    window.location.hash = id;
  }
  return (
    <ActionContext value={{ open, active: visible }}>
      {children}
      <Dialog open={visible} onOpenChange={setVisible}>
        <DialogContent
          showCloseButton={panel === "install"}
          data-lenis-prevent
          className={
            panel === "install"
              ? "max-h-[85svh] overflow-y-auto p-6 sm:max-w-lg"
              : "overflow-hidden p-1 sm:max-w-lg"
          }
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus({ preventScroll: true });
          }}
        >
          {panel === "install" ? (
            <Installation />
          ) : (
            <Palette navigate={navigate} install={() => setPanel("install")} />
          )}
        </DialogContent>
      </Dialog>
    </ActionContext>
  );
}
