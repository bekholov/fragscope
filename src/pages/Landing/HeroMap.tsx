import { sampleClips } from "../../components/clips/samplePicture";
import { mapPicture } from "../../components/match/mapPicture";

const maps = [...new Set(sampleClips.map((clip) => clip.map))];

/** The map of the clip that is playing, behind the top of the page. */
function HeroMap({ map }: { map: string | null }) {
  return (
    <div className="hero-map" aria-hidden="true">
      {maps.map((name) => (
        <img
          key={name}
          className={name === map ? "is-shown" : undefined}
          src={mapPicture(name) ?? undefined}
          alt=""
        />
      ))}
    </div>
  );
}

export default HeroMap;
