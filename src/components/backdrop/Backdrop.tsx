import { useLastMapPicture } from "./lastMap";
import "./backdrop.css";

/** The map of the last match, or of the day, behind the top of every page. */
function Backdrop() {
  const picture = useLastMapPicture();
  return (
    <div className="backdrop" aria-hidden="true">
      {picture ? <img key={picture} src={picture} alt="" /> : null}
    </div>
  );
}

export default Backdrop;
