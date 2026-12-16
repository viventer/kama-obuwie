import PhotoProcessing from "./photos/PhotoProcessing";
import PhotoAi from "./photos-ai/PhotoAi";
import StagePending from "./StagePending";
import type { StageProps } from "./types";

export default function PhotosStage(props: StageProps<"photos">) {
  const { draft, photos, disabled, problems } = props;
  return (
    <>
      <StagePending problems={problems} />
      {draft.colors.map((color) => (
        <div key={color.id}>
          {color.photoIds.map((id) =>
            photos[id] ? (
              <PhotoProcessing
                key={id}
                photo={photos[id]}
                place="tile"
                disabled={disabled}
              />
            ) : null,
          )}
          <PhotoAi {...props} color={color} />
        </div>
      ))}
    </>
  );
}
