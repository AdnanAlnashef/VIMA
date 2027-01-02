import { useEffect, useState } from "react";

// Android can resize the layout viewport, while iOS resizes just the visual
// viewport. Focus alone cannot tell us when the user has dismissed the keyboard.
export function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    let width = window.innerWidth;
    let baseline = window.innerHeight;
    let keyboard = false;

    function measure() {
      if (viewport && viewport.scale !== 1) return;
      const height = viewport?.height ?? window.innerHeight;
      if (width !== window.innerWidth) {
        width = window.innerWidth;
        baseline = window.innerHeight;
      }
      const typing = document.activeElement?.matches("input:not([type]), input[type=text], textarea");
      // Ignore smaller toolbar changes. Keep the bar hidden across focus
      // changes between fields until the viewport actually expands again.
      keyboard = !!(typing || keyboard) && baseline - height > 110;
      if (!keyboard && !typing) baseline = window.innerHeight;
      setVisible(keyboard);
    }

    viewport?.addEventListener("resize", measure);
    window.addEventListener("resize", measure);
    document.addEventListener("focusin", measure);
    return () => {
      viewport?.removeEventListener("resize", measure);
      window.removeEventListener("resize", measure);
      document.removeEventListener("focusin", measure);
    };
  }, []);
  return visible;
}
