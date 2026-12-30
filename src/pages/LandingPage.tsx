import { useRef } from "react";
import { useDocumentScrollProgress, useRevealOnScroll } from "../lib/hooks";
import { usePageMeta } from "../lib/router";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { SectionRail } from "../components/SectionRail";
import { ClosingCta } from "../components/landing/ClosingCta";
import { FieldSection } from "../components/landing/FieldSection";
import { GepaSection } from "../components/landing/GepaSection";
import { Hero } from "../components/landing/Hero";
import { ModulesMorph } from "../components/landing/ModulesMorph";
import { OptimizerCompass } from "../components/landing/OptimizerCompass";
import { Primitives } from "../components/landing/Primitives";
import { ProgramsGallery } from "../components/landing/ProgramsGallery";

export function LandingPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  usePageMeta(
    "DSPy — 别写提示词，去写程序",
    "DSPy 是 Stanford NLP 推出的 Python 框架：用签名声明任务、用模块组织策略、用优化器按指标编译程序，把提示词工程变成软件工程。",
    "/",
  );
  useDocumentScrollProgress();
  useRevealOnScroll(rootRef);

  return (
    <div className="landing" ref={rootRef}>
      <SiteHeader />
      <SectionRail />
      <main id="main">
        <Hero />
        <Primitives />
        <ModulesMorph />
        <GepaSection />
        <OptimizerCompass />
        <ProgramsGallery />
        <FieldSection />
        <ClosingCta />
      </main>
      <SiteFooter />
    </div>
  );
}
