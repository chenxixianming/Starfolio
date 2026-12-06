// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/*
 * The moving part of the logo and icon animations, as SVG SMIL animations added
 * at run time. brand.css only fades; SMIL draws movement cleanly and ends on the
 * static design without a jump.
 */

import { motionAllowed } from "@/lib/motion"

const NS = "http://www.w3.org/2000/svg"
const EASE_OUT = "0 0 0.58 1"
const EASE_IN_OUT = "0.42 0 0.58 1"

type Motion = {
  select: string
  kind: "translate" | "scale" | "rotate"
  from: string
  begin: number
  dur: number
  splines: string
  repeat?: true
}

const REST: Record<Motion["kind"], string> = {
  translate: "0 0",
  scale: "1",
  rotate: "0",
}

const MOTION: Motion[] = [
  { select: ".sf-halo", kind: "scale", from: "0.86", begin: 200, dur: 900, splines: EASE_OUT },
  {
    select: ".sf-star",
    kind: "translate",
    from: "0 36",
    begin: 250,
    dur: 950,
    splines: "0.22 1 0.36 1",
  },
  { select: ".sf-ring-b", kind: "scale", from: "0.94", begin: 450, dur: 800, splines: EASE_IN_OUT },
  { select: ".sf-ring-a", kind: "scale", from: "0.94", begin: 620, dur: 800, splines: EASE_IN_OUT },
  { select: ".sf-spark-a", kind: "scale", from: "0.45", begin: 750, dur: 800, splines: EASE_OUT },
  {
    select: ".sf-spark-a path",
    kind: "rotate",
    from: "-90",
    begin: 750,
    dur: 800,
    splines: EASE_OUT,
  },
  { select: ".sf-spark-b", kind: "scale", from: "0.45", begin: 950, dur: 800, splines: EASE_OUT },
  {
    select: ".sf-spark-b path",
    kind: "rotate",
    from: "-90",
    begin: 950,
    dur: 800,
    splines: EASE_OUT,
  },
]

const ICON_INTRO: Motion[] = [
  { select: ".sf-spark", kind: "scale", from: "0.5", begin: 300, dur: 750, splines: EASE_OUT },
  {
    select: ".sf-spark path",
    kind: "rotate",
    from: "-90",
    begin: 300,
    dur: 750,
    splines: EASE_OUT,
  },
]

const ICON_BUSY: Motion[] = [
  {
    select: ".sf-spark path",
    kind: "rotate",
    from: "-90",
    begin: 0,
    dur: 1600,
    splines: "0 0 1 1",
    repeat: true,
  },
]

function stop(svg: SVGSVGElement, group?: string) {
  const selector = group ? `[data-motion="${group}"]` : "[data-motion]"
  for (const animation of svg.querySelectorAll(selector)) animation.remove()
}

function lagOf(target: Element, name: string) {
  const css = target
    .getAnimations()
    .find(a => a instanceof CSSAnimation && a.animationName === name)
  const now = Number(document.timeline.currentTime)
  return now - Number(css?.startTime ?? now)
}

function start(svg: SVGSVGElement, motions: Motion[], group: string, lag: number) {
  stop(svg, group)
  for (const motion of motions) {
    for (const element of svg.querySelectorAll(motion.select)) {
      const animation = document.createElementNS(NS, "animateTransform")
      const attributes: Record<string, string> = {
        attributeName: "transform",
        type: motion.kind,
        from: motion.from,
        to: REST[motion.kind],
        dur: `${motion.dur}ms`,
        begin: "indefinite",
        additive: "sum",
        calcMode: "spline",
        keyTimes: "0;1",
        keySplines: motion.splines,
        fill: "remove",
        "data-motion": group,
      }
      if (motion.repeat) attributes.repeatCount = "indefinite"
      for (const [name, value] of Object.entries(attributes)) {
        animation.setAttribute(name, value)
      }
      element.append(animation)
      const begin = motion.repeat ? Math.max(0, motion.begin - lag) : motion.begin - lag
      if (animation instanceof SVGAnimationElement) animation.beginElementAt(begin / 1000)
    }
  }
}

function wire(span: HTMLElement, intro: Motion[], loop?: { name: string; motions: Motion[] }) {
  const onStart = (event: AnimationEvent) => {
    const svg = span.firstElementChild
    const target = event.target
    if (!(svg instanceof SVGSVGElement) || !(target instanceof Element)) return
    if (document.readyState !== "complete") return
    const lag = lagOf(target, event.animationName)
    if (loop && event.animationName === loop.name) start(svg, loop.motions, "busy", lag)
    else if (target === svg) start(svg, intro, "intro", lag)
  }
  const onCancel = (event: AnimationEvent) => {
    const svg = span.firstElementChild
    if (!(svg instanceof SVGSVGElement)) return
    if (!motionAllowed() || !svg.checkVisibility()) stop(svg)
    else if (event.target === svg) stop(svg, "intro")
    else if (loop && event.animationName === loop.name) stop(svg)
  }
  span.addEventListener("animationstart", onStart)
  span.addEventListener("animationcancel", onCancel)
  return () => {
    span.removeEventListener("animationstart", onStart)
    span.removeEventListener("animationcancel", onCancel)
  }
}

export function wireLogoMotion(span: HTMLElement) {
  return wire(span, MOTION)
}

/** The busy loop is the sparkle's CSS twinkle (see brand.css). */
export function wireIconMotion(span: HTMLElement) {
  return wire(span, ICON_INTRO, { name: "brand-twinkle", motions: ICON_BUSY })
}
