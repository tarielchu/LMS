export default function Loading() {
  return (
    <section className="band" aria-busy="true" aria-label="იტვირთება">
      <div className="wrap">
        <div className="sk" style={{ height: 40, width: "40%", marginBottom: 24 }} />
        <div className="grid">
          {[0, 1, 2, 3].map((i) => <div key={i} className="sk" style={{ height: 230 }} />)}
        </div>
      </div>
    </section>
  );
}
