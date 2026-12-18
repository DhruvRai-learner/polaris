export function CountdownCompass() {
  return (
    <svg className="countdown-compass" viewBox="0 0 200 200" fill="none" aria-hidden="true">
      <g stroke="currentColor" opacity=".33">
        <circle cx="100" cy="100" r="90" strokeDasharray="1 5" />
        <circle cx="100" cy="100" r="75" /><circle cx="100" cy="100" r="51" />
        <path d="M100 3v194M3 100h194M35 35l130 130M35 165 165 35" />
      </g>
      <g transform="rotate(18 100 100)" stroke="currentColor" strokeLinejoin="round">
        <path d="m100 20 10 68 43-38-37 44 64 6-64 10 36 41-44-36-8 65-9-65-43 36 37-43-65-8 65-8-35-42 42 37Z" fill="currentColor" fillOpacity=".08" />
        <path d="m100 20 0 80 10-12ZM180 100h-80l16 10ZM100 180v-80l-9 15ZM20 100h80l-15-8Z" fill="currentColor" opacity=".75" />
      </g>
      <circle cx="100" cy="100" r="4" fill="currentColor" />
    </svg>
  );
}
