type ProfilePortraitProps = {
  src: string;
  alt: string;
};

/**
 * 4:5 frame for the square profile photograph.
 * The subject is centered, with the face in the upper portion, so the crop
 * stays on the face and upper body instead of the surrounding foliage.
 */
export function ProfilePortrait({ src, alt }: ProfilePortraitProps) {
  return (
    // The file in public/images is the original photograph.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className="aspect-[4/5] w-full max-w-[220px] border border-line object-cover"
      style={{ objectPosition: "center 22%" }}
    />
  );
}
