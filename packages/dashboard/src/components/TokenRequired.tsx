export function TokenRequired() {
  return (
    <main className="wrap signin">
      <img width="176" src="/wordmark.svg" alt="BoltClaw" />
      <h1>BoltClaw needs its access token</h1>
      <p>
        Open the authenticated URL printed in the server terminal. With Docker,
        find it in <code>docker logs boltclaw-dashboard</code>.
      </p>
      <p>
        If you set your own token, append <code>?token=</code> followed by its
        value to the dashboard URL. Keep this link private.
      </p>
    </main>
  );
}
