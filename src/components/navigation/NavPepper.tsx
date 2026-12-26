import { pepper } from "../moments/pepper";

/** Marks the open section of the bottom menu. */
function NavPepper() {
  return (
    <svg className="nav-pepper" viewBox="-18 -34 38 52" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d={pepper} />
    </svg>
  );
}

export default NavPepper;
