// The way back to the index, in the same place on every page: fixed to the top left corner,
// in a colour that reads over light pages, dark pages and photographs alike.
export default function BackToIndex() {
  return <nav className="back-to-index" aria-label="Site">
    <a className="minimal-basic-link" href="/">Back to Index</a>
  </nav>;
}
