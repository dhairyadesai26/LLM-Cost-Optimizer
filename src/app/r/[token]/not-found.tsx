export default function MissingReport() {
  return (
    <main className="wrap">
      <div className="intro">
        <div>
          <h1>Report unavailable</h1>
          <p>
            The link may be incomplete. Ask the sender for the full link or start a new estimate.
          </p>
        </div>
        <a className="add" href="/calculator">
          Open calculator
        </a>
      </div>
    </main>
  );
}
