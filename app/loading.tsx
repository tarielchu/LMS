export default function Loading() {
  return (
    <section className="band" aria-busy="true" aria-label="იტვირთება">
      <div className="wrap">
        <div className="sk" style={{ height: 56, width: "40%", marginBottom: 40 }} />
        {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="sk" style={{ height: 50, marginTop: 8 }} />)}
      </div>
    </section>
  );
}
