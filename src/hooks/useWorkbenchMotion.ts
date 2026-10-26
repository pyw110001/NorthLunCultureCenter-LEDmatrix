import { useRef, useState } from "react";
import type { RefObject } from "react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(Flip, useGSAP);

const layoutTargets = ".preview-viewport, .timeline, .audio-controls, .loop-toggle";
const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useWorkbenchMotion(root: RefObject<HTMLDivElement | null>) {
  const [panelVisible, setPanelVisible] = useState(true);
  const snapshot = useRef<ReturnType<typeof Flip.getState> | null>(null);
  const layoutAnimation = useRef<gsap.core.Timeline | null>(null);
  const panelAnimation = useRef<gsap.core.Timeline | null>(null);
  const { contextSafe } = useGSAP({ scope: root });

  const togglePanel = contextSafe(() => {
    if (!root.current) return;
    const targets = root.current.querySelectorAll(layoutTargets);
    // Capture the currently displayed geometry before interrupting a transition.
    // The next Flip starts here, including when the user reverses mid-animation.
    // The documented `kill` option is missing from GSAP's FlipStateVars type.
    const captureOptions = { kill: false, simple: true };
    snapshot.current = Flip.getState(targets, captureOptions);
    layoutAnimation.current?.kill();
    gsap.set(targets, { clearProps: "transform,transformOrigin" });
    setPanelVisible((visible) => !visible);
  });

  useGSAP(
    () => {
      const shell = root.current;
      if (!shell || !snapshot.current) return;
      const workspace = shell.querySelector<HTMLElement>(".workspace")!;
      const panel = shell.querySelector<HTMLElement>(".inspector")!;
      const sections = panel.querySelectorAll("section, .privacy");
      const reduced = prefersReducedMotion();
      panelAnimation.current?.kill();
      if (reduced) {
        gsap.set(panel, {
          xPercent: panelVisible ? 0 : 100,
          autoAlpha: panelVisible ? 1 : 0,
        });
        gsap.set(sections, { x: 0, opacity: 1 });
        snapshot.current = null;
        delete workspace.dataset.panelTransition;
        return;
      }
      workspace.dataset.panelTransition = "true";
      layoutAnimation.current = Flip.from(snapshot.current, {
        scale: true,
        duration: 0.48,
        ease: "power3.inOut",
      });
      snapshot.current = null;
      panelAnimation.current = gsap
        .timeline({
          defaults: { overwrite: "auto" },
          onComplete: () => delete workspace.dataset.panelTransition,
        })
        .add(layoutAnimation.current, 0)
        .to(
          panel,
          {
            xPercent: panelVisible ? 0 : 100,
            autoAlpha: panelVisible ? 1 : 0,
            duration: 0.42,
            ease: "power3.inOut",
          },
          0,
        )
        .to(
          sections,
          {
            x: panelVisible ? 0 : 12,
            opacity: panelVisible ? 1 : 0,
            duration: panelVisible ? 0.32 : 0.18,
            stagger: panelVisible ? 0.035 : 0.018,
            ease: "power2.out",
          },
          panelVisible ? 0.07 : 0,
        );
    },
    { scope: root, dependencies: [panelVisible] },
  );

  useGSAP(
    (_, safe) => {
      const shell = root.current;
      if (!shell) return;
      const media = gsap.matchMedia();
      media.add(
        {
          always: "(min-width: 0px)",
          reduce: "(prefers-reduced-motion: reduce)",
          hover: "(hover: hover) and (pointer: fine)",
        },
        (context) => {
          if (context.conditions?.reduce) {
            layoutAnimation.current?.progress(1);
            panelAnimation.current?.progress(1);
            return;
          }
          if (!context.conditions?.hover) return;
          const motions = new Map<
            HTMLElement,
            {
              scaleX: ReturnType<typeof gsap.quickTo>;
              scaleY: ReturnType<typeof gsap.quickTo>;
              y: ReturnType<typeof gsap.quickTo>;
            }
          >();
          let pressed: HTMLButtonElement | null = null;
          const buttonFor = (target: EventTarget | null) => {
            if (!(target instanceof Element)) return null;
            const button = target.closest<HTMLButtonElement>("button");
            return button &&
              shell.contains(button) &&
              !button.disabled &&
              !button.closest("[inert]")
              ? button
              : null;
          };
          const animate = (button: HTMLElement, scale: number, y: number) => {
            let motion = motions.get(button);
            if (!motion) {
              motion = {
                scaleX: gsap.quickTo(button, "scaleX", {
                  duration: 0.2,
                  ease: "power2.out",
                }),
                scaleY: gsap.quickTo(button, "scaleY", {
                  duration: 0.2,
                  ease: "power2.out",
                }),
                y: gsap.quickTo(button, "y", {
                  duration: 0.24,
                  ease: "power2.out",
                }),
              };
              motions.set(button, motion);
            }
            motion.scaleX(scale);
            motion.scaleY(scale);
            motion.y(y);
          };
          const enter = safe!((event: PointerEvent | FocusEvent) => {
            const button = buttonFor(event.target);
            if (
              !button ||
              (event.relatedTarget instanceof Node &&
                button.contains(event.relatedTarget))
            )
              return;
            animate(
              button,
              button.classList.contains("text-button") ? 1 : 1.035,
              -1,
            );
          });
          const leave = safe!((event: PointerEvent | FocusEvent) => {
        const button = event.target instanceof Element
          ? event.target.closest<HTMLButtonElement>("button") : null;
            if (
              !button ||
          !shell.contains(button) ||
              (event.relatedTarget instanceof Node &&
                button.contains(event.relatedTarget))
            )
              return;
            animate(button, 1, 0);
          });
          const down = safe!((event: PointerEvent) => {
            if (event.button !== 0) return;
            pressed = buttonFor(event.target);
            if (pressed) animate(pressed, 0.96, 0);
          });
          const release = safe!(() => {
            if (!pressed) return;
            const hovered = pressed.matches(":hover") && !pressed.disabled;
            animate(pressed, hovered ? 1.035 : 1, hovered ? -1 : 0);
            pressed = null;
          });
          shell.addEventListener("pointerover", enter);
          shell.addEventListener("pointerout", leave);
          shell.addEventListener("focusin", enter);
          shell.addEventListener("focusout", leave);
          shell.addEventListener("pointerdown", down);
          window.addEventListener("pointerup", release);
          window.addEventListener("pointercancel", release);
          return () => {
            shell.removeEventListener("pointerover", enter);
            shell.removeEventListener("pointerout", leave);
            shell.removeEventListener("focusin", enter);
            shell.removeEventListener("focusout", leave);
            shell.removeEventListener("pointerdown", down);
            window.removeEventListener("pointerup", release);
            window.removeEventListener("pointercancel", release);
            for (const [button, motion] of motions) {
              motion.scaleX.tween.kill();
              motion.scaleY.tween.kill();
              motion.y.tween.kill();
              gsap.set(button, { clearProps: "transform" });
            }
          };
        },
        shell,
      );
      // A resize/fullscreen change can invalidate Flip's captured pixel geometry.
      // Settle it before letting CSS calculate the new viewport dimensions.
      const settle = () => {
        layoutAnimation.current?.progress(1);
        panelAnimation.current?.progress(1);
      };
      window.addEventListener("resize", settle);
      return () => {
        window.removeEventListener("resize", settle);
        media.revert();
      };
    },
    { scope: root },
  );

  return { panelVisible, togglePanel };
}

export function useTabIndicator(
  root: RefObject<HTMLDivElement | null>,
  selected: string,
) {
  const initialized = useRef(false);
  const { contextSafe } = useGSAP({ scope: root });
  const position = contextSafe((animate: boolean) => {
    const active = root.current?.querySelector<HTMLElement>("button.active");
    const indicator =
      root.current?.querySelector<HTMLElement>(".tab-indicator");
    if (!active || !indicator) return;
    gsap.to(indicator, {
      x: active.offsetLeft,
      scaleX: active.offsetWidth,
      autoAlpha: 1,
      duration: animate && !prefersReducedMotion() ? 0.3 : 0,
      ease: "power3.out",
      overwrite: "auto",
    });
  });
  useGSAP(
    () => {
      position(initialized.current);
      initialized.current = true;
    },
    { scope: root, dependencies: [selected] },
  );
  useGSAP(
    () => {
      if (!root.current) return;
      const observer = new ResizeObserver(() => position(false));
      observer.observe(root.current);
      const media = gsap.matchMedia();
      media.add(
        "(prefers-reduced-motion: reduce)",
        () => position(false),
        root.current,
      );
      return () => {
        observer.disconnect();
        media.revert();
      };
    },
    { scope: root },
  );
}
