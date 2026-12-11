import { cn } from "@/lib/cn";

type ProfilePortraitProps = {
  src: string;
  alt: string;
  className?: string;
};

/**
 * 4:5 frame for the square profile photograph.
 * The subject is centered, with the face in the upper portion, so the crop
 * stays on the face and upper body instead of the surrounding foliage.
 */
export function ProfilePortrait({ src, alt, className }: ProfilePortraitProps) {
  return (
    // The file in public/images is the original photograph.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={cn("aspect-[4/5] w-full border border-line object-cover", className)}
      style={{ objectPosition: "center 22%" }}
    />
  );
}
