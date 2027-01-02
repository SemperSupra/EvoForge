import "./ui/styles.css";
import { EXPERIENCES, resolveExperience } from "./experiences";
import { admission, observeBaseRuntime, selectBackend } from "./runtime/admission";
import { mountLauncher } from "./ui/launcher";
import { buildDemoNav, type DemoNavId } from "./ui/demo-nav";
import { installChrome, beginEfBootLoading, endEfBootLoading } from "./ui/chrome.mjs";

async function main() {
  const notice=document.getElementById("preview-notice");
  if(notice && /\/preview\//.test(location.pathname)){notice.hidden=false;notice.style.display="flex";}
  const root = document.getElementById("app");
  if (!root) throw new Error("Missing #app root");
  // The golden hook is a dev-only test surface, not a public experience.
  const route = resolveExperience(location.search, import.meta.env.DEV ? location.hash : "");
  if(route==="golden"){
    const {maybeInstallGoldenHook}=await import("./ui/app-golden");
    maybeInstallGoldenHook();
    root.textContent="Canonical golden replay test harness";
    return;
  }
  // R283 (EvoForge-private #42): the shared loading indicator covers
  // the boot from here; it is threshold-gated (300ms) and indeterminate,
  // and the mounted surface ends it at its real completion point — the
  // launcher after its initial graphics check settles, the Mosaic app
  // after its session bootstrap renders the first population.
  beginEfBootLoading({ label: "Loading EvoForge" });
  if (route !== "launcher") {
    {
      // R272 (EvoForge-private #35): the slim inter-demo tab strip
      // replaces the "All EvoForge experiences" text link — the same
      // strip the launcher and the ALife shells carry, with this
      // variant as the current (inert) tab. The Mosaic app has no
      // i18n layer (English throughout, r271 finding), so its strip
      // is built in English. installChrome keeps its home in the top
      // bar, as it had in the replaced nav.
      const navCurrent: DemoNavId = route === "mosaic-craft" ? "craft" : route === "mosaic-motifs" ? "motif" : route === "mosaic-emblems" ? "emblem" : route === "mosaic" ? "mosaic" : "legacy";
      const nav = buildDemoNav(navCurrent, "en");
      root.append(nav); installChrome(nav);
    }
    const runtime=observeBaseRuntime(),backend=selectBackend(EXPERIENCES[0].backends,runtime);
    const candidate=admission(EXPERIENCES[0].backends[0],runtime);
    if(backend!=="cpu-canvas2d"){
      endEfBootLoading();
      const message=document.createElement("p");message.setAttribute("role","status");message.textContent="This demo cannot start: "+candidate.reason;root.append(message);return;
    }
    const { App } = await import("./ui/app");
    root.appendChild(route==="mosaic-motifs"?App("1.0.0","mosaic-motif"):route==="mosaic-emblems"?App("1.0.0","mosaic-emblem"):App(route==="mosaic-craft"?"3.0.0":route==="mosaic"?"2.0.0":"1.0.0"));
    return;
  }
  mountLauncher(root);
  installChrome(root.querySelector<HTMLElement>(".launcher-header"));
}
void main().catch(error => {
  endEfBootLoading();
  const root = document.getElementById("app");
  if(root)root.textContent = "EvoForge could not start: "+String(error);
});
