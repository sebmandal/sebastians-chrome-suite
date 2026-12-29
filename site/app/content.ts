export const repository =
  "https://github.com/sebmandal/sebastians-chrome-suite";
export const modules = [
  {
    id: "fullscreen",
    title: "In-window fullscreen",
    folder: "windowed",
    description:
      "On my 49-inch monitor, going fullscreen hid everything beside Chrome. Now the video fills just the window.",
  },
  {
    id: "shortcuts",
    title: "Website shortcuts",
    folder: "site-shortcuts",
    description:
      "Chrome used to send me to the address bar. Now I can use the same shortcut to search the site I'm on.",
  },
] as const;

export function asset(file: string) {
  return (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/" + file;
}
