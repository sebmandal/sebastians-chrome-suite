import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Download } from "lucide-react";
import { asset, repository } from "./content";

export function Installation() {
  return (
    <>
      <DialogHeader>
        <DialogTitle>Install the suite</DialogTitle>
        <DialogDescription>
          Free and open source. For desktop Chrome 123 or later.
        </DialogDescription>
      </DialogHeader>
      <Button asChild size="lg">
        <a href={asset("sebastians-chrome-suite.zip")} download>
          <Download data-icon="inline-start" />
          Download ZIP
        </a>
      </Button>
      <ol className="flex list-decimal flex-col gap-2 pl-5">
        <li>Unzip the download somewhere you can keep it.</li>
        <li>
          Open <code>chrome://extensions</code> and turn on{" "}
          <strong>Developer mode</strong>.
        </li>
        <li>
          Click <strong>Load unpacked</strong>, choose the <code>dist</code>{" "}
          folder and refresh your tabs.
        </li>
      </ol>
      <details className="border-y py-3">
        <summary className="cursor-pointer font-semibold">
          Hide the browser frame on Windows
        </summary>
        <div className="mt-3 flex flex-col gap-2">
          <p>
            Copy the extension ID from Chrome. In the unzipped folder, open
            PowerShell and run this command with your ID.
          </p>
          <code className="rounded-md bg-muted p-3 break-all">{String.raw`.\windows\install.ps1 -ExtensionId YOUR_EXTENSION_ID`}</code>
          <p>
            The script compiles the helper locally and registers it for that
            extension ID.
          </p>
        </div>
      </details>
      <a
        href={repository + "#permissions"}
        className="underline underline-offset-4"
      >
        Review permissions and source ↗
      </a>
    </>
  );
}
