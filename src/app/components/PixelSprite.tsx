// Tiny pixel-art pieces, drawn as SVG squares so they stay
// crisp and take their colour from CSS.
const paths = new Map<string, string>();

function path(rows: readonly string[], ink: string) {
  const key = `${ink}:${rows.join('/')}`;
  let d = paths.get(key);
  if (d === undefined) {
    d = rows.flatMap((row, y) => [...row].map((cell, x) => cell === ink ? `M${x} ${y}h1v1h-1z` : '')).join('');
    paths.set(key, d);
  }
  return d;
}

// `#` takes the CSS colour; any other letter in `palette` gets its own.
export function PixelSprite({ rows, unit = 2, className, palette }: {
  rows: readonly string[]; unit?: number; className?: string; palette?: Record<string, string>;
}) {
  const width = Math.max(...rows.map(row => row.length));
  return (
    <svg className={className} width={width * unit} height={rows.length * unit} viewBox={`0 0 ${width} ${rows.length}`}
      shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
      <path d={path(rows, '#')} />
      {palette && Object.entries(palette).map(([ink, color]) => <path key={ink} d={path(rows, ink)} fill={color} />)}
    </svg>
  );
}
