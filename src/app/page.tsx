import { Nav } from "@/components/portfolio/nav";
import { Hero } from "@/components/portfolio/hero";
import { About } from "@/components/portfolio/about";
import { Experience } from "@/components/portfolio/experience";
import { Security } from "@/components/portfolio/security";
import { AiSafety } from "@/components/portfolio/ai-safety";
import { Projects } from "@/components/portfolio/projects";
import { Contact } from "@/components/portfolio/contact";
import { ResumeViewerProvider } from "@/components/portfolio/resume-viewer";
import { DownloadCode } from "@/components/portfolio/download-code";
import { ForestAmbient } from "@/components/forest/ambient";
import { ForestScrollMotion } from "@/components/forest/scroll-motion";
import { ForestDivider } from "@/components/forest/decorations";
import { ForestMonkey } from "@/components/forest/monkey";
import { ForestJungle } from "@/components/forest/jungle";

export default function Home() {
  return (
    <ResumeViewerProvider>
      <div className="forest-site relative flex min-h-screen flex-col">
        <ForestJungle />
        <ForestAmbient />
        <ForestScrollMotion />
        <ForestMonkey />
        <Nav />
        <main className="relative z-[2] flex-1">
          <Hero />
          <ForestDivider flip />
          <About />
          <ForestDivider />
          <Experience />
          <ForestDivider flip />
          <Security />
          <ForestDivider />
          <AiSafety />
          <ForestDivider flip />
          <Projects />
          <ForestDivider />
          <Contact />
        </main>
        <DownloadCode />
      </div>
    </ResumeViewerProvider>
  );
}
