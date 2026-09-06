'use client';

/**
 * Catches failures in the root layout itself, where the normal error boundary
 * cannot run. It must render its own <html> and cannot rely on app styles.
 */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          fontFamily: 'ui-sans-serif, system-ui, sans-serif',
          background: '#161618',
          color: '#f4f4f5',
        }}
      >
        <div style={{ textAlign: 'center', padding: '2rem' }}>
          <h1 style={{ fontSize: '1.125rem', fontWeight: 600, margin: 0 }}>DevLink hit an error</h1>
          <p style={{ marginTop: '0.5rem', color: '#a1a1aa', fontSize: '0.875rem' }}>
            Something failed before the page could render.
          </p>
          <button
            onClick={reset}
            style={{
              marginTop: '1.25rem',
              padding: '0.5rem 1rem',
              borderRadius: '0.5rem',
              border: 0,
              background: '#7c5cf5',
              color: 'white',
              fontSize: '0.875rem',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
