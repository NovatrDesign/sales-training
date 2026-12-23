"use client";

/** Last resort, when the root layout itself fails. Plain styles, because the app's own may not have loaded. */
export default function GlobalError() {
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", textAlign: "center", color: "#101828" }}>
        <main style={{ padding: 24 }}>
          <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
          <p>The portal may have just been updated. Refresh the page and try again.</p>
          <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 12, padding: "10px 20px", border: 0, borderRadius: 8, background: "#5925dc", color: "#fff", font: "inherit", fontWeight: 600, cursor: "pointer" }}>
            Refresh the page
          </button>
        </main>
      </body>
    </html>
  );
}
