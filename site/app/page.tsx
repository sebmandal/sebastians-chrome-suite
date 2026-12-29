import { Button } from "@/components/ui/button";
import { modules, asset, repository } from "./content";
import { GitHubIcon, ChromeIcon } from "./icons";
import { Actions, InstallButton, SearchKeys } from "./actions";
import { FullscreenPreview } from "./preview";
import { Landscape } from "./landscape";

export default function Home() {
  return (
    <Actions>
      <Landscape />
      <header>
        <a className="brand" href="#top">
          <img src={asset("mark.svg")} width={36} height={36} alt="" />
          Sebastian's Chrome Suite
        </a>
        <nav aria-label="Main">
          <a href="#fullscreen">Fullscreen</a>
          <a href="#shortcuts">Shortcuts</a>
          <Button asChild variant="suite">
            <a className="github" href={repository}>
              <GitHubIcon />
              GitHub
              <svg className="stroke" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 13 13 3M4 3h9v9" />
              </svg>
            </a>
          </Button>
        </nav>
      </header>
      <main>
        <div className="welcome">
          <div className="title">
            <h1>
              Make Chrome <span>usable again.</span>
            </h1>
            <InstallButton primary>
              <ChromeIcon />
              Get the extension
            </InstallButton>
          </div>
          <a
            className="down"
            href="#fullscreen"
            aria-label="See in-window fullscreen"
          >
            <svg className="stroke" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v17m-7-7 7 7 7-7" />
            </svg>
          </a>
        </div>
        {modules.map(({ id, title, description, folder }) => (
          <section key={id} id={id}>
            <div className="copy">
              <h2>{title}</h2>
              <p>{description}</p>
              <Button asChild variant="suite">
                <a
                  className="source"
                  aria-label={title + " on GitHub"}
                  href={repository + "/tree/main/src/modules/" + folder}
                >
                  <GitHubIcon />
                  View on GitHub
                </a>
              </Button>
            </div>
            {id === "fullscreen" ? <FullscreenPreview /> : <SearchKeys />}
          </section>
        ))}
      </main>
      <footer>
        <a href="https://github.com/sebmandal">Sebastian Mandal</a>
        <InstallButton>Installation guide ↗</InstallButton>
      </footer>
    </Actions>
  );
}
