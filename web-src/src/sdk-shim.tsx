// Standalone replacement for the one UI component the tracker imports from
// the Hatch space SDK. In the hosted space, SafeAreaTopScrim paints a strip
// behind the phone's status bar / notch so scrolling content doesn't slide
// under it. In the Capacitor app the WebView already sits inside the native
// safe area, so a fixed strip in the app background color is all that's
// needed.
export function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: "env(safe-area-inset-top, 0px)",
        backgroundColor: backgroundColor ?? "transparent",
        zIndex: 60,
        pointerEvents: "none",
      }}
    />
  );
}
