/* Shown instantly while a page's data loads, so navigation never feels stuck. */
export default function Loading() {
  return (
    <div className="page" aria-busy="true">
      <div className="skel" style={{ width: 220, height: 38, marginBottom: 12 }} />
      <div className="skel" style={{ width: 340, height: 16, marginBottom: 26 }} />
      <div className="stats">{[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 108, borderRadius: 20 }} />)}</div>
      <div className="skel" style={{ height: 380, borderRadius: 20 }} />
    </div>
  );
}
