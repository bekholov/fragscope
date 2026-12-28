import { pepper } from "../moments/pepper";

const outer = pepper.slice(0, pepper.indexOf("Z") + 1);
const hole = pepper.slice(pepper.lastIndexOf("M"));
// The logo's own silk, clockwise from the top.
const silk = ["#4b69ff", "#17b39a", "#ff5a4f", "#ffc53d"];

/** The logo sewn pepper by pepper: one for each match that reached the goal. */
function DrillPeppers({ sewn }: { sewn: number }) {
  return (
    <svg className="drill-peppers" viewBox="-104 -104 208 208" aria-hidden="true">
      <circle r="101" />
      {silk.map((color, index) => (
        <g key={color} transform={`rotate(${index * 90}) translate(0 -61) rotate(180) scale(1.7)`}>
          {index < sewn
            ? <><path d={outer} fill={color} /><path d={hole} className="drill-hole" /></>
            : <path d={outer} className="drill-empty" />}
        </g>
      ))}
    </svg>
  );
}

export default DrillPeppers;
