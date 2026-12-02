import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { DATA_ELEMENT_ID, type DemoData } from "./data";
import { ProfilePage } from "./profile";
import { ProfilesPage } from "./profiles";
import { SearchPage } from "./search-page";

// Read-only demo: one HTML file with fictitious data, hash routing so it works on any host and from file://.

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

function NotFound() {
  return (
    <div className="grid gap-2">
      <h1 className="text-2xl font-semibold">Niet gevonden</h1>
      <a href="#/profielen" className="text-sm hover:underline">
        Naar alle profielen
      </a>
    </div>
  );
}

function App({ data }: { data: DemoData }) {
  const hash = useHash();
  const [path, query = ""] = hash.replace(/^#/, "").split("?");

  let page: React.ReactNode;
  if (path === "" || path === "/" || path === "/profielen") page = <ProfilesPage data={data} />;
  else if (path === "/zoeken") page = <SearchPage data={data} query={query} />;
  else if (path.startsWith("/profielen/")) {
    const profile = data.profiles[path.slice("/profielen/".length)];
    page = profile ? <ProfilePage key={profile.id} profile={profile} taxonomy={data.taxonomy} /> : <NotFound />;
  } else page = <NotFound />;

  return (
    <div className="bg-muted/30 min-h-screen font-sans">
      <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-950">
        Demo met fictieve gegevens. Wijzigen kan in deze versie niet.
      </div>
      <header className="bg-background border-b">
        <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <a href="#/profielen" className="font-semibold">
            Competentiedatabase
          </a>
          <a href="#/profielen" className="text-muted-foreground hover:text-foreground text-sm">
            Profielen
          </a>
          <a href="#/zoeken" className="text-muted-foreground hover:text-foreground text-sm">
            Zoeken
          </a>
          <span className="text-muted-foreground ml-auto text-xs">Sandbox · fictieve data</span>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{page}</main>
      <Toaster />
    </div>
  );
}

const data = JSON.parse(document.getElementById(DATA_ELEMENT_ID)!.textContent!) as DemoData;
createRoot(document.getElementById("root")!).render(<App data={data} />);
